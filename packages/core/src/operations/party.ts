// party.* operations (stage 89 step 5, ADR 1141): a person or an organisation on a record, in a
// role the record's object declares (`parties: { roles }`): a job's tenant, a deal's decision
// maker. One core record (`core_party`) on every object that declares roles, read the same way
// everywhere. Each operation takes the object's own permissions: the caller must be able to read
// the record (through the visibility seam, as record.get does) to list its parties, and to write
// records to add or remove one. Being a party gives no access to the record (ADR 1141 decision 4).
import { z } from "zod";
import { ConflictError, NotFoundError, ValidationError } from "../errors.ts";
import { getObject } from "../fields/index.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import { newId } from "../ids.ts";
import { defineOperation, type HandlerContext } from "../operation.ts";
import { jsonList } from "../records/common.ts";
import { recordRefSchema } from "../records/links.ts";
import { type AnyRow, type Reader, visibleSource } from "../visibility/index.ts";
import { fromRow, loadRecord } from "./record.ts";

/** The most parties one record holds. */
export const PARTIES_MAX = 100;
/** The most parties party.list answers for one person or organisation, newest first. */
const PERSON_PARTIES_MAX = 500;

const partyId = z.string().startsWith("pty_").max(64).describe("Party id (pty_…)");
const personId = z.string().startsWith("per_").max(64).describe("Person id (per_…)");
const organisationId = z.string().startsWith("org_").max(64).describe("Organisation id (org_…)");

export const partySchema = z.object({
  id: z.string(),
  object: z.string().describe("The object of the record the party is on"),
  recordId: z.string(),
  recordTitle: z.string().nullable(),
  personId: z.string().nullable(),
  organisationId: z.string().nullable(),
  /** The person's or organisation's display name. */
  name: z.string().nullable(),
  role: z.string(),
  /** The role's words, as the object declares them (the value, for a role it no longer does). */
  roleLabel: z.string(),
  note: z.string().nullable(),
  addedBy: z.string().nullable(),
  createdAt: z.string(),
});
export type Party = z.infer<typeof partySchema>;

interface PartyRow {
  id: string;
  object_type: string;
  record_id: string;
  person_id: string | null;
  organisation_id: string | null;
  role: string;
  note: string | null;
  added_by: string | null;
  created_at: string;
}

/** The object, which must declare parties. */
function partiesObject(name: string): ObjectDefinition & {
  parties: NonNullable<ObjectDefinition["parties"]>;
} {
  const object = getObject(name);
  if (!object) throw new ValidationError(`Unknown object "${name}"`, { object: name });
  if (!object.parties) {
    throw new ValidationError(
      `${object.label} records have no parties: ${name} declares no roles`,
      {
        object: name,
      },
    );
  }
  return object as ObjectDefinition & { parties: NonNullable<ObjectDefinition["parties"]> };
}

/** The record, as the caller may read it (the visibility seam): not found otherwise. */
async function requireRecord(reader: Reader, object: ObjectDefinition, id: string) {
  const record = await loadRecord(reader, object, id);
  if (!record) throw new NotFoundError(object.name, id);
  return record;
}

function roleLabel(object: ObjectDefinition | undefined, role: string): string {
  return object?.parties?.roles.find((r) => r.value === role)?.label ?? role;
}

/** The display names of the people and organisations of `rows`. */
async function partyNames(ctx: Reader, rows: readonly PartyRow[]): Promise<Map<string, string>> {
  const names = new Map<string, string>();
  const people = [...new Set(rows.flatMap((r) => (r.person_id ? [r.person_id] : [])))];
  const orgs = [...new Set(rows.flatMap((r) => (r.organisation_id ? [r.organisation_id] : [])))];
  if (people.length) {
    const found = await ctx.db
      .selectFrom("core_person")
      .select(["id", "display_name"])
      .where("id", "in", jsonList(people))
      .execute();
    for (const p of found) names.set(p.id, p.display_name);
  }
  if (orgs.length) {
    const found = await ctx.db
      .selectFrom("core_organisation")
      .select(["id", "name"])
      .where("id", "in", jsonList(orgs))
      .execute();
    for (const o of found) names.set(o.id, o.name);
  }
  return names;
}

function toParty(row: PartyRow, names: Map<string, string>, recordTitle: string | null): Party {
  return {
    id: row.id,
    object: row.object_type,
    recordId: row.record_id,
    recordTitle,
    personId: row.person_id,
    organisationId: row.organisation_id,
    name: names.get(row.person_id ?? row.organisation_id ?? "") ?? null,
    role: row.role,
    roleLabel: roleLabel(getObject(row.object_type), row.role),
    note: row.note,
    addedBy: row.added_by,
    createdAt: row.created_at,
  };
}

const PARTY_COLUMNS = [
  "p.id",
  "p.object_type",
  "p.record_id",
  "p.person_id",
  "p.organisation_id",
  "p.role",
  "p.note",
  "p.added_by",
  "p.created_at",
] as const;

/**
 * The parties a reader sees: those whose person or organisation is live (one in the Trash keeps
 * its parties, shown again when it is restored).
 */
function liveParties(ctx: Reader) {
  return ctx.db
    .selectFrom("core_party as p")
    .leftJoin("core_person as per", "per.id", "p.person_id")
    .leftJoin("core_organisation as org", "org.id", "p.organisation_id")
    .select(PARTY_COLUMNS)
    .where((eb) =>
      eb.or([
        eb.and([eb("p.person_id", "is not", null), eb("per.deleted_at", "is", null)]),
        eb.and([eb("p.organisation_id", "is not", null), eb("org.deleted_at", "is", null)]),
      ]),
    )
    .where((eb) => eb.or([eb("per.id", "is not", null), eb("org.id", "is not", null)]));
}

async function requireParty(ctx: HandlerContext, id: string): Promise<PartyRow> {
  const row = await ctx.db
    .selectFrom("core_party as p")
    .select(PARTY_COLUMNS)
    .where("p.id", "=", id)
    .executeTakeFirst();
  if (!row) throw new NotFoundError("party", id);
  return row;
}

function snapshot(row: PartyRow): Record<string, unknown> {
  return {
    object: row.object_type,
    recordId: row.record_id,
    personId: row.person_id,
    organisationId: row.organisation_id,
    role: row.role,
    note: row.note,
  };
}

export const partyAdd = defineOperation({
  name: "party.add",
  description:
    "Put a person or an organisation on a record in a role its object declares (a job's tenant, " +
    "a deal's decision maker): give personId or organisationId, one of the two. The roles an " +
    "object takes are in schema.objects (parties.roles); a role it does not declare, an object " +
    "with no parties, and the same person or organisation twice in one role are refused. Needs " +
    "the same rights as changing the record. Being a party gives no access to the record.",
  input: z.object({
    object: recordRefSchema.shape.object,
    recordId: recordRefSchema.shape.id,
    personId: personId.optional(),
    organisationId: organisationId.optional(),
    role: z.string().min(1).max(40).describe("A role's value from the object's parties.roles"),
    note: z.string().trim().max(1000).optional().describe("Why they are on it, in a few words"),
  }),
  output: partySchema,
  permission: "records:write",
  risk: "write",
  async handler(input, ctx) {
    const object = partiesObject(input.object);
    if ((input.personId === undefined) === (input.organisationId === undefined)) {
      throw new ValidationError("Give a personId or an organisationId, one of the two");
    }
    if (!object.parties.roles.some((r) => r.value === input.role)) {
      throw new ValidationError(
        `"${input.role}" is not a role on ${object.label} records: ${object.parties.roles
          .map((r) => r.value)
          .join(", ")}`,
        { field: "role", roles: object.parties.roles.map((r) => r.value) },
      );
    }
    const record = await requireRecord(ctx, object, input.recordId);
    let name: string;
    if (input.personId) {
      const person = await ctx.db
        .selectFrom(visibleSource(ctx, "person"))
        .select(["id", "display_name"])
        .where("id", "=", input.personId)
        .executeTakeFirst();
      if (!person) throw new NotFoundError("person", input.personId);
      name = person.display_name;
    } else {
      const id = input.organisationId as string;
      const org = await ctx.db
        .selectFrom(visibleSource(ctx, "organisation"))
        .select(["id", "name"])
        .where("id", "=", id)
        .executeTakeFirst();
      if (!org) throw new NotFoundError("organisation", id);
      name = org.name;
    }
    const existing = await ctx.db
      .selectFrom("core_party")
      .select(["id", "person_id", "organisation_id", "role"])
      .where("object_type", "=", object.name)
      .where("record_id", "=", record.id)
      .execute();
    const who = input.personId ?? input.organisationId;
    if (existing.some((p) => (p.person_id ?? p.organisation_id) === who && p.role === input.role)) {
      throw new ConflictError(`${name} is already on it as ${roleLabel(object, input.role)}`, {
        reason: "already_a_party",
      });
    }
    if (existing.length >= PARTIES_MAX) {
      throw new ConflictError(`A record holds at most ${PARTIES_MAX} parties`, {
        reason: "parties_full",
      });
    }
    const row: PartyRow = {
      id: newId("party"),
      object_type: object.name,
      record_id: record.id,
      person_id: input.personId ?? null,
      organisation_id: input.organisationId ?? null,
      role: input.role,
      note: input.note ? input.note : null,
      added_by: ctx.user.id,
      created_at: ctx.now,
    };
    ctx.write(ctx.db.insertInto("core_party").values(row));
    ctx.recordChange({ object: "party", id: row.id, action: "create", after: snapshot(row) });
    return toParty(row, new Map([[who as string, name]]), record.title);
  },
});

export const partyRemove = defineOperation({
  name: "party.remove",
  description:
    "Take a party off its record (party.list gives its id). The person or organisation and the " +
    "record stay as they are. Needs the same rights as changing the record.",
  input: z.object({
    id: partyId,
    object: recordRefSchema.shape.object
      .optional()
      .describe("The record's object, when known: refused if the party is on another"),
    recordId: recordRefSchema.shape.id.optional(),
  }),
  output: z.object({ id: z.string(), removed: z.literal(true) }),
  permission: "records:write",
  risk: "write",
  async handler(input, ctx) {
    const row = await requireParty(ctx, input.id);
    if (
      (input.object !== undefined && input.object !== row.object_type) ||
      (input.recordId !== undefined && input.recordId !== row.record_id)
    ) {
      throw new NotFoundError("party", input.id);
    }
    const object = getObject(row.object_type);
    // The record as the caller may read it: a party on one they cannot see is not there.
    if (!object || !(await loadRecord(ctx, object, row.record_id))) {
      throw new NotFoundError("party", input.id);
    }
    ctx.write(ctx.db.deleteFrom("core_party").where("id", "=", row.id));
    ctx.recordChange({ object: "party", id: row.id, action: "delete", before: snapshot(row) });
    return { id: row.id, removed: true as const };
  },
});

export const partyList = defineOperation({
  name: "party.list",
  description:
    "The parties on a record (object and recordId), in the order they were added; or everything " +
    "a person (personId) or an organisation (organisationId) is on, across every object, newest " +
    "first, only on records the caller may read. Each with its role's words and its note. " +
    "Read-only.",
  input: z.object({
    object: recordRefSchema.shape.object.optional(),
    recordId: recordRefSchema.shape.id.optional(),
    personId: personId.optional(),
    organisationId: organisationId.optional(),
  }),
  output: z.object({ items: z.array(partySchema) }),
  permission: "records:read",
  risk: "read",
  mcp: { idempotent: true },
  async handler(input, ctx) {
    const byRecord = input.object !== undefined || input.recordId !== undefined;
    const ways = [byRecord, input.personId !== undefined, input.organisationId !== undefined];
    if (ways.filter(Boolean).length !== 1) {
      throw new ValidationError(
        "Give a record (object and recordId), a personId or an organisationId, one of them",
      );
    }
    if (byRecord) {
      if (input.object === undefined || input.recordId === undefined) {
        throw new ValidationError("Give both object and recordId");
      }
      const object = partiesObject(input.object);
      const record = await requireRecord(ctx, object, input.recordId);
      const rows = await liveParties(ctx)
        .where("p.object_type", "=", object.name)
        .where("p.record_id", "=", record.id)
        .orderBy("p.created_at")
        .orderBy("p.id")
        .execute();
      const names = await partyNames(ctx, rows);
      return { items: rows.map((row) => toParty(row, names, record.title)) };
    }
    const rows = await liveParties(ctx)
      .where(
        input.personId !== undefined ? "p.person_id" : "p.organisation_id",
        "=",
        (input.personId ?? input.organisationId) as string,
      )
      .orderBy("p.created_at", "desc")
      .orderBy("p.id", "desc")
      .limit(PERSON_PARTIES_MAX)
      .execute();
    // Only on records the caller may read, of objects still installed.
    const titles = new Map<string, string | null>();
    const byObject = new Map<string, string[]>();
    for (const row of rows) {
      byObject.set(row.object_type, [...(byObject.get(row.object_type) ?? []), row.record_id]);
    }
    for (const [name, ids] of byObject) {
      const object = getObject(name);
      if (!object?.parties) continue;
      // biome-ignore lint/suspicious/noExplicitAny: extension views are not in the typed schema.
      const found = (await (ctx.db as any)
        .selectFrom(visibleSource(ctx, object))
        .selectAll()
        .where("id", "in", jsonList([...new Set(ids)]))
        .execute()) as AnyRow[];
      for (const record of found) {
        titles.set(`${name}\n${String(record.id)}`, fromRow(object, record).title);
      }
    }
    const shown = rows.filter((row) => titles.has(`${row.object_type}\n${row.record_id}`));
    const names = await partyNames(ctx, shown);
    return {
      items: shown.map((row) =>
        toParty(row, names, titles.get(`${row.object_type}\n${row.record_id}`) ?? null),
      ),
    };
  },
});

export const partyOperations = [partyAdd, partyRemove, partyList] as const;

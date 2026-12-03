// Parties (stage 89 step 5, ADR 1141): people and organisations on a record, each in a role the
// record's object declares (`parties: { roles }`). One core record (core_party, migration 1830)
// across every object, as notes, files and tasks are.
//
//   party.add     a person or an organisation onto a record, in a declared role
//   party.remove  one of a record's parties off it
//   party.list    a record's parties; or, for a person or an organisation, every record they are
//                 on and as what (the person page's "On these records")
//
// Each runs with the object's own permissions: the record's object is the call's `object`, so an
// extension needs it in its permissions (read for the list, write for a change) and a pack role
// what it reads or changes of it, exactly as for record.get and record.update; the record is read
// through the visibility seam, so one the caller cannot read is not found. Being a party gives no
// access to the record (ADR 1141 decision 4): nothing here is open to customers or the public.
import { type Kysely, sql } from "kysely";
import { z } from "zod";
import { ConflictError, NotFoundError, ValidationError } from "../errors.ts";
import { getObject } from "../fields/index.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import { newId } from "../ids.ts";
import { defineOperation, type HandlerContext } from "../operation.ts";
import { chunk } from "../records/common.ts";
import { visibleSource } from "../visibility/index.ts";
import { fromRow, loadRecord } from "./record.ts";

/** The most parties a record holds. */
export const MAX_PARTIES_PER_RECORD = 100;

const objectName = z
  .string()
  .regex(/^[a-z][a-z0-9_]*(\.[a-z][a-zA-Z0-9]*)?$/)
  .max(81)
  .describe(
    "The record's object (`jobs.job`); for party.list also `person` or `organisation`: what they are on",
  );
const recordId = z.string().min(1).max(64).describe("The record's id");
const whoSchema = z
  .object({
    object: z.enum(["person", "organisation"]),
    id: z.string().min(1).max(64).describe("per_… or org_…"),
  })
  .describe("Who is on the record: a person or an organisation");

const partySchema = z.object({
  id: z.string().describe("The party's id (pty_…)"),
  object: z.string().describe("The record's object"),
  recordId: z.string(),
  recordTitle: z.string().nullable().describe("The record's title"),
  who: z.object({
    object: z.enum(["person", "organisation"]),
    id: z.string(),
    name: z.string().nullable(),
  }),
  role: z.string(),
  roleLabel: z.string().describe("The role's words, from the object's declaration"),
  note: z.string().nullable(),
  addedBy: z.string(),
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
  added_by: string;
  created_at: string;
}

/** The object, which must declare parties. */
function partiesObject(
  name: string,
): ObjectDefinition & { parties: { roles: readonly { value: string; label: string }[] } } {
  const object = getObject(name);
  if (!object) throw new ValidationError(`Unknown object "${name}"`, { object: name });
  if (!object.parties) {
    throw new ValidationError(`${object.label} has no parties: its object declares none`, {
      object: name,
      rule: "no_parties",
    });
  }
  return object as ObjectDefinition & {
    parties: { roles: readonly { value: string; label: string }[] };
  };
}

/** The record, read as the caller may read it; not found when they cannot, or it is in the Trash. */
async function requireRecord(ctx: HandlerContext, object: ObjectDefinition, id: string) {
  const record = await loadRecord(ctx, object, id);
  if (!record) throw new NotFoundError(object.name, id);
  return record;
}

const roleLabelOf = (object: ObjectDefinition | undefined, role: string) =>
  object?.parties?.roles.find((r) => r.value === role)?.label ?? role;

/** Names of the people and organisations on `rows`, live and readable by the caller. */
async function whoNames(
  ctx: HandlerContext,
  rows: readonly PartyRow[],
): Promise<{ people: Map<string, string | null>; organisations: Map<string, string | null> }> {
  const people = new Map<string, string | null>();
  const organisations = new Map<string, string | null>();
  const personIds = [...new Set(rows.flatMap((r) => (r.person_id ? [r.person_id] : [])))];
  const orgIds = [...new Set(rows.flatMap((r) => (r.organisation_id ? [r.organisation_id] : [])))];
  for (const ids of chunk(personIds)) {
    const found = await ctx.db
      .selectFrom(visibleSource(ctx, "person"))
      .select(["id", "display_name"])
      .where("id", "in", ids)
      .execute();
    for (const p of found) people.set(p.id, p.display_name);
  }
  for (const ids of chunk(orgIds)) {
    const found = await ctx.db
      .selectFrom(visibleSource(ctx, "organisation"))
      .select(["id", "name"])
      .where("id", "in", ids)
      .execute();
    for (const o of found) organisations.set(o.id, o.name);
  }
  return { people, organisations };
}

/**
 * Rows as the caller sees them: a party whose person or organisation is in the Trash (or erased
 * meanwhile) is left out until they are back, and so is a record the caller cannot read.
 */
async function toParties(
  ctx: HandlerContext,
  rows: readonly PartyRow[],
  titles: ReadonlyMap<string, string | null>,
): Promise<Party[]> {
  const names = await whoNames(ctx, rows);
  const out: Party[] = [];
  for (const row of rows) {
    const key = `${row.object_type}:${row.record_id}`;
    if (!titles.has(key)) continue;
    const who = row.person_id
      ? { object: "person" as const, id: row.person_id, map: names.people }
      : {
          object: "organisation" as const,
          id: row.organisation_id ?? "",
          map: names.organisations,
        };
    if (!who.map.has(who.id)) continue;
    out.push({
      id: row.id,
      object: row.object_type,
      recordId: row.record_id,
      recordTitle: titles.get(key) ?? null,
      who: { object: who.object, id: who.id, name: who.map.get(who.id) ?? null },
      role: row.role,
      roleLabel: roleLabelOf(getObject(row.object_type), row.role),
      note: row.note,
      addedBy: row.added_by,
      createdAt: row.created_at,
    });
  }
  return out;
}

/** The titles of the records `rows` are on that the caller may read, by `object:id`. */
async function recordTitles(
  ctx: HandlerContext,
  rows: readonly PartyRow[],
): Promise<Map<string, string | null>> {
  const titles = new Map<string, string | null>();
  for (const objectType of new Set(rows.map((r) => r.object_type))) {
    const object = getObject(objectType);
    // An object no longer installed (its pack removed or the object retired): nothing to open.
    if (!object?.extension) continue;
    const ids = [
      ...new Set(rows.filter((r) => r.object_type === objectType).map((r) => r.record_id)),
    ];
    for (const part of chunk(ids)) {
      // biome-ignore lint/suspicious/noExplicitAny: x_* views are not in CoreDatabase; the name comes from the registry.
      const found = await (ctx.db as Kysely<any>)
        .selectFrom(visibleSource(ctx, object))
        .selectAll()
        .where("id", "in", part)
        .execute();
      for (const row of found) {
        const record = fromRow(object, row as Record<string, unknown>);
        titles.set(`${objectType}:${record.id}`, record.title);
      }
    }
  }
  return titles;
}

export const partyAdd = defineOperation({
  name: "party.add",
  description:
    "Put a person or an organisation on a record, in one of the roles its object declares " +
    "(schema.objects lists each object's `parties.roles`): an agency, a landlord or a tenant on " +
    "a job; a decision maker on a deal. Needs the caller to be able to change records of the " +
    "object. Refused for an object that declares no parties and for a role it does not declare. " +
    "Someone already on the record in that role is not added again: the existing party is " +
    "returned with created false. Being a party gives no access to the record. Returns the party.",
  input: z.object({
    object: objectName,
    id: recordId,
    who: whoSchema,
    role: z.string().min(1).max(40).describe("One of the object's declared role values"),
    note: z
      .string()
      .max(500)
      .optional()
      .describe('A few words about them on this record ("has the keys")'),
  }),
  output: partySchema.extend({ created: z.boolean() }),
  permission: "records:write",
  risk: "write",
  auditRedact: ["note"],
  async handler(input, ctx) {
    const object = partiesObject(input.object);
    const role = object.parties.roles.find((r) => r.value === input.role);
    if (!role) {
      throw new ValidationError(`${object.label} has no role "${input.role}"`, {
        field: "role",
        rule: "party_role",
        allowed: object.parties.roles.map((r) => r.value),
      });
    }
    const record = await requireRecord(ctx, object, input.id);
    const whoName =
      input.who.object === "person"
        ? (
            await ctx.db
              .selectFrom(visibleSource(ctx, "person"))
              .select("display_name as name")
              .where("id", "=", input.who.id)
              .executeTakeFirst()
          )?.name
        : (
            await ctx.db
              .selectFrom(visibleSource(ctx, "organisation"))
              .select("name")
              .where("id", "=", input.who.id)
              .executeTakeFirst()
          )?.name;
    if (whoName === undefined) throw new NotFoundError(input.who.object, input.who.id);
    const column = input.who.object === "person" ? "person_id" : "organisation_id";
    const existing = await ctx.db
      .selectFrom("core_party")
      .selectAll()
      .where("object_type", "=", object.name)
      .where("record_id", "=", input.id)
      .where(column, "=", input.who.id)
      .where("role", "=", input.role)
      .executeTakeFirst();
    const base = {
      object: object.name,
      recordId: input.id,
      recordTitle: record.title,
      who: { object: input.who.object, id: input.who.id, name: whoName },
      role: input.role,
      roleLabel: role.label,
    };
    if (existing) {
      return {
        ...base,
        id: existing.id,
        note: existing.note,
        addedBy: existing.added_by,
        createdAt: existing.created_at,
        created: false,
      };
    }
    const count = await ctx.db
      .selectFrom("core_party")
      .select((eb) => eb.fn.countAll<number>().as("n"))
      .where("object_type", "=", object.name)
      .where("record_id", "=", input.id)
      .executeTakeFirst();
    if (Number(count?.n ?? 0) >= MAX_PARTIES_PER_RECORD) {
      throw new ConflictError(
        `${record.title ?? object.label} already has ${MAX_PARTIES_PER_RECORD} people on it`,
        { rule: "parties_full", limit: MAX_PARTIES_PER_RECORD },
      );
    }
    const id = newId("party");
    const note = input.note?.trim() || null;
    ctx.write(
      ctx.db.insertInto("core_party").values({
        id,
        object_type: object.name,
        record_id: input.id,
        person_id: input.who.object === "person" ? input.who.id : null,
        organisation_id: input.who.object === "organisation" ? input.who.id : null,
        role: input.role,
        note,
        added_by: ctx.user.id,
        created_at: ctx.now,
      }),
    );
    ctx.recordChange({
      object: "party",
      id,
      action: "create",
      after: {
        object: object.name,
        recordId: input.id,
        [input.who.object]: input.who.id,
        role: input.role,
      },
    });
    return { ...base, id, note, addedBy: ctx.user.id, createdAt: ctx.now, created: true };
  },
});

export const partyRemove = defineOperation({
  name: "party.remove",
  description:
    "Take one of a record's parties off it (party.list gives each party's id). Needs the caller " +
    "to be able to change records of the object. The person or organisation itself is not " +
    "changed. Returns the id removed.",
  input: z.object({
    object: objectName,
    id: recordId,
    partyId: z.string().min(1).max(64).describe("The party's id (pty_…)"),
  }),
  output: z.object({ id: z.string() }),
  permission: "records:write",
  risk: "write",
  async handler(input, ctx) {
    const object = partiesObject(input.object);
    await requireRecord(ctx, object, input.id);
    const row = await ctx.db
      .selectFrom("core_party")
      .selectAll()
      .where("id", "=", input.partyId)
      .where("object_type", "=", object.name)
      .where("record_id", "=", input.id)
      .executeTakeFirst();
    if (!row) throw new NotFoundError("party", input.partyId);
    ctx.write(ctx.db.deleteFrom("core_party").where("id", "=", row.id));
    ctx.recordChange({
      object: "party",
      id: row.id,
      action: "delete",
      before: {
        object: row.object_type,
        recordId: row.record_id,
        ...(row.person_id ? { person: row.person_id } : { organisation: row.organisation_id }),
        role: row.role,
      },
    });
    return { id: row.id };
  },
});

export const partyList = defineOperation({
  name: "party.list",
  description:
    "List parties. With a record (`object` an object declaring parties, `id` its record): the " +
    "people and organisations on it, each with their role and note, oldest first. With " +
    "`object` person or organisation and their `id`: every record they are on, across objects, " +
    'and as what (the person page\'s "On these records"), newest first. Records and people in ' +
    "the Trash, and records the caller cannot read, are left out. Read-only.",
  input: z.object({
    object: objectName,
    id: recordId,
    limit: z.number().int().min(1).max(MAX_PARTIES_PER_RECORD).default(MAX_PARTIES_PER_RECORD),
  }),
  output: z.object({
    items: z.array(partySchema),
    more: z.boolean().describe("True when they are on more records than limit"),
  }),
  permission: "records:read",
  risk: "read",
  mcp: { idempotent: true },
  async handler(input, ctx) {
    if (input.object === "person" || input.object === "organisation") {
      const who = input.object;
      const found = await ctx.db
        .selectFrom(visibleSource(ctx, who))
        .select("id")
        .where("id", "=", input.id)
        .executeTakeFirst();
      if (!found) throw new NotFoundError(who, input.id);
      const rows = await ctx.db
        .selectFrom("core_party")
        .selectAll()
        .where(who === "person" ? "person_id" : "organisation_id", "=", input.id)
        .orderBy("created_at", "desc")
        .orderBy("id", "desc")
        .limit(input.limit + 1)
        .execute();
      const page = rows.slice(0, input.limit);
      return {
        items: await toParties(ctx, page, await recordTitles(ctx, page)),
        more: rows.length > input.limit,
      };
    }
    const object = partiesObject(input.object);
    const record = await requireRecord(ctx, object, input.id);
    const rows = await ctx.db
      .selectFrom("core_party")
      .selectAll()
      .where("object_type", "=", object.name)
      .where("record_id", "=", input.id)
      .orderBy("created_at")
      .orderBy("id")
      .limit(input.limit + 1)
      .execute();
    const page = rows.slice(0, input.limit);
    const titles = new Map([[`${object.name}:${input.id}`, record.title]]);
    return { items: await toParties(ctx, page, titles), more: rows.length > input.limit };
  },
});

/**
 * Queues statements that move every party of a merged-away person or organisation onto the
 * survivor (person.merge, organisation.merge). One the survivor already has (the same record and
 * role) is dropped: they are on it once.
 */
export function queueMoveParties(
  ctx: HandlerContext,
  who: "person" | "organisation",
  fromId: string,
  toId: string,
): void {
  const column = who === "person" ? "person_id" : "organisation_id";
  ctx.write(
    sql`UPDATE OR IGNORE core_party SET ${sql.ref(column)} = ${toId} WHERE ${sql.ref(column)} = ${fromId}`.compile(
      ctx.db,
    ),
    ctx.db.deleteFrom("core_party").where(column, "=", fromId),
  );
}

export const partyOperations = [partyAdd, partyRemove, partyList] as const;

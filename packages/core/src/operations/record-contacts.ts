// record.contacts (the owner's decision of 2026-12-10, ADR 0755 amended): the name and primary
// phone of the People a record names, as the record's own relations to a Person and its parties
// give them. Every staff account reads every Person, so for one it is a convenience: each
// relation to a Person and each party who is a person. A pack role reaches it only through its
// "mine" reach (ADR 0755): the record must be one the role reaches (else not found, as record.get
// answers), and only the relations and party roles its reach declares as `contacts` are read
// (Jobs' crew: a job's customer and its tenant, for the jobs it has a live crew place on). Of a
// Person it answers the name and the primary phone, nothing else: no email, address, other phone,
// note, payment or history, and no price of anything.
import { type SqlBool, sql } from "kysely";
import { z } from "zod";
import { ForbiddenError, NotFoundError } from "../errors.ts";
import { getObject } from "../fields/index.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import { defineOperation } from "../operation.ts";
import { jsonList } from "../records/common.ts";
import { visibleSource } from "../visibility/index.ts";
import { loadRecord } from "./record.ts";

/** The most People one record's contacts name. */
const CONTACTS_MAX = 20;

export const contactSchema = z.object({
  /** The relation's field name, or the party's role. */
  as: z.string(),
  /** The relation's label, or the party role's. */
  label: z.string(),
  /** Whether it is a relation of the record (`field`) or a party on it (`party`). */
  via: z.enum(["field", "party"]),
  personId: z.string(),
  name: z.string().nullable(),
  phone: z.string().nullable(),
});
export type Contact = z.infer<typeof contactSchema>;

/** What the caller may read of `object`: the declared contacts under a role's reach, else all. */
function contactsOf(
  object: ObjectDefinition,
  declared: { fields?: readonly string[]; parties?: readonly string[] } | undefined,
) {
  const people = object.fields.filter(
    (f) => f.fieldType === "relation" && !f.options?.many && f.options?.to === "person",
  );
  const roles = object.parties?.roles ?? [];
  if (!declared) return { fields: people, roles };
  return {
    fields: people.filter((f) => declared.fields?.includes(f.name)),
    roles: roles.filter((r) => declared.parties?.includes(r.value)),
  };
}

export const recordContacts = defineOperation({
  name: "record.contacts",
  description:
    "The People a record names and how to reach them: for each of its relations to a Person, " +
    "and each person who is a party on it (a job's tenant), their name and primary phone. " +
    "Nothing else of them. Read-only.",
  input: z.object({
    object: z.string().min(1).max(80),
    id: z.string().min(1).max(64),
  }),
  output: z.object({ contacts: z.array(contactSchema) }),
  permission: "records:read",
  risk: "read",
  mcp: { expose: false },
  async handler(input, ctx) {
    const object = getObject(input.object);
    if (!object) throw new NotFoundError(input.object, input.id);
    // Under a role's reach (ADR 0755), the pipeline has held the record as record.get is held:
    // it is one the role reaches. What the role reads of it is what its reach declares.
    const limit = ctx.roleMine;
    const declared = limit ? limit.reach[input.object]?.contacts : undefined;
    if (limit && !declared) {
      throw new ForbiddenError(`record.contacts is not open to this role on ${input.object}`, {
        rule: "role_mine",
        object: input.object,
      });
    }
    const record = await loadRecord(ctx, object, input.id);
    if (!record) throw new NotFoundError(input.object, input.id);
    const { fields, roles } = contactsOf(object, declared);
    const wanted: { as: string; label: string; via: "field" | "party"; personId: string }[] = [];
    for (const field of fields) {
      const value = record.values[field.name];
      if (typeof value === "string" && value) {
        wanted.push({ as: field.name, label: field.label, via: "field", personId: value });
      }
    }
    if (roles.length) {
      const rows = await ctx.db
        .selectFrom("core_party")
        .select(["role", "person_id"])
        .where("object_type", "=", object.name)
        .where("record_id", "=", record.id)
        .where("person_id", "is not", null)
        .where(sql<SqlBool>`role IN ${jsonList(roles.map((r) => r.value))}`)
        .orderBy("created_at", "asc")
        .limit(CONTACTS_MAX)
        .execute();
      for (const row of rows) {
        const role = roles.find((r) => r.value === row.role);
        if (role && row.person_id) {
          wanted.push({ as: role.value, label: role.label, via: "party", personId: row.person_id });
        }
      }
    }
    const ids = [...new Set(wanted.map((w) => w.personId))].slice(0, CONTACTS_MAX);
    if (!ids.length) return { contacts: [] };
    const people = await ctx.db
      .selectFrom(visibleSource(ctx, "person"))
      .select(["id", "display_name", "primary_phone"])
      .where(sql<SqlBool>`id IN ${jsonList(ids)}`)
      .execute();
    const byId = new Map(people.map((p) => [String(p.id), p]));
    const contacts: Contact[] = [];
    for (const w of wanted) {
      const person = byId.get(w.personId);
      if (!person) continue; // erased, merged away or in the Trash: nobody to reach.
      contacts.push({
        ...w,
        name: (person.display_name as string | null) ?? null,
        phone: (person.primary_phone as string | null) ?? null,
      });
    }
    return { contacts };
  },
});

export const recordContactsOperations = [recordContacts] as const;

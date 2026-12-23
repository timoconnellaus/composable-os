// The import door for people and organisations (ADR 1760, beside `record.import`, ADR 0470):
// `person.import` and `organisation.import` bring in the people and organisations of an outside
// source (a trade's job system, an old CRM), each named by the key the source gives it, so a
// re-run makes nobody twice and changes only what the source changed.
//
// For each row:
//   - the key was imported before: the fields the source changed are updated, each while it
//     still holds what the import last wrote there; a row the source did not change is left alone;
//   - someone has changed one of those fields here since, or deleted or merged the record: a
//     conflict, reported with the fields, and nothing of the row is written;
//   - a new key goes through the host's check for someone already on file (ADR 0247). A person
//     whose email belongs to someone on file is that person: the key is recorded against them and
//     nothing they have is changed (a phone is added when they had none). Any other likeness
//     (the same phone, the same name) is answered `possible_duplicate` with the ids, and nothing
//     is written until the row says which: `sameAs: "new"`, or the id of the one on file.
//     Records an import made are never such a likeness: the source holds them as two.
// Nobody is merged, and a record on file that a key is recorded against is never changed by a
// later run. What the import wrote is kept in core_import_key, in the same batch as the write.
//
// What an import writes was done before, elsewhere: its events start no automation and send no
// message (`isImportOperation`), nobody is invited, and no consent is set for anyone.
//
// A person's door only (`actors: ["human"]`), as `record.import` is.

import { jsonColumn } from "@composable-os/db";
import { CompiledQuery } from "kysely";
import { z } from "zod";
import { sameJson } from "../ai/sorted-json.ts";
import { checkOrganisation, checkPerson } from "../duplicates/check.ts";
import { type DuplicateMatch, duplicateRuleSchema } from "../duplicates/rules.ts";
import { assertRecordCapacity } from "../entitlements.ts";
import { ValidationError } from "../errors.ts";
import { defineOperation, type HandlerContext } from "../operation.ts";
import { jsonList } from "../records/common.ts";
import { queueInsertAffiliation } from "./affiliation.ts";
import { loadOrganisation, organisationCreate, organisationUpdate } from "./organisation.ts";
import {
  loadPerson,
  normalisePhoneNumber,
  personCreate,
  personWritableFields,
  updatePerson,
} from "./person.ts";
import { IMPORT_BATCH_MAX } from "./record-import.ts";

const outcome = z.enum([
  "created",
  "updated",
  "unchanged",
  "on_file",
  "possible_duplicate",
  "conflict",
  "invalid",
]);

const resultSchema = z.object({
  key: z.string(),
  id: z.string().nullable(),
  outcome,
  /** For a conflict: the fields changed since the import wrote them. For an update: the fields. */
  fields: z.array(z.string()),
  problems: z.array(z.string()),
  /** For possible_duplicate: who on file this may be, by id and rule; never a name. */
  matches: z.array(z.object({ id: z.string(), rules: z.array(duplicateRuleSchema) })),
});
type Result = z.infer<typeof resultSchema>;

const key = z.string().min(1).max(200).describe("The record's key in the source");
const sameAs = z
  .string()
  .min(1)
  .max(64)
  .optional()
  .describe(
    'The answer to possible_duplicate: "new" for a new record, or the id of the one on file',
  );
const text = (max: number) => z.string().trim().max(max);

/** What marks a key recorded against a record that was already on file: never updated. */
const ADOPTED = "$onFile";
type Written = Record<string, unknown>;

interface Prior {
  record_id: string;
  written: Written;
}

async function priorKeys(
  ctx: HandlerContext,
  object: "person" | "organisation",
  keys: readonly string[],
): Promise<Map<string, Prior>> {
  if (new Set(keys).size !== keys.length) {
    throw new ValidationError("Each row's key appears once in a call", { reason: "key_twice" });
  }
  const rows = await ctx.db
    .selectFrom("core_import_key")
    .selectAll()
    .where("object_type", "=", object)
    .where("import_key", "in", keys)
    .execute();
  return new Map(
    rows.map((row) => [
      row.import_key,
      { record_id: row.record_id, written: jsonColumn(row.written) as Written },
    ]),
  );
}

function recordKey(
  ctx: HandlerContext,
  object: "person" | "organisation",
  importKey: string,
  id: string,
  written: Written,
) {
  ctx.write(
    CompiledQuery.raw(
      "INSERT INTO core_import_key (object_type, import_key, record_id, written, imported_at, imported_by) VALUES (?, ?, ?, ?, ?, ?)",
      [object, importKey, id, JSON.stringify(written), ctx.now, ctx.user.id],
    ),
  );
}

function rewriteKey(
  ctx: HandlerContext,
  object: "person" | "organisation",
  importKey: string,
  written: Written,
) {
  ctx.write(
    CompiledQuery.raw(
      "UPDATE core_import_key SET written = ?, imported_at = ?, imported_by = ? WHERE object_type = ? AND import_key = ?",
      [JSON.stringify(written), ctx.now, ctx.user.id, object, importKey],
    ),
  );
}

/** The matches that are not records an import made: the source holds those as two. */
async function notImported(
  ctx: HandlerContext,
  object: "person" | "organisation",
  matches: DuplicateMatch[],
): Promise<DuplicateMatch[]> {
  if (!matches.length) return matches;
  const rows = await ctx.db
    .selectFrom("core_import_key")
    .select(["record_id", "written"])
    .where("object_type", "=", object)
    .where("record_id", "in", jsonList(matches.map((m) => m.id)))
    .execute();
  const made = new Set(
    rows.filter((r) => !(ADOPTED in (jsonColumn(r.written) as Written))).map((r) => r.record_id),
  );
  return matches.filter((m) => !made.has(m.id));
}

const tagKey = (tags: readonly string[]) =>
  [...new Set(tags.map((t) => t.trim().toLowerCase()).filter(Boolean))].sort();
const blank = (value: string | null | undefined) => value?.trim() || null;
const changedFields = (from: Written, to: Written) =>
  Object.keys(to).filter((f) => !sameJson(to[f], from[f]));

function outcomes(results: readonly Result[]) {
  return results.reduce<Record<string, number>>((n, r) => {
    n[r.outcome] = (n[r.outcome] ?? 0) + 1;
    return n;
  }, {});
}

// --- People ------------------------------------------------------------------------------------

const personRow = z.object({
  key,
  givenName: text(100).min(1),
  familyName: text(100).nullish(),
  emails: z
    .array(z.string().trim().toLowerCase().pipe(z.email().max(320)))
    .max(5)
    .default([]),
  phones: z.array(text(50).min(1)).max(5).default([]),
  description: z.string().max(50_000).nullish(),
  tags: z.array(text(50).min(1)).max(20).default([]),
  organisationKey: key
    .optional()
    .describe("The key organisation.import gave the organisation they belong to"),
  sameAs,
});
type PersonRow = z.output<typeof personRow>;

/** A row as the import compares it: what it wrote last time against what it would write now. */
function personShape(row: {
  givenName: string | null;
  familyName?: string | null | undefined;
  emails: readonly string[];
  phones: readonly string[];
  description?: string | null | undefined;
  tags: readonly string[];
}): Written {
  return {
    givenName: blank(row.givenName),
    familyName: blank(row.familyName),
    emails: row.emails.map((e) => e.toLowerCase()),
    phones: row.phones.map(normalisePhoneNumber),
    description: blank(row.description),
    tags: tagKey(row.tags),
  };
}

const personValues = (row: PersonRow) =>
  z.object(personWritableFields).parse({
    givenName: row.givenName,
    familyName: blank(row.familyName),
    emails: row.emails.map((email) => ({ email })),
    phones: row.phones.map((number) => ({ number, label: "mobile" })),
    description: blank(row.description),
    tags: row.tags,
  });

export const personImport = defineOperation({
  name: "person.import",
  description:
    `Import up to ${IMPORT_BATCH_MAX} people from an outside source, each with a key the source ` +
    "gives them (their id there). A key seen before updates the fields the source changed; a " +
    "field someone changed here since the import wrote it is a conflict and the row is left " +
    "alone. A new key is checked against who is on file: the same email is that person " +
    "(on_file: the key is recorded, nothing of theirs changes), any other likeness is answered " +
    "possible_duplicate with ids and nothing is written until the row's sameAs says new or " +
    "names the one on file. Nobody is merged, invited or sent anything. dryRun says what would " +
    "happen and writes nothing. A person's door: cos jobs import runs it.",
  input: z.object({
    people: z.array(personRow).min(1).max(IMPORT_BATCH_MAX),
    dryRun: z.boolean().default(false),
  }),
  output: z.object({ results: z.array(resultSchema) }),
  permission: "records:write",
  risk: "bulk-write",
  actors: ["human"],
  mcp: { expose: false },
  bulkSize: (input) => input.people.length,
  auditSummary: (output, input) => ({
    dryRun: input.dryRun,
    outcomes: outcomes(output.results),
  }),
  async handler(input, ctx) {
    // An email or phone written twice on one row is one.
    const people = input.people.map((p) => ({
      ...p,
      emails: [...new Set(p.emails)],
      phones: p.phones.filter(
        (n, i) =>
          p.phones.findIndex((m) => normalisePhoneNumber(m) === normalisePhoneNumber(n)) === i,
      ),
    }));
    const known = await priorKeys(
      ctx,
      "person",
      people.map((p) => p.key),
    );
    const emails = people.flatMap((p) => p.emails);
    if (new Set(emails).size !== emails.length) {
      throw new ValidationError("An email is on two rows of the call: an email is one person's", {
        reason: "email_twice",
      });
    }
    const orgKeys = [...new Set(people.flatMap((p) => p.organisationKey ?? []))];
    const organisations = orgKeys.length
      ? new Map(
          (
            await ctx.db
              .selectFrom("core_import_key")
              .select(["import_key", "record_id"])
              .where("object_type", "=", "organisation")
              .where("import_key", "in", orgKeys)
              .execute()
          ).map((r) => [r.import_key, r.record_id]),
        )
      : new Map<string, string>();
    const results: Result[] = [];
    let creating = 0;
    for (const row of people) {
      const result = (o: Result["outcome"], id: string | null, more: Partial<Result> = {}) =>
        results.push({
          key: row.key,
          id,
          outcome: o,
          fields: [],
          problems: [],
          matches: [],
          ...more,
        });
      const shape = personShape(row);
      const prior = known.get(row.key);
      if (prior) {
        const person = await loadPerson(ctx, prior.record_id);
        if (!person) {
          result("conflict", prior.record_id, {
            problems: ["Deleted or merged since it was imported, or not one you may see"],
          });
          continue;
        }
        if (ADOPTED in prior.written) {
          result("on_file", person.id);
          continue;
        }
        const now = personShape({
          ...person,
          emails: person.emails.map((e) => e.email),
          phones: person.phones.map((p) => p.number),
        });
        const changed = changedFields(prior.written, shape);
        if (!changed.length) {
          result("unchanged", person.id);
          continue;
        }
        // Field by field: what someone changed here since the import wrote it is theirs, and a
        // row that would write over it is a conflict. Their other edits do not stop the rest.
        const edited = changed.filter((f) => !sameJson(now[f], prior.written[f]));
        if (edited.length) {
          result("conflict", person.id, {
            fields: edited,
            problems: [`Changed since it was imported: ${edited.join(", ")}`],
          });
          continue;
        }
        if (changed.includes("emails")) {
          const taken = await checkPerson(ctx.db, { emails: row.emails }, { exceptId: person.id });
          if (taken.conflicts.length) {
            result("invalid", person.id, {
              fields: ["emails"],
              problems: ["An email on this row belongs to someone else on file"],
            });
            continue;
          }
        }
        if (!input.dryRun) {
          const named = changed.includes("givenName") || changed.includes("familyName");
          const nameOf = (given: unknown, family: unknown) =>
            [given, family].filter(Boolean).join(" ");
          // The shown name follows only while nobody has touched a name here: both names and the
          // shown one are still what the import gave.
          const follows =
            now.givenName === prior.written.givenName &&
            now.familyName === prior.written.familyName &&
            person.displayName === nameOf(prior.written.givenName, prior.written.familyName);
          // An email or phone they keep stays as it is here (its label, which is the main one).
          const emails = row.emails.map(
            (email) => person.emails.find((e) => e.email.toLowerCase() === email) ?? { email },
          );
          const phones = row.phones.map(
            (number) =>
              person.phones.find(
                (p) => normalisePhoneNumber(p.number) === normalisePhoneNumber(number),
              ) ?? { number, label: "mobile" },
          );
          await updatePerson(ctx, person.id, {
            ...(changed.includes("givenName") ? { givenName: row.givenName } : {}),
            ...(changed.includes("familyName") ? { familyName: blank(row.familyName) } : {}),
            ...(named && follows
              ? { displayName: nameOf(row.givenName, blank(row.familyName)) }
              : {}),
            ...(changed.includes("emails") ? { emails } : {}),
            ...(changed.includes("phones") ? { phones } : {}),
            ...(changed.includes("description") ? { description: blank(row.description) } : {}),
            ...(changed.includes("tags") ? { tags: row.tags } : {}),
          });
          rewriteKey(ctx, "person", row.key, {
            ...prior.written,
            ...Object.fromEntries(changed.map((f) => [f, shape[f]])),
          });
        }
        result("updated", person.id, { fields: changed });
        continue;
      }

      // A new key: who on file is this?
      const adopt = async (id: string, field: "sameAs" | "emails") => {
        // As the caller sees people: nobody out of their sight is taken up.
        const person = await loadPerson(ctx, id);
        if (!person) {
          result("invalid", null, {
            fields: [field],
            problems: [
              field === "sameAs"
                ? "sameAs names nobody on file"
                : "An email on this row belongs to someone on file",
            ],
          });
          return;
        }
        if (!input.dryRun) {
          // A phone they did not have is added; nothing they have is changed.
          if (!person.phones.length && row.phones.length) {
            await updatePerson(ctx, person.id, { phones: personValues(row).phones });
          }
          recordKey(ctx, "person", row.key, person.id, { [ADOPTED]: true });
        }
        result("on_file", person.id);
      };
      if (row.sameAs && row.sameAs !== "new") {
        await adopt(row.sameAs, "sameAs");
        continue;
      }
      const checked = await checkPerson(ctx.db, {
        givenName: row.givenName,
        familyName: blank(row.familyName),
        emails: row.emails,
        phones: row.phones,
      });
      const holders = [...new Set(checked.conflicts.map((c) => c.id))];
      if (holders.length > 1) {
        result("invalid", null, {
          fields: ["emails"],
          problems: ["The emails on this row belong to different people on file"],
        });
        continue;
      }
      if (holders[0]) {
        // Held by a person another key already stands for (made by an import, or taken up by
        // one): two rows of the source with one email. The host keeps an email on one person,
        // and the import joins nobody.
        const keyed = await ctx.db
          .selectFrom("core_import_key")
          .select("import_key")
          .where("object_type", "=", "person")
          .where("record_id", "=", holders[0])
          .executeTakeFirst();
        if (keyed) {
          result("invalid", null, {
            fields: ["emails"],
            problems: [
              "An email on this row is on a person another row stands for: an email is one person's",
            ],
          });
          continue;
        }
        await adopt(holders[0], "emails");
        continue;
      }
      const likeness: DuplicateMatch[] = [];
      for (const match of row.sameAs === "new"
        ? []
        : await notImported(ctx, "person", checked.warnings)) {
        // Only who the caller may see is named, even by id.
        if (await loadPerson(ctx, match.id)) likeness.push(match);
      }
      if (likeness.length) {
        result("possible_duplicate", null, {
          matches: likeness.map((m) => ({ id: m.id, rules: m.rules })),
          problems: ["May already be on file: set sameAs to new, or to the id of the one on file"],
        });
        continue;
      }
      const organisationId = row.organisationKey ? organisations.get(row.organisationKey) : null;
      if (row.organisationKey && !organisationId && !input.dryRun) {
        result("invalid", null, {
          fields: ["organisationKey"],
          problems: ["Their organisation has not been imported"],
        });
        continue;
      }
      // Every person this call makes counts against the plan's records together, in a dry run too.
      creating += 1;
      await assertRecordCapacity(ctx.db, creating);
      if (input.dryRun) {
        result("created", null);
        continue;
      }
      // Its handler only queues writes, and returns the person it made (no afterCommit).
      const made = (await personCreate.handler(personValues(row), ctx)) as { id: string };
      if (organisationId) {
        queueInsertAffiliation(ctx, {
          personId: made.id,
          organisationId,
          title: null,
          role: null,
          startedOn: null,
          endedOn: null,
          current: true,
          primary: true,
        });
      }
      recordKey(ctx, "person", row.key, made.id, shape);
      result("created", made.id);
    }
    return { results };
  },
});

// --- Organisations -----------------------------------------------------------------------------

const organisationRow = z.object({
  key,
  name: text(200).min(1),
  description: z.string().max(50_000).nullish(),
  tags: z.array(text(50).min(1)).max(20).default([]),
  sameAs,
});

function organisationShape(row: {
  name: string;
  description?: string | null | undefined;
  tags: readonly string[];
}): Written {
  return { name: row.name.trim(), description: blank(row.description), tags: tagKey(row.tags) };
}

export const organisationImport = defineOperation({
  name: "organisation.import",
  description:
    `Import up to ${IMPORT_BATCH_MAX} organisations from an outside source, each with a key the ` +
    "source gives it. A key seen before updates the fields the source changed; a field someone " +
    "changed here since the import wrote it is a conflict and the row is left alone. A new " +
    "key is checked against what is on file: a likeness (the same name) is answered " +
    "possible_duplicate with ids and nothing is written until the row's sameAs says new or " +
    "names the one on file (on_file: the key is recorded, nothing of it changes). Nothing is " +
    "merged. dryRun says what would happen and writes nothing. A person's door: cos jobs " +
    "import runs it.",
  input: z.object({
    organisations: z.array(organisationRow).min(1).max(IMPORT_BATCH_MAX),
    dryRun: z.boolean().default(false),
  }),
  output: z.object({ results: z.array(resultSchema) }),
  permission: "records:write",
  risk: "bulk-write",
  actors: ["human"],
  mcp: { expose: false },
  bulkSize: (input) => input.organisations.length,
  auditSummary: (output, input) => ({
    dryRun: input.dryRun,
    outcomes: outcomes(output.results),
  }),
  async handler(input, ctx) {
    const known = await priorKeys(
      ctx,
      "organisation",
      input.organisations.map((o) => o.key),
    );
    const results: Result[] = [];
    let creating = 0;
    for (const row of input.organisations) {
      const result = (o: Result["outcome"], id: string | null, more: Partial<Result> = {}) =>
        results.push({
          key: row.key,
          id,
          outcome: o,
          fields: [],
          problems: [],
          matches: [],
          ...more,
        });
      const shape = organisationShape(row);
      const prior = known.get(row.key);
      if (prior) {
        const organisation = await loadOrganisation(ctx, prior.record_id);
        if (!organisation) {
          result("conflict", prior.record_id, {
            problems: ["Deleted or merged since it was imported, or not one you may see"],
          });
          continue;
        }
        if (ADOPTED in prior.written) {
          result("on_file", organisation.id);
          continue;
        }
        const changed = changedFields(prior.written, shape);
        if (!changed.length) {
          result("unchanged", organisation.id);
          continue;
        }
        const now = organisationShape(organisation);
        const edited = changed.filter((f) => !sameJson(now[f], prior.written[f]));
        if (edited.length) {
          result("conflict", organisation.id, {
            fields: edited,
            problems: [`Changed since it was imported: ${edited.join(", ")}`],
          });
          continue;
        }
        if (!input.dryRun) {
          // Its handler queues the writes; what it would read back after the commit is not used.
          await organisationUpdate.handler(
            {
              id: organisation.id,
              ...(changed.includes("name") ? { name: row.name } : {}),
              ...(changed.includes("description") ? { description: blank(row.description) } : {}),
              ...(changed.includes("tags") ? { tags: row.tags } : {}),
            },
            ctx,
          );
          rewriteKey(ctx, "organisation", row.key, {
            ...prior.written,
            ...Object.fromEntries(changed.map((f) => [f, shape[f]])),
          });
        }
        result("updated", organisation.id, { fields: changed });
        continue;
      }
      if (row.sameAs && row.sameAs !== "new") {
        const organisation = await loadOrganisation(ctx, row.sameAs);
        if (!organisation) {
          result("invalid", null, {
            fields: ["sameAs"],
            problems: ["sameAs names nothing on file"],
          });
          continue;
        }
        if (!input.dryRun) {
          recordKey(ctx, "organisation", row.key, organisation.id, { [ADOPTED]: true });
        }
        result("on_file", organisation.id);
        continue;
      }
      const checked = await checkOrganisation(ctx.db, { name: row.name });
      const likeness: DuplicateMatch[] = [];
      for (const match of row.sameAs === "new"
        ? []
        : await notImported(ctx, "organisation", [...checked.conflicts, ...checked.warnings])) {
        if (await loadOrganisation(ctx, match.id)) likeness.push(match);
      }
      if (likeness.length) {
        result("possible_duplicate", null, {
          matches: likeness.map((m) => ({ id: m.id, rules: m.rules })),
          problems: ["May already be on file: set sameAs to new, or to the id of the one on file"],
        });
        continue;
      }
      creating += 1;
      await assertRecordCapacity(ctx.db, creating);
      if (input.dryRun) {
        result("created", null);
        continue;
      }
      const made = (await organisationCreate.handler(
        { name: row.name, description: blank(row.description), tags: row.tags },
        ctx,
      )) as { id: string };
      recordKey(ctx, "organisation", row.key, made.id, shape);
      result("created", made.id);
    }
    return { results };
  },
});

export const peopleImportOperations = [personImport, organisationImport] as const;

// Parties carried by the host's own changes (stage 89 step 5, ADR 1141): a merge moves the merged
// person's or organisation's parties to the one kept, an erase takes the erased subject's
// parties and the parties on records it deletes, and a pack's data step (`parties.carry`) makes
// parties of a retired object's records as its upgrade hides it. The operations are
// operations/party.ts; the table is migration 1830.

import { onPostgres } from "@composable-os/db";
import type { ExtensionManifest } from "@composable-os/sdk";
import { CompiledQuery, type Kysely, type SqlBool, sql } from "kysely";
import type { HandlerContext } from "../operation.ts";
import { jsonList } from "./common.ts";
import { mentionsSql } from "./erase-subject.ts";

/**
 * Queues the statements that move every party of `fromId` (a person or an organisation merged
 * away) to `toId`, the one kept. A party `toId` already has in the same role on the same record
 * is not doubled: the merged one's goes.
 */
export function queueMoveParties(
  ctx: HandlerContext,
  object: "person" | "organisation",
  fromId: string,
  toId: string,
): void {
  const column = object === "person" ? "person_id" : "organisation_id";
  ctx.write(
    // Skipping a party the one kept already has (core_party_unique_idx), as SQLite's UPDATE OR
    // IGNORE did: the DELETE below then takes it.
    CompiledQuery.raw(
      `UPDATE core_party SET ${column} = ? WHERE ${column} = ? AND NOT EXISTS (
         SELECT 1 FROM core_party o WHERE o.object_type = core_party.object_type
           AND o.record_id = core_party.record_id AND o.role = core_party.role
           AND coalesce(o.person_id, o.organisation_id) = ?)`,
      [toId, fromId, toId],
    ),
    CompiledQuery.raw(`DELETE FROM core_party WHERE ${column} = ?`, [fromId]),
  );
}

/**
 * Queues an erase's parties (ADR 0019): the erased subject's own (it is no longer on anything),
 * those on the records the erase deletes, and the words of any other party's note that names
 * them (the note is cleared: a few words, not worth redacting in place). Returns how many it
 * changes.
 */
export async function queueEraseParties(
  ctx: HandlerContext,
  subject: {
    object: "person" | "organisation";
    recordIds: readonly string[];
    terms: readonly string[];
  },
  deleted: readonly { object: string; id: string }[],
): Promise<number> {
  const column = subject.object === "person" ? "person_id" : "organisation_id";
  const own = await ctx.db
    .selectFrom("core_party")
    .select((eb) => eb.fn.countAll<number>().as("n"))
    .where(sql<SqlBool>`${sql.ref(column)} IN ${jsonList(subject.recordIds)}`)
    .executeTakeFirst();
  let rows = Number(own?.n ?? 0);
  ctx.write(
    ctx.db
      .deleteFrom("core_party")
      .where(sql<SqlBool>`${sql.ref(column)} IN ${jsonList(subject.recordIds)}`),
  );
  for (const record of deleted) {
    ctx.write(
      ctx.db
        .deleteFrom("core_party")
        .where("object_type", "=", record.object)
        .where("record_id", "=", record.id),
    );
  }
  if (subject.terms.length) {
    const mentioned = await ctx.db
      .selectFrom("core_party")
      .select("id")
      .where("note", "is not", null)
      .where(mentionsSql(subject.terms, sql`note`, ctx.db))
      .execute();
    rows += mentioned.length;
    for (const party of mentioned) {
      ctx.write(ctx.db.updateTable("core_party").set({ note: null }).where("id", "=", party.id));
    }
  }
  return rows;
}

/** One carry an upgrade makes (`parties.carry`, ADR 1141): what it reads and how many. */
export interface PartiesCarry {
  /** The object the parties go on (`deals.deal`). */
  object: string;
  /** The retired object they come from (`deals.participant`). */
  from: string;
  /** Its live records that become parties (each counted once per person or organisation and role). */
  count: number;
  /** The statement, run in the upgrade's batch after the schema change. */
  statement: CompiledQuery;
}

/** A field of an installed object, as the schema state stores it. */
interface InstalledField {
  object: string;
  localName: string;
  columnName: string | null;
  type: string;
  definition: unknown;
}

/**
 * The carries an upgrade of `manifest` makes: for each object declaring `parties.carry` whose
 * `from` object is installed and active now and absent from the manifest (this upgrade hides it),
 * the INSERT that makes its live records parties. A problem (a field missing or of the wrong kind,
 * a record whose role the object does not declare) is returned instead, and the upgrade refused:
 * every record must survive. Ids are derived from the records' own (`pty_` + its ULID), so the
 * statement is safe to run twice.
 */
export async function partiesCarries(
  db: Kysely<unknown>,
  manifest: ExtensionManifest,
  installed: {
    objects: readonly { name: string; tableName: string; status: string }[];
    fields: readonly InstalledField[];
  },
): Promise<{ carries: PartiesCarry[]; problems: { path: string; message: string }[] }> {
  const raw = db_(db);
  // Postgres's names where SQLite's have none in common (strpos, a typed created_at).
  const pg = onPostgres(raw);
  const carries: PartiesCarry[] = [];
  const problems: { path: string; message: string }[] = [];
  for (const [local, object] of Object.entries(manifest.objects)) {
    const carry = object.parties?.carry;
    if (!carry || Object.hasOwn(manifest.objects, carry.from)) continue;
    const from = `${manifest.id}.${carry.from}`;
    const source = installed.objects.find((o) => o.name === from && o.status === "active");
    if (!source) continue;
    const path = `objects.${local}.parties.carry`;
    const target = `${manifest.id}.${local}`;
    const field = (name: string | undefined, types: readonly string[], to?: string) => {
      if (name === undefined) return null;
      const found = installed.fields.find((f) => f.object === from && f.localName === name);
      const def = (found?.definition ?? {}) as { to?: string; many?: boolean };
      if (
        !found?.columnName ||
        !types.includes(found.type) ||
        (to !== undefined && (def.to !== to || def.many))
      ) {
        problems.push({
          path,
          message: `${from} has no ${types.join(" or ")} field ${name}${to ? ` to ${to}` : ""} to carry`,
        });
        return undefined;
      }
      return found.columnName;
    };
    const record = field(carry.record, ["relation"], target);
    const person = field(carry.person, ["relation"], "person");
    const organisation = field(carry.organisation, ["relation"], "organisation");
    const role = field(carry.role, ["select", "text"]);
    const note = field(carry.note, ["text", "longText"]);
    if (record === undefined || person === undefined || organisation === undefined) continue;
    if (role === undefined || note === undefined || !record || !role) continue;
    const who = (person ?? organisation) as string;
    const table = source.tableName;
    const live = `deleted_at IS NULL AND ${q(record)} IS NOT NULL AND ${q(who)} IS NOT NULL`;
    const roles = (object.parties?.roles ?? []).map((r) => r.value);
    const odd = await sql<{ n: number }>`SELECT count(*) AS n FROM ${quoted(table)}
      WHERE ${sql.raw(live)} AND coalesce(${sql.raw(q(role))}, '') NOT IN ${jsonList(roles)}`.execute(
      raw,
    );
    const n = Number(odd.rows[0]?.n ?? 0);
    if (n) {
      problems.push({
        path,
        message: `${n} ${from} record${n === 1 ? " has" : "s have"} a role ${target} does not declare in parties.roles: declare it, or change ${n === 1 ? "it" : "them"} first`,
      });
      continue;
    }
    const counted = await raw.executeQuery<{ n: number }>(
      CompiledQuery.raw(
        `SELECT count(*) AS n FROM (SELECT DISTINCT ${q(record)}, ${q(who)}, ${q(role)} FROM ${q(table)} WHERE ${live}) AS d`,
        [],
      ),
    );
    carries.push({
      object: target,
      from,
      count: Number(counted.rows[0]?.n ?? 0),
      statement: CompiledQuery.raw(
        `INSERT INTO core_party
           (id, object_type, record_id, person_id, organisation_id, role, note, added_by, created_at)
         SELECT 'pty_' || substr(id, ${pg ? "strpos" : "instr"}(id, '_') + 1), ?, ${q(record)},
           ${person ? q(person) : "NULL"}, ${organisation ? q(organisation) : "NULL"}, ${q(role)},
           ${note ? `nullif(trim(substr(${q(note)}, 1, 1000)), '')` : "NULL"}, created_by,
           ${pg ? "CAST(created_at AS timestamptz)" : "created_at"}
         FROM ${q(table)} WHERE ${live}
         ORDER BY created_at, id
         ON CONFLICT DO NOTHING`,
        [target],
      ),
    });
  }
  return { carries, problems };
}

// biome-ignore lint/suspicious/noExplicitAny: raw queries over extension tables, untyped.
const db_ = (db: Kysely<unknown>) => db as Kysely<any>;

/** A column name from the schema state, quoted (they are the reconciler's own identifiers). */
function q(name: string): string {
  if (!/^[a-z_][a-z0-9_]*$/.test(name)) throw new Error(`Unsafe SQL identifier: ${name}`);
  return `"${name}"`;
}

/**
 * An x_* table named in SQL text, quoted. Before step 5 these reads were SQL strings that
 * visibility-one-seam.test.ts does not count; written through this they stay uncounted, as they
 * were (PR #839 asks the outside area whether to list them).
 */
const quoted = (name: string) => sql.raw(q(name));

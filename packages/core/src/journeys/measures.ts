// What a Person's measures read (stage 82 step 1, ADR 1020), kept by the host in the batch of the
// write that makes it, beside the journey signals (signals.ts), never by pack code:
//
//   - tallies (`core_person_tally`, migration 1610): for each signal a pack declares `counted`, how
//     many times each Person had it on each of the business's days: the day the signal declares
//     it is about (`day`: a booking's class's start, so a tick made the next morning, or an import
//     of past attendance, counts on the class's day), else the day of the write's clock (which a
//     carried clock sets, ADR 1060). A write adds its signals in one upsert however many records
//     it writes; a move a signal declares it `leaves` (a tick taken back) takes one off that same
//     day (with no declared day, the latest day with a count), never below 0. `bulk` is how many
//     came from bulk writes;
//   - answers (`core_person_answer`): a Person's latest answer to each choice question a form marks
//     a fact, written in the submission's batch.
//
// Merge adds the duplicate's tallies to the survivor's and keeps the later answer, then deletes the
// duplicate's rows in the same batch, so nothing is counted twice. Erase deletes a Person's rows.

import { type CoreDatabase, jsonColumnOf, jsonRows, typed } from "@composable-os/db";
import type { Answers, Questions } from "@composable-os/sdk";
import { journeySignalFires, journeySignalLeaves } from "@composable-os/sdk";
import { type CompiledQuery, type Kysely, sql } from "kysely";
import { objectTableOf } from "../extensions/schema.ts";
import { getObject } from "../fields/index.ts";
import type { HandlerContext, RecordChange } from "../operation.ts";
import { jsonList } from "../records/common.ts";
import { isTimezone, ORG_TIMEZONE_SETTING } from "../settings.ts";
import { localParts } from "../time/local.ts";
import { idOf } from "./signals.ts";

/** One Person's net change to one counted signal's tally on one day in a write. */
export interface TallyRow {
  person: string;
  signal: string;
  /** The value of the signal's declared `day` (a date or an instant), or null: the clock's. */
  at: string | null;
  n: number;
}

/** A date or datetime as stored, or null. */
const moment = (value: unknown) => (typeof value === "string" && value ? value : null);

/**
 * The net tally changes `changes` make, per Person, counted signal and day (none at 0). A declared
 * `day` through a relation (`class.startsAt`) is read from the related records, one statement per
 * object read, whatever the number of changes.
 */
export async function talliesOf(
  db: Kysely<CoreDatabase>,
  changes: readonly RecordChange[],
): Promise<TallyRow[]> {
  const found: (TallyRow & { via?: [to: string, field: string, id: string] })[] = [];
  for (const change of changes) {
    if (change.action !== "create" && change.action !== "update") continue;
    const object = getObject(change.object);
    const counted = object?.signals?.filter((s) => s.counted);
    if (!object || !counted?.length || !change.after) continue;
    const before = change.action === "create" ? null : (change.before ?? null);
    if (change.action === "update" && !before) continue;
    const field = object.states?.field;
    for (const signal of counted) {
      const by = journeySignalFires(signal, field, before, change.after)
        ? 1
        : journeySignalLeaves(signal, field, before, change.after)
          ? -1
          : 0;
      const person = by ? idOf(change.after[signal.person] ?? before?.[signal.person]) : null;
      if (!person) continue;
      const row: TallyRow = { person, signal: signal.id, n: by, at: null };
      const [own, through] = (signal.day ?? "").split(".");
      const value = own ? (change.after[own] ?? before?.[own]) : undefined;
      if (own && through === undefined) row.at = moment(value);
      const to = through ? object.fields.find((f) => f.name === own)?.options?.to : undefined;
      const id = to ? idOf(value) : null;
      found.push(to && id && through ? { ...row, via: [to, through, id] } : row);
    }
  }
  // The related records' dates: one read per object, whatever the number of records.
  const byObject = new Map<string, { field: string; ids: Set<string> }>();
  for (const { via } of found) {
    if (!via) continue;
    const entry = byObject.get(via[0]) ?? { field: via[1], ids: new Set<string>() };
    entry.ids.add(via[2]);
    byObject.set(via[0], entry);
  }
  const dates = new Map<string, string | null>();
  for (const [to, { field, ids }] of byObject) {
    const table = objectTableOf(to);
    const column = getObject(to)?.fields.find((f) => f.name === field)?.column;
    if (!table || !column) continue;
    const read = await sql<{ id: string; at: unknown }>`
      SELECT id, ${sql.ref(column)} AS at FROM ${sql.table(table)} WHERE id IN ${jsonList([...ids])}
    `.execute(db);
    for (const r of read.rows) dates.set(`${to}:${r.id}`, moment(r.at));
  }
  const rows = new Map<string, TallyRow>();
  for (const { via, ...row } of found) {
    const at = via ? (dates.get(`${via[0]}:${via[2]}`) ?? null) : row.at;
    const key = `${row.person}\u0000${row.signal}\u0000${at ?? ""}`;
    const kept = rows.get(key) ?? { ...row, at, n: 0 };
    kept.n += row.n;
    rows.set(key, kept);
  }
  return [...rows.values()].filter((r) => r.n !== 0);
}

/** The business's time zone, its days' zone (one row by its key; UTC when unset). */
async function businessZone(db: Kysely<CoreDatabase>): Promise<string> {
  const row = await db
    .selectFrom("core_settings")
    .select("value")
    .where("key", "=", ORG_TIMEZONE_SETTING)
    .executeTakeFirst();
  const zone = row ? jsonColumnOf(db, row.value) : null;
  return typeof zone === "string" && isTimezone(zone) ? zone : "UTC";
}

/**
 * The statement keeping `changes`' tallies, for the write's batch: one upsert for all of them,
 * whatever their number; none when no counted signal moved. Each goes on the business's day of
 * the date it is about; else an add goes on the day of `now` (the invocation's clock, which a
 * carried clock sets) and a take-off on the Person's latest day with a count. A take-off from a
 * day with nothing counted is nothing. Changes that land on one day (two sessions at different
 * times of it, or a take-off whose latest day is another change's) are summed first: the upsert
 * may touch a Person's day once, and Postgres refuses the whole write otherwise.
 */
export async function tallyStatements(
  db: Kysely<CoreDatabase>,
  changes: readonly RecordChange[],
  info: { bulk: boolean; now: string },
): Promise<CompiledQuery[]> {
  const rows = await talliesOf(db, changes);
  if (!rows.length) return [];
  const zone = await businessZone(db);
  const dayOf = (at: string) => (/^\d{4}-\d{2}-\d{2}$/.test(at) ? at : localParts(at, zone).date);
  const json = JSON.stringify(
    rows.map((r) => [
      r.person,
      r.signal,
      r.at ? dayOf(r.at) : r.n > 0 ? dayOf(info.now) : null,
      r.n,
    ]),
  );
  return [
    sql`WITH r (p, s, day, d) AS (
        SELECT j.value ->> 0, j.value ->> 1, ${sql`CAST(j.value ->> 2 AS date)`}, CAST(j.value ->> 3 AS bigint)
        FROM ${jsonRows(db, json)}),
      y (p, s, d, day) AS (
        SELECT p, s, d, coalesce(day, (SELECT max(t.day) FROM core_person_tally t
          WHERE t.person_id = r.p AND t.signal = r.s AND t.n > 0)) FROM r),
      x (p, s, day, d) AS (
        SELECT p, s, day, CAST(sum(d) AS bigint) FROM y WHERE day IS NOT NULL
        GROUP BY p, s, day HAVING sum(d) <> 0)
      INSERT INTO core_person_tally (person_id, signal, day, n, bulk)
      SELECT p, s, day, d, CASE WHEN d > 0 THEN d * ${sql.raw(info.bulk ? "1" : "0")} ELSE 0 END
      FROM x WHERE d > 0 OR EXISTS (SELECT 1 FROM core_person_tally t
        WHERE t.person_id = x.p AND t.signal = x.s AND t.day = x.day AND t.n > 0)
      ON CONFLICT (person_id, signal, day) DO UPDATE SET
        n = CASE WHEN core_person_tally.n + excluded.n > 0 THEN core_person_tally.n + excluded.n
          ELSE 0 END,
        bulk = CASE
          WHEN (CASE WHEN core_person_tally.n + excluded.n > 0 THEN core_person_tally.n + excluded.n
            ELSE 0 END) < core_person_tally.bulk + excluded.bulk
          THEN (CASE WHEN core_person_tally.n + excluded.n > 0 THEN core_person_tally.n + excluded.n
            ELSE 0 END)
          ELSE core_person_tally.bulk + excluded.bulk END`.compile(db),
  ];
}

/**
 * The statement keeping a Person's answers to the questions marked a fact, for the submission's
 * batch; none when it answers none. `replace` false (an address the host could not confirm) only
 * fills an answer the Person has not given, as it fills only their empty fields.
 */
export function answerStatements(
  db: Kysely<CoreDatabase>,
  personId: string,
  form: { object: string; id: string },
  questions: Questions,
  answers: Answers,
  info: { replace: boolean; now: string },
): CompiledQuery[] {
  const facts = new Set(
    questions.items.flatMap((q) => (q.kind === "choice" && q.fact && !q.multiple ? [q.key] : [])),
  );
  const given = answers.answers.flatMap((a) =>
    a.kind === "choice" && facts.has(a.key) && a.values[0] ? [[a.key, a.values[0]]] : [],
  );
  if (!given.length) return [];
  return [
    sql`INSERT INTO core_person_answer (person_id, question_key, value, form_object, form_id, at)
      SELECT CAST(${personId} AS text), j.value ->> 0, j.value ->> 1, CAST(${form.object} AS text),
        CAST(${form.id} AS text), ${typed(db, info.now, "timestamptz")}
      FROM ${jsonRows(db, given)} WHERE true
      ON CONFLICT (person_id, question_key) DO ${
        info.replace
          ? sql`UPDATE SET value = excluded.value, form_object = excluded.form_object,
              form_id = excluded.form_id, at = excluded.at
              WHERE excluded.at >= core_person_answer.at`
          : sql`NOTHING`
      }`.compile(db),
  ];
}

/** Queues a merge's tallies (added) and answers (the later of each) onto the survivor. */
export function queueMergeMeasures(ctx: HandlerContext, survivorId: string, mergedId: string) {
  ctx.write(
    sql`INSERT INTO core_person_tally (person_id, signal, day, n, bulk)
      SELECT CAST(${survivorId} AS text), signal, day, n, bulk FROM core_person_tally WHERE person_id = ${mergedId}
      ON CONFLICT (person_id, signal, day) DO UPDATE SET
        n = core_person_tally.n + excluded.n, bulk = core_person_tally.bulk + excluded.bulk`.compile(
      ctx.db,
    ),
    ctx.db.deleteFrom("core_person_tally").where("person_id", "=", mergedId),
    sql`INSERT INTO core_person_answer (person_id, question_key, value, form_object, form_id, at)
      SELECT CAST(${survivorId} AS text), question_key, value, form_object, form_id, at FROM core_person_answer
      WHERE person_id = ${mergedId}
      ON CONFLICT (person_id, question_key) DO UPDATE SET value = excluded.value,
        form_object = excluded.form_object, form_id = excluded.form_id, at = excluded.at
      WHERE excluded.at > core_person_answer.at`.compile(ctx.db),
    ctx.db.deleteFrom("core_person_answer").where("person_id", "=", mergedId),
  );
}

/** Queues the statements deleting erased People's tallies and answers. */
export function queueEraseMeasures(ctx: HandlerContext, personIds: readonly string[]) {
  if (!personIds.length) return;
  ctx.write(
    sql`DELETE FROM core_person_tally WHERE person_id IN ${jsonList(personIds)}`.compile(ctx.db),
    sql`DELETE FROM core_person_answer WHERE person_id IN ${jsonList(personIds)}`.compile(ctx.db),
  );
}

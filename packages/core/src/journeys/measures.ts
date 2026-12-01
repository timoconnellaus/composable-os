// What a Person's measures read (stage 82 step 1, ADR 1020), kept by the host in the batch of the
// write that makes it, beside the journey signals (signals.ts), never by pack code:
//
//   - tallies (`core_person_tally`, migration 1610): for each signal a pack declares `counted`, how
//     many times each Person had it on each of the business's days. A write adds its signals in one
//     upsert however many records it writes; a move a signal declares it `leaves` (a tick taken
//     back) takes one off the latest day with a count, never below 0. `bulk` is how many came from
//     bulk writes;
//   - answers (`core_person_answer`): a Person's latest answer to each choice question a form marks
//     a fact, written in the submission's batch.
//
// Merge adds the duplicate's tallies to the survivor's and keeps the later answer, then deletes the
// duplicate's rows in the same batch, so nothing is counted twice. Erase deletes a Person's rows.

import type { CoreDatabase } from "@composable-os/db";
import type { Answers, Questions } from "@composable-os/sdk";
import { journeySignalFires, journeySignalLeaves } from "@composable-os/sdk";
import { type CompiledQuery, type Kysely, sql } from "kysely";
import { getObject } from "../fields/index.ts";
import type { HandlerContext, RecordChange } from "../operation.ts";
import { jsonList } from "../records/common.ts";
import { isTimezone, ORG_TIMEZONE_SETTING } from "../settings.ts";
import { localParts } from "../time/local.ts";
import { idOf } from "./signals.ts";

/** One Person's net change to one counted signal's tally in a write. */
export interface TallyRow {
  person: string;
  signal: string;
  n: number;
}

/** The net tally changes `changes` make, per Person and counted signal (none at 0). */
export function talliesOf(changes: readonly RecordChange[]): TallyRow[] {
  const rows = new Map<string, TallyRow>();
  for (const change of changes) {
    if (change.action !== "create" && change.action !== "update") continue;
    const object = getObject(change.object);
    const counted = object?.signals?.filter((s) => s.counted);
    if (!counted?.length || !change.after) continue;
    const before = change.action === "create" ? null : (change.before ?? null);
    if (change.action === "update" && !before) continue;
    const field = object?.states?.field;
    for (const signal of counted) {
      const by = journeySignalFires(signal, field, before, change.after)
        ? 1
        : journeySignalLeaves(signal, field, before, change.after)
          ? -1
          : 0;
      const person = by ? idOf(change.after[signal.person] ?? before?.[signal.person]) : null;
      if (!person) continue;
      const key = `${person}\u0000${signal.id}`;
      const row = rows.get(key) ?? { person, signal: signal.id, n: 0 };
      row.n += by;
      rows.set(key, row);
    }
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
  const zone = row ? (JSON.parse(row.value) as unknown) : null;
  return typeof zone === "string" && isTimezone(zone) ? zone : "UTC";
}

/**
 * The statement keeping `changes`' tallies, for the write's batch: one upsert for all of them,
 * whatever their number; none when no counted signal moved. Adds go on the business's day of
 * `now`; a take-off goes on the Person's latest day with a count (none: nothing to take off).
 */
export async function tallyStatements(
  db: Kysely<CoreDatabase>,
  changes: readonly RecordChange[],
  info: { bulk: boolean; now: string },
): Promise<CompiledQuery[]> {
  const rows = talliesOf(changes);
  if (!rows.length) return [];
  const day = localParts(info.now, await businessZone(db)).date;
  const json = JSON.stringify(rows.map((r) => [r.person, r.signal, r.n]));
  return [
    sql`WITH r (p, s, d) AS (
        SELECT json_extract(value, '$[0]'), json_extract(value, '$[1]'), json_extract(value, '$[2]')
        FROM json_each(${json})),
      x (p, s, d, day) AS (
        SELECT p, s, d, CASE WHEN d > 0 THEN ${day} ELSE (SELECT max(t.day) FROM core_person_tally t
          WHERE t.person_id = r.p AND t.signal = r.s AND t.n > 0) END FROM r)
      INSERT INTO core_person_tally (person_id, signal, day, n, bulk)
      SELECT p, s, day, d, CASE WHEN d > 0 THEN d * ${info.bulk ? 1 : 0} ELSE 0 END
      FROM x WHERE day IS NOT NULL
      ON CONFLICT (person_id, signal, day) DO UPDATE SET
        n = max(0, core_person_tally.n + excluded.n),
        bulk = min(max(0, core_person_tally.n + excluded.n), core_person_tally.bulk + excluded.bulk)`.compile(
      db,
    ),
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
      SELECT ${personId}, json_extract(value, '$[0]'), json_extract(value, '$[1]'), ${form.object},
        ${form.id}, ${info.now}
      FROM json_each(${JSON.stringify(given)}) WHERE true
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
      SELECT ${survivorId}, signal, day, n, bulk FROM core_person_tally WHERE person_id = ${mergedId}
      ON CONFLICT (person_id, signal, day) DO UPDATE SET
        n = core_person_tally.n + excluded.n, bulk = core_person_tally.bulk + excluded.bulk`.compile(
      ctx.db,
    ),
    ctx.db.deleteFrom("core_person_tally").where("person_id", "=", mergedId),
    sql`INSERT INTO core_person_answer (person_id, question_key, value, form_object, form_id, at)
      SELECT ${survivorId}, question_key, value, form_object, form_id, at FROM core_person_answer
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

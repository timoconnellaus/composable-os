// Health checks when People are merged, erased, or past the day their answers are kept to (stage
// 177, ADR 2374).
//
// Erasing somebody deletes what they answered on a health form at once, except what a decision was
// made from: the answers, the letters and the decisions of a check are kept, without their name,
// for as long as the business says (7 years; a child's until they are 25, when that is later), and
// the erase's screen says so. The database refuses to delete a check before its date (migration
// 2570), and the daily purge deletes all of it together.
import type { CoreDatabase } from "@composable-os/db";
import { type Kysely, sql } from "kysely";
import { isMinor, peopleFacts } from "../agreements/due.ts";
import type { HandlerContext } from "../operation.ts";
import { jsonList } from "../records/common.ts";
import { loadHealthSettings } from "./settings.ts";

type Db = Kysely<CoreDatabase>;

/** What the host calls a letter in `core_member_file`: a private file on what was sent. */
export const HEALTH_LETTER = "health_letter";

/** What a merge moves: every check of the duplicate, its emails, and the letters' owner. */
export function queueMergeHealth(ctx: HandlerContext, survivorId: string, mergedId: string): void {
  ctx.write(
    ctx.db
      .updateTable("core_health_check")
      .set((eb) => ({ person_id: survivorId, rev: eb("rev", "+", 1) }))
      .where("person_id", "=", mergedId),
    ctx.db
      .updateTable("core_health_mail")
      .set({ person_id: survivorId })
      .where("person_id", "=", mergedId),
  );
}

function yearsAfter(iso: string, years: number): string {
  const at = new Date(iso);
  at.setUTCFullYear(at.getUTCFullYear() + years);
  return at.toISOString();
}

/** Until when each of `personIds` with a check has it kept, erased now. */
async function keptUntilFor(
  db: Db,
  personIds: readonly string[],
  now: string,
): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const { rows } = await sql<{ id: string; first: string; born: string | null }>`
    SELECT c.person_id AS id, min(c.opened_at) AS first,
      (SELECT CAST(b.birth_date AS text) FROM core_person_birth_date b
        WHERE b.person_id = c.person_id) AS born
    FROM core_health_check c WHERE c.person_id IN ${jsonList(personIds)}
    GROUP BY c.person_id`.execute(db);
  if (!rows.length) return out;
  const { keepYears, childrenUntil } = await loadHealthSettings(db);
  const facts = await peopleFacts(
    db,
    rows.map((r) => r.id),
    now,
  );
  const usual = yearsAfter(now, keepYears);
  for (const { id, first, born } of rows) {
    const person = facts.get(id);
    // A child when any of it was given, or now. With no date of birth held, the longest it can be.
    const wasChild = born !== null && yearsAfter(`${born}T00:00:00.000Z`, 18) > first;
    const child = wasChild || (person !== undefined && isMinor(person));
    const grown = !child
      ? usual
      : yearsAfter(born === null ? now : `${born}T00:00:00.000Z`, childrenUntil);
    out.set(id, grown > usual ? grown : usual);
  }
  return out;
}

/** What an erase keeps, for the screen that confirms it: how many forms, and until when. */
export async function healthErasePreview(
  db: Db,
  personIds: readonly string[],
  now: string,
): Promise<{ checks: number; answers: number; letters: number; until: string | null }> {
  const people = jsonList(personIds);
  const { rows } = await sql<{ checks: number; answers: number; letters: number }>`SELECT
      (SELECT count(*) FROM core_health_check WHERE person_id IN ${people}) AS checks,
      (SELECT count(*) FROM core_agreement_answer n WHERE n.acceptance_id IN
        (SELECT acceptance_id FROM core_health_check WHERE person_id IN ${people})) AS answers,
      (SELECT count(*) FROM core_health_sent s JOIN core_health_check c ON c.id = s.check_id
        WHERE c.person_id IN ${people} AND s.file_id IS NOT NULL) AS letters`.execute(db);
  const until = [...(await keptUntilFor(db, personIds, now)).values()].sort().at(-1) ?? null;
  return {
    checks: Number(rows[0]?.checks ?? 0),
    answers: Number(rows[0]?.answers ?? 0),
    letters: Number(rows[0]?.letters ?? 0),
    until,
  };
}

/**
 * Queues the erase of `personIds`' checks: kept without them until their date. Before the answers
 * are deleted (agreements/people.ts), which passes by those a kept check was read from.
 */
export async function queueEraseHealth(
  ctx: HandlerContext,
  personIds: readonly string[],
  addresses: readonly string[],
): Promise<void> {
  const people = jsonList(personIds);
  const accounts = await ctx.db
    .selectFrom("core_customer")
    .select("id")
    .where("person_id", "in", personIds)
    .execute();
  const kept = await keptUntilFor(ctx.db, personIds, ctx.now);
  for (const [personId, until] of kept) {
    ctx.write(
      // A letter is the business's to keep now: it has no Person, and nobody's account opens it.
      sql`UPDATE core_member_file SET person_id = NULL WHERE object_type = ${HEALTH_LETTER}
        AND person_id = ${personId}`.compile(ctx.db),
      sql`DELETE FROM core_notifications WHERE dedupe_key IN (SELECT 'health:' || id
        FROM core_health_check WHERE person_id = ${personId})`.compile(ctx.db),
      ctx.db
        .updateTable("core_health_check")
        .set((eb) => ({
          person_id: null,
          erased_at: ctx.now,
          keep_until: until,
          waiting_since: null,
          rev: eb("rev", "+", 1),
        }))
        .where("person_id", "=", personId),
    );
  }
  ctx.write(
    ctx.db.deleteFrom("core_health_mail").where("person_id", "in", people),
    // A parent erased: the emails about their child that went to them.
    ...(addresses.length
      ? [
          sql`DELETE FROM core_health_mail WHERE lower(to_address) IN ${jsonList(
            addresses.map((a) => a.toLowerCase()),
          )}`.compile(ctx.db),
        ]
      : []),
    // Their accounts as they are now: the erase may have deleted them earlier in the same batch.
    sql`UPDATE core_health_sent SET sent_by = NULL
      WHERE sent_by IN ${jsonList(accounts.map((a) => a.id))}`.compile(ctx.db),
  );
}

/** What the daily purge deletes at most in one go. */
export const PURGE_HEALTH_MAX = 100;

export async function healthPurgeDue(
  db: Db,
  now: string,
  limit: number,
): Promise<{ id: string; acceptance_id: string | null }[]> {
  return db
    .selectFrom("core_health_check")
    .select(["id", "acceptance_id"])
    .where("keep_until", "is not", null)
    .where("keep_until", "<=", now)
    .orderBy("keep_until")
    .limit(limit)
    .execute();
}

/** Queues the delete of checks past their date, with their letters and the answers they were read from. */
export function queuePurgeHealth(
  ctx: HandlerContext,
  due: readonly { id: string; acceptance_id: string | null }[],
): void {
  const checks = jsonList(due.map((d) => d.id));
  const acceptances = due.flatMap((d) => (d.acceptance_id ? [d.acceptance_id] : []));
  ctx.write(
    // Deleting a file's row queues its stored bytes for the bucket (migration 2300).
    sql`DELETE FROM core_member_file WHERE object_type = ${HEALTH_LETTER} AND id IN
      (SELECT file_id FROM core_health_sent WHERE check_id IN ${checks})`.compile(ctx.db),
    sql`DELETE FROM core_agreement_answer WHERE acceptance_id IN ${jsonList(acceptances)}
      AND acceptance_id IN (SELECT id FROM core_agreement_acceptance WHERE erased_at IS NOT NULL)
      AND acceptance_id NOT IN (SELECT acceptance_id FROM core_health_check
        WHERE acceptance_id IS NOT NULL AND id NOT IN ${checks})`.compile(ctx.db),
    sql`DELETE FROM core_health_check WHERE id IN ${checks}`.compile(ctx.db),
  );
}

// Proof that someone is one of the people a price is for (stage 170, ADR 2301): a student, a
// senior, someone who works at a company the business has an arrangement with. The business says
// what counts and for how long; a person sends theirs or shows it at the desk; staff say yes with a
// last day, and until then nothing is theirs. A price stands on it through `core_subscription_deal`
// (subscriptions/deals.ts), which is looked at again whenever a proof is decided or ends.
import type { CoreDatabase } from "@composable-os/db";
import { type Kysely, type Selectable, sql } from "kysely";
import { businessDayAt } from "../ages/store.ts";
import { newId } from "../ids.ts";
import type { HandlerContext } from "../operation.ts";
import { dropProofCards } from "../photos/store.ts";
import { jsonList } from "../records/common.ts";
import { lookAgain } from "../subscriptions/deals.ts";
import { addLocalDays, parseLocalDate } from "../time/local.ts";
import { queueProofMail } from "./mail.ts";

type Db = Kysely<CoreDatabase>;
export type ProofKindRow = Selectable<CoreDatabase["core_proof_kind"]>;
export type ProofRow = Selectable<CoreDatabase["core_person_proof"]>;

/** How long before a proof ends its person is told. */
export const PROOF_NOTICE_DAYS = 28;
/** The most proofs one tick ends, and tells about. */
const PROOFS_A_TICK = 100;

const iso = (d: { year: number; month: number; day: number }) =>
  `${d.year}-${String(d.month).padStart(2, "0")}-${String(d.day).padStart(2, "0")}`;
const daysIn = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate();

/** `day` plus a number of days, both calendar days. */
export function dayPlus(day: string, days: number): string {
  const date = parseLocalDate(day);
  return date ? iso(addLocalDays(date, days)) : day;
}

/** The last day a yes given on `today` counts: so many months on, or the next such day. */
export function goodUntil(
  kind: Pick<ProofKindRow, "lasts" | "months" | "until_month" | "until_day">,
  today: string,
): string {
  const from = parseLocalDate(today) ?? { year: 2000, month: 1, day: 1 };
  if (kind.lasts === "until" && kind.until_month && kind.until_day) {
    const month = Number(kind.until_month);
    const on = (year: number) =>
      iso({ year, month, day: Math.min(Number(kind.until_day), daysIn(year, month)) });
    return on(from.year) >= today ? on(from.year) : on(from.year + 1);
  }
  const index = from.month - 1 + Number(kind.months ?? 12);
  const year = from.year + Math.floor(index / 12);
  const month = (index % 12) + 1;
  return iso({ year, month, day: Math.min(from.day, daysIn(year, month)) });
}

export interface ProofYes {
  personId: string;
  kind: ProofKindRow;
  until: string;
  by: string;
  today: string;
}

/** Ends the proof of this kind that counts now, for the one that takes its place. */
function endApproved(ctx: HandlerContext, personId: string, kindId: string): void {
  ctx.write(
    ctx.db
      .updateTable("core_person_proof")
      .set((eb) => ({ state: "ended", rev: eb("rev", "+", 1) }))
      .where("person_id", "=", personId)
      .where("kind_id", "=", kindId)
      .where("state", "=", "approved"),
  );
}

/** Told of its end already by the yes itself, when that is soon. */
const toldNow = (until: string, today: string, now: string) =>
  until <= dayPlus(today, PROOF_NOTICE_DAYS) ? now : null;

/** A yes to a proof someone sent (`proof`), or shown at the desk (none). */
export async function queueProofYes(
  ctx: HandlerContext,
  yes: ProofYes,
  proof: ProofRow | null,
): Promise<string> {
  endApproved(ctx, yes.personId, yes.kind.id);
  const decided = {
    state: "approved" as const,
    good_until: yes.until,
    decided_by: yes.by,
    decided_at: ctx.now,
    words: null,
    told_at: toldNow(yes.until, yes.today, ctx.now),
  };
  const id = proof?.id ?? newId("personProof");
  if (proof) {
    ctx.write(
      ctx.db
        .updateTable("core_person_proof")
        .set((eb) => ({ ...decided, rev: eb("rev", "+", 1) }))
        .where("id", "=", proof.id)
        .where("state", "=", "waiting"),
    );
  } else {
    // One they sent as well, and nobody had looked at, is answered by this.
    ctx.write(
      ctx.db
        .updateTable("core_person_proof")
        .set((eb) => ({ state: "ended", rev: eb("rev", "+", 1) }))
        .where("person_id", "=", yes.personId)
        .where("kind_id", "=", yes.kind.id)
        .where("state", "=", "waiting"),
      ctx.db.insertInto("core_person_proof").values({
        id,
        person_id: yes.personId,
        kind_id: yes.kind.id,
        sent_by: "staff",
        sent_at: ctx.now,
        ...decided,
      }),
    );
  }
  // The picture of the card goes with the answer: nothing of it is kept.
  dropProofCards(ctx, [yes.personId]);
  lookAgain(ctx, [yes.personId]);
  if (proof) await queueProofMail(ctx, "proof_approved", { id, personId: yes.personId });
  return id;
}

/** What is due about proofs now. */
export async function anyProofDue(db: Db, now: string): Promise<boolean> {
  const today = await businessDayAt(db, now);
  const { rows } = await sql<{ due: boolean }>`SELECT EXISTS (
    SELECT 1 FROM core_person_proof WHERE state = 'approved' AND (good_until < ${today}
      OR (told_at IS NULL AND good_until <= ${dayPlus(today, PROOF_NOTICE_DAYS)}))) AS due`.execute(
    db,
  );
  return Boolean(rows[0]?.due);
}

/** Ends the proofs whose last day has passed, and tells people of the ones that end in 4 weeks. */
export async function sweepProofs(ctx: HandlerContext): Promise<{ ended: number; told: number }> {
  const today = await businessDayAt(ctx.db, ctx.now);
  const over = await ctx.db
    .selectFrom("core_person_proof")
    .select(["id", "person_id"])
    .where("state", "=", "approved")
    .where("good_until", "<", today)
    .orderBy("good_until")
    .limit(PROOFS_A_TICK)
    .execute();
  if (over.length) {
    ctx.write(
      ctx.db
        .updateTable("core_person_proof")
        .set((eb) => ({ state: "ended", rev: eb("rev", "+", 1) }))
        .where("id", "in", jsonList(over.map((row) => row.id)))
        .where("state", "=", "approved"),
    );
    lookAgain(ctx, [...new Set(over.map((row) => row.person_id))]);
  }
  const soon = await ctx.db
    .selectFrom("core_person_proof")
    .select(["id", "person_id"])
    .where("state", "=", "approved")
    .where("told_at", "is", null)
    .where("good_until", ">=", today)
    .where("good_until", "<=", dayPlus(today, PROOF_NOTICE_DAYS))
    .orderBy("good_until")
    .limit(PROOFS_A_TICK)
    .execute();
  for (const row of soon) {
    await queueProofMail(ctx, "proof_ending", { id: row.id, personId: row.person_id });
  }
  if (soon.length) {
    ctx.write(
      ctx.db
        .updateTable("core_person_proof")
        .set({ told_at: ctx.now })
        .where("id", "in", jsonList(soon.map((row) => row.id)))
        .where("told_at", "is", null),
    );
  }
  return { ended: over.length, told: soon.length };
}

/**
 * The merged Person's proof, postcode and emails become the survivor's. Where both hold a kind, the
 * survivor's stays and the other is over.
 */
export function queueMergeProof(ctx: HandlerContext, survivorId: string, mergedId: string): void {
  ctx.write(
    sql`UPDATE core_person_proof m SET state = 'ended', rev = rev + 1
      WHERE m.person_id = ${mergedId} AND m.state IN ('waiting', 'approved') AND EXISTS (
        SELECT 1 FROM core_person_proof s WHERE s.person_id = ${survivorId}
          AND s.kind_id = m.kind_id AND s.state = m.state)`.compile(ctx.db),
    ctx.db
      .updateTable("core_person_proof")
      .set((eb) => ({ person_id: survivorId, rev: eb("rev", "+", 1) }))
      .where("person_id", "=", mergedId),
    ctx.db
      .updateTable("core_offer_mail")
      .set({ person_id: survivorId })
      .where("person_id", "=", mergedId),
    sql`INSERT INTO core_person_postcode (person_id, postcode, given_by, set_by, set_at)
      SELECT ${survivorId}, postcode, given_by, set_by, set_at FROM core_person_postcode
      WHERE person_id = ${mergedId} ON CONFLICT (person_id) DO NOTHING`.compile(ctx.db),
    ctx.db.deleteFrom("core_person_postcode").where("person_id", "=", mergedId),
  );
  dropProofCards(ctx, [survivorId, mergedId]);
  lookAgain(ctx, [survivorId, mergedId]);
}

/** Deletes People's proof, postcodes and the emails about them. */
export function queueEraseProof(ctx: HandlerContext, personIds: readonly string[]): void {
  if (!personIds.length) return;
  const erased = jsonList(personIds);
  ctx.write(
    ctx.db.deleteFrom("core_offer_mail").where("person_id", "in", erased),
    ctx.db.deleteFrom("core_person_proof").where("person_id", "in", erased),
    ctx.db.deleteFrom("core_person_postcode").where("person_id", "in", erased),
  );
  dropProofCards(ctx, personIds);
}

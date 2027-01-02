// How far one friend has got (stage 189, ADR 2490). The host looks at each until nothing about it can
// change: whether they joined, whether they are still here once their time is up, and then what both
// are given, in one batch.
import { type CoreDatabase, jsonColumn } from "@composable-os/db";
import type { Kysely } from "kysely";
import type { HandlerContext } from "../operation.ts";
import { monthsBefore } from "../who-can/facts.ts";
import { addReward } from "./give.ts";
import {
  alsoThem,
  type Holding,
  holdingsOf,
  type Standing,
  standingOf,
  wasAMember,
  whoTyped,
} from "./joined.ts";
import type { Referral } from "./link.ts";
import { tellPerson } from "./mail.ts";
import type { FriendTerms } from "./settings.ts";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const later = (now: string, ms: number) => new Date(Date.parse(now) + ms).toISOString();

/** Whether joining on this counts for a friend: a trial's plan does, once it is paid for. */
export const counts = (
  terms: Pick<FriendTerms, "plans">,
  held: Pick<Holding, "plan" | "recurring">,
) => (terms.plans === null ? held.recurring : terms.plans.includes(held.plan));

/** What the next look finds. `wait`: nothing yet. */
export type Step =
  | { to: "wait"; readyAt?: string | null }
  | { to: "late" | "left" | "second" }
  | { to: "not_new"; personId: string }
  | { to: "joined"; personId: string; held: Holding; since: string; readyAt: string | null }
  | { to: "given"; personId: string };

/** When what they were promised is due, by how they stand; null while that has no day. */
export function readyAt(terms: FriendTerms, standing: Standing): string | null {
  if (!standing.since || terms.stay.unit === "payments") return null;
  const days = later(standing.since, terms.stay.count * DAY);
  return typeof standing.cooling === "string" && standing.cooling > days ? standing.cooling : days;
}

const isReady = (terms: FriendTerms, standing: Standing, now: string) => {
  if (standing.cooling !== false || standing.unpaid || !standing.since) return false;
  if (terms.stay.unit === "payments") return standing.payments >= terms.stay.count;
  const at = readyAt(terms, standing);
  return at !== null && at <= now;
};

/** Whether another link of the same friend's counts: it did already, or it was used before this one. */
async function cameThroughAnother(
  ctx: Pick<HandlerContext, "db" | "now" | "principal">,
  row: Referral,
  people: readonly string[],
): Promise<boolean> {
  const others = await ctx.db
    .selectFrom("core_referral")
    .selectAll()
    .where("id", "!=", row.id)
    .where((eb) =>
      eb.or([
        eb.and([eb("person_id", "in", [...people]), eb("state", "in", ["joined", "given"])]),
        eb.and([
          eb("state", "=", "invited"),
          eb("used_at", "<", row.used_at),
          eb(eb.fn("lower", ["first_name"]), "=", row.first_name.toLowerCase()),
        ]),
      ]),
    )
    .orderBy("used_at")
    .limit(50)
    .execute();
  for (const other of others) {
    if (other.state !== "invited") return true;
    const step = await nextStep(ctx, other);
    if (step.to === "joined" && people.includes(step.personId)) return true;
  }
  return false;
}

export async function nextStep(
  ctx: Pick<HandlerContext, "db" | "now" | "principal">,
  row: Referral,
): Promise<Step> {
  const terms = jsonColumn<FriendTerms>(row.terms);
  const { db } = ctx;
  if (row.state === "invited") {
    const people = await alsoThem(db, row.person_id ? [row.person_id] : await whoTyped(db, row));
    const holdings = await holdingsOf(db, people, ctx.now);
    const [first] = people;
    if (first && wasAMember(holdings, row.used_at)) return { to: "not_new", personId: first };
    const held = holdings.find(
      (h) => h.live && h.from >= row.used_at && h.from < row.join_by && counts(terms, h),
    );
    if (held) {
      // Their other link, used with another address.
      if (await cameThroughAnother(ctx, row, people)) return { to: "second" };
      const standing = await standingOf(ctx, held);
      return {
        to: "joined",
        personId: held.personId,
        held,
        since: standing.since ?? held.from,
        readyAt: readyAt(terms, standing),
      };
    }
    // A day more: what they joined on may be written after the day it began.
    return row.join_by < later(ctx.now, -DAY) ? { to: "late" } : { to: "wait" };
  }
  if (row.state !== "joined" || !row.person_id) return { to: "left" };
  const holdings = (await holdingsOf(db, [row.person_id], ctx.now)).filter(
    (h) => h.live && counts(terms, h),
  );
  const held =
    holdings.find((h) => h.object === row.held_type && h.id === row.held_id) ?? holdings[0];
  if (!held) return { to: "left" };
  const standing = await standingOf(ctx, held);
  if (standing.paidBack) return { to: "left" };
  if (isReady(terms, standing, ctx.now)) return { to: "given", personId: row.person_id };
  return { to: "wait", readyAt: readyAt(terms, standing) };
}

/** Rewards a member had for friends in the 12 months before now. */
export async function hadThisYear(
  db: Kysely<CoreDatabase>,
  memberId: string,
  now: string,
): Promise<number> {
  const row = await db
    .selectFrom("core_reward")
    .select((eb) => eb.fn.countAll<number>().as("n"))
    .where("person_id", "=", memberId)
    .where("why", "=", "friend")
    .where("state", "!=", "taken_back")
    .where("created_at", ">", monthsBefore(now, 12))
    .executeTakeFirst();
  return Number(row?.n ?? 0);
}

/** Moves one on, in the calling operation's batch. False when there is nothing to do but look later. */
export async function moveReferral(ctx: HandlerContext, row: Referral): Promise<boolean> {
  const step = await nextStep(ctx, row);
  if (step.to === "wait") return false;
  const { db } = ctx;
  const set = (values: Partial<Referral>) =>
    ctx.write(
      db
        .updateTable("core_referral")
        .set({ ...values, updated_at: ctx.now } as never)
        .where("id", "=", row.id)
        .where("state", "=", row.state),
    );
  if (step.to === "joined") {
    set({
      state: "joined",
      person_id: step.personId,
      held_type: step.held.object,
      held_id: step.held.id,
      plan: step.held.plan,
      joined_at: step.since,
      ready_at: step.readyAt,
      check_at: ctx.now,
    });
    return true;
  }
  if (step.to !== "given") {
    set({
      state: step.to,
      ...(step.to === "not_new" ? { person_id: step.personId } : {}),
      settled_at: ctx.now,
      check_at: null,
    });
    if (step.to === "second" && row.member_id)
      await tellPerson(ctx, "second", row.id, row.member_id);
    return true;
  }
  const terms = jsonColumn<FriendTerms>(row.terms);
  const capped =
    row.member_id !== null &&
    terms.most !== null &&
    (await hadThisYear(db, row.member_id, ctx.now)) >= terms.most;
  set({ state: "given", settled_at: ctx.now, check_at: null, capped });
  if (row.member_id && !capped) {
    await addReward(
      ctx,
      { personId: row.member_id, why: "friend", referralId: row.id },
      terms.member,
    );
  }
  await addReward(
    ctx,
    { personId: step.personId, why: "joined", referralId: row.id },
    terms.friend,
  );
  return true;
}

/** The next look at one that waits: every hour, and once its time is up. */
export async function lookLater(
  db: Kysely<CoreDatabase>,
  row: Pick<Referral, "id" | "state">,
  now: string,
  ready: string | null | undefined,
): Promise<void> {
  const hour = later(now, HOUR);
  await db
    .updateTable("core_referral")
    .set({
      check_at: ready && ready > now && ready < hour ? ready : hour,
      ...(ready !== undefined ? { ready_at: ready } : {}),
    })
    .where("id", "=", row.id)
    .where("state", "=", row.state)
    .execute();
}

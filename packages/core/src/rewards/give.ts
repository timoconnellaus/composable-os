// What somebody is given (stage 189, ADR 2491): one row for each occasion, and then carried out. A gift
// at the desk and a visit to give away wait for whoever uses them; credit is given in the batch; money
// off and free time go on from here (offs.ts, free.ts).
import type { CoreDatabase, CoreRewardTable } from "@composable-os/db";
import { type Kysely, type Selectable, sql } from "kysely";
import { newId } from "../ids.ts";
import type { HandlerContext } from "../operation.ts";
import { loadOrderCurrency } from "../orders/settings.ts";
import { loadGeneralSettings } from "../settings.ts";
import { creditExpiry, endOfDayAfter } from "../stored-value/expiry.ts";
import { ensureCredit, issue } from "../stored-value/ledger.ts";
import type { SubscriptionRow } from "../subscriptions/events.ts";
import { addPeriods } from "../subscriptions/terms.ts";
import { beingTold } from "../subscriptions/told-rise.ts";
import { tellPerson } from "./mail.ts";
import { movingOn } from "./moving.ts";
import type { Give, Milestone } from "./settings.ts";

export type Reward = Selectable<CoreRewardTable>;
type Db = Kysely<CoreDatabase>;

export interface Occasion {
  personId: string;
  why: "friend" | "joined" | "milestone";
  referralId?: string;
  milestoneId?: string;
}

/** Writes what is given, in the calling batch. Nothing for "nothing", and for money with no currency. */
export async function addReward(
  ctx: HandlerContext,
  occasion: Occasion,
  give: Give | Milestone["give"],
): Promise<void> {
  if (give.what === "nothing") return;
  const money = give.what === "off" || give.what === "credit";
  const currency = money ? await loadOrderCurrency(ctx.db) : null;
  if (money && !currency) return;
  const id = newId("reward");
  const row: Reward = {
    id,
    person_id: occasion.personId,
    why: occasion.why,
    referral_id: occasion.referralId ?? null,
    milestone_id: occasion.milestoneId ?? null,
    what: give.what,
    amount: money ? give.amount : null,
    currency,
    count:
      give.what === "free"
        ? give.count
        : give.what === "credit" && "months" in give
          ? give.months
          : null,
    unit: give.what === "free" ? give.unit : null,
    words: give.what === "words" ? give.words : null,
    state: "waiting",
    left_amount: give.what === "off" ? give.amount : null,
    entry_id: null,
    subscription_id: null,
    moved_from: null,
    moved_to: null,
    approval_id: null,
    asked_at: null,
    asks: 0,
    asked_amount: null,
    answer: null,
    done_at: null,
    taken_by: null,
    taken_why: null,
    created_at: ctx.now,
    updated_at: ctx.now,
  };
  if (give.what === "credit" && currency) {
    row.entry_id = await giveCredit(ctx, row, give.amount);
    row.state = "done";
    row.done_at = ctx.now;
  }
  ctx.write(ctx.db.insertInto("core_reward").values(row));
  await tellPerson(ctx, "given", id, occasion.personId);
}

async function giveCredit(ctx: HandlerContext, row: Reward, amount: number): Promise<string> {
  const { timezone } = await loadGeneralSettings(ctx.db);
  return issue(ctx, {
    storedValueId: await ensureCredit(ctx, row.person_id, String(row.currency)),
    amount,
    rule: "reward",
    expiresAt: row.count
      ? endOfDayAfter(ctx.now, Number(row.count), timezone)
      : await creditExpiry(ctx.db, ctx.now),
  });
}

/** States a plan still has a payment coming in. */
export const COMING = ["trialing", "active", "past_due"] as const;

/** The plans somebody has or pays for, their own first. */
export async function plansOf(db: Db, personId: string): Promise<SubscriptionRow[]> {
  return db
    .selectFrom("core_subscription")
    .selectAll()
    .where((eb) =>
      eb.or([eb("holder_person_id", "=", personId), eb("payer_person_id", "=", personId)]),
    )
    .where("state", "in", [...COMING, "paused"])
    .orderBy(sql`(holder_person_id = ${personId}) DESC`)
    .orderBy("current_period_end")
    .orderBy("id")
    .execute();
}

const leaving = (sub: SubscriptionRow) =>
  Boolean(sub.cancel_at_period_end) || sub.cancel_at !== null || sub.stops_at !== null;

/** What the next payment of a plan asks for, at least: a price about to change is the lower of both. */
async function nextAmount(db: Db, sub: SubscriptionRow): Promise<number> {
  const change = await db
    .selectFrom("core_subscription_change")
    .select("to_amount")
    .where("subscription_id", "=", sub.id)
    .where("state", "in", ["requested", "waiting"])
    .executeTakeFirst();
  return Math.min(
    Number(sub.amount),
    ...(change?.to_amount != null ? [Number(change.to_amount)] : []),
    ...(sub.moves_at && sub.then_amount !== null ? [Number(sub.then_amount)] : []),
  );
}

/** A payment smaller than this can't be charged. */
const LEAST_CHARGE = 100;
/** As much of `left` as comes off a payment of `price`: all of it, or leaving one that can be charged. */
export function partOff(left: number, price: number): number {
  if (left >= price) return price;
  return price - left < LEAST_CHARGE ? Math.max(0, price - LEAST_CHARGE) : left;
}

const HOUR = 3_600_000;

/**
 * Carries a waiting one a step further, in the calling batch: puts a part of money off on a payment,
 * turns it into credit when none is coming, or says the day free time moves a payment to. False:
 * nothing can be done yet.
 */
export async function carryOn(ctx: HandlerContext, row: Reward): Promise<boolean> {
  if (row.state !== "waiting") return false;
  const { db } = ctx;
  const mine = db
    .updateTable("core_reward")
    .where("id", "=", row.id)
    .where("state", "=", "waiting");
  if (row.what === "off") {
    const left = Number(row.left_amount);
    if (left <= 0) return false;
    const open = await db
      .selectFrom("core_payment_off")
      .select("id")
      .where("reward_id", "=", row.id)
      .where("state", "=", "waiting")
      // One on a payment that wasn't made waits for that one.
      .where("invoice_ref", "is", null)
      .executeTakeFirst();
    if (open) return false;
    const plans = (await plansOf(db, row.person_id)).filter((s) => s.currency === row.currency);
    const coming = plans.filter((s) => !leaving(s));
    // Being paused, or waiting until they can train: there is a payment, only not yet.
    for (const sub of coming) {
      if (sub.state === "paused" || !sub.customer_ref) continue;
      const taken = await db
        .selectFrom("core_payment_off")
        .select("id")
        .where("subscription_id", "=", sub.id)
        .where("state", "=", "waiting")
        .where("invoice_ref", "is", null)
        .executeTakeFirst();
      if (taken) continue;
      const part = partOff(left, await nextAmount(db, sub));
      if (part <= 0) continue;
      ctx.write(
        db.insertInto("core_payment_off").values({
          id: newId("paymentOff"),
          reward_id: row.id,
          subscription_id: sub.id,
          amount: part,
          currency: String(row.currency),
          title: row.why === "friend" ? "Brought a friend" : "Joined through a friend",
          tax_code: sub.tax_code,
          state: "waiting",
          created_at: ctx.now,
        }),
        mine.set({ left_amount: left - part, updated_at: ctx.now }),
      );
      return true;
    }
    if (coming.length) return false;
    const entry = await giveCredit(ctx, row, left);
    ctx.write(
      mine.set({
        left_amount: 0,
        entry_id: entry,
        state: "done",
        done_at: ctx.now,
        updated_at: ctx.now,
      }),
    );
    return true;
  }
  if (row.what !== "free" || row.moved_to) return false;
  const plans = await plansOf(db, row.person_id);
  // Free time goes on their own plan; a parent's reward goes on what they pay for.
  const sub = plans.find((s) => !leaving(s));
  if (!sub) {
    ctx.write(mine.set({ state: "let_go", done_at: ctx.now, updated_at: ctx.now }));
    return true;
  }
  if (
    sub.state !== "active" ||
    !sub.current_period_end ||
    !sub.interval ||
    sub.moves_at !== null ||
    Date.parse(sub.current_period_end) < Date.parse(ctx.now) + HOUR ||
    (await busy(db, sub.id))
  ) {
    return false;
  }
  const count = Number(row.count);
  const to =
    row.unit === "payment"
      ? addPeriods(sub.current_period_end, sub.interval, Number(sub.interval_count) * count)
      : addPeriods(sub.current_period_end, row.unit === "month" ? "month" : "week", count);
  ctx.write(
    mine.set({
      subscription_id: sub.id,
      moved_from: sub.current_period_end,
      moved_to: to,
      asked_at: null,
      asks: 0,
      approval_id: null,
      asked_amount: null,
      answer: null,
      updated_at: ctx.now,
    }),
  );
  return true;
}

/** Something else is changing about the plan, or another reward is moving its payment. */
const busy = async (db: Db, subscriptionId: string): Promise<boolean> =>
  Boolean(await movingOn(db, subscriptionId)) || otherChange(db, subscriptionId);

/**
 * A change or a pause asked for, a first payment that waits for a health answer, or a message on its
 * way that says which payment is the first at a new price.
 */
export async function otherChange(db: Db, subscriptionId: string): Promise<boolean> {
  const [change, waits, told] = await Promise.all([
    db
      .selectFrom("core_subscription_change")
      .select("id")
      .where("subscription_id", "=", subscriptionId)
      .where("state", "in", ["requested", "waiting"])
      .executeTakeFirst(),
    db
      .selectFrom("core_health_wait")
      .select("subscription_id")
      .where("subscription_id", "=", subscriptionId)
      .where("state", "=", "waiting")
      .executeTakeFirst(),
    beingTold(db, subscriptionId),
  ]);
  return Boolean(change ?? waits) || told;
}

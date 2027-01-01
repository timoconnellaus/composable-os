// Plan changes and pauses (stage 32b, decisions 10, 11 and 12; ADRs 0530 and 0531). The provider
// runs both; the host asks it, through the payments gatekeeper, and moves nothing until a verified
// read shows what happened (events.ts calls `followChange` in each event's batch).
//
//   an upgrade      the new plan costs more: the provider charges the rest of the period at once,
//                   prorated, and applies the new price only once that charge is paid (a pending
//                   update). The member holds the new plan from the read that shows the new price.
//   a downgrade     costs the same or less: nothing is prorated or refunded; the provider charges
//                   the new price from the next invoice. The member keeps the plan paid for until
//                   the period the provider showed it in ends, and holds the new one from the read
//                   of the next period.
//                   A price paid at another time than the one it leaves (every 2 weeks to every
//                   month) always waits so, dearer or not, and starts its own schedule then.
//   a move          the price agreed at joining to follow a short one (stage 151, ADR 2111): the
//                   host asks for it by itself (moves.ts), followed here as a downgrade is.
//   a pause         for a set time, by the rules of pausing.ts: the provider's own pause
//                   (status `paused`: no invoices; the host gives and spends nothing), resumed by
//                   the provider on its date with a new period, charged less the unused time of the
//                   period it was paused in. Ended early or withdrawn before it starts, or its end moved.
//
// Each is a row of core_subscription_change, written in the operation's batch before the provider
// is asked (the call is made after the commit, so two asked at once ask the provider once: the
// open-change index refuses the second batch). A dry run commits nothing and so changes nothing at
// the provider; it may make the one read of the subscription a lost renewal needs (`requireActive`).
//
// One definition of "open" (review of 32b): state requested or waiting, and `expires_at` ahead
// (`isOpen`). Every reader here and in events.ts takes the change through `openChange`, and a row
// found past it is closed as lapsed in the reader's batch; the subscription view's `change_state`
// says the same in SQL. What came of each provider call is kept on the row (`call_outcome`,
// `end_outcome`), written with an audit row: only a refusal closes a change; an unknown outcome
// leaves it open for verified reads to decide, until it expires.
import { type CoreDatabase, type CoreSubscriptionChangeTable, flag } from "@composable-os/db";
import { AGE_RULES, type Anyway, NEEDS_RULE } from "@composable-os/sdk";
import { formatDay } from "@composable-os/sdk/display";
import type { Kysely, Selectable } from "kysely";
import { enforceAgesPurchase } from "../ages/enforce.ts";
import { ConflictError, ValidationError } from "../errors.ts";
import { getObject } from "../fields/index.ts";
import { newId } from "../ids.ts";
import { enforceNeedsPurchase } from "../needs/enforce.ts";
import { type AfterCommit, afterCommit, type HandlerContext } from "../operation.ts";
import type { ProviderInvoice, ProviderSubscription } from "../orders/gateway.ts";
import { callSubscriptionGatekeeper, paymentsTarget } from "../orders/gateway.ts";
import { grantFieldValue, readGrantItem } from "../orders/grants.ts";
import { formatMoney, priceLines } from "../orders/orders.ts";
import { letPast } from "../records/anyway.ts";
import { callerOf } from "../records/transitions.ts";
import { changeBeforeFreeTime, movingOn, standingOfMove } from "../rewards/moving.ts";
import { loadGeneralSettings } from "../settings.ts";
import { enforceWhoPurchase, WHO_RULES } from "../who-can/enforce.ts";
import { changedDeal, writeNextDeal } from "./deals.ts";
import type { SubscriptionRow } from "./events.ts";
import { expectedLeaving } from "./leaving-parts.ts";
import { type LeaveTerms, storedLeaveTerms } from "./leaving-terms.ts";
import { MAX_PAUSE_DAYS } from "./pause-terms.ts";
import type { ExpectedPart } from "./periods.ts";
import type { PriceInterval } from "./prices.ts";
import { priceItem } from "./prices.ts";
import { addLocalLength } from "./terms.ts";

export type ChangeRow = Selectable<CoreSubscriptionChangeTable>;
export type CallOutcome = "sent" | "pending" | "unknown" | "refused";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** An asked change the provider has not shown within a day is lapsed: a pending update expires in 23 hours. */
export const ASKED_LIFE_MS = DAY;
/** A waiting downgrade the provider's renewal has not shown within a week of its period's end. */
export const WAITING_LIFE_MS = 7 * DAY;
/** A paid upgrade's prorated charge is matched for two days after the upgrade applied. */
const PRORATION_MATCH_MS = 2 * DAY;
/**
 * A verified read that arrives late (the provider retries a webhook for days) and matches a change
 * that lapsed meanwhile is followed as that change, for this long after it lapsed (review of 32b).
 */
export const LATE_READ_MS = 3 * DAY;
/** What a price is to the provider: how much, and every how many of which interval. */
export interface PriceTerms {
  amount: number;
  interval: PriceInterval;
  count: number;
}

export const termsOf = (
  row: Pick<SubscriptionRow, "amount" | "interval" | "interval_count">,
): PriceTerms => ({ amount: row.amount, interval: row.interval, count: row.interval_count });

/** Whether a verified read shows exactly this price. */
export function showsTerms(read: ProviderSubscription, terms: PriceTerms): boolean {
  return (
    read.amount === terms.amount &&
    // A read with no interval says nothing of it (ADR 0485).
    (read.interval === null ||
      (read.interval === terms.interval && read.intervalCount === terms.count))
  );
}

const paidAlike = (a: PriceTerms, b: PriceTerms) =>
  a.interval === b.interval && a.count === b.count;

/** "2 weeks", "month": how often a price is paid, for words to staff. */
export const everyWords = (interval: string | null, count: number): string =>
  !interval ? "period" : count === 1 ? interval : `${count} ${interval}s`;

/** The new price a plan change or a move asks for; null for a pause. */
function toTerms(row: SubscriptionRow, change: ChangeRow): PriceTerms | null {
  if (change.to_amount === null) return null;
  return {
    amount: change.to_amount,
    interval: change.to_interval ?? row.interval,
    count: change.to_interval_count ?? row.interval_count,
  };
}

/** Nothing agreed for later: a subscription whose price does not move, or has. */
export const NO_MOVE = {
  moves_at: null,
  then_plan_id: null,
  then_plan_title: null,
  then_price_id: null,
  then_amount: null,
  then_interval: null,
  then_interval_count: null,
} as const;

const later = (a: string | null, b: string | null): string | null =>
  !a ? b : !b ? a : Date.parse(a) > Date.parse(b) ? a : b;

/**
 * What leaving takes after a plan change (ADR 2210): the new plan's terms. While the contract they
 * joined on is the one that holds, leaving inside it costs what they agreed to then.
 */
function changedLeaveTerms(
  row: SubscriptionRow,
  terms: LeaveTerms | null,
  committed: string | null,
): string | null {
  const had = storedLeaveTerms(row.leave_terms);
  if (!terms && !had) return null;
  const old =
    had && row.committed_until && later(row.committed_until, committed) === row.committed_until;
  return JSON.stringify({
    ...(terms ?? { notice: null, tellDays: 0, early: null, reasons: [] }),
    ...(old ? { early: had.early, reasons: had.reasons } : {}),
    payments: null,
  } satisfies LeaveTerms);
}

const plus = (iso: string, ms: number) => new Date(Date.parse(iso) + ms).toISOString();

/** Whether a change is open and still trusted: asked or waiting, and not past its life. */
export function isOpen(change: ChangeRow, now: string): boolean {
  return (
    (change.state === "requested" || change.state === "waiting") &&
    Date.parse(change.expires_at) > Date.parse(now)
  );
}

/**
 * The subscription's change in the requested or waiting state: `open` when it is still trusted,
 * `stale` when it is past its life (the caller closes it as lapsed in its own batch).
 */
export async function openChange(
  db: Kysely<CoreDatabase>,
  subscriptionId: string,
  now: string,
): Promise<{ open: ChangeRow | null; stale: ChangeRow | null }> {
  const row =
    (await db
      .selectFrom("core_subscription_change")
      .selectAll()
      .where("subscription_id", "=", subscriptionId)
      .where("state", "in", ["requested", "waiting"])
      .executeTakeFirst()) ?? null;
  if (!row) return { open: null, stale: null };
  return isOpen(row, now) ? { open: row, stale: null } : { open: null, stale: row };
}

/** Closes a change found past its life, as lapsed, in the calling batch. */
export function closeStale(ctx: HandlerContext, stale: ChangeRow | null): void {
  if (!stale) return;
  ctx.write(
    ctx.db
      .updateTable("core_subscription_change")
      .set({ state: "lapsed", action_url: null, updated_at: ctx.now })
      .where("id", "=", stale.id)
      .where("state", "=", stale.state),
  );
}

/**
 * A change that stopped being trusted (past its life, or lapsed) that a late verified read still
 * shows (review of 32b): the provider took it before its life ran out, and the event that says so
 * arrived after. Followed as that change, within `LATE_READ_MS` of its life's end, and never one the
 * provider refused or staff withdrew:
 * - an upgrade, only with its subscription-update invoice paid in this event, at most the price
 *   difference (the pending update applies only once paid);
 * - a downgrade, when the read shows its price;
 * - a pause, when the read shows the subscription paused.
 * Returns the change as it is to be followed (asked again, with a fresh life), and writes that in
 * the event's batch, or null.
 */
export async function lateChange(
  ctx: HandlerContext,
  row: SubscriptionRow,
  read: ProviderSubscription,
  invoice: Pick<ProviderInvoice, "amountPaid" | "billingReason" | "status"> | undefined,
  paid: boolean,
): Promise<ChangeRow | null> {
  const change =
    (await ctx.db
      .selectFrom("core_subscription_change")
      .selectAll()
      .where("subscription_id", "=", row.id)
      .orderBy("requested_at", "desc")
      .executeTakeFirst()) ?? null;
  // Only the newest change of the subscription (round three): when anything newer was applied,
  // withdrawn or refused, nothing older is revived.
  if (!change || isOpen(change, ctx.now)) return null;
  if (!["requested", "waiting", "lapsed"].includes(change.state)) return null;
  if (change.call_outcome === "refused") return null;
  if (Date.parse(change.expires_at) + LATE_READ_MS < Date.parse(ctx.now)) return null;
  const to = toTerms(row, change);
  const shown = read.currency === row.currency && to !== null && showsTerms(read, to);
  const shows =
    change.kind === "pause"
      ? // The read carries no resume date: a pause is matched only while its own window is open,
        // started (or due) and not past the date it resumes on.
        read.status === "paused" &&
        change.pause_until !== null &&
        Date.parse(ctx.now) < Date.parse(change.pause_until) &&
        Date.parse(read.observedAt) >= Date.parse(change.pause_from ?? change.requested_at)
      : change.kind !== "upgrade"
        ? shown
        : shown &&
          paid &&
          invoice?.billingReason === "subscription_update" &&
          change.to_amount !== null &&
          invoice.amountPaid > 0 &&
          invoice.amountPaid <= change.to_amount - change.from_amount;
  if (!shows) return null;
  const revived: ChangeRow = {
    ...change,
    state: change.kind !== "upgrade" && change.state === "waiting" ? "waiting" : "requested",
    expires_at: plus(ctx.now, ASKED_LIFE_MS),
  };
  ctx.write(
    ctx.db
      .updateTable("core_subscription_change")
      .set({ state: revived.state, expires_at: revived.expires_at, updated_at: ctx.now })
      .where("id", "=", change.id)
      .where("state", "=", change.state),
  );
  return revived;
}

function requestedBy(ctx: HandlerContext): string {
  const caller = ctx.principal;
  return caller.kind === "customer"
    ? `customer:${caller.customerId}`
    : caller.kind === "staff"
      ? `staff:${caller.userId}`
      : "public";
}

/** The subscription's one open change slot: refused when a change is open; a stale one is closed. */
async function claimChangeSlot(
  ctx: HandlerContext,
  row: SubscriptionRow,
): Promise<() => Promise<void>> {
  const { open, stale } = await openChange(ctx.db, row.id, ctx.now);
  closeStale(ctx, stale);
  // Free time on its way to the plan waits for the change (ADR 2491). After the commit, what it
  // answers withdraws the approval that one waited for.
  if (!open) return changeBeforeFreeTime(ctx, row.id);
  throw new ConflictError(
    open.kind === "pause"
      ? "A pause is already asked for on this subscription: end or withdraw it first"
      : open.state === "waiting"
        ? `This subscription already changes to ${open.to_plan_title} when its period ends, on ${open.effective_at?.slice(0, 10)}`
        : `A change to ${open.to_plan_title} is waiting for the payment provider`,
    { subscription: row.id, change: open.id, rule: "change_open" },
  );
}

/**
 * Refused unless the subscription is active, not set to end and priced. When the host's period has
 * ended (a renewal event not arrived, or lost), the provider is read once through the gatekeeper,
 * as the host (review of 32b), and the change proceeds from its period; the host's record is not
 * moved by it (only a verified event moves it). Returns the subscription as the change is to read it.
 */
async function requireActive(
  ctx: HandlerContext,
  row: SubscriptionRow,
  what: string,
): Promise<SubscriptionRow> {
  if (row.state !== "active") {
    throw new ConflictError(`A subscription that is ${row.state} cannot be ${what}`, {
      subscription: row.id,
      state: row.state,
      rule: "state",
    });
  }
  if (flag(row.cancel_at_period_end) || row.cancel_at !== null) {
    throw new ConflictError(
      `This subscription is set to end: keep it going first, then it can be ${what}`,
      { subscription: row.id, rule: "ending" },
    );
  }
  if (row.current_period_end && row.current_period_end > ctx.now) return row;
  const fresh = await readFromProvider(ctx, row);
  if (
    fresh &&
    fresh.status === "active" &&
    showsTerms(fresh, termsOf(row)) &&
    fresh.currency === row.currency &&
    !fresh.cancelAtPeriodEnd &&
    fresh.cancelAt === null &&
    fresh.currentPeriodEnd !== null &&
    fresh.currentPeriodEnd > ctx.now
  ) {
    return {
      ...row,
      current_period_start: fresh.currentPeriodStart,
      current_period_end: fresh.currentPeriodEnd,
    };
  }
  throw new ConflictError(
    "This subscription's period has ended and the payment provider does not show it renewed as " +
      "agreed yet: try again once it has",
    { subscription: row.id, rule: "period_ended" },
  );
}

/** One read of the subscription at the provider, through the gatekeeper (an observation), or null. */
export async function readFromProvider(
  ctx: Pick<HandlerContext, "db" | "integrations">,
  row: SubscriptionRow,
): Promise<ProviderSubscription | null> {
  try {
    const target = await paymentsTarget(ctx.db);
    if (target.provider !== row.provider) return null;
    const result = await callSubscriptionGatekeeper(
      ctx.integrations,
      target,
      "getSubscription",
      row.provider_ref,
    );
    const read = result.value as ProviderSubscription | null;
    return read && read.ref === row.provider_ref ? read : null;
  } catch {
    return null;
  }
}

export interface RequestedChange {
  id: string;
  changeId: string;
  kind: "upgrade" | "downgrade";
  /**
   * When the member holds the new plan: null for an upgrade (once its charge is paid); for a
   * downgrade, the current period's end as the host has it (the provider's read fixes it).
   */
  effectiveAt: string | null;
  amount: number;
  interval: PriceInterval;
  intervalCount: number;
  currency: string;
  /** What came of asking the provider: sent, pending approval, or unknown (verified reads decide). */
  asked: "sent" | "pending" | "unknown" | "not_needed";
  requested: true;
}

/**
 * Asks the provider to move `row` to another plan of the same object (decision 12): an upgrade
 * now, prorated and applied only once paid; a downgrade from the next period. The host prices the
 * plan, as at the start; a customer may only choose a plan they could subscribe to.
 */
export async function requestPlanChange(
  ctx: HandlerContext,
  row: SubscriptionRow,
  input: {
    planId: string;
    priceId?: string | undefined;
    reason: string;
    anyway?: Anyway | undefined;
  },
): Promise<AfterCommit<RequestedChange>> {
  row = await requireActive(ctx, row, "changed");
  // The same plan at another of its prices is a change too (ADR 2110).
  if (
    input.planId === row.plan_id &&
    (input.priceId === undefined || input.priceId === row.price_id)
  ) {
    throw new ValidationError("This is the plan the subscription is on", {
      field: "planId",
      rule: "same_plan",
    });
  }
  const [plan] = await priceLines(
    ctx.db,
    [{ object: row.plan_object, id: input.planId, quantity: 1, priceId: input.priceId }],
    row.currency,
    ctx.now,
    callerOf(ctx),
    { plans: "change", holder: row.holder_person_id },
  );
  if (!plan?.recurring) throw new ValidationError("This is not a plan", { rule: "not_for_sale" });
  if (plan.unitPrice <= 0 && !plan.price) {
    throw new ValidationError("A subscription changes only to a plan with a price", {
      field: "planId",
      rule: "total",
    });
  }
  // A plan changed to is a plan started: for the holder's age, today (stage 144, ADR 2041).
  await enforceAgesPurchase(
    ctx,
    [{ object: plan.object, id: plan.recordId }],
    row.holder_person_id,
    letPast(ctx, input.anyway, AGE_RULES),
  );
  await enforceWhoPurchase(
    ctx,
    [{ object: plan.object, id: plan.recordId }, ...priceItem(plan.object, plan.price?.id)],
    row.holder_person_id,
    letPast(ctx, input.anyway, WHO_RULES),
  );
  await enforceNeedsPurchase(
    ctx,
    [{ object: plan.object, id: plan.recordId }],
    row.holder_person_id,
    letPast(ctx, input.anyway, [...AGE_RULES, NEEDS_RULE]),
  );
  // An offer on every payment goes with them when it is for the plan they change to; one on the
  // first payments ends (stage 170, ADR 2302).
  const deal = await changedDeal(ctx, row, plan);
  const letGo = await claimChangeSlot(ctx, row);
  const from = termsOf(row);
  const to: PriceTerms = {
    amount: deal.joined.price.amount,
    interval: plan.recurring.interval,
    count: plan.recurring.count,
  };
  // Charged now, prorated, only between two prices paid alike (ADR 0530, amended by ADR 2111): a
  // price paid at another time starts its own schedule when what is already paid runs out. So does
  // any change while the days before a shared payment day are paid, or from a price of nothing:
  // there is no whole period to charge the rest of.
  const alike = paidAlike(from, to);
  const held = await heldUntil(ctx, row);
  const kind =
    alike && to.amount > from.amount && from.amount > 0 && !held ? "upgrade" : "downgrade";
  const id = newId("subscriptionChange");
  // A downgrade to the same price moves no money: the provider has nothing to change, and the
  // member holds the new plan from the next period.
  const samePrice = alike && to.amount === from.amount;
  const periodEnd = row.current_period_end as string;
  const effectiveAt = kind === "downgrade" ? periodEnd : null;
  const startsAt = kind === "downgrade" && (!alike || from.amount === 0) ? periodEnd : null;
  const { length = null } = plan.price ?? {};
  const committed = length
    ? addLocalLength(
        effectiveAt ?? ctx.now,
        length,
        to,
        (await loadGeneralSettings(ctx.db)).timezone || "UTC",
      )
    : null;
  ctx.write(
    ctx.db.insertInto("core_subscription_change").values({
      id,
      subscription_id: row.id,
      kind,
      state: samePrice ? "waiting" : "requested",
      from_plan_id: row.plan_id,
      from_plan_title: row.plan_title,
      from_amount: from.amount,
      from_interval: from.interval,
      from_interval_count: from.count,
      to_plan_id: plan.recordId,
      to_plan_title: plan.title,
      to_amount: to.amount,
      to_price_id: plan.price?.id ?? null,
      to_interval: to.interval,
      to_interval_count: to.count,
      // A contract's last day never gets earlier by changing plan.
      to_committed_until: later(row.committed_until, committed),
      to_leave_terms: changedLeaveTerms(row, plan.leaveTerms ?? null, committed),
      to_pause_terms: plan.pauseTerms ? JSON.stringify(plan.pauseTerms) : null,
      // One that stops with its contract stops when the later of the two contracts is over.
      to_stops_at: plan.price?.stops ? later(row.committed_until, committed) : null,
      pause_from: null,
      pause_until: null,
      effective_at: effectiveAt,
      expires_at: samePrice ? plus(periodEnd, WAITING_LIFE_MS) : plus(ctx.now, ASKED_LIFE_MS),
      call_outcome: null,
      call_error: null,
      action_url: null,
      end_outcome: null,
      end_error: null,
      end_at: null,
      reason: input.reason,
      requested_by: requestedBy(ctx),
      requested_at: ctx.now,
      applied_at: null,
      updated_at: ctx.now,
    }),
  );
  writeNextDeal(ctx, row, plan.recordId, deal, effectiveAt ?? ctx.now);
  const out = (asked: RequestedChange["asked"]): RequestedChange => ({
    id: row.id,
    changeId: id,
    kind,
    effectiveAt,
    amount: to.amount,
    interval: to.interval,
    intervalCount: to.count,
    currency: row.currency,
    asked,
    requested: true,
  });
  return afterCommit(async () => {
    await letGo();
    if (samePrice) return out("not_needed");
    const asked = await askProvider(ctx, row, id, "call", "changeSubscription", {
      subscriptionId: row.id,
      subscriptionRef: row.provider_ref,
      changeId: id,
      amount: to.amount,
      currency: row.currency,
      interval: to.interval,
      intervalCount: to.count,
      ...(startsAt ? { startsAt } : {}),
      description: plan.title.slice(0, 200) || plan.recordId,
      when: kind === "upgrade" ? "now" : "next_period",
      taxed: row.tax_code !== null,
      reason: input.reason,
    });
    return out(asked);
  });
}

/**
 * Staff close a subscription's open plan change (review of 32b): one stuck asked, one whose call's
 * outcome is unknown, or a downgrade waiting for its period (undoing it). A pause is ended with
 * `subscription.unpause`. Where the provider may hold it, it is undone there first, through the
 * gatekeeper, after the commit, and the change is closed only once that is sent (second review):
 * - a downgrade the provider may show: its old price put back, from the next invoice, nothing
 *   prorated;
 * - an upgrade whose pending update may be open: its invoice voided, so it can no longer be paid.
 * While that is refused or its outcome unknown the change stays open, showing what came of it, and
 * staff ask again. With nothing at the provider to undo, it is closed in the operation's batch.
 */
export async function withdrawPlanChange(
  ctx: HandlerContext,
  row: SubscriptionRow,
  reason: string,
): Promise<AfterCommit<{ id: string; changeId: string; asked: RequestedChange["asked"] }>> {
  if (ctx.principal.kind !== "staff") {
    throw new ValidationError("Only staff withdraw a plan change", { rule: "staff" });
  }
  const { open, stale } = await openChange(ctx.db, row.id, ctx.now);
  const change = open ?? stale;
  if (!change) {
    throw new ConflictError("No plan change is waiting on this subscription", {
      subscription: row.id,
      rule: "no_change",
    });
  }
  if (change.kind === "pause") {
    throw new ConflictError("This is a pause: end or withdraw it with subscription.unpause", {
      subscription: row.id,
      change: change.id,
      rule: "pause",
    });
  }
  if (change.kind === "move") {
    throw new ConflictError(
      "This is a price they agreed to or were told of, starting on its date: it cannot be withdrawn here. " +
        "Change them to another price once it has started",
      { subscription: row.id, change: change.id, rule: "agreed_move" },
    );
  }
  const asked = change.call_outcome !== "refused";
  const from: PriceTerms = {
    amount: change.from_amount,
    interval: change.from_interval ?? row.interval,
    count: change.from_interval_count ?? row.interval_count,
  };
  const to = toTerms(row, change) ?? from;
  const putBack =
    change.kind === "downgrade" &&
    !(to.amount === from.amount && paidAlike(to, from)) &&
    (change.state === "waiting" || asked);
  const voidIt =
    change.kind === "upgrade" && change.state === "requested" && asked && open !== null;
  if (!putBack && !voidIt) {
    ctx.write(
      ctx.db
        .updateTable("core_subscription_change")
        .set({ state: "withdrawn", action_url: null, updated_at: ctx.now })
        .where("id", "=", change.id)
        .where("state", "=", change.state),
    );
    return afterCommit(async () => ({
      id: row.id,
      changeId: change.id,
      asked: "not_needed" as const,
    }));
  }
  return afterCommit(async () => {
    const outcome = putBack
      ? await askProvider(ctx, row, change.id, "end", "changeSubscription", {
          subscriptionId: row.id,
          subscriptionRef: row.provider_ref,
          // A fresh id each attempt (round three): a retry follows a fresh read at the gatekeeper,
          // never the cached answer of a failed one.
          changeId: `${change.id}_b${Date.now().toString(36)}`,
          amount: from.amount,
          currency: row.currency,
          interval: from.interval,
          intervalCount: from.count,
          // Paid at another time than the change it undoes: from the end of what is paid, as before.
          ...((!paidAlike(to, from) || to.amount === 0) && row.current_period_end
            ? { startsAt: row.current_period_end }
            : {}),
          description: change.from_plan_title.slice(0, 200) || change.from_plan_id,
          when: "next_period",
          taxed: row.tax_code !== null,
          reason,
        })
      : await askProvider(ctx, row, change.id, "end", "voidPendingUpdate", {
          subscriptionId: row.id,
          subscriptionRef: row.provider_ref,
          changeId: change.id,
          reason,
        });
    if (outcome === "sent") {
      await recordOutcome(ctx, change.id, "withdraw", { state: "withdrawn", action_url: null }, [
        "requested",
        "waiting",
      ]);
    }
    return { id: row.id, changeId: change.id, asked: outcome };
  });
}

/**
 * Until when only the days before a shared payment day are paid (ADR 2112), or null: the
 * subscription's own schedule has not started yet.
 */
export async function heldUntil(
  ctx: Pick<HandlerContext, "db" | "now">,
  row: SubscriptionRow,
): Promise<string | null> {
  const checkout = await ctx.db
    .selectFrom("core_subscription_checkout")
    .select("first_until")
    .where("id", "=", row.id)
    .executeTakeFirst();
  const until = checkout?.first_until ?? null;
  return until && Date.parse(until) > Date.parse(ctx.now) ? until : null;
}

/** The pause bounds a plan with no other rules has, in days (ADR 0531); null: it is never paused. */
export async function pauseBounds(
  ctx: HandlerContext,
  row: SubscriptionRow,
): Promise<{ min: number; max: number } | null> {
  const object = getObject(row.plan_object);
  const declared = object?.sellable?.recurring?.pause;
  if (!object || !declared) return null;
  const planRow = await readGrantItem(ctx, object, row.plan_id);
  const days = (field: string | undefined, fallback: number) => {
    const value = field ? grantFieldValue(object, planRow, field) : null;
    return typeof value === "number" && Number.isInteger(value) && value > 0 ? value : fallback;
  };
  const min = days(declared.minDays, 1);
  return {
    min,
    max: Math.max(min, Math.min(MAX_PAUSE_DAYS, days(declared.maxDays, MAX_PAUSE_DAYS))),
  };
}

export interface RequestedPause {
  id: string;
  changeId: string;
  from: string | null;
  until: string;
  asked: "sent" | "pending" | "unknown";
  requested: true;
}

/** What a pause is kept with, for its fee, the yearly limit and the contract (pausing.ts). */
export type KeptPause = Partial<
  Pick<
    ChangeRow,
    | "pause_fee"
    | "pause_counts"
    | "pause_special"
    | "pause_no_end"
    | "pause_let_past"
    | "release_at"
    | "contract_to"
  >
>;

/**
 * Why `row` can't be paused now, in a few words for staff; null when it can. Asked before a
 * suspension starts (stage 180), so nobody is told payments stop when they won't.
 */
export async function whyNotPaused(
  ctx: Pick<HandlerContext, "db" | "now">,
  row: SubscriptionRow,
): Promise<string | null> {
  if (row.state === "paused") return "it is already paused";
  if (row.state === "trialing") return "its free time isn't over";
  if (row.state !== "active") return "a payment is owed";
  if (flag(row.cancel_at_period_end) || row.cancel_at !== null) return "it is already ending";
  if (await heldUntil(ctx, row)) return "its regular payments haven't started";
  const { open } = await openChange(ctx.db, row.id, ctx.now);
  if (open) return "another change to it is waiting";
  const free = await movingOn(ctx.db, row.id);
  const standing = free ? standingOfMove(free, ctx.now) : "no";
  return standing === "maybe" || standing === "applying" ? "free time is being added to it" : null;
}

/**
 * Asks the provider to pause `row` from now (or `from`) until `until`. The business's own rules are
 * judged before this (pausing.ts); here the host refuses what the provider would (on trial, unpaid,
 * paused, set to end, or held until a shared payment day, which the provider calls a trial) before
 * asking.
 */
export async function requestPause(
  ctx: HandlerContext,
  row: SubscriptionRow,
  input: {
    from?: string | null | undefined;
    until: string;
    reason: string;
    kept?: KeptPause;
    /**
     * The business suspends them (stage 180, ADR 2400): it is no break of theirs, so it takes none of
     * the days or times a year they may have, and has no fee.
     */
    suspension?: boolean;
  },
): Promise<AfterCommit<RequestedPause>> {
  row = await requireActive(ctx, row, "paused");
  const held = await heldUntil(ctx, row);
  if (held) {
    const day = formatDay(held, { zone: (await loadGeneralSettings(ctx.db)).timezone || "UTC" });
    throw new ConflictError(
      `This can't be paused yet: its regular payments start on ${day}. Pause it after that day's payment`,
      { subscription: row.id, rule: "before_payment_day", until: held },
    );
  }
  const { until } = input;
  const from = input.from ?? null;
  const days = (Date.parse(until) - Date.parse(from ?? ctx.now)) / DAY;
  if (!(days > 0 && days <= MAX_PAUSE_DAYS + 1 / 12)) {
    throw new ValidationError(
      `A pause is at most ${MAX_PAUSE_DAYS} days at a time, and starts before it ends`,
      { field: "until", rule: "pause_length", max: MAX_PAUSE_DAYS },
    );
  }
  const letGo = await claimChangeSlot(ctx, row);
  const id = newId("subscriptionChange");
  ctx.write(
    ctx.db.insertInto("core_subscription_change").values({
      id,
      subscription_id: row.id,
      kind: "pause",
      state: "requested",
      from_plan_id: row.plan_id,
      from_plan_title: row.plan_title,
      from_amount: row.amount,
      to_plan_id: null,
      to_plan_title: null,
      to_amount: null,
      pause_from: from,
      pause_until: until,
      suspended: input.suspension ?? false,
      effective_at: from ?? ctx.now,
      // A day after it was due to start, never shown paused: lapsed.
      expires_at: plus(from ?? ctx.now, ASKED_LIFE_MS),
      call_outcome: null,
      call_error: null,
      action_url: null,
      end_outcome: null,
      end_error: null,
      end_at: null,
      reason: input.reason,
      requested_by: requestedBy(ctx),
      requested_at: ctx.now,
      applied_at: null,
      updated_at: ctx.now,
      ...(input.suspension ? { pause_counts: false } : {}),
      ...input.kept,
    }),
  );
  return afterCommit(async () => {
    await letGo();
    const asked = await askProvider(ctx, row, id, "call", "pauseSubscription", {
      subscriptionId: row.id,
      subscriptionRef: row.provider_ref,
      pauseId: id,
      from,
      until,
      reason: input.reason,
    });
    return {
      id: row.id,
      changeId: id,
      from,
      until,
      asked,
      requested: true as const,
    };
  });
}

/**
 * The pause `row` is in, or one asked for that has not started, ready to be ended: refused when
 * there is none, or it was made at the provider. Asked after the commit. Leaving ends a pause with
 * it, so a member who leaves needs no staff for this (ADR 2212).
 */
export async function pauseToEnd(
  ctx: HandlerContext,
  row: SubscriptionRow,
): Promise<(reason: string) => Promise<"sent" | "pending" | "unknown">> {
  const { open, stale } = await openChange(ctx.db, row.id, ctx.now);
  const asked = open ?? stale;
  const scheduled = asked?.kind === "pause" ? asked : null;
  if (row.state !== "paused" && !scheduled) {
    throw new ConflictError("This subscription is not paused, and no pause is asked for", {
      subscription: row.id,
      state: row.state,
    });
  }
  const pause =
    row.state === "paused"
      ? ((await ctx.db
          .selectFrom("core_subscription_change")
          .selectAll()
          .where("subscription_id", "=", row.id)
          .where("kind", "=", "pause")
          .where("state", "in", ["applied", "requested"])
          .orderBy("requested_at", "desc")
          .executeTakeFirst()) ?? null)
      : scheduled;
  if (!pause) {
    throw new ConflictError(
      "This subscription was paused at the payment provider, not by the host: resume it there",
      { subscription: row.id, rule: "provider_pause" },
    );
  }
  const withdrawing = row.state !== "paused";
  return async (reason) => {
    const outcome = await askProvider(ctx, row, pause.id, "end", "unpauseSubscription", {
      subscriptionId: row.id,
      subscriptionRef: row.provider_ref,
      pauseId: pause.id,
      reason,
    });
    if (withdrawing && outcome === "sent") {
      await recordOutcome(ctx, pause.id, "withdraw", { state: "withdrawn" }, ["requested"]);
    }
    return outcome;
  };
}

/** Ends `row`'s pause now, or withdraws one that has not started (`pauseToEnd`). */
export async function requestUnpause(
  ctx: HandlerContext,
  row: SubscriptionRow,
  reason: string,
): Promise<AfterCommit<{ asked: "sent" | "pending" | "unknown" }>> {
  const ask = await pauseToEnd(ctx, row);
  return afterCommit(async () => ({ asked: await ask(reason) }));
}

/**
 * Asks again for a pause from now whose answer was lost (stage 180). The provider is read first: one
 * it shows paused is done, and its event is on the way. The same id is asked for, so a call that did
 * land is not made twice.
 */
export async function askPauseAgain(
  ctx: HandlerContext,
  row: SubscriptionRow,
  change: ChangeRow,
): Promise<"sent" | "pending" | "unknown"> {
  const read = await readFromProvider(ctx, row);
  if (read?.status === "paused") {
    await recordOutcome(ctx, change.id, "call", { call_outcome: "sent", call_error: null }, [
      "requested",
    ]);
    return "sent";
  }
  return askProvider(ctx, row, change.id, "call", "pauseSubscription", {
    subscriptionId: row.id,
    subscriptionRef: row.provider_ref,
    pauseId: change.id,
    from: null,
    until: change.pause_until,
    reason: change.reason,
  });
}

/**
 * Moves the end of `row`'s running pause to `until`: they are back sooner or later, or a suspension
 * keeps payments stopped for as long as it stands (stage 180) and gives a break of their own its end
 * back after. Nothing is charged by it. `keep` is written with the new end, once the provider has it.
 */
export async function movePauseEnd(
  ctx: HandlerContext,
  row: SubscriptionRow,
  change: ChangeRow,
  until: string,
  keep: Partial<ChangeRow> = {},
): Promise<"sent" | "pending" | "unknown"> {
  const asked = await askProvider(
    ctx,
    row,
    change.id,
    "move",
    "unpauseSubscription",
    {
      subscriptionId: row.id,
      subscriptionRef: row.provider_ref,
      pauseId: change.id,
      until,
      reason: change.reason,
    },
    { end_moved_to: until, move_keep: JSON.stringify(keep) },
  );
  if (asked === "sent") await writeMovedEnd(ctx, change.id, until, keep);
  return asked;
}

/** The new end of a pause, once the provider has it: at once, or when its approval was given. */
export const writeMovedEnd = (
  ctx: HandlerContext,
  changeId: string,
  until: string,
  keep: Partial<ChangeRow> = {},
) =>
  recordOutcome(
    ctx,
    changeId,
    "move",
    {
      pause_until: until,
      move_outcome: "sent",
      move_keep: null,
      // Bookings inside a longer pause of theirs go now (pause-release.ts). A suspension has taken its
      // own already.
      ...(movedBySuspension(keep) ? {} : { release_at: ctx.now }),
      ...keep,
    },
    ["requested", "applied"],
  );

/** Whether a new end is a suspension's doing (stage 180): warnings/payments.ts sees to it, not the sweep. */
export const movedBySuspension = (keep: Partial<ChangeRow>): boolean => "suspended" in keep;

/** What waits to be written with a pause's new end. */
export function keptWithMove(change: ChangeRow): Partial<ChangeRow> {
  const stored: unknown = change.move_keep;
  const value = typeof stored === "string" ? (JSON.parse(stored) as unknown) : stored;
  return value && typeof value === "object" ? (value as Partial<ChangeRow>) : {};
}

/** A new end nobody approved: the pause keeps the one it had. */
export const dropMovedEnd = (ctx: HandlerContext, changeId: string) =>
  recordOutcome(ctx, changeId, "move", { move_outcome: "refused", move_keep: null }, ["applied"]);

/** Said when this host's own policy denied a call, so it was never sent. */
export const POLICY_DENIED =
  "This was not sent to the payment provider: the approval policy blocks it, so nothing changed";

/**
 * What came of an at-once action, from the integration host's answer: applied (`sent`), waiting for
 * approval (`pending`), refused by the gatekeeper with nothing changed (`refused`), or anything else
 * (`unknown`: it may have reached the provider). `denied`: refused by this host's own policy, never
 * sent, so the provider refused nothing.
 */
export function callOutcomeOf(result: {
  pending: unknown[];
  applied: unknown[];
  failed?: { outcome: "refused" | "unknown" | "retryable"; message: string }[];
  denied?: number[];
}): { outcome: CallOutcome; error: string | null; denied?: true } {
  if (result.applied.length) return { outcome: "sent", error: null };
  if (result.denied?.length) return { outcome: "refused", error: POLICY_DENIED, denied: true };
  if (result.pending.length) return { outcome: "pending", error: null };
  const failed = result.failed?.[0];
  // The gatekeeper's typed outcome (`integrations/outcome.ts`), never its wording. A retryable
  // failure sent nothing (the action is pending again at the gatekeeper): nothing changed.
  if (failed && (failed.outcome === "refused" || failed.outcome === "retryable")) {
    return { outcome: "refused", error: failed.message.slice(0, 500) };
  }
  return {
    outcome: "unknown",
    error: failed
      ? failed.message.slice(0, 500)
      : "The payment provider's answer did not say whether it changed",
  };
}

/**
 * What asking the provider and keeping its answer need. Without a principal the provider's own
 * words are left out of a refusal.
 */
export type AskContext = Pick<HandlerContext, "db" | "integrations" | "operation"> &
  Partial<Pick<HandlerContext, "principal">>;

/** Why staff gave a pause, or went past a rule for it: on the change, never in the audit log. */
const KEPT_APART: readonly string[] = ["pause_special", "pause_let_past", "move_keep"];
const forAudit = (values: Partial<ChangeRow>) =>
  Object.fromEntries(
    Object.entries(values).map(([key, value]) => [
      key,
      KEPT_APART.includes(key) && value !== null ? "[redacted]" : value,
    ]),
  );

/**
 * Writes what came of a call on the change, with an audit row of the host's (review of 32b).
 * Conditional on the change's state, so a verified read applied meanwhile is not undone; the audit
 * row says whether it was written (second review: it never claims a write that matched nothing).
 * Two statements, not a batch: a member's call has no pipeline after the commit.
 */
async function recordOutcome(
  ctx: AskContext,
  changeId: string,
  what: "call" | "end" | "withdraw" | "move",
  values: Partial<ChangeRow>,
  fromStates: ChangeRow["state"][],
): Promise<boolean> {
  const at = new Date().toISOString();
  const updated = await ctx.db
    .updateTable("core_subscription_change")
    .set({ ...values, updated_at: at })
    .where("id", "=", changeId)
    .where("state", "in", fromStates)
    .executeTakeFirst();
  const written = Number(updated.numUpdatedRows ?? 0) > 0;
  await ctx.db
    .insertInto("core_audit")
    .values({
      id: newId("audit"),
      at,
      operation: "subscription.change.outcome",
      risk: "write",
      // The host's own record of what the provider answered, not a caller's act.
      actor: "automation",
      user_id: null,
      origin: JSON.stringify({ surface: "system", automationId: "subscription.change.outcome" }),
      input: JSON.stringify({ changeId, what, by: ctx.operation ?? null }),
      result: JSON.stringify(
        written
          ? { written: true, values: forAudit(values) }
          : {
              written: false,
              values: forAudit(values),
              why: "the change had moved on: nothing was written",
            },
      ),
      gate_decision: "auto",
      outcome: "ok",
      error: null,
    })
    .execute();
  return written;
}

/**
 * The provider asked, after the change's row is committed. `which`: the change's own call, or the
 * call that ends or undoes it. Only a refusal (nothing changed) closes an asked change, as lapsed;
 * an unknown outcome leaves it open for verified reads to decide until it expires. Throws a
 * refusal to the caller.
 */
export async function askProvider(
  ctx: AskContext,
  row: SubscriptionRow,
  changeId: string,
  which: "call" | "end" | "move",
  method: "changeSubscription" | "pauseSubscription" | "unpauseSubscription" | "voidPendingUpdate",
  request: Record<string, unknown>,
  /** Written on the change with what came of it. */
  more: Partial<ChangeRow> = {},
): Promise<"sent" | "pending" | "unknown"> {
  const at = new Date().toISOString();
  // The approval it waits for, so that it is never asked for twice (stage 180).
  const record = (outcome: CallOutcome, error: string | null, approval: string | null = null) =>
    which === "move"
      ? recordOutcome(
          ctx,
          changeId,
          "move",
          { ...more, move_outcome: outcome, approval_id: approval },
          ["requested", "applied"],
        )
      : which === "call"
        ? recordOutcome(
            ctx,
            changeId,
            "call",
            {
              call_outcome: outcome,
              call_error: error,
              approval_id: approval,
              ...(outcome === "refused" ? { state: "lapsed" as const } : {}),
            },
            ["requested", "waiting"],
          )
        : recordOutcome(
            ctx,
            changeId,
            "end",
            { end_outcome: outcome, end_error: error, end_at: at, approval_id: approval },
            ["requested", "waiting", "applied"],
          );
  const target = await paymentsTarget(ctx.db);
  if (target.provider !== row.provider) {
    const message = `This subscription is with ${row.provider}, and payments now use ${target.provider}`;
    await record("refused", message);
    throw new ConflictError(message, { rule: "provider" });
  }
  let result: Awaited<ReturnType<typeof callSubscriptionGatekeeper>>;
  try {
    result = await callSubscriptionGatekeeper(ctx.integrations, target, method, request);
  } catch (error) {
    // The call itself failed: it may have been submitted before the answer was lost.
    await record("unknown", error instanceof Error ? error.message.slice(0, 500) : String(error));
    return "unknown";
  }
  const { outcome, error, denied } = callOutcomeOf(result);
  await record(outcome, error, result.pending[0]?.actionId ?? null);
  if (denied) {
    throw new ConflictError(POLICY_DENIED, {
      subscription: row.id,
      change: changeId,
      rule: "policy_denied",
    });
  }
  if (outcome === "refused") {
    const refused = "The payment provider refused it, so nothing changed";
    // The provider's own words are for staff; the change keeps them (`call_error`, `end_error`).
    throw new ConflictError(ctx.principal?.kind === "staff" ? `${refused}: ${error}` : refused, {
      subscription: row.id,
      change: changeId,
      rule: "provider_refused",
    });
  }
  return outcome;
}

// --- Following a verified read (events.ts) ----------------------------------------------------

/** What a read does to a subscription's open change. */
export interface FollowedChange {
  /** The subscription with the plan it holds after this read (a change applied, or not). */
  row: SubscriptionRow;
  /** The member now holds another plan: what the subscription grants follows it. */
  planChanged: boolean;
}

/**
 * The prices the provider may show for `row` besides the agreed one: an open plan change's new
 * price (an upgrade waiting on its charge, a downgrade waiting for its period), or a move's next
 * price and the reduced last payment before it (ADR 2111). Only an open change (`openChange`'s
 * `open`): a lapsed or withdrawn one's price is a change at the provider.
 */
export function alsoAgreed(row: SubscriptionRow, open: ChangeRow | null): PriceTerms[] {
  const to = open ? toTerms(row, open) : null;
  if (!open || !to) return [];
  return open.kind === "move" && open.part_amount !== null
    ? [to, { ...termsOf(row), amount: open.part_amount }]
    : [to];
}

/**
 * Applies what a fresh verified read says of `row`'s open change, in the event's batch, and
 * returns the subscription with the plan it now holds. Called only with a read the host moves
 * from (not stale, the subscription not ended), and only with an open change.
 */
export function followChange(
  ctx: HandlerContext,
  row: SubscriptionRow,
  read: ProviderSubscription,
  change: ChangeRow | null,
): FollowedChange {
  if (!change || !isOpen(change, ctx.now)) return { row, planChanged: false };
  const set = (values: Partial<ChangeRow>) =>
    ctx.write(
      ctx.db
        .updateTable("core_subscription_change")
        .set({ ...values, updated_at: ctx.now })
        .where("id", "=", change.id)
        .where("state", "=", change.state),
    );
  if (change.kind === "pause") {
    if (change.state === "requested" && read.status === "paused") {
      set({ state: "applied", applied_at: ctx.now });
    }
    return { row, planChanged: false };
  }
  const to = toTerms(row, change) ?? termsOf(row);
  const sameCurrency = read.currency === row.currency;
  const shown = sameCurrency && showsTerms(read, to);
  // Everything agreed with the new price is the subscription's from here; what it would have moved
  // to went with the price it left (ADR 2111).
  const toPlan = (): SubscriptionRow => ({
    ...row,
    plan_id: change.to_plan_id ?? row.plan_id,
    plan_title: change.to_plan_title ?? row.plan_title,
    amount: to.amount,
    interval: to.interval,
    interval_count: to.count,
    price_id: change.to_price_id,
    committed_until: later(row.committed_until, change.to_committed_until),
    // A move was agreed at joining, and what leaving takes with it: nothing of it changes.
    ...(change.kind === "move"
      ? {}
      : {
          leave_terms: change.to_leave_terms ?? row.leave_terms,
          // The new plan's; none kept: the plan's as they are now (ADR 2220).
          pause_terms: change.to_pause_terms,
          stops_at: change.to_stops_at,
        }),
    ...NO_MOVE,
  });
  if (change.kind === "move") {
    if (!shown) return { row, planChanged: false };
    // The first period at the new price starts on the agreed day, or when what was paid ran out.
    const starts = Date.parse(change.effective_at ?? change.requested_at) - DAY / 2;
    if (read.currentPeriodStart === null || Date.parse(read.currentPeriodStart) < starts) {
      if (change.state === "requested") set({ state: "waiting" });
      return { row, planChanged: false };
    }
    set({ state: "applied", applied_at: ctx.now });
    postChange(ctx, row, change);
    // Usually the same plan, and what it grants does not change; someone too old for theirs moves to
    // another (ADR 2233), whose grants they then have.
    return {
      row: toPlan(),
      planChanged: change.to_plan_id !== null && change.to_plan_id !== row.plan_id,
    };
  }
  if (change.kind === "upgrade") {
    if (change.state !== "requested" || !shown) return { row, planChanged: false };
    set({ state: "applied", applied_at: ctx.now, effective_at: ctx.now, action_url: null });
    postChange(ctx, row, change);
    return { row: toPlan(), planChanged: true };
  }
  const samePrice = to.amount === row.amount && paidAlike(to, termsOf(row));
  // A waiting downgrade the provider no longer shows (its price put back at the provider): closed.
  if (change.state === "waiting" && !samePrice && sameCurrency && showsTerms(read, termsOf(row))) {
    set({ state: "withdrawn" });
    return { row, planChanged: false };
  }
  if (change.state === "requested") {
    if (!shown) return { row, planChanged: false };
    // Shown at the provider. Which period is the first billed at the new price (round three: the
    // renewal invoice's amount is not used, since a coupon or account credit changes it): a read
    // period begun after the change was asked was invoiced after the provider took the new price
    // (the call is made after the change is written), so it is the first at it; one begun before,
    // the next one is. The one ordering this cannot tell is a renewal in the seconds between the
    // change being written and the provider's call landing (ADR 0530).
    const billedNew =
      read.currentPeriodStart !== null &&
      Date.parse(read.currentPeriodStart) > Date.parse(change.requested_at);
    const effective = billedNew
      ? (read.currentPeriodStart ?? ctx.now)
      : (read.currentPeriodEnd ?? change.effective_at ?? ctx.now);
    if (billedNew) {
      set({ state: "applied", applied_at: ctx.now, effective_at: effective });
      postChange(ctx, row, change);
      return { row: toPlan(), planChanged: true };
    }
    set({
      state: "waiting",
      effective_at: effective,
      expires_at: plus(effective, WAITING_LIFE_MS),
    });
    return { row, planChanged: false };
  }
  const effective = change.effective_at ?? ctx.now;
  const nextPeriod =
    read.currentPeriodStart !== null &&
    Date.parse(read.currentPeriodStart) >= Date.parse(effective);
  if (!nextPeriod) return { row, planChanged: false };
  // The same price never needed the provider; any other, its read must show the new price.
  if (!shown && !samePrice) return { row, planChanged: false };
  set({ state: "applied", applied_at: ctx.now });
  postChange(ctx, row, change);
  return { row: toPlan(), planChanged: true };
}

/**
 * The provider's page to confirm an open upgrade's charge (3D Secure), in the event's batch: the
 * subscription stays active under a pending update, so 32a's `action_url` (for owing states) never
 * shows it (review of 32b). Shown to the payer on the change.
 */
export function upgradeNeedsAction(
  ctx: HandlerContext,
  change: ChangeRow | null,
  invoice: Pick<ProviderInvoice, "status" | "hostedUrl" | "billingReason">,
): boolean {
  if (
    !change ||
    change.kind !== "upgrade" ||
    change.state !== "requested" ||
    invoice.status !== "open" ||
    invoice.billingReason !== "subscription_update" ||
    !invoice.hostedUrl
  ) {
    return false;
  }
  ctx.write(
    ctx.db
      .updateTable("core_subscription_change")
      .set({ action_url: invoice.hostedUrl, updated_at: ctx.now })
      .where("id", "=", change.id)
      .where("state", "=", "requested"),
  );
  return true;
}

function postChange(ctx: HandlerContext, row: SubscriptionRow, change: ChangeRow): void {
  if (!row.payer_person_id) return;
  const to = toTerms(row, change);
  const money = (amount: number) => formatMoney(amount, row.currency);
  ctx.postActivity({
    subject:
      change.kind === "move" && to && change.to_plan_id === change.from_plan_id
        ? `Price changed as agreed: ${row.plan_title}, ${money(row.amount)} to ${money(to.amount)} every ${everyWords(to.interval, to.count)}`
        : `Plan changed: ${change.from_plan_title} to ${change.to_plan_title}`,
    payload: {
      kind: "subscription.plan_changed",
      subscriptionId: row.id,
      changeId: change.id,
      from: change.from_plan_id,
      to: change.to_plan_id,
      amount: change.to_amount,
      currency: row.currency,
    },
    links: [{ object: "person", id: row.payer_person_id }],
  });
}

/**
 * A paid invoice that is part of a period the host asked for, and so not flagged:
 * - an upgrade's prorated charge: an invoice the provider raised for a subscription update
 *   (`billing_reason` `subscription_update`), at most the difference in price, for an upgrade
 *   still open or applied in the last two days;
 * - the first period after a pause: the period's price less the unused time of the one paused in;
 * - the last days before it ends inside a period, or the rest of one when they stay (ADR 2212).
 * Null for any other invoice.
 */
export async function expectedPart(
  db: Kysely<CoreDatabase>,
  row: SubscriptionRow,
  invoice: Pick<
    ProviderInvoice,
    "amountPaid" | "currency" | "periodStart" | "periodEnd" | "billingReason"
  >,
  now: string,
  /** A change this event revived or applied (written in its batch, not yet in the database). */
  known: ChangeRow | null = null,
): Promise<ExpectedPart | null> {
  if (invoice.currency !== row.currency || invoice.amountPaid <= 0) return null;
  // The days before a shared payment day, paid on the page they joined on (ADR 2112).
  if (invoice.billingReason === "subscription_create") {
    const first = await db
      .selectFrom("core_subscription_checkout")
      .select(["first_amount", "first_until"])
      .where("id", "=", row.id)
      .executeTakeFirst();
    if (first?.first_until && first.first_amount === invoice.amountPaid) {
      return {
        title: `${row.plan_title}: the days before the first payment day`,
        planId: row.plan_id,
        until: first.first_until,
      };
    }
  }
  const leaving = await expectedLeaving(db, row, invoice, now);
  if (leaving) return leaving;
  const stored = await db
    .selectFrom("core_subscription_change")
    .selectAll()
    .where("subscription_id", "=", row.id)
    .where("state", "in", ["requested", "waiting", "applied", "lapsed"])
    .orderBy("requested_at", "desc")
    .limit(5)
    .execute();
  const changes = stored.map((c) => (known && c.id === known.id ? known : c));
  for (const change of changes) {
    // The last payment before the price moves: only the days left, by the day (ADR 2111).
    if (
      change.kind === "move" &&
      change.part_amount !== null &&
      change.part_amount === invoice.amountPaid &&
      change.state !== "applied" &&
      isOpen(change, now) &&
      change.effective_at
    ) {
      return {
        title: `${row.plan_title}: the last days at this price`,
        planId: row.plan_id,
        until: change.effective_at,
      };
    }
    if (
      change.kind === "upgrade" &&
      change.to_amount !== null &&
      invoice.billingReason === "subscription_update"
    ) {
      const live =
        change.state === "requested"
          ? isOpen(change, now)
          : change.applied_at !== null &&
            Date.parse(change.applied_at) + PRORATION_MATCH_MS > Date.parse(now);
      if (live && invoice.amountPaid <= change.to_amount - change.from_amount) {
        return {
          title: `${change.to_plan_title}: the rest of the period (upgrade from ${change.from_plan_title})`,
          planId: change.to_plan_id ?? row.plan_id,
        };
      }
    }
    if (change.kind === "pause" && change.state === "applied" && change.applied_at) {
      const after = invoice.periodStart && invoice.periodStart >= change.applied_at;
      const first = await db
        .selectFrom("core_order")
        .select("id")
        .where("subscription_id", "=", row.id)
        .where("period_start", ">=", change.applied_at)
        .executeTakeFirst();
      if (after && !first && invoice.amountPaid <= row.amount) {
        return {
          title: `${row.plan_title} (after a pause: the paused time credited)`,
          planId: row.plan_id,
        };
      }
    }
  }
  return null;
}

/** Words for staff about a declined upgrade (events.ts): the plan stays until the charge is paid. */
export function declinedUpgradeWords(
  change: ChangeRow,
  amountDue: number,
  currency: string,
): string {
  return (
    `The charge of ${formatMoney(amountDue, currency)} for the upgrade to ${change.to_plan_title} ` +
    `failed. The subscription stays on ${change.from_plan_title} and keeps running; the upgrade ` +
    "applies only if the payer pays it (the provider keeps it for up to 23 hours)."
  );
}

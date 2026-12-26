// What someone would pay for a plan at one of its prices, before they do (stage 151, ADR 2111):
// what is taken today, every payment after it, the contract's last day and the price it moves to.
// Worked out by the same function `subscription.start` keeps its terms with (terms.ts), from the
// same priced line, so what the page says and what is charged cannot differ. Reads only.

import { wouldHold } from "../family/held-by.ts";
import { getObject } from "../fields/index.ts";
import type { HandlerContext } from "../operation.ts";
import { priceLines } from "../orders/orders.ts";
import { loadOrderCurrency, noOrderCurrency } from "../orders/settings.ts";
import { callerOf } from "../records/transitions.ts";
import { loadGeneralSettings } from "../settings.ts";
import { feesFor, feesTotal, type JoiningFee } from "./fees.ts";
import type { PlanPrice, PriceInterval } from "./prices.ts";
import { addLocalLength, addPeriods, type JoiningTerms, joiningTerms } from "./terms.ts";
import { hasContinuation, trialUsed } from "./trial.ts";

/** Payments of one amount, in the order they are taken. */
export interface QuotedPayments {
  amount: number;
  /** When the first of them is taken. */
  from: string;
  /** How often; null for one payment by itself (a part of a period, or paid once). */
  every: { interval: PriceInterval; count: number } | null;
  /** How many; null: until the member leaves. */
  times: number | null;
}

export interface PlanQuote {
  planId: string;
  planTitle: string;
  priceId: string | null;
  currency: string;
  amount: number;
  every: { interval: PriceInterval; count: number } | null;
  today: number;
  trialDays: number | null;
  freeUntil: string | null;
  /** Charged once, today, inside `today` (ADR 2200): none for someone already on a plan. */
  fees: JoiningFee[];
  payments: QuotedPayments[];
  committedUntil: string | null;
  movesAt: string | null;
  endsAt: string | null;
}

/** Every payment `terms` come to, in order: a first part, the price, a last part, the next price. */
export function paymentsOf(price: PlanPrice, terms: JoiningTerms, now: string): QuotedPayments[] {
  const { every } = price;
  if (!every) return [{ amount: price.amount, from: now, every: null, times: 1 }];
  const out: QuotedPayments[] = [];
  if (terms.first) out.push({ amount: terms.first.amount, from: now, every: null, times: 1 });
  const { move } = terms;
  if (!move) {
    out.push({ amount: price.amount, from: terms.startsAt, every, times: null });
    return out;
  }
  const fullUntil = Date.parse(move.part?.from ?? move.at);
  let times = 0;
  // Counted from the start each time, as the provider does, so a clamped month does not drift.
  while (
    times < 1000 &&
    Date.parse(addPeriods(terms.startsAt, every.interval, every.count * times)) <
      fullUntil - 43_200_000
  ) {
    times += 1;
  }
  if (times > 0) out.push({ amount: price.amount, from: terms.startsAt, every, times });
  if (move.part) {
    out.push({ amount: move.part.amount, from: move.part.from, every: null, times: 1 });
  }
  if (price.next?.every) {
    out.push({
      amount: price.next.amount,
      from: move.at,
      every: price.next.every,
      times: null,
    });
  }
  return out;
}

export async function quotePlan(
  ctx: HandlerContext,
  input: {
    plan: { object: string; id: string };
    priceId?: string | undefined;
    once?: boolean;
    /** Who would hold it, for whether they pay to join: staff, anyone; a customer, their child. */
    personId?: string | undefined;
  },
): Promise<PlanQuote> {
  const currency = await loadOrderCurrency(ctx.db);
  if (!currency) throw noOrderCurrency();
  const caller = callerOf(ctx);
  const [plan] = await priceLines(
    ctx.db,
    [{ object: input.plan.object, id: input.plan.id, quantity: 1, priceId: input.priceId }],
    currency,
    ctx.now,
    caller,
    { plans: !input.once },
  );
  if (!plan) throw noOrderCurrency();
  const timeZone = (await loadGeneralSettings(ctx.db)).timezone || "UTC";
  const price: PlanPrice = plan.price ?? {
    id: null,
    amount: plan.unitPrice,
    every: plan.recurring
      ? { interval: plan.recurring.interval, count: plan.recurring.count }
      : null,
    length: null,
    next: null,
    shown: true,
    position: 0,
  };
  // As `subscription.start` would answer this caller: a guest gets no trial, a customer one, once.
  let trialDays = plan.recurring?.trialDays ?? null;
  if (trialDays && caller.kind === "public") trialDays = null;
  const holder = await wouldHold(
    ctx,
    caller.kind === "customer" ? caller.personId : null,
    input.personId,
    "personId",
  );
  if (trialDays && caller.kind === "customer" && holder) {
    if (
      (await trialUsed(ctx, holder, plan.object)) ||
      (await hasContinuation(ctx, holder, plan.object))
    ) {
      trialDays = null;
    }
  }
  const object = getObject(plan.object);
  const fees = object
    ? await feesFor(
        ctx.db,
        object,
        { planId: plan.recordId, priceId: price.id, currency, now: ctx.now },
        { personId: holder },
      )
    : [];
  const terms = joiningTerms({
    fees: feesTotal(fees),
    price,
    now: ctx.now,
    trialDays,
    freeUntil: null,
    payDay: plan.payDay ?? null,
    timeZone,
  });
  return {
    planId: plan.recordId,
    planTitle: plan.title,
    priceId: price.id,
    currency,
    amount: price.amount,
    every: price.every,
    today: terms.today,
    trialDays,
    freeUntil: terms.freeUntil,
    fees,
    payments: paymentsOf(price, terms, ctx.now),
    committedUntil: terms.committedUntil,
    movesAt: terms.move?.at ?? null,
    endsAt:
      !price.every && price.length ? addLocalLength(ctx.now, price.length, null, timeZone) : null,
  };
}

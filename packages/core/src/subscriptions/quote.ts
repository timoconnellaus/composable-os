// What someone would pay for a plan at one of its prices, before they do (stage 151, ADR 2111):
// what is taken today, every payment after it, the contract's last day and the price it moves to.
// Worked out by the same function `subscription.start` keeps its terms with (terms.ts), from the
// same priced line, so what the page says and what is charged cannot differ. Reads only.
import { wouldHold } from "../family/held-by.ts";
import { getObject } from "../fields/index.ts";
import { requireQuotable } from "../locations/home-move.ts";
import type { HandlerContext } from "../operation.ts";
import { priceLines } from "../orders/orders.ts";
import { loadOrderCurrency, noOrderCurrency } from "../orders/settings.ts";
import { callerOf } from "../records/transitions.ts";
import { loadGeneralSettings } from "../settings.ts";
import { localParts } from "../time/local.ts";
import { PersonFacts } from "../who-can/facts.ts";
import {
  dealTerms,
  freeByOffer,
  type JoiningDeal,
  joiningDeal,
  openHolds,
  standing,
} from "./deals.ts";
import { feesFor, feesTotal, type JoiningFee } from "./fees.ts";
import { termsTold } from "./leaving-read.ts";
import { contractPayments, paymentsOfContract } from "./leaving-terms.ts";
import type { PlanPrice, PriceInterval } from "./prices.ts";
import { startChoice, startOn } from "./start-later.ts";
import { addLocalLength, addPeriods, type JoiningTerms } from "./terms.ts";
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
  /** What leaving takes for somebody joining now (ADR 2210); null: nothing is asked. */
  leaving: (NonNullable<ReturnType<typeof termsTold>> & { payments: number | null }) | null;
  /** The first and last day they may choose to start on instead of today; null: today only. */
  startChoice: { from: string; to: string } | null;
  /** The day it starts, when one was chosen: the first payment is then. */
  startsOn: string | null;
  /** It stops by itself then, with its contract. */
  stopsAt: string | null;
  movesAt: string | null;
  endsAt: string | null;
  /** The offer on it, or whose price it is. */
  offer: {
    title: string;
    usual: number;
    gift: string | null;
    standing: {
      until: string | null;
      after: { amount: number; every: { interval: PriceInterval; count: number } };
    } | null;
  } | null;
  code: "applied" | "better_offer" | "not_valid" | null;
}

/** Every payment `terms` come to, in order: a first part, the price, a last part, the next price. */
export function paymentsOf(price: PlanPrice, terms: JoiningTerms, now: string): QuotedPayments[] {
  const { every } = price;
  if (!every) return [{ amount: price.amount, from: now, every: null, times: 1 }];
  const out: QuotedPayments[] = [];
  if (terms.first) out.push({ amount: terms.first.amount, from: now, every: null, times: 1 });
  const { move } = terms;
  if (terms.stopsAt) {
    // It ends by itself: every payment is known, those alike said once.
    for (const p of paymentsOfContract(price, terms) ?? []) {
      const by = move && price.next?.every && p.at >= move.at ? price.next.every : every;
      const last = out.at(-1);
      if (last?.every && last.times !== null && !p.part && last.amount === p.amount)
        last.times += 1;
      else out.push({ amount: p.amount, from: p.at, every: p.part ? null : by, times: 1 });
    }
    return out;
  }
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
    /** The home location to price it at (ADR 2283); left out, the caller's own. */
    location?: string | undefined;
    code?: string | undefined;
    /** Who would hold it, for the offers, the trial and the fees: staff, anyone; a customer, their child. */
    personId?: string | undefined;
    /** The day they would start, YYYY-MM-DD. */
    startsOn?: string | undefined;
  },
): Promise<PlanQuote> {
  const currency = await loadOrderCurrency(ctx.db);
  if (!currency) throw noOrderCurrency();
  await requireQuotable(ctx, input.location);
  const caller = callerOf(ctx);
  const personId = await wouldHold(
    ctx,
    caller.kind === "customer" ? caller.personId : null,
    input.personId,
    "personId",
  );
  const { location } = input;
  const [plan] = await priceLines(
    ctx.db,
    [{ object: input.plan.object, id: input.plan.id, quantity: 1, priceId: input.priceId }],
    currency,
    ctx.now,
    caller,
    { plans: !input.once, location, holder: personId },
  );
  if (!plan) throw noOrderCurrency();
  const timeZone = (await loadGeneralSettings(ctx.db)).timezone || "UTC";
  const usual: PlanPrice = plan.price ?? {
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
  if (trialDays && personId) {
    if (
      (await trialUsed(ctx, personId, plan.object)) ||
      (await hasContinuation(ctx, personId, plan.object))
    ) {
      trialDays = null;
    }
  }
  const definition = getObject(plan.object);
  const joined: JoiningDeal = definition
    ? await joiningDeal(ctx, {
        plan: definition,
        planId: plan.recordId,
        price: usual,
        buyer: {
          personId,
          holderId: personId,
          placedAs: caller.kind === "public" || !personId ? "public" : "customer",
        },
        code: input.code,
        currency,
        location,
        guesses: ctx.guesses,
        // Their own unfinished page gives its offer back when they start again.
        ownSubscriptions: personId
          ? (await openHolds(ctx.db, personId)).map((hold) => hold.id)
          : [],
      })
    : { price: usual, usual, deal: null, forSome: null, code: { given: false } };
  const { price } = joined;
  const fees = definition
    ? await feesFor(
        ctx.db,
        definition,
        { planId: plan.recordId, priceId: usual.id, currency, now: ctx.now },
        { personId, location },
      )
    : [];
  const choice = price.every ? startChoice(ctx.now, plan.startWithin ?? 0, timeZone) : null;
  const terms = dealTerms(joined, {
    startsAt: input.startsOn ? startOn(input.startsOn, choice, timeZone) : null,
    fees: feesTotal(fees),
    now: ctx.now,
    trialDays,
    freeUntil: null,
    payDay: plan.payDay ?? null,
    timeZone,
  });
  const told = termsTold(plan.leaveTerms ?? null);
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
    payments: paymentsOf(freeByOffer(joined) ? usual : price, terms, ctx.now),
    committedUntil: terms.committedUntil,
    movesAt: terms.move?.at ?? null,
    leaving: told ? { ...told, payments: contractPayments(price, terms) } : null,
    startChoice: choice,
    startsOn: terms.startsLater ? localParts(terms.startsLater, timeZone).date : null,
    stopsAt: terms.stopsAt,
    endsAt:
      !price.every && price.length ? addLocalLength(ctx.now, price.length, null, timeZone) : null,
    offer: await offerOf(ctx, joined, personId),
    code: !joined.code.given
      ? null
      : !joined.code.valid
        ? "not_valid"
        : joined.code.applied
          ? "applied"
          : "better_offer",
  };
}

/** What the member is told about the offer, or about a price that is only for some people. */
async function offerOf(
  ctx: Pick<HandlerContext, "db" | "now">,
  joined: JoiningDeal,
  personId: string | null,
): Promise<PlanQuote["offer"]> {
  const { deal, forSome, usual } = joined;
  const holds = deal ? deal.holds : standing(joined);
  const after = deal ? usual : (forSome?.after ?? null);
  if (!deal && !forSome) return null;
  let until: string | null = null;
  if (holds?.proofs && !holds.families && !holds.plans && personId) {
    const held = await new PersonFacts(ctx.db, personId, ctx.now).proofs();
    until =
      [...held]
        .flatMap(([kind, day]) =>
          !holds.proofs?.length || holds.proofs.includes(kind) ? [day] : [],
        )
        .sort()
        .at(-1) ?? null;
  }
  return {
    title: deal?.title ?? forSome?.who.title ?? "",
    usual: after?.amount ?? usual.amount,
    gift: deal?.gift?.words ?? null,
    standing:
      holds && after?.every ? { until, after: { amount: after.amount, every: after.every } } : null,
  };
}

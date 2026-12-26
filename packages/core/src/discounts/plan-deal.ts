// An offer on a plan (stage 170, ADR 2302): the one that saves this person most over a year, worked
// out from the plan's price, as the deal on an order is from its lines (deal.ts). The host charges
// it by asking the provider for the price after the offer, and moves it to the usual one with the
// price moves plans already have (ADR 2111), so the provider holds no coupon and every payment is
// one the host agreed.
//
// - Only an offer that names the plan is on it: an offer on "everything" never was.
// - Never on a price that is only for some people, nor on one that moves by itself: either is the
//   deal already. One deal for each purchase.
// - `payments`: the first so many, then the usual price. Empty: every payment, for as long as what
//   made it theirs stays true (`holds`); with a code, the first payment.
// - A family's steps are a percentage for the second, third and later child.
// - Free first payments are allowed; money off that leaves less than can be charged is not.
import type { CoreDatabase } from "@composable-os/db";
import { DISCOUNT_PAYMENTS_MAX, type WhoCan } from "@composable-os/sdk";
import type { Kysely } from "kysely";
import type { ObjectDefinition } from "../fields/types.ts";
import type { Guesses } from "../guesses.ts";
import { toMinorUnits } from "../orders/settings.ts";
import type { PlanPrice, PriceInterval } from "../subscriptions/prices.ts";
import { whoCanIn } from "../who-can/enforce.ts";
import { childNumber } from "../who-can/facts.ts";
import {
  type CodeRef,
  type CodeRefusal,
  type Deal,
  type DealBuyer,
  type DiscountRecord,
  discountObjects,
  discountTitle,
  type FamilySteps,
  type Gathered,
  gather,
  giftOf,
  mayHave,
  positive,
  stepFor,
  stepsOf,
  targetsOf,
  type Weighing,
} from "./deal.ts";

/** What must stay true for a deal to go on, any one of them. */
export interface DealHolds {
  /** Any of these kinds of proof; empty: any kind. Left out: not by proof. */
  proofs?: string[];
  families?: boolean;
  /** On any of these plans; empty: any. Left out: not by a plan. */
  plans?: string[];
}

export type OffKind = "percent" | "amount" | "price";

/** An offer on one plan's price, worked out. */
export interface PlanDeal
  extends Pick<
    Deal,
    "kind" | "discountObject" | "discountId" | "title" | "codeObject" | "codeId" | "limits" | "gift"
  > {
  off: { kind: OffKind; value: number };
  usual: number;
  /** What each payment comes to with it. */
  amount: number;
  /** The first so many payments; null: for as long as `holds`. */
  payments: number | null;
  holds: DealHolds | null;
  steps: FamilySteps | null;
  /** The class plans a family's children are counted on; empty: every plan. */
  stepPlans: string[];
  child: number | null;
  /** What it saves over the first year, minor units; a gift's worth. */
  saves: number;
}

export type PlanCodeOutcome =
  | { given: false }
  | { given: true; valid: true; applied: boolean }
  | { given: true; valid: false; reason: CodeRefusal };

const PER_YEAR: Record<PriceInterval, number> = { week: 52, month: 12, year: 1 };

/** The payments in a year at `every`, at least one. */
export const paymentsAYear = (every: { interval: PriceInterval; count: number }): number =>
  Math.max(1, Math.floor(PER_YEAR[every.interval] / every.count));

/** What one payment of `usual` comes to with this off it: percentages rounded down, as a line's. */
export function amountWith(off: { kind: OffKind; value: number }, usual: number): number {
  if (off.kind === "percent") return usual - Math.floor((usual * off.value) / 100 + 1e-9);
  if (off.kind === "amount") return Math.max(0, usual - off.value);
  return Math.min(usual, off.value);
}

/** What a deal goes on standing on, from who it is for and why it was theirs. Null: nothing. */
export function holdsOf(
  object: ObjectDefinition,
  values: Readonly<Record<string, unknown>>,
  by: readonly WhoCan[],
): DealHolds | null {
  const who = whoCanIn(object, values);
  const are = by.filter((w) => w !== "new" && w !== "returning");
  // Being a local, once shown, is not asked again; nor is having been new.
  if (!are.length || are.includes("locals")) return null;
  // Every one it is for, not only the one true today: a student who becomes a senior keeps it.
  return {
    ...(who.who.includes("proof") ? { proofs: who.proofs } : {}),
    ...(who.who.includes("families") ? { families: true } : {}),
    ...(who.who.includes("members") ? { plans: who.plans } : {}),
  };
}

async function weighPlan(
  db: Kysely<CoreDatabase>,
  record: DiscountRecord,
  kind: "code" | "automatic",
  code: CodeRef | null,
  plan: { object: string; id: string },
  price: PlanPrice,
  weighing: Weighing,
): Promise<{ ok: true; deal: PlanDeal } | { ok: false; reason: CodeRefusal }> {
  const { currency, minCharge, facts, now } = weighing;
  const { every, amount: usual } = price;
  const { objects, named } = targetsOf(record);
  if (!every || !(objects.includes(plan.object) || named.includes(plan.id))) {
    return { ok: false, reason: "nothing_here" };
  }
  const may = await mayHave(record, code, weighing);
  if (!may.ok) return may;
  const declared = record.object.discount;
  const v = record.values;
  const minSpend = declared.minSpend ? toMinorUnits(v[declared.minSpend], currency) : null;
  if (minSpend !== null && usual < minSpend) return { ok: false, reason: "min_spend" };
  const found = {
    kind,
    discountObject: record.object.name,
    discountId: record.id,
    title: discountTitle(record),
    codeObject: code?.object ?? null,
    codeId: code?.id ?? null,
    limits: may.limits,
    usual,
  };
  const what = String(v[declared.kind] ?? "");
  if (what === "free") {
    const gift = await giftOf(db, record, currency);
    if (!gift) return { ok: false, reason: "nothing_here" };
    return {
      ok: true,
      deal: {
        ...found,
        off: { kind: "amount", value: 0 },
        amount: usual,
        payments: null,
        holds: null,
        steps: null,
        stepPlans: [],
        child: null,
        gift,
        saves: gift.worth,
      },
    };
  }
  const steps = stepsOf(record);
  let child: number | null = null;
  let off: { kind: OffKind; value: number };
  if (steps) {
    if (!facts.proved) return { ok: false, reason: "who" };
    child = await childNumber(db, facts.proved, named.includes(plan.id) ? named : [], now, now);
    off = { kind: "percent", value: stepFor(steps, child) };
  } else if (what === "percent") {
    off = { kind: "percent", value: positive(declared.percent ? v[declared.percent] : null) ?? 0 };
  } else {
    const money = declared.amount ? toMinorUnits(v[declared.amount], currency) : null;
    if (money === null || (what !== "amount" && what !== "price")) {
      return { ok: false, reason: "nothing_here" };
    }
    off = { kind: what, value: money };
  }
  if (off.kind === "percent" && (off.value <= 0 || off.value > 100)) {
    return { ok: false, reason: "nothing_here" };
  }
  const amount = amountWith(off, usual);
  if (amount >= usual) return { ok: false, reason: "nothing_here" };
  const asked = declared.payments ? positive(v[declared.payments]) : null;
  const payments = steps
    ? null
    : asked !== null
      ? Math.min(Math.floor(asked), DISCOUNT_PAYMENTS_MAX)
      : kind === "code"
        ? 1
        : null;
  if (amount === 0 && payments === null) return { ok: false, reason: "free" };
  if (amount > 0 && amount < minCharge) return { ok: false, reason: "min_charge" };
  const holds = payments === null ? holdsOf(record.object, v, steps ? ["families"] : may.by) : null;
  return {
    ok: true,
    deal: {
      ...found,
      off,
      amount,
      payments,
      holds: steps ? { ...holds, families: true } : holds,
      steps,
      stepPlans: steps && named.includes(plan.id) ? named : [],
      child,
      gift: null,
      saves: (usual - amount) * Math.min(payments ?? Number.MAX_SAFE_INTEGER, paymentsAYear(every)),
    },
  };
}

/** An offer goes on a price that is anybody's and does not move by itself. */
export const takesOffers = (price: PlanPrice, onlyForSome: boolean): boolean =>
  price.every !== null && price.amount > 0 && !price.next && !onlyForSome;

const betterThan = (deal: PlanDeal, best: PlanDeal | null): boolean =>
  !best ||
  deal.saves > best.saves ||
  // The same saving: the one that goes on, then the one that spends no code.
  (deal.saves === best.saves && deal.payments === null && best.payments !== null);

/** The best of the offers that apply by themselves to a plan's price (`takesOffers`). */
export async function bestOnPlan(
  db: Kysely<CoreDatabase>,
  { automatic, weighing }: Pick<Gathered, "automatic" | "weighing">,
  plan: { object: string; id: string },
  price: PlanPrice,
  options: { standing?: boolean | undefined; only?: string | undefined } = {},
): Promise<PlanDeal | null> {
  let best: PlanDeal | null = null;
  for (const record of automatic) {
    if (options.only && record.id !== options.only) continue;
    const weighed = await weighPlan(db, record, "automatic", null, plan, price, weighing);
    if (!weighed.ok || (options.standing && (weighed.deal.payments !== null || weighed.deal.gift)))
      continue;
    if (betterThan(weighed.deal, best)) best = weighed.deal;
  }
  return best;
}

/**
 * The one offer on a plan's price for this buyer now: the automatic ones and the code given, the
 * one that saves most over the first year. Reads only. `standing`: only offers on every payment
 * (a running plan being changed).
 */
export async function workOutPlanDeal(
  db: Kysely<CoreDatabase>,
  plan: { object: string; id: string },
  price: PlanPrice,
  buyer: DealBuyer,
  code: string | undefined,
  now: string,
  currency: string,
  options: {
    guesses?: Guesses | undefined;
    onlyForSome?: boolean | undefined;
    standing?: boolean | undefined;
    /** Only this offer: the one a running plan already has. */
    only?: string | undefined;
    /** Uses of these subscriptions are the buyer's own, given back before this one is held. */
    ownSubscriptions?: readonly string[] | undefined;
  } = {},
): Promise<{ deal: PlanDeal | null; code: PlanCodeOutcome }> {
  if (code !== undefined) await options.guesses?.check();
  const outcome = await planDealFor(db, plan, price, buyer, code, now, currency, options);
  if (outcome.code.given) {
    await (outcome.code.valid ? options.guesses?.right() : options.guesses?.wrong());
  }
  return outcome;
}

async function planDealFor(
  db: Kysely<CoreDatabase>,
  plan: { object: string; id: string },
  price: PlanPrice,
  buyer: DealBuyer,
  code: string | undefined,
  now: string,
  currency: string,
  options: {
    onlyForSome?: boolean | undefined;
    standing?: boolean | undefined;
    only?: string | undefined;
    ownSubscriptions?: readonly string[] | undefined;
  },
): Promise<{ deal: PlanDeal | null; code: PlanCodeOutcome }> {
  const none = (reason: CodeRefusal): PlanCodeOutcome =>
    code === undefined ? { given: false } : { given: true, valid: false, reason };
  if (!discountObjects().length) return { deal: null, code: none("unknown") };
  if (!takesOffers(price, options.onlyForSome === true)) {
    return { deal: null, code: none("nothing_here") };
  }
  const offers = await gather(db, buyer, code, now, currency, {
    excludeSubscriptions: options.ownSubscriptions ?? [],
  });
  const { matches, weighing } = offers;
  const best = await bestOnPlan(db, offers, plan, price, options);
  if (code === undefined) return { deal: best, code: { given: false } };
  let codeDeal: PlanDeal | null = null;
  let refusal: CodeRefusal = "unknown";
  for (const match of matches) {
    const weighed = await weighPlan(db, match.record, "code", match.code, plan, price, weighing);
    if (weighed.ok) {
      if (!codeDeal || weighed.deal.saves > codeDeal.saves) codeDeal = weighed.deal;
    } else if (refusal === "unknown") refusal = weighed.reason;
  }
  if (!codeDeal) return { deal: best, code: none(refusal) };
  const applied = betterThan(codeDeal, best);
  return { deal: applied ? codeDeal : best, code: { given: true, valid: true, applied } };
}

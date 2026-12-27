// How a plan's prices read (stage 151): to members on the plans, the plan's own page and their
// membership, and to staff in the plan editor's preview, which must say what members see. Words
// only: what a price comes to for a person, today and after, is the host's (`subscription.quote`).
import {
  eachWords,
  everyWords,
  formatDay,
  formatMinor,
  formatRate,
  inSentence,
  type OfferAnswer,
  offerPriceWords,
  type PaidEvery,
  rateWords,
  showsWho,
  type WhoAnswer,
  weeksWorth,
} from "@composable-os/client";
import { t } from "../messages/en.ts";

/** How often a subscription is charged, as the host says it. */
export type SubscriptionEvery = PaidEvery;

/** A subscription's price, or the one it moves to, in the minor unit. */
export interface SubscriptionPrice {
  amount: number;
  interval: "week" | "month" | "year";
  intervalCount: number;
}

/** A plan's price as `plans` and the editor hold it, in the major unit. */
export interface PriceLike {
  amount: number;
  unit: "week" | "month" | "year" | "once";
  count: number;
  lengthUnit: "none" | "weeks" | "months" | "payments";
  length: number | null;
  /** It stops by itself when its length is over. */
  stops?: boolean | undefined;
}
export type ShowAs = "weeks" | "always" | "never";
type Currency = string | null | undefined;

export const everyOf = (price: Pick<PriceLike, "unit" | "count">): PaidEvery | null =>
  price.unit === "once" ? null : { interval: price.unit, count: price.count };

export { rateWords };

/** Whether members see this price as a week's worth, as the plan says. */
export function showsWeekly(price: PriceLike, as: ShowAs): boolean {
  if (price.unit === "once" || as === "never") return false;
  if (price.unit === "week" && price.count === 1) return false;
  return as === "always" || (price.unit === "week" && price.count <= 4);
}

/** A price as members see it in a list: an amount, and what it is for ("a week"). */
export function shownPrice(
  price: PriceLike,
  currency: Currency,
  as: ShowAs,
): { amount: string; per: string } {
  const every = everyOf(price);
  return every && showsWeekly(price, as)
    ? { amount: formatRate(weeksWorth(price.amount, every, currency), currency), per: "a week" }
    : { amount: formatRate(price.amount, currency), per: everyWords(every) };
}

/** "No contract", "12 months", "6 payments". */
export function lengthWords(price: Pick<PriceLike, "lengthUnit" | "length">): string {
  if (price.lengthUnit === "none" || !price.length) return t("gym.memberships.plans.noContract");
  const unit = price.length === 1 ? price.lengthUnit.slice(0, -1) : price.lengthUnit;
  return `${price.length} ${unit}`;
}

/**
 * What happens when its length is over, or how to cancel one that has none. `cancel`: those words
 * (`cancelWords`), where the plan may ask for notice.
 */
export function afterWords(
  price: PriceLike,
  next: PriceLike | null,
  currency: Currency,
  cancel: string = t("gym.memberships.plans.cancelAnyTime"),
): string {
  if (price.unit === "once") return t("gym.memberships.plans.endsByItself");
  if (next) {
    return t("gym.memberships.plans.thenPrice", {
      price: `${formatRate(next.amount, currency)} ${everyWords(everyOf(next))}`,
    });
  }
  if (price.stops) return t("gym.memberships.plans.thenStops");
  return price.lengthUnit === "none" ? cancel : t("gym.memberships.plans.keepsGoing");
}

const WEEKS = { weeks: 1, months: 146_097 / 4800 / 7, payments: 0 } as const;

/** What a week comes to, to compare two prices with: never shown. */
function compared(price: PriceLike, currency: Currency): number {
  const every = everyOf(price);
  if (every) return weeksWorth(price.amount, every, currency);
  const weeks = price.lengthUnit === "none" ? 0 : WEEKS[price.lengthUnit] * (price.length ?? 0);
  return weeks > 0 ? price.amount / weeks : price.amount;
}

/**
 * The price a list of plans says: the lowest, by what a week of it comes to, as members see it.
 * `from`: it has others. A short price that moves to another counts as the price it moves to, so
 * a list never says a price nobody keeps, and one paid once is said only when there is no other.
 * Null: no price is shown ("Contact us").
 */
export function leadPrice(
  prices: readonly (PriceLike & { next?: PriceLike | null })[],
  currency: Currency,
  as: ShowAs,
): { amount: string; per: string; from: boolean } | null {
  const all = prices.map((p) => p.next ?? p);
  // One paid once says a whole term's amount, which reads as dear beside a plan paid by the week.
  const regular = all.filter((p) => p.unit !== "once");
  const kept = regular.length ? regular : all;
  const [first, ...rest] = kept;
  if (!first) return null;
  const lowest = rest.reduce(
    (best, p) => (compared(p, currency) < compared(best, currency) ? p : best),
    first,
  );
  const shown = shownPrice(lowest, currency, as);
  const from = all.some((p) => {
    const other = shownPrice(p, currency, as);
    return other.amount !== shown.amount || other.per !== shown.per;
  });
  return { ...shown, from };
}

/** "From $27 a week", "$32 a week", or "Contact us". */
export function leadPriceWords(lead: ReturnType<typeof leadPrice>): string {
  if (!lead) return t("gym.memberships.plans.contactUs");
  const price = `${lead.amount} ${lead.per}`;
  return lead.from ? t("gym.memberships.plans.fromPrice", { price }) : price;
}

// --- Who a price is for, and the offer on it (stage 170) ----------------------------------------------

interface OnSale {
  who: WhoAnswer;
  offer: OfferAnswer | null;
}

/**
 * The plans someone is shown: without the ones, and the prices, that are for other people. What they
 * could open (with their card, their postcode, by signing in) stays, and says so.
 */
export function plansShown<P extends PriceLike & OnSale, T extends { who: WhoAnswer; prices: P[] }>(
  plans: readonly T[],
): T[] {
  return plans.flatMap((plan) => {
    if (!showsWho(plan.who)) return [];
    const prices = plan.prices.filter((price) => showsWho(price.who));
    // A plan with no price at all says to ask; one whose every price is for others is not theirs.
    return plan.prices.length && !prices.length ? [] : [{ ...plan, prices }];
  });
}

/** What opens a price of a plan: the plan's own need first, then the price's. Null: nothing does. */
export const needOf = (plan: { who: WhoAnswer }, price: { who: WhoAnswer } | null) =>
  plan.who.needs ? plan.who : price?.who.needs ? price.who : null;

/** A price with its offer: the usual one, the offer's and what follows it. Null: no offer on it. */
export function offered(price: PriceLike & { offer: OfferAnswer | null }, currency: Currency) {
  const { offer } = price;
  if (!offer) return null;
  const every = everyOf(price);
  return {
    title: offer.title,
    gift: offer.gift,
    // Something free with it, at the usual price.
    cheaper: offer.amount < offer.usual,
    usual: rateWords(offer.usual, currency, every),
    now: offerPriceWords(offer, every, currency),
  };
}

/** The offer a list of plans says beside a plan: the first of its prices that has one. */
export const planOffer = (
  prices: readonly (PriceLike & { offer: OfferAnswer | null })[],
  currency: Currency,
) => {
  const first = prices.find((price) => price.offer !== null);
  const words = first ? offered(first, currency) : null;
  return words
    ? {
        ...words,
        // Crossed out only when the offer is on everything the lead price stands for.
        crossed: words.cheaper && prices.every((price) => price.offer !== null),
      }
    : null;
};

// --- Before joining: what the host says it comes to -------------------------------------------------

interface Payments {
  amount: number;
  from: string;
  every: PaidEvery | null;
  times: number | null;
}
interface Quoted {
  currency: string;
  /** Joining fees with it. */
  today: number;
  fees: readonly { name: string; amount: number }[];
  payments: readonly Payments[];
}

/** What of today's payment is the plan itself, without the joining fees. */
const planToday = (quote: Quoted) =>
  quote.today - quote.fees.reduce((sum, fee) => sum + fee.amount, 0);

/** What is paid today: "$64.00 today", or "$99.00 joining fee + $64.00 today" (stage 160). */
export function todayWords(quote: Quoted): string {
  const money = (minor: number) => formatMinor(minor, quote.currency);
  const plan = planToday(quote);
  const parts = [
    ...quote.fees.map((fee) => `${money(fee.amount)} ${inSentence(fee.name)}`),
    ...(plan > 0 || !quote.fees.length ? [money(plan)] : []),
  ];
  return t("gym.memberships.plans.today", { amount: parts.join(" + ") });
}

/** The joining fees and what they make today's payment come to, a row each. Empty with no fee. */
export function feeRows(quote: Quoted): { label: string; value: string }[] {
  if (!quote.fees.length) return [];
  return [
    ...quote.fees.map((fee) => ({
      label: fee.name,
      value: formatMinor(fee.amount, quote.currency),
    })),
    {
      label: t("gym.memberships.plans.totalToday"),
      value: formatMinor(quote.today, quote.currency),
    },
  ];
}

/**
 * What follows today's payment, for the line beside it: "then $64 every 2 weeks", with the day when
 * the first full payment is not today. Null when nothing does (paid once).
 */
export function thenWords(quote: Quoted): string | null {
  const [first, second] = quote.payments;
  if (!first) return null;
  const today = planToday(quote) > 0 || first.amount === 0;
  const goesOn = first.every && (first.times === null || first.times > 1);
  if (today && goesOn) {
    return t("gym.memberships.plans.then", {
      price: rateWords(first.amount, quote.currency, first.every),
    });
  }
  const later = today ? second : first;
  if (!later) return null;
  return t("gym.memberships.plans.thenFrom", {
    price: rateWords(later.amount, quote.currency, later.every),
    day: formatDay(later.from),
  });
}

/**
 * Every payment, a row each, when there is more to say than one price again and again: the days
 * before the shared payment day, a short price, its last days and the price after. Empty otherwise.
 */
export function paymentRows(quote: Quoted): { label: string; value: string }[] {
  if (quote.payments.length < 2) return [];
  return quote.payments.map((p) => {
    const day = formatDay(p.from);
    return {
      label:
        p.every && p.times !== null && p.times > 1
          ? t("gym.memberships.plans.paymentsFrom", { count: p.times, day })
          : p.every && p.times === null
            ? t("gym.memberships.plans.fromDay", { day })
            : day,
      value:
        p.every && p.times === 1
          ? formatMinor(p.amount, quote.currency)
          : rateWords(p.amount, quote.currency, p.every),
    };
  });
}

// --- After joining -----------------------------------------------------------------------------------

/** "every 2 weeks", "each month": how often a subscription is charged. */
export const chargedWords = (sub: {
  interval: PaidEvery["interval"];
  intervalCount: number;
}): string => eachWords({ interval: sub.interval, count: sub.intervalCount });

/** The contract a member is in, and the price they move to: null when there is neither. */
export function agreedWords(
  sub: {
    currency: string;
    committedUntil: string | null;
    movesAt: string | null;
    movesTo: SubscriptionPrice | null;
  },
  now = Date.now(),
): string | null {
  const parts: string[] = [];
  if (sub.movesAt && sub.movesTo) {
    const { amount, interval, intervalCount } = sub.movesTo;
    parts.push(
      t("gym.memberships.plans.movesTo", {
        price: rateWords(amount, sub.currency, { interval, count: intervalCount }),
        day: formatDay(sub.movesAt),
      }),
    );
  }
  if (sub.committedUntil && Date.parse(sub.committedUntil) > now) {
    parts.push(t("gym.memberships.plans.contractTo", { day: formatDay(sub.committedUntil) }));
  }
  return parts.join(" ") || null;
}

// What someone agrees to when they join (stage 151, ADRs 2111 to 2113), worked out from the price
// they chose, the plan's trial and the business's payment day: what is paid today and until when,
// when the schedule starts, the contract's last day and the day the price moves. Pure: the same
// function answers what the member is shown before paying (`subscription.quote`) and what is asked
// of the provider and kept on the checkout (`subscription.start`), so the two cannot differ.
//
// Dates a person is told (a contract's last day, a shared payment day) are the business's calendar,
// in its time zone. The schedule itself is the provider's, whose periods are counted in UTC with a
// month's last day clamped; `addPeriods` counts as it does, so a move lands on a period's end when
// the two should meet.
import type { PlanPayDaySpec } from "@composable-os/sdk";
import type { ObjectDefinition } from "../fields/types.ts";
import { addLocalDays, type LocalParts, localParts, wallClockToIso } from "../time/local.ts";
import type { PlanPrice, PriceInterval, PriceLength } from "./prices.ts";

const DAY = 86_400_000;
/** The provider holds a first charge at least 48 hours ahead (Stripe's `trial_end`): an hour more. */
export const HOLD_AT_LEAST_MS = 49 * 3_600_000;

const daysInMonth = (year: number, month: number) =>
  new Date(Date.UTC(year, month, 0)).getUTCDate();

/** `from` plus `count` of an interval, as the provider counts: in UTC, a month's day clamped. */
export function addPeriods(from: string, interval: PriceInterval, count: number): string {
  const at = new Date(from);
  if (interval === "week") return new Date(at.getTime() + 7 * count * DAY).toISOString();
  const months = at.getUTCMonth() + (interval === "month" ? count : 12 * count);
  const year = at.getUTCFullYear() + Math.floor(months / 12);
  const month = ((months % 12) + 12) % 12;
  const day = Math.min(at.getUTCDate(), daysInMonth(year, month + 1));
  at.setUTCFullYear(year, month, day);
  return at.toISOString();
}

/** `from` plus a length counted from it; `every` for a number of payments. */
export function addLength(
  from: string,
  length: PriceLength,
  every: { interval: PriceInterval; count: number } | null,
): string {
  if (length.unit === "weeks") return addPeriods(from, "week", length.count);
  if (length.unit === "months") return addPeriods(from, "month", length.count);
  return every ? addPeriods(from, every.interval, every.count * length.count) : from;
}

/** `addLength` in the business's calendar: the same time of day, however the clocks change. */
export function addLocalLength(
  from: string,
  length: PriceLength,
  every: { interval: PriceInterval; count: number } | null,
  timeZone: string,
): string {
  const p = localParts(from, timeZone);
  const [weeks, months] =
    length.unit === "weeks"
      ? [length.count, 0]
      : length.unit === "months"
        ? [0, length.count]
        : !every
          ? [0, 0]
          : every.interval === "week"
            ? [every.count * length.count, 0]
            : [0, every.count * length.count * (every.interval === "year" ? 12 : 1)];
  const index = p.month - 1 + months;
  const year = p.year + Math.floor(index / 12);
  const month = (((index % 12) + 12) % 12) + 1;
  const date = addLocalDays(
    { year, month, day: Math.min(p.day, daysInMonth(year, month)) },
    7 * weeks,
  );
  return wallClockToIso({ ...date, hour: p.hour, minute: p.minute, second: p.second }, timeZone);
}

/** One payment day for everybody: a weekday for weekly prices, a date for monthly ones. */
export interface PayDay {
  weekday: number | null;
  date: number | null;
  /** The days until the first shared day: charged by the day, or as a whole payment. */
  first: "days" | "full";
}

/** The payment day `values` declare (a plan's fields, or the settings); null: none set there. */
function payDayFrom(
  names: PlanPayDaySpec["settings"],
  read: (name: string) => unknown,
): PayDay | "joined" | null {
  const day = read(names.day);
  if (day === "joined") return "joined";
  if (day !== "shared") return null;
  const within = (value: unknown, most: number) => {
    const n = value == null || value === "" ? Number.NaN : Number(value);
    return Number.isInteger(n) && n >= 1 && n <= most ? n : null;
  };
  return {
    weekday: within(read(names.weekday), 7),
    date: within(read(names.date), 28),
    first: read(names.first) === "full" ? "full" : "days",
  };
}

/** The plan's own payment day when it has one, else the business's; null: the day each joined. */
export function payDayOf(
  plan: ObjectDefinition,
  readPlan: (name: string) => unknown,
  settings: Readonly<Record<string, unknown>>,
): PayDay | null {
  const declared = plan.sellable?.recurring?.payDay;
  if (!declared) return null;
  const own = declared.plan ? payDayFrom(declared.plan, readPlan) : null;
  const day = own ?? payDayFrom(declared.settings, (name) => settings[name] ?? null);
  return day === "joined" ? null : day;
}

const localDate = (p: Pick<LocalParts, "year" | "month" | "day">) =>
  Date.UTC(p.year, p.month - 1, p.day) / DAY;

/** The first shared payment day at or after `from` for a price paid `every`, or null: none set. */
function firstSharedDay(
  from: string,
  every: { interval: PriceInterval; count: number },
  payDay: PayDay,
  timeZone: string,
): string | null {
  const p = localParts(from, timeZone);
  // At midday, so the provider's own day (UTC, or the account's zone) is the same date for most of
  // the world and a change of clocks never moves it to the day before.
  const at = (date: { year: number; month: number; day: number }) =>
    wallClockToIso({ ...date, hour: 12, minute: 0, second: 0 }, timeZone);
  if (every.interval === "week") {
    if (payDay.weekday === null) return null;
    const ahead = (payDay.weekday - p.weekday + 7) % 7;
    const day = at(addLocalDays(p, ahead));
    return day >= from ? day : at(addLocalDays(p, ahead + 7));
  }
  if (payDay.date === null) return null;
  const day = at({ year: p.year, month: p.month, day: payDay.date });
  if (day >= from) return day;
  const next =
    p.month === 12 ? { year: p.year + 1, month: 1 } : { year: p.year, month: p.month + 1 };
  return at({ ...next, day: payDay.date });
}

/** What joining on a price means, from now on. */
export interface JoiningTerms {
  /** Paid on the provider's page now, joining fees with it, minor units. */
  today: number;
  /** A shared payment day: what is paid now covers the days until then, when the schedule starts. */
  first: { amount: number; until: string } | null;
  /** Free until then: the plan's trial, or an offer's. */
  freeUntil: string | null;
  /** When the first full payment is charged: now, or when the first part or free time is over. */
  startsAt: string;
  /** The contract's last moment; null with no contract. */
  committedUntil: string | null;
  /** It starts after the day they join: nothing is given before, and nothing but fees taken. */
  startsLater: string | null;
  /** The subscription ends by itself then (ADR 2211). */
  stopsAt: string | null;
  /** When the price moves, and what is paid between the last full payment and then. */
  move: { at: string; part: { amount: number; from: string } | null } | null;
}

/** The part of one payment that `days` of a period of `periodDays` come to, rounded half up. */
export function partOf(amount: number, days: number, periodDays: number): number {
  if (periodDays <= 0 || days <= 0) return 0;
  if (days >= periodDays) return amount;
  return Math.round((amount * days) / periodDays);
}

/**
 * The last full payment's end before `moveAt`, and what is paid for the days between, when the
 * price moves inside a period; null when it moves as one ends. `from`: a period's end known.
 */
export function lastPart(
  price: { amount: number; every: { interval: PriceInterval; count: number } },
  from: string,
  moveAt: string,
): { amount: number; from: string } | null {
  let start = from;
  let end = addPeriods(from, price.every.interval, price.every.count);
  // Counted from `from` each time, so a clamped month does not drift.
  for (let n = 2; Date.parse(end) <= Date.parse(moveAt) + DAY / 2 && n < 1000; n += 1) {
    start = end;
    end = addPeriods(from, price.every.interval, price.every.count * n);
  }
  const days = Math.round((Date.parse(moveAt) - Date.parse(start)) / DAY);
  if (days <= 0) return null;
  const period = Math.round((Date.parse(end) - Date.parse(start)) / DAY);
  return { amount: partOf(price.amount, days, period), from: start };
}

export function joiningTerms(input: {
  price: PlanPrice;
  now: string;
  /** Days of the plan's free trial, when this person gets one. */
  trialDays: number | null;
  /** Free until then: a continuation offer taken. */
  freeUntil: string | null;
  payDay: PayDay | null;
  timeZone: string;
  /** What is charged once, with the first payment (ADR 2200): now, also when the plan is free. */
  fees?: number;
  /** The day it starts, when that is not today (ADR 2213): the first payment is then. */
  startsAt?: string | null;
}): JoiningTerms {
  const { price, now, payDay, timeZone, fees = 0 } = input;
  const { every } = price;
  if (!every) {
    return {
      today: price.amount + fees,
      first: null,
      freeUntil: null,
      startsAt: now,
      committedUntil: null,
      startsLater: null,
      stopsAt: null,
      move: null,
    };
  }
  // A start later than today: nothing is taken for the plan until then. A trial runs from it.
  const later = input.startsAt ?? null;
  let free = input.trialDays
    ? new Date(Date.parse(later ?? now) + input.trialDays * DAY).toISOString()
    : (later ?? input.freeUntil);
  let first: JoiningTerms["first"] = null;
  if (free) {
    // Free time runs on to the first shared day (one the provider can still be given).
    const soonest = new Date(Date.parse(now) + HOLD_AT_LEAST_MS).toISOString();
    free =
      (payDay && firstSharedDay(free > soonest ? free : soonest, every, payDay, timeZone)) ?? free;
  } else if (payDay && price.amount > 0) {
    const soonest = new Date(Date.parse(now) + HOLD_AT_LEAST_MS).toISOString();
    const today = firstSharedDay(now, every, payDay, timeZone);
    const local = localParts(now, timeZone);
    // Joining on the day itself is a full payment now, on the day it will be from then on.
    if (today && localDate(localParts(today, timeZone)) !== localDate(local)) {
      const until = firstSharedDay(soonest, every, payDay, timeZone) as string;
      const days = localDate(localParts(until, timeZone)) - localDate(local);
      const period = Math.round(
        (Date.parse(until) - Date.parse(addPeriods(until, every.interval, -every.count))) / DAY,
      );
      first = {
        amount: payDay.first === "full" ? price.amount : partOf(price.amount, days, period),
        until,
      };
    }
  }
  const startsAt = first?.until ?? free ?? now;
  const { length, next } = price;
  let move: JoiningTerms["move"] = null;
  if (next && length) {
    const at = addLength(startsAt, length, every);
    move = { at, part: lastPart({ amount: price.amount, every }, startsAt, at) };
  }
  const own = length
    ? addLocalLength(length.unit === "payments" ? startsAt : (free ?? now), length, every, timeZone)
    : null;
  // A price that moves is a way in, unless it says it is a contract (ADR 2211): then what they are
  // held to is the later price's own, from the day it starts.
  const committedUntil = next
    ? next.length && move
      ? addLocalLength(move.at, next.length, next.every, timeZone)
      : price.contract
        ? own
        : null
    : own;
  const stopsAt = price.stops && !next ? own : next?.stops && next.length ? committedUntil : null;
  return {
    today: (free ? 0 : (first?.amount ?? price.amount)) + fees,
    first,
    freeUntil: later && !input.trialDays ? null : free,
    startsAt,
    committedUntil,
    startsLater: later && free ? (input.trialDays ? later : free) : null,
    stopsAt,
    move,
  };
}

// What leaving takes (stage 161, ADRs 2210 to 2212), worked out and nothing else: what a plan says
// of notice and of leaving inside a contract, frozen on each subscription when it starts; the last
// day; every payment until then; and what leaving early costs. Pure, so the member is shown exactly
// what is asked of the payment provider, and a test can hold both to it.
//
// The schedule is the provider's (terms.ts): periods in UTC, a month's last day clamped. The last
// day is the business's calendar. A last day that falls on the same day as a payment is that
// payment's moment, so nobody is charged for the few hours between the two.
import type { PlanLeavingSpec } from "@composable-os/sdk";
import type { ObjectDefinition } from "../fields/types.ts";
import { toMinorUnits } from "../orders/settings.ts";
import { addLocalDays, localParts, wallClockToIso } from "../time/local.ts";
import type { PlanPrice, PriceInterval } from "./prices.ts";
import { addPeriods, type JoiningTerms, partOf } from "./terms.ts";

const DAY = 86_400_000;
const at = (iso: string) => Date.parse(iso);

export const NOTICE_UNITS = ["days", "weeks", "months", "payments"] as const;
export type NoticeUnit = (typeof NOTICE_UNITS)[number];
/** Who may end it inside the contract, and what it costs. */
export const EARLY_WAYS = ["staff", "amount", "share", "free"] as const;
export type EarlyWay = (typeof EARLY_WAYS)[number];

/** The longest notice, in each unit: about a year. */
const MAX_NOTICE: Record<NoticeUnit, number> = { days: 366, weeks: 52, months: 12, payments: 52 };
/** The most reasons a plan lists, and how long each may be. */
export const MAX_REASONS = 10;
export const MAX_REASON = 60;

/** What a subscription agreed to about leaving, kept on it (`leave_terms`). */
export interface LeaveTerms {
  /** Null: it ends when what is paid runs out. */
  notice: { unit: NoticeUnit; count: number } | null;
  /** Leaving before the contract ends; null: nothing is asked for it. */
  early:
    | { how: "staff" }
    | { how: "free" }
    | { how: "amount"; amount: number }
    | { how: "share"; percent: number }
    | null;
  /** The reasons that make it free, with proof. */
  reasons: string[];
  /** Days before the contract ends that they are told; 0: not told. */
  tellDays: number;
  /** Payments the contract came to when they joined, for "4 of 10 payments left". */
  payments: number | null;
}

const whole = (value: unknown): number => {
  const n = typeof value === "number" ? value : value == null || value === "" ? 0 : Number(value);
  return Number.isInteger(n) && n > 0 ? n : 0;
};

/** The gym's own list, one a line or with commas between. */
export function reasonsOf(value: unknown): string[] {
  const seen = new Set<string>();
  for (const part of String(value ?? "").split(/[,\n]/)) {
    const reason = part.trim().slice(0, MAX_REASON);
    if (reason) seen.add(reason);
  }
  return [...seen].slice(0, MAX_REASONS);
}

/**
 * What a plan and the price chosen say of leaving now, for whoever joins now; null for a plan whose
 * pack declares none. While the business has not switched it on, notice and what leaving costs are
 * left out: only being told before a contract ends is kept.
 */
export function leaveTermsOf(
  declared: PlanLeavingSpec | undefined,
  readPlan: (name: string) => unknown,
  settings: Readonly<Record<string, unknown>>,
  price: Pick<PlanPrice, "leaveAmount">,
  currency: string,
  payments: number | null,
): LeaveTerms | null {
  if (!declared) return null;
  const tellDays = Math.min(366, whole(settings[declared.settings.tellDays]));
  if (settings[declared.settings.on] !== true) {
    return { notice: null, early: null, reasons: [], tellDays, payments };
  }
  const { plan } = declared;
  const unit = NOTICE_UNITS.find((u) => u === readPlan(plan.noticeUnit)) ?? "days";
  const count = Math.min(MAX_NOTICE[unit], whole(readPlan(plan.noticeCount)));
  const how = EARLY_WAYS.find((way) => way === readPlan(plan.early));
  let early: LeaveTerms["early"] = null;
  if (how === "staff" || how === "free") early = { how };
  else if (how === "amount") {
    // A price's own amount first: $300 for 18 months, $200 for 12.
    const amount = price.leaveAmount ?? toMinorUnits(readPlan(plan.amount), currency) ?? 0;
    early = amount > 0 ? { how, amount } : { how: "free" };
  } else if (how === "share") {
    const percent = Math.min(100, whole(readPlan(plan.share)));
    early = percent > 0 ? { how, percent } : { how: "free" };
  }
  const reasons = early && early.how !== "free" ? reasonsOf(readPlan(plan.reasons)) : [];
  return { notice: count ? { unit, count } : null, early, reasons, tellDays, payments };
}

/** Terms kept on a row: parsed, or null. */
export function storedLeaveTerms(stored: unknown): LeaveTerms | null {
  const value = typeof stored === "string" ? (JSON.parse(stored) as unknown) : stored;
  return value && typeof value === "object" ? (value as LeaveTerms) : null;
}

/** Whether a plan object lets a business say what leaving takes. */
export const leavingOf = (plan: ObjectDefinition | undefined): PlanLeavingSpec | undefined =>
  plan?.sellable?.recurring?.leaving;

// --- The payments ahead -----------------------------------------------------------------------------

interface Paid {
  amount: number;
  interval: PriceInterval;
  count: number;
}

/** A subscription's schedule from the end of what is paid. */
export interface Schedule {
  /** The paid period's start and end; the next payment is at `end`. */
  start: string;
  end: string;
  price: Paid;
  /** Another price from `at`: one it moves to, or a cheaper plan asked for. */
  moves: (Paid & { at: string }) | null;
}

/** One payment to come, and the days it pays for. */
export interface ComingPayment {
  at: string;
  until: string;
  amount: number;
  /** It pays for only a part of a period: the days up to the last one. */
  part: boolean;
}

interface Period {
  from: string;
  to: string;
  amount: number;
  /** Cut short where the price moves: the whole period it would have been. */
  whole: { to: string; amount: number };
}

/** As the provider counts on from `from` when a month's last day was clamped: the 31st comes back. */
function periodsFrom(from: string, paid: Paid, n: number, day: number): string {
  const next = addPeriods(from, paid.interval, paid.count * n);
  if (paid.interval === "week" || n === 0) return next;
  const d = new Date(next);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d.toISOString();
}

/** The day of the month payments are taken on, though this period's end was clamped to a short one. */
function cycleDay(start: string, end: string): number {
  const e = new Date(end);
  const last = new Date(Date.UTC(e.getUTCFullYear(), e.getUTCMonth() + 1, 0)).getUTCDate();
  return e.getUTCDate() === last
    ? Math.max(e.getUTCDate(), new Date(start).getUTCDate())
    : e.getUTCDate();
}

/** Each period to come, in order, for ever. */
function* periodsAhead(s: Schedule): Generator<Period> {
  let paid = s.price;
  let then = s.moves;
  let from = s.end;
  let day = cycleDay(s.start, s.end);
  let base = from;
  let n = 0;
  for (;;) {
    if (then && at(from) >= at(then.at) - DAY / 2) {
      const alike = then.interval === paid.interval && then.count === paid.count;
      paid = then;
      then = null;
      if (!alike) {
        base = from;
        n = 0;
        day = new Date(from).getUTCDate();
      }
    }
    n += 1;
    const to = periodsFrom(base, paid, n, day);
    const whole = { to, amount: paid.amount };
    // The price moves inside this period: only the days until then, at this price (ADR 2111).
    if (then && at(then.at) < at(to) - DAY / 2) {
      const days = Math.round((at(then.at) - at(from)) / DAY);
      const period = Math.round((at(to) - at(from)) / DAY);
      yield { from, to: then.at, amount: partOf(paid.amount, days, period), whole };
      from = then.at;
      base = from;
      n = 0;
      day = new Date(from).getUTCDate();
      paid = then;
      then = null;
      continue;
    }
    yield { from, to, amount: paid.amount, whole };
    from = to;
  }
}

/** More periods than any contract has. */
const MOST_PERIODS = 1200;

/** What a period costs up to `until`, by the time used of it, as the provider works it out. */
export function amountUntil(amount: number, from: string, until: string, to: string): number {
  if (at(until) >= at(to)) return amount;
  return Math.max(
    0,
    Math.round((amount * (at(until) - at(from))) / Math.max(1, at(to) - at(from))),
  );
}

/**
 * Every payment from the end of what is paid until `last`, the final one by the days used. `slack`:
 * a payment this close before `last` is not taken (a contract counted in the business's calendar
 * ends an hour or so off the provider's when the clocks change).
 */
export function paymentsUntil(s: Schedule, last: string, slack = 0): ComingPayment[] {
  const out: ComingPayment[] = [];
  for (const p of periodsAhead(s)) {
    if (at(p.from) >= at(last) - slack || out.length >= MOST_PERIODS) break;
    // Leaving inside the period the price moves in: it does not move, and the days are at the old
    // price, which is what moves.ts asks for.
    if (at(p.whole.to) > at(last) && p.to !== p.whole.to) {
      const amount = amountUntil(p.whole.amount, p.from, last, p.whole.to);
      out.push({ at: p.from, until: last, amount, part: true });
      break;
    }
    const cut = at(p.to) > at(last);
    out.push({
      at: p.from,
      until: cut ? last : p.to,
      amount: cut ? amountUntil(p.amount, p.from, last, p.to) : p.amount,
      part: cut || p.to !== p.whole.to,
    });
    if (cut) break;
  }
  return out.filter((p) => p.amount > 0);
}

export const totalOf = (payments: readonly { amount: number }[]): number =>
  payments.reduce((sum, p) => sum + p.amount, 0);

/** The end of what `count` more payments pay for; with none left, of what is paid. */
function afterPayments(s: Schedule, count: number): string {
  if (count <= 0) return s.end;
  let n = 0;
  for (const p of periodsAhead(s)) {
    n += 1;
    if (n >= count) return p.to;
  }
  return s.end;
}

/** `last`, or the payment that falls on the same local day: that payment is not taken. */
export function onPaymentDay(s: Schedule, last: string, timeZone: string): string {
  const day = localParts(last, timeZone).date;
  const same = (when: string) => localParts(when, timeZone).date === day;
  if (same(s.end)) return s.end;
  let n = 0;
  for (const p of periodsAhead(s)) {
    if (same(p.to)) return p.to;
    if (at(p.to) > at(last) || ++n > MOST_PERIODS) break;
  }
  return last;
}

/** The last second of a local day. */
export function endOfDay(date: { year: number; month: number; day: number }, timeZone: string) {
  return wallClockToIso({ ...date, hour: 23, minute: 59, second: 59 }, timeZone);
}

/** The business's day that notice given at `given` runs to, counted in days, weeks or months. */
export function noticeDay(
  given: string,
  notice: { unit: Exclude<NoticeUnit, "payments">; count: number },
  timeZone: string,
): { year: number; month: number; day: number } {
  const from = localParts(given, timeZone);
  if (notice.unit !== "months") {
    return addLocalDays(from, notice.count * (notice.unit === "weeks" ? 7 : 1));
  }
  const index = from.month - 1 + notice.count;
  const year = from.year + Math.floor(index / 12);
  const month = (index % 12) + 1;
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return { year, month, day: Math.min(from.day, last) };
}

/**
 * The last day when notice is given at `given`: the notice counted from that day, and never before
 * what is already paid runs out. `taken`: payments made since then, which notice in payments counts.
 */
export function lastDayAfterNotice(
  s: Schedule,
  notice: LeaveTerms["notice"],
  given: string,
  timeZone: string,
  taken = 0,
): string {
  if (!notice) return s.end;
  const { unit, count } = notice;
  if (unit === "payments") return afterPayments(s, count - taken);
  const end = endOfDay(noticeDay(given, { unit, count }, timeZone), timeZone);
  return at(end) <= at(s.end) ? s.end : onPaymentDay(s, end, timeZone);
}

/** Whether `last` is before the contract's end. */
export const insideContract = (last: string, committedUntil: string | null): boolean =>
  committedUntil !== null && at(last) < at(committedUntil) - DAY / 2;

/** What is left of the contract after `last`, in money: never charged more than this. */
export function leftOfContract(s: Schedule, last: string, committedUntil: string): number {
  return Math.max(
    0,
    totalOf(paymentsUntil(s, committedUntil, DAY / 2)) - totalOf(paymentsUntil(s, last)),
  );
}

/** What leaving on `last` costs by the terms; staff-only is nothing until staff say. */
export function leavingFee(
  s: Schedule,
  terms: LeaveTerms | null,
  last: string,
  committedUntil: string | null,
): number {
  const early = terms?.early;
  if (!early || committedUntil === null || !insideContract(last, committedUntil)) return 0;
  if (early.how === "staff" || early.how === "free") return 0;
  const left = leftOfContract(s, last, committedUntil);
  return early.how === "amount"
    ? Math.min(early.amount, left)
    : Math.min(left, Math.round((left * early.percent) / 100));
}

/** Payments still to take before the contract ends. */
export const paymentsLeft = (s: Schedule, committedUntil: string): number =>
  paymentsUntil(s, committedUntil, DAY / 2).length;

/** Whether the next payment is the last one before `last`, or there is none. */
export const nextIsLast = (s: Schedule, last: string): boolean => paymentsUntil(s, last).length < 2;

/** Every payment of a contract for somebody joining on `terms`, after a first part; null with none. */
export function paymentsOfContract(price: PlanPrice, terms: JoiningTerms): ComingPayment[] | null {
  const { every, next } = price;
  if (!every || !terms.committedUntil) return null;
  const s: Schedule = {
    start: terms.startsAt,
    end: terms.startsAt,
    price: { amount: price.amount, interval: every.interval, count: every.count },
    moves:
      terms.move && next?.every
        ? {
            at: terms.move.at,
            amount: next.amount,
            interval: next.every.interval,
            count: next.every.count,
          }
        : null,
  };
  return paymentsUntil(s, terms.committedUntil, DAY / 2);
}

/** How many payments a contract comes to for somebody joining on `terms`; null with none. */
export function contractPayments(price: PlanPrice, terms: JoiningTerms): number | null {
  const payments = paymentsOfContract(price, terms);
  return payments && payments.length + (terms.first ? 1 : 0);
}

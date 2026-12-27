// What pausing takes (stage 162, ADRs 2220 to 2223), worked out and nothing else: what a plan and the
// price chosen say of pausing, kept on each subscription when it starts; which rule stops a pause and
// when it stops applying; what it costs; and where a contract's end goes. Pure, so a member is shown
// exactly what is judged and charged, and a test can hold both to it.
//
// A pause is counted in whole days of the business's calendar: from the day it starts up to, and not
// counting, the day they are back.
import type { PlanPausingSpec } from "@composable-os/sdk";
import { toMinorUnits } from "../orders/settings.ts";
import { addLocalDays, localParts, parseLocalDate, wallClockToIso } from "../time/local.ts";
import type { PriceInterval } from "./prices.ts";
import { addPeriods } from "./terms.ts";

export interface Paid {
  amount: number;
  interval: PriceInterval;
  count: number;
}

const DAY = 86_400_000;
/** The longest pause the host asks for (the gatekeeper's limit too). */
export const MAX_PAUSE_DAYS = 366;

export type PauseUnit = "days" | "weeks" | "months";

/** What a pause costs. `unit`: what a share is counted in. */
export type PauseFee =
  | { how: "once" | "week" | "month"; amount: number }
  | { how: "share"; percent: number; unit: "weeks" | "months" };

/** What a subscription agreed to about pausing, kept on it (`pause_terms`). */
export interface PauseTerms {
  /** Who starts one. `staff`: a plan that says nothing of it, as every plan was before stage 162. */
  who: "members" | "ask" | "special" | "staff";
  /** False: its price has no pausing. */
  allowed: boolean;
  unit: PauseUnit;
  min: number;
  max: number;
  /** Null: any number of days between the two. */
  step: number | null;
  most: { in: "year" | "rolling"; length: number | null; times: number | null } | null;
  noticeDays: number;
  fee: PauseFee | null;
  /** `payment`: it starts and ends on days a payment is taken. */
  starts: "any" | "payment";
  notFirst: { unit: "weeks" | "months"; count: number } | { unit: "contract" } | null;
  /** The days paused are added to the end of the contract. */
  adds: boolean;
}

/** One of the business's special reasons, as its record says now. */
export interface PauseReason {
  id: string;
  name: string;
  /** Null: no set end. */
  longest: { unit: "weeks" | "months"; count: number } | null;
  free: boolean;
  proof: boolean;
}

const whole = (value: unknown): number | null => {
  const n = value == null || value === "" ? Number.NaN : Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
};
const yes = (value: unknown) => value === true || value === 1;

/**
 * What a plan and a price say of pausing now; null for a plan that says nothing about who may, whose
 * subscriptions are paused by staff inside its shortest and longest days.
 */
export function pauseTermsOf(
  declared: PlanPausingSpec | undefined,
  readPlan: (name: string) => unknown,
  price: PricePausing | null,
  currency: string,
): PauseTerms | null {
  if (!declared) return null;
  const { plan } = declared;
  const who = readPlan(plan.who);
  if (who !== "members" && who !== "ask" && who !== "special") return null;
  const unit = readPlan(plan.unit) === "months" ? "months" : "weeks";
  const own = price?.rule === "own" ? price : null;
  const amount = own?.amount ?? toMinorUnits(readPlan(plan.amount), currency);
  const longest = unit === "months" ? 12 : 52;
  const min = Math.min(longest, whole(readPlan(plan.min)) ?? 1);
  const max = Math.min(longest, own?.max ?? whole(readPlan(plan.max)) ?? longest);
  const length = own?.most ?? whole(readPlan(plan.most));
  const times = whole(readPlan(plan.times));
  const firstUnit = readPlan(plan.firstUnit);
  const first = whole(readPlan(plan.first));
  return {
    who,
    allowed: price?.rule !== "none",
    unit,
    // A price whose own longest is under the plan's shortest: its longest is all it can be.
    min: Math.min(min, max),
    max,
    step: whole(readPlan(plan.step)),
    most:
      length || times
        ? { in: readPlan(plan.mostIn) === "rolling" ? "rolling" : "year", length, times }
        : null,
    noticeDays: Math.min(MAX_PAUSE_DAYS, whole(readPlan(plan.notice)) ?? 0),
    // A price that says 0 is free to pause, whatever way the plan charges.
    fee:
      own?.amount === 0
        ? null
        : feeOf(readPlan(plan.fee), amount, whole(readPlan(plan.share)), unit),
    starts: readPlan(plan.starts) === "payment" ? "payment" : "any",
    notFirst:
      firstUnit === "contract"
        ? { unit: "contract" }
        : first && (firstUnit === "weeks" || firstUnit === "months")
          ? { unit: firstUnit, count: first }
          : null,
    adds: yes(readPlan(plan.adds)),
  };
}

function feeOf(
  how: unknown,
  amount: number | null,
  share: number | null,
  unit: "weeks" | "months",
): PauseFee | null {
  if (how === "once" || how === "week" || how === "month") {
    return amount && amount > 0 ? { how, amount } : null;
  }
  return how === "share" && share ? { how, percent: Math.min(100, share), unit } : null;
}

/** A price's own pausing, read from its record. */
export interface PricePausing {
  rule: "same" | "own" | "none";
  max: number | null;
  most: number | null;
  /** Minor units. */
  amount: number | null;
}
export function pricePausing(
  declared: { rule: string; max: string; most: string; amount: string } | undefined,
  read: (name: string | undefined) => unknown,
  currency: string,
): PricePausing | null {
  if (!declared) return null;
  const rule = read(declared.rule);
  if (rule !== "own" && rule !== "none") return null;
  return {
    rule,
    max: whole(read(declared.max)),
    most: whole(read(declared.most)),
    amount: toMinorUnits(read(declared.amount), currency),
  };
}

/** The rules of a plan that says nothing of who may pause: staff, for so many days, free. */
export const staffTerms = (min: number, max: number): PauseTerms => ({
  who: "staff",
  allowed: true,
  unit: "days",
  min,
  max,
  step: null,
  most: null,
  noticeDays: 0,
  fee: null,
  starts: "any",
  notFirst: null,
  adds: false,
});

/** The rules for a special reason: outside every limit of the plan's, and free where it says so. */
export const specialTerms = (terms: PauseTerms, reason: PauseReason): PauseTerms => ({
  ...terms,
  unit: reason.longest?.unit ?? "months",
  min: 0,
  max: reason.longest?.count ?? 12,
  step: null,
  most: null,
  noticeDays: 0,
  fee: reason.free ? null : terms.fee,
  starts: "any",
  notFirst: null,
});

/** Terms kept on a row: parsed, or null. */
export function storedPauseTerms(stored: unknown): PauseTerms | null {
  const value = typeof stored === "string" ? (JSON.parse(stored) as unknown) : stored;
  return value && typeof value === "object" ? (value as PauseTerms) : null;
}
/**
 * What one pause costs, kept on it (`pause_fee`) with all that works it out: the price then, and when
 * the next payment would have been. A paused subscription no longer says when that was.
 */
export interface KeptFee {
  fee: PauseFee | null;
  price: Paid;
  paidUntil: string;
  /** Staff let them off the fee from this day (YYYY-MM-DD), while it was running. */
  freeFrom?: string;
}
export function storedPauseFee(stored: unknown): KeptFee | null {
  const value = typeof stored === "string" ? (JSON.parse(stored) as unknown) : stored;
  return value && typeof value === "object" ? (value as KeptFee) : null;
}

// --- Days -------------------------------------------------------------------------------------------

/** A day of the business's calendar, as a count of days: arithmetic without a time zone. */
export type Day = number;

export function dayOf(date: string): Day {
  const d = parseLocalDate(date);
  if (!d) throw new RangeError(`Not a date: ${date}`);
  return Date.UTC(d.year, d.month - 1, d.day) / DAY;
}
export const dateOf = (day: Day): string => new Date(day * DAY).toISOString().slice(0, 10);
export const dayAt = (iso: string, zone: string): Day => dayOf(localParts(iso, zone).date);

/** The first moment of a day. */
export function startOfDay(day: Day, zone: string): string {
  const d = new Date(day * DAY);
  return wallClockToIso(
    { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate(), hour: 0 },
    zone,
  );
}

/** `day` and `count` units after it (or before, less than 0); a month's last day clamped. */
export function plusUnits(day: Day, unit: PauseUnit, count: number): Day {
  if (unit !== "months") return day + count * (unit === "weeks" ? 7 : 1);
  const d = new Date(day * DAY);
  const index = d.getUTCFullYear() * 12 + d.getUTCMonth() + count;
  const last = new Date(Date.UTC(0, 0, 1));
  last.setUTCFullYear(Math.floor(index / 12), (index % 12) + 1, 0);
  const date = new Date(last);
  date.setUTCDate(Math.min(d.getUTCDate(), last.getUTCDate()));
  return date.getTime() / DAY;
}

/** How long from one day to another, in `unit`: 10 days are 1.43 weeks; 1 March to 1 April a month. */
export function lengthBetween(from: Day, back: Day, unit: PauseUnit): number {
  if (back <= from) return 0;
  if (unit !== "months") return (back - from) / (unit === "weeks" ? 7 : 1);
  let n = 0;
  while (plusUnits(from, "months", n + 1) <= back) n += 1;
  const at = plusUnits(from, "months", n);
  return n + (back - at) / (plusUnits(from, "months", n + 1) - at);
}

/** Two lengths the same, whatever a fraction of a month adds up to. */
const NEAR = 1e-6;
const isWhole = (n: number) => Math.abs(n - Math.round(n)) < NEAR;

// --- What stops one -----------------------------------------------------------------------------------

/** Every rule of the business's, in the order they are said. */
export const PAUSE_RULES = [
  "pause_staff",
  "pause_special",
  "pause_owes",
  "pause_first",
  "pause_notice",
  "pause_day",
  "pause_length",
  "pause_times",
  "pause_limit",
] as const;
export type PauseRule = (typeof PAUSE_RULES)[number];

/** A pause: the day it starts and the day they are back. */
export interface PauseSpan {
  from: Day;
  back: Day;
}

/** What a pause is judged against. */
export interface PauseFacts {
  today: Day;
  /** The day the subscription started. */
  joined: Day;
  /** The day the contract is over, or null when it has none or it is over already. */
  contract: Day | null;
  /** The other pauses counted, as they were really paused. */
  others: readonly PauseSpan[];
  /** Days a payment is taken or would have been, soonest first. */
  payments: readonly Day[];
}

/** How much of the limit is used in the year or the 12 months a pause would fall in. */
export interface PauseUse {
  used: number;
  times: number;
}

const overlap = (span: PauseSpan, from: Day, to: Day): PauseSpan => ({
  from: Math.max(span.from, from),
  back: Math.min(span.back, to),
});

const yearStart = (year: number): Day => Date.UTC(year, 0, 1) / DAY;
const yearOf = (day: Day) => new Date(day * DAY).getUTCFullYear();

/** The windows a pause is counted in: each calendar year it touches, or the 12 months up to its end. */
function windowsOf(span: PauseSpan, most: NonNullable<PauseTerms["most"]>): PauseSpan[] {
  if (most.in === "rolling") {
    // A pause of a year or more is a window of its own.
    return [{ from: Math.min(span.from, plusUnits(span.back, "months", -12)), back: span.back }];
  }
  const out: PauseSpan[] = [];
  const last = yearOf(Math.max(span.from, span.back - 1));
  for (let year = yearOf(span.from); year <= last; year += 1) {
    out.push({ from: yearStart(year), back: yearStart(year + 1) });
  }
  return out;
}

function useIn(spans: readonly PauseSpan[], window: PauseSpan, unit: PauseUnit): PauseUse {
  let used = 0;
  let times = 0;
  for (const span of spans) {
    const inside = overlap(span, window.from, window.back);
    if (inside.back <= inside.from) continue;
    used += lengthBetween(inside.from, inside.back, unit);
    times += 1;
  }
  return { used, times };
}

/** What is used already, and with `span`, in the fullest of the windows it falls in. */
export function useOf(
  terms: PauseTerms,
  span: PauseSpan,
  others: readonly PauseSpan[],
): { before: PauseUse; after: PauseUse } | null {
  if (!terms.most) return null;
  const all = windowsOf(span, terms.most).map((window) => ({
    before: useIn(others, window, terms.unit),
    after: useIn([...others, span], window, terms.unit),
  }));
  const most = terms.most;
  // The one nearest its limit: a pause over new year may fit in one year and not in the other.
  const near = (use: PauseUse) =>
    Math.max(most.length ? use.used / most.length : 0, most.times ? use.times / most.times : 0);
  return all.reduce((a, b) => (near(b.after) > near(a.after) ? b : a));
}

/** The first day a pause may start for the rule about the first weeks or the contract. */
export function firstDay(terms: PauseTerms, facts: PauseFacts): Day | null {
  const { notFirst } = terms;
  if (!notFirst) return null;
  if (notFirst.unit === "contract") return facts.contract;
  return plusUnits(facts.joined, notFirst.unit, notFirst.count);
}

/**
 * The rules a pause breaks, of those about its days. `running`: it is the pause they are in, being
 * made longer: only its length and the limit are asked.
 */
export function dayRulesBroken(
  terms: PauseTerms,
  span: PauseSpan,
  facts: PauseFacts,
  running = false,
): PauseRule[] {
  const out: PauseRule[] = [];
  const onPayment = (day: Day) => facts.payments.includes(day);
  if (!running) {
    const first = firstDay(terms, facts);
    if (first !== null && span.from < first) out.push("pause_first");
    if (span.from < facts.today + terms.noticeDays) out.push("pause_notice");
  }
  if (
    terms.starts === "payment" &&
    ((!running && !onPayment(span.from)) || !onPayment(span.back))
  ) {
    out.push("pause_day");
  }
  const length = lengthBetween(span.from, span.back, terms.unit);
  const stepped =
    !terms.step ||
    // Payment days may not fall on whole weeks or months: they are the step.
    terms.starts === "payment" ||
    isWhole((length - terms.min) / terms.step);
  if (length < terms.min - NEAR || length > terms.max + NEAR || !stepped || length <= 0) {
    out.push("pause_length");
  }
  const use = useOf(terms, span, facts.others)?.after;
  if (use && terms.most?.times && use.times > terms.most.times) out.push("pause_times");
  if (use && terms.most?.length && use.used > terms.most.length + NEAR) out.push("pause_limit");
  return out;
}

/** How far ahead the day a rule stops applying is looked for, and how far a pause may start. */
export const LOOK_AHEAD_DAYS = 800;

/**
 * The first day after `span`'s on which the same length may start: found by asking the same rules of
 * each day. Null when no day soon would do (the length itself is wrong, say).
 */
export function liftsOn(terms: PauseTerms, span: PauseSpan, facts: PauseFacts): Day | null {
  const start = Math.max(span.from + 1, facts.today);
  for (const { from, back } of spansFrom(terms, span, facts, start)) {
    if (dayRulesBroken(terms, { from, back }, facts).length === 0) return from;
  }
  return null;
}

function* spansFrom(
  terms: PauseTerms,
  span: PauseSpan,
  facts: PauseFacts,
  start: Day,
): Generator<PauseSpan> {
  const length = lengthBetween(span.from, span.back, terms.unit);
  const back = (from: Day) =>
    isWhole(length)
      ? plusUnits(from, terms.unit, Math.round(length))
      : from + span.back - span.from;
  if (terms.starts !== "payment") {
    for (let from = start; from <= start + LOOK_AHEAD_DAYS; from += 1) {
      yield { from, back: back(from) };
    }
    return;
  }
  for (const from of facts.payments) {
    if (from < start) continue;
    const until = facts.payments.find((day) => day >= back(from));
    if (until !== undefined) yield { from, back: until };
  }
}

/** One length somebody may choose, from a day. */
export interface PauseLength {
  back: Day;
  /** In the terms' unit; null when payment days make it a part of one. */
  count: number | null;
}

/** Every whole length allowed from a day, shortest first. */
export function lengthsFrom(
  terms: PauseTerms,
  from: Day,
  facts: PauseFacts,
  running = false,
): PauseLength[] {
  const ok = (back: Day) => {
    const broken = dayRulesBroken(terms, { from, back }, facts, running);
    return !broken.some((rule) => LENGTH_RULES.has(rule));
  };
  if (terms.starts === "payment") {
    return facts.payments.flatMap((back) => {
      if (back <= from || !ok(back)) return [];
      const n = lengthBetween(from, back, terms.unit);
      return [{ back, count: isWhole(n) ? Math.round(n) : null }];
    });
  }
  const out: PauseLength[] = [];
  const step = terms.unit === "days" ? 1 : (terms.step ?? 1);
  for (let count = Math.max(1, terms.min); count <= terms.max; count += step) {
    const back = plusUnits(from, terms.unit, count);
    if (ok(back)) out.push({ back, count });
  }
  return out;
}
const LENGTH_RULES: ReadonlySet<PauseRule> = new Set([
  "pause_length",
  "pause_limit",
  "pause_times",
  "pause_day",
]);

// --- What it costs ------------------------------------------------------------------------------------

/** How many whole units reach from one day to another: 10 days are 2 weeks. */
export function wholeUnits(from: Day, back: Day, unit: "weeks" | "months"): number {
  return back <= from ? 0 : Math.ceil(lengthBetween(from, back, unit) - NEAR);
}

/** What `price` would have come to over whole `unit`s from a day. */
function priceOver(price: Paid, from: Day, count: number, unit: "weeks" | "months"): number {
  const months = price.interval === "month" ? price.count : 12 * price.count;
  if (price.interval === "week" && unit === "weeks") return (price.amount * count) / price.count;
  if (price.interval !== "week" && unit === "months") return (price.amount * count) / months;
  const days = plusUnits(from, unit, count) - from;
  const period =
    price.interval === "week" ? 7 * price.count : plusUnits(from, "months", months) - from;
  return (price.amount * days) / period;
}

/** Everything a pause from `from` has cost by `day`, minor units. Never less on a later day. */
export function feeBy(fee: PauseFee | null, price: Paid, from: Day, day: Day): number {
  if (!fee || day <= from) return 0;
  if (fee.how === "once") return fee.amount;
  if (fee.how === "share") {
    const count = wholeUnits(from, day, fee.unit);
    return Math.round((priceOver(price, from, count, fee.unit) * fee.percent) / 100);
  }
  return fee.amount * wholeUnits(from, day, fee.how === "week" ? "weeks" : "months");
}

/** What the pause `kept` belongs to has cost by `day`: nothing after staff let them off the fee. */
export function keptFeeBy(kept: KeptFee, from: Day, day: Day): number {
  const last = kept.freeFrom ? Math.min(day, dayOf(kept.freeFrom)) : day;
  return feeBy(kept.fee, kept.price, from, last);
}

/**
 * The usual payment dates inside a pause that its fee is taken at: none for a pause no longer than one
 * payment covers, whose fee goes on the payment that starts them again.
 */
export function feeMoments({ price, paidUntil }: KeptFee, from: string, until: string): string[] {
  const at = (iso: string) => Date.parse(iso);
  // Half a day either way: a clock change is not another payment.
  if (at(until) <= at(addPeriods(from, price.interval, price.count)) + DAY / 2) return [];
  const out: string[] = [];
  for (let n = 0; n < 1000; n += 1) {
    const moment = addPeriods(paidUntil, price.interval, price.count * n);
    // The last one is the payment that starts them again, or so near it that it is.
    if (at(moment) >= at(until) - DAY / 2) break;
    if (at(moment) > at(from)) out.push(moment);
  }
  return out;
}

/** The unused part of the period `from` falls in, which the provider takes off the next payment. */
export function unusedAt(
  price: Paid,
  period: { start: string; end: string },
  from: string,
): number {
  let { start, end } = period;
  for (let n = 1; Date.parse(end) < Date.parse(from) && n < 1000; n += 1) {
    start = end;
    end = addPeriods(period.end, price.interval, price.count * n);
  }
  const left = Date.parse(end) - Date.parse(from);
  const whole = Math.max(1, Date.parse(end) - Date.parse(start));
  return Math.min(price.amount, Math.max(0, Math.round((price.amount * left) / whole)));
}

// --- The contract ---------------------------------------------------------------------------------------

/** `iso`, `days` later in the business's calendar, at the same time of day. */
export function laterByDays(iso: string, days: number, zone: string): string {
  const p = localParts(iso, zone);
  return wallClockToIso(
    { ...addLocalDays(p, days), hour: p.hour, minute: p.minute, second: p.second },
    zone,
  );
}

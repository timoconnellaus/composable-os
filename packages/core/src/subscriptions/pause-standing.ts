// Where a subscription stands for pausing (stage 162, ADR 2221): everything pause-terms.ts judges a
// pause by, read once, and what one pause comes to. The member's screen, the refusal, the fee and the
// sweep all start here.
import { type CoreDatabase, flag } from "@composable-os/db";
import { formatDay, formatMinor } from "@composable-os/sdk/display";
import type { Kysely } from "kysely";
import { ValidationError } from "../errors.ts";
import { getObject } from "../fields/index.ts";
import type { HandlerContext } from "../operation.ts";
import { grantFieldValue, readGrantItem } from "../orders/grants.ts";
import { debts } from "../owing/owed.ts";
import { personMay } from "../person-stops/may.ts";
import { viewColumnOf } from "../records/columns.ts";
import { parseLocalDate } from "../time/local.ts";
import { type AnyRow, orgReader, visibleSource } from "../visibility/index.ts";
import { standing as standingSuspension } from "../warnings/standing.ts";
import {
  type ChangeRow,
  heldUntil,
  isOpen,
  keptWithMove,
  openChange,
  pauseBounds,
} from "./changes.ts";
import type { SubscriptionRow } from "./events.ts";
import {
  openLeaving,
  pauseCredit,
  type Standing,
  standingOf,
  waitingCharges,
  zoneOf,
} from "./leaving.ts";
import { paymentsUntil } from "./leaving-terms.ts";
import {
  type Day,
  dateOf,
  dayAt,
  dayOf,
  dayRulesBroken,
  feeBy,
  feeMoments,
  firstDay,
  type KeptFee,
  keptFeeBy,
  LOOK_AHEAD_DAYS,
  laterByDays,
  lengthBetween,
  liftsOn,
  MAX_PAUSE_DAYS,
  type Paid,
  type PauseFacts,
  type PauseFee,
  type PauseReason,
  type PauseRule,
  type PauseSpan,
  type PauseTerms,
  pauseTermsOf,
  staffTerms,
  startOfDay,
  storedPauseFee,
  storedPauseTerms,
  unusedAt,
  useOf,
} from "./pause-terms.ts";
import { priceAt } from "./prices.ts";

type Db = Kysely<CoreDatabase>;
type ReadContext = Pick<HandlerContext, "db" | "now" | "integrations" | "principal">;
const DAY = 86_400_000;
const at = (iso: string) => Date.parse(iso);
const later = (a: string, b: string) => (at(a) > at(b) ? a : b);

export interface PauseStanding {
  row: SubscriptionRow;
  /** Whether the words are for the member; staff read the same about them. */
  you: boolean;
  zone: string;
  /** Null: a plan nobody ever pauses. */
  terms: PauseTerms | null;
  reasons: PauseReason[];
  price: Paid;
  standing: Standing;
  facts: PauseFacts;
  /** The moment of each payment in `facts.payments`. */
  moments: ReadonlyMap<Day, string>;
  /** A pause asked for that has not started, or the one they are in. */
  pause: ChangeRow | null;
  running: boolean;
  /** Another change that is waiting for the provider. */
  change: ChangeRow | null;
  /** Everything the payer owes now. */
  owed: { amount: number; currency: string } | null;
  /** Amounts already waiting for the next payment. */
  charges: { title: string; amount: number }[];
  /** Its regular payments start then: until that day the provider can't pause it. */
  heldUntil: string | null;
  /** A suspension keeps these payments stopped; for the member, any suspension of theirs. */
  suspended: boolean;
  /** Leaving on a day the provider may not have yet. */
  leaving: boolean;
}

/** When a pause started, or starts. */
export const pauseStart = (change: ChangeRow): string => change.pause_from ?? change.requested_at;

/**
 * The end of a pause that is theirs: a suspension (stage 180) keeps payments stopped past it, and those
 * days are neither counted nor charged for. One that only a suspension made has the suspension's.
 */
export const ownEnd = (change: ChangeRow): string =>
  (change.suspended ? (change.own_until ?? change.pause_until) : change.pause_until) as string;

/** The end it has now: the one it was moved to, while the provider's answer to that is not known. */
export function plannedEnd(change: ChangeRow): string {
  const end = ownEnd(change);
  const moving = change.move_outcome === "pending" || change.move_outcome === "unknown";
  if (!moving || !change.end_moved_to) return end;
  return later(
    end,
    ownEnd({ ...change, pause_until: change.end_moved_to, ...keptWithMove(change) }),
  );
}

/** The days a pause really took, or takes. */
export function spanOf(change: ChangeRow, zone: string): PauseSpan {
  const planned = plannedEnd(change);
  const over = change.over_at ?? (change.end_outcome === "sent" ? change.end_at : null);
  const until = over && at(over) < at(planned) ? over : planned;
  return { from: dayAt(pauseStart(change), zone), back: dayAt(until, zone) };
}

/** The days of a pause that count towards the most in a year, or null for none. */
function countedSpan(change: ChangeRow, zone: string): PauseSpan | null {
  if (!change.pause_counts) return null;
  const span = spanOf(change, zone);
  if (!change.counts_until) return span;
  const back = Math.min(span.back, dayAt(change.counts_until, zone));
  return back > span.from ? { from: span.from, back } : null;
}

/** The day a pause's length is judged from: its first, or the day its special reason began. */
export const judgedFrom = (change: ChangeRow, zone: string): Day =>
  dayAt(change.special_from ?? pauseStart(change), zone);

/** A day somebody typed: a real one. */
export function dayIn(value: string, field: string): Day {
  if (!parseLocalDate(value)) throw new ValidationError("Choose a day", { field, rule: "day" });
  return dayOf(value);
}

/**
 * Refuses days no pause can have, before any rule is asked of them: a start after the last day one
 * may be planned for, and one longer than the provider takes. `running`: counted from today.
 */
export function holdDays(span: { from: Day; back: Day | null }, today: Day, running = false): void {
  const latest = today + LOOK_AHEAD_DAYS;
  if (span.from > latest) {
    throw new ValidationError(`Choose a day up to ${dateOf(latest)}`, {
      field: "startsOn",
      rule: "day",
    });
  }
  const from = running ? Math.max(span.from, today) : span.from;
  if (span.back !== null && span.back - from > MAX_PAUSE_DAYS) {
    throw new ValidationError(`A pause is at most ${MAX_PAUSE_DAYS} days at a time`, {
      field: "backOn",
      rule: "pause_length",
      max: MAX_PAUSE_DAYS,
    });
  }
}

/** The business's special reasons now, in its order. */
export async function pauseReasons(db: Db, planObject: string): Promise<PauseReason[]> {
  const declared = getObject(planObject)?.sellable?.recurring?.pausing?.reasons;
  const object = declared ? getObject(declared.object) : undefined;
  if (!declared || !object) return [];
  // biome-ignore lint/suspicious/noExplicitAny: extension views are not in the typed schema.
  const rows = (await (db as Kysely<any>)
    .selectFrom(visibleSource(orgReader(db), object))
    .selectAll()
    .orderBy("id")
    .limit(100)
    .execute()) as AnyRow[];
  const read = (row: AnyRow, name: string | undefined) => {
    const field = name ? object.fields.find((f) => f.name === name) : undefined;
    const column = field ? viewColumnOf(field) : null;
    return column ? row[column] : null;
  };
  const yes = (value: unknown) => value === true || value === 1;
  return rows
    .map((row) => {
      const count = Number(read(row, declared.longest));
      const unit = read(row, declared.unit);
      return {
        order: Number(read(row, declared.order) ?? 0),
        id: String(row.id),
        name: String(read(row, declared.name) ?? ""),
        longest:
          Number.isInteger(count) && count > 0
            ? { unit: unit === "weeks" ? ("weeks" as const) : ("months" as const), count }
            : null,
        free: yes(read(row, declared.free)),
        proof: yes(read(row, declared.proof)),
      };
    })
    .filter((r) => r.name)
    .sort((a, b) => a.order - b.order)
    .map(({ order: _order, ...reason }) => reason);
}

/** Whether a suspension is in the way (stage 180): one that stops payments, and for a member any. */
async function suspendedNow(ctx: ReadContext, row: SubscriptionRow): Promise<boolean> {
  const holder = row.holder_person_id;
  if (!holder) return false;
  if (await standingSuspension(ctx.db, holder, ctx.now)) return true;
  if (ctx.principal.kind === "staff") return false;
  const { reasons } = await personMay(ctx.db, holder, ctx.now);
  return reasons.some((r) => r.kind === "suspended");
}

/** What `row` agreed to about pausing: kept on it, or else its plan's as it is now (ADR 2220). */
async function termsOfRow(ctx: ReadContext, row: SubscriptionRow): Promise<PauseTerms | null> {
  const object = getObject(row.plan_object);
  const recurring = object?.sellable?.recurring;
  const bounds = await pauseBounds(ctx as HandlerContext, row);
  if (!object || !recurring || !bounds) return null;
  const kept = storedPauseTerms(row.pause_terms);
  if (kept) return kept;
  const plan = await readGrantItem(ctx as HandlerContext, object, row.plan_id);
  const price =
    recurring.prices?.pause && row.price_id
      ? await priceAt(ctx.db, object, row.plan_id, row.price_id, {
          currency: row.currency,
          location: null,
        })
      : null;
  return (
    pauseTermsOf(
      recurring.pausing,
      (name) => grantFieldValue(object, plan, name),
      price?.pause ?? null,
      row.currency,
    ) ?? staffTerms(bounds.min, bounds.max)
  );
}

export async function pauseStanding(
  ctx: ReadContext,
  row: SubscriptionRow,
): Promise<PauseStanding> {
  const db = ctx.db as Db;
  const { now } = ctx;
  const zone = await zoneOf(db);
  const [terms, reasons, standing, held, changes, waiting, owes, suspended, leaving] =
    await Promise.all([
      termsOfRow(ctx, row),
      pauseReasons(db, row.plan_object),
      standingOf(db, row, now),
      heldUntil(ctx, row),
      db
        .selectFrom("core_subscription_change")
        .selectAll()
        .where("subscription_id", "=", row.id)
        .where("kind", "=", "pause")
        .where("state", "in", ["requested", "applied"])
        .orderBy("requested_at", "desc")
        .execute(),
      waitingCharges(db, row.id, null),
      row.payer_person_id ? debts(db, now, [row.payer_person_id]) : [],
      suspendedNow(ctx, row),
      openLeaving(db, row.id),
    ]);
  const { open } = await openChange(db, row.id, now);
  const running = row.state === "paused";
  // The one they are in: the last that started. None: it was paused at the provider.
  const pause =
    (running
      ? (changes.find((c) => c.state === "applied" && c.over_at === null) ??
        changes.find((c) => c.state === "requested"))
      : changes.find((c) => c.state === "requested" && isOpen(c, now))) ?? null;
  const price = { amount: row.amount, interval: row.interval, count: row.interval_count };
  const horizon = new Date(at(now) + (LOOK_AHEAD_DAYS + MAX_PAUSE_DAYS) * DAY).toISOString();
  const kept = running && pause ? storedPauseFee(pause.pause_fee) : null;
  // While paused the usual days are the ones it had before.
  const schedule = kept
    ? { start: kept.paidUntil, end: kept.paidUntil, price: kept.price, moves: null }
    : standing.schedule;
  const moments = new Map<Day, string>();
  for (const { at: moment } of paymentsUntil(schedule, horizon)) {
    if (at(moment) > at(now)) moments.set(dayAt(moment, zone), moment);
  }
  const contract = row.committed_until;
  return {
    row,
    you: ctx.principal.kind === "customer",
    zone,
    terms,
    reasons,
    price,
    standing,
    facts: {
      today: dayAt(now, zone),
      joined: dayAt(row.starts_at ?? row.created_at, zone),
      contract: contract && at(contract) > at(now) ? dayAt(contract, zone) : null,
      others: changes
        .filter((c) => c.id !== pause?.id && (c.state === "applied" || isOpen(c, now)))
        .flatMap((c) => countedSpan(c, zone) ?? []),
      payments: [...moments.keys()],
    },
    moments,
    pause,
    running,
    change: open && open.kind !== "pause" ? open : null,
    owed: owes.length
      ? {
          amount: owes.reduce((sum, d) => sum + d.amount, 0),
          currency: owes[0]?.currency ?? row.currency,
        }
      : null,
    charges: waiting,
    heldUntil: held,
    suspended,
    leaving: leaving?.state === "leaving",
  };
}

// --- What a pause comes to ----------------------------------------------------------------------------

/** When a pause of these days starts and ends. Null: it starts now. */
export function momentsOf(
  s: PauseStanding,
  span: PauseSpan,
  now: string,
): { from: string | null; until: string } {
  const { terms, moments, zone, facts } = s;
  // On a payment day it starts at that payment's moment: the provider pauses, then takes nothing.
  const from =
    span.from <= facts.today ? null : (moments.get(span.from) ?? startOfDay(span.from, zone));
  const until =
    (terms?.starts === "payment" ? moments.get(span.back) : null) ?? startOfDay(span.back, zone);
  return { from: from && at(from) > at(now) ? from : null, until };
}

export interface PauseFigures {
  /** YYYY-MM-DD. */
  startsOn: string;
  backOn: string;
  from: string | null;
  until: string;
  /** In the terms' unit: 1.4 for 10 days counted in weeks. */
  length: number;
  /** All of its fee, minor units, and when it is taken besides the next payment. */
  fee: number;
  feeAt: { at: string; amount: number }[];
  /** The payment that starts them again. */
  nextPayment: { at: string; amount: number; fee: number };
  /** The contract's last day with it added; null: it moves none. */
  contractEndsOn: string | null;
  contractTo: string | null;
  /** Left of the yearly limit after it; null: there is none. */
  left: PauseLeft | null;
}
export interface PauseLeft {
  length: number | null;
  times: number | null;
}

/** What is left of the limit, whole: 10 days used of 8 weeks leave 6. */
export function leftOf(
  terms: PauseTerms,
  span: PauseSpan,
  others: readonly PauseSpan[],
  which: "before" | "after",
): PauseLeft | null {
  const { most } = terms;
  const use = useOf(terms, span, others)?.[which];
  if (!most || !use) return null;
  return {
    length: most.length === null ? null : Math.max(0, Math.floor(most.length - use.used + 1e-6)),
    times: most.times === null ? null : Math.max(0, most.times - use.times),
  };
}

/** A fee as it is kept on a pause that starts now, or later. */
export const keptFee = (s: PauseStanding, fee: PauseFee | null): KeptFee => ({
  fee,
  price: s.price,
  paidUntil: s.standing.schedule.end,
});

/** The contract's end with the days of `span` added; null when it moves none. */
export function contractWith(
  committed: string | null,
  adds: boolean,
  span: PauseSpan,
  starts: string,
  zone: string,
): string | null {
  return adds && committed && at(committed) > at(starts)
    ? laterByDays(committed, span.back - span.from, zone)
    : null;
}

/** Everything a pause of these days comes to, before it starts. */
export function figuresOf(
  s: PauseStanding,
  terms: PauseTerms,
  span: PauseSpan,
  now: string,
): PauseFigures {
  const { row, zone, price, standing, facts } = s;
  const { from, until } = momentsOf(s, span, now);
  const starts = from ?? now;
  const kept = keptFee(s, terms.fee);
  const feeAt: PauseFigures["feeAt"] = [];
  let taken = 0;
  for (const moment of feeMoments(kept, starts, until)) {
    const by = feeBy(terms.fee, price, span.from, dayAt(moment, zone));
    if (by > taken) feeAt.push({ at: moment, amount: by - taken });
    taken = Math.max(taken, by);
  }
  const fee = feeBy(terms.fee, price, span.from, span.back);
  const rest = Math.max(0, fee - taken);
  // What waits for the next payment is on the one before it starts, when there is one.
  const first = at(starts) <= at(standing.schedule.end);
  const waiting = first ? s.charges.reduce((sum, c) => sum + c.amount, 0) : 0;
  const contractTo = contractWith(row.committed_until, terms.adds, span, starts, zone);
  return {
    startsOn: dateOf(span.from),
    backOn: dateOf(span.back),
    from,
    until,
    length: lengthBetween(span.from, span.back, terms.unit === "months" ? "months" : terms.unit),
    fee,
    feeAt,
    nextPayment: {
      at: until,
      fee: rest,
      amount:
        Math.max(0, price.amount - unusedAt(price, standing.schedule, starts)) + rest + waiting,
    },
    contractEndsOn: contractTo ? dateOf(dayAt(contractTo, zone)) : null,
    contractTo,
    left: leftOf(terms, span, facts.others, "after"),
  };
}

/** What the pause they are in comes to when it ends on `back`. */
export async function figuresToEnd(
  ctx: Pick<HandlerContext, "db" | "now">,
  s: PauseStanding,
  pause: ChangeRow,
  back: Day,
  taken: number,
): Promise<PauseFigures> {
  const { zone, price, facts } = s;
  const terms = s.terms ?? staffTerms(1, MAX_PAUSE_DAYS);
  const span = { from: dayAt(pauseStart(pause), zone), back };
  const kept = storedPauseFee(pause.pause_fee);
  const today = back <= facts.today;
  const until = today
    ? ctx.now
    : ((terms.starts === "payment" ? s.moments.get(back) : null) ?? startOfDay(back, zone));
  const fee = kept ? keptFeeBy(kept, span.from, back) : 0;
  const feeAt: PauseFigures["feeAt"] = [];
  let by = taken;
  if (kept && !today) {
    for (const moment of feeMoments(kept, pauseStart(pause), until)) {
      if (at(moment) <= at(ctx.now)) continue;
      const due = keptFeeBy(kept, span.from, dayAt(moment, zone));
      if (due > by) feeAt.push({ at: moment, amount: due - by });
      by = Math.max(by, due);
    }
  }
  const rest = Math.max(0, fee - by);
  const others = s.charges.reduce((sum, c) => sum + c.amount, 0);
  // Of these days, the ones that count.
  const counted = countedSpan({ ...pause, pause_until: until, end_moved_to: null }, zone);
  const was = pause.contract_was;
  const contractTo =
    pause.contract_to && was ? contractWith(was, true, span, pauseStart(pause), zone) : null;
  return {
    startsOn: dateOf(span.from),
    backOn: dateOf(back),
    from: null,
    until,
    length: lengthBetween(span.from, back, terms.unit),
    fee,
    feeAt,
    nextPayment: {
      at: until,
      fee: rest,
      amount: Math.max(0, price.amount - (await pauseCredit(ctx.db as Db, s.row))) + rest + others,
    },
    contractEndsOn: contractTo ? dateOf(dayAt(contractTo, zone)) : null,
    contractTo,
    left: counted ? leftOf(terms, counted, facts.others, "after") : null,
  };
}

// --- What stops one, in words ---------------------------------------------------------------------------

/** Every reason a pause is refused: the business's rules, and where the subscription stands. */
export type PauseStop =
  | PauseRule
  | "no_pause"
  | "pause_not_started"
  | "ending"
  | "change_open"
  | "paused_already"
  | "suspended"
  | "over";

export interface PauseRefusal {
  rule: PauseStop;
  message: string;
  /** YYYY-MM-DD: the first day the same pause could start. */
  liftsOn: string | null;
  owed: { amount: number; currency: string } | null;
}

export const count = (n: number, unit: "days" | "weeks" | "months"): string =>
  `${n} ${n === 1 ? unit.slice(0, -1) : unit}`;
const listed = (names: readonly string[]): string =>
  names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} or ${names.at(-1)}`;
const lower = (name: string) =>
  // An acronym keeps its letters.
  /^[A-Z][a-z]/.test(name) ? name.charAt(0).toLowerCase() + name.slice(1) : name;

const THEIRS: Record<string, string> = {
  You: "They",
  you: "they",
  Your: "Their",
  your: "their",
};
/** A sentence written to the member, as staff read it about them. */
const saidTo = (s: PauseStanding, message: string): string =>
  s.you ? message : message.replace(/\b(You|you|Your|your)\b/g, (word) => THEIRS[word] ?? word);

/** "2 to 6 weeks at a time, in steps of 2 weeks". */
export function lengthWords(terms: PauseTerms): string {
  const { min, max, unit, step } = terms;
  if (min === max) return `${count(max, unit)} at a time`;
  const steps = step && step > 1 ? `, in steps of ${count(step, unit)}` : "";
  return `${min} to ${count(max, unit)} at a time${steps}`;
}

/** Why a pause can't be started, ended or moved while they are suspended; null when they aren't. */
export const suspendedStop = (s: PauseStanding): PauseRefusal | null =>
  s.suspended
    ? {
        rule: "suspended",
        message: s.you
          ? "You can't change this while you're suspended. Message us about it."
          : "They are suspended, which stops these payments. End the suspension on their page first.",
        liftsOn: null,
        owed: null,
      }
    : null;

/** Why it can't be paused by anybody now, whatever the business's rules: what the provider refuses. */
export function stateStop(s: PauseStanding, now: string): PauseRefusal | null {
  const { row, zone, terms } = s;
  const stop = (rule: PauseStop, message: string, liftsOn: string | null = null): PauseRefusal => ({
    rule,
    message: saidTo(s, message),
    liftsOn,
    owed: null,
  });
  const day = (iso: string) => formatDay(iso, { zone, weekday: "short", year: false });
  if (row.state === "ended" || row.state === "expired") return stop("over", "This has ended.");
  const suspended = suspendedStop(s);
  if (suspended) return suspended;
  if (!terms) return stop("no_pause", "This plan doesn't include pausing.");
  if (s.leaving || flag(row.cancel_at_period_end) || row.cancel_at !== null) {
    return stop("ending", "This is set to end. Keep it going first, then you can pause it.");
  }
  if (s.running || s.pause) return stop("paused_already", "This is paused already.");
  const first = s.heldUntil ?? (row.state === "trialing" ? row.trial_end : null);
  if (first && at(first) > at(now)) {
    return stop(
      "pause_not_started",
      `You can pause from ${day(first)}, once your first regular payment is taken.`,
      dateOf(dayAt(first, zone)),
    );
  }
  if (row.state === "trialing" || row.state === "incomplete") {
    return stop("pause_not_started", "You can pause once your first payment is taken.");
  }
  if (s.change) {
    return stop(
      "change_open",
      s.change.kind === "move"
        ? "Your price is changing. You can pause once that's done."
        : `You're changing to ${s.change.to_plan_title}. You can pause once that's done.`,
    );
  }
  return null;
}

/** `rule` said to the person it stops, with the day it stops applying. */
export function refusalOf(
  s: PauseStanding,
  terms: PauseTerms,
  span: PauseSpan | null,
  rule: PauseRule | "no_pause",
): PauseRefusal {
  const { facts, reasons, owed } = s;
  const say = (day: Day) => formatDay(dateOf(day), { weekday: "short", year: false });
  // Only what days decide lifts by itself.
  const lifts =
    span &&
    ["pause_first", "pause_notice", "pause_day", "pause_times", "pause_limit"].includes(rule)
      ? liftsOn(terms, span, facts)
      : null;
  const from = lifts === null ? "" : `from ${say(lifts)}`;
  const { most, unit, notFirst } = terms;
  const inWhat = most?.in === "rolling" ? "in any 12 months" : "a year";
  const again = from ? ` You can pause again ${from}.` : "";
  const message = ((): string => {
    switch (rule) {
      case "no_pause":
        return "Your plan doesn't include pausing.";
      case "pause_staff":
        return "Message us and we'll pause this for you.";
      case "pause_special":
        return reasons.length
          ? `Pauses are for ${listed(reasons.map((r) => lower(r.name)))}.`
          : "Message us if you need a pause.";
      case "pause_owes":
        return owed
          ? `Pay ${formatMinor(owed.amount, owed.currency)} first.`
          : "Pay what's owed first.";
      case "pause_first": {
        const first = firstDay(terms, facts);
        const day = lifts ?? first;
        const start = day === null ? "You can pause" : `You can pause from ${say(day)},`;
        return notFirst?.unit === "contract" || !notFirst
          ? `${start} after your contract is over.`
          : `${start} after your first ${count(notFirst.count, notFirst.unit)}.`;
      }
      case "pause_notice":
        if (span && span.from < facts.today) return "A pause starts today or later.";
        return `Pausing takes ${count(terms.noticeDays, "days")}' notice, so the soonest is ${say(
          lifts ?? facts.today + terms.noticeDays,
        )}.`.replace("1 day'", "1 day's");
      case "pause_day":
        return `Pauses start and end on a payment day.${from ? ` The next one is ${from.slice(5)}.` : ""}`;
      case "pause_length":
        return `You can pause for ${lengthWords(terms)}.`;
      case "pause_times":
        return `You can pause ${most?.times === 1 ? "once" : `${most?.times} times`} ${inWhat}, and you have.${again}`;
      case "pause_limit": {
        const left = span ? leftOf(terms, span, facts.others, "before")?.length : null;
        const all = count(most?.length ?? 0, unit);
        return left
          ? `You can pause for ${all} ${inWhat}, and you have ${count(left, unit)} left.`
          : `You can pause for ${all} ${inWhat}, and you've used them.${again}`;
      }
    }
  })();
  return {
    rule,
    message: saidTo(s, message),
    liftsOn: lifts === null ? null : dateOf(lifts),
    owed: rule === "pause_owes" ? owed : null,
  };
}

/** Whether what is owed stops a pause: a failed payment, or anything else past its date. */
export const owes = (s: PauseStanding): boolean =>
  s.owed !== null || s.row.state === "past_due" || s.row.state === "unpaid";

/** Every rule of the business's that a pause of these days breaks. */
export function rulesBroken(
  s: PauseStanding,
  terms: PauseTerms,
  span: PauseSpan,
  options: { running?: boolean } = {},
): (PauseRule | "no_pause")[] {
  return [
    ...(terms.allowed ? [] : (["no_pause"] as const)),
    ...(owes(s) && !options.running ? (["pause_owes"] as const) : []),
    ...dayRulesBroken(terms, span, s.facts, options.running),
  ];
}

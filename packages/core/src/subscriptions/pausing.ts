// Pausing a subscription (stage 162, ADRs 2221 to 2224): a member by themselves inside the rules they
// agreed to, or staff past any of them with a reason.
//
//   start      judged by one set of rules whoever asks, then asked of the provider (changes.ts, which
//              owns its pause schedule). Bookings inside it are cancelled once the provider has it
//              (pause-release.ts): refused, or never approved, they keep them.
//   running    the provider's event says so (`followPause`): the contract's end moves on by the days.
//   the fee    one function of the day it has got to, less every charge made for this pause already
//              (`settleFee`): so an early return, a longer pause or a second ask never takes the same
//              week twice. It goes on the payment that starts them again, or in a pause longer than one
//              payment at each usual date, on the card the subscription is paid with.
//   over       the provider's event says so: the contract's end is worked out again from the days it
//              really took.
//
// What is shown and what is done are worked out by the same functions (pause-standing.ts).
import type { CoreDatabase } from "@composable-os/db";
import { PAUSE_ANYWAY, type PauseAnyway } from "@composable-os/sdk";
import type { Kysely } from "kysely";
import { sql } from "kysely";
import { ConflictError, ValidationError } from "../errors.ts";
import {
  type AfterCommit,
  afterCommit,
  type HandlerContext,
  runAfterCommit,
} from "../operation.ts";
import { openCheckout } from "../orders/checkout.ts";
import {
  chargeProviderSavedCard,
  type ProviderSubscription,
  paymentsTarget,
} from "../orders/gateway.ts";
import { loadOrderRow } from "../orders/orders.ts";
import { loadOrderTax } from "../orders/settings.ts";
import { addPendingCharge, giveCharge, removePendingCharge } from "../owing/charges.ts";
import type { NextPayment } from "../owing/next.ts";
import { letPast } from "../records/anyway.ts";
import { approvalState } from "../warnings/approvals.ts";
import { standing } from "../warnings/standing.ts";
import {
  type ChangeRow,
  dropMovedEnd,
  keptWithMove,
  movedBySuspension,
  movePauseEnd,
  pauseToEnd,
  type RequestedPause,
  requestPause,
  writeMovedEnd,
} from "./changes.ts";
import { refuseWithoutBoth } from "./erase.ts";
import { loadSubscriptionRow, type SubscriptionRow } from "./events.ts";
import { pauseCredit, waitingCharges, zoneOf } from "./leaving.ts";
import {
  dayIn,
  figuresOf,
  figuresToEnd,
  holdDays,
  judgedFrom,
  keptFee,
  momentsOf,
  type PauseFigures,
  type PauseRefusal,
  type PauseStanding,
  pauseStanding,
  pauseStart,
  plannedEnd,
  refusalOf,
  rulesBroken,
  stateStop,
  suspendedStop,
} from "./pause-standing.ts";
import {
  type Day,
  dateOf,
  dayAt,
  feeMoments,
  keptFeeBy,
  laterByDays,
  type PauseReason,
  type PauseSpan,
  type PauseTerms,
  specialTerms,
  storedPauseFee,
} from "./pause-terms.ts";
import { addPeriods } from "./terms.ts";

type Db = Kysely<CoreDatabase>;
type Row = SubscriptionRow;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const at = (iso: string) => Date.parse(iso);
const plus = (iso: string, ms: number) => new Date(at(iso) + ms).toISOString();

/** The rule a charge for a pause carries. */
export const PAUSE_FEE = "pause";
/** The fee is given to the provider this long before the payment it goes on. */
const GIVE_WITHIN_MS = 2 * DAY;
/** A pause with no set end is given a new one this long before the one it has. */
const RENEW_WITHIN_MS = 60 * DAY;
/** As far ahead as the provider is asked for one, with a week in hand of its longest. */
const NO_END_MS = 359 * DAY;
/** The most one tick acts on. */
const PAUSES_A_TICK = 25;

const refuse = (row: Row, refusal: PauseRefusal): ConflictError =>
  new ConflictError(refusal.message, {
    subscription: row.id,
    rule: refusal.rule,
    ...(refusal.liftsOn ? { liftsOn: refusal.liftsOn } : {}),
    ...(refusal.owed ? { owed: refusal.owed } : {}),
  });

const changed = (row: Row) =>
  new ConflictError("What this comes to has changed since you opened it. Look at it again first", {
    subscription: row.id,
    rule: "figures_changed",
  });

function momentIn(value: string, field: string): string {
  const moment = at(value);
  if (Number.isNaN(moment)) throw new ValidationError(`${field} must be a moment`, { field });
  return new Date(moment).toISOString();
}

/** What the person was shown before they confirmed. */
export interface SeenPause {
  backOn?: string | undefined;
  fee: number;
  nextPayment: number;
}

/**
 * Refused when what they were shown is not what it comes to. A period in use shrinks while they read,
 * so what is left of it may differ by an hour's worth.
 */
function holdTo(row: Row, seen: SeenPause | undefined, figures: PauseFigures): void {
  if (!seen) return;
  const period =
    at(addPeriods(row.created_at, row.interval, row.interval_count)) - at(row.created_at);
  const drift = Math.ceil((row.amount * HOUR) / Math.max(HOUR, period));
  if (
    (seen.backOn !== undefined && seen.backOn !== figures.backOn) ||
    seen.fee !== figures.fee ||
    Math.abs(seen.nextPayment - figures.nextPayment.amount) > drift
  ) {
    throw changed(row);
  }
}

/** The days a call asks for: calendar days, or a member of staff's exact moments. */
export interface PauseDays {
  startsOn?: string | undefined;
  backOn?: string | undefined;
  from?: string | undefined;
  until?: string | undefined;
}

export interface PauseInput extends PauseDays {
  reason: string;
  /** Staff: one of the business's special reasons. */
  special?: string | undefined;
  noEnd?: boolean | undefined;
  /** Staff: no fee. */
  free?: boolean | undefined;
  anyway?: PauseAnyway | undefined;
  seen?: SeenPause | undefined;
}

export const reasonOf = (s: PauseStanding, id: string): PauseReason => {
  const reason = s.reasons.find((r) => r.id === id);
  if (reason) return reason;
  throw new ValidationError("Choose one of the reasons listed", {
    field: "special",
    rule: "special",
  });
};

/** The rules a pause is judged by: the plan's, or a special reason's. */
export const termsFor = (terms: PauseTerms, reason: PauseReason | null): PauseTerms =>
  reason ? specialTerms(terms, reason) : terms;

/**
 * Throws the first rule a pause breaks that this caller may not go past, and answers what staff did go
 * past. A member is held to who may start one too.
 */
function judge(
  ctx: HandlerContext,
  s: PauseStanding,
  terms: PauseTerms,
  span: PauseSpan,
  options: { anyway?: PauseAnyway | undefined; running?: boolean; special: boolean },
): string | null {
  const broken = rulesBroken(s, terms, span, options);
  const who = whoStops(ctx, terms, options);
  if (who) broken.unshift(who);
  const past: readonly string[] = letPast(ctx, options.anyway, PAUSE_ANYWAY);
  // A failed payment is the provider's own rule too: nobody goes past it.
  const failing = s.row.state === "past_due" || s.row.state === "unpaid";
  const stops = broken.find((rule) => !past.includes(rule) || (rule === "pause_owes" && failing));
  if (stops) throw refuse(s.row, refusalOf(s, terms, span, stops));
  if (!broken.length) return null;
  return JSON.stringify({ rules: broken, reason: options.anyway?.reason });
}

/** Whether this caller may start one at all: a plan may leave it to staff, or to special reasons. */
export function whoStops(
  ctx: Pick<HandlerContext, "principal">,
  terms: PauseTerms,
  { special }: { special: boolean },
): "pause_staff" | "pause_special" | null {
  if (terms.who === "special") return special ? null : "pause_special";
  const members = ctx.principal.kind !== "staff";
  return members && (terms.who === "ask" || terms.who === "staff") ? "pause_staff" : null;
}

/** The special reason a pause was given for, as the list has it now; null: an ordinary one. */
export function reasonGiven(s: PauseStanding, pause: ChangeRow): PauseReason | null {
  const name = pause.pause_special;
  if (!name) return null;
  return (
    s.reasons.find((r) => r.name === name) ?? {
      id: "",
      name,
      longest: null,
      free: true,
      proof: false,
    }
  );
}

/** The days a call asks for, against what the subscription allows from today. */
function spanIn(s: PauseStanding, input: PauseDays, noEnd: boolean, now: string): PauseSpan {
  const from = input.startsOn
    ? dayIn(input.startsOn, "startsOn")
    : input.from
      ? dayAt(momentIn(input.from, "from"), s.zone)
      : s.facts.today;
  const back = noEnd
    ? dayAt(plus(now, NO_END_MS), s.zone)
    : input.backOn
      ? dayIn(input.backOn, "backOn")
      : input.until
        ? dayAt(momentIn(input.until, "until"), s.zone)
        : null;
  if (back === null) {
    throw new ValidationError("Choose the day they are back", { field: "backOn", rule: "day" });
  }
  // The pause they are in started when it did: only its new end is asked for.
  holdDays({ from, back }, s.facts.today, s.running);
  return { from, back };
}

/** Starts a pause, or plans one: judged, asked of the provider, then its bookings are cancelled. */
export async function startPause(
  ctx: HandlerContext,
  row: Row,
  input: PauseInput,
): Promise<AfterCommit<RequestedPause & { figures: PauseFigures }>> {
  const s = await pauseStanding(ctx, row);
  const stopped = stateStop(s, ctx.now);
  if (stopped) throw refuse(row, stopped);
  const own = s.terms as PauseTerms;
  const reason = input.special ? reasonOf(s, input.special) : null;
  const terms = termsFor(own, reason);
  if (input.free) terms.fee = null;
  const noEnd = input.noEnd === true;
  if (noEnd && reason?.longest !== null) {
    throw new ValidationError(
      "Choose the day they are back: only a special reason may have no end",
      {
        field: "noEnd",
        rule: "no_end",
      },
    );
  }
  const span = spanIn(s, input, noEnd, ctx.now);
  const past = judge(ctx, s, terms, span, { anyway: input.anyway, special: reason !== null });
  const figures = figuresOf(s, terms, span, ctx.now);
  holdTo(row, input.seen, figures);
  // Staff's own moments are kept to the minute.
  const exact = momentsOf(s, span, ctx.now);
  const from = input.from ? momentIn(input.from, "from") : exact.from;
  const until = input.until && !noEnd ? momentIn(input.until, "until") : exact.until;
  if (from !== null && at(from) <= at(ctx.now)) {
    throw new ValidationError("A pause starts now or later", { field: "from", rule: "past" });
  }
  const asked = await requestPause(ctx, row, {
    from,
    until,
    reason: input.reason,
    kept: {
      pause_fee: JSON.stringify(keptFee(s, terms.fee)),
      pause_counts: reason === null,
      pause_special: reason?.name ?? null,
      pause_no_end: noEnd,
      pause_let_past: past,
      contract_to: figures.contractTo,
      release_at: ctx.now,
    },
  });
  return afterCommit(async () => ({ ...(await runAfterCommit(asked)), figures }));
}

/** The pause they are in, for a call that changes it. */
function runningPause(s: PauseStanding): ChangeRow {
  const { row, pause } = s;
  if (!s.running) {
    throw new ConflictError(
      pause
        ? "This pause hasn't started yet. Take it back, then choose other days"
        : "This isn't paused",
      { subscription: row.id, state: row.state, rule: "not_paused" },
    );
  }
  if (!pause) {
    throw new ConflictError(
      "This subscription was paused at the payment provider, not by the host: resume it there",
      { subscription: row.id, rule: "provider_pause" },
    );
  }
  return pause;
}

/** A plan that says nothing of who may pause leaves all of it to staff, as it always was. */
function requireOwn(ctx: HandlerContext, s: PauseStanding): void {
  if (ctx.principal.kind !== "staff" && (!s.terms || s.terms.who === "staff")) {
    throw refuse(s.row, {
      rule: "pause_staff",
      message: "Message us and we'll change this for you.",
      liftsOn: null,
      owed: null,
    });
  }
}

/** A suspension (stage 180) says how long payments stay stopped, for staff too. */
function requireNotSuspended(s: PauseStanding): void {
  const stop = suspendedStop(s);
  if (stop) throw refuse(s.row, stop);
}

/** Why a charge that waited is taken off to be counted again. */
const SHORTER = "The pause is shorter";
/**
 * Everything charged for a pause so far: on a payment, waiting for one, or an order of its own; and what
 * staff took off, which is not asked for again.
 */
export async function chargedFor(db: Db, changeId: string) {
  const all = await db
    .selectFrom("core_pending_charge")
    .select(["id", "amount", "state", "removed_reason"])
    .where("occasion", "like", `${occasionOf(changeId)}%`)
    .execute();
  const rows = all.filter((c) => c.state !== "removed" || c.removed_reason !== SHORTER);
  return {
    rows,
    taken: rows.reduce((sum, c) => sum + Number(c.amount), 0),
    /** Every one there has been, those taken off to be counted again too. */
    made: all.length,
  };
}
const ruleOf = (error: ConflictError) => (error.details as { rule?: unknown } | undefined)?.rule;
const occasionOf = (changeId: string) => `${PAUSE_FEE}:${changeId}:`;

/**
 * Charges what a pause has cost by `day` less what was charged for it. `onReturn`: on the payment that
 * starts them again, which a paused subscription still has coming; otherwise as an order of its own.
 * Answers the charge added, or null.
 */
async function settleFee(
  ctx: HandlerContext,
  row: Row,
  pause: ChangeRow,
  day: Day,
  onReturn: boolean,
): Promise<string | null> {
  const kept = storedPauseFee(pause.pause_fee);
  if (!kept?.fee || !row.payer_person_id) return null;
  const db = ctx.db as Db;
  const zone = await zoneOf(db);
  const due = keptFeeBy(kept, dayAt(pauseStart(pause), zone), day);
  const { rows, taken, made } = await chargedFor(db, pause.id);
  let owed = due - taken;
  if (owed < 0) {
    // They are back sooner than was charged for: what still waits is taken off, and charged again.
    for (const waiting of rows.filter((c) => c.state === "waiting")) {
      if (owed >= 0) break;
      try {
        await removePendingCharge(ctx, waiting.id, SHORTER);
      } catch (error) {
        // On the payment already (they were started again at the provider): it stays as it was taken.
        if (error instanceof ConflictError && ruleOf(error) !== "charge_busy") return null;
        throw error;
      }
      owed += Number(waiting.amount);
    }
  }
  if (owed <= 0) return null;
  const charge = await addPendingCharge(ctx, {
    personId: row.payer_person_id,
    amount: owed,
    title: `Pause (${row.plan_title.slice(0, 120)})`,
    rule: PAUSE_FEE,
    // Its number among this pause's: two calls at once count the same ones before theirs, and the
    // database keeps one (`core_pending_charge.occasion` is unique).
    occasion: `${occasionOf(pause.id)}${made + 1}`,
    ...(onReturn ? { subscriptionId: row.id, whilePaused: true } : { itsOwnOrder: true }),
    agreed: true,
  });
  return charge.state === "waiting" ? charge.id : null;
}

/** The day a pause has cost up to: today, or its own end when a suspension keeps it going. */
const costsUntil = (pause: ChangeRow, now: string, zone: string): Day =>
  Math.min(dayAt(now, zone), dayAt(plannedEnd(pause), zone));

/** What the pause `row` is in has cost by today and nothing has charged yet. */
export async function feeToday(db: Db, row: Row, now: string, zone: string): Promise<number> {
  const pause = await lastPause(db, row.id);
  const kept = storedPauseFee(pause?.pause_fee);
  if (!pause || !kept?.fee) return 0;
  const { taken } = await chargedFor(db, pause.id);
  const due = keptFeeBy(kept, dayAt(pauseStart(pause), zone), costsUntil(pause, now, zone));
  return Math.max(0, due - taken);
}

/** The payment that starts a paused `row` again; null with no set end, or when the host set none. */
export async function pausedNextPayment(
  db: Db,
  row: Row,
  now: string,
): Promise<NextPayment | null> {
  const pause = await lastPause(db, row.id);
  if (!pause || pause.over_at || pause.pause_no_end) return null;
  const end = plannedEnd(pause);
  // A suspension keeps payments stopped past the pause's own end, until its own when it has one.
  const holder = pause.suspended ? row.holder_person_id : null;
  const suspension = holder ? await standing(db, holder, now) : null;
  if (suspension && !suspension.until) return null;
  const again = pause.suspended ? (pause.pause_until as string) : end;
  if (at(again) <= at(now)) return null;
  const zone = await zoneOf(db);
  const kept = storedPauseFee(pause.pause_fee);
  const [{ taken }, waiting, credit] = await Promise.all([
    chargedFor(db, pause.id),
    waitingCharges(db, row.id, null),
    pauseCredit(db, row),
  ]);
  // What the fee will come to by then, less what is charged already or is taken before it.
  let fee = 0;
  if (kept?.fee) {
    const start = dayAt(pauseStart(pause), zone);
    const usual = feeMoments(kept, pauseStart(pause), end).at(-1);
    const before = usual ? keptFeeBy(kept, start, dayAt(usual, zone)) : 0;
    fee = keptFeeBy(kept, start, dayAt(end, zone)) - Math.max(before, taken);
  }
  const charges = [...waiting, ...(fee > 0 ? [{ id: null, title: "Pause", amount: fee }] : [])];
  const plan = Math.max(0, row.amount - credit);
  return {
    subscriptionId: row.id,
    title: row.plan_title,
    at: again,
    currency: row.currency,
    plan,
    charges,
    total: plan + charges.reduce((sum, c) => sum + c.amount, 0),
  };
}

/**
 * Ends the pause `row` is in now, or takes back one that has not started. What it cost by today is
 * given to the provider first, so that it is on the payment that starts them again; when that fails,
 * the pause still ends and the fee waits for the next one. Leaving ends a pause the same way.
 */
export async function endPause(
  ctx: HandlerContext,
  row: Row,
): Promise<(reason: string) => Promise<"sent" | "pending" | "unknown">> {
  const ask = await pauseToEnd(ctx, row);
  if (row.state !== "paused") return ask;
  const pause = await lastPause(ctx.db as Db, row.id);
  const zone = await zoneOf(ctx.db as Db);
  const charge = pause
    ? await settleFee(ctx, row, pause, costsUntil(pause, ctx.now, zone), true)
    : null;
  return async (reason) => {
    if (charge) await giveCharge(ctx, charge).catch(() => false);
    return ask(reason);
  };
}

const lastPause = async (db: Db, subscriptionId: string): Promise<ChangeRow | null> =>
  (await db
    .selectFrom("core_subscription_change")
    .selectAll()
    .where("subscription_id", "=", subscriptionId)
    .where("kind", "=", "pause")
    .where("state", "=", "applied")
    .orderBy("applied_at", "desc")
    .limit(1)
    .executeTakeFirst()) ?? null;

/** Comes back now, before the day; or withdraws a pause that has not started. */
export async function comeBack(
  ctx: HandlerContext,
  row: Row,
  input: { reason: string; seen?: SeenPause | undefined },
): Promise<AfterCommit<{ id: string; asked: "sent" | "pending" | "unknown"; requested: true }>> {
  refuseWithoutBoth(row);
  const s = await pauseStanding(ctx, row);
  requireOwn(ctx, s);
  requireNotSuspended(s);
  if (s.running && s.pause && input.seen) {
    const { taken } = await chargedFor(ctx.db as Db, s.pause.id);
    holdTo(row, input.seen, await figuresToEnd(ctx, s, s.pause, s.facts.today, taken));
  }
  const ask = await endPause(ctx, row);
  return afterCommit(async () => ({
    id: row.id,
    asked: await ask(input.reason),
    requested: true as const,
  }));
}

export interface MovedPause {
  id: string;
  changeId: string;
  backOn: string;
  asked: "sent" | "pending" | "unknown";
  requested: true;
}

/**
 * The running pause as it is once staff give it `reason`, or let them off its fee, from now. The days
 * before keep the plan's rules: they cost what the plan charges and count towards the most in a year.
 * Those after are the reason's. Let off once, it stays free.
 */
export function givenFor(
  s: PauseStanding,
  pause: ChangeRow,
  now: string,
  { reason, free }: { reason?: PauseReason | null | undefined; free?: boolean | undefined },
): { pause: ChangeRow; changes: Partial<ChangeRow> } {
  const changes: Partial<ChangeRow> = {};
  const another = reason && reason.name !== pause.pause_special ? reason : null;
  if (another) {
    changes.pause_special = another.name;
    changes.special_from = now;
    if (pause.pause_counts && !pause.counts_until) changes.counts_until = now;
  }
  const kept = storedPauseFee(pause.pause_fee);
  if ((free || another?.free) && kept?.fee && !kept.freeFrom) {
    changes.pause_fee = JSON.stringify({ ...kept, freeFrom: dateOf(s.facts.today) });
  }
  return { pause: { ...pause, ...changes }, changes };
}

/**
 * Makes the pause they are in longer, or shorter: judged as one pause of its whole length. `reason`:
 * the special reason staff agreed to while it runs, which its days are judged by from today.
 */
export async function movePause(
  ctx: HandlerContext,
  row: Row,
  input: Pick<PauseInput, "backOn" | "until" | "noEnd" | "free" | "anyway" | "seen"> & {
    reason?: PauseReason | null | undefined;
  },
): Promise<AfterCommit<MovedPause>> {
  const s = await pauseStanding(ctx, row);
  const stops = s.terms ? null : stateStop(s, ctx.now);
  if (stops) throw refuse(row, stops);
  const { pause, changes } = givenFor(s, runningPause(s), ctx.now, input);
  requireOwn(ctx, s);
  requireNotSuspended(s);
  if (row.cancel_at !== null)
    throw refuse(row, stateStop({ ...s, running: false }, ctx.now) as PauseRefusal);
  const own = s.terms as PauseTerms;
  const reason = reasonGiven(s, pause);
  if (reason && ctx.principal.kind !== "staff") {
    // Staff agreed to its days, so they agree to more of them.
    throw refuse(row, {
      rule: "pause_special",
      message: "Ask us if you need longer.",
      liftsOn: null,
      owed: null,
    });
  }
  const noEnd = input.noEnd === true;
  if (noEnd && !reason) {
    throw new ValidationError(
      "Choose the day they are back: only a special reason may have no end",
      {
        field: "noEnd",
        rule: "no_end",
      },
    );
  }
  const { back } = spanIn(s, input, noEnd, ctx.now);
  const span = { from: judgedFrom(pause, s.zone), back };
  if (back <= s.facts.today) {
    throw new ValidationError("Choose a later day, or come back now", {
      field: "backOn",
      rule: "past",
    });
  }
  const past = judge(ctx, s, termsFor(own, reason), span, {
    anyway: input.anyway,
    running: true,
    special: reason !== null,
  });
  const { taken } = await chargedFor(ctx.db as Db, pause.id);
  const figures = await figuresToEnd(ctx, s, pause, back, taken);
  holdTo(row, input.seen, figures);
  const until = input.until && !noEnd ? momentIn(input.until, "until") : figures.until;
  return afterCommit(async () => {
    const keep: Partial<ChangeRow> = {
      ...changes,
      pause_no_end: noEnd,
      contract_to: figures.contractTo ?? pause.contract_to,
      ...(past ? { pause_let_past: past } : {}),
    };
    const asked = await movePauseEnd(ctx, row, pause, until, keep);
    if (asked === "sent") await moveContractFor(ctx.db as Db, row, pause, keep, ctx.now);
    return {
      id: row.id,
      changeId: pause.id,
      backOn: figures.backOn,
      asked,
      requested: true as const,
    };
  });
}

/** What moves with a contract's end: a plan that stops then, and a price it moves to then. */
function contractColumns(
  row: Row,
  to: string,
): Pick<Row, "committed_until" | "stops_at" | "moves_at"> {
  const same = (moment: string | null) =>
    moment !== null && row.committed_until !== null && at(moment) === at(row.committed_until);
  return {
    committed_until: to,
    stops_at: same(row.stops_at) ? to : row.stops_at,
    moves_at: same(row.moves_at) ? to : row.moves_at,
  };
}

/**
 * The contract's end once the provider has a new one for the pause. With no set end, how much later is
 * known when it is over, as for one that started so (`followPause`).
 */
async function moveContractFor(
  db: Db,
  row: Row,
  pause: ChangeRow,
  keep: Partial<ChangeRow>,
  now: string,
): Promise<void> {
  const to = keep.contract_to;
  if (!to || !pause.contract_was || keep.pause_no_end) return;
  await db
    .updateTable("core_subscription")
    .set({ ...contractColumns(row, to), updated_at: now })
    .where("id", "=", row.id)
    .execute();
}

/**
 * In the batch of a verified read (events.ts): a pause that has just started moves the contract's end
 * on, and one that is over sets it by the days it really took, and charges what of its fee nothing has
 * taken yet. Answers the subscription as it is after.
 */
export async function followPause(
  ctx: HandlerContext,
  before: Row,
  read: ProviderSubscription,
  /** The pause this read shows started, or null. */
  begun: ChangeRow | null,
  row: Row,
): Promise<Row> {
  const set = (id: string, values: Partial<ChangeRow>) =>
    ctx.write(ctx.db.updateTable("core_subscription_change").set(values).where("id", "=", id));
  if (read.status === "paused") {
    if (before.state === "paused" || !begun?.contract_to || !row.committed_until) return row;
    set(begun.id, { contract_was: row.committed_until });
    // With no set end, how much later is known when it is over.
    return begun.pause_no_end ? row : { ...row, ...contractColumns(row, begun.contract_to) };
  }
  // Over for good: nobody waits for an answer about pausing it.
  if (read.status === "canceled") {
    ctx.write(
      ctx.db
        .updateTable("core_subscription_pause_ask")
        .set({ state: "withdrawn", updated_at: ctx.now })
        .where("subscription_id", "=", row.id)
        .where("state", "=", "asked"),
    );
  }
  if (before.state !== "paused") return row;
  const pause = await lastPause(ctx.db as Db, row.id);
  if (!pause || pause.over_at) return row;
  const zone = await zoneOf(ctx.db as Db);
  const started = pauseStart(pause);
  // A new period starts the moment it is over; one that ended while paused has none.
  const again = read.status === "canceled" ? read.endedAt : read.currentPeriodStart;
  const over = again && at(again) > at(started) ? again : ctx.now;
  const planned = plannedEnd(pause);
  const back = dayAt(at(over) < at(planned) ? over : planned, zone);
  set(pause.id, { over_at: over });
  // One that ended while it was paused has no payment coming: what is left is owed as an order.
  await settleFee(ctx, row, pause, back, read.status !== "canceled");
  if (!pause.contract_was || !row.committed_until) return row;
  const days = back - dayAt(started, zone);
  return { ...row, ...contractColumns(row, laterByDays(pause.contract_was, days, zone)) };
}

// --- The cron -----------------------------------------------------------------------------------------

interface PauseDue {
  /** A usual payment date has come, or the end is near: what is due by `day`. */
  fees: { row: Row; pause: ChangeRow; day: Day; onReturn: boolean }[];
  /** With no set end, and the one the provider has is near; or a new end that got no clear answer. */
  renew: { row: Row; pause: ChangeRow; until: string; keep: Partial<ChangeRow> }[];
  /** A new end that waited for approval, and what became of it. */
  decided: { row: Row; pause: ChangeRow; given: boolean }[];
  /** Fees that are orders, to be charged to the card once. */
  cards: { orderId: string; row: Row }[];
}

/** What is due now. One indexed read when nobody is paused. */
export async function duePauses(db: Db, now: string): Promise<PauseDue> {
  const out: PauseDue = { fees: [], renew: [], decided: [], cards: [] };
  const running = await db
    .selectFrom("core_subscription_change")
    .selectAll()
    .where("kind", "=", "pause")
    .where("state", "=", "applied")
    .where("over_at", "is", null)
    .where((eb) =>
      eb.or([
        eb("pause_fee", "is not", null),
        eb("pause_no_end", "=", true),
        eb("move_outcome", "in", ["pending", "unknown"]),
      ]),
    )
    .orderBy("pause_until")
    .limit(1000)
    .execute();
  if (running.length) {
    const zone = await zoneOf(db);
    const rows = await db
      .selectFrom("core_subscription")
      .selectAll()
      .where("state", "=", "paused")
      .where(
        "id",
        "in",
        running.map((c) => c.subscription_id),
      )
      .execute();
    const byId = new Map(rows.map((r) => [r.id, r] as const));
    for (const pause of running) {
      const row = byId.get(pause.subscription_id);
      if (!row) continue;
      const end = plannedEnd(pause);
      const keep = keptWithMove(pause);
      // A new end a suspension asked for is its own to follow (warnings/payments.ts).
      const theirs = !movedBySuspension(keep);
      const approval =
        theirs && pause.move_outcome === "pending" && pause.approval_id
          ? await approvalState(db, pause.approval_id, now)
          : null;
      if (approval && approval !== "waiting") {
        // What it comes to is worked out from the new end the next time.
        out.decided.push({ row, pause, given: approval === "given" });
        continue;
      }
      const moved = theirs && pause.move_outcome === "unknown" ? pause.end_moved_to : null;
      if (moved && at(moved) > at(now) && askAgain(pause, now)) {
        out.renew.push({ row, pause, until: moved, keep });
      } else if (
        pause.pause_no_end &&
        at(end) - at(now) < RENEW_WITHIN_MS &&
        askAgain(pause, now)
      ) {
        const until = plus(now, NO_END_MS);
        out.renew.push({ row, pause, until, keep: pause.suspended ? { own_until: until } : {} });
      }
      const kept = storedPauseFee(pause.pause_fee);
      if (!kept?.fee) continue;
      const start = pauseStart(pause);
      const { taken } = await chargedFor(db, pause.id);
      const more = (day: Day) => keptFeeBy(kept, dayAt(start, zone), day) > taken;
      // A usual payment date first, as they were shown: only the rest goes on the last payment.
      const usual = feeMoments(kept, start, end)
        .filter((m) => at(m) <= at(now))
        .at(-1);
      const passed = usual ? dayAt(usual, zone) : null;
      const near = !pause.pause_no_end && at(end) - at(now) <= GIVE_WITHIN_MS;
      if (passed !== null && more(passed)) {
        out.fees.push({ row, pause, day: passed, onReturn: false });
      } else if (near && more(dayAt(end, zone))) {
        out.fees.push({ row, pause, day: dayAt(end, zone), onReturn: true });
      }
      if (out.fees.length + out.renew.length + out.decided.length >= PAUSES_A_TICK) break;
    }
  }
  // Orders made for a fee in the last days that nothing was ever opened to pay: each is tried once.
  const orders = await sql<{ order_id: string; subscription_id: string }>`
    SELECT c.order_id, p.subscription_id FROM core_pending_charge c
    JOIN core_order o ON o.id = c.order_id
    JOIN core_subscription_change p ON p.id = split_part(c.occasion, ':', 2)
    WHERE c.rule = ${PAUSE_FEE} AND c.state = 'ordered' AND o.state = 'pending'
      AND c.created_at > ${plus(now, -2 * DAY)}
      AND NOT EXISTS (SELECT 1 FROM core_order_checkout k WHERE k.order_id = o.id)
    ORDER BY c.created_at LIMIT ${PAUSES_A_TICK}`.execute(db);
  for (const order of orders.rows) {
    const row = await loadSubscriptionRow(db, order.subscription_id);
    if (row.customer_ref) out.cards.push({ orderId: order.order_id, row });
  }
  return out;
}

/** A move that got no clear answer is asked for again after an hour. */
const askAgain = (pause: ChangeRow, now: string) =>
  pause.move_outcome === null ||
  pause.move_outcome === "sent" ||
  (pause.move_outcome !== "pending" && at(now) - at(pause.updated_at) > HOUR);

export const anyPauseDue = (due: PauseDue): boolean =>
  due.fees.length + due.renew.length + due.decided.length + due.cards.length > 0;

/** The host's step (`subscription.pauseSweep`). */
export async function sweepPauses(
  ctx: HandlerContext,
): Promise<AfterCommit<{ fees: number; charged: number; renewed: number }>> {
  const due = await duePauses(ctx.db as Db, ctx.now);
  const out = { fees: 0, charged: 0, renewed: 0 };
  for (const { row, pause, day, onReturn } of due.fees) {
    await settleFee(ctx, row, pause, day, onReturn);
    out.fees += 1;
  }
  const refs: string[] = [];
  // Tax is worked out on the provider's page (ADR 0479), so a saved card is not used beside it.
  if (due.cards.length && !(await loadOrderTax(ctx.db))) {
    for (const { orderId, row } of due.cards) {
      const order = await loadOrderRow(ctx.db, orderId);
      const opened = await openCheckout(ctx, order, {
        way: {
          attempt: 0,
          card: { customerRef: String(row.customer_ref), subscriptionRef: row.provider_ref },
        },
        credit: "held",
      }).catch(() => null);
      // Not opened: it stays owed, and is paid from their account.
      if (opened && opened.amount > 0) refs.push(opened.ref);
    }
  }
  return afterCommit(async () => {
    if (refs.length) {
      const target = await paymentsTarget(ctx.db);
      for (const ref of refs) {
        // Paid is heard from the provider's own event; declined stays owed.
        const status = await chargeProviderSavedCard(ctx.integrations, target, ref).catch(
          () => null,
        );
        if (status === "paid") out.charged += 1;
      }
    }
    const db = ctx.db as Db;
    for (const { row, pause, until, keep } of due.renew) {
      const asked = await movePauseEnd(ctx, row, pause, until, keep).catch(() => null);
      if (asked !== "sent") continue;
      await moveContractFor(db, row, pause, keep, ctx.now);
      out.renewed += 1;
    }
    for (const { row, pause, given } of due.decided) {
      const keep = keptWithMove(pause);
      // Turned down, or left until it ran out: the end it had stands.
      if (!given) await dropMovedEnd(ctx, pause.id);
      else if (await writeMovedEnd(ctx, pause.id, pause.end_moved_to as string, keep)) {
        await moveContractFor(db, row, pause, keep, ctx.now);
      }
    }
    return out;
  });
}

/** Whether the sweep has anything to look at: one indexed read beside the others (moves.ts). */
export const pausesOpen = sql<boolean>`(EXISTS (SELECT 1 FROM core_subscription_change
  WHERE kind = 'pause' AND state = 'applied' AND over_at IS NULL)
  OR EXISTS (SELECT 1 FROM core_pending_charge WHERE rule = 'pause' AND state = 'ordered'
    AND created_at > now() - interval '2 days'))`;

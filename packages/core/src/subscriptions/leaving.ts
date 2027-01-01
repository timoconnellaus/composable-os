// Leaving a subscription (stage 161, ADR 2212). A person says so, or staff do for them; the host
// works out the last day from the notice they agreed to when they joined, says every payment until
// then and what leaving early costs, and keeps one row (`core_subscription_leaving`) until it is
// over or they stay.
//
//   asked      staff answer first: a reason to leave free with its proof, or a contract only staff
//              end. The subscription carries on, and nothing is charged for leaving.
//   leaving    it ends on `ends_at`. The payment provider is asked for that day once, and charges as
//              it always did until then, the last payment for the days used (the provider's own
//              part of a period). The row is written before the provider is asked, so an answer that
//              is lost is asked for again by the sweep.
//   left / kept / declined / withdrawn    closed.
//
// The leaving fee is a charge for the next payment (ADR 2201), added when that payment is the last
// one: staying before then costs nothing. Everything here follows leaving-terms.ts, which is what
// the person was shown.
import { type CoreDatabase, type CoreSubscriptionLeavingTable, flag } from "@composable-os/db";
import { formatDay } from "@composable-os/sdk/display";
import { type Kysely, type Selectable, sql } from "kysely";
import { ConflictError, NotFoundError, ValidationError } from "../errors.ts";
import { newId } from "../ids.ts";
import { notifyStatements } from "../notifications/send.ts";
import { type AfterCommit, afterCommit, type HandlerContext } from "../operation.ts";
import { callSubscriptionGatekeeper, paymentsTarget } from "../orders/gateway.ts";
import { addPendingCharge, removePendingCharge } from "../owing/charges.ts";
import { attachProof } from "../photos/store.ts";
import { loadGeneralSettings } from "../settings.ts";
import { localParts, parseLocalDate } from "../time/local.ts";
import { paymentsStopped } from "../warnings/standing.ts";
import { type CallOutcome, callOutcomeOf, isOpen, openChange, pauseToEnd } from "./changes.ts";
import {
  bookingsPaidBy,
  coolOffOpen,
  endedAtProvider,
  releaseBookingsAhead,
} from "./cooling-off.ts";
import { loadSubscriptionRow, type SubscriptionRow } from "./events.ts";
import { queueSubscriptionMail } from "./leaving-mail.ts";
import {
  type ComingPayment,
  endOfDay,
  insideContract,
  type LeaveTerms,
  lastDayAfterNotice,
  leavingFee,
  nextIsLast,
  onPaymentDay,
  paymentsLeft,
  paymentsUntil,
  type Schedule,
  storedLeaveTerms,
  totalOf,
} from "./leaving-terms.ts";
import { endPause, feeToday } from "./pausing.ts";
import { askToEndOrKeep } from "./subscriptions.ts";
import { addPeriods } from "./terms.ts";
import { freeUntil } from "./told-rise.ts";

export type LeavingRow = Selectable<CoreSubscriptionLeavingTable>;
type Db = Kysely<CoreDatabase>;

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** A lost or refused ask is made again this much later. */
export const LEAVE_ASK_AGAIN_MS = HOUR;
/** The most one tick acts on. */
export const LEAVING_A_TICK = 25;
/** The bookings after the last day one confirm cancels; any beyond go when it ends. */
export const LEAVING_BOOKINGS = 60;
const RUNNING = new Set(["trialing", "active", "past_due"]);
const OVER = new Set(["ended", "expired"]);

const at = (iso: string) => Date.parse(iso);

/** One way to leave now, and everything it comes to. */
export interface LeavingOption {
  /** notice: after the notice they agreed to. contract: when the contract is over. */
  how: "notice" | "contract";
  /** The last moment, and its day in the business's calendar. */
  endsAt: string;
  lastDay: string;
  payments: ComingPayment[];
  /** What leaving inside the contract costs, minor units. */
  fee: number;
  /** Everything still to pay: the payments, what waits for the next one, and the fee. */
  total: number;
  /** Only staff can agree to it: the app sends a request. */
  needsStaff: boolean;
}

/** What somebody would be shown before they leave. */
export interface LeavingPicture {
  terms: LeaveTerms | null;
  /**
   * They were told of a new price and can leave free before this day (YYYY-MM-DD), whatever the
   * terms ask (ADR 2481); null: nothing of the kind.
   */
  freeBefore: string | null;
  committedUntil: string | null;
  /** Payments left on the contract, and how many it had. */
  left: { payments: number; of: number | null } | null;
  options: LeavingOption[];
  /** Amounts already waiting for the next payment: a late cancel, a fee. */
  charges: { title: string; amount: number }[];
  /** Leaving already: every payment until the last day. Null while nobody is. */
  toCome: ComingPayment[] | null;
  /** Its pause ends when they leave, and what is taken then. */
  endsPause: boolean;
}

/** Where a subscription stands for leaving: when its next payment is and what follows. */
export interface Standing {
  schedule: Schedule;
  /** Taken at once: the period a paused one starts again with, less what was left of the last. */
  now: ComingPayment | null;
  /** Nothing is paid yet: it is free, or has not started. */
  before: boolean;
}

export async function openLeaving(db: Db, subscriptionId: string): Promise<LeavingRow | null> {
  return (
    (await db
      .selectFrom("core_subscription_leaving")
      .selectAll()
      .where("subscription_id", "=", subscriptionId)
      .where("state", "in", ["asked", "leaving"])
      .executeTakeFirst()) ?? null
  );
}

/** What was left of the period a pause began in, which the provider takes off the next payment. */
export async function pauseCredit(db: Db, row: SubscriptionRow): Promise<number> {
  const pause = await db
    .selectFrom("core_subscription_change")
    .select("applied_at")
    .where("subscription_id", "=", row.id)
    .where("kind", "=", "pause")
    .where("state", "=", "applied")
    .orderBy("applied_at", "desc")
    .limit(1)
    .executeTakeFirst();
  const paid = await db
    .selectFrom("core_order")
    .select(["period_start", "period_end"])
    .where("subscription_id", "=", row.id)
    .where("period_end", "is not", null)
    .orderBy("period_end", "desc")
    .limit(1)
    .executeTakeFirst();
  if (!pause?.applied_at || !paid?.period_start || !paid.period_end) return 0;
  const left = at(paid.period_end) - at(pause.applied_at);
  if (left <= 0) return 0;
  const whole = Math.max(1, at(paid.period_end) - at(paid.period_start));
  return Math.min(row.amount, Math.round((row.amount * left) / whole));
}

export async function standingOf(db: Db, row: SubscriptionRow, now: string): Promise<Standing> {
  const price = { amount: row.amount, interval: row.interval, count: row.interval_count };
  const { open } = await openChange(db, row.id, now);
  // A cheaper plan asked for starts at the next payment; the price agreed at joining on its day.
  const moves: Schedule["moves"] =
    open?.kind === "downgrade" && open.to_amount !== null && isOpen(open, now)
      ? {
          at: row.current_period_end ?? now,
          amount: open.to_amount,
          interval: open.to_interval ?? row.interval,
          count: open.to_interval_count ?? row.interval_count,
        }
      : row.moves_at && row.then_amount !== null && row.then_interval
        ? {
            at: row.moves_at,
            amount: row.then_amount,
            interval: row.then_interval,
            count: row.then_interval_count ?? 1,
          }
        : null;
  if (row.state === "paused") {
    const end = addPeriods(now, price.interval, price.count);
    const amount = Math.max(0, price.amount - (await pauseCredit(db, row)));
    return {
      schedule: { start: now, end, price, moves },
      now: { at: now, until: end, amount, part: amount < price.amount },
      before: false,
    };
  }
  let start = row.current_period_start ?? now;
  let end = row.current_period_end ?? now;
  if (row.state === "trialing") {
    const checkout = await db
      .selectFrom("core_subscription_checkout")
      .select("first_until")
      .where("id", "=", row.id)
      .executeTakeFirst();
    end = row.trial_end ?? end;
    // Its schedule starts then: the day of the month is that day's.
    start = end;
    // The days before a shared payment day are paid; free days, and days before it starts, are not.
    const paid = checkout?.first_until && at(checkout.first_until) > at(now);
    return { schedule: { start, end, price, moves }, now: null, before: !paid };
  }
  // A renewal whose event has not arrived: that payment is taken, and what follows is counted on.
  while (row.state !== "unpaid" && at(end) <= at(now)) {
    start = end;
    end = addPeriods(end, price.interval, price.count);
  }
  return { schedule: { start, end, price, moves }, now: null, before: false };
}

/**
 * Payments made since notice was given at `given`: the periods begun since then, paid or being
 * tried again. A payment for a part of one (a dearer plan) ends when its period does, so it is not
 * another.
 */
async function paymentsSince(
  db: Db,
  row: SubscriptionRow,
  { schedule, now, before }: Standing,
  given: string,
): Promise<number> {
  const paid = await db
    .selectFrom("core_order")
    .select(["period_start", "period_end"])
    .where("subscription_id", "=", row.id)
    .where("period_end", ">", given)
    .execute();
  const ends = (since: boolean) =>
    paid.flatMap((o) =>
      o.period_start && o.period_end && at(o.period_start) > at(given) === since
        ? [at(o.period_end)]
        : [],
    );
  const made = new Set(ends(true));
  for (const end of ends(false)) made.delete(end);
  // A period under way whose payment failed, or whose event has not arrived.
  const underWay = !now && !before && schedule.start !== schedule.end;
  if (underWay && at(schedule.start) > at(given)) made.add(at(schedule.end));
  return made.size;
}

/**
 * Whether its payments are kept stopped by a suspension (stage 180, ADR 2400): paused, or about to
 * be. Leaving then never starts them again, so it ends at once and no notice is paid for.
 */
async function stoppedNow(db: Db, row: SubscriptionRow, now: string): Promise<boolean> {
  const holder = row.holder_person_id;
  if (!holder || !(await paymentsStopped(db, [holder], now)).has(holder)) return false;
  return row.state === "paused" || (await openChange(db, row.id, now)).open?.kind === "pause";
}

export const zoneOf = async (db: Db) => (await loadGeneralSettings(db)).timezone || "UTC";

export async function waitingCharges(db: Db, subscriptionId: string, leaveOut: string | null) {
  const rows = await db
    .selectFrom("core_pending_charge")
    .select(["id", "title", "amount"])
    .where("subscription_id", "=", subscriptionId)
    .where("state", "=", "waiting")
    .where("invoice_ref", "is", null)
    .orderBy("created_at")
    .orderBy("id")
    .execute();
  return rows
    .filter((c) => c.id !== leaveOut)
    .map((c) => ({ id: c.id, title: c.title, amount: Number(c.amount) }));
}

/** What leaving takes, for somebody who gives notice at `given`. */
async function pictureOf(
  db: Db,
  row: SubscriptionRow,
  now: string,
  given: string,
): Promise<{ picture: LeavingPicture; standing: Standing; stopped: boolean; zone: string }> {
  const zone = await zoneOf(db);
  const terms = storedLeaveTerms(row.leave_terms);
  const freeBefore = await freeUntil(db, row.id, given, zone);
  const asks = freeBefore ? null : terms;
  const standing = await standingOf(db, row, now);
  const { schedule, before } = standing;
  const charges: { title: string; amount: number }[] = await waitingCharges(db, row.id, null);
  // Leaving ends the pause today, and what it cost by then goes with the first payment.
  const pauseFee = row.state === "paused" ? await feeToday(db, row, now, zone) : 0;
  if (pauseFee > 0) charges.push({ title: "Pause", amount: pauseFee });
  const contract =
    row.committed_until && at(row.committed_until) > at(now) ? row.committed_until : null;
  const option = (how: LeavingOption["how"], endsAt: string): LeavingOption => {
    const payments = [
      ...(standing.now && endsAt !== now ? [standing.now] : []),
      ...(before || endsAt === now ? [] : paymentsUntil(schedule, endsAt)),
    ].filter((p) => p.amount > 0);
    // From the end of what is paid at the soonest: what is left of a contract starts there.
    const counted = at(endsAt) < at(schedule.end) ? schedule.end : endsAt;
    const early = !before && how === "notice" && insideContract(counted, contract);
    const fee = early ? leavingFee(schedule, asks, counted, contract) : 0;
    return {
      how,
      endsAt,
      lastDay: localParts(endsAt, zone).date,
      payments,
      fee,
      total: totalOf(payments) + totalOf(charges) + fee,
      needsStaff: early && asks?.early?.how === "staff",
    };
  };
  const paused = row.state === "paused";
  const stopped = await stoppedNow(db, row, now);
  const open = await openLeaving(db, row.id);
  const last = open?.ends_at ?? row.cancel_at;
  const taken =
    asks?.notice?.unit === "payments" && at(given) < at(now)
      ? await paymentsSince(db, row, standing, given)
      : 0;
  const after =
    row.state === "unpaid" || stopped || (paused && !asks?.notice)
      ? now
      : before
        ? schedule.end
        : lastDayAfterNotice(schedule, asks?.notice ?? null, given, zone, taken);
  const options = [option("notice", after)];
  const [first] = options;
  // Waiting for the contract to end costs nothing more than its payments: offered when leaving now
  // costs something, or is staff's to agree to.
  if (contract && !stopped && first && (first.fee > 0 || first.needsStaff)) {
    options.push(option("contract", onPaymentDay(schedule, contract, zone)));
  }
  return {
    picture: {
      terms,
      freeBefore,
      committedUntil: contract,
      left: contract
        ? { payments: paymentsLeft(schedule, contract), of: terms?.payments ?? null }
        : null,
      options,
      charges,
      toCome:
        last && !before && row.state !== "unpaid"
          ? [
              ...(standing.now && at(last) > at(now) ? [standing.now] : []),
              ...paymentsUntil(schedule, last),
            ].filter((p) => p.amount > 0)
          : null,
      endsPause: paused,
    },
    standing,
    stopped,
    zone,
  };
}

/** What `row`'s payer would be shown if they left now. */
export async function leavingPicture(
  ctx: Pick<HandlerContext, "db" | "now">,
  row: SubscriptionRow,
): Promise<LeavingPicture> {
  return (await pictureOf(ctx.db as Db, row, ctx.now, ctx.now)).picture;
}

/** As `leavingPicture`, for notice given on another day. */
export const pictureFor = async (db: Db, row: SubscriptionRow, now: string, given: string) =>
  (await pictureOf(db, row, now, given)).picture;

/** The bookings somebody would lose: what this subscription pays for after `endsAt`. */
export async function bookingsAfter(ctx: HandlerContext, row: SubscriptionRow, endsAt: string) {
  const { bookings } = await bookingsPaidBy(ctx, row, LEAVING_BOOKINGS, endsAt);
  return bookings.slice(0, LEAVING_BOOKINGS);
}

/** What staying costs now: the rest of a last period already cut short, or nothing. */
export function stayingCosts(row: SubscriptionRow): number {
  const { cancel_at: last, current_period_start: from, current_period_end: end } = row;
  if (!last || !from || !end || Math.abs(at(last) - at(end)) > 60_000) return 0;
  const whole = addPeriods(from, row.interval, row.interval_count);
  const paid = Math.round((row.amount * (at(end) - at(from))) / Math.max(1, at(whole) - at(from)));
  return at(whole) > at(end) + HOUR ? Math.max(0, row.amount - paid) : 0;
}

export function askedBy(ctx: HandlerContext): string {
  const caller = ctx.principal;
  return caller.kind === "customer"
    ? `customer:${caller.customerId}`
    : caller.kind === "staff"
      ? `staff:${caller.userId}`
      : "host";
}

export interface LeaveInput {
  how?: "notice" | "contract" | undefined;
  why?: string | undefined;
  /** One of the reasons that make it free. */
  freeReason?: string | undefined;
  /** The private file they added as proof. */
  proof?: string | undefined;
  /** Staff: the last day, YYYY-MM-DD. */
  endsOn?: string | undefined;
  /** Staff: no leaving fee. */
  leaveOutFee?: boolean | undefined;
  /** What they were shown: refused when it is not what it comes to any more. */
  seen?: { lastDay: string; total: number } | undefined;
}

export interface Leaving {
  id: string;
  leavingId: string;
  state: "asked" | "leaving";
  lastDay: string | null;
  endsAt: string | null;
  fee: number;
  /**
   * What came of asking the provider: null when nothing was asked (staff answer first, or they
   * stayed meanwhile). A refusal or a lost answer is asked again by the sweep every hour.
   */
  asked: CallOutcome | null;
  requested: true;
}

/**
 * How far a total may be from the one shown. A paused subscription starts again the moment they
 * confirm, so its last part of a period shrinks while they read: an hour's worth. Any other: nothing.
 */
function driftAllowed(row: SubscriptionRow, { schedule: { start, end, price, moves } }: Standing) {
  if (row.state !== "paused") return 0;
  const dearest = Math.max(price.amount, moves?.amount ?? 0);
  return Math.ceil((dearest * HOUR) / Math.max(HOUR, at(end) - at(start)));
}

/** The last moment of the day staff chose, on the schedule. */
function chosenDay(
  standing: Standing,
  row: SubscriptionRow,
  date: string,
  zone: string,
  now: string,
): string {
  const day = parseLocalDate(date);
  if (!day) throw new ValidationError("Choose a day", { field: "endsOn", rule: "day" });
  const { schedule } = standing;
  const paid = localParts(schedule.end, zone).date;
  if (row.state !== "unpaid" && date < paid) {
    throw new ValidationError(
      `It is paid until ${formatDay(schedule.end, { zone })}. Choose that day or a later one, or ` +
        "end it now",
      { field: "endsOn", rule: "paid_until", paidUntil: paid },
    );
  }
  if (Date.parse(endOfDay(day, zone)) > at(now) + 3 * 366 * DAY) {
    throw new ValidationError("Choose a day within three years", { field: "endsOn", rule: "day" });
  }
  return onPaymentDay(schedule, endOfDay(day, zone), zone);
}

/** A later last day would start payments again while a suspension keeps them stopped. */
const stoppedDay = (row: SubscriptionRow) =>
  new ConflictError(
    "Payments are stopped while they are suspended, so it can only end now. End the suspension " +
      "first to choose a later day.",
    { subscription: row.id, field: "endsOn", rule: "suspended" },
  );

/** Refused while something else is ending it, or it is over. */
async function requireLeavable(ctx: HandlerContext, row: SubscriptionRow): Promise<void> {
  if (await coolOffOpen(ctx.db, row.id, ctx.now)) {
    throw new ConflictError(
      "A cooling off is under way on this membership: it ends with a full refund of what was " +
        "paid in the period. Wait for it, or finish it from Cooling off; it cannot also be " +
        "cancelled now.",
      { subscription: row.id, rule: "cooling_off_open" },
    );
  }
  if (!RUNNING.has(row.state) && row.state !== "unpaid" && row.state !== "paused") {
    throw new ConflictError(`A subscription that is ${row.state} cannot be cancelled`, {
      subscription: row.id,
      state: row.state,
    });
  }
  if (flag(row.cancel_at_period_end) || row.cancel_at !== null) {
    throw new ConflictError(
      flag(row.cancel_at_period_end)
        ? "This subscription already ends when its period does"
        : `This subscription is already set to end on ${row.cancel_at?.slice(0, 10)}`,
      { subscription: row.id, cancelAt: row.cancel_at },
    );
  }
}

const alreadyLeaving = (row: SubscriptionRow, open: LeavingRow) =>
  new ConflictError(
    open.state === "asked"
      ? "Cancelling this has already been asked for, and the business is looking at it"
      : `This subscription is already set to end on ${open.ends_at?.slice(0, 10)}`,
    { subscription: row.id, leaving: open.id, rule: "already_leaving" },
  );

export async function tellManagers(
  ctx: HandlerContext,
  row: SubscriptionRow,
  key: string,
  title: string,
  body: string,
): Promise<void> {
  const plan = await notifyStatements(
    ctx.db,
    {
      to: [{ role: "admin" }],
      type: "system.message",
      title,
      body,
      link: { kind: "record", object: "subscription", id: row.id },
      dedupeKey: `subscription.leaving:${key}`,
      source: { actor: "system" },
    },
    ctx.now,
  );
  ctx.write(...plan.statements);
}

/** Starts somebody leaving, or sends their request to staff. */
export async function leave(
  ctx: HandlerContext,
  row: SubscriptionRow,
  input: LeaveInput,
): Promise<AfterCommit<Leaving>> {
  await requireLeavable(ctx, row);
  const open = await openLeaving(ctx.db as Db, row.id);
  if (open) throw alreadyLeaving(row, open);
  const staff = ctx.principal.kind === "staff";
  const { picture, standing, stopped, zone } = await pictureOf(ctx.db as Db, row, ctx.now, ctx.now);
  if (stopped && input.endsOn) throw stoppedDay(row);
  const wanted = input.how ?? "notice";
  let option =
    picture.options.find((o) => o.how === wanted) ??
    // A contract that is over, or free to leave: its end is the same as any other's.
    (picture.options[0] as LeavingOption);
  if (input.seen && !input.endsOn) {
    const { seen } = input;
    if (
      seen.lastDay !== option.lastDay ||
      Math.abs(seen.total - option.total) > driftAllowed(row, standing)
    ) {
      throw new ConflictError(
        "What this comes to has changed since you opened it. Look at it again, then cancel",
        { subscription: row.id, rule: "figures_changed", lastDay: option.lastDay },
      );
    }
  }
  let how: LeavingRow["how"] = option.how;
  if (input.endsOn) {
    const endsAt = chosenDay(standing, row, input.endsOn, zone, ctx.now);
    how = "date";
    option = {
      ...option,
      endsAt,
      lastDay: localParts(endsAt, zone).date,
      fee:
        standing.before || picture.freeBefore
          ? 0
          : leavingFee(standing.schedule, picture.terms, endsAt, picture.committedUntil),
    };
  }
  const reasons = picture.terms?.reasons ?? [];
  const costs = option.fee > 0 || option.needsStaff;
  const reason = input.freeReason && costs ? input.freeReason : null;
  if (reason && !reasons.includes(reason)) {
    throw new ValidationError("Choose one of the reasons listed", {
      field: "freeReason",
      rule: "free_reason",
      reasons,
    });
  }
  if (reason && !input.proof && !staff) {
    throw new ValidationError("Add a photo of the proof, so it can be checked", {
      field: "proof",
      rule: "proof",
    });
  }
  const id = newId("subscriptionLeaving");
  if (reason && input.proof) await attachProof(ctx, id, input.proof);
  const asks = !staff && (reason !== null || option.needsStaff);
  const fee = asks || reason || input.leaveOutFee ? 0 : option.fee;
  const values: LeavingRow = {
    id,
    subscription_id: row.id,
    person_id: row.payer_person_id,
    state: asks ? "asked" : "leaving",
    how,
    asked_at: ctx.now,
    asked_by: askedBy(ctx),
    why: input.why ?? null,
    free_reason: reason,
    proof_file: reason ? (input.proof ?? null) : null,
    ends_at: asks ? null : option.endsAt,
    fee,
    fee_charge_id: null,
    decided_by: staff ? ctx.user.id : null,
    decided_at: staff ? ctx.now : null,
    answer: null,
    call_outcome: null,
    call_error: null,
    called_at: null,
    closed_at: null,
    created_at: ctx.now,
    updated_at: ctx.now,
  };
  ctx.write(ctx.db.insertInto("core_subscription_leaving").values(values));
  postLeaving(ctx, row, asks ? "asked" : "leaving", option.lastDay);
  const out: Leaving = {
    id: row.id,
    leavingId: id,
    state: asks ? "asked" : "leaving",
    lastDay: asks ? null : option.lastDay,
    endsAt: asks ? null : option.endsAt,
    fee,
    asked: null,
    requested: true,
  };
  if (asks) {
    await tellManagers(
      ctx,
      row,
      `asked:${id}`,
      "Someone asked to leave a membership",
      `${row.plan_title}: ${
        reason ? `they say it should be free: ${reason}` : "only staff can end this contract early"
      }. It carries on until you say yes or no.`,
    );
    return afterCommit(async () => out);
  }
  // Nothing agreed about leaving, so it ends as any subscription does: asked first, and a refusal
  // changes nothing. With notice or a contract the day counts from now, so it is kept, and asked for
  // until the provider takes it.
  const { notice, early } = picture.terms ?? {};
  if (!notice && !early && how === "notice" && RUNNING.has(row.state)) {
    const { open: change } = await openChange(ctx.db, row.id, ctx.now);
    if (change?.kind !== "pause") {
      const asked = await askToEndOrKeep(ctx, row, "cancelSubscription", {
        ...endWhen(ctx, row, option.endsAt),
        reason: (input.why ?? "Cancelled by the payer").slice(0, 500),
      });
      ctx.write(
        ctx.db
          .updateTable("core_subscription_leaving")
          .set({ call_outcome: asked, called_at: ctx.now })
          .where("id", "=", id),
      );
      await settleIn(ctx, row, values);
      return afterCommit(async () => ({ ...out, asked }));
    }
  }
  const ask = await begin(ctx, row, values);
  return afterCommit(async () => ({ ...out, asked: await ask() }));
}

/** What starts with the last day known: bookings after it go, they are told, the provider asked. */
async function begin(
  ctx: HandlerContext,
  row: SubscriptionRow,
  leaving: LeavingRow,
): Promise<() => Promise<CallOutcome | null>> {
  await settleIn(ctx, row, leaving);
  return prepareAsk(ctx, row, leaving, leaving.why ?? "Cancelled");
}

/** As `begin`, all but the asking. */
async function settleIn(
  ctx: HandlerContext,
  row: SubscriptionRow,
  leaving: LeavingRow,
): Promise<void> {
  if (leaving.ends_at) await releaseBookingsAhead(ctx, row, LEAVING_BOOKINGS, leaving.ends_at);
  await queueSubscriptionMail(ctx, row, "leaving", leaving.id);
  // The next payment is the last, or there is none: the fee goes with it now.
  const standing = await standingOf(ctx.db as Db, row, ctx.now);
  if (row.state !== "paused" && leaving.ends_at && nextIsLast(standing.schedule, leaving.ends_at)) {
    await chargeFee(ctx, row, leaving);
  }
}

type EndWhen = { when: "now" | "period_end" | "at"; at?: string };

/** How `endsAt` is asked for. */
function endWhen(ctx: HandlerContext, row: SubscriptionRow, endsAt: string): EndWhen {
  const end = row.state === "trialing" ? row.trial_end : row.current_period_end;
  const paused = row.state === "paused";
  const past = at(endsAt) <= at(ctx.now);
  // Its end is the paid period's. One that has just passed is still asked for as that: the next
  // period may be on its way, and the provider, not the clock here, says whether it began.
  const withPeriod =
    end !== null && at(endsAt) <= at(end) + HOUR && (!past || at(end) - at(endsAt) <= HOUR);
  if (paused || row.state === "unpaid" || (past && !withPeriod)) return { when: "now" };
  return withPeriod ? { when: "period_end" } : { when: "at", at: endsAt };
}

/**
 * Writes `set` on a leaving that must still be in `from`. Where it has moved since it was read (they
 * took it back as staff said yes), the batch fails, `moved_meanwhile`, and nothing of it happens:
 * bookings stay, nobody is emailed and the provider is not asked.
 */
function moveLeaving(
  ctx: HandlerContext,
  id: string,
  from: LeavingRow["state"],
  set: Partial<LeavingRow>,
): void {
  const moved = ctx.db
    .updateTable("core_subscription_leaving")
    .set({ ...set, updated_at: ctx.now })
    .where("id", "=", id)
    .where("state", "=", from)
    .returning("id");
  // One statement, so the row judged is the row written. The guard can never hold (a history count
  // is never -1), as in records/still-in-state.ts.
  ctx.write(
    sql`WITH moved AS (${moved}) INSERT INTO core_write_guard (kind, object_type, record_id, expected) SELECT 'unmoved', 'subscription_leaving', CAST(${id} AS text), -1 WHERE NOT EXISTS (SELECT 1 FROM moved)`.compile(
      ctx.db,
    ),
  );
}

/** It is ended another way than they were leaving: no fee is owed for it (owing/charges.ts). */
export async function forgoLeavingFee(ctx: HandlerContext, subscriptionId: string): Promise<void> {
  const open = await openLeaving(ctx.db as Db, subscriptionId);
  if (open && Number(open.fee) > 0) moveLeaving(ctx, open.id, open.state, { fee: 0 });
}

/** Puts the leaving fee on the next payment, once. */
async function chargeFee(
  ctx: HandlerContext,
  row: SubscriptionRow,
  leaving: LeavingRow,
): Promise<void> {
  const fee = Number(leaving.fee);
  if (fee <= 0 || leaving.fee_charge_id || !row.payer_person_id) return;
  const charge = await addPendingCharge(ctx, {
    personId: row.payer_person_id,
    amount: fee,
    title: `Leaving fee (${row.plan_title.slice(0, 120)})`,
    rule: "leaving",
    occasion: `leaving:${leaving.id}`,
    subscriptionId: row.id,
    agreed: true,
  });
  ctx.write(
    ctx.db
      .updateTable("core_subscription_leaving")
      .set({ fee_charge_id: charge.id, updated_at: ctx.now })
      .where("id", "=", leaving.id),
  );
}

/** The provider call that makes `leaving` true, ready to make once the batch is in. */
async function prepareAsk(
  ctx: HandlerContext,
  row: SubscriptionRow,
  leaving: LeavingRow,
  reason: string,
): Promise<() => Promise<CallOutcome | null>> {
  const endsAt = leaving.ends_at as string;
  const { open } = await openChange(ctx.db, row.id, ctx.now);
  const paused = row.state === "paused";
  const atOnce = !paused || at(endsAt) <= at(ctx.now);
  // The pause ends first; the last day is asked for once it is running again (the sweep).
  if (paused && !atOnce) {
    const resume = await endPause(ctx, row).catch(() => null);
    if (resume) {
      return async () => {
        if (!(await stillLeaving(ctx, leaving))) return null;
        const outcome = await resume(reason).catch(() => "refused" as const);
        // Nothing asked yet of the end itself: the sweep does as soon as it runs.
        if (outcome === "refused")
          await recordAsk(ctx, leaving.id, outcome, "The pause did not end");
        return outcome;
      };
    }
  }
  const scheduled = open?.kind === "pause" ? await pauseToEnd(ctx, row).catch(() => null) : null;
  const when = endWhen(ctx, row, endsAt);
  return async () => {
    // A pause that has not begun is taken back first: the provider refuses an end beside one.
    if (scheduled && (await stillLeaving(ctx, leaving))) {
      await scheduled(reason).catch(() => undefined);
    }
    return askEnd(ctx, row, leaving, when, reason);
  };
}

/** Whether `leaving` still holds as it was read: they may have stayed, or it may have ended, since. */
async function stillLeaving(ctx: HandlerContext, leaving: LeavingRow): Promise<boolean> {
  const row = await ctx.db
    .selectFrom("core_subscription_leaving")
    .select(["state", "ends_at"])
    .where("id", "=", leaving.id)
    .executeTakeFirst();
  return (
    row?.state === "leaving" &&
    row.ends_at !== null &&
    leaving.ends_at !== null &&
    at(row.ends_at) === at(leaving.ends_at)
  );
}

/** Asks for the end; null when it is not wanted any more, and nothing was asked. */
async function askEnd(
  ctx: HandlerContext,
  row: SubscriptionRow,
  leaving: LeavingRow,
  when: EndWhen,
  reason: string,
): Promise<CallOutcome | null> {
  if (!(await stillLeaving(ctx, leaving))) return null;
  const target = await paymentsTarget(ctx.db);
  let outcome: CallOutcome = "refused";
  let error: string | null = null;
  if (target.provider !== row.provider) {
    error = `This subscription is with ${row.provider}, and payments now use ${target.provider}`;
  } else {
    try {
      ({ outcome, error } = callOutcomeOf(
        await callSubscriptionGatekeeper(ctx.integrations, target, "cancelSubscription", {
          subscriptionId: row.id,
          subscriptionRef: row.provider_ref,
          ...when,
          reason: reason.slice(0, 500),
        }),
      ));
      // Refused because it is over there already, its event late or lost: that is done.
      if (outcome === "refused" && (await endedAtProvider(ctx, row)) === true) {
        outcome = "sent";
        error = null;
      }
    } catch (thrown) {
      outcome = "unknown";
      error = thrown instanceof Error ? thrown.message.slice(0, 500) : String(thrown);
    }
  }
  await recordAsk(ctx, leaving.id, outcome, error);
  return outcome;
}

/** What came of an ask, on its row, outside the batch it was made after. */
async function recordAsk(
  ctx: Pick<HandlerContext, "db" | "now" | "operation">,
  leavingId: string,
  outcome: CallOutcome,
  error: string | null,
): Promise<void> {
  const { now } = ctx;
  await ctx.db
    .updateTable("core_subscription_leaving")
    .set({ call_outcome: outcome, call_error: error, called_at: now, updated_at: now })
    .where("id", "=", leavingId)
    .execute();
  await ctx.db
    .insertInto("core_audit")
    .values({
      id: newId("audit"),
      at: now,
      operation: "subscription.leaving.outcome",
      risk: "write",
      // The host's own record of what the provider answered, not a caller's act.
      actor: "automation",
      user_id: null,
      origin: JSON.stringify({ surface: "system", automationId: "subscription.leaving.outcome" }),
      input: JSON.stringify({ leavingId, by: ctx.operation ?? null }),
      result: JSON.stringify({ outcome }),
      gate_decision: "auto",
      outcome: "ok",
      error: null,
    })
    .execute();
}

const POSTS = {
  asked: "Asked to leave",
  leaving: "Leaving",
  kept: "Staying",
  declined: "Asked to leave: not agreed",
  withdrawn: "No longer asking to leave",
  left: "Left",
} as const;

function postLeaving(
  ctx: HandlerContext,
  row: SubscriptionRow,
  what: keyof typeof POSTS,
  lastDay?: string,
): void {
  if (!row.payer_person_id) return;
  ctx.postActivity({
    subject: `${POSTS[what]}: ${row.plan_title}${
      what === "leaving" && lastDay ? `, last day ${lastDay}` : ""
    }`,
    payload: { kind: "subscription.leaving", subscriptionId: row.id, state: what },
    links: [{ object: "person", id: row.payer_person_id }],
  });
}

/** Staff's answer to a request: yes and the last day, or no, with what they want to say. */
export async function answerLeaving(
  ctx: HandlerContext,
  input: { id: string; allow: boolean; endsOn?: string | undefined; answer?: string | undefined },
): Promise<
  AfterCommit<{
    id: string;
    state: "leaving" | "declined";
    lastDay: string | null;
    asked: CallOutcome | null;
  }>
> {
  const asked = await ctx.db
    .selectFrom("core_subscription_leaving")
    .selectAll()
    .where("id", "=", input.id)
    .executeTakeFirst();
  if (!asked) throw new NotFoundError("leaving", input.id);
  if (asked.state !== "asked") {
    throw new ConflictError("This has been answered already", {
      leaving: asked.id,
      state: asked.state,
      rule: "answered",
    });
  }
  const row = await loadSubscriptionRow(ctx.db, asked.subscription_id);
  const decided = {
    decided_by: ctx.user.id,
    decided_at: ctx.now,
    answer: input.answer ?? null,
  };
  const set = (values: Partial<LeavingRow>) =>
    moveLeaving(ctx, asked.id, "asked", { ...decided, ...values });
  if (!input.allow) {
    set({ state: "declined", closed_at: ctx.now });
    postLeaving(ctx, row, "declined");
    await queueSubscriptionMail(ctx, row, "declined", asked.id);
    return afterCommit(async () => ({
      id: asked.id,
      state: "declined" as const,
      lastDay: null,
      asked: null,
    }));
  }
  await requireLeavable(ctx, row);
  // The notice counts from the day they asked, not the day staff got to it.
  const { picture, standing, stopped, zone } = await pictureOf(
    ctx.db as Db,
    row,
    ctx.now,
    asked.asked_at,
  );
  if (stopped && input.endsOn) throw stoppedDay(row);
  const [option] = picture.options as [LeavingOption];
  const endsAt = input.endsOn
    ? chosenDay(standing, row, input.endsOn, zone, ctx.now)
    : option.endsAt;
  const leaving: LeavingRow = {
    ...asked,
    ...decided,
    state: "leaving",
    how: input.endsOn ? "date" : "notice",
    ends_at: endsAt,
    fee: 0,
  };
  set({ state: "leaving", how: leaving.how, ends_at: endsAt, fee: 0 });
  const lastDay = localParts(endsAt, zone).date;
  postLeaving(ctx, row, "leaving", lastDay);
  const ask = await begin(ctx, row, leaving);
  return afterCommit(async () => ({
    id: asked.id,
    state: "leaving" as const,
    lastDay,
    asked: await ask(),
  }));
}

/**
 * They stay after all: a request is taken back, or an end that has not come is undone. Returns
 * whether there was one; the provider's own call is the caller's (`resumeSubscription`).
 */
export async function stay(
  ctx: HandlerContext,
  row: SubscriptionRow,
): Promise<{ found: false } | { found: true; ask: boolean; endsAt: string | null }> {
  const open = await openLeaving(ctx.db as Db, row.id);
  if (!open) return { found: false };
  if (open.how === "stops" && ctx.principal.kind !== "staff") {
    throw new ConflictError(
      "This plan stops when its contract does. Choose a plan to carry on after that day",
      { subscription: row.id, rule: "stops" },
    );
  }
  if (open.ends_at && at(open.ends_at) <= at(ctx.now)) {
    throw new ConflictError("This has ended: start a new one", { subscription: row.id });
  }
  if (open.fee_charge_id) {
    const charge = await ctx.db
      .selectFrom("core_pending_charge")
      .select("state")
      .where("id", "=", open.fee_charge_id)
      .executeTakeFirst();
    // Taken with the last payment already: theirs to have back, which a person decides.
    if (charge?.state === "taken") {
      await tellManagers(
        ctx,
        row,
        `fee:${open.id}`,
        "Someone stayed after paying to leave",
        `${row.plan_title}: they are staying, and the leaving fee was taken with their last payment. Refund it from that payment's order.`,
      );
    } else if (charge?.state === "waiting") {
      await removePendingCharge(ctx, open.fee_charge_id, "They are staying");
    }
  }
  const asked = open.state === "asked";
  moveLeaving(ctx, open.id, open.state, {
    state: asked ? "withdrawn" : "kept",
    closed_at: ctx.now,
  });
  if (open.how === "stops") {
    ctx.write(
      ctx.db
        .updateTable("core_subscription")
        .set({ stops_at: null, updated_at: ctx.now })
        .where("id", "=", row.id),
    );
  }
  postLeaving(ctx, row, asked ? "withdrawn" : "kept");
  return { found: true, ask: !asked, endsAt: open.ends_at };
}

/** Whether the provider has been seen to hold the end. */
export const showsEnd = (row: SubscriptionRow) =>
  flag(row.cancel_at_period_end) || row.cancel_at !== null;

/**
 * In the batch of a verified event that shows a subscription over (events.ts): whoever was leaving
 * has left, and a fee that no payment took is owed as an order.
 */
export async function followLeaving(ctx: HandlerContext, row: SubscriptionRow): Promise<void> {
  if (!OVER.has(row.state)) return;
  const open = await openLeaving(ctx.db as Db, row.id);
  if (!open) return;
  // Ended some other way (its payments failed, a cooling off): no fee for leaving was agreed to, and
  // one already waiting for a payment is taken off, never owed (`rehomeCharges`).
  const asPlanned =
    open.ends_at !== null &&
    at(row.ended_at ?? ctx.now) >= at(open.ends_at) - DAY &&
    !(await coolOffOpen(ctx.db, row.id, ctx.now));
  if (asPlanned) await chargeFee(ctx, row, open);
  // Read again and applied again when it has moved meanwhile (orders/events.ts).
  moveLeaving(ctx, open.id, open.state, {
    state: open.state === "asked" ? "withdrawn" : "left",
    closed_at: ctx.now,
    ...(asPlanned ? {} : { fee: 0 }),
  });
  if (open.state === "leaving") postLeaving(ctx, row, "left");
}

// --- The cron ---------------------------------------------------------------------------------------

/** Everything the sweep has to do now. */
export interface LeavingDue {
  /** People leaving whose day the provider has not shown, or whose fee is due. */
  leaving: { leaving: LeavingRow; row: SubscriptionRow; ask: boolean; fee: boolean }[];
  /** Subscriptions that stop with their contract, before the payment past it. */
  stops: SubscriptionRow[];
  /** Contracts about to end, to be told of. */
  tell: SubscriptionRow[];
}

const askAgain = (leaving: LeavingRow, row: SubscriptionRow, now: string): boolean => {
  if (leaving.call_outcome === "pending") return false;
  if (!leaving.called_at) return true;
  if (at(now) - at(leaving.called_at) < LEAVE_ASK_AGAIN_MS) return false;
  // Sent, and nothing heard since: its event is on its way. Heard, and not shown: asked again.
  return leaving.call_outcome !== "sent" || at(row.observed_at) > at(leaving.called_at);
};

/** What is due now. A few indexed reads: with nobody leaving and no contract, all of them empty. */
export async function dueLeaving(db: Db, now: string): Promise<LeavingDue> {
  const out: LeavingDue = { leaving: [], stops: [], tell: [] };
  const open = await db
    .selectFrom("core_subscription_leaving")
    .selectAll()
    .where("state", "=", "leaving")
    .where((eb) =>
      eb.or([eb("fee_charge_id", "is", null), eb("call_outcome", "is distinct from", "sent")]),
    )
    .where((eb) => eb.or([eb("fee", ">", 0), eb("call_outcome", "is distinct from", "sent")]))
    .orderBy("called_at", sql`asc nulls first`)
    .orderBy("id")
    .limit(500)
    .execute();
  const rows = new Map(
    open.length
      ? (
          await db
            .selectFrom("core_subscription")
            .selectAll()
            .where(
              "id",
              "in",
              open.map((l) => l.subscription_id),
            )
            .execute()
        ).map((r) => [r.id, r] as const)
      : [],
  );
  for (const leaving of open) {
    const row = rows.get(leaving.subscription_id);
    if (!row || OVER.has(row.state) || !leaving.ends_at) continue;
    const ask = !showsEnd(row) && askAgain(leaving, row, now);
    const fee =
      Number(leaving.fee) > 0 &&
      !leaving.fee_charge_id &&
      row.state !== "paused" &&
      nextIsLast((await standingOf(db, row, now)).schedule, leaving.ends_at);
    if (ask || fee) out.leaving.push({ leaving, row, ask, fee });
    if (out.leaving.length >= LEAVING_A_TICK) break;
  }
  const quiet = db
    .selectFrom("core_subscription as s")
    .selectAll("s")
    .where("s.cancel_at", "is", null)
    .where(sql<boolean>`NOT s.cancel_at_period_end`)
    .where(({ not, exists, selectFrom }) =>
      not(
        exists(
          selectFrom("core_subscription_leaving as l")
            .select("l.id")
            .whereRef("l.subscription_id", "=", "s.id")
            .where("l.state", "in", ["asked", "leaving"]),
        ),
      ),
    );
  out.stops = await quiet
    .where("s.stops_at", "is not", null)
    .where("s.state", "in", ["active", "trialing", "past_due"])
    .where(
      sql<boolean>`s.stops_at <= s.current_period_end + (s.interval_count || ' ' || s."interval")::interval + interval '12 hours'`,
    )
    .orderBy("s.stops_at")
    .limit(LEAVING_A_TICK)
    .execute();
  out.tell = await quiet
    .where("s.leave_terms", "is not", null)
    .where("s.committed_until", ">", now)
    .where(sql<boolean>`s.contract_told IS DISTINCT FROM s.committed_until`)
    .where("s.state", "in", ["active", "trialing", "past_due", "paused"])
    // So many days before; for a contract hardly longer than that, half way through.
    .where(
      sql<boolean>`(s.leave_terms ->> 'tellDays')::int > 0 AND ${now}::timestamptz >= GREATEST(
        s.committed_until - ((s.leave_terms ->> 'tellDays')::int * interval '1 day'),
        s.created_at + (s.committed_until - s.created_at) / 2)`,
    )
    .orderBy("s.committed_until")
    .limit(LEAVING_A_TICK)
    .execute();
  return out;
}

export const anyDue = (due: LeavingDue): boolean =>
  due.leaving.length > 0 || due.stops.length > 0 || due.tell.length > 0;

/** The host's step (`subscription.leavingSweep`): does what is due, asking the provider after. */
export async function sweepLeaving(
  ctx: HandlerContext,
): Promise<AfterCommit<{ asked: number; fees: number; told: number }>> {
  const due = await dueLeaving(ctx.db as Db, ctx.now);
  const asks: (() => Promise<CallOutcome | null>)[] = [];
  const out = { asked: 0, fees: 0, told: 0 };
  for (const { leaving, row, ask, fee } of due.leaving) {
    if (fee) {
      await chargeFee(ctx, row, leaving);
      out.fees += 1;
    }
    if (!ask) continue;
    if (leaving.call_outcome === "refused") {
      await tellManagers(
        ctx,
        row,
        `refused:${leaving.id}`,
        "A membership could not be set to end",
        `${row.plan_title} should end on ${leaving.ends_at?.slice(0, 10)}, and the payment provider refused it. It is asked again every hour. Check the subscription with the provider if this does not clear by itself.`,
      );
    }
    asks.push(await prepareAsk(ctx, row, leaving, leaving.why ?? "Cancelled"));
  }
  const zone = due.stops.length ? await zoneOf(ctx.db as Db) : "UTC";
  for (const row of due.stops) {
    const { schedule } = await standingOf(ctx.db as Db, row, ctx.now);
    const stops = row.stops_at as string;
    const leaving: LeavingRow = {
      id: newId("subscriptionLeaving"),
      subscription_id: row.id,
      person_id: row.payer_person_id,
      state: "leaving",
      how: "stops",
      asked_at: ctx.now,
      asked_by: "host",
      why: null,
      free_reason: null,
      proof_file: null,
      ends_at: at(stops) <= at(schedule.end) ? schedule.end : onPaymentDay(schedule, stops, zone),
      fee: 0,
      fee_charge_id: null,
      decided_by: null,
      decided_at: null,
      answer: null,
      call_outcome: null,
      call_error: null,
      called_at: null,
      closed_at: null,
      created_at: ctx.now,
      updated_at: ctx.now,
    };
    ctx.write(ctx.db.insertInto("core_subscription_leaving").values(leaving));
    asks.push(await prepareAsk(ctx, row, leaving, "The plan stops with its contract"));
  }
  for (const row of due.tell) {
    await queueSubscriptionMail(ctx, row, "contract_ends", `${row.id}:${row.committed_until}`);
    ctx.write(
      ctx.db
        .updateTable("core_subscription")
        .set({ contract_told: row.committed_until })
        .where("id", "=", row.id),
    );
    out.told += 1;
  }
  return afterCommit(async () => {
    for (const ask of asks) {
      if (await ask()) out.asked += 1;
    }
    return out;
  });
}

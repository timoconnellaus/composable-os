// The transition engine's part of a `cancelRule` (stage 164, ADR 2240): a customer can't cancel
// once a step says so; a booking that becomes a late cancel or a no-show keeps when it did and what
// it was to cost, as the person was told; and one put right afterwards (a no-show who was there, a
// class the business cancels) has its cost taken back. Whatever it comes to is settled later
// (settle.ts).
import { cancelStepAt } from "@composable-os/sdk";
import { formatDayTime } from "@composable-os/sdk/display";
import { ValidationError } from "../errors.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import type { HandlerContext } from "../operation.ts";
import { toMinorUnits } from "../orders/settings.ts";
import { pathReader, UNREADABLE } from "../records/windows.ts";
import { orgReader } from "../visibility/index.ts";
import { freeOnes, queueOutcomeStill } from "./count.ts";
import {
  anyFee,
  type Booked,
  costOf,
  creditGiven,
  instantOf,
  kindOf,
  major,
  mayBeFree,
  missedStates,
  neverCounts,
  numberOf,
  readBooked,
  textOf,
} from "./rule.ts";

type Values = Record<string, unknown>;

interface MissUndo {
  undoFee(
    ctx: HandlerContext,
    object: ObjectDefinition,
    id: string,
    values: Values,
    reason: string,
  ): Promise<void>;
  liftStop(
    ctx: HandlerContext,
    object: ObjectDefinition,
    id: string,
    booked: Booked,
  ): Promise<boolean>;
}
let undo: MissUndo | null = null;

/** Set by undo.ts when it loads (this module cannot import it: orders load the engine). */
export function setMissUndo(with_: MissUndo): void {
  undo = with_;
}

/** The fields a miss leaves on a booking, emptied. */
const CLEAR: Values = {
  missedAt: null,
  missOutcome: null,
  missFee: null,
  missCredit: null,
  missBack: null,
  missFree: null,
  missWhy: null,
};

/** When a customer's cancel is refused altogether: since when. Null when it is not. */
export function cancelClosed(booked: Booked, now: string): string | null {
  const step = cancelStepAt(booked.steps, now);
  return step?.cost === "no" ? step.from : null;
}

export const closedWords = (since: string, zone: string) =>
  `It can't be cancelled any more. Cancelling closed ${formatDayTime(since, { zone, weekday: "short", year: false })}.`;

/** Why a customer may not cancel any more, for a cancel they ask for; null when they may. */
export async function cancelRefusal(
  ctx: Pick<HandlerContext, "db" | "now">,
  object: ObjectDefinition,
  values: Values,
): Promise<{ message: string; times: { closesAt: string; cancelRule: true } } | null> {
  const booked = await readBooked(ctx, object, values);
  const since = booked ? cancelClosed(booked, ctx.now) : null;
  return booked && since
    ? {
        message: closedWords(since, booked.zone),
        times: { closesAt: since, cancelRule: true as const },
      }
    : null;
}

/** Whether a late cancel made now is one of the year's free ones: what the person has just read. */
async function isFreeOne(
  ctx: Pick<HandlerContext, "db" | "now">,
  object: ObjectDefinition,
  id: string,
  booked: Booked,
): Promise<boolean> {
  if (!mayBeFree(booked, "late") || !booked.personId) return false;
  const free = await freeOnes(ctx, object, booked.rule, booked.settings, {
    personId: booked.personId,
    at: ctx.now,
    zone: booked.zone,
    kind: "late",
    fees: anyFee(booked),
    except: id,
  });
  return free !== null && free.used < free.allowed;
}

/** What the host sets with a write that makes, moves or settles a booking of a `cancelRule`. */
export async function enforceCancelRule(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
  before: Values | null,
  after: Values,
  by: "staff" | "customer" | "host",
): Promise<Values> {
  const rule = object.cancelRule;
  const states = object.states;
  if (!rule || !states) return {};
  const to = textOf(after[states.field]) ?? states.initial;
  const from = before ? (textOf(before[states.field]) ?? states.initial) : null;
  const waiting = object.claims?.waitlist?.state;
  // When what they booked starts, as they booked it: taken again when they get a place from the
  // waitlist, or the booking is given to something else.
  const relation = rule.starts.split(".")[0] as string;
  if (
    before === null ||
    (from === waiting && to !== waiting) ||
    (rule.starts.includes(".") && before[relation] !== after[relation])
  ) {
    const starts = await pathReader(orgReader(ctx.db), object, after).read(rule.starts);
    if (before === null) return { bookedStart: starts === UNREADABLE ? null : instantOf(starts) };
    after = { ...after, bookedStart: instantOf(starts) };
  }
  const kept: Values =
    after.bookedStart === before.bookedStart ? {} : { bookedStart: after.bookedStart };
  if (from === to) return kept;
  const was = kindOf(rule, from);
  // What it came to is undone, or kept, as it was read here: not one settled in between.
  if (was && before.missedAt) queueOutcomeStill(ctx, object, id, before.missOutcome);
  const kind = to === rule.late ? "late" : missedStates(rule).includes(to) ? "missed" : null;
  if (kind) {
    const booked = await readBooked(ctx, object, after);
    if (!booked) return kept;
    if (kind === "late" && by === "customer") {
      const since = cancelClosed(booked, ctx.now);
      if (since) {
        throw new ValidationError(closedWords(since, booked.zone), {
          rule: "state_window_closed",
          closesAt: since,
          cancelRule: true,
        });
      }
    }
    const { fee, credit, charge, back, returns } = costOf(booked, kind, ctx.now);
    const { currency } = booked;
    const price =
      credit && currency && object.sellable
        ? toMinorUnits(numberOf(after[object.sellable.price]), currency)
        : null;
    const why = neverCounts(object, booked);
    return {
      ...kept,
      ...CLEAR,
      missedAt: ctx.now,
      missFee: fee && currency ? major(fee, currency) : null,
      missCredit:
        back && currency
          ? major(back, currency)
          : price && credit && currency
            ? major(Math.round((price * credit) / 100), currency)
            : null,
      missBack: returns ? true : null,
      // Not paid for yet: what they owe there is what the cancel costs.
      ...(booked.owing && charge && currency && object.sellable
        ? { [object.sellable.price]: major(charge, currency) }
        : {}),
      missFree: kind === "late" && !why && (await isFreeOne(ctx, object, id, booked)) ? true : null,
      missWhy: why,
    };
  }
  // Put right: they were there after all, or the business cancelled it. A visit given back
  // (`back`) keeps what it came to: the settling, or letting them off, says so itself.
  if (was && kindOf(rule, to) === null && before.missedAt) {
    if (before.missOutcome === "fee") {
      await undo?.undoFee(ctx, object, id, before, "Put right by the business");
    }
    if (before.missOutcome && before.missOutcome !== "none" && before.missOutcome !== "let_off") {
      const booked = await readBooked(ctx, object, before);
      if (booked) await undo?.liftStop(ctx, object, id, booked);
    }
    // Credit they were given stays theirs, and stays on the record: a refund leaves it out.
    return { ...kept, ...CLEAR, missCredit: creditGiven(before) };
  }
  return kept;
}

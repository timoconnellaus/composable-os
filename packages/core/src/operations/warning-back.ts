// Undoing a warning (stage 180, ADRs 2400 to 2402).
//
//   warning.takeBack   staff were wrong: it no longer counts, the hold is over, payments start
//                      again, a fee comes off, and what was lost becomes the business's own cancel
//   warning.giveBack   then, one booking at a time: book it again where there is still a place
//   warning.end        end a suspension now, early: it still counts, and nothing comes back
//   warning.letBack    they may join again
//   warning.sweep      the host's own cron: end the memberships whose day has come
import type { CoreDatabase } from "@composable-os/db";
import type { Kysely } from "kysely";
import { z } from "zod";
import { adminNotice } from "../agreements/copy.ts";
import { ConflictError, ForbiddenError, NotFoundError } from "../errors.ts";
import { getObject } from "../fields/index.ts";
import { defineOperation, type HandlerContext } from "../operation.ts";
import { changeOrder, loadOrderRow } from "../orders/orders.ts";
import { removePendingCharge } from "../owing/charges.ts";
import { queueStopOver, stopRecipients } from "../person-stops/mail.ts";
import { cancelBookings, upcomingBookings } from "../person-stops/upcoming.ts";
import { callerMover } from "../records/lifecycle.ts";
import { assertCreateRules } from "../records/states.ts";
import { orgReader } from "../visibility/index.ts";
import { endMemberships, endPauses } from "../warnings/payments.ts";
import { loadWarningSettings } from "../warnings/settings.ts";
import { assertMayDecide, bookingsOf, loadWarning, type WarningRow } from "../warnings/store.ts";
import { takenBackMessage } from "../warnings/words.ts";
import { requirePerson } from "./person-hold.ts";
import { createRecord, updateRecordAsHost } from "./record.ts";
import { loadRecord } from "./record-shape.ts";
import {
  mayCharge,
  PERSONS_ACT,
  pausesOf,
  paymentStep,
  RIGHT,
  tellAbout,
  warningId,
} from "./warning.ts";

async function warningToChange(ctx: HandlerContext, id: string): Promise<WarningRow> {
  const row = await loadWarning(ctx.db, id);
  await requirePerson(ctx, row.person_id);
  assertMayDecide(ctx, await loadWarningSettings(ctx.db));
  return row;
}

/** Whether the hold a warning set still stops them, or has still to. */
const holdOpen = (row: WarningRow, now: string) =>
  row.stop_id !== null && !row.ended_at && (row.ends_at === null || row.ends_at > now);

function endHold(ctx: HandlerContext, stopId: string): void {
  ctx.write(
    ctx.db
      .updateTable("core_person_stop")
      .set((eb) => ({ ended_at: ctx.now, ended_by: ctx.user.id, rev: eb("rev", "+", 1) }))
      .where("id", "=", stopId)
      .where("ended_at", "is", null),
  );
}

const FEE_STATES = ["off", "paid"] as const;

/** Takes a set fee off: off the next payment, or the order it became while nothing is paid on it. */
async function takeFeeOff(
  ctx: HandlerContext,
  chargeId: string,
): Promise<{ state: (typeof FEE_STATES)[number]; orderId: string | null }> {
  if (!mayCharge(ctx)) {
    throw new ForbiddenError("Taking a fee off needs the subscriptions:manage permission");
  }
  const charge = await ctx.db
    .selectFrom("core_pending_charge")
    .select(["state", "order_id"])
    .where("id", "=", chargeId)
    .executeTakeFirst();
  if (!charge || charge.state === "removed") return { state: "off", orderId: null };
  if (charge.state === "ordered" && charge.order_id) {
    const order = await loadOrderRow(ctx.db, charge.order_id);
    if (["cancelled", "expired", "refunded"].includes(order.state)) {
      return { state: "off", orderId: order.id };
    }
    if (order.state !== "pending") return { state: "paid", orderId: order.id };
    await changeOrder(ctx, order, "cancelled", { cancelled_at: ctx.now }, callerMover(ctx));
    return { state: "off", orderId: order.id };
  }
  if (charge.state === "taken") return { state: "paid", orderId: charge.order_id };
  try {
    await removePendingCharge(ctx, chargeId, "The warning was taken back");
    return { state: "off", orderId: null };
  } catch (error) {
    // On a payment being made now: it is refunded once that payment is there.
    if (
      error instanceof ConflictError &&
      (error.details as { rule?: string } | undefined)?.rule === "charge_on_payment"
    ) {
      return { state: "paid", orderId: null };
    }
    throw error;
  }
}

/** Whether a booking a warning took can be made again: still ahead, and not one an order paid for. */
async function bookingAgain(
  ctx: HandlerContext,
  booking: { object: string; record_id: string; starts_at: string },
) {
  const object = getObject(booking.object);
  const old = object ? await loadRecord(orgReader(ctx.db), object, booking.record_id) : null;
  const again = object?.personRules?.again;
  if (!object || !old || !again?.length) return null;
  const order = object.sellable?.moves?.order;
  const paidBy = order ? old.values[order] : null;
  return { object, old, again, paidBy: paidBy ? String(paidBy) : null };
}

export const warningTakeBack = defineOperation({
  name: "warning.takeBack",
  description:
    "Take back a warning, a suspension, the ending of a membership or a set fee: it no longer " +
    "counts, they can book and come in again, payments start again, a fee not paid yet comes off, " +
    "and what lost bookings used is given back. They are told (not for something only written " +
    "down). Answers which bookings can be made again: ask warning.giveBack for each. A membership " +
    "that has already ended stays ended. An owner's, unless the business lets managers.",
  input: z.object({
    id: warningId,
    why: z.string().trim().max(500).optional().describe("Private: why it was taken back"),
  }),
  output: z.object({
    id: z.string(),
    bookings: z
      .array(
        z.object({
          object: z.string(),
          id: z.string(),
          title: z.string(),
          startsAt: z.string(),
          zone: z.string(),
        }),
      )
      .describe("Still ahead: ask warning.giveBack for each"),
    refunded: z.number().describe("How many were paid for one by one, whose money goes back"),
    payments: z.array(paymentStep).describe("Each plan paused by it: ok when its payments start"),
    fee: z
      .object({ state: z.enum(FEE_STATES), orderId: z.string().nullable() })
      .nullable()
      .describe("paid: refund the order instead"),
    stillEnded: z.boolean().describe("Their membership has already ended: they join again"),
  }),
  permission: RIGHT,
  risk: "write",
  redact: ["why"],
  ...PERSONS_ACT,
  async handler(input, ctx) {
    const row = await warningToChange(ctx, input.id);
    if (row.taken_back_at) {
      throw new ConflictError("This was already taken back.", { rule: "warning_taken_back" });
    }
    const fee = row.charge_id ? await takeFeeOff(ctx, row.charge_id) : null;
    ctx.write(
      ctx.db
        .updateTable("core_warning")
        .set({
          taken_back_at: ctx.now,
          taken_back_by: ctx.user.id,
          taken_back_why: input.why || null,
        })
        .where("id", "=", row.id)
        .where("taken_back_at", "is", null),
    );
    const open = holdOpen(row, ctx.now);
    if (row.stop_id && open) {
      endHold(ctx, row.stop_id);
      // This email says so itself: the one for the hold's end is not wanted as well.
      ctx.write(
        ctx.db
          .updateTable("core_person_stop_mail")
          .set({ state: "cancelled", next_at: null })
          .where("stop_id", "=", row.stop_id)
          .where("state", "=", "queued"),
      );
      ctx.postActivity({
        subject: "Hold ended",
        payload: { kind: "person_hold", action: "ended", holdId: row.stop_id },
        links: [{ object: "person", id: row.person_id }],
      });
    }
    const ahead: { object: string; id: string; title: string; startsAt: string; zone: string }[] =
      [];
    let refunded = 0;
    for (const booking of (await bookingsOf(ctx.db, [row.id])).get(row.id) ?? []) {
      const known = await bookingAgain(ctx, booking);
      if (!known) continue;
      const { object, old, paidBy } = known;
      const { cancel, lose } = object.personRules ?? {};
      const state = object.states?.field;
      if (state && cancel && lose && old.values[state] === lose) {
        await updateRecordAsHost(ctx, object.name, booking.record_id, { [state]: cancel });
      }
      if (paidBy) refunded += 1;
      else if (booking.starts_at > ctx.now) {
        ahead.push({
          object: booking.object,
          id: booking.record_id,
          title: booking.title,
          startsAt: booking.starts_at,
          zone: booking.zone,
        });
      }
    }
    if (row.does !== "note") {
      const child = await childTold(ctx, row.person_id);
      await tellAbout(
        ctx,
        row,
        "taken_back",
        takenBackMessage({
          child,
          does: row.does,
          bookings: ahead.length > 0,
          feeOff: fee?.state === "off",
          paused: pausesOf(row).length > 0 && open,
        }),
      );
    }
    return ctx.afterCommit(async () => ({
      id: row.id,
      bookings: ahead,
      refunded,
      payments: open ? await endPauses(ctx, pausesOf(row)) : [],
      fee,
      stillEnded: row.does === "end" && row.ending === "done",
    }));
  },
});

/** The child's first name when a parent is told, or null. */
async function childTold(ctx: HandlerContext, person: string): Promise<string | null> {
  return (await stopRecipients(ctx.db, person)).child ? requirePerson(ctx, person) : null;
}

export const warningGiveBack = defineOperation({
  name: "warning.giveBack",
  description:
    "Book again one booking that a warning since taken back had cancelled, under the rules every " +
    "booking staff make meets. Refused, saying why, when somebody else has the place, when they " +
    "have booked something else then, or when it has started. For a person on the staff with " +
    "people:hold.",
  input: z.object({
    id: warningId,
    object: z.string().min(1).max(81),
    bookingId: z.string().min(1).max(64),
  }),
  output: z.object({ id: z.string().describe("The new booking") }),
  permission: RIGHT,
  risk: "write",
  ...PERSONS_ACT,
  async handler(input, ctx) {
    const row = await warningToChange(ctx, input.id);
    if (!row.taken_back_at) {
      throw new ConflictError("Take it back first.", { rule: "warning_stands" });
    }
    const booking = (await bookingsOf(ctx.db, [row.id]))
      .get(row.id)
      ?.find((b) => b.object === input.object && b.record_id === input.bookingId);
    const known = booking && (await bookingAgain(ctx, booking));
    if (!booking || !known) throw new NotFoundError("booking", input.bookingId);
    if (booking.again_id) return { id: booking.again_id };
    if (booking.starts_at <= ctx.now) {
      throw new ConflictError("It has already started.", { rule: "booking_started" });
    }
    const { object, old, again, paidBy } = known;
    if (paidBy) {
      throw new ConflictError("It was paid for by itself, so its money goes back instead.", {
        rule: "booking_paid",
      });
    }
    const values = Object.fromEntries(
      again.flatMap((name) => {
        const value = old.values[name];
        return value === null || value === undefined ? [] : [[name, value]];
      }),
    );
    await assertCreateRules(ctx, object, values, "staff");
    // Who made it for them (a parent) is kept as it was, as a repeat keeps it (ADR 0540).
    const madeBy = object.customer?.guardians?.madeBy;
    const id = await createRecord(ctx, object, values, {
      by: "host",
      ...(madeBy ? { seamSet: new Set([madeBy]) } : {}),
    });
    ctx.write(
      ctx.db
        .updateTable("core_warning_booking")
        .set({ again_id: id })
        .where("warning_id", "=", row.id)
        .where("object", "=", booking.object)
        .where("record_id", "=", booking.record_id)
        .where("again_id", "is", null),
    );
    return { id };
  },
});

export const warningEnd = defineOperation({
  name: "warning.end",
  description:
    "End a suspension now, before its day: they can book and come in again and payments start " +
    "again. It still counts, and bookings it cancelled stay cancelled. They are told it is over. " +
    "An owner's, unless the business lets managers.",
  input: z.object({ id: warningId }),
  output: z.object({ id: z.string(), payments: z.array(paymentStep) }),
  permission: RIGHT,
  risk: "write",
  ...PERSONS_ACT,
  async handler(input, ctx) {
    const row = await warningToChange(ctx, input.id);
    if (row.does !== "suspend" || !row.stop_id || row.taken_back_at || !holdOpen(row, ctx.now)) {
      throw new ConflictError("This has already ended.", { rule: "person_hold_ended" });
    }
    endHold(ctx, row.stop_id);
    queueStopOver(ctx, row.stop_id);
    ctx.write(
      ctx.db
        .updateTable("core_warning")
        .set({ ended_at: ctx.now, ended_by: ctx.user.id })
        .where("id", "=", row.id)
        .where("ended_at", "is", null),
    );
    ctx.postActivity({
      subject: "Hold ended",
      payload: { kind: "person_hold", action: "ended", holdId: row.stop_id },
      links: [{ object: "person", id: row.person_id }],
    });
    return ctx.afterCommit(async () => ({
      id: row.id,
      payments: await endPauses(ctx, pausesOf(row)),
    }));
  },
});

export const warningLetBack = defineOperation({
  name: "warning.letBack",
  description:
    "Let someone join again after their membership was ended with 'can't join again': they can buy " +
    "a plan or a pass, book and come in. An owner's, unless the business lets managers.",
  input: z.object({ id: warningId }),
  output: z.object({ id: z.string() }),
  permission: RIGHT,
  risk: "write",
  ...PERSONS_ACT,
  async handler(input, ctx) {
    const row = await warningToChange(ctx, input.id);
    if (row.does !== "end" || row.taken_back_at || row.let_back_at) {
      throw new ConflictError("They can already join again.", { rule: "warning_let_back" });
    }
    if (row.ending === "due") {
      throw new ConflictError("Their membership has still to end. Take it back instead.", {
        rule: "warning_ending",
      });
    }
    ctx.write(
      ctx.db
        .updateTable("core_warning")
        .set({ let_back_at: ctx.now, let_back_by: ctx.user.id })
        .where("id", "=", row.id)
        .where("let_back_at", "is", null),
    );
    if (row.stop_id) {
      endHold(ctx, row.stop_id);
      ctx.postActivity({
        subject: "Hold ended",
        payload: { kind: "person_hold", action: "ended", holdId: row.stop_id },
        links: [{ object: "person", id: row.person_id }],
      });
    }
    return { id: row.id };
  },
});

export const warningSweep = defineOperation({
  name: "warning.sweep",
  description:
    "The host's hourly step for memberships the business ends: on the day set, what is still " +
    "booked is cancelled and the payment provider is asked to end the plan, again each hour until " +
    "it has. The host's own cron only.",
  input: z.object({}),
  output: z.object({ ended: z.number(), waiting: z.number() }),
  permission: RIGHT,
  risk: "write",
  actors: ["automation"],
  hostStep: true,
  mcp: { expose: false },
  async handler(_input, ctx) {
    if (ctx.origin.surface !== "system") {
      throw new ForbiddenError("Only the host's own cron ends a membership");
    }
    const db = ctx.db as Kysely<CoreDatabase>;
    let ended = 0;
    let waiting = 0;
    for (const row of await endingsDue(db, ctx.now).selectAll().limit(20).execute()) {
      await cancelBookings(ctx, await upcomingBookings(ctx, row.person_id, null));
      // Asked before this is written: the provider is asked again, harmlessly, if the save fails.
      const steps = await endMemberships(ctx, row.person_id);
      const stuck = steps.find((s) => !s.ok);
      if (stuck) {
        waiting += 1;
        await adminNotice(db, ctx.now, {
          title: "A membership could not be ended",
          body:
            `${stuck.title}: ${stuck.why}. It is tried again every hour. Look at it under ` +
            "Payments, Subscriptions.",
          dedupeKey: `warning.ending:${row.id}`,
        });
        continue;
      }
      ctx.write(db.updateTable("core_warning").set({ ending: "done" }).where("id", "=", row.id));
      ended += 1;
    }
    return { ended, waiting };
  },
});

/** The endings whose day has come. */
export const endingsDue = (db: Kysely<CoreDatabase>, now: string) =>
  db
    .selectFrom("core_warning")
    .where("ending", "=", "due")
    .where("taken_back_at", "is", null)
    .where("starts_at", "<=", now);

export const warningBackOperations = [
  warningTakeBack,
  warningGiveBack,
  warningEnd,
  warningLetBack,
  warningSweep,
] as const;

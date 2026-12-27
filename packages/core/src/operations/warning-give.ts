// Giving a warning (stage 180, ADRs 2400 to 2402): written down, warned, suspended, a membership
// ended, or a set fee. One save writes the warning, the hold, what becomes of the bookings, the
// charge and the emails; the payment provider is asked to stop payments once that save is made.
import type { CoreDatabase } from "@composable-os/db";
import type { Kysely } from "kysely";
import { z } from "zod";
import { ConflictError, ForbiddenError, ValidationError } from "../errors.ts";
import { newId } from "../ids.ts";
import { defineOperation, type HandlerContext } from "../operation.ts";
import { addPendingCharge } from "../owing/charges.ts";
import { queueStopMail } from "../person-stops/mail.ts";
import { untilDay } from "../person-stops/may.ts";
import { cancelBookings, upcomingBookings } from "../person-stops/upcoming.ts";
import { attachWarningPhoto } from "../photos/store.ts";
import { forgoLeavingFee } from "../subscriptions/leaving.ts";
import { queueWarningMail } from "../warnings/mail.ts";
import {
  endMemberships,
  heldSubscriptions,
  type PaymentStep,
  planPayments,
} from "../warnings/payments.ts";
import { standing } from "../warnings/standing.ts";
import { assertMayDecide } from "../warnings/store.ts";
import { subjectOf } from "../warnings/words.ts";
import { endOf } from "./person-hold.ts";
import {
  choiceInput,
  chosenFee,
  feePayer,
  mayCharge,
  PERSONS_ACT,
  paymentStep,
  RIGHT,
  WARNING_DOES,
  type WarningChoice,
  warningFacts,
  wordsInput,
} from "./warning.ts";

/** What they read wherever they try to book, after until when (person-stops/may.ts). */
const heldFor = (does: "suspend" | "end", about: string | null) =>
  `${does === "suspend" ? "This is a suspension" : "The membership was ended"}${about ? `, about our house rule: ${about}` : ""}`;

/** Cancels, or loses, the bookings staff were shown; `rows` keep which they were (ADR 2401). */
async function takeBookings(
  ctx: HandlerContext,
  warning: string,
  input: Pick<WarningChoice, "personId" | "bookings"> & { bookingIds: readonly string[] },
  { from, until, lose }: { from: string; until: string | null; lose: boolean },
) {
  const now = await upcomingBookings(ctx, input.personId, until, from);
  const said = new Set(input.bookingIds);
  if (now.length !== said.size || now.some((b) => !said.has(b.id))) {
    throw new ConflictError("What they have booked has changed. Look again.", {
      rule: "bookings_changed",
    });
  }
  await cancelBookings(ctx, now, { lose });
  const rows = now
    .filter((b) => b.losable)
    .map((b) => ({
      warning_id: warning,
      object: b.object,
      record_id: b.id,
      title: b.title,
      starts_at: b.startsAt,
      zone: b.zone,
      how: lose ? ("lost" as const) : ("given_back" as const),
    }));
  return { count: now.length, rows };
}

/** The hold a suspension or an ending is: it stops them booking and coming in. */
function writeHold(
  ctx: HandlerContext,
  hold: { personId: string; from: string; until: string | null; words: string },
): string {
  const id = newId("personStop");
  ctx.write(
    ctx.db.insertInto("core_person_stop").values({
      id,
      person_id: hold.personId,
      kind: "suspended",
      covers: "both",
      words: hold.words,
      note: null,
      starts_at: hold.from,
      ends_at: hold.until,
      set_by: ctx.user.id,
      set_at: ctx.now,
    }),
  );
  return id;
}

export const warningGive = defineOperation({
  name: "warning.give",
  description:
    "Do something about someone who broke a house rule: only write it down (note: they are not " +
    "told), warn them, suspend them (they can't book or come in from now until a day), end their " +
    "membership from a day, or add a set fee to their next payment. What happened and the photo " +
    "are private to staff with people:hold; the message is emailed to them, or to a child's " +
    "parents or guardians, and stays in their account, where they can answer. Read " +
    "warning.preview first and give back the ids of the bookings it listed. Suspending and ending " +
    "a membership are an owner's unless the business lets managers. A person decides, never an AI.",
  input: z.object({
    ...choiceInput,
    does: z.enum(WARNING_DOES),
    note: z.string().trim().max(4000).optional().describe("Private: what happened"),
    photoId: z
      .string()
      .max(64)
      .optional()
      .describe("Private: a photo just sent to /api/v1/photos as this person's private file"),
    message: wordsInput.optional().describe("What they are told; needed unless it is a note"),
    bookingIds: z
      .array(z.string().min(1).max(64))
      .max(200)
      .default([])
      .describe("The ids of every booking the preview listed"),
  }),
  output: z.object({
    id: z.string(),
    until: z.string().nullable(),
    bookings: z.number().describe("How many were cancelled or lost"),
    payments: z
      .array(paymentStep)
      .describe("Each plan they hold: ok when its payments stop, or it ends"),
    charge: z
      .object({ state: z.string(), orderId: z.string().nullable() })
      .nullable()
      .describe("A set fee: waiting for their next payment, or ordered: an order to pay"),
  }),
  permission: RIGHT,
  risk: "write",
  redact: ["note", "message"],
  ...PERSONS_ACT,
  async handler(input, ctx) {
    const { does } = input;
    const facts = await warningFacts(ctx, input);
    const { settings, told, child, about, zone } = facts;
    const suspending = does === "suspend";
    const ending = does === "end";
    if (does !== "note" && !input.message) {
      throw new ValidationError("Write what they are told", { field: "message" });
    }
    if (suspending || ending) await assertMayDecide(ctx, settings);
    if (suspending && input.payments === "go" && settings.payments !== "go") {
      throw new ValidationError("Payments stop while someone is suspended", {
        field: "payments",
        rule: "warning_payments",
      });
    }
    if (does === "fee" && !mayCharge(ctx)) {
      throw new ForbiddenError("Adding a fee needs the subscriptions:manage permission");
    }
    const id = newId("warning");
    const from = ending ? ((await endOf(ctx, input.from)) ?? ctx.now) : ctx.now;
    const until = suspending ? await endOf(ctx, input.until) : null;
    const takes = ending || (suspending && input.bookings !== "keep");
    const taken = takes
      ? await takeBookings(ctx, id, input, {
          from,
          until,
          lose: suspending && input.bookings === "lose",
        })
      : null;
    const bookings = taken?.count ?? 0;
    const stopId =
      suspending || ending
        ? writeHold(ctx, { personId: input.personId, from, until, words: heldFor(does, about) })
        : null;
    const stops = suspending && input.payments === "stop";
    const pauses = stops
      ? await planPayments(
          ctx,
          input.personId,
          await standing(ctx.db, input.personId, ctx.now, { adding: { until } }),
        )
      : null;
    let charge: Awaited<ReturnType<typeof addPendingCharge>> | null = null;
    let feeName: string | null = null;
    if (does === "fee") {
      const { amount, title } = chosenFee(settings, input.fee, child);
      feeName = title;
      charge = await addPendingCharge(ctx, {
        personId: await feePayer(ctx, input.personId, told),
        amount,
        title,
        occasion: `warning:${id}`,
      });
    }
    ctx.write(
      ctx.db.insertInto("core_warning").values({
        id,
        person_id: input.personId,
        does,
        rule_object: input.rule?.object ?? null,
        rule_id: input.rule?.id ?? null,
        about: feeName ?? about,
        note: input.note || null,
        told: does === "note" ? null : (input.message ?? null),
        given_by: ctx.user.id,
        given_at: ctx.now,
        starts_at: suspending || ending ? from : null,
        ends_at: until,
        stop_id: stopId,
        stops_payments: stops,
        ending: ending ? "due" : null,
        barred: ending && input.barred,
        charge_id: charge?.id ?? null,
        amount: charge?.amount ?? null,
        currency: charge?.currency ?? null,
      }),
    );
    if (taken?.rows.length) {
      ctx.write(ctx.db.insertInto("core_warning_booking").values(taken.rows));
    }
    if (input.photoId) {
      await attachWarningPhoto(ctx, input.photoId, { id, personId: input.personId });
    }
    if (does !== "note" && input.message) {
      queueWarningMail(
        ctx,
        {
          warningId: id,
          personId: input.personId,
          what: "given",
          subject: subjectOf(does, child),
          words: input.message,
        },
        told.to,
      );
    }
    if (stopId && suspending) {
      queueStopMail(ctx, { id: stopId, personId: input.personId, endsAt: until }, told.to, null);
    }
    if (stopId) {
      const day = (at: string) => untilDay(at, ctx.now, zone);
      ctx.postActivity({
        // Never that it is a suspension, or why: everyone who opens the person reads the timeline.
        subject: ending
          ? `Put on hold${from > ctx.now ? ` from ${day(from)}` : ""}`
          : `Put on hold${until ? ` until ${day(until)}` : ""}`,
        payload: { kind: "person_hold", action: "started", holdId: stopId, cancelled: bookings },
        links: [{ object: "person", id: input.personId }],
      });
    }
    const now = ending && from <= ctx.now;
    // Somebody already leaving: ended by the business, so no leaving fee is owed (ADR 2212).
    if (now) {
      for (const { id: held } of await heldSubscriptions(ctx.db, input.personId)) {
        await forgoLeavingFee(ctx, held);
      }
    }
    const db = ctx.db as Kysely<CoreDatabase>;
    return ctx.afterCommit(async () => {
      let payments: PaymentStep[] = [];
      if (pauses) payments = await pauses.ask();
      if (now) {
        payments = await endMemberships(ctx, { id, asked: "{}" }, input.personId);
        // One not known to have ended stays due: the hourly step asks again.
        if (payments.every((p) => p.ok)) {
          await db
            .updateTable("core_warning")
            .set({ ending: "done" })
            .where("id", "=", id)
            .execute();
        }
      }
      return {
        id,
        until,
        bookings,
        payments,
        charge: charge ? { state: charge.state, orderId: charge.order_id } : null,
      };
    });
  },
});

export const warningGiveOperations = [warningGive] as const;

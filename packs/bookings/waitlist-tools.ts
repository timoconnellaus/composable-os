// What people do about a waitlist's places (stage 165, ADRs 2250 to 2252): a member says yes or no
// to one, or asks only to be told when one opens; staff offer one by hand, or put somebody first.
// Every rule is the host's (waitlist.answer, waitlist.offer, waitlist.moveUp): who is asked, how
// long they have, whether the place is still there. A tool asks, and says what the host answered.
import { defineTool, OpsCallError, z } from "@composable-os/sdk";
import { gearIn } from "./gear-said.ts";
import {
  booked,
  bookingRefusal,
  type Ctx,
  detailsOf,
  familyOf,
  type ListShape,
  type RecordShape,
  type Refused,
  refuse,
  refused,
  sayYes,
  text,
} from "./tools.ts";

const CLASS = "bookings.class";
const BOOKING = "bookings.booking";
const BELL = "bookings.placebell";

const id = z.string().min(1).max(64);

/** The states of a booking that has a place. */
const HAS_PLACE = ["booked", "attended"];

/** Why a booking that is not waiting has no place to answer about; null while it waits. */
function notWaiting(booking: RecordShape): Refused | null {
  const state = text(booking.values.state);
  if (state === "waiting") return null;
  return state === "cancelled_by_us"
    ? refuse("not_running", "This class was cancelled. Nothing was used from what you hold.")
    : refuse("not_waiting", "You are not on this class's waitlist now.");
}

/** Whether a refusal means that somebody else has the place. */
const isGone = (error: unknown) => {
  const { rule, reason } = detailsOf(error);
  return rule === "capacity" || (rule === "waitlist" && reason === "gone");
};

export const answerFreePlace = defineTool({
  description:
    "Answer for a place that came free in a class the signed-in customer waits for (one of their " +
    "bookings, or a linked child's, that mine shows with a place). With yes they are booked, and " +
    "a use of what they hold is spent; tell them freeUntil when it is given. Without, the place " +
    "goes to the next person and they stay on the waitlist (passed). Refused as gone when somebody " +
    "else has it (they stay on the waitlist), not_running when the class was cancelled, " +
    "not_waiting when they left the waitlist, and with the reason when they cannot be booked. " +
    "Safe to call again.",
  input: z.object({
    bookingId: id,
    yes: z.boolean().describe("true: they want the place. false: no thanks"),
    gear: gearIn,
  }),
  output: z.union([
    booked,
    z.object({ result: z.literal("passed"), bookingId: z.string() }),
    refused,
  ]),
  risk: "write",
  audiences: ["customer"],
  async handler({ bookingId, yes, gear }, ctx) {
    const read = () => ctx.ops.call<RecordShape>("my.get", { object: BOOKING, id: bookingId });
    let booking: RecordShape;
    try {
      booking = await read();
    } catch (error) {
      if (error instanceof OpsCallError && error.code === "not_found") {
        return refuse("not_found", "No such booking.");
      }
      throw error;
    }
    if (!yes) {
      try {
        await ctx.ops.call("waitlist.answer", { object: BOOKING, id: bookingId, yes: false });
      } catch (error) {
        // Nothing left to say no to: they were only told of the place, or their time ran out.
        if (detailsOf(error).rule !== "waitlist") throw error;
        const over = notWaiting(await read());
        if (over) return over;
      }
      return { result: "passed" as const, bookingId };
    }
    const has = (one: RecordShape) => HAS_PLACE.includes(text(one.values.state) ?? "");
    const theirs = (one: RecordShape) => ({
      result: "booked" as const,
      bookingId,
      classId: text(one.values.class) ?? "",
      holderId: text(one.values.holder),
      freeUntil: text(one.values.freeUntil),
    });
    if (has(booking)) return theirs(booking);
    const over = notWaiting(booking);
    if (over) return over;
    try {
      return await sayYes(ctx, bookingId, gear);
    } catch (error) {
      // It may have moved meanwhile: answered on another phone, or the class cancelled.
      const now = await read();
      if (has(now)) return theirs(now);
      const ended = notWaiting(now);
      if (ended) return ended;
      const person = text(now.values.person) ?? undefined;
      const own = person === (await familyOf(ctx)).self.personId;
      if (isGone(error)) {
        return refuse(
          "gone",
          own ? "It's gone. You're still on the list." : "It's gone. They're still on the list.",
        );
      }
      return bookingRefusal(ctx, error, text(now.values.class) ?? "", own ? undefined : person);
    }
  },
});

/** A person's bell on a class, on or off. */
async function bellOf(ctx: Ctx, classId: string, personId: string): Promise<RecordShape | null> {
  const page = await ctx.ops.call<ListShape>("my.list", {
    object: BELL,
    filter: {
      and: [
        { field: "class", op: "eq", value: classId },
        { field: "person", op: "eq", value: personId },
      ],
    },
    limit: 1,
  });
  return page.items[0] ?? null;
}

export const tellMeIfPlaceOpens = defineTool({
  description:
    "Turn on or off a message to the signed-in customer (or a linked child's parents, with " +
    "forPersonId) when a place opens in a full class. They do not join its waitlist and are never " +
    "booked in: people waiting are given a place first. Refused when the class has places now " +
    "(changed: book it), or was cancelled or has started (not_running).",
  input: z.object({
    classId: id,
    on: z.boolean(),
    forPersonId: id.optional().describe("A child of theirs (see family); left out, themselves"),
  }),
  output: z.union([z.object({ result: z.enum(["on", "off"]), classId: z.string() }), refused]),
  risk: "write",
  audiences: ["customer"],
  async handler({ classId, on, forPersonId }, ctx) {
    try {
      const personId = forPersonId ?? (await familyOf(ctx)).self.personId;
      if (on) {
        const klass = await ctx.ops.call<RecordShape>("public.get", { object: CLASS, id: classId });
        const startsAt = Date.parse(text(klass.values.startsAt) ?? "");
        if (text(klass.values.state) !== "scheduled" || !(startsAt > Date.now())) {
          return refuse("not_running", "This class was cancelled or has started.");
        }
        const { status } = await ctx.ops.call<{ status: string }>("capacity.get", {
          object: CLASS,
          id: classId,
        });
        if (status !== "sold_out") {
          return refuse("changed", "A place is free now. Book it.");
        }
      }
      const answer = { result: on ? ("on" as const) : ("off" as const), classId };
      const bell = await bellOf(ctx, classId, personId);
      if (bell) {
        await ctx.ops.call("my.update", { object: BELL, id: bell.id, values: { active: on } });
      } else if (on) {
        await ctx.ops.call("my.create", {
          object: BELL,
          values: { class: classId, active: true },
          ...(forPersonId ? { forPersonId } : {}),
        });
      }
      return answer;
    } catch (error) {
      // Turned on twice at once: it is on.
      if (on && detailsOf(error).rule === "unique") return { result: "on" as const, classId };
      return bookingRefusal(ctx, error, classId, forPersonId);
    }
  },
});

// --- What staff do by hand ------------------------------------------------------------------------

/** A refusal about a waitlist in a sentence for staff; null for any other. */
function waitlistRefusal(error: unknown): Refused | null {
  const { rule, reason } = detailsOf(error);
  if (rule !== "waitlist") return null;
  switch (reason) {
    case "none_free":
      return refuse(
        "full",
        "No place is free to offer. Give the class more places, or cancel a booking first.",
      );
    case "asked":
      return refuse("changed", "They are being asked about a place already.");
    case "closed":
      return refuse(
        "waitlist_closed",
        "The waitlist has stopped for this class. Book them in instead, if a place is free.",
      );
    default:
      return refuse("not_waiting", "They are not on this class's waitlist now.");
  }
}

/** Does something to a waiter for staff, or says why the host refused it. */
async function byHand<T>(ctx: Ctx, bookingId: string, act: () => Promise<T>): Promise<T | Refused> {
  try {
    return await act();
  } catch (error) {
    const told = waitlistRefusal(error);
    if (told) return told;
    if (error instanceof OpsCallError && error.code === "not_found") {
      return refuse("not_found", "No such booking.");
    }
    const booking = await ctx.ops.call<RecordShape>("record.get", {
      object: BOOKING,
      id: bookingId,
    });
    return bookingRefusal(ctx, error, text(booking.values.class) ?? "");
  }
}

export const offerPlace = defineTool({
  description:
    "Offer a free place in a class to one person on its waitlist, before those ahead of them: " +
    "they are asked in the app and by email, and it is kept for them until answerBy. Works at any " +
    "hour, whichever way the business gives its places. Refused when no place is free (full), " +
    "when they are being asked already, once the waitlist has stopped, and with the reason when " +
    "they could not be booked.",
  input: z.object({ bookingId: id.describe("Their waiting booking (see roster)") }),
  output: z.union([
    z.object({ result: z.literal("asked"), bookingId: z.string(), answerBy: z.string() }),
    refused,
  ]),
  risk: "write",
  permission: "bookings:desk",
  handler: ({ bookingId }, ctx) =>
    byHand(ctx, bookingId, async () => {
      const { answerBy } = await ctx.ops.call<{ answerBy: string }>("waitlist.offer", {
        object: BOOKING,
        id: bookingId,
      });
      return { result: "asked" as const, bookingId, answerBy };
    }),
});

export const moveUpWaitlist = defineTool({
  description:
    "Put one person first on a class's waitlist: the next place that comes free is theirs, or " +
    "theirs to say yes to. Everyone else keeps their order behind them. Refused when they are no " +
    "longer waiting.",
  input: z.object({ bookingId: id.describe("Their waiting booking (see roster)") }),
  output: z.union([z.object({ result: z.literal("first"), bookingId: z.string() }), refused]),
  risk: "write",
  permission: "bookings:desk",
  handler: ({ bookingId }, ctx) =>
    byHand(ctx, bookingId, async () => {
      await ctx.ops.call("waitlist.moveUp", { object: BOOKING, id: bookingId });
      return { result: "first" as const, bookingId };
    }),
});

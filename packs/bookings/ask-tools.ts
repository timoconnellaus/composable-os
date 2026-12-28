// The tools behind "Ask for a place" (stage 157, ADR 2172): a member asks, or takes it back; staff
// read who has asked and answer. What stops an ask is the host's (asks.ts); yes books them through
// bookFor, so every rule of a booking staff make holds: the places, one per person, what pays.
import { anywaySchema, defineTool, type ExtensionContext, z } from "@composable-os/sdk";
import { ASK, asksOf } from "./asks.ts";
import { passesRules, readClass } from "./rules.ts";
import {
  booked,
  bookFor,
  bookingRefusal,
  byIds,
  detailsOf,
  familyOf,
  flag,
  namesOf,
  refuse,
  refused,
  text,
  waiting,
} from "./tools.ts";

const CLASS = "bookings.class";
const CLASS_TYPE = "bookings.classtype";
const BOOKING = "bookings.booking";

/** A booking that is, or is becoming, a place. */
const HAS_PLACE = ["pending", "booked", "waiting", "attended", "no_show"];

interface RecordShape {
  id: string;
  createdAt?: string | null;
  values: Record<string, unknown>;
}
interface ListShape {
  items: RecordShape[];
}

const id = z.string().min(1).max(64);

/** The class type of a class, as whoever asks may read it. */
async function typeOf(ctx: ExtensionContext, klass: Record<string, unknown> | null) {
  const typeId = text(klass?.classType);
  return (await byIds(ctx, "public.list", CLASS_TYPE, [typeId])).get(typeId ?? "") ?? null;
}

export const askPlace = defineTool({
  description:
    "Ask for a place in a class nobody books themselves (its askFirst is true), for the signed-in " +
    "customer or a child the business linked to them (forPersonId). Nothing is booked or spent: " +
    "staff say yes, which books them, or no, and they are told. Refused for what would refuse a " +
    "booking: the class's ages, what it needs first, booking closed, a class that is " +
    "off, their bookings on hold. Asked again while one waits, it answers the one that waits.",
  input: z.object({
    classId: id,
    forPersonId: id.optional().describe("A child of theirs (see family); left out, themselves"),
  }),
  output: z.union([
    z.object({ result: z.literal("asked"), askId: id, message: z.string() }),
    refused,
  ]),
  risk: "write",
  audiences: ["customer"],
  async handler(input, ctx) {
    const person = input.forPersonId ?? (await familyOf(ctx)).self.personId;
    const told = { result: "asked" as const, message: "Asked. The {term:business} will tell you." };
    const klass = await readClass(ctx, "public.get", input.classId);
    if (!klass) return refuse("not_found", "That class cannot be booked.");
    if (!flag((await typeOf(ctx, klass))?.askFirst)) {
      return refuse("changed", "You can book this one yourself now. Look again.");
    }
    try {
      const { items } = await ctx.ops.call<ListShape>("my.list", {
        object: BOOKING,
        filter: {
          and: [
            { field: "class", op: "eq", value: input.classId },
            { field: "person", op: "eq", value: person },
            { field: "state", op: "in", value: HAS_PLACE },
          ],
        },
        limit: 1,
      });
      if (items.length) {
        return refuse(
          "already_booked",
          "You already have a place in this class, or are waiting for one.",
        );
      }
      const made = await ctx.ops.call<RecordShape>("my.create", {
        object: ASK,
        values: { class: input.classId },
        ...(input.forPersonId ? { forPersonId: input.forPersonId } : {}),
      });
      return { ...told, askId: made.id };
    } catch (error) {
      if (detailsOf(error).rule === "unique") {
        const before = (await asksOf(ctx, [{ id: input.classId }], person)).get(input.classId);
        if (before?.state === "asked") return { ...told, askId: before.id };
        return refuse("said_no", "You asked for this one, and the answer was no. Pick another.");
      }
      return bookingRefusal(ctx, error, input.classId, input.forPersonId);
    }
  },
});

export const takeBackAsk = defineTool({
  description:
    "Take back an ask for a place that staff have not answered: the signed-in customer's own, or " +
    "a child's the business linked to them.",
  input: z.object({ askId: id }),
  output: z.union([z.object({ result: z.literal("taken_back"), askId: id }), refused]),
  risk: "write",
  audiences: ["customer"],
  async handler({ askId }, ctx) {
    try {
      await ctx.ops.call("my.update", {
        object: ASK,
        id: askId,
        from: "asked",
        values: { state: "withdrawn" },
      });
      return { result: "taken_back" as const, askId };
    } catch (error) {
      const rule = detailsOf(error).rule;
      if (typeof rule === "string" && rule.startsWith("state_")) {
        return refuse("changed", "The {term:business} has answered it already. Look again.");
      }
      return bookingRefusal(ctx, error, "");
    }
  },
});

const placeAsk = z.object({
  id: z.string(),
  person: z.object({ id: z.string(), name: z.string().nullable() }),
  classId: z.string(),
  title: z.string().nullable(),
  startsAt: z.string().nullable(),
  timeZone: z.string().nullable(),
  places: z
    .object({ status: z.enum(["available", "sold_out"]), available: z.number() })
    .nullable()
    .describe("Its places left; null when it has no number of them"),
  askedAt: z.string().nullable(),
});

/** A class's places left, as the timetable says them. */
const leftOf = (left: unknown): z.infer<typeof placeAsk>["places"] =>
  typeof left === "number"
    ? { status: left > 0 ? "available" : "sold_out", available: left }
    : null;

export const placeAsks = defineTool({
  description:
    "Who has asked for a place in a class nobody books themselves, and has not been answered: the " +
    "person, the class, when it is and how many places are left, soonest class first. Someone " +
    "staff have booked in since is left out. Answer with answerPlace. Read-only.",
  input: z.object({}),
  output: z.object({ asks: z.array(placeAsk) }),
  risk: "read",
  permission: "bookings:desk",
  async handler(_input, ctx) {
    const { items } = await ctx.ops.call<ListShape>("record.list", {
      object: ASK,
      filter: { field: "state", op: "eq", value: "asked" },
      sort: { field: "createdAt", direction: "asc" },
      limit: 200,
    });
    if (!items.length) return { asks: [] };
    const classIds = [...new Set(items.map((ask) => text(ask.values.class) ?? ""))];
    const [classes, names, bookings] = await Promise.all([
      byIds(ctx, "record.list", CLASS, classIds),
      namesOf(
        ctx,
        items.map((ask) => text(ask.values.person)),
      ),
      ctx.ops.call<ListShape>("record.list", {
        object: BOOKING,
        filter: {
          and: [
            { field: "class", op: "in", value: classIds },
            { field: "state", op: "in", value: HAS_PLACE },
            {
              field: "person",
              op: "in",
              value: [...new Set(items.map((ask) => text(ask.values.person) ?? ""))],
            },
          ],
        },
        limit: 200,
      }),
    ]);
    const has = new Set(bookings.items.map((b) => `${b.values.person}:${b.values.class}`));
    const asks = items.flatMap((ask) => {
      const personId = text(ask.values.person);
      const classId = text(ask.values.class);
      const klass = classId ? classes.get(classId) : undefined;
      if (!personId || !classId || !klass || has.has(`${personId}:${classId}`)) return [];
      return [
        {
          id: ask.id,
          person: { id: personId, name: names.get(personId) ?? null },
          classId,
          title: text(klass.title),
          startsAt: text(klass.startsAt),
          timeZone: text(klass.timezone),
          places: leftOf(klass.available),
          askedAt: text(ask.createdAt),
        },
      ];
    });
    return { asks: asks.sort((a, b) => (a.startsAt ?? "").localeCompare(b.startsAt ?? "")) };
  },
});

export const answerPlace = defineTool({
  description:
    "Staff answer somebody who asked for a place: yes books them, as bookFor does and with all " +
    "that stops it (the places, nothing to pay with, something they need first, rules to confirm), " +
    "and the ask stays unanswered until it does; no tells them by email. With paidAtDesk it " +
    "spends no use; with waitlist a full class's waitlist takes them. Audited.",
  input: z.object({
    askId: id,
    answer: z.enum(["yes", "no"]),
    paidAtDesk: z.boolean().default(false),
    waitlist: z.boolean().default(false).describe("The class is full: put them on its waitlist"),
    anyway: anywaySchema.optional(),
  }),
  output: z.union([
    z.object({
      result: z.literal("answered"),
      askId: id,
      answer: z.enum(["yes", "no"]),
      booking: z
        .union([booked, waiting])
        .nullable()
        .describe("What yes made; null for no, and when they had a place already"),
    }),
    refused,
    passesRules,
  ]),
  risk: "write",
  permission: "bookings:desk",
  async handler(input, ctx) {
    const ask = await ctx.ops.call<RecordShape>("record.get", { object: ASK, id: input.askId });
    const [classId, personId] = [text(ask.values.class), text(ask.values.person)];
    if (text(ask.values.state) !== "asked" || !classId || !personId) {
      return refuse("changed", "This was answered already, or they took it back.");
    }
    let booking: z.infer<typeof booked> | z.infer<typeof waiting> | null = null;
    if (input.answer === "yes") {
      const made = await bookFor.handler(
        {
          classId,
          personId,
          confirmNew: false,
          paidAtDesk: input.paidAtDesk,
          walkIn: false,
          waitlist: input.waitlist,
          online: false,
          ...(input.anyway ? { anyway: input.anyway } : {}),
        },
        ctx,
      );
      if (made.result === "confirm") return made;
      if (made.result === "refused") {
        // Booked in at the desk meanwhile: that was the yes.
        if (made.reason !== "already_booked" && made.reason !== "no_walk_ins") return made;
      } else {
        booking = made;
      }
    }
    const staff = ctx.caller?.kind === "staff" ? ctx.caller : null;
    await ctx.ops.call("record.update", {
      object: ASK,
      id: ask.id,
      values: {
        state: input.answer,
        answeredAt: new Date().toISOString(),
        ...(staff?.userId ? { answeredBy: staff.userId } : {}),
      },
    });
    return { result: "answered" as const, askId: ask.id, answer: input.answer, booking };
  },
});

export const askTools = { askPlace, takeBackAsk, placeAsks, answerPlace };

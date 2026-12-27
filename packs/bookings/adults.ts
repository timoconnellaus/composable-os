// An adult with a child (stage 167, ADRs 2270 to 2272): who can come with somebody to a class or a
// room, asked before they book, and naming somebody else after. The rules are the host's (index.ts,
// `agesOf.adult`); a tool here answers a refusal with what its screen needs to ask.
import {
  adultInput,
  adultValues,
  anywaySchema,
  defineTool,
  OpsCallError,
  throughAnyway,
  z,
} from "@composable-os/sdk";
import { id } from "./one-to-ones.ts";
import { type Ctx, localOf, type RecordShape, refusalOf, refused, text } from "./tools.ts";
import { adultAsked, adultFor, adultOn, adultShown } from "./with-adult.ts";

const byCustomer = (ctx: Ctx) => ctx.caller?.kind === "customer";

export const withAdult = defineTool({
  description:
    "Whether somebody needs an adult with them in a class or a room, by the age set on it, and who " +
    "can come: the adults linked to them (self: the caller), or anyone else by name. Ask before " +
    "booking a child: the answer goes to book, buy, bookFor, bookRoom or roomFor as `adult`. " +
    "needed is null when no date of birth is held. A {term:customer} asks about themselves or a " +
    "child linked to them; staff about anyone they see. Read-only.",
  input: z.object({
    classId: id.optional(),
    roomId: id.optional().describe("A room, with the day it is for"),
    day: z.iso.date().optional().describe("With roomId, YYYY-MM-DD"),
    personId: id
      .optional()
      .describe("Who it is for; a {term:customer} leaves it out for themselves"),
  }),
  output: adultAsked.extend({
    needed: z.boolean().nullable(),
    adults: z
      .array(z.object({ personId: z.string(), name: z.string(), self: z.boolean() }))
      .describe("The adults linked to them, the caller first"),
  }),
  risk: "read",
  audiences: ["staff", "customer"],
  async handler(input, ctx) {
    if (input.roomId && input.day) {
      return adultFor(ctx, "bookings.room", input.roomId, {
        personId: input.personId,
        day: input.day,
      });
    }
    if (!input.classId) {
      throw new OpsCallError("invalid_input", "Give classId, or roomId and day.", {
        field: "classId",
      });
    }
    const klass = await ctx.ops.call<RecordShape>(byCustomer(ctx) ? "public.get" : "record.get", {
      object: "bookings.class",
      id: input.classId,
    });
    const { classType, startsAt, timezone } = klass.values;
    const type = text(classType);
    if (!type) {
      return { under: null, most: 1, place: false, tick: null, needed: false, adults: [] };
    }
    return adultFor(ctx, "bookings.classtype", type, {
      personId: input.personId,
      day: localOf(text(startsAt) ?? "", text(timezone) ?? "UTC").date,
    });
  },
});

const KIND = {
  class: "bookings.booking",
  weekly: "bookings.repeat",
  room: "bookings.roombooking",
} as const;

export const setAdult = defineTool({
  description:
    "Change which adult comes with a child on a booking made already: a class (kind class), one " +
    "they have every week (weekly, with the classes already booked from it) or a room. adult is a " +
    "linked adult's personId, or someone else's name. Where the adult needs a place, the new " +
    "one's is booked and the other's given back, together. A {term:customer} changes their own " +
    "and their children's; staff anyone's, and may pass a rule with anyway. `kept` are the weekly " +
    "ones that stay as they were, because the new adult can't come to them.",
  input: z.object({
    kind: z.enum(["class", "weekly", "room"]).default("class"),
    bookingId: id.describe("The booking, the weekly booking or the room booking"),
    adult: adultInput,
    anyway: anywaySchema.optional(),
  }),
  output: z.union([
    z.object({
      result: z.literal("changed"),
      adult: adultShown,
      kept: z.array(z.object({ bookingId: z.string(), message: z.string() })),
    }),
    refused,
  ]),
  risk: "write",
  audiences: ["staff", "customer"],
  async handler(input, ctx) {
    const mine = byCustomer(ctx);
    const values = { adult: null, adultName: null, ...adultValues({ adult: input.adult }) };
    const change = (object: string, bookingId: string) =>
      mine
        ? ctx.ops.call<RecordShape>("my.update", { object, id: bookingId, values })
        : throughAnyway(input.anyway, (past) =>
            ctx.ops.call<RecordShape>("record.update", {
              object,
              id: bookingId,
              values: { ...values, ...past },
            }),
          );
    let after: RecordShape;
    try {
      after = await change(KIND[input.kind], input.bookingId);
    } catch (error) {
      return refusalOf(error, "book");
    }
    const kept: { bookingId: string; message: string }[] = [];
    if (input.kind === "weekly") {
      const { items } = await ctx.ops.call<{ items: RecordShape[] }>(
        mine ? "my.list" : "record.list",
        {
          object: KIND.class,
          filter: {
            and: [
              { field: "repeat", op: "eq", value: input.bookingId },
              { field: "state", op: "in", value: ["booked", "waiting"] },
            ],
          },
          limit: 50,
        },
      );
      for (const booking of items) {
        try {
          await change(KIND.class, booking.id);
        } catch (error) {
          kept.push({ bookingId: booking.id, message: refusalOf(error, "book").message });
        }
      }
    }
    return { result: "changed" as const, adult: adultOn(after.values), kept };
  },
});

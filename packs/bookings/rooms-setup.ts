// Rooms in Class settings (stage 158): the screen where a person says what {term:customers} book for
// themselves, how, and for how much. Which plans include a room is the Memberships pack's to say, on
// the same screen (x.memberships.roomPlans).
import {
  ADULT_MOST_MAX,
  ADULT_UNDER_MAX,
  AGE_MAX_YEARS,
  defineTool,
  needsIn,
  needsSchema,
  needsStored,
  OpsCallError,
  z,
} from "@composable-os/sdk";
import { allWith, type Ctx, id, type ListShape, type RecordShape, ROOM } from "./one-to-ones.ts";
import { needsOut } from "./one-to-ones-setup.ts";
import { lengthsOfRooms, ROOM_LENGTH, ROOM_PRICE, roomFacts } from "./rooms.ts";
import { detailsOf, flag, num, text } from "./tools.ts";

const TIMETABLE = "bookings:timetable";
const WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$|^24:00$/);
const price = z.number().min(0).max(100_000).nullable();

const minuteOf = (time: string) => {
  const [h = 0, m = 0] = time.split(":").map(Number);
  return h * 60 + m;
};
const timeOf = (minute: number) =>
  `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;

const setLength = z.object({
  id: id.nullable().default(null).describe("One it has; null for a new one"),
  minutes: z.number().int().min(5).max(1_440).multipleOf(5),
  price: price.default(null).describe("With a membership; 0 is free, null is not for sale"),
  otherPrice: price.default(null).describe("With none; 0 is free, null is not for sale"),
  extraPrice: price.default(null).describe("Each person after the first"),
});

/** Another price for starts on some days between two times, one for each length. */
const setTime = z.object({
  weekdays: z.array(z.enum(WEEKDAYS)).max(7).describe("None: every day"),
  from: clock,
  until: clock.describe("The first start it does not cover; before `from`: past midnight"),
  prices: z
    .array(z.object({ minutes: z.number().int(), price, otherPrice: price }))
    .max(8)
    .describe("For each length, by its minutes; null keeps the length's own"),
});

const settings = {
  name: z.string().trim().min(1).max(120),
  about: z.string().trim().max(2_000).nullable().default(null),
  bookable: z.boolean().describe("{Term:customers} can book it"),
  byPlace: z.boolean().default(false).describe("Shared by the place; false: booked whole"),
  most: z.number().int().min(1).max(1_000).default(2).describe("The most people"),
  hours: z.enum(["business", "staffed", "own"]).default("business"),
  step: z.union([z.literal(15), z.literal(30), z.literal(60)]).default(30),
  keepFree: z.number().int().min(0).max(240).multipleOf(5).default(0),
  aheadDays: z.number().int().min(0).max(365).default(14),
  mostDay: z.number().int().min(1).max(100).nullable().default(1),
  mostWeek: z.number().int().min(1).max(100).nullable().default(null),
  backToBack: z.boolean().default(false),
  changeMinutes: z.number().int().min(0).max(10_080).default(240),
  payThere: z.boolean().default(true),
  agesFrom: z.number().int().min(0).max(AGE_MAX_YEARS).nullable().default(null),
  agesTo: z.number().int().min(0).max(AGE_MAX_YEARS).nullable().default(null),
  agesIn: z.enum(["years", "months"]).default("years"),
  // An adult with a child (stage 167): null follows Settings, Ages and families.
  adultUnder: z
    .number()
    .int()
    .min(0)
    .max(ADULT_UNDER_MAX)
    .nullable()
    .default(null)
    .describe("Under this age an adult must be with them. 0: nobody; null: the usual setting"),
  adultMost: z.number().int().min(1).max(ADULT_MOST_MAX).nullable().default(null),
  adultPlace: z.enum(["stays", "place"]).nullable().default(null),
  bookingTick: z
    .string()
    .trim()
    .max(300)
    .nullable()
    .default(null)
    .describe("Words ticked before it is booked"),
};

export const roomSetup = defineTool({
  description:
    "Everything the Rooms set-up screen shows: each room with whether {term:customers} book it, " +
    "whole or by the place, how many it fits, when it is open, its lengths and prices, the " +
    "prices at chosen times, its limits and until when a booking is free to change; and how " +
    "many bookings it has this week. Read-only.",
  input: z.object({}),
  output: z.object({
    currency: z.string().nullable(),
    locations: z
      .array(z.object({ id: z.string(), name: z.string() }))
      .describe("The open locations, the main one first; none while there is one"),
    rooms: z.array(
      z.object({
        id: z.string(),
        location: z.string().nullable().describe("Where it is; null while there is one"),
        ...settings,
        needs: needsOut.nullable().describe("A level or a skill somebody has first; null: nothing"),
        photo: z.object({ media: z.string() }).passthrough().nullable(),
        exclusive: z.boolean().describe("One booking at a time, for classes"),
        lengths: z.array(setLength.extend({ id: z.string() })),
        times: z.array(setTime),
        soon: z.number().describe("Bookings over the next 7 days"),
      }),
    ),
  }),
  risk: "read",
  permission: TIMETABLE,
  async handler(_input, ctx) {
    const now = Date.now();
    const found = await ctx.ops.call<ListShape>("record.list", {
      object: ROOM,
      sort: { field: "name", direction: "asc" },
      limit: 100,
    });
    const [lengths, settings, open, booked] = await Promise.all([
      lengthsOfRooms(
        ctx,
        "record.list",
        found.items.map((r) => r.id),
      ),
      ctx.ops.call<{ currency: string | null }>("order.settings.get", {}),
      ctx.ops.call<{ items: { id: string; name: string; state: string }[] }>("location.list", {}),
      ctx.ops.call<ListShape>("record.list", {
        object: "bookings.roombooking",
        filter: {
          and: [
            { field: "state", op: "in", value: ["booked", "attended"] },
            { field: "startsAt", op: "gte", value: new Date(now).toISOString() },
            { field: "startsAt", op: "lt", value: new Date(now + 7 * 86_400_000).toISOString() },
          ],
        },
        limit: 200,
      }),
    ]);
    const places = open.items.filter((l) => l.state === "open");
    const several = places.length > 1;
    return {
      currency: settings.currency,
      locations: several ? places.map(({ id: at, name }) => ({ id: at, name })) : [],
      rooms: found.items.map((r) => {
        const v = r.values;
        const own = lengths.get(r.id) ?? [];
        const facts = roomFacts(r);
        const byTime = new Map<string, z.infer<typeof setTime>>();
        for (const l of own) {
          for (const t of l.times) {
            const key = `${t.weekdays.join()} ${t.from} ${t.until}`;
            const row = byTime.get(key) ?? {
              weekdays: WEEKDAYS.filter((d) => t.weekdays.includes(d)),
              from: timeOf(t.from),
              until: timeOf(t.until),
              prices: [],
            };
            row.prices.push({ minutes: l.minutes, price: t.price, otherPrice: t.otherPrice });
            byTime.set(key, row);
          }
        }
        return {
          id: r.id,
          location: several ? text(v.location) : null,
          name: facts.name,
          about: facts.about,
          photo: facts.photo,
          bookable: flag(v.bookable),
          byPlace: facts.byPlace,
          most: facts.most ?? 2,
          hours: (text(v.hours) ?? "business") as "business" | "staffed" | "own",
          step: (num(v.step) ?? 30) as 15 | 30 | 60,
          keepFree: num(v.keepFree) ?? 0,
          aheadDays: num(v.aheadDays) ?? 14,
          mostDay: num(v.mostDay),
          mostWeek: num(v.mostWeek),
          backToBack: flag(v.backToBack),
          changeMinutes: num(v.changeMinutes) ?? 240,
          payThere: v.payThere !== false,
          agesFrom: num(v.agesFrom),
          agesTo: num(v.agesTo),
          agesIn: facts.ages.in,
          adultUnder: num(v.adultUnder),
          adultMost: num(v.adultMost),
          adultPlace: text(v.adultPlace) as "stays" | "place" | null,
          bookingTick: text(v.bookingTick),
          needs: needsIn(v.needs),
          exclusive: flag(v.exclusive),
          lengths: own.map((l) => ({
            id: l.id,
            minutes: l.minutes,
            price: l.price,
            otherPrice: l.otherPrice,
            extraPrice: l.extraPrice,
          })),
          times: [...byTime.values()].sort((a, b) => a.from.localeCompare(b.from)),
          soon: booked.items.filter((b) => text(b.values.room) === r.id).length,
        };
      }),
    };
  },
});

/** Two people's bookings already in the way of a change, in words. */
function inTheWay(error: unknown): never {
  const rule = detailsOf(error).rule;
  if (rule === "room_full") {
    throw new OpsCallError(
      "conflict",
      "More people than that are booked at the same time already. Move or cancel some first.",
      { reason: "booked" },
    );
  }
  if (rule === "room_taken") {
    throw new OpsCallError(
      "conflict",
      "Two things still to come are in the room at the same time, or too close together for " +
        "this. Move one of them first.",
      { reason: "booked" },
    );
  }
  throw error;
}

async function savePrices(
  ctx: Ctx,
  name: string,
  lengths: { id: string; minutes: number }[],
  times: z.infer<typeof setTime>[],
) {
  const wanted = times.flatMap((t) =>
    t.prices.flatMap((p) => {
      const length = lengths.find((l) => l.minutes === p.minutes);
      if (!length || (p.price === null && p.otherPrice === null)) return [];
      return [
        {
          length: length.id,
          title: `${name}, ${length.minutes} min, ${t.from} to ${t.until}`,
          weekdays: WEEKDAYS.filter((d) => t.weekdays.includes(d)),
          fromMinute: minuteOf(t.from),
          untilMinute: minuteOf(t.until),
          price: p.price,
          otherPrice: p.otherPrice,
        },
      ];
    }),
  );
  const keyOf = (v: Record<string, unknown>) => {
    const days = Array.isArray(v.weekdays) ? v.weekdays : [];
    return [v.length, WEEKDAYS.filter((d) => days.includes(d)), v.fromMinute, v.untilMinute].join(
      " ",
    );
  };
  const had = await allWith(
    ctx,
    "record.list",
    ROOM_PRICE,
    "length",
    lengths.map((l) => l.id),
  );
  const kept = new Set<string>();
  for (const values of wanted) {
    const same = had.find((h) => keyOf(h.values) === keyOf(values) && !kept.has(h.id));
    if (same) {
      kept.add(same.id);
      await ctx.ops.call("record.update", { object: ROOM_PRICE, id: same.id, values });
    } else {
      await ctx.ops.call("record.create", { object: ROOM_PRICE, values });
    }
  }
  for (const gone of had.filter((h) => !kept.has(h.id))) {
    await ctx.ops.call("record.delete", { object: ROOM_PRICE, id: gone.id });
  }
}

export const roomSave = defineTool({
  description:
    "Save a room from its set-up screen, or make a new one (no roomId): its name and words, " +
    "whether {term:customers} book it, whole or by the place, for how many, when it is open, " +
    "its lengths and prices, its limits, its ages, what somebody needs first, and until when a booking is free to change. " +
    "What is booked already keeps its time and price. Refused when what is booked already does " +
    "not fit the change. A person at the screen only: prices and booking rules are never set by " +
    "the assistant or other code.",
  input: z.object({
    roomId: id.optional(),
    location: id
      .nullable()
      .default(null)
      .describe("Where it is; left out, as it is, or the only location there is"),
    ...settings,
    needs: needsSchema
      .nullable()
      .optional()
      .describe("A level or a skill somebody has first; null: nothing; left out, as it is"),
    photo: z.string().max(200).nullable().optional().describe("A media id; left out, as it is"),
    lengths: z
      .array(setLength)
      .max(8)
      .refine((all) => new Set(all.map((l) => l.minutes)).size === all.length, {
        message: "Two of them are the same length. Change one.",
      }),
    times: z.array(setTime).max(12).default([]),
  }),
  output: z.object({
    result: z.literal("saved"),
    roomId: z.string(),
    bookable: z.boolean(),
    lengthIds: z.array(z.string()).describe("Each length's id, in the order given"),
  }),
  risk: "write",
  humanOnly: true,
  permission: TIMETABLE,
  async handler(input, ctx) {
    const { roomId: given, lengths, times, photo, needs, bookable, location, ...rest } = input;
    if (bookable && !lengths.length) {
      throw new OpsCallError("invalid_input", "Add how long it can be booked for first.", {
        field: "lengths",
      });
    }
    if (rest.agesFrom !== null && rest.agesTo !== null && rest.agesFrom > rest.agesTo) {
      throw new OpsCallError("invalid_input", "The youngest is older than the oldest.", {
        field: "agesFrom",
      });
    }
    rest.bookingTick ||= null;
    const values = {
      ...rest,
      ...(location === null ? {} : { location }),
      ...(photo === undefined ? {} : { photo }),
      ...(needs === undefined ? {} : { needs: needsStored(needs) }),
    };
    let roomId = given;
    try {
      // A new one is closed to {term:customers} until everything below is saved, so nobody books
      // one half set up. One they book already stays open, its rules changed at once.
      if (roomId) {
        await ctx.ops.call("record.update", {
          object: ROOM,
          id: roomId,
          values: { ...values, ...(bookable ? {} : { bookable: false }) },
        });
      } else {
        roomId = (
          await ctx.ops.call<RecordShape>("record.create", {
            object: ROOM,
            values: { ...values, bookable: false },
          })
        ).id;
        // One made with a field left empty starts with its default; here empty is the answer.
        const empty = Object.entries(values).filter(([, value]) => value === null);
        if (empty.length) {
          await ctx.ops.call("record.update", {
            object: ROOM,
            id: roomId,
            values: Object.fromEntries(empty),
          });
        }
      }
    } catch (error) {
      return inTheWay(error);
    }
    const had = await allWith(ctx, "record.list", ROOM_LENGTH, "room", [roomId]);
    const saved: { id: string; minutes: number }[] = [];
    for (const { id: lengthId, ...of } of lengths) {
      const own = had.find((h) => h.id === lengthId);
      // One booked for its old length keeps its times, so a length changed is one taken away and
      // another made: what is booked never says a length it does not have.
      if (own && num(own.values.minutes) === of.minutes) {
        await ctx.ops.call("record.update", { object: ROOM_LENGTH, id: own.id, values: of });
        saved.push({ id: own.id, minutes: of.minutes });
      } else {
        const made = await ctx.ops.call<RecordShape>("record.create", {
          object: ROOM_LENGTH,
          values: { ...of, room: roomId, title: `${input.name}, ${of.minutes} min` },
        });
        saved.push({ id: made.id, minutes: of.minutes });
      }
    }
    await savePrices(ctx, input.name, saved, times);
    for (const gone of had.filter((h) => !saved.some((s) => s.id === h.id))) {
      for (const p of await allWith(ctx, "record.list", ROOM_PRICE, "length", [gone.id])) {
        await ctx.ops.call("record.delete", { object: ROOM_PRICE, id: p.id });
      }
      await ctx.ops.call("record.delete", { object: ROOM_LENGTH, id: gone.id });
    }
    if (bookable) {
      try {
        await ctx.ops.call("record.update", {
          object: ROOM,
          id: roomId,
          values: { bookable: true },
        });
      } catch (error) {
        return inTheWay(error);
      }
    }
    return {
      result: "saved" as const,
      roomId,
      bookable,
      lengthIds: saved.map((s) => s.id),
    };
  },
});

/** The set-up screen's tools, as the pack registers them. */
export const roomSetupTools = { roomSetup, roomSave };

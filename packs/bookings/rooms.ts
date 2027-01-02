// Rooms a member books (stage 158; ADRs 2180 to 2183): the tools behind the phone's and the
// website's screens. They become operations x.bookings.<tool>, as those in tools.ts do. Every rule is
// the host's (room-objects.ts): what is free, how many fit, how far ahead and how often, the ages,
// which plan includes it and until when it can be changed. What these add is the price: a length has
// one for members and one for everyone else, more for each extra person, and others at chosen times.
// They work it out, show it, and write it on the booking. Paid for in the app (stage 171), the
// host holds the room and starts the order at that price (`holdToPay`); no money moves here.
import {
  ADULT_REFUSALS,
  AGE_RULES,
  adultRefusal,
  adultRefusalOf,
  adultValues,
  agesRefusal,
  agesRefusalOf,
  defineTool,
  heldFields,
  holdToPay,
  needsRefusal,
  needsRefusalOf,
  OpsCallError,
  payNowInput,
  z,
} from "@composable-os/sdk";
import { gearIn, gearValues } from "./gear-said.ts";
import { needsLine, needsLines } from "./needs.ts";
import {
  allWith,
  type Ctx,
  DAY,
  dateOf,
  id,
  instant,
  type ListShape,
  LOOK_DAYS,
  listWith,
  MINUTE,
  minutesOf,
  money,
  type OptionsShape,
  type RecordShape,
  ROOM,
} from "./one-to-ones.ts";
import {
  byIds,
  detailsOf,
  familyOf,
  flag,
  localOf,
  locationsOf,
  num,
  personRuleOf,
  placeIn,
  text,
} from "./tools.ts";
import { adultOn, adultShown, guestsIn, guestsLosing, withInput, withOf } from "./with-adult.ts";

export const ROOM_BOOKING = "bookings.roombooking";
export const ROOM_LENGTH = "bookings.roomlength";
export const ROOM_PRICE = "bookings.roomprice";
const MEMBERSHIP = "memberships.membership";

type Reads = "public.list" | "record.list";

// --- What it costs ---------------------------------------------------------------------------------

/** A length's price at chosen times, as the record says it. */
interface PriceAt {
  weekdays: string[];
  from: number;
  until: number;
  price: number | null;
  otherPrice: number | null;
}
export interface RoomLength {
  id: string;
  minutes: number;
  price: number | null;
  otherPrice: number | null;
  extraPrice: number | null;
  /** What its prices are in, as a customer's read says it; staff ask the order settings. */
  currency: string | null;
  times: PriceAt[];
}

/** The prices are on the lengths, so their currency is too: the room has no price of its own. */
const currencyOfLengths = (lengths: readonly RoomLength[]) => lengths[0]?.currency ?? null;

const WEEK = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

/** Whether a start on `weekday` at `minute` is one of these times, those past midnight included. */
function covers(at: PriceAt, weekday: string, minute: number): boolean {
  const on = (day: string) => at.weekdays.length === 0 || at.weekdays.includes(day);
  if (at.from < at.until) return on(weekday) && minute >= at.from && minute < at.until;
  // Past midnight: the evening of its own day, or the early hours of the day after.
  const before = WEEK[(WEEK.indexOf(weekday) + 6) % 7] as string;
  return (on(weekday) && minute >= at.from) || (on(before) && minute < at.until);
}

/** What a length costs one person starting then: the lowest that covers it, else its own. */
export function priceAt(length: RoomLength, startsAt: string, zone: string, member: boolean) {
  const { weekday, time } = localOf(startsAt, zone);
  const [h = 0, m = 0] = time.split(":").map(Number);
  const own = member ? length.price : length.otherPrice;
  const at = length.times
    .filter((t) => covers(t, weekday, h * 60 + m))
    .map((t) => (member ? t.price : t.otherPrice))
    .filter((p): p is number => p !== null);
  return at.length ? Math.min(...at) : own;
}

/** What the people after the first add: the extra price, or for a place of their own its price. */
export function extrasFor(
  length: RoomLength,
  people: number,
  shared: boolean,
  one: number | null,
): number {
  const each = length.extraPrice ?? (shared ? (one ?? length.price ?? length.otherPrice ?? 0) : 0);
  return Math.round(each * Math.max(people - 1, 0) * 100) / 100;
}

/** The whole price of one booking paid for on its own; null when it is not sold to them. */
export function costOfRoom(
  length: RoomLength,
  at: { startsAt: string; zone: string; people: number; shared: boolean; member: boolean },
): number | null {
  const one = priceAt(length, at.startsAt, at.zone, at.member);
  if (one === null) return null;
  return Math.round((one + extrasFor(length, at.people, at.shared, one)) * 100) / 100;
}

/** The lengths of these rooms, shortest first, each with its prices at chosen times. */
export async function lengthsOfRooms(
  ctx: Ctx,
  operation: Reads,
  roomIds: readonly string[],
): Promise<Map<string, RoomLength[]>> {
  const lengths = await listWith(ctx, operation, ROOM_LENGTH, "room", roomIds);
  const prices = await allWith(
    ctx,
    operation,
    ROOM_PRICE,
    "length",
    lengths.items.map((l) => l.id),
  );
  const out = new Map<string, RoomLength[]>();
  for (const l of lengths.items) {
    const roomId = text(l.values.room) ?? "";
    out.set(
      roomId,
      [
        ...(out.get(roomId) ?? []),
        {
          id: l.id,
          currency: lengths.currency ?? null,
          minutes: num(l.values.minutes) ?? 0,
          price: num(l.values.price),
          otherPrice: num(l.values.otherPrice),
          extraPrice: num(l.values.extraPrice),
          times: prices
            .filter((p) => text(p.values.length) === l.id)
            .map((p) => ({
              weekdays: Array.isArray(p.values.weekdays) ? p.values.weekdays.map(String) : [],
              from: num(p.values.fromMinute) ?? 0,
              until: num(p.values.untilMinute) ?? 1_440,
              price: num(p.values.price),
              otherPrice: num(p.values.otherPrice),
            })),
        },
      ].sort((a, b) => a.minutes - b.minutes),
    );
  }
  return out;
}

/** What someone holds for a room at a time: whether they are a member, and what includes it. */
export async function heldFor(
  ctx: Ctx,
  roomId: string,
  startsAt: string,
  personId: string | undefined,
) {
  const options = await ctx.ops.call<OptionsShape>("allowance.options", {
    object: ROOM_BOOKING,
    values: { room: roomId, startsAt },
    ...(personId ? { personId } : {}),
  });
  // Someone whose membership is over, on hold or not started yet pays as anyone else does.
  const live = options.items.filter(
    (o) => !["not_live", "paused", "not_yet_valid", "ended"].includes(o.reason ?? ""),
  );
  return {
    // The members' price is a membership's; a pass that covers the room pays for it outright.
    member: live.some((o) => o.object === MEMBERSHIP),
    /** The memberships and passes that cover it, and those that have none left then. */
    includes: live.filter((o) => o.reason === null),
    usedUp: live.filter((o) => o.reason === "no_uses_left"),
  };
}

// --- What is offered -------------------------------------------------------------------------------

export interface RoomFreeShape {
  zone: string;
  times: { startsAt: string; endsAt: string; left: number | null; passes: string | null }[];
}

const currency = z
  .string()
  .nullable()
  .describe("The currency prices are in (ISO 4217); null until the business has set it");
const picture = z
  .object({ media: z.string() })
  .passthrough()
  .nullable()
  .describe("Its photo, as the host gives it");
const personIn = id.optional().describe("A child of theirs (see family); left out, themselves");
const peopleIn = z
  .number()
  .int()
  .min(1)
  .max(1_000)
  .default(1)
  .describe("How many come, them included");

const lengthOut = z.object({
  id: z.string().describe("Pass it as lengthId"),
  minutes: z.number(),
});
const agesOut = z.object({
  from: z.number().nullable(),
  to: z.number().nullable(),
  in: z.enum(["years", "months"]),
});

export const somewhere = z
  .object({ id: z.string(), name: z.string().nullable() })
  .nullable()
  .describe("Where it is; null while there is one location");

const roomOut = z.object({
  id: z.string(),
  name: z.string(),
  about: z.string().nullable(),
  location: somewhere,
  photo: picture,
  byPlace: z.boolean().describe("Shared with others, by the place; false: theirs alone"),
  most: z.number().nullable().describe("The most people: in it at once, or in one booking"),
  ages: agesOut,
  lengths: z.array(lengthOut).describe("Shortest first"),
  included: z.boolean().describe("A plan of theirs includes it"),
  from: money.describe("The lowest it costs them for one person; null: not sold to them"),
  next: z.string().nullable().describe("The next time they can start; null: none soon"),
  needs: needsLine,
});

/** A room as its own record says it. */
export const roomFacts = (r: RecordShape) => ({
  id: r.id,
  name: text(r.values.name) ?? "",
  about: text(r.values.about),
  photo: (r.values.photo as z.infer<typeof picture> | undefined) ?? null,
  byPlace: flag(r.values.byPlace),
  most: num(r.values.most),
  ages: {
    from: num(r.values.agesFrom),
    to: num(r.values.agesTo),
    in: text(r.values.agesIn) === "months" ? ("months" as const) : ("years" as const),
  },
});

const signedIn = (ctx: Ctx) => ctx.caller?.kind === "customer";

/** What the room's shortest length costs them at its lowest, at any time. */
const lowest = (lengths: RoomLength[], member: boolean): number | null => {
  const all = lengths.flatMap((l) => [
    member ? l.price : l.otherPrice,
    ...l.times.map((t) => (member ? t.price : t.otherPrice)),
  ]);
  const prices = all.filter((p): p is number => p !== null);
  return prices.length ? Math.min(...prices) : null;
};

export const rooms = defineTool({
  description:
    "The rooms a {term:customer} can book for themselves (a sauna, a recovery room, a studio, a " +
    "court): each with its words, photo, how many it fits, whether it is theirs alone or shared " +
    "by the place, its lengths, whether a plan of theirs includes it, else what it costs from, " +
    "and the next time it is free. Only those a person has opened to {term:customers}. Every " +
    "free time is roomTimes. Read-only.",
  input: z.object({ personId: personIn }),
  output: z.object({ currency, timeZone: z.string().nullable(), rooms: z.array(roomOut) }),
  risk: "read",
  audiences: ["customer", "public"],
  async handler(input, ctx) {
    const found = await ctx.ops.call<ListShape>("public.list", {
      object: ROOM,
      filter: { field: "bookable", op: "eq", value: true },
      sort: { field: "name", direction: "asc" },
      limit: 50,
    });
    const lengths = await lengthsOfRooms(
      ctx,
      "public.list",
      found.items.map((r) => r.id),
    );
    const needs = await needsLines(
      ctx,
      ROOM,
      new Map(found.items.map((r) => [r.id, r.values])),
      async () => (signedIn(ctx) ? (input.personId ?? (await familyOf(ctx)).self.personId) : null),
    );
    const locations = await locationsOf(ctx, "public.list", found.items);
    const now = Date.now();
    let timeZone: string | null = null;
    const out = await Promise.all(
      found.items
        .filter((r) => lengths.get(r.id)?.length)
        .map(async (r) => {
          const own = lengths.get(r.id) as RoomLength[];
          const [free, held] = await Promise.all([
            ctx.ops.call<RoomFreeShape>("rooms.free", {
              object: ROOM_BOOKING,
              roomId: r.id,
              length: own[0]?.id,
              ...(input.personId ? { client: input.personId } : {}),
              from: new Date(now).toISOString(),
              to: new Date(now + 14 * DAY).toISOString(),
              most: 100,
            }),
            signedIn(ctx)
              ? heldFor(ctx, r.id, new Date(now).toISOString(), input.personId)
              : { member: false, includes: [], usedUp: [] },
          ]);
          timeZone = free.zone;
          return {
            ...roomFacts(r),
            location: placeIn(locations, r.values.location),
            needs: needs.get(r.id) ?? null,
            lengths: own.map((l) => ({ id: l.id, minutes: l.minutes })),
            included: held.includes.length > 0,
            from: lowest(own, held.member),
            next: free.times.find((t) => t.passes === null)?.startsAt ?? null,
          };
        }),
    );
    return { currency: currencyOfLengths([...lengths.values()].flat()), timeZone, rooms: out };
  },
});

// --- Free times ------------------------------------------------------------------------------------

export const roomTime = z.object({
  startsAt: z.string(),
  endsAt: z.string(),
  left: z.number().nullable().describe("Places left then, when it is shared by the place"),
  price: money.describe("What it costs them paid for on its own then; null: not sold to them"),
  passes: z
    .enum(["overlap", "in_row", "in_day", "in_week"])
    .nullable()
    .describe(
      "The limit they would pass, so it cannot be booked: they have a room at that time already " +
        "(overlap), two in a row, or the most in a day or a week",
    ),
});
type RoomTime = z.infer<typeof roomTime>;

/** A room open to customers, with its lengths; not found when it is not. */
async function openRoom(ctx: Ctx, roomId: string) {
  const [room, lengths] = await Promise.all([
    ctx.ops.call<RecordShape>("public.get", {
      object: ROOM,
      id: roomId,
    }),
    lengthsOfRooms(ctx, "public.list", [roomId]),
  ]);
  const own = lengths.get(roomId) ?? [];
  if (!flag(room.values.bookable) || !own.length) {
    throw new OpsCallError("not_found", "No such room.", { object: ROOM });
  }
  return { room, lengths: own };
}

const lengthOf = (lengths: RoomLength[], lengthId: string | undefined) => {
  const found = lengthId ? lengths.find((l) => l.id === lengthId) : lengths[0];
  if (!found) throw new OpsCallError("not_found", "No such length.", { object: ROOM_LENGTH });
  return found;
};

export const roomTimes = defineTool({
  description:
    "When a room can be booked: its free start times for the next 28 days (or from a time), by " +
    "day in the business's time zone, for a length and so many people, each with what it costs " +
    "and, when it is shared, the places left. The host works them out from the room's hours, " +
    "closed days and everything else in it, the minutes kept free after a booking included. A " +
    "time that would pass one of the room's limits is given with passes, so they can be told " +
    "why. Days without a time are left out. Read-only.",
  input: z.object({
    roomId: id,
    lengthId: id.optional().describe("One of the room's lengths; left out, its shortest"),
    people: peopleIn,
    from: instant.optional().describe("From this time (ISO 8601). Default: now"),
    personId: personIn,
    roomBookingId: id
      .optional()
      .describe("One of theirs being moved: times as long as it is, for the people it is for"),
  }),
  output: z.object({
    timeZone: z.string(),
    currency,
    room: roomOut.omit({ needs: true, next: true, from: true, lengths: true }).extend({
      lengths: z.array(
        lengthOut.extend({
          extra: money.describe("What each person after the first adds; null for nothing said"),
        }),
      ),
      payThere: z.boolean().describe("Can be booked now and paid for at the business"),
      changeMinutes: z.number().describe("Free to cancel or move until this long before"),
    }),
    days: z.array(z.object({ date: z.string(), times: z.array(roomTime) })),
  }),
  risk: "read",
  audiences: ["customer", "public"],
  async handler(input, ctx) {
    const { room, lengths } = await openRoom(ctx, input.roomId);
    const moving = input.roomBookingId
      ? await ctx.ops.call<RecordShape>("my.get", {
          object: ROOM_BOOKING,
          id: input.roomBookingId,
        })
      : null;
    // One whose length is gone since is priced as the one nearest to it is not: it keeps its price.
    const length = moving
      ? (lengths.find((l) => l.id === text(moving.values.length)) ?? null)
      : lengthOf(lengths, input.lengthId);
    const people = moving ? (num(moving.values.people) ?? 1) : input.people;
    const from = input.from ? Date.parse(input.from) : Date.now();
    const personId = moving ? (text(moving.values.person) ?? undefined) : input.personId;
    const facts = roomFacts(room);
    const [free, held] = await Promise.all([
      ctx.ops.call<RoomFreeShape>("rooms.free", {
        object: ROOM_BOOKING,
        roomId: input.roomId,
        ...(moving ? { moving: moving.id } : { length: (length as RoomLength).id }),
        people,
        ...(personId ? { client: personId } : {}),
        from: new Date(from).toISOString(),
        to: new Date(from + LOOK_DAYS * DAY).toISOString(),
      }),
      signedIn(ctx)
        ? heldFor(ctx, input.roomId, new Date(from).toISOString(), personId)
        : { member: false, includes: [], usedUp: [] },
    ]);
    const days = new Map<string, RoomTime[]>();
    for (const t of free.times) {
      const date = dateOf(t.startsAt, free.zone);
      const price = length
        ? costOfRoom(length, {
            startsAt: t.startsAt,
            zone: free.zone,
            people,
            shared: facts.byPlace,
            member: held.member,
          })
        : num(moving?.values.amount);
      days.set(date, [
        ...(days.get(date) ?? []),
        {
          startsAt: t.startsAt,
          endsAt: t.endsAt,
          left: t.left,
          price,
          passes: t.passes as RoomTime["passes"],
        },
      ]);
    }
    return {
      timeZone: free.zone,
      currency: currencyOfLengths(lengths),
      room: {
        ...facts,
        location: placeIn(await locationsOf(ctx, "public.list", [room]), room.values.location),
        included: held.includes.length > 0,
        lengths: lengths.map((l) => ({
          id: l.id,
          minutes: l.minutes,
          extra: l.extraPrice ?? (facts.byPlace ? (held.member ? l.price : l.otherPrice) : null),
        })),
        payThere: flag(room.values.payThere),
        changeMinutes: num(room.values.changeMinutes) ?? 0,
      },
      days: [...days].map(([date, times]) => ({ date, times })),
    };
  },
});

// --- Refusals --------------------------------------------------------------------------------------

export const roomRefused = z.object({
  result: z.literal("refused"),
  reason: z
    .enum([
      "taken",
      "too_many_people",
      "too_far_ahead",
      "overlap",
      "in_row",
      "in_day",
      "in_week",
      ...AGE_RULES,
      ...ADULT_REFUSALS,
      "needs",
      "on_hold",
      "limited",
      "gear",
      "nothing_pays",
      "price_changed",
      "being_paid",
      "too_late",
      "not_booked",
      "same_time",
      "not_found",
      "changed",
      "other",
    ])
    .describe(
      "gear: the room needs something they have not said how they have (see whatToBring): ask " +
        "again with gear. taken: the room is not free then, `times` are what is left that day. overlap, in_row, " +
        "in_day, in_week: a limit of the room's on one person. ages: they are too young or too " +
        "old for it. birth_date_needed: it has ages and no date of birth is held; the customer " +
        "gives it once (see ages), then tries again. adult_needed: an adult must be with them (see " +
        "adult); ask who, then book with adult, and with both of them in `people` where the adult " +
        "needs a place (adult_place). adult_full, adult_is_child: choose another adult. " +
        "tick_needed: the business's words (adult.tick) are ticked first. needs: they need a level or a skill first (see needs). " +
        "on_hold, limited: their bookings are on hold, or it is " +
        "outside what they can book, as `message` says; staff may let them past these, the " +
        "ages and what it needs by naming `code` in anyway.rules. nothing_pays: no plan of theirs includes it then and it " +
        "cannot be paid for (detail says why). being_paid: a payment in the app is " +
        "going through, for this one or another of theirs. too_late: past when it can be cancelled or moved. " +
        "other: another of the business's rules, in `code` and `message` as the host gave them.",
    ),
  message: z.string().describe("What to do next, in words the person can be shown"),
  code: z.string().nullable().describe("The host's own code for the rule"),
  detail: z.string().nullable(),
  times: z.array(roomTime).describe("With taken: the times left that day"),
  ages: agesRefusal.optional(),
  adult: adultRefusal.optional(),
  needs: needsRefusal.optional(),
});
export type RoomRefused = z.infer<typeof roomRefused>;

export const noRoom = (
  reason: RoomRefused["reason"],
  message: string,
  extra: { code?: string | null; detail?: string | null; times?: RoomTime[] } = {},
): RoomRefused => ({
  result: "refused",
  reason,
  message,
  code: extra.code ?? null,
  detail: extra.detail ?? null,
  times: extra.times ?? [],
});

const TAKEN = new Set(["not_free_time", "room_taken", "room_full", "double_booked"]);

/** A time of day as it is read out: "5:00 pm". */
export const clockAt = (at: string, zone: string) =>
  new Intl.DateTimeFormat("en-AU", { timeZone: zone, hour: "numeric", minute: "2-digit" })
    .format(new Date(at))
    .replace(/\u202f/g, " ")
    .toLowerCase();

const times = (n: number) => (n === 1 ? "once" : n === 2 ? "twice" : `${n} times`);

/** A host refusal as the person can be told it; anything that is not one is thrown. */
export function roomRefusalOf(
  error: unknown,
  what: "book" | "move" | "cancel",
  /** The booking being changed, for the words of one that is too late. */
  own?: { startsAt: string | null; zone: string | null },
): RoomRefused {
  if (!(error instanceof OpsCallError)) throw error;
  const details = detailsOf(error);
  const code = typeof details.rule === "string" ? details.rule : null;
  const most = num(details.most) ?? 1;
  // What must be agreed first goes back as it is, for the app to show (stage 44, ADR 0644).
  if (code === "agreements_due" || code === "agreements_changed") throw error;
  // A parent or guardian signs first (ADR 2232): back as it is too, and their screen answers it.
  if (code === "guardian_signs") throw error;
  // About the person, not the time: a booking being moved is not touched by it, and they are told so.
  const stays = what === "move" ? " This booking stays as it is." : "";
  const aged = agesRefusalOf(error);
  if (aged) return { ...noRoom(aged.reason, `${aged.message}${stays}`, { code }), ages: aged.ages };
  const adult = adultRefusalOf(error);
  if (adult) {
    return { ...noRoom(adult.reason, `${adult.message}${stays}`, { code }), adult: adult.adult };
  }
  const needs = needsRefusalOf(error);
  if (needs) {
    return { ...noRoom(needs.reason, `${needs.message}${stays}`, { code }), needs: needs.needs };
  }
  const stopped = personRuleOf(error);
  if (stopped) return noRoom(stopped.reason, `${stopped.message}${stays}`, { code });
  if (error.code === "not_found") {
    return details.object === "person"
      ? noRoom("not_found", "You cannot book for that person.", { code })
      : noRoom("not_found", "That is not there any more. Go back and look again.", { code });
  }
  if (code === "gear") return noRoom("gear", error.message, { code });
  if (code && TAKEN.has(code)) {
    return noRoom("taken", "That time has just been taken. Pick another.", { code });
  }
  if (code === "too_many_people") return noRoom("too_many_people", `It fits ${most}.`, { code });
  if (code === "too_far_ahead") {
    const ahead = num(details.ahead) ?? 0;
    return noRoom(
      "too_far_ahead",
      ahead === 0
        ? "It can only be booked for today."
        : `It can be booked up to ${ahead === 1 ? "1 day" : `${ahead} days`} ahead. Pick a closer day.`,
      { code },
    );
  }
  if (code === "limit_overlap") {
    return noRoom("overlap", "You have a room booked at that time already. Pick another.", {
      code,
    });
  }
  if (code === "limit_in_row") {
    return noRoom("in_row", "You cannot book two times in a row. Pick another.", { code });
  }
  if (code === "limit_in_day") {
    return noRoom("in_day", `It can be booked ${times(most)} a day. Pick another day.`, { code });
  }
  if (code === "limit_in_week") {
    return noRoom("in_week", `It can be booked ${times(most)} a week. Pick another week.`, {
      code,
    });
  }
  if (code === "state_window_closed" || code === "state_window_unknown") {
    const starts = own?.startsAt ? clockAt(own.startsAt, own.zone ?? "UTC") : null;
    const say = what === "move" ? "Too late to move" : "Too late to cancel";
    if (own?.startsAt && Date.parse(own.startsAt) <= Date.now()) {
      return noRoom("too_late", `${say}: it has started.`, { code });
    }
    return noRoom(
      "too_late",
      starts ? `${say}: it starts at ${starts}. You can still come.` : `${say}.`,
      { code },
    );
  }
  if (code === "allowance") {
    const detail = text(details.reason);
    return noRoom(
      "nothing_pays",
      detail === "not_owed"
        ? "It cannot be paid for when you come. Ask at the desk."
        : detail === "no_uses_left"
          ? "You have used all the room bookings in your plan for that week."
          : "Your plan does not include this room.",
      { code, detail },
    );
  }
  if (code === "being_paid") return noRoom("being_paid", error.message, { code });
  if (details.reason === "payments_not_connected") {
    return noRoom("nothing_pays", "Card payments are not set up here yet. Ask at the desk.", {
      code: "payments_not_connected",
    });
  }
  if (code === "state_final" || (!code && error.code === "conflict")) {
    return noRoom("changed", "It has changed since you opened it. Go back and look again.", {
      code,
    });
  }
  // A rule these screens do not know: the host's own words, which say what to do next.
  if (error.code === "conflict" || error.code === "invalid_input" || error.code === "forbidden") {
    return noRoom("other", error.message, { code, detail: text(details.reason) });
  }
  throw error;
}

/** What is asked for: the room, how long, for how many and whose. */
interface Ask {
  roomId: string;
  length: RoomLength | null;
  people: number;
  shared: boolean;
  personId: string | undefined;
  moving?: string;
}

/** The free times on the local day of `startsAt`, or only that one with `only`. */
async function freeNear(ctx: Ctx, ask: Ask, startsAt: string, only = false) {
  const at = Date.parse(startsAt);
  const free = await ctx.ops.call<RoomFreeShape>("rooms.free", {
    object: ROOM_BOOKING,
    roomId: ask.roomId,
    ...(ask.moving ? { moving: ask.moving } : { length: ask.length?.id }),
    people: ask.people,
    ...(ask.personId ? { client: ask.personId } : {}),
    from: new Date(only ? at : Math.max(at - DAY, Date.now())).toISOString(),
    to: new Date(only ? at + MINUTE : at + DAY).toISOString(),
  });
  const day = dateOf(startsAt, free.zone);
  return {
    zone: free.zone,
    times: free.times.filter((t) => dateOf(t.startsAt, free.zone) === day),
  };
}

/** The times left that day, for someone who has just missed one. */
async function leftThatDay(
  ctx: Ctx,
  ask: Ask | null,
  startsAt: string,
  member: boolean,
): Promise<RoomTime[]> {
  if (!ask) return [];
  const free = await freeNear(ctx, ask, startsAt).catch(() => null);
  return (free?.times ?? []).map((t) => ({
    startsAt: t.startsAt,
    endsAt: t.endsAt,
    left: t.left,
    price: ask.length
      ? costOfRoom(ask.length, {
          startsAt: t.startsAt,
          zone: free?.zone ?? "UTC",
          people: ask.people,
          shared: ask.shared,
          member,
        })
      : null,
    passes: t.passes as RoomTime["passes"],
  }));
}

/** Until when a booking starting then is free to change, or null when that has passed. */
export const freeUntilOf = (startsAt: string, changeMinutes: number): string | null => {
  const until = Date.parse(startsAt) - changeMinutes * MINUTE;
  return until > Date.now() ? new Date(until).toISOString() : null;
};

// --- Check and book --------------------------------------------------------------------------------

export const roomCheck = defineTool({
  description:
    "What a {term:customer} is shown before they book a room: which membership of theirs includes " +
    "it, with how many room bookings are left on it that week now and after, what the extra " +
    "people add, or what it costs paid for on its own and whether that can be at the business, " +
    "and until when it can be cancelled or moved. Nothing is held: another person may still " +
    "take the time. Read-only.",
  input: z.object({
    roomId: id,
    lengthId: id.optional().describe("Left out, its shortest"),
    startsAt: instant,
    people: peopleIn,
    personId: personIn,
  }),
  output: z.union([
    z.object({
      result: z.literal("check"),
      startsAt: z.string(),
      endsAt: z.string(),
      timeZone: z.string(),
      holders: z.array(
        z.object({
          id: z.string().describe("Pass it as holderId"),
          title: z.string().nullable(),
          left: z.number().nullable().describe("Room bookings left that week; null is unlimited"),
          after: z.number().nullable().describe("Left once this is booked"),
        }),
      ),
      usedUp: z
        .string()
        .nullable()
        .describe("A membership that includes it and has none left that week"),
      extras: z.number().describe("With a membership: what the extra people add, paid there"),
      alone: money.describe("Paid for on its own, everyone included; null: not sold to them"),
      payThere: z.boolean().describe("What there is to pay can be paid at the business"),
      currency,
      freeUntil: z
        .string()
        .nullable()
        .describe("Until when it can be cancelled or moved; null: not at all"),
    }),
    roomRefused,
  ]),
  risk: "read",
  audiences: ["customer"],
  async handler(input, ctx) {
    try {
      const { room, lengths } = await openRoom(ctx, input.roomId);
      const length = lengthOf(lengths, input.lengthId);
      const { byPlace: shared, most } = roomFacts(room);
      if (most !== null && input.people > most) {
        return noRoom("too_many_people", `It fits ${most}.`);
      }
      const ask: Ask = {
        roomId: input.roomId,
        length,
        people: input.people,
        shared,
        personId: input.personId,
      };
      const starts = new Date(input.startsAt).toISOString();
      const [free, held] = await Promise.all([
        freeNear(ctx, ask, starts, true),
        heldFor(ctx, input.roomId, starts, input.personId),
      ]);
      const slot = free.times.find((t) => Date.parse(t.startsAt) === Date.parse(starts));
      if (!slot) {
        return noRoom("taken", "That time has just been taken. Pick another.", {
          times: await leftThatDay(ctx, ask, starts, held.member),
        });
      }
      const at = {
        startsAt: slot.startsAt,
        zone: free.zone,
        people: input.people,
        shared,
        member: held.member,
      };
      return {
        result: "check" as const,
        startsAt: slot.startsAt,
        endsAt: slot.endsAt,
        timeZone: free.zone,
        holders: held.includes.map((o) => ({
          id: o.id,
          title: o.title,
          left: o.left,
          after: o.left === null ? null : Math.max(o.left - o.uses, 0),
        })),
        usedUp: held.includes.length ? null : (held.usedUp[0]?.title ?? null),
        extras: extrasFor(
          length,
          input.people,
          shared,
          priceAt(length, slot.startsAt, free.zone, held.member),
        ),
        alone: costOfRoom(length, at),
        payThere: flag(room.values.payThere),
        currency: currencyOfLengths(lengths),
        freeUntil: freeUntilOf(slot.startsAt, num(room.values.changeMinutes) ?? 0),
      };
    } catch (error) {
      return roomRefusalOf(error, "book");
    }
  },
});

export const roomBooked = z.object({
  result: z.literal("booked"),
  roomBookingId: z.string(),
  room: z.string().nullable(),
  startsAt: z.string(),
  endsAt: z.string(),
  timeZone: z.string().nullable(),
  people: z.number(),
  owes: z.number().nullable().describe("What there is to pay at the business; null for nothing"),
  freeUntil: z.string().nullable().describe("Until when it can be cancelled or moved"),
  message: z.string(),
});

/** What is still to pay on a booking, or null. */
export const toPay = (v: Record<string, unknown>): number | null => {
  const amount = num(v.amount);
  return amount !== null && amount > 0 && !text(v.paidAt) ? amount : null;
};

export function bookedRoom(
  made: RecordShape,
  room: RecordShape | null,
  message: string,
): z.infer<typeof roomBooked> {
  const v = made.values;
  const startsAt = text(v.startsAt) ?? "";
  return {
    result: "booked",
    roomBookingId: made.id,
    room: text(room?.values.name),
    startsAt,
    endsAt: text(v.endsAt) ?? "",
    timeZone: text(v.timezone),
    people: num(v.people) ?? 1,
    owes: toPay(v),
    freeUntil: freeUntilOf(startsAt, num(room?.values.changeMinutes) ?? 0),
    message,
  };
}

const roomHeld = z.object({
  result: z.literal("pending"),
  roomBookingId: z.string(),
  ...heldFields,
});

const PRICE_CHANGED = "The price has changed. Check it and book again.";

export const bookRoom = defineTool({
  description:
    "Book a room for the signed-in {term:customer}, or a child the business linked to them " +
    "(personId): which, how long, when and for how many. A membership of theirs whose plan " +
    "includes it covers the first person (holderId, or the one the host picks), and any extra " +
    "people are paid for at the business; or, with payThere, all of it is, where the business " +
    "allows that. With payNow, in the phone app, what there is to pay is paid by card instead. " +
    "The host refuses a time that is taken or outside the room's hours, more " +
    "people than fit, too far ahead, too many in a day or a week, and an age it is not for, and " +
    "says what is left that day. Of two people booking the last place at once one gets it. No " +
    "money moves here.",
  input: z.object({
    roomId: id,
    lengthId: id.optional().describe("Left out, its shortest"),
    startsAt: instant,
    people: peopleIn,
    personId: personIn,
    holderId: id.optional().describe("A membership of theirs (roomCheck's holders)"),
    payThere: z.boolean().default(false).describe("Pay for all of it at the business"),
    payNow: payNowInput.describe(
      "Pay by card in the phone app: with holderId only what the extra people add, else all of " +
        "it. The room is held for a few minutes and booked once the payment has gone through. " +
        "Answers pending, with the order to pay",
    ),
    amount: z
      .number()
      .min(0)
      .optional()
      .describe("What they were told there is to pay; refused when it has changed"),
    ...withInput,
    gear: gearIn,
  }),
  output: z.union([roomBooked, roomHeld, roomRefused]),
  risk: "write",
  audiences: ["customer"],
  customerFields: { [ROOM_BOOKING]: ["owes", "amount"] },
  async handler(input, ctx) {
    let ask: Ask | null = null;
    let member = false;
    try {
      const { room, lengths } = await openRoom(ctx, input.roomId);
      const length = lengthOf(lengths, input.lengthId);
      const { byPlace: shared, name } = roomFacts(room);
      const starts = new Date(input.startsAt).toISOString();
      ask = {
        roomId: input.roomId,
        length,
        people: input.people,
        shared,
        personId: input.personId,
      };
      const [held, { zone }] = await Promise.all([
        heldFor(ctx, input.roomId, starts, input.personId),
        freeNear(ctx, ask, starts, true),
      ]);
      member = held.member;
      const at = { startsAt: starts, zone, people: input.people, shared, member };
      const alone = input.payThere || (input.payNow && !input.holderId);
      const amount = alone
        ? costOfRoom(length, at)
        : extrasFor(length, input.people, shared, priceAt(length, starts, zone, member));
      if (amount === null) {
        return noRoom("nothing_pays", "Your plan does not include this room. Ask at the desk.");
      }
      if (input.amount !== undefined && amount !== input.amount) {
        return noRoom("price_changed", PRICE_CHANGED);
      }
      const what = {
        room: input.roomId,
        length: length.id,
        startsAt: starts,
        endsAt: new Date(Date.parse(starts) + length.minutes * MINUTE).toISOString(),
        people: input.people,
        ...(input.holderId && !alone ? { holder: input.holderId } : {}),
        ...gearValues(input.gear),
        ...adultValues(input),
      };
      // Nothing to pay by card is booked as it is: a free room, or a plan that includes it.
      if (input.payNow && amount > 0) {
        const whose = input.personId ?? (await familyOf(ctx)).self.personId;
        const made = await holdToPay(ctx, {
          object: ROOM_BOOKING,
          values: what,
          price: amount,
          forPersonId: input.personId,
          instead: [{ field: "person", op: "eq", value: whose }],
        });
        return { ...made.said, roomBookingId: made.recordId };
      }
      if (amount > 0 && !flag(room.values.payThere)) {
        return noRoom("nothing_pays", "It cannot be paid for when you come. Ask at the desk.");
      }
      const made = await ctx.ops.call<RecordShape>("my.create", {
        object: ROOM_BOOKING,
        values: {
          ...what,
          ...(amount > 0 ? { amount } : {}),
          ...(alone ? { owes: true } : {}),
        },
        ...(input.personId ? { forPersonId: input.personId } : {}),
      });
      return bookedRoom(made, room, `Booked: ${name}.`);
    } catch (error) {
      const refusal = roomRefusalOf(error, "book");
      return refusal.reason === "taken"
        ? { ...refusal, times: await leftThatDay(ctx, ask, input.startsAt, member) }
        : refusal;
    }
  },
});

// --- Their own -------------------------------------------------------------------------------------

export const ROOM_STATES = [
  "pending",
  "booked",
  "attended",
  "cancelled",
  "cancelled_by_us",
  "moved",
  "expired",
] as const;

const mineOut = z.object({
  id: z.string(),
  personId: z.string().nullable(),
  state: z.enum(ROOM_STATES).nullable(),
  roomId: z.string().nullable(),
  room: z.string().nullable(),
  location: somewhere,
  about: z.string().nullable(),
  photo: picture,
  lengthId: z.string().nullable(),
  minutes: z.number(),
  startsAt: z.string(),
  endsAt: z.string(),
  timeZone: z.string().nullable(),
  people: z.number(),
  byPlace: z.boolean(),
  included: z.boolean().describe("A plan of theirs includes it"),
  owes: z.number().nullable().describe("Still to pay at the business; null for nothing"),
  paid: money.describe("Paid by card in the app: goes back to the card when cancelled in time"),
  orderId: z
    .string()
    .nullable()
    .describe("While it is held to be paid for (pending): its order; null otherwise"),
  freeUntil: z
    .string()
    .nullable()
    .describe("While booked: until when it can be cancelled or moved; null once it cannot be"),
  adult: adultShown,
  guests: guestsIn,
  open: z.boolean().describe("The room is still booked by {term:customers}, so it can be moved"),
});

export const myRooms = defineTool({
  description:
    "The signed-in {term:customer}'s own room bookings, soonest first (or, with upcoming false, " +
    "the latest first): which room, when, for how many, what is still to pay and until when it " +
    "can be cancelled or moved. With personId, a child's the business linked to them; with " +
    "everyone, theirs and their children's together. Nobody else's exist here. Read-only.",
  input: z.object({
    personId: personIn,
    everyone: z.boolean().default(false).describe("Theirs and their children's, in one list"),
    roomBookingId: id.optional().describe("Only this one"),
    upcoming: z
      .boolean()
      .default(true)
      .describe("Only those booked, or held while they are paid for, and not over yet"),
    limit: z.number().int().min(1).max(50).default(30),
  }),
  output: z.object({ currency, rooms: z.array(mineOut) }),
  risk: "read",
  audiences: ["customer"],
  async handler(input, ctx) {
    const whose =
      (input.roomBookingId || input.everyone) && !input.personId
        ? null
        : (input.personId ?? (await familyOf(ctx)).self.personId);
    const page = await ctx.ops.call<ListShape>("my.list", {
      object: ROOM_BOOKING,
      filter: {
        and: [
          ...(whose ? [{ field: "person", op: "eq", value: whose }] : []),
          ...(input.roomBookingId
            ? [{ field: "id", op: "eq", value: input.roomBookingId }]
            : input.upcoming
              ? [
                  { field: "state", op: "in", value: ["pending", "booked", "attended"] },
                  { field: "endsAt", op: "gte", value: new Date().toISOString() },
                ]
              : []),
        ],
      },
      sort: { field: "startsAt", direction: input.upcoming ? "asc" : "desc" },
      limit: input.limit,
    });
    const found = await byIds(
      ctx,
      "public.list",
      ROOM,
      page.items.map((b) => text(b.values.room)),
    );
    const locations = await locationsOf(
      ctx,
      "public.list",
      [...found].map(([id, values]) => ({ id, values })),
    );
    // Whose places go when it is cancelled or moved, asked only of those that may hold a guest's and
    // can still be: a guest is one of the people a room is booked for.
    const guests = new Map(
      await Promise.all(
        page.items
          .filter((b) => {
            const minutes = num(found.get(text(b.values.room) ?? "")?.changeMinutes) ?? 0;
            const starts = text(b.values.startsAt) ?? "";
            return (
              b.values.state === "booked" &&
              (num(b.values.people) ?? 1) > 1 &&
              freeUntilOf(starts, minutes) !== null
            );
          })
          .map(async (b) => [b.id, await guestsLosing(ctx, ROOM_BOOKING, b.id)] as const),
      ),
    );
    return {
      currency: page.currency ?? null,
      rooms: page.items.map((b) => {
        const v = b.values;
        const roomId = text(v.room);
        const room = found.get(roomId ?? "") ?? {};
        const facts = roomFacts({ id: roomId ?? "", values: room });
        const startsAt = text(v.startsAt) ?? "";
        return {
          id: b.id,
          personId: text(v.person),
          state: (text(v.state) as (typeof ROOM_STATES)[number] | null) ?? null,
          roomId,
          room: text(room.name),
          location: placeIn(locations, room.location),
          about: facts.about,
          photo: facts.photo,
          lengthId: text(v.length),
          minutes: minutesOf(v),
          startsAt,
          endsAt: text(v.endsAt) ?? "",
          timeZone: text(v.timezone),
          people: num(v.people) ?? 1,
          byPlace: facts.byPlace,
          included: text(v.holder) !== null && !flag(v.owes),
          owes: toPay(v),
          paid: text(v.paidOrder) && text(v.paidAt) ? num(v.amount) : null,
          orderId: v.state === "pending" ? text(v.paidOrder) : null,
          freeUntil:
            v.state === "booked" ? freeUntilOf(startsAt, num(room.changeMinutes) ?? 0) : null,
          adult: adultOn(v),
          guests: guests.get(b.id) ?? [],
          open: flag(room.bookable),
        };
      }),
    };
  },
});

export const cancelRoom = defineTool({
  description:
    "Cancel one of the signed-in {term:customer}'s own room bookings, or a child's of theirs, " +
    "while it is free to (myRooms' freeUntil): the time is open again, a plan's booking goes " +
    "back, and there is nothing to pay; what was paid by card goes back to it once a " +
    "{term:staffmember} approves the refund. After that it is refused, and they can still come.",
  input: z.object({ roomBookingId: id }),
  output: z.union([
    z.object({ result: z.literal("cancelled"), roomBookingId: z.string(), message: z.string() }),
    roomRefused,
  ]),
  risk: "write",
  audiences: ["customer"],
  async handler(input, ctx) {
    let own: RecordShape | null = null;
    try {
      own = await ctx.ops.call<RecordShape>("my.get", {
        object: ROOM_BOOKING,
        id: input.roomBookingId,
      });
      if (text(own.values.state) !== "booked") {
        return noRoom("not_booked", "This one is not booked any more.");
      }
      await ctx.ops.call<RecordShape>("my.update", {
        object: ROOM_BOOKING,
        id: own.id,
        from: "booked",
        values: { state: "cancelled" },
      });
      return {
        result: "cancelled" as const,
        roomBookingId: own.id,
        message:
          text(own.values.paidOrder) && text(own.values.paidAt)
            ? "Cancelled. Your payment goes back to your card once the {term:business} approves it."
            : "Cancelled.",
      };
    } catch (error) {
      return roomRefusalOf(error, "cancel", {
        startsAt: text(own?.values.startsAt),
        zone: text(own?.values.timezone),
      });
    }
  },
});

export const moveRoom = defineTool({
  description:
    "Move one of the signed-in {term:customer}'s own room bookings, or a child's of theirs, to " +
    "another free time of the same room, as long and for as many people as it is, while it is " +
    "free to (myRooms' freeUntil). What paid moves with it; what is still to pay is what the " +
    "new time costs. All in one step: refused whole, the booking as it was, when the time is " +
    "taken or it is too late.",
  input: z.object({
    roomBookingId: id,
    startsAt: instant,
    amount: z
      .number()
      .min(0)
      .optional()
      .describe("What they were told there is to pay then; refused when it has changed"),
  }),
  output: z.union([roomBooked.extend({ fromRoomBookingId: z.string() }), roomRefused]),
  risk: "write",
  audiences: ["customer"],
  customerFields: { [ROOM_BOOKING]: ["amount", "paidAt", "movedFrom"] },
  async handler(input, ctx) {
    let ask: Ask | null = null;
    let own: RecordShape | null = null;
    let member = false;
    try {
      own = await ctx.ops.call<RecordShape>("my.get", {
        object: ROOM_BOOKING,
        id: input.roomBookingId,
      });
      const v = own.values;
      if (text(v.state) !== "booked") {
        return noRoom("not_booked", "This one is not booked any more.");
      }
      const starts = new Date(input.startsAt).toISOString();
      if (Date.parse(starts) === Date.parse(text(v.startsAt) ?? "")) {
        return noRoom("same_time", "It is already at that time. Pick another.");
      }
      const roomId = text(v.room) as string;
      const personId = text(v.person) ?? undefined;
      const people = num(v.people) ?? 1;
      const { room, lengths } = await openRoom(ctx, roomId);
      const { byPlace: shared } = roomFacts(room);
      const length = lengths.find((l) => l.id === text(v.length)) ?? null;
      ask = { roomId, length, people, shared, personId, moving: own.id };
      const zone = text(v.timezone) ?? "UTC";
      member = (await heldFor(ctx, roomId, starts, personId)).member;
      // Paid already, or a length the business has taken away since: what it cost stays.
      let amount = num(v.amount);
      if (length && !text(v.paidAt)) {
        amount = flag(v.owes)
          ? (costOfRoom(length, { startsAt: starts, zone, people, shared, member }) ?? amount)
          : extrasFor(length, people, shared, priceAt(length, starts, zone, member));
      }
      if (input.amount !== undefined && !text(v.paidAt) && (amount ?? 0) !== input.amount) {
        return noRoom("price_changed", "The price has changed. Check it and move it again.");
      }
      const made = await ctx.ops.call<RecordShape>("my.create", {
        object: ROOM_BOOKING,
        values: {
          room: roomId,
          ...(length ? { length: length.id } : {}),
          startsAt: starts,
          endsAt: new Date(Date.parse(starts) + minutesOf(v) * MINUTE).toISOString(),
          people,
          movedFrom: own.id,
          ...withOf(v),
          ...(amount ? { amount } : {}),
          ...(text(v.paidAt) ? { paidAt: text(v.paidAt) } : {}),
        },
        ...(personId ? { forPersonId: personId } : {}),
      });
      return { ...bookedRoom(made, room, "Moved."), fromRoomBookingId: own.id };
    } catch (error) {
      const refusal = roomRefusalOf(error, "move", {
        startsAt: text(own?.values.startsAt),
        zone: text(own?.values.timezone),
      });
      return refusal.reason === "taken"
        ? { ...refusal, times: await leftThatDay(ctx, ask, input.startsAt, member) }
        : refusal;
    }
  },
});

/** The member's tools, as the pack registers them. */
export const memberRoomTools = {
  rooms,
  roomTimes,
  roomCheck,
  bookRoom,
  myRooms,
  cancelRoom,
  moveRoom,
};

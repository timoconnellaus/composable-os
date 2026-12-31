// The same class every week, and changing to another time (stage 166, ADRs 2260 and 2262). They
// become operations x.bookings.<tool>, as tools.ts's do, and hold no rule either: the host books
// each week as booking opens (the `repeats` behaviour on bookings.repeat, index.ts), decides who may
// set one, and refuses a change that is late, full or dearer. A tool asks, and says what came of it.
//
// A weekly booking's classes are found by what they are (the class type, on that weekday, at that
// local time) and never by the link alone: a class booked by hand before it was set counts too.
import { adultValues, defineTool, OpsCallError, z } from "@composable-os/sdk";
import { gearAfter, gearAgain, gearIn, gearValues } from "./gear-said.ts";
import type { OptionsShape } from "./one-to-ones.ts";
import { entriesOf } from "./rules.ts";
import {
  BOOKING,
  bookingRefusal,
  bookOrWait,
  byIds,
  CLASS,
  CLASS_TYPE,
  type Ctx,
  classOutput,
  DAY,
  describeClasses,
  detailsOf,
  familyOf,
  flag,
  forPerson,
  type ListShape,
  localInstant,
  localOf,
  locationsOf,
  named,
  num,
  placeIn,
  type RecordShape,
  type Refused,
  refuse,
  refused,
  staffCaller,
  text,
} from "./tools.ts";
import { comesAfter, guestsIn, weeklyOf, withInput } from "./with-adult.ts";

const REPEAT = "bookings.repeat";
/** How many weeks of a weekly booking are shown. */
const WEEKS_SHOWN = 6;
/** The most dates booked in one go: the furthest booking opens is 56 days, and more is a plan's. */
const DATES_MOST = 12;
/** Only the classes a change may be made to, soonest first. */
const OPTIONS_MOST = 20;
const HELD = ["booked", "waiting", "pending"];
const WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

const id = z.string().min(1).max(64);
const localDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** One day and time of the week, by the class's own clock. */
const slot = z.object({
  weekday: z.number().int().describe("1 Monday to 7 Sunday"),
  minute: z.number().int().describe("Minutes after midnight, by the class's own clock"),
});
type Slot = z.infer<typeof slot>;

interface SlotOf extends Slot {
  classType: string;
  /** Where the class is; null for one that names no location, which is every one there. */
  location: string | null;
}

/** A class's day and time of the week, on its own clock. */
function slotOf(klass: Record<string, unknown>): (Slot & { date: string; zone: string }) | null {
  const startsAt = text(klass.startsAt);
  const zone = text(klass.timezone) ?? "UTC";
  if (!startsAt) return null;
  const local = localOf(startsAt, zone);
  const [h = 0, m = 0] = local.time.split(":").map(Number);
  return {
    date: local.date,
    weekday: WEEKDAYS.indexOf(local.weekday) + 1,
    minute: h * 60 + m,
    zone,
  };
}

const sameSlot = (klass: Record<string, unknown>, of: SlotOf): boolean => {
  const at = slotOf(klass);
  const where = text(klass.location);
  return (
    text(klass.classType) === of.classType &&
    at?.weekday === of.weekday &&
    at.minute === of.minute &&
    (where === null || of.location === null || where === of.location)
  );
};

const timeOf = (minute: number) =>
  `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;

/** A local date some days on. */
const daysOn = (date: string, days: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);

const skipsOf = (value: unknown) => (text(value) ?? "").split(/[\s,]+/).filter(Boolean);

/** Whose read: a customer reads their own and their children's; staff, anyone's. */
interface Door {
  list: "my.list" | "record.list";
  classes: "public.list" | "record.list";
  create: "my.create" | "record.create";
  update: "my.update" | "record.update";
}
const MEMBER: Door = {
  list: "my.list",
  classes: "public.list",
  create: "my.create",
  update: "my.update",
};
const STAFF: Door = {
  list: "record.list",
  classes: "record.list",
  create: "record.create",
  update: "record.update",
};

/** Only what is at the slot's own location. */
const whereIs = (of: SlotOf) =>
  of.location ? [{ field: "location", op: "eq", value: of.location }] : [];

/** The scheduled classes of the kind there on that weekday and time, over the next `weeks` weeks. */
async function comingIn(ctx: Ctx, door: Door, of: SlotOf, weeks: number): Promise<RecordShape[]> {
  const scheduled = [
    { field: "classType", op: "eq", value: of.classType },
    ...whereIs(of),
    ...(door.classes === "record.list" ? [{ field: "state", op: "eq", value: "scheduled" }] : []),
  ];
  const now = new Date().toISOString();
  // The clock a class type's classes run by: any coming one of them says.
  const { items: one } = await ctx.ops.call<ListShape>(door.classes, {
    object: CLASS,
    filter: { and: [...scheduled, { field: "startsAt", op: "gt", value: now }] },
    sort: { field: "startsAt", direction: "asc" },
    limit: 1,
  });
  const first = one[0] && slotOf(one[0].values);
  if (!first) return [];
  const today = localOf(now, first.zone);
  const ahead = (of.weekday - 1 - WEEKDAYS.indexOf(today.weekday) + 7) % 7;
  const instants = Array.from({ length: weeks + 1 }, (_, week) =>
    new Date(
      localInstant(daysOn(today.date, ahead + week * 7), timeOf(of.minute), first.zone),
    ).toISOString(),
  ).filter((at) => at > now);
  const { items } = await ctx.ops.call<ListShape>(door.classes, {
    object: CLASS,
    filter: { and: [...scheduled, { field: "startsAt", op: "in", value: instants }] },
    sort: { field: "startsAt", direction: "asc" },
    limit: 100,
  });
  return items.filter((klass) => sameSlot(klass.values, of));
}

interface HeldClass {
  booking: RecordShape;
  classId: string;
  klass: Record<string, unknown>;
  startsAt: string;
  date: string;
}

/** Someone's places still to come on that weekday and time, booked by hand ones included. */
async function heldIn(ctx: Ctx, door: Door, person: string, of: SlotOf): Promise<HeldClass[]> {
  const { items } = await ctx.ops.call<ListShape>(door.list, {
    object: BOOKING,
    filter: {
      and: [
        { field: "person", op: "eq", value: person },
        { field: "classType", op: "eq", value: of.classType },
        { field: "state", op: "in", value: HELD },
      ],
    },
    sort: { field: "id", direction: "desc" },
    limit: 200,
  });
  const classes = await byIds(
    ctx,
    door.list,
    CLASS,
    items.map((b) => text(b.values.class)),
  );
  const now = Date.now();
  return items
    .flatMap((booking) => {
      const classId = text(booking.values.class);
      const klass = classId ? classes.get(classId) : undefined;
      const at = klass && slotOf(klass);
      const startsAt = text(klass?.startsAt);
      return classId && klass && at && startsAt && sameSlot(klass, of) && Date.parse(startsAt) > now
        ? [{ booking, classId, klass, startsAt, date: at.date }]
        : [];
    })
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
}

/** The weekly booking on this day and time that is on, or asks; null when there is none. */
async function repeatOn(
  ctx: Ctx,
  door: Door,
  person: string,
  of: SlotOf,
): Promise<RecordShape | null> {
  const { items } = await ctx.ops.call<ListShape>(door.list, {
    object: REPEAT,
    filter: {
      and: [
        { field: "person", op: "eq", value: person },
        { field: "classType", op: "eq", value: of.classType },
        { field: "weekday", op: "eq", value: of.weekday },
        { field: "minute", op: "eq", value: of.minute },
        ...whereIs(of),
        { field: "state", op: "in", value: ["active", "asking"] },
      ],
    },
    limit: 1,
  });
  return items[0] ?? null;
}

const slotOfRepeat = (repeat: RecordShape): SlotOf => ({
  classType: text(repeat.values.classType) ?? "",
  weekday: num(repeat.values.weekday) ?? 0,
  minute: num(repeat.values.minute) ?? 0,
  location: text(repeat.values.location),
});

/** A child is named in the write; the member's own is the host's to fill. */
const whoseOf = (person: string | undefined) => (person ? { forPersonId: person } : {});

const notTheirs = () => refuse("not_found", "That weekly booking is no longer there.");

// --- What a member has every week -------------------------------------------------------------------

const week = z.object({
  date: z.string().describe("The class's local day"),
  classId: z.string(),
  startsAt: z.string(),
  endsAt: z.string().nullable(),
  staffMember: z.string().nullable(),
  room: z.string().nullable(),
  location: named.describe("The location it is at; null when the business has one"),
  bookingId: z.string().nullable(),
  state: z
    .enum(["booked", "waiting", "skipped", "opens", "not_booked"])
    .describe(
      "opens: it books itself when booking opens for them (opensAt). not_booked: it could not be " +
        "booked, or they cancelled it.",
    ),
  opensAt: z.string().nullable(),
});

const weekly = slot.extend({
  id: z.string(),
  personId: z.string().nullable(),
  state: z
    .enum(["active", "asking"])
    .describe("asking: the class is no longer at this time, and nothing is booked until answered"),
  classType: z.string().nullable(),
  title: z.string().nullable().describe("The class type's name"),
  timeZone: z.string().nullable(),
  until: z.string().nullable(),
  waitlist: z.boolean().describe("Joins the waitlist of a full class"),
  newTime: slot
    .nullable()
    .describe("While asking: the time the class seems to have moved to; null when it is over"),
  notBooked: z
    .object({ classId: z.string().nullable(), reason: z.string(), at: z.string().nullable() })
    .nullable()
    .describe("Why the last one was not booked; null when it was"),
  held: z.number().int().describe("How many still to come are booked or waited for already"),
  weeks: z.array(week),
});

async function weeksOf(ctx: Ctx, repeat: RecordShape): Promise<z.infer<typeof weekly>> {
  const { values } = repeat;
  const of = slotOfRepeat(repeat);
  const person = text(values.person);
  const [coming, held, types] = await Promise.all([
    comingIn(ctx, MEMBER, of, WEEKS_SHOWN),
    person ? heldIn(ctx, MEMBER, person, of) : [],
    byIds(ctx, "my.list", CLASS_TYPE, [of.classType]).then(async (own) =>
      own.size ? own : byIds(ctx, "public.list", CLASS_TYPE, [of.classType]),
    ),
  ]);
  // Theirs first: of two classes at one time, the one they are in. Then one class a day.
  const byDate = new Map<string, { id: string; klass: Record<string, unknown> }>();
  for (const one of held) byDate.set(one.date, { id: one.classId, klass: one.klass });
  for (const klass of coming) {
    const at = slotOf(klass.values);
    if (at && !byDate.has(at.date)) byDate.set(at.date, { id: klass.id, klass: klass.values });
  }
  const until = text(values.until)?.slice(0, 10) ?? null;
  const from = text(values.from)?.slice(0, 10) ?? null;
  const bookings = new Map(held.map((one) => [one.classId, one.booking]));
  const days = [...byDate]
    .filter(
      ([date, { id: classId }]) =>
        bookings.has(classId) || ((!until || date <= until) && (!from || date >= from)),
    )
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(0, WEEKS_SHOWN);
  const [locations, entries, staff, rooms] = await Promise.all([
    locationsOf(
      ctx,
      "public.list",
      days.map(([, day]) => ({ id: day.id, values: day.klass })),
    ),
    entriesOf(
      ctx,
      days.map(([, day]) => day.id).filter((classId) => !bookings.has(classId)),
      { person: person ?? undefined },
    ),
    byIds(
      ctx,
      "public.list",
      "bookings.staffmember",
      days.map(([, day]) => text(day.klass.staffMember)),
    ),
    byIds(
      ctx,
      "public.list",
      "bookings.room",
      days.map(([, day]) => text(day.klass.room)),
    ),
  ]);
  const skipped = new Set(skipsOf(values.skips));
  const state = text(values.state) === "asking" ? "asking" : "active";
  const reason = text(values.lastReason);
  const newWeekday = num(values.newWeekday);
  const newMinute = num(values.newMinute);
  return {
    id: repeat.id,
    personId: person,
    state,
    classType: text(values.classType),
    title: text(types.get(of.classType)?.name),
    weekday: of.weekday,
    minute: of.minute,
    timeZone: days[0] ? text(days[0][1].klass.timezone) : null,
    until,
    waitlist: flag(values.waits),
    newTime:
      state === "asking" && newWeekday !== null && newMinute !== null
        ? { weekday: newWeekday, minute: newMinute }
        : null,
    notBooked:
      reason && reason !== "waiting"
        ? { classId: text(values.lastClass), reason, at: text(values.lastAt) }
        : null,
    held: held.length,
    weeks: days.map(([date, { id: classId, klass }]) => {
      const booking = bookings.get(classId);
      const opensAt = entries.get(classId)?.opensAt ?? null;
      const opens = opensAt !== null && Date.parse(opensAt) > Date.now();
      return {
        date,
        classId,
        startsAt: text(klass.startsAt) ?? "",
        endsAt: text(klass.endsAt),
        staffMember: text(staff.get(text(klass.staffMember) ?? "")?.name),
        room: text(rooms.get(text(klass.room) ?? "")?.name),
        location: placeIn(locations, klass.location),
        bookingId: booking?.id ?? null,
        state: booking
          ? text(booking.values.state) === "waiting"
            ? ("waiting" as const)
            : ("booked" as const)
          : skipped.has(date)
            ? ("skipped" as const)
            : opens
              ? ("opens" as const)
              : ("not_booked" as const),
        opensAt: booking ? null : opensAt,
      };
    }),
  };
}

export const repeats = defineTool({
  description:
    "The classes booked every week for the signed-in customer and the children they act for (or " +
    "one of them, with personId): each with its day and time, whether it is on or waits for an " +
    "answer because the class moved, and its next weeks, booked, waited for, skipped, or booking " +
    "itself on the day booking opens for them. Read-only.",
  input: z.object({
    personId: id.optional().describe("One person only: themselves, or a child (see family)"),
  }),
  output: z.object({ repeats: z.array(weekly) }),
  risk: "read",
  audiences: ["customer"],
  async handler(input, ctx) {
    const { items } = await ctx.ops.call<ListShape>("my.list", {
      object: REPEAT,
      filter: {
        and: [
          { field: "state", op: "in", value: ["active", "asking"] },
          ...(input.personId ? [{ field: "person", op: "eq", value: input.personId }] : []),
        ],
      },
      limit: 50,
    });
    const out = await Promise.all(items.map((repeat) => weeksOf(ctx, repeat)));
    return {
      repeats: out.sort((a, b) => a.weekday - b.weekday || a.minute - b.minute),
    };
  },
});

// --- Setting one, or booking dates --------------------------------------------------------------------

const dateOpen = z.object({ classId: z.string(), startsAt: z.string() });

/** The classes of the slot someone can press Book on now, first first; their own left out. */
async function openDates(
  ctx: Ctx,
  of: SlotOf,
  person: string,
  theirs?: readonly HeldClass[],
): Promise<RecordShape[]> {
  const coming = await comingIn(ctx, MEMBER, of, DATES_MOST);
  const held = new Set((theirs ?? (await heldIn(ctx, MEMBER, person, of))).map((one) => one.date));
  const free = coming.filter((klass) => !held.has(slotOf(klass.values)?.date ?? ""));
  const entries = await entriesOf(
    ctx,
    free.map((klass) => klass.id),
    { person },
  );
  const now = Date.now();
  const seen = new Set<string>();
  return free.filter((klass) => {
    const entry = entries.get(klass.id);
    const startsAt = text(klass.values.startsAt) ?? "";
    const open =
      entry !== undefined &&
      (entry.opensAt === null || Date.parse(entry.opensAt) <= now) &&
      (entry.closesAt === null || Date.parse(entry.closesAt) > now);
    // Two classes at the same moment (two rooms) are one date.
    if (!open || seen.has(startsAt)) return false;
    seen.add(startsAt);
    return true;
  });
}

/** The class pressed, as anyone may read it, with its day and time. */
async function classAt(ctx: Ctx, classId: string) {
  const klass = await ctx.ops.call<RecordShape>("public.get", { object: CLASS, id: classId });
  const at = slotOf(klass.values);
  const classType = text(klass.values.classType);
  if (!at || !classType) throw new OpsCallError("not_found", "That class cannot be repeated");
  const location = text(klass.values.location);
  return { klass, of: { classType, weekday: at.weekday, minute: at.minute, location } };
}

const mayRepeat = (ctx: Ctx, classId: string, person: string) =>
  ctx.ops.call<{ may: boolean; why: "nobody" | "plans" | null }>("repeat.may", {
    object: REPEAT,
    on: classId,
    person,
  });

const cannotRepeat = z.enum(["repeats_off", "not_on_plan"]);
const refusedRepeat = (why: "nobody" | "plans" | null) =>
  why === "plans"
    ? {
        ...refuse(
          "not_on_plan" as const,
          "Booking a class every week doesn't come with your plan.",
        ),
      }
    : refuse("repeats_off" as const, "This class can't be booked every week. Ask at the desk.");

export const repeatFor = defineTool({
  description:
    "What the signed-in customer (or a child, forPersonId) can do with a class beyond booking it " +
    "once: whether they may have it booked every week at its day and time, the weekly booking " +
    "they have there already, and the coming dates open for them to book now in one go. Read-only.",
  input: z.object({ classId: id, forPersonId: forPerson }),
  output: slot.extend({
    may: z.boolean(),
    repeatId: z.string().nullable(),
    held: z.number().int().describe("How many of its dates are booked or waited for already"),
    dates: z.array(dateOpen).describe("The dates of the same class open to book now, first first"),
  }),
  risk: "read",
  audiences: ["customer"],
  async handler(input, ctx) {
    const { of } = await classAt(ctx, input.classId);
    const person = input.forPersonId ?? (await familyOf(ctx)).self.personId;
    const held = await heldIn(ctx, MEMBER, person, of);
    const [may, on, dates] = await Promise.all([
      mayRepeat(ctx, input.classId, person),
      repeatOn(ctx, MEMBER, person, of),
      openDates(ctx, of, person, held),
    ]);
    return {
      weekday: of.weekday,
      minute: of.minute,
      may: may.may,
      repeatId: on?.id ?? null,
      held: held.length,
      dates: dates.map((klass) => ({
        classId: klass.id,
        startsAt: text(klass.values.startsAt) ?? "",
      })),
    };
  },
});

const oneDate = z.object({
  classId: z.string(),
  startsAt: z.string().nullable(),
  result: z.enum(["booked", "waiting", "refused"]),
  message: z.string().nullable().describe("Why it was refused, in words"),
});
type OneDate = z.infer<typeof oneDate>;

/** Books each class by the same rules as one, going on past one that is refused. */
async function bookEach(
  ctx: Ctx,
  classes: readonly RecordShape[],
  options: {
    wait: boolean;
    repeatId?: string;
    forPersonId?: string;
    holderId?: string;
    /** Who comes with a child, and what was ticked, on each (`adultValues`). */
    comes?: Record<string, unknown>;
    gear?: z.infer<typeof gearIn>;
  },
): Promise<OneDate[]> {
  const out: OneDate[] = [];
  let { gear, comes } = options;
  for (const klass of classes) {
    const one = { classId: klass.id, startsAt: text(klass.values.startsAt) };
    try {
      const { waiting } = await bookOrWait(
        ctx,
        "my.create",
        {
          class: klass.id,
          ...(options.repeatId ? { repeat: options.repeatId } : {}),
          ...(options.holderId ? { holder: options.holderId } : {}),
          ...comes,
          ...gearValues(gear),
        },
        options.wait,
        options.forPersonId,
      );
      gear = gearAfter(gear);
      comes = comesAfter(comes);
      out.push({ ...one, result: waiting ? "waiting" : "booked", message: null });
    } catch (error) {
      // Something to agree to first is thrown by bookingRefusal, for the screen to show.
      const said = await bookingRefusal(ctx, error, klass.id, options.forPersonId);
      out.push({ ...one, result: "refused", message: said.message });
      // On hold: every later date would be refused the same.
      if (said.reason === "on_hold") break;
    }
  }
  return out;
}

/**
 * The dates of a weekly booking open now that nothing came of: inside its own dates, not skipped,
 * and with no booking of theirs in any state. One they cancelled stays cancelled.
 */
async function notDealtWith(
  ctx: Ctx,
  repeat: RecordShape,
  of: SlotOf,
  person: string,
): Promise<RecordShape[]> {
  if (text(repeat.values.state) !== "active") return [];
  const from = text(repeat.values.from)?.slice(0, 10) ?? "";
  const until = text(repeat.values.until)?.slice(0, 10) ?? null;
  const skipped = new Set(skipsOf(repeat.values.skips));
  const open = (await openDates(ctx, of, person)).filter((klass) => {
    const date = slotOf(klass.values)?.date ?? "";
    return date >= from && (!until || date <= until) && !skipped.has(date);
  });
  if (!open.length) return [];
  const { items } = await ctx.ops.call<ListShape>("my.list", {
    object: BOOKING,
    filter: {
      and: [
        { field: "person", op: "eq", value: person },
        { field: "class", op: "in", value: open.map((klass) => klass.id) },
      ],
    },
    limit: 200,
  });
  const had = new Set(items.map((one) => text(one.values.class)));
  return open.filter((klass) => !had.has(klass.id));
}

/** The refusals after which a weekly booking is still worth having: only this week is not theirs. */
const THIS_WEEK_ONLY = new Set<Refused["reason"]>([
  "full",
  "waitlist_closed",
  "closed",
  "not_open",
]);

export const repeatSet = defineTool({
  description:
    "Book a class every week for the signed-in customer (or a child, forPersonId): the class " +
    "named, the same class on the coming weeks whose booking is open to them now, and from then " +
    "on each week as booking opens for them, before anyone else, in the order people set theirs. " +
    "Each is booked by the same rules as pressing Book and paid from what they hold; one that " +
    "cannot be is told with the reason and the next week is tried again. Asked for one they have " +
    "already, it books the dates open now that a first try did not get to. Refused, with nothing " +
    "set, when this class cannot be booked for a reason that will not pass by next week. What " +
    "they need (gear) is asked once and kept for each week; something bought is bought once.",
  input: z.object({
    classId: id,
    forPersonId: forPerson,
    gear: gearIn,
    waitlist: z.boolean().default(true).describe("Join the waitlist in a week it is full"),
    until: localDate.optional().describe("The last day; left out, until they stop it"),
    ...withInput,
  }),
  output: z.union([
    z.object({
      result: z.literal("set"),
      repeatId: z.string(),
      weekday: z.number().int(),
      minute: z.number().int(),
      dates: z.array(oneDate).describe("What came of each date open now, this class first"),
    }),
    refused,
    refused.extend({ reason: cannotRepeat }),
  ]),
  risk: "write",
  audiences: ["customer"],
  // The host's own fields, set as it is made: up to where this press booked, and of which class.
  customerFields: { [REPEAT]: ["through", "lastClass"], [BOOKING]: ["repeat"] },
  async handler(input, ctx) {
    let found: Awaited<ReturnType<typeof classAt>>;
    try {
      found = await classAt(ctx, input.classId);
    } catch (error) {
      return bookingRefusal(ctx, error, input.classId, input.forPersonId);
    }
    const { klass, of } = found;
    const person = input.forPersonId ?? (await familyOf(ctx)).self.personId;
    const already = await repeatOn(ctx, MEMBER, person, of);
    const slotNow = { weekday: of.weekday, minute: of.minute };
    if (already) {
      // Pressed again: the dates a first press set out to book and could not get to (something had
      // to be agreed to first, or the connection went) are booked now.
      const left = await notDealtWith(ctx, already, of, person);
      const booked = await bookEach(ctx, left, {
        wait: flag(already.values.waits),
        repeatId: already.id,
        comes: weeklyOf(already.values),
        gear: input.gear ?? gearAfter(gearAgain(already.values.gear)),
        ...(input.forPersonId ? { forPersonId: input.forPersonId } : {}),
      });
      return { result: "set" as const, repeatId: already.id, ...slotNow, dates: booked };
    }
    const may = await mayRepeat(ctx, input.classId, person);
    if (!may.may) return refusedRepeat(may.why);
    const dates: OneDate[] = [];
    const held = await heldIn(ctx, MEMBER, person, of);
    const theirs = held.find((one) => one.classId === klass.id);
    // Booked already, and every week from now on: with whoever comes to that one, and what they said
    // on it, with what they bought there theirs.
    let comes: Record<string, unknown> = adultValues(input);
    if (theirs) comes = comesAfter({ ...weeklyOf(theirs.booking.values), ...comes });
    let gear = theirs ? gearAfter(gearAgain(theirs.booking.values.gear)) : input.gear;
    if (!theirs) {
      try {
        const { waiting } = await bookOrWait(
          ctx,
          "my.create",
          { class: klass.id, ...comes, ...gearValues(gear) },
          input.waitlist,
          input.forPersonId,
        );
        gear = gearAfter(gear);
        comes = comesAfter(comes);
        dates.push({
          classId: klass.id,
          startsAt: text(klass.values.startsAt),
          result: waiting ? "waiting" : "booked",
          message: null,
        });
      } catch (error) {
        const said = await bookingRefusal(ctx, error, klass.id, input.forPersonId);
        if (!THIS_WEEK_ONLY.has(said.reason)) return said;
        dates.push({
          classId: klass.id,
          startsAt: text(klass.values.startsAt),
          result: "refused",
          message: said.message,
        });
      }
    }
    const open = (await openDates(ctx, of, person)).filter((one) => one.id !== klass.id);
    const day = slotOf(klass.values)?.date;
    const wanted = open.filter((one) => {
      const date = slotOf(one.values)?.date ?? "";
      return date > (day ?? "") && (!input.until || date <= input.until);
    });
    const last = wanted.at(-1) ?? klass;
    let repeatId: string;
    try {
      const made = await ctx.ops.call<RecordShape>("my.create", {
        object: REPEAT,
        values: {
          ...of,
          from: day,
          ...(input.until ? { until: input.until } : {}),
          waits: input.waitlist,
          ...comes,
          ...gearValues(gear),
          lastClass: klass.id,
          // What is open now is booked here; the host has the rest.
          through: [text(klass.values.startsAt), text(last.values.startsAt)].sort().at(-1),
        },
        ...whoseOf(input.forPersonId),
      });
      repeatId = made.id;
    } catch (error) {
      // Set twice at once: the one that is there.
      if (detailsOf(error).rule === "gear") {
        return bookingRefusal(ctx, error, klass.id, input.forPersonId);
      }
      const there =
        detailsOf(error).rule === "unique" ? await repeatOn(ctx, MEMBER, person, of) : null;
      if (!there) throw error;
      return { result: "set" as const, repeatId: there.id, ...slotNow, dates };
    }
    dates.push(
      ...(await bookEach(ctx, wanted, {
        wait: input.waitlist,
        repeatId,
        comes,
        gear,
        ...(input.forPersonId ? { forPersonId: input.forPersonId } : {}),
      })),
    );
    return { result: "set" as const, repeatId, ...slotNow, dates };
  },
});

export const bookDates = defineTool({
  description:
    "Book the signed-in customer (or a child, forPersonId) into several classes in one go: the " +
    "next dates of the same class (repeatFor lists them), at most 12. Each is booked by the same " +
    "rules as pressing Book; one that cannot be is answered with the reason and the others are " +
    "booked all the same. What they need (gear) is said once for them all; something bought is " +
    "bought with the first.",
  input: z.object({
    classIds: z.array(id).min(1).max(DATES_MOST),
    forPersonId: forPerson,
    holderId: id.optional().describe("A membership or pass of theirs to spend"),
    waitlist: z.boolean().default(false).describe("Join the waitlist of a full one"),
    ...withInput,
    gear: gearIn,
  }),
  output: z.object({ dates: z.array(oneDate) }),
  risk: "write",
  audiences: ["customer"],
  async handler(input, ctx) {
    const wanted = [...new Set(input.classIds)];
    const classes = await byIds(ctx, "public.list", CLASS, wanted);
    const known = wanted.flatMap((classId) => {
      const values = classes.get(classId);
      return values ? [{ id: classId, values }] : [];
    });
    known.sort((a, b) =>
      (text(a.values.startsAt) ?? "").localeCompare(text(b.values.startsAt) ?? ""),
    );
    const booked = await bookEach(ctx, known, {
      wait: input.waitlist,
      comes: adultValues(input),
      gear: input.gear,
      ...(input.forPersonId ? { forPersonId: input.forPersonId } : {}),
      ...(input.holderId ? { holderId: input.holderId } : {}),
    });
    const missing = wanted
      .filter((classId) => !classes.has(classId))
      .map((classId) => ({
        classId,
        startsAt: null,
        result: "refused" as const,
        message: "That class cannot be booked.",
      }));
    return { dates: [...booked, ...missing] };
  },
});

// --- Skipping a week and stopping -------------------------------------------------------------------

/**
 * Gives one place back while that is free: a place in the queue left, or a booking cancelled in
 * time. False when it would be late now, which is theirs to decide on the booking itself.
 */
async function giveBack(ctx: Ctx, door: Door, booking: RecordShape): Promise<boolean> {
  const from = text(booking.values.state);
  if (from !== "booked" && from !== "waiting") return false;
  try {
    await ctx.ops.call<RecordShape>(door.update, {
      object: BOOKING,
      id: booking.id,
      from,
      values: { state: from === "waiting" ? "left" : "cancelled" },
    });
    return true;
  } catch (error) {
    const { rule } = detailsOf(error);
    const changed = error instanceof OpsCallError && error.code === "conflict";
    if (changed || rule === "state_window_closed" || rule === "state_final") return false;
    throw error;
  }
}

/** A weekly booking of theirs that is still on; null when it is not. */
async function theirRepeat(ctx: Ctx, repeatId: string): Promise<RecordShape | null> {
  try {
    const repeat = await ctx.ops.call<RecordShape>("my.get", { object: REPEAT, id: repeatId });
    return text(repeat.values.state) === "ended" ? null : repeat;
  } catch (error) {
    if (error instanceof OpsCallError && error.code === "not_found") return null;
    throw error;
  }
}

export const repeatSkip = defineTool({
  description:
    "Leave one week out of a weekly booking of the signed-in customer's (or a child's): its place " +
    "is given back if it is booked already, and it is not booked again. Refused once giving the " +
    "place back would be a late cancel. With skip false the week is put back, and booked now if " +
    "its booking is open.",
  input: z.object({
    repeatId: id,
    date: localDate.describe("The class's local day (from repeats)"),
    skip: z.boolean().default(true),
  }),
  output: z.union([
    z.object({
      result: z.enum(["skipped", "put_back"]),
      booked: z.boolean().describe("Put back: it is booked, or on the waitlist, now"),
      message: z.string().nullable().describe("Put back but not booked: why"),
    }),
    refused,
  ]),
  risk: "write",
  audiences: ["customer"],
  customerFields: { [BOOKING]: ["repeat"] },
  async handler(input, ctx) {
    const repeat = await theirRepeat(ctx, input.repeatId);
    const person = text(repeat?.values.person);
    if (!repeat || !person) return notTheirs();
    const of = slotOfRepeat(repeat);
    if (input.skip) {
      const booked = (await heldIn(ctx, MEMBER, person, of)).filter((h) => h.date === input.date);
      for (const one of booked) {
        if (!(await giveBack(ctx, MEMBER, one.booking))) {
          return refuse(
            "too_late",
            "It's too late to skip this week for free. You can still cancel the booking.",
          );
        }
      }
    }
    const today = new Date(Date.now() - DAY).toISOString().slice(0, 10);
    const others = skipsOf(repeat.values.skips).filter((d) => d !== input.date && d >= today);
    await ctx.ops.call("my.update", {
      object: REPEAT,
      id: repeat.id,
      values: { skips: [...others, ...(input.skip ? [input.date] : [])].sort().join(" ") },
    });
    if (input.skip) return { result: "skipped" as const, booked: false, message: null };
    // Open already: the host books a week only as it opens, so this one is booked here.
    const klass = (await openDates(ctx, of, person)).find(
      (one) => slotOf(one.values)?.date === input.date,
    );
    if (!klass) return { result: "put_back" as const, booked: false, message: null };
    const own = (await familyOf(ctx)).self.personId === person;
    const [one] = await bookEach(ctx, [klass], {
      wait: flag(repeat.values.waits),
      repeatId: repeat.id,
      comes: weeklyOf(repeat.values),
      gear: gearAfter(gearAgain(repeat.values.gear)),
      ...(own ? {} : { forPersonId: person }),
    });
    return {
      result: "put_back" as const,
      booked: one !== undefined && one.result !== "refused",
      message: one?.message ?? null,
    };
  },
});

const stopped = z.object({
  result: z.literal("stopped"),
  cancelled: z.number().int().describe("How many already booked were cancelled, in time"),
  kept: z.number().int().describe("How many already booked stay booked"),
});

/** Ends a weekly booking, then gives back what is booked, or keeps it. */
async function stopRepeat(
  ctx: Ctx,
  door: Door,
  repeat: RecordShape,
  keep: boolean,
): Promise<z.infer<typeof stopped>> {
  await ctx.ops.call(door.update, {
    object: REPEAT,
    id: repeat.id,
    values: { state: "ended" },
  });
  const person = text(repeat.values.person);
  const held = person ? await heldIn(ctx, door, person, slotOfRepeat(repeat)) : [];
  let cancelled = 0;
  if (!keep) {
    for (const one of held) if (await giveBack(ctx, door, one.booking)) cancelled += 1;
  }
  return { result: "stopped", cancelled, kept: held.length - cancelled };
}

export const repeatStop = defineTool({
  description:
    "Stop a weekly booking of the signed-in customer's (or a child's). Those already booked stay " +
    "booked with keep true; with keep false each is cancelled while that is free, and one whose " +
    "cancel would be late stays booked (kept says how many).",
  input: z.object({ repeatId: id, keep: z.boolean() }),
  output: z.union([stopped, refused]),
  risk: "write",
  audiences: ["customer"],
  async handler(input, ctx) {
    const repeat = await theirRepeat(ctx, input.repeatId);
    return repeat ? stopRepeat(ctx, MEMBER, repeat, input.keep) : notTheirs();
  },
});

export const repeatFollow = defineTool({
  description:
    "Follow a class the business moved: a weekly booking that is asking (its class is no longer " +
    "at its time) goes on at the new time, keeping its place in the order people set theirs. To " +
    "say no, stop it (repeatStop).",
  input: z.object({ repeatId: id }),
  output: z.union([
    z.object({
      result: z.literal("following"),
      repeatId: z.string(),
      weekday: z.number().int(),
      minute: z.number().int(),
    }),
    refused,
  ]),
  risk: "write",
  audiences: ["customer"],
  customerFields: { [REPEAT]: ["setAt"] },
  async handler(input, ctx) {
    const repeat = await theirRepeat(ctx, input.repeatId);
    if (!repeat) return notTheirs();
    const { values } = repeat;
    const person = text(values.person);
    const weekday = num(values.newWeekday);
    const minute = num(values.newMinute);
    if (text(values.state) !== "asking" || weekday === null || minute === null || !person) {
      return refuse("changed", "There is no new time to follow. Look again.");
    }
    const own = (await familyOf(ctx)).self.personId === person;
    // The host keeps where the class went with the time it went to.
    const location = text(values.location);
    const of = { classType: text(values.classType) ?? "", weekday, minute, location };
    let next = await repeatOn(ctx, MEMBER, person, of);
    if (!next) {
      try {
        next = await ctx.ops.call<RecordShape>("my.create", {
          object: REPEAT,
          values: {
            ...of,
            setAt: text(values.setAt),
            waits: flag(values.waits),
            ...weeklyOf(values),
            ...gearValues(gearAfter(gearAgain(values.gear))),
            ...(text(values.until) ? { until: text(values.until) } : {}),
          },
          ...whoseOf(own ? undefined : person),
        });
      } catch (error) {
        const { rule, reason } = detailsOf(error);
        if (rule === "repeat" && reason === "no_class") {
          return refuse("changed", "The class has moved again. Look again.");
        }
        throw error;
      }
    }
    await ctx.ops.call("my.update", {
      object: REPEAT,
      id: repeat.id,
      values: { state: "ended" },
    });
    return { result: "following" as const, repeatId: next.id, weekday, minute };
  },
});

// --- Changing to another time ------------------------------------------------------------------------

const changeRefusal = z
  .enum(["not_booked", "change_off", "dearer"])
  .describe(
    "not_booked: only a booked class changes. change_off: the business has it turned off. dearer: " +
      "the other costs more than was paid; cancel this one and buy that.",
  );
const refusedChange = refused.extend({ reason: changeRefusal });

/** Until when the booking may be changed, by the host's clock and settings; or why it may not be. */
async function changeUntil(
  ctx: Ctx,
  bookingId: string,
): Promise<
  | { until: string | null; guests: string[] }
  | z.infer<typeof refused>
  | z.infer<typeof refusedChange>
> {
  try {
    const { until, guests } = await ctx.ops.call<{
      until?: string | null;
      guests?: string[];
    }>("state.resolve", {
      object: BOOKING,
      id: bookingId,
      request: "change",
    });
    return { until: until ?? null, guests: guests ?? [] };
  } catch (error) {
    return changeRefused(ctx, error);
  }
}

function changeRefused(
  ctx: Ctx,
  error: unknown,
  to?: string,
  forPersonId?: string,
): Promise<z.infer<typeof refused>> | z.infer<typeof refused> | z.infer<typeof refusedChange> {
  const details = detailsOf(error);
  const { rule } = details;
  // The move of the booking they have, not the making of the new one, was refused.
  const leaving =
    !to ||
    (details.state as { id?: string } | null | undefined)?.id === "moved" ||
    rule === "state_request_refused";
  if (error instanceof OpsCallError && error.code === "not_found" && !to) {
    return refuse("not_found", "No such booking.");
  }
  if (rule === "dearer") {
    return refuse("dearer", "That class costs more. Cancel this one, then book that one.");
  }
  if (leaving && rule === "state_staff_only") {
    return refuse("change_off", "Bookings can't be changed here. Ask at the desk.");
  }
  if (leaving && rule === "state_window_closed") {
    return refuse("too_late", "It's too late to change this booking for free.");
  }
  if (
    rule === "state_final" ||
    rule === "state_move_not_declared" ||
    rule === "state_request_refused"
  ) {
    return refuse("changed", "It changed meanwhile: it is no longer booked. Look again.");
  }
  if (!to) throw error;
  return bookingRefusal(ctx, error, to, forPersonId);
}

/**
 * The locations what paid for a booking does not work at (stage 168), of those these classes are
 * at: a class there is not offered. The host refuses the change to one all the same.
 */
async function worksNotAt(
  ctx: Ctx,
  booking: RecordShape,
  classes: readonly RecordShape[],
  person: string | undefined,
): Promise<Set<string>> {
  const holder = text(booking.values.holder);
  const one = new Map(classes.map((klass) => [text(klass.values.location) ?? "", klass.id]));
  if (!holder) return new Set();
  const asked = await Promise.all(
    [...one]
      .filter(([location]) => location)
      .map(async ([location, classId]) => {
        const { items } = await ctx.ops.call<OptionsShape>("allowance.options", {
          object: BOOKING,
          values: { class: classId },
          ...(person ? { personId: person } : {}),
        });
        const reason = items.find((item) => item.id === holder)?.reason;
        return reason === "not_at_location" ? location : null;
      }),
  );
  return new Set(asked.filter((location) => location !== null));
}

export const changeOptions = defineTool({
  description:
    "The other times one of the signed-in customer's booked classes can be changed to: classes of " +
    "the same class type, open for them to book now, with a place free and theirs not already, " +
    "at the locations where what paid for it works, soonest first. Refused once changing is no " +
    "longer free, or where the business has it turned off. Read-only.",
  input: z.object({ bookingId: id }),
  output: z.union([
    z.object({
      result: z.literal("options"),
      until: z.string().nullable().describe("Until when changing is free (ISO 8601)"),
      guests: guestsIn,
      classes: z.array(classOutput),
    }),
    refused,
    refusedChange,
  ]),
  risk: "read",
  audiences: ["customer"],
  async handler(input, ctx) {
    let booking: RecordShape;
    try {
      booking = await ctx.ops.call<RecordShape>("my.get", { object: BOOKING, id: input.bookingId });
    } catch (error) {
      return changeRefused(ctx, error);
    }
    if (text(booking.values.state) !== "booked") {
      return refuse("not_booked", "Only a booked class can be changed.");
    }
    const until = await changeUntil(ctx, booking.id);
    if (!("until" in until) || "reason" in until) return until as z.infer<typeof refused>;
    const person = text(booking.values.person) ?? undefined;
    const { items } = await ctx.ops.call<ListShape>("public.list", {
      object: CLASS,
      filter: {
        and: [
          { field: "classType", op: "eq", value: text(booking.values.classType) },
          { field: "startsAt", op: "gt", value: new Date().toISOString() },
        ],
      },
      sort: { field: "startsAt", direction: "asc" },
      limit: 100,
    });
    const held = await ctx.ops.call<ListShape>("my.list", {
      object: BOOKING,
      filter: {
        and: [
          { field: "person", op: "eq", value: person ?? null },
          { field: "class", op: "in", value: items.map((klass) => klass.id) },
          { field: "state", op: "in", value: HELD },
        ],
      },
      limit: 100,
    });
    const theirs = new Set([
      ...held.items.map((one) => text(one.values.class)),
      text(booking.values.class),
    ]);
    const others = items.filter((klass) => !theirs.has(klass.id));
    const entries = await entriesOf(
      ctx,
      others.map((klass) => klass.id),
      { person, leaving: booking.id },
    );
    const now = Date.now();
    const open = others.filter((klass) => {
      const entry = entries.get(klass.id);
      return (
        entry !== undefined &&
        !entry.limits.length &&
        (entry.opensAt === null || Date.parse(entry.opensAt) <= now) &&
        (entry.closesAt === null || Date.parse(entry.closesAt) > now)
      );
    });
    const elsewhere = await worksNotAt(ctx, booking, open, person);
    const theirsToTake = open.filter((klass) => !elsewhere.has(text(klass.values.location) ?? ""));
    const classes = await describeClasses(ctx, theirsToTake.slice(0, OPTIONS_MOST), person);
    return {
      result: "options" as const,
      until: until.until,
      guests: until.guests,
      classes: classes.filter((klass) => klass.places.status !== "sold_out"),
    };
  },
});

export const change = defineTool({
  description:
    "Change one of the signed-in customer's booked classes (or a child's) to another time, in one " +
    "step: the old place is given up only as the new one is held, and what paid for the old one " +
    "pays for the new. Refused with nothing changed when the other is full, not open to them, or " +
    "costs more than they paid, and once changing is no longer free.",
  input: z.object({ bookingId: id, toClassId: id }),
  output: z.union([
    z.object({
      result: z.literal("changed"),
      bookingId: z.string().describe("The new booking"),
      classId: z.string(),
      startsAt: z.string().nullable(),
      timeZone: z.string().nullable(),
    }),
    refused,
    refusedChange,
  ]),
  risk: "write",
  audiences: ["customer"],
  customerFields: { [BOOKING]: ["movedFrom"] },
  async handler(input, ctx) {
    let forPersonId: string | undefined;
    try {
      const old = await ctx.ops.call<RecordShape>("my.get", {
        object: BOOKING,
        id: input.bookingId,
      });
      if (text(old.values.state) !== "booked") {
        return refuse("not_booked", "Only a booked class can be changed.");
      }
      const person = text(old.values.person);
      const own = (await familyOf(ctx)).self.personId;
      forPersonId = person && person !== own ? person : undefined;
      const to = await ctx.ops.call<RecordShape>("public.get", {
        object: CLASS,
        id: input.toClassId,
      });
      if (text(to.values.classType) !== text(old.values.classType)) {
        return refuse("not_found", "That is a different class. Cancel this one and book that one.");
      }
      const made = await ctx.ops.call<RecordShape>("my.create", {
        object: BOOKING,
        values: {
          class: input.toClassId,
          movedFrom: old.id,
          ...weeklyOf(old.values),
          // Joining online goes with them; the host says so when the other class is in the room only.
          ...(flag(old.values.online) ? { online: true } : {}),
        },
        ...whoseOf(forPersonId),
      });
      return {
        result: "changed" as const,
        bookingId: made.id,
        classId: input.toClassId,
        startsAt: text(to.values.startsAt),
        timeZone: text(to.values.timezone),
      };
    } catch (error) {
      return changeRefused(ctx, error, input.toClassId, forPersonId);
    }
  },
});

// --- Staff ------------------------------------------------------------------------------------------

const DESK = "bookings:desk";

export const repeatsFor = defineTool({
  description:
    "Staff: who has a class booked every week. With classId, the people who repeat at that class's " +
    "day and time, in the order they set it (the order the host books them in); with personId, " +
    "everything one person repeats. Read-only.",
  input: z.object({ classId: id.optional(), personId: id.optional() }),
  output: z.object({
    at: slot.nullable().describe("With classId: the class's day and time, while it can repeat"),
    repeats: z.array(
      slot.extend({
        id: z.string(),
        personId: z.string().nullable(),
        name: z.string().nullable(),
        classType: z.string().nullable(),
        title: z.string().nullable(),
        state: z.string().nullable(),
        setAt: z.string().nullable(),
        until: z.string().nullable(),
        waitlist: z.boolean(),
        byStaff: z.boolean().describe("Set by staff for them"),
        held: z.number().int().nullable().describe("With personId: how many are booked already"),
        notBooked: z.string().nullable().describe("The host's reason the last was not booked"),
      }),
    ),
  }),
  risk: "read",
  permission: DESK,
  async handler(input, ctx) {
    const by: { field: string; op: string; value: unknown }[] = [];
    let slotAt: { weekday: number; minute: number } | null = null;
    if (input.classId) {
      const klass = await ctx.ops.call<RecordShape>("record.get", {
        object: CLASS,
        id: input.classId,
      });
      const at = slotOf(klass.values);
      if (at && text(klass.values.classType) && text(klass.values.state) === "scheduled") {
        slotAt = { weekday: at.weekday, minute: at.minute };
      }
      by.push(
        { field: "classType", op: "eq", value: text(klass.values.classType) },
        { field: "weekday", op: "eq", value: at?.weekday ?? 0 },
        { field: "minute", op: "eq", value: at?.minute ?? 0 },
        ...(text(klass.values.location)
          ? [{ field: "location", op: "eq", value: text(klass.values.location) }]
          : []),
      );
    }
    if (input.personId) by.push({ field: "person", op: "eq", value: input.personId });
    if (!by.length) throw new OpsCallError("invalid_input", "Give classId or personId");
    const { items } = await ctx.ops.call<ListShape>("record.list", {
      object: REPEAT,
      filter: { and: [...by, { field: "state", op: "in", value: ["active", "asking"] }] },
      sort: { field: "setAt", direction: "asc" },
      limit: 200,
    });
    const [people, types, held] = await Promise.all([
      namesOf(
        ctx,
        items.map((one) => text(one.values.person)),
      ),
      byIds(
        ctx,
        "record.list",
        CLASS_TYPE,
        items.map((one) => text(one.values.classType)),
      ),
      Promise.all(
        items.map((one) =>
          input.personId ? heldIn(ctx, STAFF, input.personId, slotOfRepeat(one)) : null,
        ),
      ),
    ]);
    return {
      at: slotAt,
      repeats: items.map((one, i) => {
        const v = one.values;
        const reason = text(v.lastReason);
        return {
          ...slotOfRepeat(one),
          id: one.id,
          personId: text(v.person),
          name: people.get(text(v.person) ?? "") ?? null,
          classType: text(v.classType),
          title: text(types.get(text(v.classType) ?? "")?.name),
          state: text(v.state),
          setAt: text(v.setAt),
          until: text(v.until)?.slice(0, 10) ?? null,
          waitlist: flag(v.waits),
          byStaff: text(v.setBy) !== null,
          held: held[i]?.length ?? null,
          notBooked: reason === "waiting" ? null : reason,
        };
      }),
    };
  },
});

async function namesOf(ctx: Ctx, ids: (string | null)[]): Promise<Map<string, string | null>> {
  const wanted = [...new Set(ids.filter((one): one is string => Boolean(one)))];
  if (!wanted.length) return new Map();
  const found = await ctx.ops.call<ListShape>("record.list", {
    object: "person",
    filter: { field: "id", op: "in", value: wanted },
    limit: Math.min(wanted.length, 200),
  });
  return new Map(found.items.map((one) => [one.id, text(one.title)]));
}

export const repeatSetFor = defineTool({
  description:
    "Staff book a class every week for someone on file, from the class named on. The host books " +
    "each week by the rules the person's own booking would meet, and those open now within a " +
    "minute; one it cannot book is told to them with the reason. Staff may set one whoever the " +
    "Class settings let repeat a class.",
  input: z.object({
    classId: id,
    personId: id,
    waitlist: z.boolean().default(true),
    until: localDate.optional(),
    ...withInput,
  }),
  output: z.union([
    z.object({
      result: z.literal("set"),
      repeatId: z.string(),
      weekday: z.number().int(),
      minute: z.number().int(),
    }),
    refused,
  ]),
  risk: "write",
  permission: DESK,
  async handler(input, ctx) {
    const klass = await ctx.ops.call<RecordShape>("record.get", {
      object: CLASS,
      id: input.classId,
    });
    const at = slotOf(klass.values);
    const classType = text(klass.values.classType);
    if (!at || !classType || text(klass.values.state) !== "scheduled") {
      return refuse("not_running", "This class was cancelled or is over: it cannot be repeated.");
    }
    const location = text(klass.values.location);
    const of = { classType, weekday: at.weekday, minute: at.minute, location };
    const staff = staffCaller(ctx);
    try {
      const made = await ctx.ops.call<RecordShape>("record.create", {
        object: REPEAT,
        values: {
          ...of,
          person: input.personId,
          from: at.date,
          ...(input.until ? { until: input.until } : {}),
          waits: input.waitlist,
          ...adultValues(input),
          lastClass: klass.id,
          ...(staff?.userId ? { setBy: staff.userId } : {}),
        },
      });
      return { result: "set" as const, repeatId: made.id, weekday: of.weekday, minute: of.minute };
    } catch (error) {
      const { rule, reason } = detailsOf(error);
      if (rule === "unique") {
        return refuse("already_booked", "They have this class booked every week already.");
      }
      if (rule === "repeat" && reason === "no_class") {
        return refuse("not_running", "This class was cancelled or is over: it cannot be repeated.");
      }
      throw error;
    }
  },
});

export const repeatStopFor = defineTool({
  description:
    "Staff stop someone's weekly booking. Those already booked stay booked with keep true; with " +
    "keep false each is cancelled while that is in time, and one whose cancel would be late stays " +
    "booked (kept says how many).",
  input: z.object({ repeatId: id, keep: z.boolean() }),
  output: z.union([stopped, refused]),
  risk: "write",
  permission: DESK,
  async handler(input, ctx) {
    const repeat = await ctx.ops.call<RecordShape>("record.get", {
      object: REPEAT,
      id: input.repeatId,
    });
    if (text(repeat.values.state) === "ended") return notTheirs();
    return stopRepeat(ctx, STAFF, repeat, input.keep);
  },
});

// The Bookings tools (stage 31a steps 3 to 7). They become operations x.bookings.<tool>, run in the
// sandbox, and reach the host only through ctx.ops. None of them holds a rule: when booking opens
// and closes, whether a cancel is late, which class types only staff book, the places left, one
// booking per person per class and the use a booking spends are all the host's (index.ts). A tool
// asks, and reports what the host answered, in words a member can be shown.
import {
  ADULT_REFUSALS,
  type AdultInput,
  AGE_RULES,
  adultRefusal,
  adultRefusalOf,
  adultValues,
  ageRange,
  agesRefusal,
  agesRefusalOf,
  ageWords,
  anywaySchema,
  defineTool,
  type ExtensionContext,
  heldFields,
  holdToPay,
  needsIn,
  needsRefusal,
  needsRefusalOf,
  OpsCallError,
  PERSON_RULES,
  payNowInput,
  throughAnyway,
  z,
} from "@composable-os/sdk";
import { type AskOf, askOf, asksOf } from "./asks.ts";
import {
  type CancelCost,
  cancelCostOut,
  comesBack,
  costIfAny,
  costOfAll,
  costOfCancel,
  lateDone,
  lateWords,
  staffLateWords,
} from "./cancel-cost.ts";
import { classDays, dayOut, marksOf, marksOut } from "./class-day.ts";
import {
  gearIn,
  gearLine,
  gearLineOf,
  gearOn,
  gearOnlyOn,
  gearValues,
  listedGear,
  listedGearOnly,
  paidHow,
} from "./gear-said.ts";
import {
  type CancelGives,
  cancelGives,
  makeUpFor,
  makeUpGiven,
  makeUpsOn,
  NO_GIVES,
} from "./make-ups.ts";
import { missOf, missOut } from "./misses-read.ts";
import {
  covering,
  needsLine,
  needsLines,
  needsRefused,
  notCovered,
  withoutNeeds,
} from "./needs.ts";
import { GIVEN_AWAY, NO_SHOW_GIVEN } from "./on-the-day.ts";
import { costNow, costWords, oneToOneCost } from "./one-to-one-cost.ts";
import { FREE_SESSION } from "./one-to-one-objects.ts";
import { secondKept } from "./one-to-one-rules.ts";
import { refuseOverBooked, sayWhoHas } from "./room-claims.ts";
import {
  cannotPayWords,
  clashes,
  clashesOf,
  entriesOf,
  type HeldNow,
  limitRefusal,
  notOpen,
  passesRules,
  pastRules,
  planOffer,
  readClass,
  readsOf,
  usedUp,
} from "./rules.ts";
import {
  type AdultToo,
  adultAsked,
  adultOn,
  adultShown,
  adultsAsked,
  cancelChildren,
  childrenThere,
  goesToo,
  guestsGoToo,
  namesList,
  pairRefusal,
  withInput,
  withOf,
} from "./with-adult.ts";

export const CLASS = "bookings.class";
export const BOOKING = "bookings.booking";
const STAFF_MEMBER = "bookings.staffmember";
const ROOM = "bookings.room";
export const CLASS_TYPE = "bookings.classtype";
const STREAM = "bookings.stream";
const LOCATION = "location";
const SERIES = "bookings.series";
const CLOSURE = "bookings.closure";
const LABEL = "bookings.label";
const PLACE_BELL = "bookings.placebell";

export interface RecordShape {
  id: string;
  title?: string | null;
  values: Record<string, unknown>;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface ListShape {
  items: RecordShape[];
  nextCursor?: string | null;
}

export type Ctx = ExtensionContext;

export const text = (value: unknown): string | null =>
  value === null || value === undefined || value === "" ? null : String(value);
export const num = (value: unknown): number | null =>
  typeof value === "number" ? value : value == null || value === "" ? null : Number(value);
const texts = (value: unknown): string[] => (Array.isArray(value) ? value.map(String) : []);
export const flag = (value: unknown): boolean => value === true || value === 1 || value === "1";

/** A class's own time zone: its times are this zone's (ADR 0460). */
export const timeZone = z
  .string()
  .nullable()
  .describe("The class's IANA time zone: show its times in this zone.");

const places = z.object({
  status: z.enum(["available", "low", "sold_out"]),
  available: z.number().nullable().optional().describe("Places left; null when unlimited"),
  places: z
    .number()
    .nullable()
    .optional()
    .describe("How many places the class has; null when unlimited"),
});

export const named = z.object({ id: z.string(), name: z.string().nullable() }).nullable();

/** The stream a class is in (stage 102, ADR 1350): its name and the look its classes show in. */
const streamOf = z
  .object({
    id: z.string(),
    name: z.string().nullable(),
    colour: z.string().nullable().describe("The stream's colour, by its key (teal, orange)"),
    icon: z.string().nullable().describe("The stream's icon, by its key (dumbbell, flame)"),
  })
  .nullable()
  .describe("The stream the class's class type is in; null when it is in none");

const waitlist = z
  .object({
    waiting: z.number().int().describe("How many wait for a place (never who)"),
    closesAt: z
      .string()
      .nullable()
      .describe("When the waitlist stops moving people in (ISO 8601); null when not known"),
    way: z
      .enum(["next", "ask", "all"])
      .optional()
      .describe(
        "What happens to a place that comes free before then. next: the next person is booked in. " +
          "ask: they are asked, and it is kept while they decide. all: everyone waiting is told, " +
          "and the first to say yes has it",
      ),
    answerMinutes: z
      .number()
      .nullable()
      .optional()
      .describe("With ask: how many minutes someone asked has to say yes"),
    most: z.number().nullable().optional().describe("The most who may wait; null for no limit"),
    freeMinutes: z
      .number()
      .nullable()
      .optional()
      .describe("Moved in late, for how many minutes they may still cancel for free, if set"),
  })
  .nullable()
  .describe("The class's waitlist, as the host tells anyone; null when the host gave none");

export const forPerson = z
  .string()
  .min(1)
  .max(64)
  .optional()
  .describe(
    "A child of theirs to book for instead (a dependant the business linked to them; see family). " +
      "The child's own membership or pass pays, never the parent's.",
  );

export const classOutput = z.object({
  id: z.string(),
  title: z.string().nullable().describe("The class's name (its class type's, unless renamed)"),
  classType: z.string().nullable(),
  stream: streamOf,
  startsAt: z.string().nullable().describe("When it starts (ISO 8601, UTC)"),
  endsAt: z.string().nullable(),
  timeZone,
  location: named.describe("The location it is at; null when the business has one"),
  room: named,
  staffMember: named.and(z.object({ photo: z.string().nullable() }).partial()).nullable(),
  notes: z.string().nullable(),
  places,
  waitlist,
  ages: z
    .string()
    .nullable()
    .describe('Who it is for by age: "Ages 6 to 12", "16 and over"; null when for everyone'),
  adult: adultAsked,
  watching: z
    .string()
    .nullable()
    .describe("Anyone may come and watch, in the business's words; null when nothing is said"),
  // Stage 157: what somebody needs first, and a class type that is asked for.
  needs: needsLine,
  askFirst: z
    .boolean()
    .describe(
      "Nobody books it themselves: they ask for a place (askPlace) and staff say yes or no",
    ),
  asked: askOf,
  turnUp: z
    .boolean()
    .describe("Nobody books it: whoever comes is ticked in when they arrive (stage 173)"),
  cancelBy: z
    .string()
    .nullable()
    .describe(
      "Until when a place booked now may be cancelled in time, giving the class back (ISO 8601, " +
        "as the host works it out); null when not known. Later a cancel is late.",
    ),
  // Stage 154, a timetable members can read.
  state: z.enum(["scheduled", "cancelled"]).describe("Cancelled: it is off, and is not booked"),
  running: z.boolean().describe("It has started and not ended: it can no longer be booked"),
  cancelled: z
    .object({
      reason: z.string().nullable().describe("What the business wrote for customers"),
      next: z
        .object({ id: z.string(), startsAt: z.string(), timeZone })
        .nullable()
        .describe("The next class of its kind after it; null when none is on the timetable"),
    })
    .nullable()
    .describe("Only of a cancelled class"),
  standsInFor: named.describe("Who usually takes it, when its staff member is standing in"),
  labels: z.array(z.object({ id: z.string(), name: z.string() })).describe("The business's words"),
  online: z
    .object({
      only: z.boolean().describe("Online only; otherwise in the room or online"),
      opensAt: z.string().nullable().describe("From when whoever is booked is given the link"),
      closesAt: z.string().nullable(),
    })
    .nullable()
    .describe("Joined online; the link itself is joinLink's, for whoever is booked"),
  wetPlace: z.string().nullable().describe("Where it moves in wet weather"),
  opensAt: z
    .string()
    .nullable()
    .describe(
      "When booking opens for the person asking, by the class's rules and the plan or pass they " +
        "hold (ISO 8601); in the past once it is open, null when not known.",
    ),
});
export type ClassOut = z.infer<typeof classOutput>;

/** The ids a relation to many holds. */
const ids = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((id): id is string => typeof id === "string") : [];

/** Whether a class is joined online: its own answer, else its class type's (index.ts). */
const onlineMode = (
  klass: Record<string, unknown>,
  type: Record<string, unknown> | undefined,
): string => text(klass.online) ?? text(type?.online) ?? "in_person";

/** Records of `object` by id, through a read operation the caller may use (public, my or staff's). */
export async function byIds(
  ctx: Ctx,
  operation: "public.list" | "my.list" | "record.list",
  object: string,
  ids: (string | null)[],
): Promise<Map<string, Record<string, unknown>>> {
  const wanted = [...new Set(ids.filter((id): id is string => Boolean(id)))];
  if (!wanted.length) return new Map();
  const found = await ctx.ops.call<ListShape>(operation, {
    object,
    filter: { field: "id", op: "in", value: wanted },
    limit: Math.min(wanted.length, 200),
  });
  return new Map(found.items.map((item) => [item.id, item.values]));
}

/**
 * The stream of each class type named, by the class type's id: read through the caller's own read
 * (the public's or staff's), so nobody is told of a stream they may not read. A stream that was
 * deleted answers none.
 */
async function streamsOf(
  ctx: Ctx,
  operation: "public.list" | "record.list",
  types: Map<string, Record<string, unknown>>,
): Promise<Map<string, NonNullable<z.infer<typeof streamOf>>>> {
  const found = await byIds(
    ctx,
    operation,
    STREAM,
    [...types.values()].map((type) => text(type.stream)),
  );
  const out = new Map<string, NonNullable<z.infer<typeof streamOf>>>();
  for (const [typeId, type] of types) {
    const id = text(type.stream);
    const stream = id ? found.get(id) : undefined;
    if (id && stream) {
      out.set(typeId, {
        id,
        name: text(stream.name),
        colour: text(stream.colour),
        icon: text(stream.icon),
      });
    }
  }
  return out;
}

/**
 * What the host says of a class's places, as an outsider may be told (`show: "exact"`: how many
 * are left, of how many), of its waitlist (how many wait, never who, and when it stops moving
 * people in) and until when a place booked now is cancelled in time.
 */
async function placesOf(
  ctx: Ctx,
  id: string,
): Promise<Pick<ClassOut, "places" | "waitlist" | "cancelBy"> & { link: LinkTimes | null }> {
  const view = await ctx.ops.call<{
    status: "available" | "low" | "sold_out";
    available?: number | null;
    places?: number | null;
    waitlist?: NonNullable<ClassOut["waitlist"]>;
    requests?: Record<string, string | null>;
    gives?: { onlineLink?: LinkTimes };
  }>("capacity.get", { object: CLASS, id });
  return {
    places: {
      status: view.status,
      ...(view.available === undefined ? {} : { available: view.available }),
      ...(view.places === undefined ? {} : { places: view.places }),
    },
    waitlist: view.waitlist ?? null,
    cancelBy: view.requests?.cancel ?? null,
    link: view.gives?.onlineLink ?? null,
  };
}

/**
 * The locations' names by id, as the caller is told them. Empty while the business has one: it is
 * never said then (stage 168).
 */
export async function locationsOf(
  ctx: Ctx,
  operation: "public.list" | "location.list",
  classes: RecordShape[],
): Promise<Map<string, string>> {
  if (!classes.some((c) => text(c.values.location))) return new Map();
  if (operation === "location.list") {
    const { items } = await ctx.ops.call<{ items: { id: string; name: string; state: string }[] }>(
      operation,
      {},
    );
    const open = items.filter((l) => l.state === "open").length;
    return new Map(open > 1 ? items.map((l) => [l.id, l.name]) : []);
  }
  const { items } = await ctx.ops.call<ListShape>(operation, { object: LOCATION, limit: 100 });
  return new Map(items.length > 1 ? items.map((l) => [l.id, text(l.values.name) ?? ""]) : []);
}

/**
 * Where something new is: the location named, or nothing when its room says it or the business has
 * one open location (the host fills both), else the first one open, the main one first.
 */
async function placeOf(
  ctx: Ctx,
  input: { location?: string; roomId?: string },
): Promise<{ location?: string }> {
  if (input.location) return { location: input.location };
  if (input.roomId) return {};
  const { items } = await ctx.ops.call<{ items: { id: string; state: string }[] }>(
    "location.list",
    {},
  );
  const open = items.filter((l) => l.state === "open");
  return open.length > 1 ? { location: open[0]?.id } : {};
}

/** Where something is, as it is said; null when it is not. */
export const placeIn = (found: Map<string, string>, value: unknown) => {
  const id = text(value);
  return id && found.size ? { id, name: found.get(id) ?? null } : null;
};

/** When a class's online link opens and closes, as the host works it out (ADR 2141). */
interface LinkTimes {
  opensAt: string | null;
  closesAt: string | null;
}

/** For each cancelled class, the next of its class type after it that is still on. */
async function nextOfKind(
  ctx: Ctx,
  classes: RecordShape[],
): Promise<Map<string, { id: string; startsAt: string; timeZone: string | null }>> {
  const out = new Map<string, { id: string; startsAt: string; timeZone: string | null }>();
  const off = classes.filter((c) => text(c.values.state) === "cancelled");
  if (!off.length) return out;
  const now = new Date().toISOString();
  const after = (klass: RecordShape) => {
    const startsAt = text(klass.values.startsAt) ?? now;
    return [startsAt, now].sort().at(-1) as string;
  };
  const kinds = new Map<string, RecordShape[]>();
  for (const type of new Set(off.map((c) => text(c.values.classType)))) {
    if (!type) continue;
    const from = off
      .filter((c) => text(c.values.classType) === type)
      .map(after)
      .sort()[0];
    const page = await ctx.ops.call<ListShape>("public.list", {
      object: CLASS,
      filter: {
        and: [
          { field: "classType", op: "eq", value: type },
          { field: "state", op: "eq", value: "scheduled" },
          { field: "startsAt", op: "gt", value: from },
        ],
      },
      sort: { field: "startsAt", direction: "asc" },
      limit: 100,
    });
    kinds.set(type, page.items);
  }
  for (const klass of off) {
    const next = kinds
      .get(text(klass.values.classType) ?? "")
      ?.find((c) => (text(c.values.startsAt) ?? "") > after(klass));
    const startsAt = text(next?.values.startsAt);
    if (next && startsAt) {
      out.set(klass.id, { id: next.id, startsAt, timeZone: text(next.values.timezone) });
    }
  }
  return out;
}

/** A class's labels: its class type's, then its own. */
const labelIds = (klass: RecordShape, types: Map<string, Record<string, unknown>>): string[] => [
  ...new Set([
    ...ids(types.get(text(klass.values.classType) ?? "")?.labels),
    ...ids(klass.values.labels),
  ]),
];

/** A class type's ages in words, from what the caller may read of it. */
const agesOf = (type: Record<string, unknown> | undefined) =>
  type ? ageWords(ageRange(type.agesFrom, type.agesTo, type.agesIn)) : null;

/** What a class type says of watching: its own words, or that people can. */
const watchingOf = (type: Record<string, unknown> | undefined) =>
  type && flag(type.watchers) ? (text(type.watchersNote) ?? "You can come and watch.") : null;

export async function describeClasses(
  ctx: Ctx,
  classes: RecordShape[],
  person?: string,
): Promise<ClassOut[]> {
  const ids = (of: (values: Record<string, unknown>) => unknown[]) =>
    classes.flatMap((c) => of(c.values).map(text));
  // What does not wait on another read goes together: a timetable is read at every press of a day.
  const [staffMembers, rooms, types, locations, next, placed] = await Promise.all([
    // Coaches and rooms are public (their names); a class's other people are never read here. Who
    // usually takes it too: named when somebody stands in (stage 154).
    byIds(
      ctx,
      "public.list",
      STAFF_MEMBER,
      ids((v) => [v.staffMember, v.usualStaffMember]),
    ),
    byIds(
      ctx,
      "public.list",
      ROOM,
      ids((v) => [v.room]),
    ),
    // A class type the public can book shows its name and stream (ADR 1350); one booked by staff
    // only is not read here, so its class shows with no stream.
    byIds(
      ctx,
      "public.list",
      CLASS_TYPE,
      ids((v) => [v.classType]),
    ),
    locationsOf(ctx, "public.list", classes),
    nextOfKind(ctx, classes),
    Promise.all(classes.map((c) => placesOf(ctx, c.id))),
  ]);
  // Whose they are: the child named, else the customer; nobody for a visitor (stage 157).
  let own: Promise<string | null> | null = null;
  const whose = () => {
    own ??= person
      ? Promise.resolve(person)
      : ctx.caller?.kind === "customer"
        ? familyOf(ctx).then((family) => family.self.personId)
        : Promise.resolve(null);
    return own;
  };
  const askedFor = classes.filter((c) => flag(types.get(text(c.values.classType) ?? "")?.askFirst));
  const now = Date.now();
  const [streams, adults, labels, needs, asks, entries] = await Promise.all([
    streamsOf(ctx, "public.list", types),
    adultsAsked(ctx, CLASS_TYPE, [...types.keys()]),
    byIds(
      ctx,
      "public.list",
      LABEL,
      classes.flatMap((c) => labelIds(c, types)),
    ),
    needsLines(ctx, CLASS_TYPE, types, whose),
    askedFor.length ? whose().then((id) => asksOf(ctx, askedFor, id)) : new Map<string, AskOf>(),
    // A class that is off is not booked, so nobody is told when it opens.
    entriesOf(
      ctx,
      classes.filter((c) => text(c.values.state) !== "cancelled").map((c) => c.id),
      { person },
    ),
  ]);
  const out: ClassOut[] = [];
  for (const [at, klass] of classes.entries()) {
    const v = klass.values;
    const staffMemberId = text(v.staffMember);
    const roomId = text(v.room);
    const staffMember = staffMemberId ? staffMembers.get(staffMemberId) : undefined;
    const room = roomId ? rooms.get(roomId) : undefined;
    const usual = text(v.usualStaffMember);
    const cancelled = text(v.state) === "cancelled";
    const mode = onlineMode(v, types.get(text(v.classType) ?? ""));
    const turnUp = flag(types.get(text(v.classType) ?? "")?.turnUp);
    const { link, ...counts } = placed[at] as (typeof placed)[number];
    out.push({
      id: klass.id,
      title: text(v.title) ?? text(klass.title),
      classType: text(v.classType),
      stream: streams.get(text(v.classType) ?? "") ?? null,
      ages: agesOf(types.get(text(v.classType) ?? "")),
      adult: adults(text(v.classType)),
      watching: watchingOf(types.get(text(v.classType) ?? "")),
      needs: needs.get(text(v.classType) ?? "") ?? null,
      askFirst: flag(types.get(text(v.classType) ?? "")?.askFirst),
      asked: asks.get(klass.id) ?? null,
      startsAt: text(v.startsAt),
      endsAt: text(v.endsAt),
      timeZone: text(v.timezone),
      location: placeIn(locations, v.location),
      room: roomId ? { id: roomId, name: text(room?.name) } : null,
      staffMember: staffMemberId
        ? { id: staffMemberId, name: text(staffMember?.name), photo: text(staffMember?.photo) }
        : null,
      notes: text(v.notes),
      ...counts,
      // Nobody books one people just turn up to, so nobody waits for it to open.
      opensAt: turnUp ? null : (entries.get(klass.id)?.opensAt ?? null),
      turnUp,
      state: cancelled ? "cancelled" : "scheduled",
      running:
        !cancelled &&
        Date.parse(text(v.startsAt) ?? "") <= now &&
        Date.parse(text(v.endsAt) ?? "") > now,
      cancelled: cancelled
        ? { reason: text(v.membersReason), next: next.get(klass.id) ?? null }
        : null,
      // Only when somebody else takes it: a class nobody has been found for stands for nobody.
      standsInFor:
        usual && staffMemberId && usual !== staffMemberId && staffMembers.has(usual)
          ? { id: usual, name: text(staffMembers.get(usual)?.name) }
          : null,
      labels: labelIds(klass, types).flatMap((id) => {
        const name = text(labels.get(id)?.name);
        return name ? [{ id, name }] : [];
      }),
      online: link ? { only: mode === "only", ...link } : null,
      wetPlace: text(v.wetPlace),
    });
  }
  return out;
}

// --- Why the host refused -------------------------------------------------------------------------

const refusalReason = z
  .enum([
    "not_open",
    "closed",
    "staff_only",
    "no_use",
    "not_in_plan",
    "already_booked",
    "full",
    "too_late",
    "not_found",
    "changed",
    "not_running",
    "person_exists",
    "possible_duplicates",
    "waitlist_closed",
    "waitlist_full",
    "gone",
    "not_waiting",
    "no_drop_in",
    "not_in_app",
    "being_paid",
    "ask_desk",
    "try_later",
    "not_online",
    "used_up",
    "overlap",
    "in_row",
    "most_in_day",
    "most_at_once",
    ...AGE_RULES,
    ...ADULT_REFUSALS,
    "adult_gear",
    "needs",
    "ask_first",
    "said_no",
    "on_hold",
    "limited",
    "gear",
  ])
  .describe(
    "needs: they need a level or a skill first (see needs: what, and where they get it). " +
      "ask_first: nobody books it themselves; ask for a place with askPlace. " +
      "said_no: they asked for a place in this class and staff said no. " +
      "gear: it needs something they have not said how they have (see whatToBring), or a way that " +
      "is no longer offered: ask again with gear. " +
      "used_up: their plan's or pass's classes for that week, month or in all are used (see offer). " +
      "overlap: they are in another class at the same time. in_row: straight before or after " +
      "another, and two in a row is not allowed. most_in_day, most_at_once: they have as many " +
      "classes booked as one person may, on that day or in all. " +
      "ages: the class is for other ages (see ages, and message says how old they are). " +
      "birth_date_needed: the class has ages and no date of birth is held (see ages): the customer " +
      "gives it once, staff add it to the person, then try again. " +
      "adult_needed: they are under the age an adult must be with them at (see adult: who can come); " +
      "ask who, then book with adult. adult_is_child: the one named is under 18. adult_full: that " +
      "adult has as many children in the class as one can bring. adult_place: the adult needs a " +
      "place too and cannot have one, so neither is booked. tick_needed: the business's words " +
      "(adult.tick) are to be ticked first; book with ticked. adult_has_children: children are " +
      "there with them (adult.children): cancel those too, or choose another adult first. " +
      "adult_gear: the adult (adult.personId) has a place too and has not said how they have what " +
      "it needs (see whatToBring): book again with adult.gear. " +
      "on_hold: the person's bookings are on hold (until when, in message). limited: it is outside " +
      "what this one person can book. Staff may book them anyway when anyway names a code. " +
      "no_drop_in: the class cannot be paid for online (no drop-in price). not_in_app: it is " +
      "not paid for in the app (used online, or the business has that turned off). being_paid: " +
      "their payment for it is going through. ask_desk: the address " +
      "given cannot be used. try_later: too many places are held for payment just now. " +
      "waitlist_closed: the class is full and it is too close to the start to wait for a place " +
      "(nobody is moved in from the waitlist then). waitlist_full: as many wait as may. gone: " +
      "the place that came free went to someone else; they are still on the waitlist. " +
      "not_waiting: they are not on its waitlist now. " +
      "not_open: booking has not opened yet (see opensAt). closed: booking has closed. " +
      "not_online: this class is not joined online. " +
      "not_running: the class was cancelled or is over. person_exists: someone on file has that " +
      "email (see people). possible_duplicates: people on file may be this person (see people; " +
      "book one of them, or ask again with confirmNew). " +
      "staff_only: this class is booked by the business. no_use: nothing the " +
      "customer holds can pay for it (see detail, and offers: what on sale covers it). not_in_plan: " +
      "what they hold does not work at the class's location (see plans, what they could have that " +
      "does). already_booked: they already have a place. " +
      "full: no places left. too_late: the class has started, so it cannot be cancelled. " +
      "not_found: no such class or booking of theirs. changed: it changed meanwhile; try again.",
  );

export const refused = z.object({
  result: z.literal("refused"),
  reason: refusalReason,
  message: z.string(),
  detail: z
    .string()
    .nullable()
    .describe("The host's reason for an allowance refusal (no_uses_left, ended, not_covered…)"),
  opensAt: z.string().nullable(),
  closesAt: z.string().nullable(),
  until: z.string().nullable().optional().describe("For on_hold and limited: until when, if known"),
  anyway: z
    .enum(PERSON_RULES)
    .nullable()
    .optional()
    .describe(
      "For on_hold and limited: the code to name in anyway.rules to ask again, with a reason; " +
        "null when the caller may not",
    ),
  people: z
    .array(z.object({ id: z.string(), name: z.string(), reasons: z.array(z.string()) }))
    .optional()
    .describe("For person_exists and possible_duplicates: who is already on file"),
  offer: planOffer.optional(),
  offers: z.array(covering).optional().describe("For no_use: the plans and passes that cover it"),
  ages: agesRefusal.optional(),
  adult: adultRefusal.optional(),
  plans: z
    .array(z.object({ object: z.string(), id: z.string(), name: z.string() }))
    .optional()
    .describe("For not_in_plan: the plans and passes on sale to them that work there"),
  needs: needsRefusal.optional(),
});
export type Refused = z.infer<typeof refused>;

/** What a host refusal says of itself (its rule, reason…); nothing for any other error. */
export function detailsOf(error: unknown): Record<string, unknown> {
  if (!(error instanceof OpsCallError)) return {};
  const { details } = error;
  return typeof details === "object" && details !== null
    ? (details as Record<string, unknown>)
    : {};
}

/** A rule about the person that refused, with the host's own sentence; null for any other. */
export function personRuleOf(error: OpsCallError) {
  const details = detailsOf(error);
  const rule = PERSON_RULES.find((one) => one === details.rule);
  return (
    rule && {
      reason: rule === "person_on_hold" ? ("on_hold" as const) : ("limited" as const),
      message: error.message,
      until: text(details.until),
      anyway: details.anyway === true ? rule : null,
    }
  );
}

/** The plans a "Not in your plan" refusal names, as the host gives them. */
const plansIn = (value: unknown) =>
  (Array.isArray(value) ? (value as Record<string, unknown>[]) : []).map((p) => ({
    object: String(p.object ?? ""),
    id: String(p.id ?? ""),
    name: String(p.title ?? ""),
  }));

/** A refusal answered with no booking times (a refusal the host gave times for is refusalOf's). */
export const refuse = <R extends string>(reason: R, message: string) => ({
  result: "refused" as const,
  reason,
  message,
  detail: null,
  opensAt: null,
  closesAt: null,
});

/** On hold, read before the booking's own rules are shown: the answer the host's refusal gives. */
const heldRefusal = (ctx: Ctx, held: HeldNow): Refused => ({
  ...refuse("on_hold", held.message),
  until: held.until,
  anyway:
    ctx.caller?.kind === "staff" && ctx.caller.actor === "human"
      ? ("person_on_hold" as const)
      : null,
});

/**
 * A refused booking in words (stage 153): when booking opens for them, the limit it would pass or
 * the plan they have used up, else what refusalOf says of any refusal. `forPersonId` is who the
 * booking is for when it is not the caller's own; staff are always told of somebody else.
 */
export async function bookingRefusal(
  ctx: Ctx,
  error: unknown,
  classId: string,
  forPersonId?: string,
): Promise<Refused> {
  const pair = pairRefusal(error);
  if (pair) {
    return { ...refuse(pair.reason, pair.message), ...(pair.adult ? { adult: pair.adult } : {}) };
  }
  const details = detailsOf(error);
  const told = forPersonId || ctx.caller?.kind === "staff" ? "them" : "you";
  const opensAt = text(details.opensAt);
  const worded =
    details.rule === "state_window_not_open" && opensAt
      ? await notOpen(ctx, classId, opensAt, forPersonId)
      : details.rule === "allowance" && details.reason === "no_uses_left"
        ? await usedUp(ctx, classId, details, told)
        : limitRefusal(details, told);
  if (!worded) return (await whoRefusal(ctx, error, classId)) ?? refusalOf(error, "book");
  return {
    ...refuse(worded.reason, worded.message),
    detail: details.rule === "allowance" ? text(details.reason) : null,
    opensAt,
    closesAt: text(details.closesAt),
    ...(worded.offer ? { offer: worded.offer } : {}),
  };
}

/** Refusals said better by what they hold than by what is on sale (ADR 2423). */
const SAID_BY_THE_PASS = new Set([
  "not_at_location",
  "not_started",
  "past_days",
  "too_early",
  "not_theirs",
]);

/**
 * A refusal about who a class is for (stage 157): what they need first, that its places are asked
 * for, or which plans and passes it is in. Null for any other.
 */
async function whoRefusal(ctx: Ctx, error: unknown, classId: string): Promise<Refused | null> {
  const needs = await needsRefused(ctx, error);
  if (needs) return { ...refuse(needs.reason, needs.message), needs: needs.needs };
  const details = detailsOf(error);
  if (details.rule === "state_staff_only") {
    const reads = readsOf(ctx);
    const klass = await readClass(ctx, reads.get, classId);
    const types = await byIds(ctx, reads.list, CLASS_TYPE, [text(klass?.classType)]);
    return [...types.values()].some((type) => flag(type.askFirst))
      ? refuse("ask_first", "Ask for a place in this one. The {term:business} says yes or no.")
      : null;
  }
  // A plan that isn't for this location is refused with what is on sale that works there (stage 168).
  // Nor is one whose own days or hours stand in the way: that is what they can do something about.
  if (details.rule === "allowance" && !SAID_BY_THE_PASS.has(String(details.reason))) {
    const plans = await notCovered(ctx, classId, details);
    return (
      plans && {
        ...refuse("no_use", plans.message),
        detail: text(details.reason),
        offers: plans.offers,
      }
    );
  }
  return null;
}

/** A host refusal as a member can be told it, or the error itself when it is not one. */
export function refusalOf(
  error: unknown,
  what: "book" | "cancel",
  expect?: "cancelled" | "late_cancelled",
): Refused {
  if (!(error instanceof OpsCallError)) throw error;
  const details = detailsOf(error);
  const rule = typeof details.rule === "string" ? details.rule : "";
  // Something must be agreed to first, or what is due changed while booking (stage 44, ADR
  // 0644): the host's own refusal goes back as it is, with its documents, so the block shows
  // what is due inline (the agreements entry in @composable-os/client reads it) and, for a
  // change, asks again and tries once more. Never dressed up as "changed".
  if (rule === "agreements_due" || rule === "agreements_changed") throw error;
  // A parent or guardian signs first (ADR 2232): back as it is too, and their screen answers it.
  if (rule === "guardian_signs") throw error;
  const person = personRuleOf(error);
  if (person) {
    return { result: "refused", detail: null, opensAt: null, closesAt: null, ...person };
  }
  const aged = agesRefusalOf(error);
  if (aged) return { ...refuse(aged.reason, aged.message), ages: aged.ages };
  const adult = adultRefusalOf(error);
  if (adult) return { ...refuse(adult.reason, adult.message), adult: adult.adult };
  const pair = pairRefusal(error);
  if (pair) {
    return { ...refuse(pair.reason, pair.message), ...(pair.adult ? { adult: pair.adult } : {}) };
  }
  const times = {
    opensAt: text(details.opensAt),
    closesAt: text(details.closesAt),
  };
  const out = (reason: Refused["reason"], message: string, detail: string | null = null) => ({
    result: "refused" as const,
    reason,
    message,
    detail,
    ...times,
  });
  if (error.code === "not_found") {
    // A Person they may not book for (not a child linked to them, or a link that has ended) is
    // answered as one that does not exist (ADR 0540).
    if (details.object === "person") {
      return out("not_found", "You cannot book for that person.");
    }
    return out("not_found", what === "book" ? "That class cannot be booked." : "No such booking.");
  }
  if (rule === "state_window_not_open") {
    // A cancel asked for as late, before the late point: it is in time, say so (not "opens").
    if (what === "cancel" && expect === "late_cancelled") {
      return out(
        "changed",
        "It is not late yet: cancelling now is in time and gives the class back. Look again.",
      );
    }
    return out("not_open", "Booking for this class has not opened yet.");
  }
  if (rule === "state_closed") {
    return out("not_running", "This class was cancelled or is over: it cannot be booked.");
  }
  if (rule === "person_exists" || rule === "possible_duplicates") {
    const people = Array.isArray(details.people)
      ? (details.people as { id?: unknown; title?: unknown; reasons?: unknown }[]).map((p) => ({
          id: String(p.id ?? ""),
          name: String(p.title ?? ""),
          reasons: Array.isArray(p.reasons) ? p.reasons.map(String) : [],
        }))
      : [];
    return {
      ...out(
        rule,
        rule === "person_exists"
          ? "Someone on file already has that email address: book them instead."
          : "This may be someone already on file: book them, or confirm this is someone new.",
      ),
      people,
    };
  }
  if (rule === "state_window_closed" || rule === "state_window_unknown") {
    // The business lets nobody cancel this late (ADR 2240): the host says since when.
    if (details.cancelRule === true) return out("too_late", error.message);
    return what === "book"
      ? out("closed", "Booking for this class has closed.")
      : out("too_late", "The class has started: it can no longer be cancelled.");
  }
  if (rule === "state_request_refused") {
    return out("too_late", "This booking can no longer be cancelled.");
  }
  if (rule === "state_staff_only") {
    return out("staff_only", "This class is booked by the {term:business}. Ask at the desk.");
  }
  if (rule === "allowance") {
    const reason = text(details.reason);
    if (reason === "not_at_location") {
      return { ...out("not_in_plan", error.message, reason), plans: plansIn(details.plans) };
    }
    return out("no_use", cannotPayWords(details), reason);
  }
  if (rule === "waitlist") {
    if (details.reason === "list_full") {
      return out("waitlist_full", "This class and its waitlist are full. Look for another class.");
    }
    return details.reason === "closed"
      ? out(
          "waitlist_closed",
          "This class is full, and it is too close to the start to join its waitlist.",
        )
      : out("changed", "A place came free meanwhile. Try booking again.");
  }
  if (rule === "unique") {
    return out("already_booked", "You already have a place in this class, or are waiting for one.");
  }
  if (rule === "capacity") return out("full", "This class is full.");
  // What it needs is not answered, or changed meanwhile (stage 179): the host's words say which.
  if (rule === "gear") return out("gear", error.message);
  if (rule === "claim_unless") {
    return out("not_online", "This class cannot be joined online. Book a place in it instead.");
  }
  // A cancel that found the booking already in a final state: another write moved it first (a
  // race). Any other undeclared move is a fault and is not dressed up as one.
  if (what === "cancel" && rule === "state_final") {
    return out("changed", "It changed meanwhile: it is no longer booked. Look again.");
  }
  if (error.code === "conflict") {
    return out("changed", "It changed while you were booking. Look again and try once more.");
  }
  throw error;
}

// --- The timetable (members and the public) --------------------------------------------------------

export const DAY = 86_400_000;

/** The parts of the day a member filters by, by the class's own clock. */
const DAY_PARTS = ["morning", "midday", "evening"] as const;
type DayPart = (typeof DAY_PARTS)[number];

/** Morning before 11 am, midday until 4 pm, evening from 4 pm. */
function dayPartOf(startsAt: string | null, zone: string | null): DayPart | null {
  if (!startsAt) return null;
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: zone ?? "UTC",
      hour: "2-digit",
      hourCycle: "h23",
    }).format(new Date(startsAt)),
  );
  return hour < 11 ? "morning" : hour < 16 ? "midday" : "evening";
}

/** The date a moment falls on by a zone's clock: "2026-02-03". */
export const localDateOf = (at: string, zone: string | null): string =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: zone ?? "UTC",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(at));

/** A date some days on: dates are counted, never clocks. */
const daysOn = (date: string, days: number): string =>
  new Date(Date.parse(`${date}T00:00:00.000Z`) + days * DAY).toISOString().slice(0, 10);

/** Everything a read answers, page by page: a filter is of the whole window, never of one page. */
export async function everyPage(
  ctx: Ctx,
  operation: "public.list" | "record.list",
  input: Record<string, unknown>,
) {
  const items: RecordShape[] = [];
  let cursor: string | null = null;
  // At most 2,000 classes: a window that wide is weeks of the busiest timetable.
  for (let page = 0; page < 10; page++) {
    const found: ListShape = await ctx.ops.call<ListShape>(operation, {
      ...input,
      limit: 200,
      ...(cursor ? { cursor } : {}),
    });
    items.push(...found.items);
    cursor = found.nextCursor ?? null;
    if (!cursor) break;
  }
  return items;
}

/** The records of `object` by id, however many. */
async function manyByIds(ctx: Ctx, object: string, wanted: (string | null)[]) {
  const all = [...new Set(wanted.filter((id): id is string => Boolean(id)))];
  const out = new Map<string, Record<string, unknown>>();
  for (let i = 0; i < all.length; i += 200) {
    const found = await byIds(ctx, "public.list", object, all.slice(i, i + 200));
    for (const [id, values] of found) out.set(id, values);
  }
  return out;
}

const someIds = z.array(z.string().min(1).max(64)).max(50).optional();
const choice = z.object({ id: z.string(), name: z.string() });

const locationInput = z
  .string()
  .min(1)
  .max(64)
  .optional()
  .describe("Only what is at this location; left out, every location's");

export const timetable = defineTool({
  description:
    "The business's timetable: its classes between two times (default: the next 7 days), " +
    "soonest first, each with its name, class type, start and end in its own time zone, staff member, " +
    "room, notes for customers, how many places are left of how many, how many wait and until " +
    "when its waitlist moves people in, and until when a place booked now is cancelled in " +
    "time. A class that is over is left out; one on now stays until it ends (running). A " +
    "cancelled one stays too (state cancelled), with what the business wrote for customers and " +
    "the next of its kind. A stand-in names who usually takes it (standsInFor). Filter by class " +
    "type, staff member, location, part of the day, label or online: a filter is of every class in the " +
    "window, total says how many match, and choices what there is to filter by. Only " +
    "what the public may read: never who is booked, nor an online class's link (joinLink). " +
    "Each class says when booking opens for the person asking, or for the child they book for " +
    "(forPersonId). The other booking rules are the host's: book answers with them. Read-only.",
  input: z.object({
    from: z.string().datetime().optional().describe("From this time (ISO 8601). Default: now"),
    to: z.string().datetime().optional().describe("Until this time. Default: 7 days after from"),
    classType: z.string().min(1).max(64).optional(),
    staffMember: z.string().min(1).max(64).optional(),
    location: locationInput,
    limit: z.number().int().min(1).max(100).default(50),
    forPersonId: forPerson,
    classTypes: someIds.describe("Any of these class types"),
    staffMembers: someIds.describe("Taken by any of these staff members"),
    times: z
      .array(z.enum(DAY_PARTS))
      .max(3)
      .optional()
      .describe("Any of these parts of the day: morning before 11 am, midday until 4 pm, evening"),
    labels: someIds.describe("With any of these labels, its own or its class type's"),
    online: z.boolean().optional().describe("True: only classes joined online, too or only"),
    skip: z
      .number()
      .int()
      .min(0)
      .max(2_000)
      .default(0)
      .describe("Matching classes to pass over: the last answer's next, for the rest"),
    day: z
      .string()
      .date()
      .optional()
      .describe("From this date (YYYY-MM-DD) by each class's own clock, in place of from and to"),
    days: z.number().int().min(1).max(62).optional().describe("With day: how many days. Default 1"),
  }),
  output: z.object({
    classes: z.array(classOutput),
    total: z.number().describe("Classes in the window that match, cancelled ones too"),
    next: z.number().nullable().describe("Pass back as skip for the rest; null: that is all"),
    dates: z
      .array(z.object({ date: z.string(), classes: z.number() }))
      .describe("Each date (YYYY-MM-DD) in the window with a class that matches, and how many"),
    choices: z
      .object({
        classTypes: z.array(choice),
        staffMembers: z.array(choice),
        labels: z.array(choice),
        online: z.boolean().describe("Some class is joined online"),
      })
      .describe("What the window's classes can be filtered by, whatever the filter now"),
  }),
  risk: "read",
  audiences: ["customer", "public"],
  async handler(input, ctx) {
    const now = new Date().toISOString();
    // Dates are the class's own, so a window of them is read a zone's width wider each way (no
    // clock is more than 14 hours from UTC) and each class is then asked its date.
    const until = input.day ? daysOn(input.day, input.days ?? 1) : null;
    const from = input.day
      ? new Date(Date.parse(`${input.day}T00:00:00.000Z`) - DAY).toISOString()
      : (input.from ?? now);
    const to = until
      ? new Date(Date.parse(`${until}T00:00:00.000Z`) + DAY).toISOString()
      : (input.to ?? new Date(Date.parse(from) + 7 * DAY).toISOString());
    const onDays = (c: RecordShape): boolean => {
      const [startsAt, zone] = [text(c.values.startsAt), text(c.values.timezone)];
      if (!input.day || !until || !startsAt) return true;
      const date = localDateOf(startsAt, zone);
      // One that began before midnight and is still on is on today's list.
      const on = startsAt <= now && localDateOf(now, zone) === input.day ? input.day : date;
      return on >= input.day && on < until;
    };
    // The seam decides which classes: a visitor reads none kept off the website, and none at all
    // of a timetable that is for members.
    const found = await everyPage(ctx, "public.list", {
      object: CLASS,
      filter: {
        and: [
          // Asked from now, one on now is on the list until it ends; one that is over never is.
          ...(input.day || input.from ? [{ field: "startsAt", op: "gte", value: from }] : []),
          { field: "startsAt", op: "lt", value: to },
          ...(input.location ? [{ field: "location", op: "eq", value: input.location }] : []),
          {
            or: [
              { field: "endsAt", op: "gt", value: now },
              {
                and: [
                  { field: "endsAt", op: "is_null" },
                  { field: "startsAt", op: "gte", value: now },
                ],
              },
            ],
          },
        ],
      },
      sort: { field: "startsAt", direction: "asc" },
    });
    const inWindow = found.filter(onDays);
    const types = await manyByIds(
      ctx,
      CLASS_TYPE,
      inWindow.map((c) => text(c.values.classType)),
    );
    const typeOf = (c: RecordShape) => types.get(text(c.values.classType) ?? "");
    const isOnline = (c: RecordShape) => onlineMode(c.values, typeOf(c)) !== "in_person";
    const any = (wanted: readonly string[] | undefined, has: (string | null)[]) =>
      !wanted?.length || has.some((one) => one !== null && wanted.includes(one));
    const both = (one: string | undefined, many: string[] | undefined) => [
      ...(one ? [one] : []),
      ...(many ?? []),
    ];
    const classTypes = both(input.classType, input.classTypes);
    const takenBy = both(input.staffMember, input.staffMembers);
    const matching = inWindow.filter(
      (c) =>
        any(classTypes, [text(c.values.classType)]) &&
        any(takenBy, [text(c.values.staffMember)]) &&
        any(input.labels, labelIds(c, types)) &&
        any(input.times, [dayPartOf(text(c.values.startsAt), text(c.values.timezone))]) &&
        (!input.online || isOnline(c)),
    );
    const dates = new Map<string, number>();
    for (const c of matching) {
      const startsAt = text(c.values.startsAt);
      if (!startsAt) continue;
      const date = localDateOf(startsAt, text(c.values.timezone));
      dates.set(date, (dates.get(date) ?? 0) + 1);
    }
    const page = matching.slice(input.skip, input.skip + input.limit);
    const reached = input.skip + page.length;
    const [staffMembers, labels] = await Promise.all([
      manyByIds(
        ctx,
        STAFF_MEMBER,
        inWindow.map((c) => text(c.values.staffMember)),
      ),
      manyByIds(
        ctx,
        LABEL,
        inWindow.flatMap((c) => labelIds(c, types)),
      ),
    ]);
    const chosen = (found: Map<string, Record<string, unknown>>) =>
      [...found]
        .flatMap(([id, values]) => (text(values.name) ? [{ id, name: String(values.name) }] : []))
        .sort((a, b) => a.name.localeCompare(b.name));
    return {
      classes: await describeClasses(ctx, page, input.forPersonId),
      total: matching.length,
      next: reached < matching.length ? reached : null,
      dates: [...dates].map(([date, classes]) => ({ date, classes })),
      choices: {
        classTypes: chosen(types),
        staffMembers: chosen(staffMembers),
        labels: chosen(labels),
        online: inWindow.some(isOnline),
      },
    };
  },
});

export const classGet = defineTool({
  description:
    "One class of the timetable: its name, class type, start and end in its own time " +
    "zone, staff member, room, notes for customers, how many places are left of how many, how many " +
    "wait and until when its waitlist moves people in, and until when a place booked now is " +
    "cancelled in time; whether it is cancelled, with what the business wrote for customers and " +
    "the next of its kind; who it is standing in for; its labels; whether it is joined online and " +
    "from when; and where it moves in the wet. Never who is booked, nor the online link " +
    "(joinLink). Read-only.",
  input: z.object({ classId: z.string().min(1).max(64) }),
  output: z.object({ class: classOutput }),
  risk: "read",
  audiences: ["customer", "public"],
  async handler(input, ctx) {
    const klass = await ctx.ops.call<RecordShape>("public.get", {
      object: CLASS,
      id: input.classId,
    });
    const [described] = await describeClasses(ctx, [klass]);
    return { class: described as ClassOut };
  },
});

// --- Booking and cancelling (a signed-in member) ----------------------------------------------------

interface FamilyShape {
  self: { personId: string; name: string };
  dependants: { personId: string; name: string }[];
}

/** The member and the children staff linked to them, as the host says (ADR 0540). */
export const familyOf = (ctx: Ctx) => ctx.ops.call<FamilyShape>("me.family", {});

export const family = defineTool({
  description:
    "Who the signed-in customer may book for: themselves, and the children (dependants) the business " +
    "has linked to them, each with their name and id. Pass a child's id as book's forPersonId " +
    "and mine's personId. Only the business's staff link a parent to a child. Read-only.",
  input: z.object({}),
  output: z.object({
    people: z.array(z.object({ personId: z.string(), name: z.string(), self: z.boolean() })),
  }),
  risk: "read",
  audiences: ["customer"],
  async handler(_input, ctx) {
    const found = await familyOf(ctx);
    return {
      people: [
        { ...found.self, self: true },
        ...found.dependants.map((d) => ({ ...d, self: false })),
      ],
    };
  },
});

export const booked = z.object({
  result: z.literal("booked"),
  bookingId: z.string(),
  classId: z.string(),
  holderId: z
    .string()
    .nullable()
    .describe("The membership or pass a use was spent from; null when paid at the desk"),
  freeUntil: z
    .string()
    .nullable()
    .optional()
    .describe(
      "Only for somebody who got their place from the waitlist close to the class: until when " +
        "they may still cancel for free (ISO 8601). Tell them",
    ),
});

const pending = z.object({
  result: z.literal("pending"),
  bookingId: z.string(),
  classId: z.string(),
  ...heldFields,
});

export const waiting = z.object({
  result: z.literal("waiting"),
  bookingId: z.string(),
  classId: z.string(),
  position: z.number().nullable().describe("Their place in the queue: 1 is next"),
  waiting: z.number().nullable().describe("How many are waiting, them included"),
  message: z.string(),
});

/** Where a waiting booking stands, as the host says (their own only, for a member). */
export async function positionOf(ctx: Ctx, bookingId: string) {
  const at = await ctx.ops.call<{ position: number | null; waiting: number | null }>(
    "waitlist.position",
    { object: BOOKING, id: bookingId },
  );
  return { position: at.position, waiting: at.waiting };
}

/**
 * Makes a booking through `operation` (my.create for a member, record.create for staff): booked
 * if a place is free, else, when asked, on the class's waitlist. Both are the host's to allow:
 * the places, and joining only while the class is full and before its cut-off. Joining spends
 * nothing, so someone whose booking was refused for want of a use may still wait on a full class
 * (decision 7: they are passed over at promotion if they still cannot pay). A place that came
 * free between the two is booked (once).
 */
export async function bookOrWait(
  ctx: Ctx,
  operation: "my.create" | "record.create",
  values: Record<string, unknown>,
  wait: boolean,
  forPersonId?: string,
): Promise<{ made: RecordShape; waiting: boolean }> {
  // For a member's dependant (ADR 0540): the host checks the link in the write.
  const whose = operation === "my.create" && forPersonId ? { forPersonId } : {};
  for (let attempt = 0; ; attempt++) {
    let refusal: unknown;
    try {
      const made = await ctx.ops.call<RecordShape>(operation, {
        object: BOOKING,
        values,
        ...whose,
      });
      return { made, waiting: false };
    } catch (error) {
      const { rule, forAdult } = detailsOf(error);
      // The adult's own place cannot be had: nobody waits, as neither is booked (ADR 2271).
      if (!wait || forAdult || (rule !== "capacity" && rule !== "allowance")) throw error;
      refusal = error;
    }
    try {
      const made = await ctx.ops.call<RecordShape>(operation, {
        object: BOOKING,
        values: { ...values, state: "waiting" },
        ...whose,
      });
      return { made, waiting: true };
    } catch (error) {
      const join = detailsOf(error);
      const first = detailsOf(refusal).rule;
      // Full a moment ago, and a place came free: book it (once).
      if (join.reason === "not_full" && first === "capacity" && attempt === 0) {
        continue;
      }
      // Nothing to pay with, and no waitlist to join (it is not full, or has closed): that is the
      // answer. Any other refusal of the join (already booked or waiting…) is the true reason.
      if (first === "allowance" && join.rule === "waitlist") throw refusal;
      throw error;
    }
  }
}

/**
 * A waiter takes a place: the one kept for them when they are being asked (ADR 2250), else one
 * free to anyone, which the host refuses (rule `capacity`) when there is none.
 */
export async function sayYes(
  ctx: Ctx,
  bookingId: string,
  gear?: z.infer<typeof gearIn>,
  adult?: AdultInput,
): Promise<z.infer<typeof booked>> {
  try {
    await ctx.ops.call("waitlist.answer", {
      object: BOOKING,
      id: bookingId,
      yes: true,
      ...(gear ? { gear } : {}),
      ...(adult ? { adult } : {}),
    });
  } catch (error) {
    const { rule, reason } = detailsOf(error);
    if (rule !== "waitlist" || (reason !== "not_asked" && reason !== "gone")) throw error;
    await ctx.ops.call("my.update", {
      object: BOOKING,
      id: bookingId,
      from: "waiting",
      values: { state: "booked", ...gearValues(gear), ...adultValues({ adult }) },
    });
  }
  const { values } = await ctx.ops.call<RecordShape>("my.get", { object: BOOKING, id: bookingId });
  return {
    result: "booked",
    bookingId,
    classId: text(values.class) ?? "",
    holderId: text(values.holder),
    freeUntil: text(values.freeUntil),
  };
}

/**
 * A member already waiting on the class asked to book it: when a place is free (after the
 * cut-off, after the queue was passed over, or more places), they take it themselves, spending
 * then; a place held for the queue is the host's to give (ADR 0520). Null when they are not
 * waiting on it; otherwise booked, or still waiting with where they stand.
 */
async function takeFreePlace(
  ctx: Ctx,
  classId: string,
  personId: string,
  gear?: z.infer<typeof gearIn>,
  /** Who comes with them now, when they say. */
  adult?: AdultInput,
): Promise<z.infer<typeof booked> | z.infer<typeof waiting> | null> {
  const mine = await ctx.ops.call<ListShape>("my.list", {
    object: BOOKING,
    filter: {
      and: [
        { field: "class", op: "eq", value: classId },
        { field: "person", op: "eq", value: personId },
        { field: "state", op: "eq", value: "waiting" },
      ],
    },
    limit: 1,
  });
  const queued = mine.items[0];
  if (!queued) return null;
  try {
    return await sayYes(ctx, queued.id, gear, adult);
  } catch (error) {
    if (detailsOf(error).rule !== "capacity") throw error;
    const at = await positionOf(ctx, queued.id);
    return {
      result: "waiting",
      bookingId: queued.id,
      classId,
      ...at,
      message: `You are already on this class's waitlist${at.position === null ? "" : `, number ${at.position} in line`}. No place is free for you yet.`,
    };
  }
}

const waitingMessage = (position: number | null) =>
  position === null
    ? "The class is full. You are on its waitlist."
    : `The class is full. You are number ${position} in line on its waitlist. Nothing is used from your membership or pass unless you get a place.`;

/** What bookOrWait made, as book and bookFor answer it: booked, or waiting with where they stand. */
export async function answerOf(
  ctx: Ctx,
  classId: string,
  { made, waiting: queued }: { made: RecordShape; waiting: boolean },
): Promise<z.infer<typeof booked> | z.infer<typeof waiting>> {
  if (!queued) {
    return {
      result: "booked",
      bookingId: made.id,
      classId,
      holderId: text(made.values.holder),
    };
  }
  const at = await positionOf(ctx, made.id);
  return {
    result: "waiting",
    bookingId: made.id,
    classId,
    ...at,
    message: waitingMessage(at.position),
  };
}

/** The states of a booking its customer is given the class's link in (index.ts, `gives`). */
const GIVEN_IN: ReadonlySet<string | null> = new Set(["booked", "attended"]);

/**
 * Makes a booking, joining online as asked. In an online-only class everyone joins online and
 * takes a place as any other, so the flag is dropped there: the host refuses it in any class that
 * is not here or online, and says a link's times only for one that is joined online.
 */
async function joining<T>(
  ctx: Ctx,
  classId: string,
  online: boolean,
  make: (online: boolean) => Promise<T>,
): Promise<T> {
  try {
    return await make(online);
  } catch (error) {
    if (!online || detailsOf(error).rule !== "claim_unless") throw error;
    if (!(await placesOf(ctx, classId)).link) throw error;
    return make(false);
  }
}

/** Refused as full with one place left: the child and the adult needed two, and have neither. */
async function noRoomForBoth(
  ctx: Ctx,
  error: unknown,
  input: { classId: string; adult?: unknown },
): Promise<Refused | null> {
  if (!input.adult || detailsOf(error).rule !== "capacity") return null;
  const { places } = await placesOf(ctx, input.classId);
  return places.available
    ? refuse("adult_place", "There isn't room for both of you. Neither is booked.")
    : null;
}

/** Whether a booking is to join online, as book, bookFor and buy take it (stage 154). */
const joinsOnline = z
  .boolean()
  .default(false)
  .describe(
    "Join online, taking no place in the room: only for a class that is here or online (its " +
      "online, not only). Everyone in an online-only class joins online, with it or without.",
  );

export const book = defineTool({
  description:
    "Book the signed-in customer into a class with what they already hold (a membership or a " +
    "pass): the host spends one use of the one whose use would lapse first, or of `holderId` " +
    "when they name one. No money moves. When the class is full they join its waitlist " +
    "(unless `waitlist` is false): that spends nothing until they have a place. What happens to a " +
    "place that comes free is the class's `waitlist.way` (see timetable): the next person is " +
    "booked in, or asked (see answerFreePlace), or everyone waiting is told. Asked again " +
    "by a customer already waiting, it books them if a place is free to them (never one held for " +
    "the queue), else says where they stand. Answers " +
    "booked, waiting (with their position), or refused with the reason the host gave: booking " +
    "not open yet (with when it opens), closed, booked by the business only, nothing to pay with, " +
    "already booked or waiting, full, or too close to the start to wait. A parent books a " +
    "child the business linked to them with forPersonId (see family): the same rules, and the " +
    "child's own membership or pass pays. A child under the age the class wants an adult at is " +
    "booked with adult; where the adult needs a place, both are booked together or neither is. " +
    "With payNow, in the phone app, it is paid for by card on its own instead: pending, with the " +
    "order to pay.",
  input: z.object({
    classId: z.string().min(1).max(64),
    forPersonId: forPerson,
    holderId: z
      .string()
      .min(1)
      .max(64)
      .optional()
      .describe("A membership or pass of theirs to spend, when they hold several"),
    waitlist: z
      .boolean()
      .default(true)
      .describe("When the class is full, join its waitlist (default) rather than be refused"),
    online: joinsOnline,
    ...withInput,
    gear: gearIn,
    payNow: payNowInput,
  }),
  output: z.union([booked, waiting, pending, refused]),
  risk: "write",
  audiences: ["customer"],
  async handler(input, ctx) {
    if (input.payNow) return payForOne(ctx, input);
    try {
      // The host sets whose it is (the caller), checks the class is one they may see, and holds
      // the windows, the staff-only rule, the place, the one-per-class rule, the spend and when
      // a waitlist may be joined.
      const made = await joining(ctx, input.classId, input.online, (online) =>
        bookOrWait(
          ctx,
          "my.create",
          {
            class: input.classId,
            ...(input.holderId ? { holder: input.holderId } : {}),
            ...(online ? { online: true } : {}),
            ...adultValues(input),
            ...gearValues(input.gear),
          },
          // Joining online takes no place, so there is never one to wait for.
          input.waitlist && !online,
          input.forPersonId,
        ),
      );
      return await answerOf(ctx, input.classId, made);
    } catch (error) {
      if (detailsOf(error).rule === "unique") {
        // Already waiting on it: take a free place if there is one (finding 5, ADR 0520).
        try {
          const whose = input.forPersonId ?? (await familyOf(ctx)).self.personId;
          const taken = await takeFreePlace(ctx, input.classId, whose, input.gear, input.adult);
          if (taken) return taken;
        } catch (inner) {
          return bookingRefusal(ctx, inner, input.classId, input.forPersonId);
        }
      }
      return bookingRefusal(ctx, error, input.classId, input.forPersonId);
    }
  },
});

/** One class held and its order started, for `book` with payNow (stage 171). */
async function payForOne(
  ctx: Ctx,
  input: { classId: string; forPersonId?: string; online: boolean; gear?: z.infer<typeof gearIn> },
): Promise<z.infer<typeof pending> | Refused> {
  const { classId, forPersonId } = input;
  try {
    const whose = forPersonId ?? (await familyOf(ctx)).self.personId;
    const held = await joining(ctx, classId, input.online, (online) =>
      holdToPay(ctx, {
        object: BOOKING,
        values: {
          class: classId,
          ...(online ? { online: true } : {}),
          ...gearValues(input.gear),
        },
        forPersonId,
        instead: [
          { field: "person", op: "eq", value: whose },
          { field: "class", op: "eq", value: classId },
        ],
      }),
    );
    return { ...held.said, bookingId: held.recordId, classId };
  } catch (error) {
    return dropInRefusal(error) ?? bookingRefusal(ctx, error, classId, forPersonId);
  }
}

/** Why one class could not be paid for on its own, or null when the reason is another. */
function dropInRefusal(error: unknown): Refused | null {
  if (!(error instanceof OpsCallError)) return null;
  const details = detailsOf(error);
  if (details.rule === "no_price" || details.rule === "not_for_sale") {
    return refuse("no_drop_in", "This class cannot be paid for online. Ask at the desk.");
  }
  if (details.rule === "online_only" || details.rule === "in_app_off") {
    return refuse("not_in_app", error.message);
  }
  if (details.reason === "payments_not_connected") {
    return refuse("not_in_app", "Card payments are not set up here yet. Ask at the desk.");
  }
  if (details.rule === "being_paid") return refuse("being_paid", error.message);
  if (details.rule === "try_later" || error.code === "rate_limited") {
    return refuse(
      "try_later",
      "Too many places are being held for payment just now: try again shortly.",
    );
  }
  if (details.rule === "buyer_unclear") {
    return refuse("ask_desk", "We could not tell who you are from that address. Ask at the desk.");
  }
  return details.field === "email" ? refuse("ask_desk", error.message) : null;
}

// --- A drop-in: one class paid for on the website (decision 8, ADR 0560) --------------------------

export const buy = defineTool({
  description:
    "Pay for one class (a drop-in), on the website: for a visitor, or a customer with nothing to " +
    "spend on it. The host makes the booking held while it is paid for (a place kept), prices it " +
    "from the class's drop-in price, and starts its order; nothing is paid here. The buyer then " +
    "calls order.checkout with the order's id (and a guest's token) to pay on the provider's " +
    "page: the verified payment books them; an order left unpaid expires after a few minutes and " +
    "the place goes back. The same rules as booking hold (when booking opens and closes, booked " +
    "by the business only, one booking per person per class); a full class is refused (only customers " +
    "with a membership or pass wait for a place). A signed-in customer buys as themselves, or for a " +
    "child the business linked to them (forPersonId; they pay, it is the child's booking); a guest " +
    "gives their email address. Cancelled in time, or by the business, the money goes back to the " +
    "card once a member of staff approves the refund; cancelled late, it is kept. A child with an " +
    "adult who needs a place is one order for two places. What they borrow " +
    "or buy for it (gear) is added to the one price. Amounts in the " +
    "currency's minor unit.",
  input: z.object({
    classId: z.string().min(1).max(64),
    forPersonId: forPerson,
    email: z.string().trim().max(320).optional().describe("A guest's email address"),
    agreements: z
      .array(z.record(z.string(), z.unknown()))
      .max(20)
      .optional()
      .describe(
        "A guest only: their acceptances of what is due, passed on to the host as they are (each " +
          "{ versionId, typedName, signature?, answers? }); the host checks and records them. A " +
          "signed-in customer agrees first.",
      ),
    online: joinsOnline,
    ...withInput,
    gear: gearIn,
  }),
  output: z.union([
    z.object({
      result: z.literal("pending"),
      bookingId: z.string(),
      classId: z.string(),
      orderId: z.string(),
      total: z.number(),
      currency: z.string(),
      expiresAt: z.string().nullable().describe("When the held place goes back if unpaid"),
      token: z.string().nullable().describe("A guest's key to this order, shown once"),
    }),
    refused,
  ]),
  risk: "write",
  audiences: ["customer", "public"],
  async handler(input, ctx) {
    try {
      // The host makes the booking, held, as the caller's own (or their child's), prices it, and
      // holds every rule: the class's windows and staff-only rule, its places, one per person.
      const order = await joining(ctx, input.classId, input.online, (online) =>
        ctx.ops.call<{
          id: string;
          total: number;
          currency: string;
          expiresAt: string | null;
          recordId: string;
          token: string | null;
        }>("order.startHeld", {
          object: BOOKING,
          values: {
            class: input.classId,
            ...(online ? { online: true } : {}),
            ...adultValues(input),
            ...gearValues(input.gear),
          },
          ...(input.forPersonId ? { forPersonId: input.forPersonId } : {}),
          ...(input.email === undefined ? {} : { email: input.email }),
          ...(input.agreements === undefined ? {} : { agreements: input.agreements }),
        }),
      );
      return {
        result: "pending" as const,
        bookingId: order.recordId,
        classId: input.classId,
        orderId: order.id,
        total: order.total,
        currency: order.currency,
        expiresAt: order.expiresAt,
        token: order.token ?? null,
      };
    } catch (error) {
      const both = await noRoomForBoth(ctx, error, input);
      if (both) return both;
      return dropInRefusal(error) ?? bookingRefusal(ctx, error, input.classId, input.forPersonId);
    }
  },
});

export const leaveWaitlist = defineTool({
  description:
    "Take the signed-in customer off a class's waitlist (one of their bookings that is waiting). " +
    "Nothing was spent, so nothing is given back. Refused when it is no longer waiting (they " +
    "were moved in meanwhile: cancel that booking instead).",
  input: z.object({ bookingId: z.string().min(1).max(64) }),
  output: z.union([z.object({ result: z.literal("left"), bookingId: z.string() }), refused]),
  risk: "write",
  audiences: ["customer"],
  async handler(input, ctx) {
    try {
      // From waiting, or not at all (ADR 0437): a promotion and a leave at once, one wins.
      await ctx.ops.call<RecordShape>("my.update", {
        object: BOOKING,
        id: input.bookingId,
        from: "waiting",
        values: { state: "left" },
      });
      return { result: "left" as const, bookingId: input.bookingId };
    } catch (error) {
      if (error instanceof OpsCallError && error.code === "conflict") {
        return refuse(
          "changed",
          "This booking is no longer waiting: look at it again (you may have been moved in).",
        );
      }
      return refusalOf(error, "cancel");
    }
  },
});

/** An adult's booking the children of `children` are there by: whose they are, to ask about. */
async function leavesChildren(ctx: Ctx, children: readonly RecordShape[]): Promise<Refused> {
  const { self, dependants } = await familyOf(ctx);
  const names = new Map([self, ...dependants].map((one) => [one.personId, one.name]));
  const theirs = children.map((child) => ({
    bookingId: child.id,
    name: names.get(text(child.values.person) ?? "")?.split(" ")[0] ?? "Someone",
  }));
  const said = namesList(theirs.map((one) => one.name));
  return {
    ...refuse(
      "adult_has_children",
      `${said} ${theirs.length === 1 ? "is" : "are"} there with you. Cancel ${said} too?`,
    ),
    adult: {
      personId: self.personId,
      name: self.name,
      self: true,
      under: null,
      most: null,
      place: true,
      adults: [],
      tick: null,
      children: theirs,
    },
  };
}

/** The first name of the child a booking is for, as their parent reads it; null for one's own. */
async function childOf(ctx: Ctx, booking: RecordShape): Promise<string | null> {
  const person = text(booking.values.person);
  const { self, dependants } = await familyOf(ctx);
  if (!person || person === self.personId) return null;
  return dependants.find((d) => d.personId === person)?.name.split(" ")[0] || null;
}

export const cancel = defineTool({
  description:
    "Cancel one of the signed-in customer's bookings. First without `confirm`: the host says " +
    "whether a cancel now is in time (`cancelled`, the class's use given back) or late " +
    "(`late_cancelled`, the use kept), by its clock. Then with `confirm: true` and `expect` set " +
    "to that answer: cancelled as said, or refused if it has become late meanwhile, so a customer " +
    "never loses a use they were told they would keep. A late cancel may also cost an amount " +
    "(`cost`, `fee`): send the fee they were told as `expectFee`, and a larger one is refused. " +
    "After the class starts, or once the business lets nobody cancel, it cannot be cancelled. " +
    "An adult children are there with is refused (adult_has_children) unless withChildren cancels " +
    "theirs too; a child's takes the place their adult has for them, at no fee of its own.",
  input: z.object({
    bookingId: z.string().min(1).max(64),
    confirm: z.boolean().default(false),
    expect: z
      .enum(["cancelled", "late_cancelled"])
      .optional()
      .describe("What the preview said; with confirm, cancel only into this state"),
    withChildren: z
      .boolean()
      .default(false)
      .describe("Cancel the children there with them too (adult_has_children)"),
    expectFee: z
      .number()
      .int()
      .min(0)
      .optional()
      .describe("The fee the preview said, in minor units; with confirm, never charge more"),
    expectMakeUp: z
      .boolean()
      .optional()
      .describe(
        "The preview said they get a make-up class; with confirm, refused if they don't now",
      ),
  }),
  output: z.union([
    z.object({
      result: z.enum(["preview", "cancelled", "late_cancelled"]),
      adultToo: z.boolean().describe("The adult's own place, booked for this child, goes too"),
      state: z.enum(["cancelled", "late_cancelled"]),
      late: z.boolean().describe("A late cancel keeps the use the booking spent"),
      dropIn: z
        .boolean()
        .describe("Paid for on its own: in time, the money goes back once staff approve it"),
      makeUp: makeUpGiven,
      message: z.string(),
      ...cancelCostOut.partial().shape,
    }),
    refused,
  ]),
  risk: "write",
  audiences: ["customer"],
  async handler(input, ctx) {
    // A drop-in (ADR 0560) gets its money back, not a use: read which this booking is.
    let dropIn = false;
    let adultToo: AdultToo | null = null;
    // Whom they bring to it, by first name: their places go too.
    let guests: string[] = [];
    // A parent cancelling a child's reads the child's name.
    let child: string | null = null;
    // What they get for each booking it cancels, where the business gives make-ups (stage 182): said
    // in place of the class going back or staying used, which it does not when they get one.
    let gives: CancelGives = NO_GIVES;
    const inTime = (done: boolean) =>
      dropIn
        ? done
          ? "Cancelled. Your payment is refunded to your card once the {term:business} approves it."
          : "Cancelling now is free: your payment is refunded to your card once the {term:business} approves it."
        : gives.instead
          ? done
            ? `Cancelled. ${gives.instead}`
            : gives.instead
          : done
            ? "Cancelled. The class is back on your membership or pass."
            : "Cancelling now is free: the class goes back on your membership or pass.";
    const say = (late: CancelCost | null, done: boolean, startsAt: string | null) => {
      const state = late ? ("late_cancelled" as const) : ("cancelled" as const);
      const words = [
        late
          ? done
            ? lateDone(late, child, gives.instead)
            : lateWords(late, startsAt, Date.now(), child, gives.instead)
          : inTime(done),
        gives.also,
        adultToo && goesToo(adultToo, done, late !== null),
        !done && guests.length && guestsGoToo(guests),
      ];
      return {
        result: done ? state : ("preview" as const),
        state,
        late: late !== null,
        dropIn,
        adultToo: adultToo !== null,
        makeUp: gives.own,
        message: words.filter(Boolean).join(" "),
        ...(late ? { cost: late.cost, fee: late.fee, freeUntil: late.freeUntil } : {}),
      };
    };
    try {
      const own = await ctx.ops.call<RecordShape>("my.get", {
        object: BOOKING,
        id: input.bookingId,
      });
      dropIn = text(own.values.dropInOrder) !== null;
      const children = await childrenThere(ctx, "my.list", own);
      if (children.length && !input.withChildren) return leavesChildren(ctx, children);
      const given = async (late: CancelCost | null, done: boolean): Promise<CancelGives> => {
        if (dropIn) return NO_GIVES;
        // Whose each is, where it takes a child's too; one of their own alone is just "you".
        const all = [own, ...children.filter((one) => text(one.values.state) !== "waiting")];
        const names = await Promise.all(all.map((one) => childOf(ctx, one)));
        return cancelGives(
          ctx,
          all.map((one, i) => ({ id: one.id, who: names[i] ?? null })),
          { state: late ? "late_cancelled" : "cancelled", done, comesBack: comesBack(late) },
        );
      };
      // The host's dry run: the state "cancel" would enter now (ADR 0503), whose place goes too (ADR
      // 2271), and what a late one costs (ADR 2240), with the children's there with them.
      const asked = async () => {
        const resolved = await ctx.ops.call<{
          state: string;
          adultToo: typeof adultToo;
          guests?: string[];
        }>("state.resolve", { object: BOOKING, id: input.bookingId, request: "cancel" });
        adultToo = resolved.adultToo;
        guests = resolved.guests ?? [];
        if (resolved.state !== "late_cancelled") return null;
        return costOfAll(
          await Promise.all([own, ...children].map((one) => costOfCancel(ctx, one.id))),
        );
      };
      if (!input.confirm) {
        const cost = await asked();
        if (cost) child = await childOf(ctx, own);
        gives = await given(cost, false);
        const classId = text(own.values.class);
        const klass =
          cost && classId ? (await byIds(ctx, "my.list", CLASS, [classId])).get(classId) : null;
        return say(cost, false, text(klass?.startsAt));
      }
      // Read before it is gone; whether it may be cancelled now is the cancel's own to say.
      const known = input.expect === "cancelled";
      const cost =
        known && !text(own.values.adult)
          ? null
          : await asked().catch((error) => {
              if (known && error instanceof OpsCallError) return null;
              throw error;
            });
      if (cost) child = await childOf(ctx, own);
      // Never more than they were told, a setting changed meanwhile included.
      if (!known && cost?.fee && input.expectFee !== undefined && cost.fee > input.expectFee) {
        return refuse("changed", "What cancelling costs has just changed. Look again.");
      }
      // Nor told of a make-up they no longer get.
      if (input.expectMakeUp) {
        const state = known || !cost ? ("cancelled" as const) : ("late_cancelled" as const);
        if (!(await makeUpFor(ctx, own.id, state, false)).makeUp) {
          return refuse("changed", "What you get for cancelling has just changed. Look again.");
        }
      }
      await cancelChildren(ctx, "my.update", children, input.expect ?? "cancel");
      // A place made for a child is given back with the last one's, so theirs may have gone already.
      if (children.length && flag(own.values.withChild)) {
        const now = await ctx.ops.call<RecordShape>("my.get", { object: BOOKING, id: own.id });
        if (isCancelled(now)) {
          const late = now.values.state === "late_cancelled" ? cost : null;
          gives = await given(late, true);
          return say(late, true, null);
        }
      }
      // From booked, or not at all (ADR 0437); into the state they were told, or the host's pick.
      const after = await ctx.ops.call<RecordShape>("my.update", {
        object: BOOKING,
        id: input.bookingId,
        from: "booked",
        values: { state: input.expect ?? "cancel" },
      });
      const late = after.values.state === "late_cancelled" ? cost : null;
      gives = await given(late, true);
      return say(late, true, null);
    } catch (error) {
      const refusal = refusalOf(error, "cancel", input.expect);
      // Asked for "in time" and it is now late: say so, so they can confirm the late cancel.
      if (refusal.reason === "too_late" && input.expect === "cancelled") {
        return {
          ...refusal,
          reason: "changed" as const,
          message: "Free cancelling has just ended. Look again to see what it does now.",
        };
      }
      return refusal;
    }
  },
});

/**
 * Until when cancelling a booked booking is in time, as the host would decide it now (the class's
 * start less its late-cancel time): null once a cancel would be late, or when it cannot be
 * cancelled at all.
 */
export async function cancelInTimeUntil(ctx: Ctx, bookingId: string): Promise<string | null> {
  try {
    const resolved = await ctx.ops.call<{ state: string; until?: string | null }>("state.resolve", {
      object: BOOKING,
      id: bookingId,
      request: "cancel",
    });
    return resolved.state === "cancelled" ? (resolved.until ?? null) : null;
  } catch (error) {
    if (error instanceof OpsCallError) return null;
    throw error;
  }
}

/**
 * Whether the business lets members change a booking at all (its setting), as the host answers for
 * one of theirs. Until when is the cancel's own time: both are free until the same moment.
 */
async function mayChange(ctx: Ctx, bookingId: string | undefined): Promise<boolean> {
  if (!bookingId) return false;
  try {
    await ctx.ops.call("state.resolve", { object: BOOKING, id: bookingId, request: "change" });
    return true;
  } catch (error) {
    if (!(error instanceof OpsCallError)) throw error;
    // Too late for this one says nothing of the others; turned off is every one of them.
    return detailsOf(error).rule === "state_window_closed";
  }
}

/** How many of a member's bookings `mine` reads at a time, and at most how many times. */
const MINE_PAGE = 100;
const MINE_PAGES = 10;
/** Booking opens at most 365 days before a class: an older booking is of no class to come. */
const BOOKED_AHEAD_MOST = 366 * DAY;

/**
 * A member's bookings (or a child's) with their classes, the newest made first. The host lists
 * them oldest first unless asked otherwise, so one page read that way is a long-standing member's
 * first bookings ever. For the ones still to come, pages are read until `limit` are found, the
 * bookings run out, or they are older than any class to come could be.
 */
async function myBookings(
  ctx: Ctx,
  whose: string,
  input: { state?: string | undefined; upcoming: boolean; limit: number },
): Promise<{
  items: RecordShape[];
  classes: Map<string, Record<string, unknown>>;
  types: Map<string, Record<string, unknown>>;
}> {
  const now = Date.now();
  const items: RecordShape[] = [];
  const classes = new Map<string, Record<string, unknown>>();
  // Their own read of the class types: one booked by staff only is theirs once they are booked.
  const types = new Map<string, Record<string, unknown>>();
  let cursor: string | null = null;
  for (let read = 0; read < MINE_PAGES; read++) {
    // The seam gives a member their own bookings and their children's only; the filter picks
    // whose of those (a Person they may not read gives nothing, as one that does not exist).
    const page: ListShape = await ctx.ops.call<ListShape>("my.list", {
      object: BOOKING,
      filter: {
        and: [
          { field: "person", op: "eq", value: whose },
          ...(input.state ? [{ field: "state", op: "eq", value: input.state }] : []),
        ],
      },
      sort: { field: "id", direction: "desc" },
      limit: input.upcoming ? MINE_PAGE : input.limit,
      ...(cursor ? { cursor } : {}),
    });
    // Their bookings' classes, whatever the class's state (customerVia), and only those.
    const found = await byIds(
      ctx,
      "my.list",
      CLASS,
      page.items.map((b) => text(b.values.class)).filter((id) => !id || !classes.has(id)),
    );
    for (const [id, values] of found) classes.set(id, values);
    const kinds = await byIds(
      ctx,
      "my.list",
      CLASS_TYPE,
      [...found.values()].map((c) => text(c.classType)).filter((id) => !id || !types.has(id)),
    );
    for (const [id, values] of kinds) types.set(id, values);
    for (const booking of page.items) {
      const startsAt = text(classes.get(text(booking.values.class) ?? "")?.startsAt);
      const klass = classes.get(text(booking.values.class) ?? "");
      // Only classes that have not started, unless they asked for every one; and one they are in
      // that is on now, when it is joined online: its link is given until it ends.
      const onNow =
        GIVEN_IN.has(text(booking.values.state)) &&
        klass !== undefined &&
        Date.parse(text(klass.endsAt) ?? "") > now &&
        onlineMode(klass, types.get(text(klass.classType) ?? "")) !== "in_person";
      if (!input.upcoming || (startsAt !== null && Date.parse(startsAt) > now) || onNow) {
        items.push(booking);
      }
    }
    cursor = page.nextCursor ?? null;
    if (!input.upcoming || !cursor || items.length >= input.limit) break;
    const oldest = text(page.items.at(-1)?.createdAt);
    if (oldest !== null && Date.parse(oldest) < now - BOOKED_AHEAD_MOST) break;
  }
  return { items: items.slice(0, input.limit), classes, types };
}

/**
 * Where a waiter stands with the last place that came free: asked and still in time, told of one
 * that is still free, or somebody else has it. null when there was none, or they said no to it.
 */
function placeFor(
  values: Record<string, unknown>,
  full: boolean,
): "asked" | "open" | "gone" | null {
  if (text(values.state) !== "waiting") return null;
  const answer = text(values.answer);
  const answerBy = text(values.answerBy);
  const askedAt = text(values.askedAt) ?? "";
  if ((text(values.toldAt) ?? "") > askedAt) return full ? "gone" : "open";
  if (answer === "no_answer") return "gone";
  if (!answerBy || answer) return null;
  return Date.parse(answerBy) > Date.now() ? "asked" : "gone";
}

/** The classes still to come whose places a member asked to be told of (ADR 2250). */
async function placeAlertsOf(ctx: Ctx, whose: string) {
  const page = await ctx.ops.call<ListShape>("my.list", {
    object: PLACE_BELL,
    filter: {
      and: [
        { field: "person", op: "eq", value: whose },
        { field: "active", op: "eq", value: true },
      ],
    },
    sort: { field: "id", direction: "desc" },
    limit: 100,
  });
  const classes = await byIds(
    ctx,
    "public.list",
    CLASS,
    page.items.map((bell) => text(bell.values.class)),
  );
  return page.items.flatMap(({ id, values }) => {
    const classId = text(values.class) ?? "";
    const klass = classes.get(classId);
    const startsAt = text(klass?.startsAt);
    if (!startsAt || Date.parse(startsAt) <= Date.now()) return [];
    const location = text(klass?.location);
    return [{ id, classId, startsAt, timeZone: text(klass?.timezone), location }];
  });
}

export const mine = defineTool({
  description:
    "The signed-in customer's own bookings, soonest class first: each with its state (booked, " +
    "waiting, cancelled, cancelled late…), for one waiting its place on the waitlist, the " +
    "membership or pass it spent from, and its class (name, start and end in its own time " +
    "zone, staff member, room, the stream it is in, whether it still runs), when it was booked and, while cancelling is in " +
    "time, until when (cancelBy; later a cancel is late), and until when it can be changed to " +
    "another time (changeBy). With personId, a child's the business linked to " +
    "them instead (see family). Only their own and their children's bookings exist here. " +
    "Read-only.",
  input: z.object({
    personId: z
      .string()
      .min(1)
      .max(64)
      .optional()
      .describe("A child of theirs (see family); left out, their own"),
    state: z
      .enum(["booked", "pending", "waiting", "cancelled", "late_cancelled", "left"])
      .optional(),
    upcoming: z
      .boolean()
      .default(true)
      .describe("Only classes that have not started, and one joined online until it ends"),
    limit: z.number().int().min(1).max(100).default(50),
  }),
  output: z.object({
    bookings: z.array(
      z.object({
        id: z.string(),
        personId: z.string().nullable().describe("Whose booking it is: theirs, or their child's"),
        state: z.string().nullable(),
        position: z
          .number()
          .nullable()
          .describe("While waiting: their place on the waitlist (1 is next); otherwise null"),
        place: z
          .enum(["asked", "open", "gone"])
          .nullable()
          .describe(
            "While waiting: asked, a place is kept for them until answerBy and they are asked if " +
              "they want it; open, they were told a place is free to whoever takes it first. " +
              "Either way, answer with answerFreePlace. gone: somebody else has the place they were " +
              "asked or told about. null when there is nothing to say",
          ),
        answerBy: z.string().nullable().describe("With place asked: say yes by (ISO 8601)"),
        fromWaitlist: z
          .boolean()
          .describe("While booked: the place came from the waitlist, without them booking it"),
        holderId: z.string().nullable(),
        bookedAt: z.string().nullable().describe("When the booking was made (ISO 8601)"),
        cancelBy: z
          .string()
          .nullable()
          .describe(
            "While booked: until when a cancel is in time and gives the class back (ISO 8601), as " +
              "the host says; null once a cancel would be late. With a place to answer, the same " +
              "for the place if they take it. null for any other",
          ),
        freeMinutes: z
          .number()
          .nullable()
          .describe(
            "With a place to answer that cancelBy is too late for: for how many minutes after " +
              "saying yes they may still cancel for free. Otherwise null",
          ),
        freeEnded: z
          .string()
          .nullable()
          .describe("While booked and a cancel would be late: when free cancelling ended"),
        cannotCancel: z
          .boolean()
          .describe("While booked: it can't be cancelled any more; staff may still"),
        changeBy: z
          .string()
          .nullable()
          .describe(
            "While booked: until when they may change it to another time for free (ISO 8601; see " +
              "changeOptions); null once it is too late, or where the business has it turned off",
          ),
        dropInOrderId: z
          .string()
          .nullable()
          .describe(
            "A drop-in's order (pending: pay it with order.checkout, or order.payInApp in the " +
              "app); null otherwise",
          ),
        classId: z.string().nullable(),
        title: z.string().nullable(),
        startsAt: z.string().nullable(),
        endsAt: z.string().nullable(),
        timeZone,
        classState: z.string().nullable().describe("scheduled, cancelled or done"),
        staffMember: z.string().nullable(),
        room: z.string().nullable(),
        location: named.describe("The location it is at; null when the business has one"),
        stream: streamOf,
        cancelledReason: z
          .string()
          .nullable()
          .describe("What the business wrote for customers when it cancelled the class"),
        standsInFor: z
          .string()
          .nullable()
          .describe("Who usually takes it, when the staff member is standing in"),
        online: z
          .object({
            joining: z
              .boolean()
              .describe("They join online; otherwise they have a place in the room"),
            opensAt: z.string().nullable().describe("From when joinLink gives them the link"),
            closesAt: z.string().nullable(),
          })
          .nullable()
          .describe("While booked into, or marked as come to, a class that is joined online"),
        adult: adultShown,
        withChild: z.boolean().describe("Their own place, there with a child"),
        asked: adultAsked,
      }),
    ),
    placeAlerts: z
      .array(
        z.object({
          id: z.string(),
          classId: z.string(),
          startsAt: z.string(),
          timeZone,
          location: z.string().nullable().describe("The id of the location it is at"),
        }),
      )
      .describe(
        "The full classes still to come that they asked to be told about if a place opens (see " +
          "tellMeIfPlaceOpens)",
      ),
  }),
  risk: "read",
  audiences: ["customer"],
  async handler(input, ctx) {
    const whose = input.personId ?? (await familyOf(ctx)).self.personId;
    const { items, classes, types } = await myBookings(ctx, whose, input);
    const waitingIds = items.filter((b) => b.values.state === "waiting").map((b) => b.id);
    const bookedIds = items.filter((b) => b.values.state === "booked").map((b) => b.id);
    // The stream each class is in, as the timetable shows it (ADR 1350).
    const [streams, adults, locations] = await Promise.all([
      streamsOf(ctx, "public.list", types),
      adultsAsked(ctx, CLASS_TYPE, [...types.keys()]),
      locationsOf(
        ctx,
        "public.list",
        [...classes].map(([id, values]) => ({ id, values })),
      ),
    ]);
    const [staffMembers, rooms, waitingAt, placeAlerts, inTimeUntil, changes] = await Promise.all([
      byIds(
        ctx,
        "public.list",
        STAFF_MEMBER,
        [...classes.values()].flatMap((c) => [text(c.staffMember), text(c.usualStaffMember)]),
      ),
      byIds(
        ctx,
        "public.list",
        ROOM,
        [...classes.values()].map((c) => text(c.room)),
      ),
      Promise.all(waitingIds.map((id) => positionOf(ctx, id))),
      placeAlertsOf(ctx, whose),
      // Until when a cancel is in time: the host's answer for each booked one (its windows).
      Promise.all(bookedIds.map((id) => cancelInTimeUntil(ctx, id))),
      mayChange(ctx, bookedIds[0]),
    ]);
    const cancelBy = new Map(bookedIds.map((id, i) => [id, inTimeUntil[i] ?? null]));
    // The few a cancel would be late for: since when, and whether it can be cancelled at all.
    const lateNow = new Map(
      await Promise.all(
        bookedIds
          .filter((id) => !cancelBy.get(id))
          .map(async (id) => [id, await costIfAny(ctx, id)] as const),
      ),
    );
    // When each online class's link opens, for the bookings that are given it.
    const linkTimes = new Map<string, LinkTimes>();
    // The class as it is for somebody taking a place now, for those with one to answer about.
    const now = Date.now();
    const offered = new Map<string, Awaited<ReturnType<typeof placesOf>>>();
    await Promise.all(
      items
        .filter((b) => placeFor(b.values, false))
        .map(async (b) => {
          const classId = text(b.values.class);
          if (classId) offered.set(b.id, await placesOf(ctx, classId));
        }),
    );
    for (const booking of items) {
      const classId = text(booking.values.class) ?? "";
      const klass = classes.get(classId);
      if (!GIVEN_IN.has(text(booking.values.state)) || !klass || linkTimes.has(classId)) continue;
      if (onlineMode(klass, types.get(text(klass.classType) ?? "")) === "in_person") continue;
      const { link } = await placesOf(ctx, classId);
      if (link) linkTimes.set(classId, link);
    }
    const positions = new Map(waitingIds.map((id, i) => [id, waitingAt[i]?.position ?? null]));
    const bookings = items
      .map((booking) => {
        const classId = text(booking.values.class);
        const klass = (classId && classes.get(classId)) || {};
        const staffMemberId = text(klass.staffMember);
        const roomId = text(klass.room);
        const usual = text(klass.usualStaffMember);
        const link = GIVEN_IN.has(text(booking.values.state)) ? linkTimes.get(classId ?? "") : null;
        const only = onlineMode(klass, types.get(text(klass.classType) ?? "")) === "only";
        const free = offered.get(booking.id);
        const place = placeFor(booking.values, free?.places.status === "sold_out");
        const inTime = free?.cancelBy && Date.parse(free.cancelBy) > now ? free.cancelBy : null;
        const answering = place === "asked" || place === "open";
        return {
          id: booking.id,
          personId: text(booking.values.person),
          state: text(booking.values.state),
          position: positions.get(booking.id) ?? null,
          place,
          answerBy: place === "asked" ? text(booking.values.answerBy) : null,
          fromWaitlist:
            text(booking.values.state) === "booked" && text(booking.values.promotedAt) !== null,
          holderId: text(booking.values.holder),
          bookedAt: text(booking.createdAt),
          cancelBy: answering ? inTime : (cancelBy.get(booking.id) ?? null),
          freeMinutes: answering && !inTime ? (free?.waitlist?.freeMinutes ?? null) : null,
          freeEnded: lateNow.get(booking.id)?.freeUntil ?? null,
          cannotCancel: lateNow.get(booking.id)?.cost === "refused",
          changeBy: changes ? (cancelBy.get(booking.id) ?? null) : null,
          dropInOrderId: text(booking.values.dropInOrder),
          classId,
          title: text(klass.title),
          startsAt: text(klass.startsAt),
          endsAt: text(klass.endsAt),
          timeZone: text(klass.timezone),
          classState: text(klass.state),
          staffMember: staffMemberId ? text(staffMembers.get(staffMemberId)?.name) : null,
          room: roomId ? text(rooms.get(roomId)?.name) : null,
          location: placeIn(locations, klass.location),
          stream: streams.get(text(klass.classType) ?? "") ?? null,
          cancelledReason: text(klass.state) === "cancelled" ? text(klass.membersReason) : null,
          standsInFor:
            usual && staffMemberId && usual !== staffMemberId
              ? text(staffMembers.get(usual)?.name)
              : null,
          online: link ? { joining: only || flag(booking.values.online), ...link } : null,
          adult: adultOn(booking.values),
          withChild: flag(booking.values.withChild),
          asked: adults(text(klass.classType)),
        };
      })
      .sort((a, b) => (a.startsAt ?? "").localeCompare(b.startsAt ?? ""));
    return { bookings, placeAlerts };
  },
});

export const going = defineTool({
  description:
    "For the signed-in {term:customer}: who is going to a class, of those who chose to be shown on " +
    "class lists: how many, and up to five by picture and first name. Null when this person may " +
    "not see it, or the {term:business} has it off. It is never everyone booked, and never a " +
    "child: do not take the count for how full a class is. Read-only.",
  input: z.object({ classId: z.string().min(1).max(64) }),
  output: z.object({
    going: z
      .object({
        count: z.number().int(),
        people: z.array(z.object({ name: z.string(), picture: z.string().nullable() })),
      })
      .nullable(),
  }),
  risk: "read",
  audiences: ["customer"],
  async handler(input, ctx) {
    return await ctx.ops.call<{
      going: { count: number; people: { name: string; picture: string | null }[] } | null;
    }>("circle.going", { object: CLASS, id: input.classId });
  },
});

export const joinLink = defineTool({
  description:
    "The online link of a class the signed-in customer (or a child linked to them) is booked " +
    "into: `open` with the link, from the business's minutes before it starts (15 to begin with) " +
    "until it ends; `wait` with when it opens; `no_link` when it is open and the business has " +
    "not added one; `over` once the class has ended. Refused for a booking that is not theirs, is " +
    "cancelled, or is of a class that is not joined online. Nobody else is ever given the link. " +
    "Read-only.",
  input: z.object({ bookingId: z.string().min(1).max(64) }),
  output: z.union([
    z.object({
      result: z.enum(["open", "wait", "no_link", "over"]),
      link: z.string().nullable().describe("Only when open"),
      opensAt: z.string().nullable(),
      closesAt: z.string().nullable(),
    }),
    refused,
  ]),
  risk: "read",
  audiences: ["customer"],
  async handler(input, ctx) {
    try {
      // The host's answer, by its own clock (ADR 2141): the value only while it is open.
      const given = await ctx.ops.call<{ value: string | null } & LinkTimes>("my.given", {
        object: BOOKING,
        id: input.bookingId,
        key: "onlineLink",
      });
      const { value: link, opensAt, closesAt } = given;
      const now = Date.now();
      const result = link
        ? ("open" as const)
        : closesAt !== null && Date.parse(closesAt) <= now
          ? ("over" as const)
          : opensAt !== null && Date.parse(opensAt) > now
            ? ("wait" as const)
            : ("no_link" as const);
      return { result, link, opensAt, closesAt };
    } catch (error) {
      if (error instanceof OpsCallError && error.code === "not_found") {
        return refuse("not_found", "There is no online link for this booking.");
      }
      throw error;
    }
  },
});

// --- Staff ----------------------------------------------------------------------------------------

export const findPeople = defineTool({
  description:
    "Staff look a person up before booking them: People on file whose name or email contains " +
    "the text, at most 10, with their email. Use it at the desk before adding a walk-in, so a " +
    "customer is booked as themselves. Read-only.",
  input: z.object({ query: z.string().trim().min(2).max(100) }),
  output: z.object({
    people: z.array(
      z.object({ id: z.string(), name: z.string().nullable(), email: z.string().nullable() }),
    ),
  }),
  risk: "read",
  // The front desk (ADR 0600): any staff member holds it as any tool. A coach finds people to
  // book in too (stage 79 step 12).
  permission: ["bookings:desk", "bookings:staffmember"],
  // The desk's grant opens it with no coach limit, as it opens the rest of the desk.
  grantLiftsRoleLimits: true,
  async handler(input, ctx) {
    const found = new Map<string, { id: string; name: string | null; email: string | null }>();
    for (const filter of [
      { field: "displayName", op: "contains", value: input.query },
      { field: "emails", op: "contains", value: input.query.toLowerCase() },
    ]) {
      const page = await ctx.ops.call<{
        items: { id: string; displayName?: string | null; primaryEmail?: string | null }[];
      }>("person.list", { filter, limit: 10 });
      for (const p of page.items) {
        if (found.size >= 10) break;
        found.set(p.id, { id: p.id, name: p.displayName ?? null, email: p.primaryEmail ?? null });
      }
    }
    return { people: [...found.values()] };
  },
});

/** Whether somebody with no place may be added as they walk in: always, to a class nobody books. */
async function takesWalkIns(ctx: Ctx, classId: string): Promise<boolean> {
  const { values } = await ctx.ops.call<{ values: Record<string, unknown> }>(
    "extensionSettings.mine",
    {},
  );
  if (values.walkIns !== false) return true;
  const klass = await readClass(ctx, "record.get", classId);
  const types = await byIds(ctx, "record.list", CLASS_TYPE, [text(klass?.classType)]);
  return [...types.values()].some((type) => flag(type.turnUp));
}

/** A walk-in is ticked as they are added; before the list opens they are booked and no more. */
async function tickedIn(ctx: Ctx, walkIn: boolean, made: { result: string; bookingId: string }) {
  if (!walkIn || made.result !== "booked") return {};
  const out = await markBooking(ctx, made.bookingId, "attended", ["booked"]);
  return { ticked: out.result === "attended" };
}

export const bookFor = defineTool({
  description:
    "Staff book a person into a class: someone on file (`personId`; look them up with " +
    "findPeople first), or a walk-in not on file yet (`newPerson`). A walk-in and their booking " +
    "are made in one batch, so a refused booking leaves nobody behind; the platform's duplicate " +
    "check runs first, and a match is answered (person_exists or possible_duplicates, with who) " +
    "rather than made twice: book them, or pass confirmNew when you checked it is someone else. " +
    "Staff are not bound by the booking windows, the limits on how much one person books or " +
    "'booked by staff only': when someone on file would pass a window or a limit the answer is " +
    "confirm with each rule in words and nothing is booked; a person on the staff " +
    "books them by asking again with those codes in anyway.rules (and a reason, if given). A class " +
    "that was " +
    "cancelled or is over, the places, one booking per person per class and the use it spends " +
    "still hold. With `paidAtDesk` it spends no use (they paid at the desk). With `waitlist`, " +
    "a person on file is put on a full class's waitlist instead of being refused (it spends " +
    "nothing until the host moves them in). Someone outside the class's ages, or with no date of " +
    "birth where it has ages, or without the level or skill it needs, is refused; `anyway` books " +
    "them all the same, for a person on the staff only, kept on the booking. So is a child under " +
    "the age an adult must be with them at, booked with no adult: where the adult needs a place, " +
    "both are booked or neither. Audited.",
  input: z.object({
    classId: z.string().min(1).max(64),
    personId: z.string().min(1).max(64).optional(),
    newPerson: z
      .object({
        givenName: z.string().trim().min(1).max(100),
        familyName: z.string().trim().max(100).optional(),
        email: z.string().trim().email().max(320).optional(),
        phone: z.string().trim().min(5).max(40).optional(),
      })
      .optional()
      .describe("A walk-in who is not on file yet"),
    walkIn: z
      .boolean()
      .default(false)
      .describe("They are here now: tick them in as well, where the business takes walk-ins"),
    confirmNew: z
      .boolean()
      .default(false)
      .describe("The possible duplicates were checked: this is someone new"),
    holderId: z.string().min(1).max(64).optional(),
    paidAtDesk: z.boolean().default(false),
    waitlist: z
      .boolean()
      .default(false)
      .describe("A person on file, a full class: put them on its waitlist instead"),
    note: z.string().max(2000).optional(),
    anyway: anywaySchema.optional(),
    online: joinsOnline,
    ...withInput,
    gear: gearIn,
  }),
  output: z.union([
    booked.extend({
      personId: z.string(),
      ticked: z.boolean().optional().describe("With walkIn: whether they are ticked in"),
    }),
    waiting.extend({ personId: z.string() }),
    refused,
    refused.extend({
      reason: z.literal("no_walk_ins").describe("The business has walk-ins turned off"),
    }),
    passesRules,
  ]),
  risk: "write",
  // The front desk (ADR 0600): any staff member holds it as any tool; a coach is granted it.
  // A coach books someone in too (stage 79 step 12): through the role, held to its limits.
  permission: ["bookings:desk", "bookings:staffmember"],
  // The desk's grant opens it with no coach limit, as it opens the rest of the desk.
  grantLiftsRoleLimits: true,
  async handler(input, ctx) {
    if (!input.personId && !input.newPerson) {
      throw new OpsCallError("invalid_input", "Give personId, or newPerson for a walk-in");
    }
    // Paid at the desk is for a place they take now: nobody pays at the desk for a place they
    // may never get, and a promotion later would then spend nothing (ADR 0520).
    if (input.paidAtDesk && input.waitlist) {
      throw new OpsCallError(
        "invalid_input",
        "paidAtDesk is for a free place taken now; put them on the waitlist without it",
      );
    }
    if (input.walkIn && !(await takesWalkIns(ctx, input.classId))) {
      return refuse("no_walk_ins", "Walk-ins are off. Someone with a place already can come in.");
    }
    const staff = ctx.caller?.kind === "staff" ? ctx.caller : null;
    const values = {
      class: input.classId,
      ...(input.holderId ? { holder: input.holderId } : {}),
      ...(input.paidAtDesk ? { paidOtherwise: true } : {}),
      ...(staff?.userId ? { bookedBy: staff.userId } : {}),
      ...(input.note ? { note: input.note } : {}),
      ...adultValues(input),
      ...gearValues(input.gear),
    };
    const valuesWith = (online: boolean) => ({ ...values, ...(online ? { online: true } : {}) });
    try {
      if (input.personId) {
        const person = input.personId;
        const past = await pastRules(
          ctx,
          { classId: input.classId, person },
          input.anyway,
          (kept) =>
            joining(ctx, input.classId, input.online, (online) =>
              bookOrWait(
                ctx,
                "record.create",
                { ...valuesWith(online), ...kept, person },
                input.waitlist && !online,
              ),
            ),
        );
        if ("asks" in past) return past.asks;
        if ("held" in past) return heldRefusal(ctx, past.held);
        const answer = await answerOf(ctx, input.classId, past.made);
        return { ...answer, personId: person, ...(await tickedIn(ctx, input.walkIn, answer)) };
      }
      const walkIn = input.newPerson as NonNullable<typeof input.newPerson>;
      // The person and the booking in one batch, after the duplicate check (ADR 0507).
      const made = await throughAnyway(input.anyway, (past) =>
        joining(ctx, input.classId, input.online, (online) =>
          ctx.ops.call<{ personId: string; id: string }>("person.createWith", {
            person: {
              givenName: walkIn.givenName,
              ...(walkIn.familyName ? { familyName: walkIn.familyName } : {}),
              ...(walkIn.email ? { emails: [{ email: walkIn.email }] } : {}),
              ...(walkIn.phone ? { phones: [{ number: walkIn.phone }] } : {}),
            },
            object: BOOKING,
            field: "person",
            values: { ...valuesWith(online), ...past },
            allowDuplicates: input.confirmNew,
          }),
        ),
      );
      const booking = await ctx.ops.call<RecordShape>("record.get", {
        object: BOOKING,
        id: made.id,
      });
      const answer = {
        result: "booked" as const,
        bookingId: made.id,
        classId: input.classId,
        personId: made.personId,
        holderId: text(booking.values.holder),
      };
      return { ...answer, ...(await tickedIn(ctx, input.walkIn, answer)) };
    } catch (error) {
      const both = await noRoomForBoth(ctx, error, input);
      if (both) return both;
      return bookingRefusal(ctx, error, input.classId, input.personId);
    }
  },
});

const cancelled = z.object({
  result: z.enum(["cancelled", "late_cancelled"]),
  bookingId: z.string(),
  late: z.boolean().describe("A late cancel keeps the use the booking spent"),
  makeUp: makeUpGiven,
});

const isCancelled = ({ values }: RecordShape) =>
  values.state === "cancelled" || values.state === "late_cancelled";

export const cancelFor = defineTool({
  description:
    "Staff cancel a booking, decided by the host's clock as a customer's own cancel is: in time " +
    "(`cancelled`, the use given back) until the class type's late-cancel time, late " +
    "(`late_cancelled`, the use kept) after it, not at all once the class has started. With " +
    "`keepUse` it is cancelled late whatever the time. To give a use back after the late point, a " +
    "person uses returnUse. The place is given back either way. Only a booked booking can be " +
    "cancelled; one that has moved on is reported as changed. An adult children are there with is " +
    "refused (adult_has_children) unless withChildren cancels theirs too.",
  input: z.object({
    bookingId: z.string().min(1).max(64),
    keepUse: z.boolean().default(false),
    note: z.string().max(2000).optional(),
    withChildren: z
      .boolean()
      .default(false)
      .describe("Cancel the children there with them too (adult_has_children)"),
  }),
  output: z.union([cancelled, refused]),
  risk: "write",
  // The front desk (ADR 0600): any staff member holds it as any tool; a coach is granted it.
  permission: "bookings:desk",
  async handler(input, ctx) {
    try {
      if (input.withChildren) {
        const own = await ctx.ops.call<RecordShape>("record.get", {
          object: BOOKING,
          id: input.bookingId,
        });
        const children = await childrenThere(ctx, "record.list", own);
        const into = input.keepUse ? "late_cancelled" : "cancel";
        await cancelChildren(ctx, "record.update", children, into);
        if (children.length && flag(own.values.withChild)) {
          const now = await ctx.ops.call<RecordShape>("record.get", {
            object: BOOKING,
            id: own.id,
          });
          if (isCancelled(now)) {
            const late = now.values.state === "late_cancelled";
            const result = late ? ("late_cancelled" as const) : ("cancelled" as const);
            const { makeUp } = await makeUpFor(ctx, own.id, result, true);
            return { result, bookingId: own.id, late, makeUp };
          }
        }
      }
      // `cancel` is resolved by the host: this tool's calls are never a person's (ADR 0507).
      const after = await ctx.ops.call<RecordShape>("record.update", {
        object: BOOKING,
        id: input.bookingId,
        from: "booked",
        values: {
          state: input.keepUse ? "late_cancelled" : "cancel",
          ...(input.note ? { note: input.note } : {}),
        },
      });
      const state: "cancelled" | "late_cancelled" =
        after.values.state === "late_cancelled" ? "late_cancelled" : "cancelled";
      const up = await makeUpFor(ctx, input.bookingId, state, true);
      return {
        result: state,
        bookingId: input.bookingId,
        late: state === "late_cancelled",
        makeUp: up.makeUp,
      };
    } catch (error) {
      return refusalOf(error, "cancel");
    }
  },
});

export const returnUse = defineTool({
  description:
    "A person on the staff cancels a booking and gives its use back whatever the time: after " +
    "the late-cancel point, or after the class (a customer who was ill, a class the staff member missed). " +
    "A person's own act: the assistant, MCP clients, automations and other code cannot call it. " +
    "The reason is kept on the booking and in the audit log. Only a booked booking.",
  input: z.object({
    bookingId: z.string().min(1).max(64),
    reason: z.string().trim().min(3).max(2000),
  }),
  output: z.union([
    z.object({ result: z.literal("excused"), bookingId: z.string(), late: z.literal(false) }),
    refused,
  ]),
  risk: "destructive",
  // Only a person calls it, with the pack's permission (ADR 0513); the move it makes is open to
  // no other staff write. The desk's (ADR 0600; it was `bookings:returns`, which nothing held).
  humanOnly: true,
  permission: "bookings:desk",
  async handler(input, ctx) {
    try {
      await ctx.ops.call("record.update", {
        object: BOOKING,
        id: input.bookingId,
        from: "booked",
        values: { state: "excused", note: `Use given back: ${input.reason}` },
      });
      return { result: "excused" as const, bookingId: input.bookingId, late: false as const };
    } catch (error) {
      return refusalOf(error, "cancel");
    }
  },
});

/** The instant a local date's midnight is in `zone` (display only: which classes a day lists). */
export function localMidnight(date: string, zone: string): number {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  const guess = Date.UTC(y, m - 1, d);
  const offsetAt = (instant: number) => {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: zone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    }).formatToParts(new Date(instant));
    const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
    const asUtc = Date.UTC(
      get("year"),
      get("month") - 1,
      get("day"),
      get("hour"),
      get("minute"),
      get("second"),
    );
    return asUtc - instant;
  };
  const first = guess - offsetAt(guess);
  return guess - offsetAt(first);
}

const staffClass = z.object({
  id: z.string(),
  title: z.string().nullable(),
  classType: named,
  stream: streamOf,
  startsAt: z.string().nullable(),
  endsAt: z.string().nullable(),
  timeZone,
  location: named.describe("The location it is at; null when the business has one"),
  staffMember: z.string().nullable(),
  staffMemberId: z
    .string()
    .nullable()
    .describe("The staff member's record; null when it has no staff member"),
  room: z.string().nullable(),
  places: z.number().nullable(),
  booked: z.number().describe("Places taken"),
  held: z.number(),
  available: z.number().nullable(),
  state: z.string().nullable(),
  ages: z.string().nullable().describe('Who it is for: "Ages 6 to 12"; null for everyone'),
  staffOnly: z.boolean().describe("Its class type is booked by staff only"),
  needsFirst: z.boolean().describe("Its class type needs a level or a skill first"),
  askFirst: z.boolean().describe("Its class type's places are asked for, and staff say yes or no"),
  weekly: z.boolean().describe("Made by a weekly class: it can be moved for every week"),
  standsInFor: z
    .string()
    .nullable()
    .describe("Who usually takes it, when its staff member is standing in"),
  membersReason: z.string().nullable().describe("What customers read of why it was cancelled"),
  notes: z.string().nullable().describe("The note customers read"),
  wetPlace: z.string().nullable().describe("Where it moves in wet weather"),
  labels: z.array(z.string()).describe("This class's own labels, by id"),
  online: z
    .object({
      own: z.enum(["in_person", "also", "only"]).nullable().describe("Null: as its class type"),
      mode: z.enum(["in_person", "also", "only"]).describe("What it comes to"),
      link: z.string().nullable().describe("This class's own link; null: its class type's"),
    })
    .describe("Whether it is joined online"),
  day: dayOut,
});

const MODES = ["in_person", "also", "only"] as const;
type Mode = (typeof MODES)[number];
const modeOf = (value: unknown): Mode | null => MODES.find((mode) => mode === value) ?? null;

async function staffClasses(ctx: Ctx, classes: RecordShape[]) {
  const of = (object: string, field: string) =>
    byIds(
      ctx,
      "record.list",
      object,
      classes.map((c) => text(c.values[field])),
    );
  const types = await of(CLASS_TYPE, "classType");
  const staffMembers = await byIds(
    ctx,
    "record.list",
    STAFF_MEMBER,
    classes.flatMap((c) => [text(c.values.staffMember), text(c.values.usualStaffMember)]),
  );
  const rooms = await of(ROOM, "room");
  const streams = await streamsOf(ctx, "record.list", types);
  const locations = await locationsOf(ctx, "location.list", classes);
  const name = (found: Map<string, Record<string, unknown>>, id: unknown) =>
    text(found.get(text(id) ?? "")?.name);
  const days = await classDays(ctx, classes, types, (who) =>
    byIds(ctx, "record.list", STAFF_MEMBER, who),
  );
  return classes.map((klass) => {
    const v = klass.values;
    const typeId = text(v.classType);
    const type = typeId ? types.get(typeId) : undefined;
    const usual = text(v.usualStaffMember);
    return {
      id: klass.id,
      title: text(v.title) ?? text(klass.title),
      classType: typeId ? { id: typeId, name: text(type?.name) } : null,
      stream: streams.get(typeId ?? "") ?? null,
      startsAt: text(v.startsAt),
      endsAt: text(v.endsAt),
      timeZone: text(v.timezone),
      location: placeIn(locations, v.location),
      staffMember: name(staffMembers, v.staffMember),
      staffMemberId: text(v.staffMember),
      room: name(rooms, v.room),
      places: num(v.places),
      booked: num(v.taken) ?? 0,
      held: num(v.held) ?? 0,
      available: num(v.available),
      state: text(v.state),
      staffOnly: flag(type?.staffOnly),
      needsFirst: needsIn(type?.needs) !== null,
      askFirst: flag(type?.askFirst),
      ages: agesOf(type),
      weekly: Boolean(text(v.series)),
      standsInFor:
        usual && text(v.staffMember) && usual !== text(v.staffMember)
          ? name(staffMembers, usual)
          : null,
      membersReason: text(v.membersReason),
      notes: text(v.notes),
      wetPlace: text(v.wetPlace),
      labels: ids(v.labels),
      online: {
        own: modeOf(v.online),
        mode: modeOf(onlineMode(v, type)) ?? "in_person",
        link: text(v.onlineLink),
      },
      day: days.get(klass.id) as z.infer<typeof dayOut>,
    };
  });
}

/** What `openingHours.day.get` says of a date that differs (stage 145). */
interface SpecialDay {
  name: string;
  usual: boolean;
  open: { as: "usual" | "hours" | "closed" };
  staffed: { as: "usual" | "hours" | "closed" };
  closures?: unknown[];
}

export const day = defineTool({
  description:
    "Staff's day view: every class on one local date (scheduled, cancelled or done), in start " +
    "order, with its class type, staff member, room, places, how many are booked and held, and whether " +
    "its class type is booked by staff only. For the front desk and whoever takes the class. Read-only.",
  input: z.object({
    date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .describe("The local date, YYYY-MM-DD"),
    timeZone: z
      .string()
      .min(1)
      .max(64)
      .default("UTC")
      .describe("The zone the date is in (the location's, e.g. Australia/Sydney)"),
    location: locationInput,
  }),
  output: z.object({
    date: z.string(),
    classes: z.array(staffClass),
    closed: z
      .object({
        id: z.string().describe("The closure"),
        reason: z.string().nullable(),
        from: z.string(),
        until: z.string(),
      })
      .nullable()
      .describe("The closure the date is in, when the business is closed that day"),
    special: z
      .object({
        name: z.string(),
        shut: z.boolean().describe("Nobody can come in that day"),
        staffed: z.boolean().describe("Whether anyone is on that day"),
      })
      .nullable()
      .describe(
        "The special day set on Settings, Opening hours, when its hours differ and its classes " +
          "are on",
      ),
    partly: z
      .array(z.string())
      .describe(
        "The locations closed that day, when every location is asked for and some are open",
      ),
  }),
  risk: "read",
  // The coach role holds it (ADR 0436), today's only; the desk any day, so a coach granted the
  // desk reaches it through the grant (ADR 0600); staff hold it as any read tool.
  permission: ["bookings:staffmember", "bookings:desk"],
  // On purpose: a coach granted the desk sees any day's classes here (ADR 0600).
  grantLiftsRoleLimits: true,
  // Live (stage 74): read again when a booking of one of its classes changes.
  live: true,
  async handler(input, ctx) {
    const from = localMidnight(input.date, input.timeZone);
    const next = new Date(Date.parse(`${input.date}T00:00:00Z`) + DAY).toISOString().slice(0, 10);
    const to = localMidnight(next, input.timeZone);
    const page = await ctx.ops.call<ListShape>("record.list", {
      object: CLASS,
      filter: {
        and: [
          { field: "startsAt", op: "gte", value: new Date(from).toISOString() },
          { field: "startsAt", op: "lt", value: new Date(to).toISOString() },
          ...(input.location ? [{ field: "location", op: "eq", value: input.location }] : []),
        ],
      },
      sort: { field: "startsAt", direction: "asc" },
      limit: 200,
    });
    for (const klass of page.items) ctx.live.watch(BOOKING, "class", klass.id);
    const closures = await ctx.ops.call<ListShape>("record.list", {
      object: CLOSURE,
      filter: {
        and: [
          { field: "fromDate", op: "lte", value: input.date },
          { field: "untilDate", op: "gte", value: input.date },
        ],
      },
      limit: 50,
    });
    // One that names locations shuts only those; the day is closed when it shuts all that is asked.
    const closure = closures.items.find((c) => {
      const at = texts(c.values.locations);
      return !at.length || (input.location !== undefined && at.includes(input.location));
    });
    const partly = closure
      ? []
      : [...new Set(closures.items.flatMap((c) => texts(c.values.locations)))];
    // Its hours are the host's (stage 145): the day's name and whether anyone can come in.
    const { day: hours } = await ctx.ops.call<{ day: SpecialDay | null }>("openingHours.day.get", {
      date: input.date,
      count: false,
      ...(input.location ? { location: input.location } : {}),
    });
    return {
      date: input.date,
      special:
        hours && !hours.usual && !closure && !hours.closures?.length
          ? {
              name: hours.name,
              shut: hours.open.as === "closed",
              staffed: hours.staffed.as !== "closed" && hours.open.as !== "closed",
            }
          : null,
      classes: await staffClasses(ctx, page.items),
      closed: closure
        ? {
            id: closure.id,
            reason: text(closure.values.name),
            from: text(closure.values.fromDate) ?? input.date,
            until: text(closure.values.untilDate) ?? input.date,
          }
        : null,
      // Asked at one location, the others' closures are not its day.
      partly: input.location === undefined ? partly : [],
    };
  },
});

// --- Streams and the classes in them (stage 102, ADR 1350) ---------------------------------------

/** Who sets classes up: staff, never a coach's role (an undeclared name no pack role holds). */
const TIMETABLE = "bookings:timetable";

const weeklyTime = z.object({
  id: z.string().describe("The weekly class (series) this time is"),
  weekdays: z.array(z.string()).describe("The days it is on: mon to sun"),
  time: z.string().nullable().describe("When it starts, HH:MM in its own zone"),
  length: z.number().nullable().describe("In minutes"),
  room: z.string().nullable().describe("Where it is on, by name"),
  roomId: z.string().nullable().describe("Where it is on (the room)"),
  places: z.number().nullable().describe("Its class capacity"),
  until: z.string().nullable().describe("The last date it is on, when it is ending"),
});

/** A class type's ages, as staff set them: from, to (null: and over), in years or months. */
const classAges = z.object({
  from: z.number().int().min(0).max(1200).nullable(),
  to: z.number().int().min(0).max(1200).nullable(),
  in: z.enum(["years", "months"]),
});

/** Ages as a record keeps them; null clears them. */
const agesValues = (ages: z.infer<typeof classAges>) => ({
  agesFrom: ages.from ?? null,
  agesTo: ages.to ?? null,
  agesIn: ages.in,
});

const streamClass = z.object({
  id: z.string().describe("The class type"),
  name: z.string().nullable(),
  ages: classAges.nullable().describe("Who it is for; null for everyone"),
  adultUnder: z
    .number()
    .nullable()
    .describe("Its own: under this age an adult must be with them; 0 nobody, null the usual age"),
  times: z.array(weeklyTime).describe("Its weekly classes that are still on, earliest first"),
  labels: z.array(z.string()).describe("Its labels, by id"),
  online: z.enum(["in_person", "also", "only"]).describe("Whether its classes are joined online"),
  onlineLink: z.string().nullable().describe("The link they are joined with"),
  offWebsite: z.boolean().describe("Visitors to the website do not see its classes"),
});

export const dayLocations = defineTool({
  description:
    "The open locations a timetable or a day's classes can be narrowed to (day's `location`), each " +
    "with its name and time zone. Empty while the business has one: there is nothing to pick. " +
    "Read-only.",
  input: z.object({}),
  output: z.object({
    items: z.array(z.object({ id: z.string(), name: z.string(), timezone: z.string() })),
  }),
  risk: "read",
  // Whoever reads a day's classes, which name their location: a coach's account included.
  permission: ["bookings:staffmember", "bookings:desk"],
  // The names of the business's own locations: a coach granted the desk reads no more than a coach.
  grantLiftsRoleLimits: true,
  async handler(_input, ctx) {
    const { items } = await ctx.ops.call<{
      items: { id: string; name: string; timezone: string; state: string }[];
    }>("location.list", {});
    const open = items.filter((l) => l.state === "open");
    return {
      items: open.length > 1 ? open.map(({ id, name, timezone }) => ({ id, name, timezone })) : [],
    };
  },
});

const WEEKDAY_ORDER = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

export const streams = defineTool({
  description:
    "Staff's set-up view of classes: every stream in its order with its colour and icon and the " +
    "classes (class types) in it, each with its ages and the weekly times it is on (days, start, minutes, " +
    "room, class capacity), its labels, whether it is joined online and with what link, and whether " +
    "the website hides it; then the classes in no stream; the rooms a new class can be put " +
    "in; and every label. A class whose stream was deleted is among those in no stream. A weekly time whose last " +
    "date has passed is left out. With a location, only the weekly times and rooms there. Read-only.",
  input: z.object({ location: locationInput }),
  output: z.object({
    streams: z.array(
      z.object({
        id: z.string(),
        name: z.string().nullable(),
        colour: z.string().nullable(),
        icon: z.string().nullable(),
        classes: z.array(streamClass),
      }),
    ),
    unstreamed: z.array(streamClass).describe("The classes in no stream"),
    rooms: z.array(z.object({ id: z.string(), name: z.string().nullable() })),
    labels: z.array(z.object({ id: z.string(), name: z.string().nullable() })),
  }),
  risk: "read",
  permission: TIMETABLE,
  async handler(input, ctx) {
    const here = input.location
      ? [{ field: "location", op: "eq", value: input.location } as const]
      : [];
    const list = (object: string, extra: Record<string, unknown> = {}) =>
      ctx.ops.call<ListShape>("record.list", { object, limit: 200, ...extra });
    const [found, types, series, rooms, labels] = await Promise.all([
      list(STREAM, { sort: { field: "name", direction: "asc" } }),
      list(CLASS_TYPE, { sort: { field: "name", direction: "asc" } }),
      list(SERIES, {
        filter: { and: [{ field: "state", op: "eq", value: "active" }, ...here] },
      }),
      list(ROOM, {
        sort: { field: "name", direction: "asc" },
        ...(here[0] ? { filter: here[0] } : {}),
      }),
      list(LABEL, { sort: { field: "name", direction: "asc" } }),
    ]);
    const byName = (a: RecordShape, b: RecordShape) =>
      (text(a.values.name) ?? "").localeCompare(text(b.values.name) ?? "");
    types.items.sort(byName);
    rooms.items.sort(byName);
    labels.items.sort(byName);
    found.items.sort(byName);
    const roomName = new Map(rooms.items.map((r) => [r.id, text(r.values.name)]));
    // A day behind UTC's date, so a time on its last date is not dropped early in any zone.
    const yesterday = new Date(Date.now() - DAY).toISOString().slice(0, 10);
    const timesOf = (typeId: string) =>
      series.items
        .filter((s) => text(s.values.classType) === typeId)
        .filter((s) => (text(s.values.lastDate) ?? "9999") >= yesterday)
        .map((s) => ({
          id: s.id,
          weekdays: WEEKDAY_ORDER.filter((d) =>
            (Array.isArray(s.values.weekdays) ? s.values.weekdays : []).includes(d),
          ),
          time: text(s.values.time),
          length: num(s.values.length),
          room: roomName.get(text(s.values.room) ?? "") ?? null,
          roomId: text(s.values.room),
          places: num(s.values.places),
          until: text(s.values.lastDate),
        }))
        .sort((a, b) => (a.time ?? "").localeCompare(b.time ?? ""));
    const classOf = (type: RecordShape) => ({
      id: type.id,
      name: text(type.values.name),
      ages: ageRange(type.values.agesFrom, type.values.agesTo, type.values.agesIn),
      adultUnder: num(type.values.adultUnder),
      times: timesOf(type.id),
      labels: ids(type.values.labels),
      online: modeOf(type.values.online) ?? ("in_person" as const),
      onlineLink: text(type.values.onlineLink),
      offWebsite: flag(type.values.offWebsite),
    });
    const order = (s: RecordShape) => num(s.values.order) ?? Number.MAX_SAFE_INTEGER;
    const sorted = [...found.items].sort((a, b) => order(a) - order(b));
    const known = new Set(sorted.map((s) => s.id));
    return {
      streams: sorted.map((s) => ({
        id: s.id,
        name: text(s.values.name),
        colour: text(s.values.colour),
        icon: text(s.values.icon),
        classes: types.items.filter((type) => text(type.values.stream) === s.id).map(classOf),
      })),
      unstreamed: types.items
        .filter((type) => !known.has(text(type.values.stream) ?? ""))
        .map(classOf),
      rooms: rooms.items.map((r) => ({ id: r.id, name: text(r.values.name) })),
      labels: labels.items.map((l) => ({ id: l.id, name: text(l.values.name) })),
    };
  },
});

export const classAdd = defineTool({
  description:
    "Add a class to the timetable: makes the class (a class type of this name, in the stream " +
    "given, or in none) and one weekly class for each time, each time with its own days, start " +
    "and minutes; all the times or none. The host then makes its dated classes ahead. Refused, " +
    "with nothing made, when a class of that name is already on there (name_taken) or when two of the " +
    "times are the same day and start (same_time). No staff member is set here: each dated class gets " +
    "its staff member on the timetable.",
  input: z.object({
    name: z.string().trim().min(1).max(80).describe("The class's name: Ring skills"),
    streamId: z.string().min(1).max(64).optional().describe("The stream it is added in"),
    times: z
      .array(
        z.object({
          weekdays: z.array(z.enum(["mon", "tue", "wed", "thu", "fri", "sat", "sun"])).min(1),
          time: z
            .string()
            .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
            .describe("When it starts, HH:MM local time"),
          length: z.number().int().min(5).max(1440).describe("In minutes"),
        }),
      )
      .min(1)
      .max(14)
      .describe("One for each time of day it is on, with the days of that time"),
    roomId: z.string().min(1).max(64).optional().describe("Where it is on"),
    location: z
      .string()
      .min(1)
      .max(64)
      .optional()
      .describe("The location (loc_…) it is on at; left out, its room's, else the main one"),
    places: z.number().int().min(0).max(10_000).describe("Its class capacity"),
    ages: classAges.optional().describe("Who it is for; leave out for everyone"),
    firstDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .describe("The local date it is first on, YYYY-MM-DD"),
  }),
  output: z.object({
    result: z.literal("added"),
    classTypeId: z.string(),
    seriesIds: z.array(z.string()),
  }),
  risk: "write",
  permission: TIMETABLE,
  async handler(input, ctx) {
    const fail = (reason: string, message: string): never => {
      throw new OpsCallError("invalid_input", message, { reason });
    };
    const on = new Set<string>();
    for (const row of input.times) {
      for (const weekday of row.weekdays) {
        const key = `${weekday} ${row.time}`;
        if (on.has(key)) fail("same_time", "Two of the times are the same day and start.");
        on.add(key);
      }
    }
    if (input.roomId) await refuseOverBooked(ctx, input.roomId, input.times, input.firstDate);
    const place = await placeOf(ctx, input);
    // A class of this name with nothing on is taken up again (a call that stopped half way, or a
    // class whose times all ended); one that is on already is another class.
    const name = input.name;
    const sameName = (
      await ctx.ops.call<ListShape>("record.list", { object: CLASS_TYPE, limit: 200 })
    ).items.filter((type) => (text(type.values.name) ?? "").toLowerCase() === name.toLowerCase());
    let classTypeId: string | null = null;
    for (const type of sameName) {
      const live = await ctx.ops.call<ListShape>("record.list", {
        object: SERIES,
        filter: {
          and: [
            { field: "classType", op: "eq", value: type.id },
            { field: "state", op: "eq", value: "active" },
            // The same class may be on at another location, with times of its own.
            ...(place.location
              ? [{ field: "location", op: "eq", value: place.location } as const]
              : []),
          ],
        },
        limit: 1,
      });
      if (live.items.length) fail("name_taken", `${name} is already a class.`);
      classTypeId = type.id;
    }
    if (classTypeId) {
      await ctx.ops.call("record.update", {
        object: CLASS_TYPE,
        id: classTypeId,
        // Ages it was given before stay unless new ones are asked for.
        values: {
          stream: input.streamId ?? null,
          ...(input.ages ? agesValues(input.ages) : {}),
        },
      });
    } else {
      const made = await ctx.ops.call<{ id: string }>("record.create", {
        object: CLASS_TYPE,
        values: {
          name,
          ...(input.streamId ? { stream: input.streamId } : {}),
          ...(input.ages ? agesValues(input.ages) : {}),
        },
      });
      classTypeId = made.id;
    }
    const { ids } = await ctx.ops.call<{ ids: string[] }>("record.createMany", {
      object: SERIES,
      records: input.times.map((row) => ({
        title: name,
        classType: classTypeId,
        weekdays: WEEKDAY_ORDER.filter((d) => (row.weekdays as string[]).includes(d)),
        time: row.time,
        length: row.length,
        places: input.places,
        firstDate: input.firstDate,
        ...(input.roomId ? { room: input.roomId } : {}),
        ...place,
      })),
    });
    return { result: "added" as const, classTypeId: classTypeId as string, seriesIds: ids };
  },
});

export const classOnce = defineTool({
  description:
    "Add one dated class outside the weekly timetable: of a class type there is, or of a new one " +
    "by its name (in the stream given, or in none). Its date and start are local times of the " +
    "time zone given. Refused, with nothing made, when that time has passed (past), or when " +
    "a new class's name is one there is already (name_taken: give its classTypeId).",
  input: z.object({
    classTypeId: z.string().min(1).max(64).optional().describe("The class it is one of"),
    name: z.string().trim().min(1).max(80).optional().describe("Or a new class's name"),
    streamId: z.string().min(1).max(64).optional().describe("The stream a new class is in"),
    date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .describe("The local date it is on, YYYY-MM-DD"),
    time: z
      .string()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
      .describe("When it starts, HH:MM local time"),
    length: z.number().int().min(5).max(1440).describe("In minutes"),
    timeZone: z.string().min(1).max(64).describe("The zone its times are in: Australia/Sydney"),
    places: z.number().int().min(0).max(10_000).describe("Its class capacity"),
    roomId: z.string().min(1).max(64).optional().describe("Where it is on"),
    staffMemberId: z.string().min(1).max(64).optional().describe("Who takes it"),
    notes: z.string().trim().max(2000).optional().describe("A note customers read"),
    wetPlace: z.string().trim().max(200).optional().describe("Where it moves in wet weather"),
  }),
  output: z.object({
    result: z.literal("added"),
    classId: z.string(),
    classTypeId: z.string(),
  }),
  risk: "write",
  permission: TIMETABLE,
  async handler(input, ctx) {
    const fail = (reason: string, message: string): never => {
      throw new OpsCallError("invalid_input", message, { reason });
    };
    if (Boolean(input.classTypeId) === Boolean(input.name)) {
      fail("one_of", "Give classTypeId, or the name of a new class.");
    }
    const starts = localInstant(input.date, input.time, input.timeZone);
    if (starts <= Date.now()) fail("past", "That time has passed. Choose a later one.");
    let classTypeId = input.classTypeId;
    if (input.name) {
      const wanted = input.name.toLowerCase();
      const types = await ctx.ops.call<ListShape>("record.list", {
        object: CLASS_TYPE,
        limit: 200,
      });
      if (types.items.some((t) => (text(t.values.name) ?? "").toLowerCase() === wanted)) {
        fail("name_taken", `${input.name} is already a class. Choose it from the list.`);
      }
      const made = await ctx.ops.call<{ id: string }>("record.create", {
        object: CLASS_TYPE,
        values: { name: input.name, ...(input.streamId ? { stream: input.streamId } : {}) },
      });
      classTypeId = made.id;
    }
    const made = await ctx.ops.call<{ id: string }>("record.create", {
      object: CLASS,
      values: {
        classType: classTypeId,
        startsAt: new Date(starts).toISOString(),
        endsAt: new Date(starts + input.length * MINUTE).toISOString(),
        timezone: input.timeZone,
        places: input.places,
        ...(input.roomId ? { room: input.roomId } : {}),
        ...(await placeOf(ctx, input)),
        ...(input.staffMemberId ? { staffMember: input.staffMemberId } : {}),
        ...(input.notes ? { notes: input.notes } : {}),
        ...(input.wetPlace ? { wetPlace: input.wetPlace } : {}),
      },
    });
    return { result: "added" as const, classId: made.id, classTypeId: classTypeId as string };
  },
});

/** What a previewed change of one weekly class would move and cancel (recurring.change). */
interface WeeklyPreview {
  count: number;
  moved: { classes: number; bookings: number };
  cancelled: { classes: number; bookings: number };
}

/** The host's call for a step: a change of the weekly class, or some of its days split off. */
const weeklyCall = (step: WeeklyStep, from: string) =>
  step.split
    ? ([
        "recurring.split",
        {
          object: SERIES,
          id: step.id,
          weekdays: step.split.weekdays,
          values: step.split.values,
          from,
        },
      ] as const)
    : (["recurring.change", { object: SERIES, id: step.id, values: step.values, from }] as const);

/** Ask the host what a change to a weekly class would do to its booked classes; nothing written. */
async function previewWeekly(
  ctx: ExtensionContext,
  step: WeeklyStep,
  from: string,
): Promise<WeeklyPreview> {
  try {
    const [operation, input] = weeklyCall(step, from);
    await ctx.ops.call(operation, { ...input, preview: true });
  } catch (error) {
    const details = detailsOf(error);
    if (details.rule !== "recurring_preview") throw error;
    const records = Array.isArray(details.records)
      ? (details.records as { action?: string; followers?: number }[])
      : [];
    const sum = (rows: typeof records) => ({
      classes: rows.length,
      bookings: rows.reduce((n, r) => n + (r.followers ?? 0), 0),
    });
    return {
      count: num(details.count) ?? records.length,
      moved: sum(records.filter((r) => r.action !== "cancel")),
      cancelled: sum(records.filter((r) => r.action === "cancel")),
    };
  }
  // A preview never answers: a host that made the change would be a fault, said plainly.
  throw new OpsCallError("conflict", "The host did not preview the change.", { reason: "changed" });
}

/** One weekly class's change: the values it takes, or its end. */
interface WeeklyStep {
  id: string;
  values: Record<string, unknown>;
  ends: boolean;
  /**
   * These days leave it for a weekly class of their own, made from `values`: each week's class on
   * them goes with its bookings (`recurring.split`). `values` above then says only what it loses.
   */
  split?: { weekdays: string[]; values: Record<string, unknown> };
}

/**
 * Changes weekly classes from a date, all or none where the host allows: asks the host what each
 * would move and cancel, answers `confirm` with the totals unless `confirm` is their number of
 * booked classes, then makes each change with the count the host gave for it.
 */
async function changeWeekly(
  ctx: ExtensionContext,
  steps: readonly WeeklyStep[],
  from: string,
  confirm: number | undefined,
) {
  const previews = new Map<string, WeeklyPreview>();
  for (const step of steps) {
    previews.set(step.id, await previewWeekly(ctx, step, from));
  }
  const total = (pick: (p: WeeklyPreview) => { classes: number; bookings: number }) =>
    [...previews.values()].reduce(
      (sum, p) => ({
        classes: sum.classes + pick(p).classes,
        bookings: sum.bookings + pick(p).bookings,
      }),
      { classes: 0, bookings: 0 },
    );
  const moved = total((p) => p.moved);
  const cancelled = total((p) => p.cancelled);
  const classes = moved.classes + cancelled.classes;
  if (classes > 0 && confirm !== classes) {
    return { result: "confirm" as const, classes, moved, cancelled };
  }
  const added: string[] = [];
  for (const step of steps) {
    const count = previews.get(step.id)?.count ?? 0;
    try {
      const [operation, input] = weeklyCall(step, from);
      const done = await ctx.ops.call<{ made?: string }>(operation, {
        ...input,
        ...(count > 0 ? { confirm: count } : {}),
      });
      if (step.split && done.made) added.push(done.made);
    } catch (error) {
      // Booked or cancelled meanwhile: the count the person confirmed no longer holds.
      if (detailsOf(error).rule === "recurring_confirm") {
        throw new OpsCallError("conflict", "Bookings changed while this was saved. Try again.", {
          reason: "changed",
        });
      }
      throw error;
    }
  }
  return { result: "changed" as const, moved, cancelled, added };
}

/** Who a changed weekly class puts in two classes at once, from a date: its next 200 classes. */
async function clashesAfter(ctx: Ctx, series: readonly string[], from: string) {
  if (!series.length) return [];
  // A day either side of the date covers any zone; a class that was not moved clashes no more now.
  const since = new Date(Math.max(Date.now(), Date.parse(`${from}T00:00:00Z`) - DAY)).toISOString();
  const { items } = await ctx.ops.call<ListShape>("record.list", {
    object: CLASS,
    filter: {
      and: [
        { field: "series", op: "in", value: [...series] },
        { field: "state", op: "eq", value: "scheduled" },
        { field: "startsAt", op: "gte", value: since },
      ],
    },
    sort: { field: "startsAt", direction: "asc" },
    limit: 200,
  });
  return clashesOf(
    ctx,
    items.map((item) => item.id),
  );
}

const touched = z.object({
  classes: z.number().describe("Classes with someone booked or waiting"),
  bookings: z.number().describe("Their bookings, waiting ones too"),
});

export const classTimes = defineTool({
  description:
    "Change when a class is on, from a date: give every weekly time it is to have from then (each " +
    "with its days, start and minutes; one it has now by its id, a new one without). A time left " +
    "out ends the day before the date; a time changed moves its classes from the date, a day " +
    "swapped for another moves each week's class to the new day with its bookings, and days " +
    "taken off one time and given as a new time of their own take their classes and bookings " +
    "to it; earlier " +
    "classes stay as they were. roomId and places, when given, are set on every time. When " +
    "classes with people booked or waiting would move or be cancelled, nothing is changed and " +
    "the answer is confirm with how many classes and bookings move and how many are cancelled: " +
    "call again with confirm set to that total of classes. The people booked are then emailed " +
    "the new time, or that their class is cancelled, as when one class is changed. A person's " +
    "act: called by anyone else it waits for a person to approve it. With a location, only the " +
    "times there are changed; those at other locations stay as they are. Refused " +
    "when two times share a day and start (same_time) or a time is not this class's (not_found).",
  input: z.object({
    classTypeId: z.string().min(1).max(64).describe("The class"),
    from: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .describe("The local date the change applies from, YYYY-MM-DD"),
    times: z
      .array(
        z.object({
          id: z.string().min(1).max(64).optional().describe("The weekly class it is now"),
          weekdays: z.array(z.enum(["mon", "tue", "wed", "thu", "fri", "sat", "sun"])).min(1),
          time: z
            .string()
            .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
            .describe("When it starts, HH:MM local time"),
          length: z.number().int().min(5).max(1440).describe("In minutes"),
        }),
      )
      .max(14)
      .describe("Every time it is on from the date; none ends the class"),
    roomId: z
      .string()
      .min(1)
      .max(64)
      .nullable()
      .optional()
      .describe("Where it is on; null: nowhere"),
    places: z.number().int().min(0).max(10_000).optional().describe("Its class capacity"),
    location: locationInput,
    confirm: z
      .number()
      .int()
      .min(1)
      .optional()
      .describe("How many booked classes move or are cancelled, as the confirm answer said"),
  }),
  output: z.discriminatedUnion("result", [
    z.object({
      result: z.literal("confirm"),
      classes: z.number().describe("The number to confirm with"),
      moved: touched,
      cancelled: touched,
      clashes: clashes.optional(),
    }),
    z.object({
      result: z.literal("changed"),
      changed: z.number().describe("Weekly times changed"),
      ended: z.number().describe("Weekly times ended"),
      added: z.array(z.string()).describe("The weekly classes made"),
      moved: touched,
      cancelled: touched,
      clashes,
    }),
  ]),
  // Its confirm moves and cancels booked classes: a destructive write, and a person's act
  // (ADR 0552): the assistant, MCP clients and automations may ask, and it waits for a person.
  risk: "destructive",
  personApproves: true,
  permission: TIMETABLE,
  async handler(input, ctx) {
    const fail = (code: string, reason: string, message: string): never => {
      throw new OpsCallError(code, message, { reason });
    };
    const on = new Set<string>();
    for (const row of input.times) {
      for (const weekday of row.weekdays) {
        const key = `${weekday} ${row.time}`;
        if (on.has(key))
          fail("invalid_input", "same_time", "Two of the times are the same day and start.");
        on.add(key);
      }
    }
    const type = await ctx.ops
      .call<RecordShape>("record.get", { object: CLASS_TYPE, id: input.classTypeId })
      .catch((error: unknown) => {
        if (error instanceof OpsCallError && error.code === "not_found") {
          return fail("not_found", "not_found", "No such class.");
        }
        throw error;
      });
    const yesterday = new Date(Date.now() - DAY).toISOString().slice(0, 10);
    const current = (
      await ctx.ops.call<ListShape>("record.list", {
        object: SERIES,
        filter: {
          and: [
            { field: "classType", op: "eq", value: input.classTypeId },
            { field: "state", op: "eq", value: "active" },
            ...(input.location
              ? [{ field: "location", op: "eq", value: input.location } as const]
              : []),
          ],
        },
        limit: 200,
      })
    ).items.filter((s) => (text(s.values.lastDate) ?? "9999") >= yesterday);
    const byId = new Map(current.map((s) => [s.id, s]));
    for (const row of input.times) {
      if (row.id && !byId.has(row.id))
        fail("not_found", "not_found", "A time is not this class's.");
    }
    const shared: Record<string, unknown> = {
      ...(input.roomId !== undefined ? { room: input.roomId } : {}),
      ...(input.places !== undefined ? { places: input.places } : {}),
    };
    const dayBefore = new Date(Date.parse(`${input.from}T00:00:00Z`) - DAY)
      .toISOString()
      .slice(0, 10);
    const same = (a: unknown, b: unknown) =>
      JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
    // In a room its members book, a time over someone's booking says whose it is.
    const over = new Map<string, (typeof input.times)[number][]>();
    for (const row of input.times) {
      const own = (row.id ? byId.get(row.id) : current[0])?.values.room;
      const into = input.roomId !== undefined ? input.roomId : text(own);
      if (into) over.set(into, [...(over.get(into) ?? []), row]);
    }
    for (const [into, rows] of over) await refuseOverBooked(ctx, into, rows, input.from);
    // What each weekly class it has now is to become: changed values, or its end.
    const steps: WeeklyStep[] = [];
    const kept = new Set(input.times.flatMap((row) => (row.id ? [row.id] : [])));
    for (const series of current) {
      if (!kept.has(series.id)) {
        // Ended the day before; one that would never have run is ended outright.
        const never = (text(series.values.firstDate) ?? "") > dayBefore;
        steps.push({
          id: series.id,
          values: never ? { state: "ended" } : { lastDate: dayBefore },
          ends: true,
        });
      }
    }
    for (const row of input.times) {
      const series = row.id ? byId.get(row.id) : undefined;
      if (!series) continue;
      const wanted: Record<string, unknown> = {
        weekdays: WEEKDAY_ORDER.filter((d) => (row.weekdays as string[]).includes(d)),
        time: row.time,
        length: row.length,
        ...shared,
      };
      const now = {
        ...series.values,
        weekdays: WEEKDAY_ORDER.filter((d) =>
          (Array.isArray(series.values.weekdays) ? series.values.weekdays : []).includes(d),
        ),
      } as Record<string, unknown>;
      const values = Object.fromEntries(
        Object.entries(wanted).filter(([field, value]) => !same(now[field], value)),
      );
      if (Object.keys(values).length) steps.push({ id: series.id, values, ends: false });
    }
    // A new time takes the class's room and capacity as given, or as its other times have them.
    const like = current[0]?.values ?? {};
    const room = input.roomId !== undefined ? input.roomId : text(like.room);
    const places = input.places ?? num(like.places) ?? 0;
    const name = text(type.values.name) ?? "";
    const made = (row: (typeof input.times)[number]) => ({
      title: name,
      classType: input.classTypeId,
      weekdays: WEEKDAY_ORDER.filter((d) => (row.weekdays as string[]).includes(d)),
      time: row.time,
      length: row.length,
      places,
      firstDate: input.from,
      ...(room ? { room } : {}),
      ...(input.location ? { location: input.location } : {}),
    });
    // Days taken off one time and given a time of their own (Monday off the 6 am row, a new row
    // for Monday at 7): those days' classes go to the new time with their bookings, when the
    // first time changes in nothing else.
    const fresh: (typeof input.times)[number][] = [];
    for (const row of input.times.filter((r) => !r.id)) {
      const days = made(row).weekdays;
      const step = steps.find((s) => {
        if (s.ends || s.split || !same(Object.keys(s.values), ["weekdays"])) return false;
        const now = byId.get(s.id)?.values.weekdays;
        const left = s.values.weekdays as string[];
        const was = WEEKDAY_ORDER.filter((d) => (Array.isArray(now) ? now : []).includes(d));
        return (
          left.length > 0 &&
          left.every((d) => was.includes(d)) &&
          same(
            was.filter((d) => !left.includes(d)),
            days,
          )
        );
      });
      if (!step) {
        fresh.push(row);
        continue;
      }
      // Its days keep what the time they leave has: its location and capacity unless the call
      // gives them, its coach, its zone and the date it ends.
      const from = byId.get(step.id)?.values ?? {};
      const { room: _room, ...own } = made(row);
      const roomOf = input.roomId !== undefined ? input.roomId : text(from.room);
      step.split = {
        weekdays: days,
        values: {
          ...own,
          places: input.places ?? num(from.places) ?? 0,
          ...(roomOf ? { room: roomOf } : {}),
          ...(text(from.staffMember) ? { staffMember: text(from.staffMember) } : {}),
          ...(text(from.timezone) ? { timezone: text(from.timezone) } : {}),
          ...(text(from.lastDate) ? { lastDate: text(from.lastDate) } : {}),
        },
      };
    }
    const done = await changeWeekly(ctx, steps, input.from, input.confirm);
    if (done.result === "confirm") return done;
    const { moved, cancelled } = done;
    let added: string[] = [...done.added];
    if (fresh.length) {
      const created = await ctx.ops.call<{ ids: string[] }>("record.createMany", {
        object: SERIES,
        records: fresh.map(made),
      });
      added = [...added, ...created.ids];
    }
    return {
      result: "changed" as const,
      changed: steps.filter((s) => !s.ends).length,
      ended: steps.filter((s) => s.ends).length,
      added,
      moved,
      cancelled,
      clashes: await clashesAfter(
        ctx,
        [...steps.filter((step) => !step.ends).map((step) => step.id), ...done.added],
        input.from,
      ),
    };
  },
});

export const closeGym = defineTool({
  description:
    "Close the business for a day or a run of days (a holiday): no class is held or made on them, and " +
    "every class already on them is cancelled. When classes with people booked or waiting would " +
    "be cancelled, nothing is changed and the answer is confirm with how many classes and " +
    "bookings: call again with confirm set to that number of classes. The people booked are " +
    "then emailed that their class is cancelled, as when one class is cancelled. A person's act: " +
    "called by anyone else it waits for a person to approve it. Refused when until is before " +
    "from (dates) or the last day has passed (past).",
  input: z.object({
    from: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .describe("The first day closed, YYYY-MM-DD"),
    until: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .describe("The last day closed, YYYY-MM-DD; the same as from for one day"),
    reason: z.string().trim().max(120).optional().describe("Why, as staff read it"),
    locations: z
      .array(z.string().min(1).max(64))
      .max(100)
      .optional()
      .describe("Only these locations close; left out, every one"),
    membersReason: z
      .string()
      .trim()
      .max(200)
      .optional()
      .describe("Why, as customers read it: on each class it cancels, and in their email"),
    today: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .describe("Today's local date, YYYY-MM-DD"),
    confirm: z.number().int().min(1).optional().describe("The classes count a confirm answered"),
  }),
  output: z.discriminatedUnion("result", [
    z.object({ result: z.literal("closed"), id: z.string(), cancelled: touched }),
    z.object({ result: z.literal("confirm"), classes: z.number(), cancelled: touched }),
    z.object({ result: z.literal("refused"), reason: z.enum(["dates", "past"]) }),
  ]),
  risk: "destructive",
  personApproves: true,
  permission: TIMETABLE,
  async handler(input, ctx) {
    if (input.until < input.from) return { result: "refused" as const, reason: "dates" as const };
    if (input.until < input.today) return { result: "refused" as const, reason: "past" as const };
    const values = {
      name: input.reason || "Closed",
      fromDate: input.from,
      untilDate: input.until,
      ...(input.locations?.length ? { locations: input.locations } : {}),
      ...(input.membersReason ? { membersReason: input.membersReason } : {}),
    };
    const none = { classes: 0, bookings: 0 };
    if (input.confirm === undefined) {
      try {
        const made = await ctx.ops.call<RecordShape>("record.create", { object: CLOSURE, values });
        return { result: "closed" as const, id: made.id, cancelled: none };
      } catch (error) {
        const details = detailsOf(error);
        if (details.rule !== "recurring_confirm") throw error;
        const records = Array.isArray(details.records)
          ? (details.records as { followers?: number }[])
          : [];
        return {
          result: "confirm" as const,
          classes: num(details.count) ?? records.length,
          cancelled: {
            classes: records.length,
            bookings: records.reduce((n, r) => n + (r.followers ?? 0), 0),
          },
        };
      }
    }
    try {
      // Asked once more for what it cancels, so the answer says the bookings too; with nobody
      // booked any more the gym is closed by this call.
      let bookings = 0;
      try {
        const made = await ctx.ops.call<RecordShape>("record.create", { object: CLOSURE, values });
        return { result: "closed" as const, id: made.id, cancelled: none };
      } catch (error) {
        const details = detailsOf(error);
        if (details.rule !== "recurring_confirm") throw error;
        bookings =
          num(details.followers) ??
          (Array.isArray(details.records)
            ? (details.records as { followers?: number }[]).reduce(
                (n, r) => n + (r.followers ?? 0),
                0,
              )
            : 0);
      }
      const made = await ctx.ops.call<RecordShape>("recurring.close", {
        object: CLOSURE,
        values,
        confirm: input.confirm,
      });
      return {
        result: "closed" as const,
        id: made.id,
        cancelled: { classes: input.confirm, bookings },
      };
    } catch (error) {
      // Booked or cancelled meanwhile: the count the person confirmed no longer holds.
      if (detailsOf(error).rule === "recurring_confirm") {
        throw new OpsCallError("conflict", "Bookings changed while this was saved. Try again.", {
          reason: "changed",
        });
      }
      throw error;
    }
  },
});

export const openGym = defineTool({
  description:
    "Open the business again on days it was closed: the closure is removed, and the weekly classes " +
    "of its days that were never made are made by the next run. A class the closure cancelled " +
    "stays cancelled. A person's act: called by anyone else it waits for a person to approve " +
    "it. Refused when the closure is not found (not_found).",
  input: z.object({ closureId: z.string().min(1).max(64).describe("The closure") }),
  output: z.discriminatedUnion("result", [
    z.object({ result: z.literal("opened") }),
    z.object({ result: z.literal("refused"), reason: z.literal("not_found") }),
  ]),
  risk: "destructive",
  personApproves: true,
  permission: TIMETABLE,
  async handler(input, ctx) {
    try {
      await ctx.ops.call("record.delete", { object: CLOSURE, id: input.closureId });
    } catch (error) {
      if (error instanceof OpsCallError && error.code === "not_found") {
        return { result: "refused" as const, reason: "not_found" as const };
      }
      throw error;
    }
    return { result: "opened" as const };
  },
});

/** A local date and time of day in a zone, as an instant. */
export function localInstant(date: string, time: string, zone: string): number {
  const [h = 0, m = 0] = time.split(":").map(Number);
  // The wall clock that many minutes after the day's midnight, set right across a clock change.
  const guess = localMidnight(date, zone) + (h * 60 + m) * MINUTE;
  const shown = new Intl.DateTimeFormat("en-GB", {
    timeZone: zone,
    hourCycle: "h23",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(guess));
  const [sh = 0, sm = 0] = shown.split(":").map(Number);
  let off = h * 60 + m - (sh * 60 + sm);
  if (off > 720) off -= 1440;
  if (off < -720) off += 1440;
  return guess + off * MINUTE;
}

/** The local date and time of day of an instant in a zone. */
export function localOf(
  instant: string,
  zone: string,
): { date: string; time: string; weekday: string } {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: zone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(new Date(instant));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  const date = `${get("year")}-${get("month")}-${get("day")}`;
  return { date, time: `${get("hour")}:${get("minute")}`, weekday: weekdayOf(date) };
}

/** A local date's weekday, mon to sun. */
const weekdayOf = (date: string): string =>
  WEEKDAY_ORDER[(new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7] as string;

/** A class's bookings that hold a place, a use or a turn in the queue: the people told of a move. */
const TOLD = ["booked", "waiting", "pending"];

export const classMove = defineTool({
  description:
    "Move a scheduled class that has not started to another day or time, or make it longer or " +
    "shorter: this one class (every false), or its weekly class from this date on (every true: " +
    "that weekday's class every week takes the new day, start and minutes, and each week's " +
    "class keeps its bookings; when the weekly class is on other days too and the time or " +
    "minutes change, this weekday becomes a weekly class of its own and its classes from the " +
    "date go with it, bookings kept). When people " +
    "are booked or waiting, nothing is changed and the answer is confirm with how many classes " +
    "and bookings move and are cancelled: call again with confirm set to that number of " +
    "classes. They are then emailed the new time, or that the class is cancelled. A person's " +
    "act: called by anyone else it waits for a person to approve it. Refused for a class that " +
    "is not scheduled or has started (not_scheduled, started), and for every on a class that " +
    "is not weekly (not_weekly).",
  input: z.object({
    classId: z.string().min(1).max(64),
    date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .describe("The local date it moves to, YYYY-MM-DD, in the class's own zone"),
    time: z
      .string()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
      .describe("When it starts, HH:MM local time"),
    length: z.number().int().min(5).max(1440).describe("In minutes"),
    every: z.boolean().describe("Every week from this class's date on, not this class alone"),
    confirm: z
      .number()
      .int()
      .min(1)
      .optional()
      .describe("How many booked classes move or are cancelled, as the confirm answer said"),
  }),
  output: z.discriminatedUnion("result", [
    z.object({
      result: z.literal("confirm"),
      classes: z.number().describe("The number to confirm with"),
      moved: touched,
      cancelled: touched,
      clashes: clashes.optional(),
    }),
    z.object({
      result: z.literal("changed"),
      added: z.array(z.string()).describe("A weekly class made for this weekday alone"),
      moved: touched,
      cancelled: touched,
      clashes,
    }),
  ]),
  risk: "destructive",
  personApproves: true,
  permission: TIMETABLE,
  async handler(input, ctx) {
    const fail = (code: string, reason: string, message: string): never => {
      throw new OpsCallError(code, message, { reason });
    };
    const klass = await ctx.ops
      .call<RecordShape>("record.get", { object: CLASS, id: input.classId })
      .catch((error: unknown) => {
        if (error instanceof OpsCallError && error.code === "not_found") {
          return fail("not_found", "not_found", "No such class.");
        }
        throw error;
      });
    const v = klass.values;
    const startsAt = text(v.startsAt);
    if (text(v.state) !== "scheduled" || !startsAt) {
      return fail("conflict", "not_scheduled", "This class is not scheduled.");
    }
    if (Date.parse(startsAt) <= Date.now()) {
      return fail("invalid_input", "started", "This class has started: it is not moved.");
    }
    const zone = text(v.timezone) ?? "UTC";
    const starts = localInstant(input.date, input.time, zone);
    if (starts <= Date.now()) {
      return fail("invalid_input", "past", "That time has passed.");
    }
    const none = { classes: 0, bookings: 0 };
    if (!input.every) {
      const told = (
        await ctx.ops.call<ListShape>("record.list", {
          object: BOOKING,
          filter: {
            and: [
              { field: "class", op: "eq", value: input.classId },
              { field: "state", op: "in", value: TOLD },
            ],
          },
          limit: 200,
        })
      ).items.length;
      const moved = told ? { classes: 1, bookings: told } : none;
      const times = {
        startsAt: new Date(starts).toISOString(),
        endsAt: new Date(starts + input.length * MINUTE).toISOString(),
      };
      // Who the new time puts in two classes at once: both bookings stay, and staff are told
      // before and after (stage 153).
      const twice = told ? await clashesOf(ctx, [input.classId], times) : [];
      if (told && input.confirm !== 1) {
        return {
          result: "confirm" as const,
          classes: 1,
          moved,
          cancelled: none,
          clashes: twice,
        };
      }
      await sayWhoHas(ctx, { roomId: text(v.room), ...times, except: input.classId }, () =>
        ctx.ops.call("record.update", { object: CLASS, id: input.classId, values: times }),
      );
      return { result: "changed" as const, added: [], moved, cancelled: none, clashes: twice };
    }
    const seriesId = text(v.series);
    if (!seriesId) return fail("invalid_input", "not_weekly", "This class is not a weekly class.");
    const series = await ctx.ops.call<RecordShape>("record.get", { object: SERIES, id: seriesId });
    const was = localOf(startsAt, zone);
    const to = weekdayOf(input.date);
    const days = WEEKDAY_ORDER.filter((d) =>
      (Array.isArray(series.values.weekdays) ? series.values.weekdays : []).includes(d),
    );
    const retimed =
      input.time !== text(series.values.time) || input.length !== num(series.values.length);
    const from = [was.date, input.date].sort()[0] as string;
    const inRoom = text(series.values.room);
    if (inRoom) {
      const row = { weekdays: [to], time: input.time, length: input.length };
      await refuseOverBooked(ctx, inRoom, [row], from);
    }
    const swapped = WEEKDAY_ORDER.filter(
      (d) => (d === to || days.includes(d)) && (d === to || d !== was.weekday),
    );
    // Its own weekly class when the others on this weekly class keep their time: this weekday
    // leaves it, and a new weekly class is made for it.
    const apart = retimed && days.some((d) => d !== was.weekday);
    const steps: WeeklyStep[] = [
      apart
        ? {
            id: seriesId,
            values: { weekdays: days.filter((d) => d !== was.weekday) },
            ends: false,
            split: {
              weekdays: [was.weekday],
              values: {
                title: text(series.values.title),
                classType: text(series.values.classType),
                weekdays: [to],
                time: input.time,
                length: input.length,
                places: num(series.values.places) ?? 0,
                firstDate: from,
                ...(text(series.values.room) ? { room: text(series.values.room) } : {}),
                ...(text(series.values.staffMember)
                  ? { staffMember: text(series.values.staffMember) }
                  : {}),
                ...(text(series.values.timezone) ? { timezone: text(series.values.timezone) } : {}),
                // It ends when the weekly class it leaves ends.
                ...(text(series.values.lastDate) ? { lastDate: text(series.values.lastDate) } : {}),
              },
            },
          }
        : {
            id: seriesId,
            values: {
              ...(to !== was.weekday ? { weekdays: swapped } : {}),
              ...(input.time !== text(series.values.time) ? { time: input.time } : {}),
              ...(input.length !== num(series.values.length) ? { length: input.length } : {}),
            },
            ends: false,
          },
    ].filter((step) => Object.keys(step.values).length > 0);
    const done = await changeWeekly(ctx, steps, from, input.confirm);
    if (done.result === "confirm") return done;
    return {
      result: "changed" as const,
      added: done.added,
      moved: done.moved,
      cancelled: done.cancelled,
      clashes: await clashesAfter(ctx, [seriesId, ...done.added], from),
    };
  },
});

const healthNote = z
  .boolean()
  .nullable()
  .describe(
    "A yes on their current health form: a mark only (staff who may read health answers open " +
      "it from the Person page). Null when not shown.",
  );

const healthLine = z
  .string()
  .nullable()
  .describe(
    "What the staff who read health answers wrote for a staff member (stage 177), such as " +
      '"No jumping until 1 May". Null when there is none or it is not shown.',
  );

const onHold = z
  .boolean()
  .nullable()
  .describe("They are on hold: a mark only, never why. Null when not shown.");

/** Who on a class's list is on hold: the host's answer for each, never why (stage 146). */
async function onHoldOf(ctx: Ctx, names: Map<string, string | null>) {
  if (!names.size) return null;
  try {
    const { items } = await ctx.ops.call<{
      items: { personId: string; book: boolean; comeIn: boolean }[];
    }>("person.may", { personIds: [...names.keys()] });
    return new Set(items.filter((i) => !i.book || !i.comeIn).map((i) => i.personId));
  } catch (error) {
    if (error instanceof OpsCallError && error.code === "forbidden") return null;
    throw error;
  }
}

const careMarks = z
  .object({
    photos: z
      .object({ app: z.boolean().nullable(), ads: z.boolean().nullable() })
      .nullable()
      .describe("Whether photos of them may be used; null: not answered, or not asked here"),
    sign: z.enum(["due", "witness"]).nullable().describe("What a signature still waits for"),
    care: z.boolean().describe("There is somebody to call, or a child's care details (careOf)"),
    guestOf: z.string().nullable().describe("Who brings them, for a customer's guest"),
    checkId: z.boolean().describe("No photo is held of a guest, or of who said no to one"),
  })
  .nullable()
  .describe(
    "Photos, signing, whether there is somebody to call, and who brings a guest: marks only. Null " +
      "when not shown",
  );

type CareMarks = NonNullable<z.infer<typeof careMarks>>;

/** What to know about each person on a class's list (stage 178): the host's marks, never the words. */
async function careMarksOf(ctx: Ctx, classId: string, names: Map<string, string | null>) {
  const out = new Map<string, CareMarks>();
  if (!names.size) return out;
  try {
    const { marks } = await ctx.ops.call<{
      marks: {
        personId: string;
        photos: CareMarks["photos"];
        sign: CareMarks["sign"];
        contact: boolean;
        details: boolean;
        guestOf: string | null;
        checkId: boolean;
      }[];
    }>("care.listMarks", { records: BOOKING, value: classId });
    for (const m of marks) {
      out.set(m.personId, {
        photos: m.photos,
        sign: m.sign,
        care: m.contact || m.details,
        guestOf: m.guestOf,
        checkId: m.checkId,
      });
    }
  } catch (error) {
    if (!(error instanceof OpsCallError && error.code === "forbidden")) throw error;
  }
  return out;
}

const needsFirst = z
  .string()
  .nullable()
  .describe('What its class type needs first: "Needs Reformer Intro"; null for nothing');
const missing = z
  .boolean()
  .describe("They do not have what the class needs now: it ran out, or staff booked them");

/** What a class needs, and who on its list is without it (stage 157). */
const missingOf = (ctx: Ctx, klass: z.infer<typeof staffClass>, names: Map<string, unknown>) =>
  klass.classType && klass.needsFirst
    ? withoutNeeds(ctx, klass.classType.id, [...names.keys()])
    : Promise.resolve({ words: null, without: new Set<string>() });

/** What a class's list says of somebody the waitlist asked about a place, or told of one. */
const waitlistFacts = z
  .object({
    askedAt: z.string().nullable().describe("When they were last asked if they want a place"),
    answerBy: z.string().nullable().describe("Until when they may say yes, or could"),
    answer: z
      .enum(["yes", "no", "no_answer"])
      .nullable()
      .describe("What they said; null while they are being asked"),
    answeredAt: z.string().nullable(),
    toldAt: z
      .string()
      .nullable()
      .describe("When they were last told that a place was free to whoever took it first"),
  })
  .nullable()
  .describe("Asked about a place, or told of one; null when neither");

function waitlistOf(values: Record<string, unknown>): z.infer<typeof waitlistFacts> {
  const askedAt = text(values.askedAt);
  const toldAt = text(values.toldAt);
  if (!askedAt && !toldAt) return null;
  const answer = text(values.answer);
  return {
    askedAt,
    answerBy: text(values.answerBy),
    answer: answer === "yes" || answer === "no" || answer === "no_answer" ? answer : null,
    answeredAt: text(values.answeredAt),
    toldAt,
  };
}

/**
 * What a coach is told of a waiter who was passed over: that they were, and that they are on hold
 * where the list says so already. What they hold, or lack, is the front desk's to read.
 */
const passedOverForCoach = (
  reason: string | null,
  onHoldNow: boolean,
): "on_hold" | "other" | null =>
  reason === null ? null : reason === "on_hold" && onHoldNow ? "on_hold" : "other";

const groupOut = z
  .string()
  .nullable()
  .describe("The group or lane staff put them in, for this class only");

/** When a waiter's turn is: staff moved them up, else when they joined (ADR 2252). */
const turnOf = (booking: RecordShape) =>
  text(booking.values.queuedAt) ?? text(booking.createdAt) ?? "";

export const classList = defineTool({
  description:
    "A class's list for staff: the class (as on the day view) and every booking of " +
    "it with the person's name, its state (booked, waiting, cancelled, cancelled late…), " +
    "whether they paid at the desk, the membership or pass it spent from, who booked it, until " +
    "when a booked one's cancel is in time (cancelBy, as mine gives it), and " +
    "for the waitlist when they were moved in, whether they were asked about a place and what " +
    "they said, or why they were passed over. Waiters are last, the next one first. Read-only.",
  input: z.object({ classId: z.string().min(1).max(64) }),
  output: z.object({
    class: staffClass,
    needs: needsFirst,
    bookings: z.array(
      z.object({
        id: z.string(),
        person: named,
        state: z.string().nullable(),
        missing,
        paidAtDesk: z.boolean(),
        holderId: z.string().nullable(),
        bookedBy: z.string().nullable(),
        promotedAt: z.string().nullable().describe("When they were moved in from the waitlist"),
        cancelBy: z
          .string()
          .nullable()
          .describe(
            "While booked: until when a cancel is in time and gives the use back (ISO 8601), as " +
              "the host says (as on mine); null once a cancel would be late, or when not booked",
          ),
        healthNote,
        healthLine,
        care: careMarks,
        onHold,
        passedOver: z
          .string()
          .nullable()
          .describe("While waiting: why a free place could not be theirs (what they hold)"),
        waitlist: waitlistFacts,
        online: z.boolean().describe("They join online, and take no place in the room"),
        adult: adultShown,
        withChild: z.boolean().describe("There with a child, whose booking theirs goes with"),
        miss: missOut,
        lateSays: z
          .string()
          .nullable()
          .describe("While booked and a cancel would be late: what it costs them, in words"),
        makeUpIfCancelled: z
          .boolean()
          .describe("Cancelled now they get a make-up class, in place of the class back"),
        gear: listedGear,
        gearDue: z.number().describe("What the gear comes to, in the currency's major unit"),
        gearPaid: z.enum(["with_booking", "at_desk"]).nullable(),
        marks: marksOut,
        group: groupOut,
      }),
    ),
    gearLine: gearLine,
  }),
  risk: "read",
  // The front desk (ADR 0600): any staff member holds it as any tool; a coach is granted it.
  permission: "bookings:desk",
  // Live (stage 74): read again when one of the class's bookings changes.
  live: true,
  async handler(input, ctx) {
    const { klass, bookings, names } = await listOf(ctx, input.classId);
    ctx.live.watch(BOOKING, "class", klass.id);
    const booked = bookings.filter((b) => text(b.values.state) === "booked").map((b) => b.id);
    const [notes, care, held, { words: needs, without }, marks, inTimeUntil] = await Promise.all([
      healthNotesOf(ctx, klass.id, names),
      careMarksOf(ctx, klass.id, names),
      onHoldOf(ctx, names),
      missingOf(ctx, klass, names),
      marksOf(ctx, klass, names.size > 0),
      // Until when a cancel is in time: the host's answer for each booked one, as mine gives it.
      Promise.all(booked.map((id) => cancelInTimeUntil(ctx, id))),
    ]);
    const cancelBy = new Map(booked.map((id, i) => [id, inTimeUntil[i] ?? null]));
    // What cancelling now costs each a cancel would be late for: none once the class has started.
    const started = klass.startsAt !== null && Date.parse(klass.startsAt) <= Date.now();
    const makeUp = new Set<string>();
    if (!started && (await makeUpsOn(ctx))) {
      await Promise.all(
        booked.map(async (id) => {
          const into = cancelBy.get(id) ? "cancelled" : "late_cancelled";
          if ((await makeUpFor(ctx, id, into, false)).makeUp) makeUp.add(id);
        }),
      );
    }
    const lateSays = new Map(
      await Promise.all(
        (started ? [] : booked.filter((id) => !cancelBy.get(id))).map(async (id) => {
          const cost = await costIfAny(ctx, id);
          return [id, cost && staffLateWords(cost, klass.timeZone, makeUp.has(id))] as const;
        }),
      ),
    );
    return {
      class: klass,
      needs,
      bookings: bookings.map((booking) => {
        const personId = text(booking.values.person);
        return {
          id: booking.id,
          person: personId ? { id: personId, name: names.get(personId) ?? null } : null,
          state: text(booking.values.state),
          missing: personId !== null && without.has(personId),
          healthNote: notes && personId ? notes.has(personId) : null,
          healthLine: (personId && notes?.get(personId)) || null,
          care: (personId && care.get(personId)) || null,
          onHold: held && personId ? held.has(personId) : null,
          paidAtDesk: flag(booking.values.paidOtherwise),
          holderId: text(booking.values.holder),
          bookedBy: text(booking.values.bookedBy),
          promotedAt: text(booking.values.promotedAt),
          cancelBy: cancelBy.get(booking.id) ?? null,
          passedOver: text(booking.values.passedOverReason),
          waitlist: waitlistOf(booking.values),
          online: flag(booking.values.online),
          adult: adultOn(booking.values),
          withChild: flag(booking.values.withChild),
          miss: missOf(booking.values),
          lateSays: lateSays.get(booking.id) ?? null,
          makeUpIfCancelled: makeUp.has(booking.id),
          gear: gearOn(booking.values),
          gearDue: num(booking.values.gearDue) ?? 0,
          gearPaid: paidHow(booking.values.gearPaid),
          marks: marks(personId),
          group: text(booking.values.group),
        };
      }),
      gearLine: gearLineOf(bookings),
    };
  },
});

// --- Attendance, the coach's list (step 7) --------------------------------------------------------

/** Who is marking a list: the staff member who called the tool (never from the input). */
function marker(ctx: Ctx) {
  const staff = ctx.caller?.kind === "staff" ? ctx.caller : null;
  return { markedBy: staff?.userId ?? null, markedByName: staff?.name || null };
}

const marked = z.object({
  result: z.enum(["attended", "no_show", "booked"]),
  bookingId: z.string(),
  message: z.string(),
});

const alreadyMarked = z.object({
  result: z.literal("already"),
  bookingId: z.string(),
  state: z.string().nullable().describe("What the booking is now"),
  markedAt: z.string().nullable(),
  markedBy: z.string().nullable().describe("The name of who marked it first"),
  message: z.string(),
});

const listRefused = z.object({
  result: z.literal("refused"),
  reason: z
    .enum(["not_found", "not_started", "not_booked", "changed", "not_today"])
    .describe(
      "not_started: the list is not open yet (see opensAt). not_booked: the " +
        "booking is not one that can be marked (cancelled, waiting, moved…; see state). changed: " +
        "it changed meanwhile; look again. not_today: a staff member marks names on today's classes " +
        "only; another day's are the desk's.",
    ),
  state: z.string().nullable(),
  opensAt: z.string().nullable(),
  message: z.string(),
});

const STATE_WORDS: Record<string, string> = {
  booked: "booked",
  attended: "ticked as come",
  no_show: "marked as not come",
  waiting: "on the waitlist",
  cancelled: "cancelled",
  late_cancelled: "cancelled late",
  lost: "cancelled and lost",
  excused: "cancelled with the class given back",
  no_show_excused: "marked as not come, with the class given back",
  cancelled_by_us: "cancelled by the business",
  moved: "moved to another class",
  left: "off the waitlist",
  pending: "held while paying",
  expired: "expired",
  [GIVEN_AWAY]: "without a place: it went to someone else",
  [NO_SHOW_GIVEN]: "marked as not come, and the place went to someone else",
};
/** Of a booking whose place went to someone else because they had not come. */
const GONE = new Set([GIVEN_AWAY, NO_SHOW_GIVEN]);
const words = (state: string | null) => STATE_WORDS[state ?? ""] ?? state ?? "unknown";

const sameMoment = (a: string, b: string | null) => b !== null && Date.parse(a) === Date.parse(b);

/** When a name was ticked: when the phone says, if it was today and not ahead of this clock. */
function whenMarked(at: string | undefined): string {
  const now = Date.now();
  const said = at ? Date.parse(at) : Number.NaN;
  return new Date(said <= now && said > now - DAY ? said : now).toISOString();
}

type MarkOut = z.infer<typeof marked> | z.infer<typeof alreadyMarked> | z.infer<typeof listRefused>;

/**
 * Marks one booking as `to` from where it is (one of `from`), from that position or not at all
 * (ADR 0437): of two coaches marking one name at once, one is made and the other is told who was
 * first. The host holds when a list may be marked (from an hour before the class) and which moves
 * a booking may make.
 */
async function markBooking(
  ctx: Ctx,
  bookingId: string,
  to: "attended" | "no_show" | "booked",
  from: readonly string[],
  seen: { at?: string | undefined; markedAt?: string | undefined } = {},
): Promise<MarkOut> {
  const no = (
    reason: z.infer<typeof listRefused>["reason"],
    message: string,
    state: string | null = null,
    opensAt: string | null = null,
  ) => ({ result: "refused" as const, reason, state, opensAt, message });
  let record: RecordShape;
  try {
    record = await ctx.ops.call<RecordShape>("record.get", { object: BOOKING, id: bookingId });
  } catch (error) {
    if (error instanceof OpsCallError && error.code === "not_found") {
      return no("not_found", "No such booking.");
    }
    throw error;
  }
  const already = (now: RecordShape) => {
    const state = text(now.values.state);
    const by = text(now.values.markedByName);
    return {
      result: "already" as const,
      bookingId,
      state,
      markedAt: text(now.values.markedAt),
      markedBy: by,
      message: `Already ${words(state)}${by ? ` by ${by}` : ""}.`,
    };
  };
  const state = text(record.values.state) ?? "";
  if (state === to) return already(record);
  // Unticked on a phone with no signal: only the tick that phone saw, never one made since.
  if (seen.markedAt && !sameMoment(seen.markedAt, text(record.values.markedAt))) {
    return already(record);
  }
  if (!from.includes(state)) {
    return no("not_booked", `This booking is ${words(state)}: it cannot be marked.`, state);
  }
  const values =
    to === "booked"
      ? { state: to, markedAt: null, markedBy: null, markedByName: null }
      : { state: to, markedAt: whenMarked(seen.at), ...marker(ctx) };
  try {
    await ctx.ops.call("record.update", { object: BOOKING, id: bookingId, from: state, values });
  } catch (error) {
    if (!(error instanceof OpsCallError)) throw error;
    const details = detailsOf(error);
    if (details.rule === "role_today") {
      return no("not_today", "A {term:staffmember} marks names on today's classes only.", state);
    }
    if (details.rule === "state_window_not_open") {
      return no(
        "not_started",
        to === "no_show"
          ? "A no-show is marked once the class has started."
          : "The list for this class is not open yet.",
        state,
        text(details.opensAt),
      );
    }
    if (error.code === "conflict") {
      // Someone marked it first (or it moved): say who, from what it is now.
      const now = await ctx.ops.call<RecordShape>("record.get", { object: BOOKING, id: bookingId });
      if (text(now.values.state) === to) return already(now);
      const is = text(now.values.state);
      return no("changed", `It changed meanwhile: it is now ${words(is)}.`, is);
    }
    if (details.rule === "state_move_not_declared" || details.rule === "state_final") {
      return no("not_booked", "This booking cannot be marked.", state);
    }
    throw error;
  }
  return {
    result: to,
    bookingId,
    message:
      to === "attended"
        ? "Ticked: they came."
        : to === "no_show"
          ? "Marked: they did not come. The class stays used."
          : "Unticked: booked again.",
  };
}

const markOutput = z.union([marked, alreadyMarked, listRefused]);

export const markAttended = defineTool({
  description:
    "Tick a booking on a class's list: they came. From an hour before the class, and any time " +
    "after it (a late correction: a no-show ticked becomes attended). Of two staff members ticking one " +
    "name at once, one tick is made and the other is told who was first. A booking that is " +
    "cancelled, waiting or moved cannot be ticked. The use it spent stays spent.",
  input: z.object({
    bookingId: z.string().min(1).max(64),
    at: z
      .string()
      .datetime({ offset: true })
      .optional()
      .describe("When they were ticked, on a phone that had no signal then; left out: now"),
  }),
  output: markOutput,
  risk: "write",
  permission: "bookings:staffmember",
  handler: (input, ctx) =>
    markBooking(ctx, input.bookingId, "attended", ["booked", "no_show"], { at: input.at }),
});

export const undoAttended = defineTool({
  description:
    "Untick a booking ticked by mistake: it is booked again (and, once the class is 30 minutes " +
    "over with others ticked, the host makes it a no-show). Who ticked it and when are cleared.",
  input: z.object({
    bookingId: z.string().min(1).max(64),
    markedAt: z
      .string()
      .datetime({ offset: true })
      .optional()
      .describe("Undo only the tick made at this moment; one made since is left as it is"),
  }),
  output: markOutput,
  risk: "write",
  permission: "bookings:staffmember",
  handler: (input, ctx) =>
    markBooking(ctx, input.bookingId, "booked", ["attended"], { markedAt: input.markedAt }),
});

export const markNoShow = defineTool({
  description:
    "Mark a booked booking as not come (a no-show), once the class has started. The class stays " +
    "used (no money, nothing else follows). The host does this itself for everyone still booked " +
    "30 minutes after the class ends, if anyone on the list was marked.",
  input: z.object({ bookingId: z.string().min(1).max(64) }),
  output: markOutput,
  risk: "write",
  permission: "bookings:staffmember",
  handler: (input, ctx) => markBooking(ctx, input.bookingId, "no_show", ["booked"]),
});

export const markAll = defineTool({
  description:
    "Tick everyone still booked on a class's list at once (from an hour before the class). Each " +
    "name is ticked from where it is or not at all, so a name another staff member ticked meanwhile is " +
    "counted as already ticked, not twice.",
  input: z.object({ classId: z.string().min(1).max(64) }),
  output: z.union([
    z.object({
      result: z.literal("marked"),
      classId: z.string(),
      ticked: z.number().describe("Names ticked now"),
      already: z.number().describe("Names someone else ticked meanwhile"),
      skipped: z.number().describe("Names that changed meanwhile (cancelled, moved…)"),
    }),
    listRefused,
  ]),
  risk: "write",
  permission: "bookings:staffmember",
  async handler(input, ctx) {
    const page = await ctx.ops.call<ListShape>("record.list", {
      object: BOOKING,
      filter: {
        and: [
          { field: "class", op: "eq", value: input.classId },
          { field: "state", op: "eq", value: "booked" },
        ],
      },
      sort: { field: "createdAt", direction: "asc" },
      limit: 200,
    });
    let ticked = 0;
    let already = 0;
    let skipped = 0;
    for (const booking of page.items) {
      const out = await markBooking(ctx, booking.id, "attended", ["booked"]);
      if (out.result === "attended") ticked += 1;
      else if (out.result === "already") already += 1;
      else if (
        out.result === "refused" &&
        (out.reason === "not_started" || out.reason === "not_today")
      )
        return out;
      else skipped += 1;
    }
    return { result: "marked" as const, classId: input.classId, ticked, already, skipped };
  },
});

/** People's names, by id: null for one who is gone. */
export async function namesOf(
  ctx: Ctx,
  people: (string | null)[],
): Promise<Map<string, string | null>> {
  const names = new Map<string, string | null>();
  for (const id of new Set(people)) {
    if (!id) continue;
    try {
      const person = await ctx.ops.call<{ displayName?: string | null } | null>("person.get", {
        id,
      });
      names.set(id, person?.displayName ?? null);
    } catch (error) {
      if (!(error instanceof OpsCallError) || error.code !== "not_found") throw error;
      names.set(id, null);
    }
  }
  return names;
}

/** A class as staff see it, its bookings in the order they were made, and their people's names. */
async function listOf(ctx: Ctx, classId: string) {
  const record = await ctx.ops.call<RecordShape>("record.get", { object: CLASS, id: classId });
  const [klass] = await staffClasses(ctx, [record]);
  const page = await ctx.ops.call<ListShape>("record.list", {
    object: BOOKING,
    filter: { field: "class", op: "eq", value: record.id },
    sort: { field: "createdAt", direction: "asc" },
    limit: 200,
  });
  // Whoever waits is in the order of the queue, which staff may have changed.
  const bookings = [
    ...page.items.filter((b) => text(b.values.state) !== "waiting"),
    ...page.items
      .filter((b) => text(b.values.state) === "waiting")
      .sort((a, b) => turnOf(a).localeCompare(turnOf(b))),
  ];
  const names = await namesOf(
    ctx,
    bookings.map((b) => text(b.values.person)),
  );
  return { klass: klass as z.infer<typeof staffClass>, bookings, names };
}

/**
 * Who on a class's list answered yes on their current health form (stage 44, decision 18): a
 * mark, no content, with the line written for coaches when there is one (stage 177). The host reads the People from the class's bookings itself (never ids from
 * here). Null when the host gives none: a list the assistant reads, or an approved AI's call.
 */
async function healthNotesOf(ctx: Ctx, classId: string, names: Map<string, string | null>) {
  if (!names.size) return null;
  try {
    const { notes } = await ctx.ops.call<{
      notes: { personId: string; healthNote: boolean; line: string | null }[];
    }>("agreement.listHealthNotes", { records: BOOKING, value: classId });
    return new Map(notes.filter((n) => n.healthNote).map((n) => [n.personId, n.line]));
  } catch (error) {
    if (error instanceof OpsCallError && error.code === "forbidden") return null;
    throw error;
  }
}

export const roster = defineTool({
  description:
    "A class's list for its staff member: the class (as on the day view) and every booking of it with " +
    "the person's name and its state (booked, ticked, not come, waiting with the next one " +
    "first, cancelled…), whether they were asked about a place and what they said, or that a free " +
    "place could not be theirs (never why, but for on hold), who marked it and when. Nothing " +
    "about what anyone paid with or holds. Read-only.",
  input: z.object({ classId: z.string().min(1).max(64) }),
  output: z.object({
    class: staffClass,
    needs: needsFirst,
    bookings: z.array(
      z.object({
        id: z.string(),
        person: named,
        state: z.string().nullable(),
        markedAt: z.string().nullable(),
        markedBy: z.string().nullable().describe("The name of who marked it"),
        promotedAt: z.string().nullable().describe("When they were moved in from the waitlist"),
        passedOver: z
          .enum(["on_hold", "other"])
          .nullable()
          .describe(
            "While waiting: a free place could not be theirs. on_hold as onHold says it; any other " +
              "reason is the front desk's to read (see classList)",
          ),
        waitlist: waitlistFacts,
        healthNote,
        healthLine,
        care: careMarks,
        online: z.boolean().describe("They join online, and take no place in the room"),
        onHold,
        adult: adultShown,
        gear: listedGearOnly,
        missing,
        marks: marksOut,
        group: groupOut,
        goneAt: z
          .string()
          .nullable()
          .describe("Of one whose place was given away because they had not come: when it went"),
      }),
    ),
    gearLine: gearLine,
    reader: z
      .string()
      .nullable()
      .describe("The account reading it: ticks a device keeps until there is a signal are theirs"),
    walkIns: z.boolean().describe("Whether somebody not booked may be added as they walk in"),
  }),
  risk: "read",
  permission: "bookings:staffmember",
  // Live (stage 74): read again when one of the class's bookings changes.
  live: true,
  async handler(input, ctx) {
    const { klass, bookings, names } = await listOf(ctx, input.classId);
    ctx.live.watch(BOOKING, "class", klass.id);
    const [notes, care, held, { words: needs, without }, marks, walkIns] = await Promise.all([
      healthNotesOf(ctx, klass.id, names),
      careMarksOf(ctx, klass.id, names),
      onHoldOf(ctx, names),
      missingOf(ctx, klass, names),
      marksOf(ctx, klass, names.size > 0),
      klass.day.turnUp || takesWalkIns(ctx, klass.id),
    ]);
    return {
      class: klass,
      needs,
      bookings: bookings.map((booking) => {
        const personId = text(booking.values.person);
        return {
          id: booking.id,
          person: personId ? { id: personId, name: names.get(personId) ?? null } : null,
          state: text(booking.values.state),
          markedAt: text(booking.values.markedAt),
          markedBy: text(booking.values.markedByName),
          promotedAt: text(booking.values.promotedAt),
          passedOver: passedOverForCoach(
            text(booking.values.passedOverReason),
            Boolean(held && personId && held.has(personId)),
          ),
          waitlist: waitlistOf(booking.values),
          healthNote: notes && personId ? notes.has(personId) : null,
          healthLine: (personId && notes?.get(personId)) || null,
          care: (personId && care.get(personId)) || null,
          online: flag(booking.values.online),
          onHold: held && personId ? held.has(personId) : null,
          adult: adultOn(booking.values),
          gear: gearOnlyOn(booking.values),
          missing: personId !== null && without.has(personId),
          marks: marks(personId),
          group: text(booking.values.group),
          goneAt: GONE.has(text(booking.values.state) ?? "") ? (booking.updatedAt ?? null) : null,
        };
      }),
      gearLine: gearLineOf(bookings),
      reader: marker(ctx).markedBy,
      walkIns,
    };
  },
});

const careWords = z.string().nullable();

export const careOf = defineTool({
  description:
    "Whom to call in an emergency for one person on a class's list, and for a child what they are " +
    "allergic to, their medicine and who can collect them. For the staff on that class: a " +
    "staff member's own login opens it on the class's day only. The host records who read whose. Read-only.",
  input: z.object({ classId: z.string().min(1).max(64), personId: z.string().min(1).max(64) }),
  output: z.object({
    contact: z
      .object({ name: z.string(), relation: careWords, phone: z.string() })
      .nullable()
      .describe("Whom to call"),
    details: z
      .object({ allergies: careWords, medicine: careWords, collect: careWords })
      .nullable()
      .describe("A child's care details, in their parent's words"),
  }),
  risk: "read",
  permission: "bookings:staffmember",
  async handler(input, ctx) {
    const { contact, details } = await ctx.ops.call<{
      contact: {
        firstName: string;
        lastName: string;
        relation: string | null;
        phone: string;
      } | null;
      details: { allergies: string | null; medicine: string | null; collect: string | null } | null;
    }>("person.careOnList", {
      records: BOOKING,
      value: input.classId,
      personId: input.personId,
    });
    return {
      contact: contact && {
        name: `${contact.firstName} ${contact.lastName}`.trim(),
        relation: contact.relation,
        phone: contact.phone,
      },
      details,
    };
  },
});

// --- Moving people and cancelling a class (step 7) ------------------------------------------------

const moveRefusal = z
  .enum(["not_booked", "same_class", "started", "guest"])
  .describe(
    "guest: it is the place of a guest, which goes with the booking of whoever brings them. " +
      "not_booked: only a booked booking moves. same_class: it is already on that class. started: " +
      "its class has started; giving its use back is returnUse's.",
  );

export const move = defineTool({
  description:
    "Staff move a customer's booking to another class, with the use it spent, in one batch: the " +
    "old booking is moved (its place given back, to the waitlist first before its cut-off), a " +
    "new booking is made on the other class, and the use is spent again on it from the same " +
    "membership or pass. Refused whole, with nothing changed, when the other class is full " +
    "(places held for its waitlist included: raise its places first), was cancelled or is over, " +
    "they are already booked on it, or the use cannot be spent in that class's week or period. " +
    "Only a booked booking, before its class starts. A booking paid at the desk moves paid at " +
    "the desk. When it passes a booking window or a limit on how much one person books, the " +
    "answer is confirm with each rule in words and nothing moves: a person on the staff asks again " +
    "with those codes in anyway.rules. Audited.",
  input: z.object({
    bookingId: z.string().min(1).max(64),
    toClassId: z.string().min(1).max(64),
    note: z.string().max(2000).optional(),
    anyway: anywaySchema.optional(),
  }),
  output: z.union([
    z.object({
      result: z.literal("moved"),
      fromBookingId: z.string(),
      bookingId: z.string().describe("The new booking"),
      classId: z.string(),
      holderId: z.string().nullable().describe("The membership or pass the use is spent from"),
    }),
    refused,
    refused.extend({ reason: moveRefusal }),
    passesRules,
  ]),
  risk: "write",
  // The front desk (ADR 0600): any staff member holds it as any tool; a coach is granted it.
  permission: "bookings:desk",
  async handler(input, ctx) {
    const no = (reason: z.infer<typeof moveRefusal>, message: string) => refuse(reason, message);
    let old: RecordShape;
    try {
      old = await ctx.ops.call<RecordShape>("record.get", { object: BOOKING, id: input.bookingId });
    } catch (error) {
      if (error instanceof OpsCallError && error.code === "not_found") {
        return refusalOf(error, "cancel");
      }
      throw error;
    }
    const state = text(old.values.state);
    if (state !== "booked") {
      return no("not_booked", `This booking is ${words(state)}: only a booked one moves.`);
    }
    // A guest is there with whoever brings them (stage 181): a place somewhere else is not theirs.
    if (text(old.values.guestOf)) {
      return no("guest", "This is a guest's place, so it can't be moved. Cancel it instead.");
    }
    if (text(old.values.class) === input.toClassId) {
      return no("same_class", "It is already booked on that class.");
    }
    const staff = ctx.caller?.kind === "staff" ? ctx.caller : null;
    const person = text(old.values.person);
    try {
      // The host moves the old booking in this create's batch (the allowance's `movedFrom`): its
      // place given back, the use spent again here from the same holder; or nothing at all.
      // What staff let them past on the old class is not carried over: they are told again.
      const past = await pastRules(
        ctx,
        { classId: input.toClassId, person, leaving: old.id },
        input.anyway,
        (kept) =>
          ctx.ops.call<RecordShape>("record.create", {
            object: BOOKING,
            values: {
              class: input.toClassId,
              person,
              movedFrom: old.id,
              ...withOf(old.values),
              ...(staff?.userId ? { bookedBy: staff.userId } : {}),
              ...(input.note ? { note: input.note } : {}),
              ...kept,
            },
          }),
      );
      if ("asks" in past) return past.asks;
      if ("held" in past) return heldRefusal(ctx, past.held);
      const { made } = past;
      return {
        result: "moved" as const,
        fromBookingId: old.id,
        bookingId: made.id,
        classId: input.toClassId,
        holderId: text(made.values.holder),
      };
    } catch (error) {
      const { rule } = detailsOf(error);
      // The old booking moved to a final state meanwhile (the member cancelled it): a race.
      if (rule === "state_final") {
        return refuse("changed", "It changed meanwhile: it is no longer booked. Look again.");
      }
      // The old booking's own move has a window: until its class starts.
      if (rule === "state_window_closed") {
        return no(
          "started",
          "Its class has started: it can no longer be moved. A person can give its use back (returnUse).",
        );
      }
      return bookingRefusal(ctx, error, input.toClassId, person ?? undefined);
    }
  },
});

export const cancelClass = defineTool({
  description:
    "Cancel a scheduled class that has not ended, with a reason for staff and one for customers, " +
    "who still find it on the timetable, crossed out: in the same batch every booking " +
    "of it holding a place or a use (booked, waiting, held while paying, ticked as come, marked " +
    "not come, cancelled late) is cancelled by the business, each place given back and each use " +
    "returned once. A person's act: the assistant, MCP clients and automations may ask, and it " +
    "waits for a person to approve it. When it cannot be done (no such class, not scheduled, " +
    "already ended, or it changed twice while being done) it fails with the reason, so an " +
    "approved request shows it did not apply. (Emails to the customers, and refunds of paid " +
    "drop-ins, come in a later release.)",
  input: z.object({
    classId: z.string().min(1).max(64),
    reason: z.string().trim().min(3).max(2000).describe("Why, as staff read it: never shown"),
    membersReason: z
      .string()
      .trim()
      .max(200)
      .optional()
      .describe(
        "Why, as customers read it, on the timetable and in the email: Mia is away today. Left " +
          "out, they read only that it is cancelled.",
      ),
  }),
  output: z.object({
    result: z.literal("cancelled"),
    classId: z.string(),
    bookingsCancelled: z.number().describe("Bookings cancelled with the class"),
  }),
  risk: "destructive",
  // Anyone but a person waits for a person's approval (ADR 0552); the class's move into
  // cancelled is made by this tool and the host only.
  personApproves: true,
  permission: "bookings:cancelClasses",
  async handler(input, ctx) {
    // A refusal is an error, never an answer: an approved request that cannot apply must show
    // that it did not (ADR 0553).
    const fail = (code: string, reason: string, message: string): never => {
      throw new OpsCallError(code, message, { reason });
    };
    // A race (a booking landing under the cancel, another write moving the class) is tried once
    // more from a fresh read; anything else is the answer.
    for (let attempt = 0; ; attempt++) {
      try {
        await ctx.ops.call("record.update", {
          object: CLASS,
          id: input.classId,
          from: "scheduled",
          values: {
            state: "cancelled",
            cancelledReason: input.reason,
            ...(input.membersReason ? { membersReason: input.membersReason } : {}),
          },
        });
        break;
      } catch (error) {
        if (!(error instanceof OpsCallError)) throw error;
        if (error.code === "not_found") fail("not_found", "not_found", "No such class.");
        const details = detailsOf(error);
        if (details.reason === "not_in_position") {
          fail(
            "conflict",
            "not_scheduled",
            "This class is not scheduled (it was cancelled or is over).",
          );
        }
        if (details.rule === "state_window_closed") {
          fail(
            "invalid_input",
            "ended",
            "This class has ended: a class that happened is not cancelled. A person can give a booking's use back (returnUse).",
          );
        }
        if (details.rule === "state_window_unknown") {
          fail(
            "invalid_input",
            "no_end",
            "This class has no end time, so whether it has ended cannot be told: give it one first.",
          );
        }
        if (error.code === "conflict" && attempt === 0) continue;
        if (error.code === "conflict") {
          fail(
            "conflict",
            "changed",
            "The class or its bookings changed while it was being cancelled. Look again.",
          );
        }
        throw error;
      }
    }
    const page = await ctx.ops.call<ListShape>("record.list", {
      object: BOOKING,
      filter: {
        and: [
          { field: "class", op: "eq", value: input.classId },
          { field: "state", op: "eq", value: "cancelled_by_us" },
        ],
      },
      limit: 200,
    });
    return {
      result: "cancelled" as const,
      classId: input.classId,
      bookingsCancelled: page.items.length,
    };
  },
});

// --- Appointments, booked by staff (stage 49 step 5, ADR 0764) -------------------------------------
//
// One-to-one sessions. Every rule is the host's (index.ts): one coach never on two things at once
// (classes, duties, appointments) with the service's buffer, a private room taken once, a coach
// with an account, the session a pass or membership pays for and when it is given back, when a
// cancel is late, who may give a session back or cancel for the business. These tools ask, and say
// what the host answered.

const APPOINTMENT = "bookings.appointment";
const SERVICE = "bookings.service";
const SERVICE_LENGTH = "bookings.servicelength";
const MINUTE = 60_000;

const appointmentRefusal = z
  .enum([
    "not_found",
    "double_booked",
    "room_taken",
    "no_account",
    "no_staff_member_free",
    "no_use",
    "not_offered",
    "not_booked",
    "too_late",
    "started",
    "not_started",
    "same_time",
    "changed",
    "second_person",
    ...AGE_RULES,
    "needs",
    "on_hold",
    "limited",
  ])
  .describe(
    "second_person: the service is for two people, so name both. needs: they need a level or a skill first (see needs). ages: the service is for other ages (see ages). birth_date_needed: the service has ages and " +
      "no date of birth is held (see ages): add it to the person. " +
      "on_hold: the client's bookings are on hold. limited: it is outside what this one client can " +
      "book. " +
      "double_booked: the staff member is on something else then (a class, a duty or another session, " +
      "buffers included; see message). room_taken: no room the service may use is free then. " +
      "no_account: the staff member has no staff account, so cannot be booked. no_staff_member_free: nobody " +
      "qualified is free at that time (any staff member). no_use: nothing the client holds pays for this " +
      "service (see detail): book it paid at the desk. not_offered: the service is no longer " +
      "offered. not_booked: it is not booked (see state). too_late: it has started. started: it " +
      "has started, so it cannot be moved. not_started: it can be marked once it has started. " +
      "same_time: it is already at that time with that staff member. changed: it changed meanwhile.",
  );

export const appointmentRefused = z.object({
  result: z.literal("refused"),
  reason: appointmentRefusal,
  message: z.string(),
  detail: z
    .string()
    .nullable()
    .describe("The host's reason for an allowance refusal (no_uses_left, not_covered…)"),
  state: z.string().nullable().describe("What the appointment is now, when that is the reason"),
  until: z.string().nullable().optional().describe("For on_hold and limited: until when, if known"),
  anyway: z
    .enum(PERSON_RULES)
    .nullable()
    .optional()
    .describe(
      "For on_hold and limited: the code to name in anyway.rules to ask again, with a reason; " +
        "null when the caller may not",
    ),
  ages: agesRefusal.optional(),
  needs: needsRefusal.optional(),
});
export type AppointmentRefused = z.infer<typeof appointmentRefused>;

const noAppointment = (
  reason: AppointmentRefused["reason"],
  message: string,
  detail: string | null = null,
  state: string | null = null,
): AppointmentRefused => ({ result: "refused", reason, message, detail, state });

/** A host refusal of an appointment write, as staff can be told it; any other error is thrown. */
export function appointmentRefusalOf(
  error: unknown,
  what: "book" | "cancel" | "mark",
): AppointmentRefused {
  if (!(error instanceof OpsCallError)) throw error;
  const details = detailsOf(error);
  const rule = typeof details.rule === "string" ? details.rule : "";
  // What must be agreed first goes back as it is (stage 44, ADR 0644), as for a class.
  if (rule === "agreements_due" || rule === "agreements_changed") throw error;
  // A parent or guardian signs first (ADR 2232): back as it is too, and their screen answers it.
  if (rule === "guardian_signs") throw error;
  const person = personRuleOf(error);
  if (person) return { result: "refused", detail: null, state: null, ...person };
  const aged = agesRefusalOf(error);
  if (aged) return { ...noAppointment(aged.reason, aged.message), ages: aged.ages };
  const needs = needsRefusalOf(error);
  if (needs) return { ...noAppointment(needs.reason, needs.message), needs: needs.needs };
  if (error.code === "not_found")
    return noAppointment("not_found", "No such appointment, service or {term:staffmember}.");
  if (rule === "double_booked") return noAppointment("double_booked", error.message);
  if (rule === "room_taken") return noAppointment("room_taken", error.message);
  if (rule === "staffed_account") return noAppointment("no_account", error.message);
  if (rule === "state_closed") {
    return noAppointment("not_offered", "This service is no longer offered: it cannot be booked.");
  }
  if (rule === "state_requires_one") {
    return noAppointment("second_person", "This one is for two people. Add who else is coming.");
  }
  if (rule === "allowance") {
    const reason = text(details.reason);
    if (reason === "not_at_location") return noAppointment("no_use", error.message, reason);
    return noAppointment(
      "no_use",
      reason === "no_uses_left"
        ? "There are no sessions left on their pass or membership for that period."
        : "Nothing they hold pays for this service. Book it paid at the desk instead.",
      reason,
    );
  }
  if (rule === "state_window_not_open" && what === "mark") {
    return noAppointment("not_started", "It can be marked once it has started.");
  }
  if (rule === "state_window_closed" || rule === "state_window_unknown") {
    return what === "mark"
      ? noAppointment(
          "too_late",
          "It is more than 7 days since it ended: it can no longer be changed.",
        )
      : noAppointment("too_late", "It has started: it can no longer be cancelled or moved.");
  }
  if (rule === "state_request_refused") {
    return noAppointment("too_late", "It can no longer be cancelled.");
  }
  if (rule === "state_final" || rule === "state_move_not_declared" || error.code === "conflict") {
    return noAppointment("changed", "It changed meanwhile. Look again.");
  }
  throw error;
}

const appointmentWarning = z.object({
  code: z.string().describe("unavailable, not_qualified, outside_hours, client_busy, uncovered"),
  message: z.string(),
});

/** The warnings the host made a staff write with (ADRs 0622, 0763): made anyway, and said so. */
function warningsIn(record: RecordShape & { warnings?: unknown }) {
  return Array.isArray(record.warnings)
    ? (record.warnings as { code?: unknown; message?: unknown }[]).map((w) => ({
        code: String(w.code ?? ""),
        message: String(w.message ?? ""),
      }))
    : [];
}

const appointmentBooked = z.object({
  result: z.literal("booked"),
  appointmentId: z.string(),
  staffMemberId: z.string().nullable(),
  roomId: z.string().nullable().describe("The room it takes: the first of the service's free"),
  startsAt: z.string().nullable(),
  endsAt: z.string().nullable(),
  holderId: z
    .string()
    .nullable()
    .describe("The pass or membership a session was spent from; null when paid at the desk"),
  paidAtDesk: z.boolean(),
  warnings: z
    .array(appointmentWarning)
    .describe(
      "Made anyway: the staff member away, not qualified, outside their open hours, client busy",
    ),
});

/** How an appointment's write is answered: its time, coach, room, how it was paid, warnings. */
function bookedAnswer(made: RecordShape & { warnings?: unknown }) {
  const v = made.values;
  return {
    result: "booked" as const,
    appointmentId: made.id,
    staffMemberId: text(v.staffMember),
    roomId: text(v.room),
    startsAt: text(v.startsAt),
    endsAt: text(v.endsAt),
    holderId: text(v.holder),
    paidAtDesk: flag(v.paidOtherwise),
    warnings: warningsIn(made),
  };
}

/**
 * How long a session is, in minutes: the service's own length, or the other length of it chosen
 * (stage 152). The host judges that the two belong together.
 */
async function minutesFor(ctx: Ctx, serviceId: string, lengthId: string | null | undefined) {
  const found = await ctx.ops.call<RecordShape>(
    "record.get",
    lengthId ? { object: SERVICE_LENGTH, id: lengthId } : { object: SERVICE, id: serviceId },
  );
  return num(lengthId ? found.values.minutes : found.values.length) ?? 0;
}

/**
 * "Any coach": the first qualified coach the host says is free for the service at exactly that
 * start (open hours, time off, their other shifts with buffers, a room), or null.
 */
async function firstFreeStaffMember(
  ctx: Ctx,
  serviceId: string,
  startsAt: number,
  personId: string,
  location: string | undefined,
  lengthId: string | undefined,
): Promise<string | null> {
  const free = await ctx.ops.call<{ times: { startsAt: string; providers: string[] }[] }>(
    "staffing.free",
    {
      object: APPOINTMENT,
      kind: serviceId,
      ...(lengthId ? { length: lengthId } : {}),
      from: new Date(startsAt).toISOString(),
      to: new Date(startsAt + MINUTE).toISOString(),
      client: personId,
      ...(location ? { location } : {}),
    },
  );
  const at = free.times.find((t) => Date.parse(t.startsAt) === startsAt);
  return at?.providers[0] ?? null;
}

/** The staff member calling (never from the input). */
export const staffCaller = (ctx: Ctx) => (ctx.caller?.kind === "staff" ? ctx.caller : null);

export const bookAppointment = defineTool({
  description:
    "Staff book a one-to-one session (an appointment) for a client: a service, a start time, " +
    "a staff member (or none: the first qualified staff member free then), and the client (personId; look " +
    "them up with findPeople). It ends after the service's length, or the length lengthId names. The host refuses it when the " +
    "staff member is on anything else then (a class, a duty or another session, the service's buffer " +
    "included), when no room the service needs is free, when the staff member has no staff account, " +
    "or when nothing the client holds pays for the service; staff may book any time, outside " +
    "the booking windows and the staff member's open hours, and are told what it was made with " +
    "(warnings: the staff member away, not qualified, outside open hours, the client busy). It spends " +
    "one session of a pass or membership covering the service, unless paidAtDesk. The room is " +
    "the first of the service's rooms free then unless roomId names one. Audited.",
  input: z.object({
    serviceId: z.string().min(1).max(64),
    lengthId: z
      .string()
      .min(1)
      .max(64)
      .optional()
      .describe("One of the service's other lengths (oneToOneSetup); left out, its own"),
    startsAt: z.string().datetime().describe("When it starts (ISO 8601)"),
    personId: z.string().min(1).max(64).describe("The client"),
    staffMemberId: z
      .string()
      .min(1)
      .max(64)
      .optional()
      .describe("Left out: any staff member free then"),
    roomId: z.string().min(1).max(64).optional(),
    location: z
      .string()
      .min(1)
      .max(64)
      .optional()
      .describe("Where it is; left out, its room's location, else the main one"),
    holderId: z.string().min(1).max(64).optional().describe("A pass or membership to spend"),
    paidAtDesk: z.boolean().default(false).describe("Paid at the desk: it spends no session"),
    note: z.string().max(2000).optional().describe("A staff note, never shown to the client"),
    secondPersonId: z
      .string()
      .min(1)
      .max(64)
      .optional()
      .describe("Who comes with them, where the service is for two"),
    secondName: z.string().trim().min(1).max(80).optional().describe("Or their name alone"),
    anyway: anywaySchema.optional(),
  }),
  output: z.union([appointmentBooked, appointmentRefused]),
  risk: "write",
  // The desk books them (ADR 0600), as a manager of the coaches does (ADR 0764).
  permission: ["bookings:desk", "bookings:appointments"],
  async handler(input, ctx) {
    try {
      const [length, place] = await Promise.all([
        minutesFor(ctx, input.serviceId, input.lengthId),
        placeOf(ctx, input),
      ]);
      const starts = Date.parse(input.startsAt);
      const staffMember =
        input.staffMemberId ??
        (await firstFreeStaffMember(
          ctx,
          input.serviceId,
          starts,
          input.personId,
          place.location,
          input.lengthId,
        ));
      if (!staffMember) {
        return noAppointment(
          "no_staff_member_free",
          "No qualified {term:staffmember} is free for this service at that time. Pick a {term:staffmember} to book them anyway.",
        );
      }
      const staff = staffCaller(ctx);
      const made = await throughAnyway(input.anyway, (past) =>
        ctx.ops.call<RecordShape>("record.create", {
          object: APPOINTMENT,
          values: {
            service: input.serviceId,
            ...(input.lengthId ? { lengthOption: input.lengthId } : {}),
            person: input.personId,
            staffMember,
            startsAt: new Date(starts).toISOString(),
            endsAt: new Date(starts + length * MINUTE).toISOString(),
            ...(input.roomId ? { room: input.roomId } : {}),
            ...place,
            ...(input.holderId ? { holder: input.holderId } : {}),
            ...(input.paidAtDesk ? { paidOtherwise: true } : {}),
            ...(input.secondPersonId ? { secondPerson: input.secondPersonId } : {}),
            ...(input.secondName ? { secondName: input.secondName } : {}),
            ...(staff?.userId ? { bookedBy: staff.userId } : {}),
            ...(input.note ? { note: input.note } : {}),
            ...past,
          },
        }),
      );
      return bookedAnswer(made);
    } catch (error) {
      return appointmentRefusalOf(error, "book");
    }
  },
});

/** An appointment as staff read it, or a refusal when there is none. */
async function appointmentOf(ctx: Ctx, id: string): Promise<RecordShape | AppointmentRefused> {
  try {
    return await ctx.ops.call<RecordShape>("record.get", { object: APPOINTMENT, id });
  } catch (error) {
    if (error instanceof OpsCallError && error.code === "not_found") {
      return noAppointment("not_found", "No such appointment.");
    }
    throw error;
  }
}
const isRefusal = (v: RecordShape | AppointmentRefused): v is AppointmentRefused =>
  (v as AppointmentRefused).result === "refused";

const APPOINTMENT_WORDS: Record<string, string> = {
  booked: "booked",
  pending: "held while paying",
  unpaid: "not paid yet",
  cancelled: "cancelled",
  late_cancelled: "cancelled late",
  lost: "cancelled and lost",
  excused: "cancelled with the session given back",
  attended: "attended",
  no_show: "a no-show",
  cancelled_by_us: "cancelled by the business",
  moved: "moved",
  expired: "expired",
};
export const appointmentWords = (state: string | null) =>
  APPOINTMENT_WORDS[state ?? ""] ?? state ?? "unknown";

export const moveAppointment = defineTool({
  description:
    "Staff move a booked appointment to another start time, or another staff member, or both, in one " +
    "batch: a new appointment is made at the new time and the old one is moved, the session it " +
    "spent moving with it (a session paid at the desk stays paid). It stays as long, and uses as " +
    "many sessions, as when it was booked, though the service has changed since. The host refuses it whole, " +
    "nothing changed, when the staff member is on anything else then, no room is free, or it has " +
    "started. Same warnings as booking. Only a booked appointment, before it starts.",
  input: z.object({
    appointmentId: z.string().min(1).max(64),
    startsAt: z.string().datetime().describe("The new start (ISO 8601)"),
    staffMemberId: z.string().min(1).max(64).optional().describe("Left out: the same staff member"),
    note: z.string().max(2000).optional(),
    anyway: anywaySchema.optional(),
  }),
  output: z.union([
    appointmentBooked.extend({ fromAppointmentId: z.string() }),
    appointmentRefused,
  ]),
  risk: "write",
  permission: ["bookings:desk", "bookings:appointments"],
  async handler(input, ctx) {
    const old = await appointmentOf(ctx, input.appointmentId);
    if (isRefusal(old)) return old;
    const state = text(old.values.state);
    if (state !== "booked") {
      return noAppointment(
        "not_booked",
        `This appointment is ${appointmentWords(state)}: only a booked one moves.`,
        null,
        state,
      );
    }
    const serviceId = text(old.values.service) as string;
    const staffMember = input.staffMemberId ?? text(old.values.staffMember);
    const starts = Date.parse(input.startsAt);
    if (
      starts === Date.parse(text(old.values.startsAt) ?? "") &&
      staffMember === text(old.values.staffMember)
    ) {
      return noAppointment("same_time", "It is already at that time with that {term:staffmember}.");
    }
    const staff = staffCaller(ctx);
    try {
      // As long as it was booked for, and using as many sessions (the host's, ADR 2120), though the
      // service's lengths have changed since. One taken away is no longer named.
      const lengthId = text(old.values.lengthOption);
      const lengthStays =
        lengthId && (await byIds(ctx, "record.list", SERVICE_LENGTH, [lengthId])).has(lengthId);
      const lasts =
        Date.parse(text(old.values.endsAt) ?? "") - Date.parse(text(old.values.startsAt) ?? "");
      const amount = num(old.values.amount);
      const paidAt = text(old.values.paidAt);
      const values = {
        service: serviceId,
        ...(lengthStays ? { lengthOption: lengthId } : {}),
        // What they were told it costs, and that they have paid it, move with it (stage 152).
        ...(amount !== null ? { amount } : {}),
        ...(paidAt ? { paidAt } : {}),
        // Who else comes, and who is paid (stage 174).
        ...secondKept(old.values),
        person: text(old.values.person),
        staffMember,
        startsAt: new Date(starts).toISOString(),
        endsAt: new Date(starts + lasts).toISOString(),
        movedFrom: old.id,
        ...(staff?.userId ? { bookedBy: staff.userId } : {}),
        ...(input.note ? { note: input.note } : {}),
      };
      const room = text(old.values.room);
      const made = await throughAnyway(input.anyway, async (past) => {
        const create = (own: Record<string, unknown>) =>
          ctx.ops.call<RecordShape>("record.create", {
            object: APPOINTMENT,
            values: { ...values, ...past, ...own },
          });
        try {
          // Its own room first (the old claim goes in the same batch); if that is taken then, the
          // host gives it the first of the service's rooms that is free.
          return await create(room ? { room } : {});
        } catch (error) {
          if (!room || detailsOf(error).rule !== "room_taken") throw error;
          return create({});
        }
      });
      return { ...bookedAnswer(made), fromAppointmentId: old.id };
    } catch (error) {
      const refusal = appointmentRefusalOf(error, "book");
      if (refusal.reason === "too_late") {
        return noAppointment("started", "It has started: it can no longer be moved.");
      }
      return refusal;
    }
  },
});

export const cancelAppointment = defineTool({
  description:
    "Staff cancel a booked appointment, in time or late by the host's clock: before the " +
    "service's late-cancel point (24 hours before unless the service sets its own) it is " +
    "cancelled and its session given back; from then until it starts it is cancelled late and " +
    "costs what the service says: the session, or an amount in place of it. With keepUse it is cancelled late whatever the time. " +
    "After it starts it cannot be cancelled. To give a session back after the late point a " +
    "person excuses it (excuseAppointment); the business cancelling its own appointment is " +
    "cancelAppointmentByUs. Without confirm it only says which it would be, and what it costs.",
  input: z.object({
    appointmentId: z.string().min(1).max(64),
    confirm: z.boolean().default(false),
    keepUse: z.boolean().default(false),
    note: z.string().max(2000).optional(),
  }),
  output: z.union([
    z.object({
      result: z.enum(["preview", "cancelled", "late_cancelled"]),
      appointmentId: z.string(),
      state: z.enum(["cancelled", "late_cancelled"]),
      late: z.boolean().describe("A late cancel costs what the service says"),
      message: z.string().describe("What it costs them, in words"),
    }),
    appointmentRefused,
  ]),
  risk: "write",
  permission: ["bookings:desk", "bookings:appointments"],
  async handler(input, ctx) {
    let message = "";
    const say = (state: "cancelled" | "late_cancelled", done: boolean) => ({
      result: done ? state : ("preview" as const),
      appointmentId: input.appointmentId,
      state,
      late: state === "late_cancelled",
      message,
    });
    try {
      const own = await appointmentOf(ctx, input.appointmentId);
      if (isRefusal(own)) return own;
      const v = own.values;
      const cost = await oneToOneCost(ctx, own.id).catch((error: unknown) => {
        if (error instanceof OpsCallError) return null;
        throw error;
      });
      if (cost) {
        // One that can only be moved is still the staff's to cancel, and uses the session.
        const used = { cost: "uses" as const, charge: null, back: null, backTo: null, on: null };
        const early = input.keepUse && cost.cost === "free";
        message = costWords(
          early || cost.cost === "refused" ? used : costNow(cost),
          {
            uses: flag(v.owes) || flag(v.paidOtherwise) ? null : (num(v.uses) ?? 1),
            byCard: Boolean(text(v.paidOrder) && text(v.paidAt)),
            atDesk: flag(v.paidOtherwise),
            price: num(v.amount),
            direct: flag(v.direct)
              ? (text(
                  (await byIds(ctx, "record.list", STAFF_MEMBER, [text(v.staffMember)])).get(
                    text(v.staffMember) ?? "",
                  )?.name,
                ) ?? "the {term:staffmember}")
              : null,
          },
          cost.currency,
          "They",
        );
      }
      if (!input.confirm) {
        if (input.keepUse) return say("late_cancelled", false);
        // The host's dry run: the state "cancel" would enter now (ADR 0503).
        const resolved = await ctx.ops.call<{ state: string }>("state.resolve", {
          object: APPOINTMENT,
          id: input.appointmentId,
          request: "cancel",
        });
        return say(resolved.state === "late_cancelled" ? "late_cancelled" : "cancelled", false);
      }
      const after = await ctx.ops.call<RecordShape>("record.update", {
        object: APPOINTMENT,
        id: input.appointmentId,
        from: "booked",
        values: {
          state: input.keepUse ? "late_cancelled" : "cancel",
          ...(input.note ? { note: input.note } : {}),
        },
      });
      return say(after.values.state === "late_cancelled" ? "late_cancelled" : "cancelled", true);
    } catch (error) {
      return appointmentRefusalOf(error, "cancel");
    }
  },
});

/** Whether the business owes a free one for cancelling this now: its service says so, and it is late. */
async function owesFreeOne(ctx: Ctx, appointment: RecordShape): Promise<boolean> {
  const serviceId = text(appointment.values.service);
  const service = (await byIds(ctx, "record.list", SERVICE, [serviceId])).get(serviceId ?? "");
  if (!flag(service?.freeOnUs)) return false;
  // Late is what it would have been for the client, by the host's own clock.
  return (await oneToOneCost(ctx, appointment.id)).cost !== "free";
}

/** One free one of the same service, for the client of an appointment the business cancelled. */
async function giveFreeOne(ctx: Ctx, appointment: RecordShape): Promise<string | null> {
  const [person, service] = [text(appointment.values.person), text(appointment.values.service)];
  if (!person || !service) return null;
  const title = (await byIds(ctx, "record.list", SERVICE, [service])).get(service)?.title;
  const made = await ctx.ops.call<RecordShape>("record.create", {
    object: FREE_SESSION,
    values: {
      title: `Free ${text(title) ?? "session"}`,
      person,
      services: [service],
      cancelled: appointment.id,
      // A longer one uses more than one: the free one covers the same.
      uses: num(appointment.values.uses) ?? 1,
    },
  });
  return made.id;
}

const takeOffFreeOne = (ctx: Ctx, id: string) =>
  ctx.ops.call("record.update", {
    object: FREE_SESSION,
    id,
    from: "ready",
    values: { state: "taken_off" },
  });

export const freeSessionTakeOff = defineTool({
  description:
    "A person on the staff takes back a free session a client has not used. A person's own act: " +
    "the assistant, MCP clients and automations cannot call it.",
  input: z.object({ freeSessionId: z.string().min(1).max(64) }),
  output: z.object({ result: z.literal("taken_off"), freeSessionId: z.string() }),
  risk: "destructive",
  humanOnly: true,
  permission: "bookings:appointments",
  recordAction: { object: FREE_SESSION, idInput: "freeSessionId", label: "Take off" },
  async handler(input, ctx) {
    await takeOffFreeOne(ctx, input.freeSessionId);
    return { result: "taken_off" as const, freeSessionId: input.freeSessionId };
  },
});

export const cancelAppointmentByUs = defineTool({
  description:
    "The business cancels an appointment that is booked, held while paying or not paid yet " +
    "(the staff member is ill, the room is closed): it is cancelled by the business and the session " +
    "it spent is given back, whatever the time, with the reason kept. Where the service says so, one " +
    "cancelled once it was too late for the client to cancel it for free gives them a free one too " +
    "(free says otherwise). A person's act: the " +
    "assistant, MCP clients and automations may ask, and it waits for a person to approve it. " +
    "Fails with the reason when it cannot be done, so an approved request shows it did not " +
    "apply. The client is emailed when the {term:business}'s One to one emails are on.",
  input: z.object({
    appointmentId: z.string().min(1).max(64),
    reason: z.string().trim().min(3).max(2000),
    free: z
      .boolean()
      .optional()
      .describe("Give them a free one as well, or not; left out, as the service says"),
  }),
  output: z.object({
    result: z.literal("cancelled_by_us"),
    appointmentId: z.string(),
    freeSessionId: z.string().nullable().describe("The free one they were given; null for none"),
  }),
  risk: "destructive",
  personApproves: true,
  permission: "bookings:appointments",
  async handler(input, ctx) {
    const old = await appointmentOf(ctx, input.appointmentId);
    if (isRefusal(old)) throw new OpsCallError("not_found", old.message, { reason: "not_found" });
    const state = text(old.values.state) ?? "";
    if (!["booked", "pending", "unpaid"].includes(state)) {
      throw new OpsCallError(
        "conflict",
        `This appointment is ${appointmentWords(state)}: only one still to come is cancelled by the business.`,
        { reason: "not_live", state },
      );
    }
    const free = input.free ?? (state === "booked" && (await owesFreeOne(ctx, old)));
    // Theirs before it is cancelled, so the email about it can say so and a failure in between
    // leaves nobody without it; taken off again when it could not be cancelled after all.
    const freeSessionId = free ? await giveFreeOne(ctx, old) : null;
    try {
      await ctx.ops.call("record.update", {
        object: APPOINTMENT,
        id: input.appointmentId,
        from: state,
        values: { state: "cancelled_by_us", cancelledReason: input.reason },
      });
    } catch (error) {
      // What stopped the cancel is what staff need to read, whatever happens to this.
      if (freeSessionId) await takeOffFreeOne(ctx, freeSessionId).catch(() => undefined);
      throw error;
    }
    return {
      result: "cancelled_by_us" as const,
      appointmentId: input.appointmentId,
      freeSessionId,
    };
  },
});

export const markAppointment = defineTool({
  description:
    "Mark an appointment once it has started: attended (they came) or no_show (they did not; " +
    "the session is used, with no fee). Either may be corrected into the other for 7 days " +
    "after it ends. The host marks one nobody marked as attended 30 minutes after it ends. " +
    "Who marked it and when are kept. To give a no-show's session back a person excuses it.",
  input: z.object({
    appointmentId: z.string().min(1).max(64),
    mark: z.enum(["attended", "no_show"]),
  }),
  output: z.union([
    z.object({
      result: z.enum(["attended", "no_show"]),
      appointmentId: z.string(),
      message: z.string(),
    }),
    appointmentRefused,
  ]),
  risk: "write",
  permission: ["bookings:desk", "bookings:appointments"],
  async handler(input, ctx) {
    const record = await appointmentOf(ctx, input.appointmentId);
    if (isRefusal(record)) return record;
    const state = text(record.values.state) ?? "";
    const from = input.mark === "attended" ? ["booked", "no_show"] : ["booked", "attended"];
    if (state === input.mark) {
      return {
        result: input.mark,
        appointmentId: record.id,
        message: `Already marked ${appointmentWords(state)}.`,
      };
    }
    if (!from.includes(state)) {
      return noAppointment(
        "not_booked",
        `This appointment is ${appointmentWords(state)}: it cannot be marked.`,
        null,
        state,
      );
    }
    const staff = staffCaller(ctx);
    try {
      await ctx.ops.call("record.update", {
        object: APPOINTMENT,
        id: record.id,
        from: state,
        values: {
          state: input.mark,
          markedAt: new Date().toISOString(),
          markedBy: staff?.userId ?? null,
          markedByName: staff?.name || null,
        },
      });
    } catch (error) {
      return appointmentRefusalOf(error, "mark");
    }
    return {
      result: input.mark,
      appointmentId: record.id,
      message:
        input.mark === "attended"
          ? "Marked: they came."
          : "Marked: they did not come. The session stays used, with no fee.",
    };
  },
});

export const excuseAppointment = defineTool({
  description:
    "A person on the staff gives the session back for a late cancel or a no-show (a client " +
    "who was ill): it becomes excused and the pass or membership gets its session back, and an " +
    "amount a late cancel cost is taken back. A " +
    "person's own act: the assistant, MCP clients, automations and other code cannot call it. " +
    "The reason is kept on the appointment and in the audit log.",
  input: z.object({
    appointmentId: z.string().min(1).max(64),
    reason: z.string().trim().min(3).max(2000),
  }),
  output: z.union([
    z.object({ result: z.literal("excused"), appointmentId: z.string() }),
    appointmentRefused,
  ]),
  risk: "destructive",
  humanOnly: true,
  permission: ["bookings:desk", "bookings:appointments"],
  async handler(input, ctx) {
    const record = await appointmentOf(ctx, input.appointmentId);
    if (isRefusal(record)) return record;
    const state = text(record.values.state) ?? "";
    // What a late cancel cost (stage 174) is the host's to undo, the visit back or not.
    const missed = text(record.values.missedAt) !== null;
    const charged = state === "excused" && text(record.values.missOutcome) === "fee";
    if (state !== "late_cancelled" && state !== "no_show" && !charged) {
      return noAppointment(
        "not_booked",
        `This appointment is ${appointmentWords(state)}: only a late cancel or a no-show is excused.`,
        null,
        state,
      );
    }
    const cancelledReason = `Session given back: ${input.reason}`;
    try {
      if (missed && state !== "no_show") {
        await ctx.ops.call("misses.letOff", {
          object: APPOINTMENT,
          id: record.id,
          reason: input.reason.slice(0, 300),
        });
        await ctx.ops.call("record.update", {
          object: APPOINTMENT,
          id: record.id,
          values: { cancelledReason },
        });
      } else {
        await ctx.ops.call("record.update", {
          object: APPOINTMENT,
          id: record.id,
          from: state,
          values: { state: "excused", cancelledReason },
        });
      }
      return { result: "excused" as const, appointmentId: record.id };
    } catch (error) {
      return appointmentRefusalOf(error, "cancel");
    }
  },
});

export const reassignAppointment = defineTool({
  description:
    "Give an appointment still to come to another staff member (decision 7: the staff member is off or " +
    "away), keeping its time, room and how it was paid. The host refuses it when that staff member is " +
    "on anything else then (buffers included) or has no staff account, and says what it was " +
    "made with (warnings: not qualified for the service, away, outside their open hours). " +
    "(The client's email comes in a later release.)",
  input: z.object({
    appointmentId: z.string().min(1).max(64),
    staffMemberId: z.string().min(1).max(64),
  }),
  output: z.union([appointmentBooked, appointmentRefused]),
  risk: "write",
  // Who works a session is a person's to change (ADR 0626): an AI's call waits for a person.
  personApproves: true,
  permission: "bookings:appointments",
  async handler(input, ctx) {
    const record = await appointmentOf(ctx, input.appointmentId);
    if (isRefusal(record)) return record;
    const state = text(record.values.state) ?? "";
    if (!["booked", "pending", "unpaid"].includes(state)) {
      return noAppointment(
        "not_booked",
        `This appointment is ${appointmentWords(state)}: only one still to come is reassigned.`,
        null,
        state,
      );
    }
    if (Date.parse(text(record.values.startsAt) ?? "") <= Date.now()) {
      return noAppointment("started", "It has started: it can no longer be reassigned.");
    }
    if (text(record.values.staffMember) === input.staffMemberId) {
      return noAppointment("same_time", "It is already with that {term:staffmember}.");
    }
    try {
      const after = await ctx.ops.call<RecordShape>("record.update", {
        object: APPOINTMENT,
        id: record.id,
        values: { staffMember: input.staffMemberId },
      });
      return bookedAnswer(after);
    } catch (error) {
      return appointmentRefusalOf(error, "book");
    }
  },
});

// --- The coach's day ------------------------------------------------------------------------------

const dayItem = z.object({
  kind: z.enum(["class", "appointment", "shift"]),
  object: z.string(),
  id: z.string(),
  title: z.string().nullable(),
  startsAt: z.string().nullable(),
  endsAt: z.string().nullable(),
  room: z.string().nullable(),
  state: z.string().nullable(),
  service: z.string().nullable().describe("An appointment's service"),
  client: named.describe("An appointment's client"),
});

interface RosterShift {
  object: string;
  id: string;
  title: string;
  startsAt: string;
  endsAt: string | null;
  place: string | null;
  account: string | null;
}

export const staffMemberDay = defineTool({
  description:
    "Each staff member's day, for the desk: for each staff member (or one, with staffMemberId), their classes, " +
    "appointments (service, client, room, state) and other shifts (duties) on one local date " +
    "of the organisation, in start order. Classes and appointments cancelled, moved or done " +
    "are left out but for attended and no-show sessions. Read-only.",
  input: z.object({
    date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .describe("The local date, YYYY-MM-DD"),
    staffMemberId: z.string().min(1).max(64).optional(),
  }),
  output: z.object({
    date: z.string(),
    timeZone: z.string(),
    staffMembers: z.array(
      z.object({
        staffMemberId: z.string(),
        name: z.string().nullable(),
        items: z.array(dayItem),
      }),
    ),
  }),
  risk: "read",
  permission: ["bookings:desk", "bookings:appointments"],
  // Live (stage 74): read again when an appointment of one of its coaches changes.
  live: true,
  async handler(input, ctx) {
    const staffMemberFilter = input.staffMemberId
      ? [{ field: "id", op: "eq", value: input.staffMemberId }]
      : [];
    const staffMembers = await ctx.ops.call<ListShape>("record.list", {
      object: STAFF_MEMBER,
      filter: input.staffMemberId
        ? { and: staffMemberFilter }
        : { field: "active", op: "eq", value: true },
      sort: { field: "name", direction: "asc" },
      limit: 100,
    });
    const account = input.staffMemberId ? text(staffMembers.items[0]?.values.user) : null;
    // The roster (ADR 0626): every live shift of the day, whatever object, in the org's zone. A
    // coach's duties come from it; its appointments show their service, never the client.
    const roster = await ctx.ops.call<{ shifts: RosterShift[]; zone: string }>("staffing.week", {
      from: input.date,
      to: input.date,
      ...(account ? { account } : {}),
    });
    const zone = roster.zone;
    const next = new Date(Date.parse(`${input.date}T00:00:00Z`) + DAY).toISOString().slice(0, 10);
    const range = [
      {
        field: "startsAt",
        op: "gte",
        value: new Date(localMidnight(input.date, zone)).toISOString(),
      },
      { field: "startsAt", op: "lt", value: new Date(localMidnight(next, zone)).toISOString() },
    ];
    const ids = staffMembers.items.map((c) => c.id);
    for (const id of ids) ctx.live.watch(APPOINTMENT, "staffMember", id);
    const byCoach = ids.length ? [{ field: "staffMember", op: "in", value: ids }] : [];
    const [classes, appointments] = ids.length
      ? await Promise.all(
          [CLASS, APPOINTMENT].map((object) =>
            ctx.ops.call<ListShape>("record.list", {
              object,
              filter: { and: [...range, ...byCoach] },
              sort: { field: "startsAt", direction: "asc" },
              limit: 200,
            }),
          ),
        )
      : [{ items: [] }, { items: [] }];
    const rooms = await byIds(
      ctx,
      "record.list",
      ROOM,
      [...(classes?.items ?? []), ...(appointments?.items ?? [])].map((r) => text(r.values.room)),
    );
    const services = await byIds(
      ctx,
      "record.list",
      SERVICE,
      (appointments?.items ?? []).map((a) => text(a.values.service)),
    );
    const names = new Map<string, string | null>();
    for (const id of new Set((appointments?.items ?? []).map((a) => text(a.values.person)))) {
      if (!id) continue;
      try {
        const person = await ctx.ops.call<{ displayName?: string | null } | null>("person.get", {
          id,
        });
        names.set(id, person?.displayName ?? null);
      } catch (error) {
        if (!(error instanceof OpsCallError) || error.code !== "not_found") throw error;
        names.set(id, null);
      }
    }
    const roomName = (id: unknown) => text(rooms.get(text(id) ?? "")?.name);
    const shown = (object: string, state: string | null) =>
      object === CLASS
        ? state !== "cancelled"
        : ["booked", "pending", "unpaid", "attended", "no_show"].includes(state ?? "");
    const items = new Map<string, z.infer<typeof dayItem>[]>(ids.map((id) => [id, []]));
    for (const [object, page] of [
      [CLASS, classes],
      [APPOINTMENT, appointments],
    ] as const) {
      for (const r of page?.items ?? []) {
        const v = r.values;
        const staffMemberId = text(v.staffMember);
        const state = text(v.state);
        if (!staffMemberId || !shown(object, state)) continue;
        const personId = text(v.person);
        items.get(staffMemberId)?.push({
          kind: object === CLASS ? "class" : "appointment",
          object,
          id: r.id,
          title: text(v.title) ?? text(r.title),
          startsAt: text(v.startsAt),
          endsAt: text(v.endsAt),
          room: roomName(v.room),
          state,
          service: object === APPOINTMENT ? text(services.get(text(v.service) ?? "")?.title) : null,
          client:
            object === APPOINTMENT && personId
              ? { id: personId, name: names.get(personId) ?? null }
              : null,
        });
      }
    }
    // Other packs' shifts (a duty), by the coach profile's staff account.
    const byAccount = new Map(
      staffMembers.items
        .map((c) => [text(c.values.user), c.id] as const)
        .filter((pair): pair is readonly [string, string] => pair[0] !== null),
    );
    for (const s of roster.shifts) {
      if (s.object.startsWith("bookings.") || !s.account) continue;
      const staffMemberId = byAccount.get(s.account);
      if (!staffMemberId) continue;
      items.get(staffMemberId)?.push({
        kind: "shift",
        object: s.object,
        id: s.id,
        title: s.title,
        startsAt: s.startsAt,
        endsAt: s.endsAt,
        room: s.place,
        state: null,
        service: null,
        client: null,
      });
    }
    return {
      date: input.date,
      timeZone: zone,
      staffMembers: staffMembers.items.map((c) => ({
        staffMemberId: c.id,
        name: text(c.values.name),
        items: (items.get(c.id) ?? []).sort((a, b) =>
          (a.startsAt ?? "").localeCompare(b.startsAt ?? ""),
        ),
      })),
    };
  },
});

// --- Today's classes on a screen (stage 83 step 5; decision 17) ----------------------------------

/** A screen showing the day's classes (no staff role holds it). */
export const BOOKINGS_SCREEN = "bookings:screen";

export const screenClasses = defineTool({
  description:
    "Today's classes on a screen on the wall, from the booking system's timetable as last loaded " +
    "from a file (the outside connection, not this pack's classes): each one's start and end, its " +
    "name, its type, its location and its staff member's first name. Never who is booked, nor places " +
    "left. Called by a screen showing it.",
  input: z.object({}),
  output: z.object({
    date: z.string(),
    zone: z.string(),
    loaded: z.boolean().describe("A timetable is loaded and the connection is on"),
    classes: z.array(
      z.object({
        startsAt: z.string(),
        endsAt: z.string(),
        title: z.string(),
        classType: z.string().nullable(),
        location: z.string().nullable(),
        coach: z.string().nullable(),
      }),
    ),
  }),
  risk: "read",
  audiences: ["device"],
  permission: BOOKINGS_SCREEN,
  async handler(_input, ctx) {
    const day = await ctx.ops.call<{
      date: string;
      zone: string;
      loaded: boolean;
      classes: {
        startsAt: string;
        endsAt: string;
        title: string;
        classType: string | null;
        location: string | null;
        coach: string | null;
      }[];
    }>("outside.classes", {});
    return { date: day.date, zone: day.zone, loaded: day.loaded, classes: day.classes };
  },
});

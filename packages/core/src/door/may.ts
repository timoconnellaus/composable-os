// May they come in now (stage 169, ADR 2291): the question of ADR 2060 with a place and a time. One
// answer for the member's own phone, the check-in tablet and staff, each reason with one sentence
// and the step that fixes it. The first that stops them is the one said, in this order:
//
//   a hold · what they have (a plan or pass that opens here, or a booking around now) · the hours it
//   is open · when their plan gets in · what they must have first · nobody on: the plan, their age, the
//   extra documents · the adult who is with them, who checks in first (stage 167) · the documents for
//   getting in · money owed
//
// Somebody a member brings (stage 181, ADR 2412) has the visit they were booked for in place of a plan:
// how often they have come, their age, and the member who checks in first (guests/door.ts).
//
// A booking with money still to pay opens nothing by itself (`personRules.came.paid`): where nothing
// else lets them in, paying for it is what they are asked to do.
//
// Somebody checking themselves in (`self`: the tablet, their own phone) is late once their class's
// check-in has closed (stage 173, ADR 2331): what they booked then opens nothing, and the tablet
// sends them to the desk whatever else they hold. A plan that gets them in anyway still opens the
// door from their own phone. Staff are never bound by it.
//
// What a business has not said stops nobody, with one exception: a code opens an empty building, so
// for the code a location that has not said when staff are on is taken to have nobody on.
import { flag } from "@composable-os/db";
import { formatClock, formatMinor } from "@composable-os/sdk/display";
import type { Kysely } from "kysely";
import { adultsOf } from "../ages/adults.ts";
import { savedName } from "../ages/enforce.ts";
import { loadAgeSettings } from "../ages/settings.ts";
import { businessDayAt, personAgeOn } from "../ages/store.ts";
import { agreementsDue } from "../agreements/due.ts";
import { ALONE_POINT, DOOR_POINT } from "../agreements/rules.ts";
import { worksThere } from "../allowance/records.ts";
import { waitsForStaff } from "../allowance/visits.ts";
import { NotFoundError } from "../errors.ts";
import { guestStops, guestVisitsNow } from "../guests/door.ts";
import type { GuestVisit } from "../guests/rule.ts";
import { homeOf, mainLocation } from "../locations/home.ts";
import { refusalFor } from "../needs/enforce.ts";
import { askedItems, needFacts } from "../needs/facts.ts";
import {
  type HoursModel,
  type HoursState,
  openOn,
  staffedOn,
  stateAt,
  type Weekly,
} from "../opening/hours.ts";
import { hoursOf, type Place } from "../opening/load.ts";
import type { HandlerContext } from "../operation.ts";
import { loadOwingHold } from "../owing/hold-settings.ts";
import { overdueOf } from "../person-stops/computed.ts";
import { type Hears, heldWordsNow, personMay } from "../person-stops/may.ts";
import { inProductWords } from "../product.ts";
import { viewColumnOf } from "../records/columns.ts";
import { jsonList } from "../records/common.ts";
import { pausesPlanned } from "../subscriptions/pauses-planned.ts";
import { localParts } from "../time/local.ts";
import { orgReader, visibleSource } from "../visibility/index.ts";
import { type BookedNow, bookedBetween } from "./booked.ts";
import {
  type DoorPlan,
  type DoorSettings,
  loadDoor,
  loadDoorPlans,
  planKey,
  planSources,
  usualPlan,
} from "./settings.ts";
import { VISIT_HOURS } from "./visits.ts";
import { fromWords } from "./words.ts";

export { ALONE_POINT, DOOR_POINT };

export const DOOR_REASONS = [
  "on_hold",
  "paused",
  "no_plan",
  "not_here",
  "closed",
  "plan_hours",
  "bookings_only",
  "checkin_closed",
  "staffed_only",
  "needs",
  "guest_limit",
  "guest_age",
  "guest_member",
  "birth_date_needed",
  "too_young",
  "with_adult",
  "sign_alone",
  "sign",
  "owing",
] as const;
export type DoorReasonCode = (typeof DOOR_REASONS)[number];

/** What puts a reason right. `wait`: nothing but the time. `health`: Your health, in the account. */
export const DOOR_STEPS = [
  "message",
  "pay",
  "sign",
  "birth_date",
  "book",
  "plans",
  "wait",
  "health",
] as const;
export type DoorStep = (typeof DOOR_STEPS)[number];

export interface DoorReason {
  code: DoorReasonCode;
  /** What the person reads. */
  words: string;
  step: DoorStep;
  /** When it ends by itself, when that is known. */
  from: string | null;
  /** Nobody can let them past it: a health check, which only a reader of answers clears. */
  final?: true;
  /** For `sign`: what is due, by document. */
  documentIds?: string[];
}

export interface PlaceNow {
  place: Place;
  door: DoorSettings;
  plans: Map<string, DoorPlan>;
  open: HoursState;
  staffed: HoursState;
}

/** A location with how people get in there and its hours: what `placeAt` answers from. */
export interface PlaceFacts {
  place: Place;
  door: DoorSettings;
  plans: Map<string, DoorPlan>;
  model: HoursModel;
}

export async function placeFacts(ctx: HandlerContext, location: string): Promise<PlaceFacts> {
  const place = await ctx.db
    .selectFrom("core_location")
    .select(["id", "name", "timezone", "address"])
    .where("id", "=", location)
    .executeTakeFirst();
  if (!place) throw new NotFoundError("location", location);
  const [door, plans, hours] = await Promise.all([
    loadDoor(ctx.db, place.id),
    loadDoorPlans(ctx.db, place.id),
    hoursOf(ctx, place, Date.parse(ctx.now)),
  ]);
  return { place, door, plans, model: hours.model };
}

/** Whether it is open and staffed at a moment: now, or one soon after its facts were read. */
export const placeAt = ({ model, ...facts }: PlaceFacts, now: string): PlaceNow => ({
  ...facts,
  open: stateAt(model, Date.parse(now), openOn),
  staffed: stateAt(model, Date.parse(now), staffedOn),
});

/** A location with how people get in there, and whether it is open and staffed at `now`. */
export const placeNow = async (ctx: HandlerContext, location: string): Promise<PlaceNow> =>
  placeAt(await placeFacts(ctx, location), ctx.now);

/** Whether nobody is on, as far as the code is concerned: not said is nobody. */
export const nobodyOn = (here: PlaceNow, asked: "code" | "desk") =>
  asked === "code" ? here.staffed.now !== true : here.staffed.now === false;

/** A plan or pass someone holds, and which one it is (`planKey`). */
export interface HeldPlan extends DoorPlan {
  key: string | null;
}

/**
 * What a person holds now that could open the door, and whether something of theirs is paused. A
 * pass with none left opens nothing by itself: its last class is a booking, which does. One that
 * does not work at this location (stage 168, ADR 2281) never opens it.
 */
export async function holdingsOf(
  ctx: HandlerContext,
  personId: string,
  here: Pick<PlaceNow, "place" | "plans">,
): Promise<{ holdings: HeldPlan[]; paused: boolean; notStarted: boolean }> {
  const sources = planSources();
  if (!sources.length) return { holdings: [], paused: false, notStarted: false };
  const rows = await ctx.db
    .selectFrom("core_allowance as a")
    .leftJoin("core_allowance_period as p", (join) =>
      join
        .onRef("p.object_type", "=", "a.object_type")
        .onRef("p.record_id", "=", "a.record_id")
        .on("p.period", "=", "total"),
    )
    .select([
      "a.object_type",
      "a.record_id",
      "a.uses",
      "a.per",
      "a.zone",
      "a.valid_from",
      "a.valid_until",
      "a.from_date",
      "a.until_date",
      "a.live",
      "a.trashed",
      "p.used",
    ])
    .where("a.person_id", "=", personId)
    .where("a.object_type", "in", jsonList([...new Set(sources.map((s) => s.held.name))]))
    .execute();
  const live = rows.filter((row) => {
    if (!flag(row.live) || flag(row.trashed)) return false;
    const today = localParts(ctx.now, row.zone).date;
    return (
      (!row.valid_from || row.valid_from <= ctx.now) &&
      (!row.valid_until || row.valid_until > ctx.now) &&
      (!row.from_date || row.from_date <= today) &&
      (!row.until_date || row.until_date >= today) &&
      !(row.per === "total" && row.uses !== null && Number(row.used ?? 0) >= Number(row.uses))
    );
  });
  // A pause planned ahead starts on its minute, whenever the payment provider says that it has.
  const away = await pausesPlanned(ctx.db, live);
  const held = live.filter((row) => {
    const pause = away.get(`${row.object_type}:${row.record_id}`);
    return !pause || ctx.now < pause.from || ctx.now >= pause.until;
  });
  const [home, main] = held.length
    ? await Promise.all([homeOf(ctx.db, personId), mainLocation(ctx.db)])
    : [null, null];
  const places = { home, main };
  const holdings: HeldPlan[] = [];
  for (const source of sources) {
    const ids = held.filter((r) => r.object_type === source.held.name).map((r) => r.record_id);
    const field = source.held.fields.find((f) => f.name === source.field);
    const column = field ? viewColumnOf(field) : null;
    if (!ids.length || !column) continue;
    const { worksAt } = source.held;
    const fields = source.held.fields.flatMap((f) => {
      const at = f.name === worksAt?.field || f.name === worksAt?.locations;
      const own = at ? viewColumnOf(f) : null;
      return own ? [{ name: f.name, column: own }] : [];
    });
    // biome-ignore lint/suspicious/noExplicitAny: extension views are not in the typed schema.
    const records = (await (ctx.db as Kysely<any>)
      .selectFrom(visibleSource(orgReader(ctx.db), source.held))
      .select([`${column} as plan`, ...fields.map((f) => f.column)])
      .where("id", "in", jsonList(ids))
      .execute()) as ({ plan: string | null } & Record<string, unknown>)[];
    for (const row of records) {
      const set = row.plan ? here.plans.get(planKey(source.plan.name, row.plan)) : undefined;
      const plan = set ?? usualPlan(source.recurring);
      const where = Object.fromEntries(fields.map((f) => [f.name, row[f.column]]));
      const works = worksThere(source.held, where, here.place.id, places);
      const key = row.plan ? planKey(source.plan.name, row.plan) : null;
      holdings.push({ ...plan, key, getsIn: works ? plan.getsIn : "never" });
    }
  }
  const paused = holdings.length
    ? undefined
    : held.length < live.length ||
      (await ctx.db
        .selectFrom("core_subscription")
        .select("id")
        .where("holder_person_id", "=", personId)
        .where("state", "=", "paused")
        .executeTakeFirst());
  const notStarted = holdings.length === 0 && (await waitsForStaff(ctx, personId));
  return { holdings, paused: Boolean(paused), notStarted };
}

/**
 * One door that is for fewer people than its location (ADR 2501): some plans, whoever is booked
 * into the room it leads to, or people staff added, whose own plan is then not asked about.
 */
export type DoorFor =
  | { who: "plans"; plans: ReadonlySet<string> }
  | { who: "booked"; room: { object: string; id: string } }
  | { who: "people"; people: ReadonlySet<string> };

export interface MayComeIn {
  /** Null: they may come in now. */
  reason: DoorReason | null;
  /** The reasons that stood and were passed (`options.past`). */
  passed: DoorReasonCode[];
  /** What they are booked into around now, soonest first. */
  booked: BookedNow[];
  /** The visit a member brings them to, on now; null when something of their own is on. */
  guest: GuestVisit | null;
}

/** How far ahead a booking is looked for, to say when the door opens for it. */
const NEXT_BOOKING_MS = 24 * 3_600_000;

/** A reason, in the product's own words. */
const says = (
  code: DoorReasonCode,
  step: DoorStep,
  words: string,
  more: Partial<Pick<DoorReason, "from" | "documentIds" | "final">> = {},
): DoorReason => ({ code, step, words: inProductWords(words), from: null, ...more });

/**
 * Whether `personId` may come in at `here` now. `asked: "code"` is the code on their own phone, for
 * a door nobody watches; `"desk"` the tablet or staff, where someone looks. `why`: what the
 * reader may be told of a hold. `self`: they check themselves in, with nobody deciding. `past`:
 * reasons staff were shown and let them past; any other still stops them.
 */
export async function mayComeIn(
  ctx: HandlerContext,
  personId: string,
  here: PlaceNow,
  options: {
    asked: "code" | "desk";
    why: Hears;
    self?: boolean;
    past?: readonly DoorReasonCode[];
    door?: DoorFor;
    /** What they have booked from before now until a day after it at the least, read already. */
    booked?: readonly BookedNow[];
  },
): Promise<MayComeIn> {
  const ahead = later(ctx.now, NEXT_BOOKING_MS);
  const upcoming =
    options.booked?.filter(
      (b) => b.location === here.place.id && b.endsAt > ctx.now && b.startsAt < ahead,
    ) ?? (await bookedBetween(ctx, personId, ctx.now, ahead, here.place.id));
  const opens = later(ctx.now, here.door.opensBefore * 60_000);
  const around = upcoming.filter((b) => b.startsAt <= opens);
  const { door } = options;
  const shut = (b: BookedNow) => options.self === true && b.closes !== null && b.closes <= ctx.now;
  const booked = around.filter((b) => !shut(b));
  // The door of a room asks only about what is on in it.
  const lets = (b: BookedNow) => door?.who !== "booked" || inRoom(b, door.room);
  const late = booked.some(lets) ? undefined : around.find((b) => shut(b) && lets(b));
  // A guest's place shuts with check-in as anybody's does, so the visit behind it opens nothing then.
  const visits = (await guestVisitsNow(ctx, personId, here.place.id, opens)).filter(
    (v) => !around.some((b) => b.id === v.booking_id && shut(b)),
  );
  // One of their own around now is not judged as a guest's.
  const own = booked.filter((b) => !visits.some((v) => v.booking_id === b.id));
  const guest = own.some((b) => !b.unpaid) ? null : (visits[0] ?? null);
  const passed: DoorReasonCode[] = [];
  for await (const reason of reasonsFor(ctx, personId, here, options, {
    upcoming,
    booked,
    late,
    guest,
  })) {
    if (reason.final || !options.past?.includes(reason.code)) {
      return { reason, passed, booked, guest };
    }
    passed.push(reason.code);
  }
  return { reason: null, passed, booked, guest };
}

/** Whether what someone booked is on in this room. */
const inRoom = (b: BookedNow, room: { object: string; id: string }) =>
  b.thing?.object === room.object && b.thing.id === room.id;

const later = (now: string, ms: number) => new Date(Date.parse(now) + ms).toISOString();

/** Each reason that stands, in the order it is said; asked no further than the first that counts. */
async function* reasonsFor(
  ctx: HandlerContext,
  personId: string,
  here: PlaceNow,
  options: { asked: "code" | "desk"; why: Hears; self?: boolean; door?: DoorFor },
  theirs: {
    upcoming: readonly BookedNow[];
    booked: readonly BookedNow[];
    /** What they are too late to check themselves in for, with nothing else on around now. */
    late: BookedNow | undefined;
    /** The visit a member brings them to, on now. */
    guest: GuestVisit | null;
  },
): AsyncGenerator<DoorReason> {
  const { upcoming, booked, late, guest } = theirs;
  const now = ctx.now;
  const zone = here.place.timezone;
  const from = (at: string) => fromWords(at, now, zone);
  const may = await personMay(ctx.db, personId, now);
  if (!may.comeIn) {
    const holds = may.reasons.filter((r) => r.covers !== "bookings");
    const health = holds.some((r) => r.private);
    yield says(
      "on_hold",
      health
        ? options.why.health
          ? "health"
          : "message"
        : holds.some((r) => r.step === "message")
          ? "message"
          : "pay",
      await heldWordsNow(ctx.db, may, now, options.why, "door"),
      { from: may.comeInFrom, ...(health ? { final: true } : {}) },
    );
  }

  const closedAt = late?.closes ?? null;
  const tooLate =
    options.self && closedAt
      ? says("checkin_closed", "message", `Check-in closed at ${formatClock(closedAt, zone)}.`)
      : null;
  // At the tablet they stop here: staff at the desk say whether they may still join in.
  if (tooLate && options.asked === "desk") yield tooLate;

  const alone = nobodyOn(here, options.asked);
  const staffFrom = here.staffed.now ? null : here.staffed.changesAt;
  const staffLine = staffFrom ? ` Staff are here ${from(staffFrom)}.` : "";
  const { door } = options;
  if (door?.who === "people") {
    if (!door.people.has(personId)) {
      yield says("not_here", "message", "This door is not for you. Message the {term:business}.");
    }
    yield* closedReason();
    yield* needsReason();
  } else if (door?.who === "booked") {
    const { room } = door;
    const into = (b: BookedNow) => inRoom(b, room);
    const now = booked.filter(into);
    if (
      guest &&
      ((guest.thing_type === room.object && guest.thing_id === room.id) ||
        now.some((b) => b.id === guest.booking_id))
    ) {
      yield* guestReasons(guest);
    } else if (!now.some((b) => !b.unpaid)) {
      const toPay = now[0];
      if (tooLate && !toPay) yield tooLate;
      const next = upcoming.find((b) => into(b) && !b.unpaid);
      const at = next ? later(next.startsAt, -here.door.opensBefore * 60_000) : null;
      yield toPay
        ? says("owing", "message", `Pay for ${toPay.title} at the desk to get in.`)
        : at
          ? says("bookings_only", "wait", `This door opens for you ${from(at)}.`, { from: at })
          : says("bookings_only", "book", "This door is for people who have booked. Book first.");
    }
  } else if (door) {
    yield* planReasons();
    yield* needsReason();
  } else if (guest) {
    // A plan of their own that lets them in now is theirs to use: they are nobody's guest.
    let onPlan = true;
    for await (const _ of planReasons()) {
      onPlan = false;
      break;
    }
    if (onPlan) yield* needsReason();
    else yield* guestReasons(guest);
  } else if (!booked.some((b) => !b.unpaid)) {
    const toPay = booked[0];
    let onPlan = true;
    for await (const reason of planReasons()) {
      onPlan = false;
      if (!toPay) {
        if (tooLate && options.asked === "code") {
          yield tooLate;
          break;
        }
        yield reason;
        continue;
      }
      yield says("owing", "message", `Pay for ${toPay.title} at the desk to get in.${staffLine}`, {
        from: staffFrom,
      });
      break;
    }
    // Needs are asked of whoever comes in on a plan, with something booked still to pay for or not: a
    // booking that lets them in, an induction say, was asked its own.
    if (!toPay || onPlan) yield* needsReason();
  }

  if (alone && here.door.aloneAge !== null) {
    const age = await personAgeOn(ctx.db, personId, await businessDayAt(ctx.db, now, zone));
    if (age === null) {
      yield says(
        "birth_date_needed",
        "birth_date",
        `Add your date of birth to get in when nobody is on.${staffLine}`,
        { from: staffFrom },
      );
    } else if (age < here.door.aloneAge) {
      yield says(
        "too_young",
        "wait",
        `Getting in when nobody is on is for ${here.door.aloneAge} and over.${staffLine}`,
        { from: staffFrom },
      );
    }
  }
  const waits = await waitsForAdult(ctx, personId, here, booked);
  if (waits) yield waits;
  for (const point of alone ? [DOOR_POINT, ALONE_POINT] : [DOOR_POINT]) {
    const { due } = await agreementsDue(ctx.db, {
      point,
      participant: personId,
      payer: personId,
      now,
      location: here.place.id,
      takingPart: true,
    });
    const first = due.find((d) => d.reason !== "witness");
    if (!first) {
      const [waiting] = due;
      if (!waiting) continue;
      // Signed, and staff have still to sign as the witness (ADR 2380): nothing more to sign here.
      yield says(
        point === ALONE_POINT ? "sign_alone" : "sign",
        "message",
        `Ask staff to witness your signature on ${waiting.title} first.${staffLine}`,
        { from: staffFrom },
      );
      continue;
    }
    yield says(
      point === ALONE_POINT ? "sign_alone" : "sign",
      "sign",
      point === ALONE_POINT
        ? `Read and sign ${first.title} to get in when nobody is on.`
        : `Read and sign ${first.title} first.`,
      { documentIds: due.filter((d) => d.reason !== "witness").map((d) => d.documentId) },
    );
  }
  if (here.door.owingDays !== null) {
    const { owingChildren } = await loadOwingHold(ctx.db);
    const days = here.door.owingDays;
    const owed = (await overdueOf(ctx.db, [personId], now, days, owingChildren)).get(personId);
    if (!owed) return;
    const amounts = owed.map((o) => formatMinor(o.amount, o.currency)).join(" and ");
    yield owed.length
      ? says("owing", "pay", `You owe ${amounts}. Pay it to get in.`)
      : says(
          "owing",
          "message",
          "A payment for your plan is overdue. Message the {term:business}.",
        );
  }

  /** What the location asks people to have first (stage 157). */
  async function* needsReason(): AsyncGenerator<DoorReason> {
    const { needs } = here.door;
    if (!needs || !askedItems(needs).length) return;
    const today = await businessDayAt(ctx.db, now, zone);
    const refusal = await refusalFor(ctx, await needFacts(ctx.db, [needs], [personId], today), {
      title: needs.under === null ? "Getting in" : "getting in",
      needs,
      who: { personId, name: await savedName(ctx.db, personId), self: true },
      toThem: true,
      age: () => personAgeOn(ctx.db, personId, today),
    });
    if (!refusal) return;
    yield refusal.rule === "birth_date_needed"
      ? says("birth_date_needed", "birth_date", refusal.message)
      : says("needs", refusal.from.length ? "book" : "message", refusal.message);
  }

  async function* guestReasons(visit: GuestVisit): AsyncGenerator<DoorReason> {
    // Nothing booked for a time, it is a visit like any other: only while it is open.
    if (!visit.object_type && !visit.host_id) yield* closedReason();
    for await (const stop of guestStops(ctx, visit, { zone, alone })) {
      yield says(stop.code, stop.step, stop.words);
    }
  }

  function* closedReason(): Generator<DoorReason> {
    if (here.open.now !== false) return;
    const at = here.open.changesAt;
    yield says("closed", "wait", at ? `We open ${from(at)}.` : "We are closed.", { from: at });
  }

  /** What their plans and passes, and the hours it is open, say. */
  async function* planReasons(): AsyncGenerator<DoorReason> {
    const { holdings: all, paused, notStarted } = await holdingsOf(ctx, personId, here);
    const plans = door?.who === "plans" ? door.plans : null;
    const holdings = plans ? all.filter((plan) => plan.key && plans.has(plan.key)) : all;
    const usable = holdings.filter((plan) => plan.getsIn !== "never");
    if (!holdings.length && all.length) {
      yield says("not_here", "message", "Your plan does not open this door.");
    } else if (!holdings.length) {
      yield paused
        ? says("paused", "message", "Your plan is paused. Message the {term:business}.")
        : notStarted
          ? says("no_plan", "message", "Your pass hasn't started yet. Message the {term:business}.")
          : says("no_plan", "plans", "You need a plan or a pass to get in.");
    } else if (!usable.length) {
      yield says("not_here", "message", `Your plan does not open ${here.place.name}.`);
    }
    yield* closedReason();
    const stops = usable.map(planStop);
    if (stops.includes(null)) return;
    // Several plans, none of which gets in now: the one that will first.
    const [first] = stops
      .filter((s) => s !== null)
      .sort((a, b) => (a.from ?? "~").localeCompare(b.from ?? "~"));
    if (first) yield first;
  }

  function planStop(plan: DoorPlan): DoorReason | null {
    if (plan.getsIn === "bookings") {
      const next = upcoming[0];
      const at = next ? later(next.startsAt, -here.door.opensBefore * 60_000) : null;
      if (next?.unpaid && at) {
        return says(
          "bookings_only",
          "message",
          `Pay for ${next.title} at the desk. The door then opens for you ${from(at)}.`,
          { from: at },
        );
      }
      return next && at
        ? says(
            "bookings_only",
            "wait",
            `You are booked into ${next.title}. The door opens for you ${from(at)}.`,
            { from: at },
          )
        : says(
            "bookings_only",
            "book",
            "Your plan gets you in for what you have booked. Book something first.",
          );
    }
    if (plan.getsIn === "hours") {
      const state = weekState(plan.hours ?? [], zone, now);
      if (state.now !== true) {
        return says(
          "plan_hours",
          "wait",
          state.changesAt
            ? `Your plan gets you in ${from(state.changesAt)}.`
            : "Your plan has no times set yet. Message the {term:business}.",
          { from: state.changesAt },
        );
      }
    }
    const staffedOnly = plan.getsIn === "staffed" || !plan.alone;
    return staffedOnly && alone
      ? says("staffed_only", "wait", `Your plan gets you in while staff are here.${staffLine}`, {
          from: staffFrom,
        })
      : null;
  }
}

/**
 * A child who needs an adult with them comes in once that adult has: the one their booking names,
 * or with nothing booked, under the business's own age, any adult linked to them. One named by name
 * alone has no check-in of their own, so staff let the two of them in. A booking that names nobody
 * needed nobody, or staff let them past it.
 */
async function waitsForAdult(
  ctx: HandlerContext,
  personId: string,
  here: PlaceNow,
  booked: readonly BookedNow[],
): Promise<DoorReason | null> {
  const now = booked.filter((b) => b.asksAdult);
  const named = now.find((b) => b.adult)?.adult ?? null;
  let adults: { personId: string; name: string }[] = [];
  if (named) {
    if (!named.personId) {
      return says("with_adult", "message", `Come to the desk with ${named.name} to get in.`);
    }
    adults = [{ personId: named.personId, name: named.name }];
  } else {
    if (booked.length) return null;
    const { adultUnder } = await loadAgeSettings(ctx.db);
    if (adultUnder === null) return null;
    const today = await businessDayAt(ctx.db, ctx.now, here.place.timezone);
    const age = await personAgeOn(ctx.db, personId, today);
    if (age === null || age >= adultUnder) return null;
    adults = await adultsOf(ctx.db, personId, null);
  }
  const arrived = adults.length
    ? await ctx.db
        .selectFrom("core_visit")
        .select("id")
        .where(
          "person_id",
          "in",
          adults.map((a) => a.personId),
        )
        .where((eb) => eb.or([eb("location_id", "=", here.place.id), eb("how", "=", "class")]))
        .where("at", ">", later(ctx.now, -VISIT_HOURS * 3_600_000))
        .where("at", "<=", ctx.now)
        .limit(1)
        .executeTakeFirst()
    : undefined;
  if (arrived) return null;
  const [only] = adults;
  return only && adults.length === 1
    ? says("with_adult", "wait", `${only.name} checks in first, then you can.`)
    : says(
        "with_adult",
        adults.length ? "wait" : "message",
        "An adult must be with you. They check in first, then you can.",
      );
}

/** Where a week of set times stands now. */
const weekState = (open: Weekly, zone: string, now: string): HoursState =>
  stateAt({ zone, open, staffed: null, days: new Map() }, Date.parse(now), openOn);

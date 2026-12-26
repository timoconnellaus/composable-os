// May they come in now (stage 169, ADR 2291): the question of ADR 2060 with a place and a time. One
// answer for the member's own phone, the check-in tablet and staff, each reason with one sentence
// and the step that fixes it. The first that stops them is the one said, in this order:
//
//   a hold · what they have (a plan or pass that opens here, or a booking around now) · the hours it
//   is open · when their plan gets in · what they must have first · nobody on: the plan, their age, the
//   extra documents · the documents for getting in · money owed
//
// A booking with money still to pay opens nothing by itself (`personRules.came.paid`): where nothing
// else lets them in, paying for it is what they are asked to do.
//
// What a business has not said stops nobody, with one exception: a code opens an empty building, so
// for the code a location that has not said when staff are on is taken to have nobody on.
import { flag } from "@composable-os/db";
import { formatMinor } from "@composable-os/sdk/display";
import type { Kysely } from "kysely";
import { savedName } from "../ages/enforce.ts";
import { businessDayAt, personAgeOn } from "../ages/store.ts";
import { agreementsDue } from "../agreements/due.ts";
import { worksThere } from "../allowance/records.ts";
import { NotFoundError } from "../errors.ts";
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
import { heldWordsNow, personMay } from "../person-stops/may.ts";
import { inProductWords } from "../product.ts";
import { viewColumnOf } from "../records/columns.ts";
import { jsonList } from "../records/common.ts";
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
import { fromWords } from "./words.ts";

/** The two moments a business may ask for a document at the door (ADR 0641's points). */
export const DOOR_POINT = "door";
export const ALONE_POINT = "door_alone";

export const DOOR_REASONS = [
  "on_hold",
  "paused",
  "no_plan",
  "not_here",
  "closed",
  "plan_hours",
  "bookings_only",
  "staffed_only",
  "needs",
  "birth_date_needed",
  "too_young",
  "sign_alone",
  "sign",
  "owing",
] as const;
export type DoorReasonCode = (typeof DOOR_REASONS)[number];

/** What puts a reason right. `wait`: nothing but the time. */
export const DOOR_STEPS = [
  "message",
  "pay",
  "sign",
  "birth_date",
  "book",
  "plans",
  "wait",
] as const;
export type DoorStep = (typeof DOOR_STEPS)[number];

export interface DoorReason {
  code: DoorReasonCode;
  /** What the person reads. */
  words: string;
  step: DoorStep;
  /** When it ends by itself, when that is known. */
  from: string | null;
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
): Promise<{ holdings: HeldPlan[]; paused: boolean }> {
  const sources = planSources();
  if (!sources.length) return { holdings: [], paused: false };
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
  const [home, main] = live.length
    ? await Promise.all([homeOf(ctx.db, personId), mainLocation(ctx.db)])
    : [null, null];
  const places = { home, main };
  const holdings: HeldPlan[] = [];
  for (const source of sources) {
    const ids = live.filter((r) => r.object_type === source.held.name).map((r) => r.record_id);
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
    const held = (await (ctx.db as Kysely<any>)
      .selectFrom(visibleSource(orgReader(ctx.db), source.held))
      .select([`${column} as plan`, ...fields.map((f) => f.column)])
      .where("id", "in", jsonList(ids))
      .execute()) as ({ plan: string | null } & Record<string, unknown>)[];
    for (const row of held) {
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
    : await ctx.db
        .selectFrom("core_subscription")
        .select("id")
        .where("holder_person_id", "=", personId)
        .where("state", "=", "paused")
        .executeTakeFirst();
  return { holdings, paused: Boolean(paused) };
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
}

/** How far ahead a booking is looked for, to say when the door opens for it. */
const NEXT_BOOKING_MS = 24 * 3_600_000;

/** A reason, in the product's own words. */
const says = (
  code: DoorReasonCode,
  step: DoorStep,
  words: string,
  more: { from?: string | null; documentIds?: string[] } = {},
): DoorReason => ({ code, step, words: inProductWords(words), from: null, ...more });

/**
 * Whether `personId` may come in at `here` now. `asked: "code"` is the code on their own phone, for
 * a door nobody watches; `"desk"` the tablet or staff, where someone looks. `why`: whether the
 * reader may know why they are on hold. `past`: reasons staff were shown and let them past; any
 * other still stops them.
 */
export async function mayComeIn(
  ctx: HandlerContext,
  personId: string,
  here: PlaceNow,
  options: {
    asked: "code" | "desk";
    why: boolean;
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
  const booked = upcoming.filter((b) => b.startsAt <= opens);
  const passed: DoorReasonCode[] = [];
  for await (const reason of reasonsFor(ctx, personId, here, options, upcoming, booked)) {
    if (!options.past?.includes(reason.code)) return { reason, passed, booked };
    passed.push(reason.code);
  }
  return { reason: null, passed, booked };
}

const later = (now: string, ms: number) => new Date(Date.parse(now) + ms).toISOString();

/** Each reason that stands, in the order it is said; asked no further than the first that counts. */
async function* reasonsFor(
  ctx: HandlerContext,
  personId: string,
  here: PlaceNow,
  options: { asked: "code" | "desk"; why: boolean; door?: DoorFor },
  upcoming: readonly BookedNow[],
  booked: readonly BookedNow[],
): AsyncGenerator<DoorReason> {
  const now = ctx.now;
  const zone = here.place.timezone;
  const from = (at: string) => fromWords(at, now, zone);
  const may = await personMay(ctx.db, personId, now);
  if (!may.comeIn) {
    yield says(
      "on_hold",
      may.reasons.some((r) => r.covers !== "bookings" && r.step === "message") ? "message" : "pay",
      await heldWordsNow(ctx.db, may, now, options.why, "door"),
      { from: may.comeInFrom },
    );
  }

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
    const into = (b: BookedNow) => b.thing?.object === room.object && b.thing.id === room.id;
    const now = booked.filter(into);
    if (!now.some((b) => !b.unpaid)) {
      const toPay = now[0];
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
  } else if (!booked.some((b) => !b.unpaid)) {
    const toPay = booked[0];
    let onPlan = true;
    for await (const reason of planReasons()) {
      onPlan = false;
      if (!toPay) {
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
  for (const point of alone ? [DOOR_POINT, ALONE_POINT] : [DOOR_POINT]) {
    const { due } = await agreementsDue(ctx.db, {
      point,
      participant: personId,
      payer: personId,
      now,
    });
    const first = due[0];
    if (!first) continue;
    yield says(
      point === ALONE_POINT ? "sign_alone" : "sign",
      "sign",
      point === ALONE_POINT
        ? `Read and sign ${first.title} to get in when nobody is on.`
        : `Read and sign ${first.title} first.`,
      { documentIds: due.map((d) => d.documentId) },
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

  function* closedReason(): Generator<DoorReason> {
    if (here.open.now !== false) return;
    const at = here.open.changesAt;
    yield says("closed", "wait", at ? `We open ${from(at)}.` : "We are closed.", { from: at });
  }

  /** What their plans and passes, and the hours it is open, say. */
  async function* planReasons(): AsyncGenerator<DoorReason> {
    const { holdings: all, paused } = await holdingsOf(ctx, personId, here);
    const plans = door?.who === "plans" ? door.plans : null;
    const holdings = plans ? all.filter((plan) => plan.key && plans.has(plan.key)) : all;
    const usable = holdings.filter((plan) => plan.getsIn !== "never");
    if (!holdings.length && all.length) {
      yield says("not_here", "message", "Your plan does not open this door.");
    } else if (!holdings.length) {
      yield paused
        ? says("paused", "message", "Your plan is paused. Message the {term:business}.")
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

/** Where a week of set times stands now. */
const weekState = (open: Weekly, zone: string, now: string): HoursState =>
  stateAt({ zone, open, staffed: null, days: new Map() }, Date.parse(now), openOn);

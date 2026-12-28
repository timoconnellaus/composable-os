// What somebody is brought to (stage 181, ADR 2410): a class, where they have a place of their own; a
// room their member booked, where they are one of those it is for; or a visit on a day, with nothing
// booked. Read from the `guests` declaration of whatever is booked, never from a pack's name.
import { ConflictError, NotFoundError, ValidationError } from "../errors.ts";
import { getObject, listObjects } from "../fields/index.ts";
import { MAIN_LOCATION_ID } from "../fields/location.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import { locationOfRecord } from "../locations/index.ts";
import type { HandlerContext } from "../operation.ts";
import { titleOf } from "../operations/record-defaults.ts";
import { loadRecord } from "../operations/record-shape.ts";
import { priceNow } from "../orders/moves.ts";
import { loadOrderCurrency, toMinorUnits } from "../orders/settings.ts";
import { bookedThing } from "../person-stops/enforce.ts";
import { upcomingBookings } from "../person-stops/upcoming.ts";
import { pathReader, UNREADABLE } from "../records/windows.ts";
import { localDateStart, localDay, localParts, parseLocalDate } from "../time/local.ts";
import { orgReader } from "../visibility/index.ts";

type Values = Record<string, unknown>;
export interface Ref {
  object: string;
  id: string;
}

/** What to bring somebody to, as it is asked for. */
export type To = { object: string; id: string } | { day: string; location?: string | undefined };

export interface Target {
  /** Null: a visit, with nothing booked. */
  booked: ObjectDefinition | null;
  /** What they come to (a class); a room is `thing` alone. */
  what: Ref | null;
  /** Its class type, or the room. */
  thing: (Ref & { title: string }) | null;
  /** The member's booking for it, live now. */
  host: Ref | null;
  title: string;
  location: string;
  zone: string;
  /** The location's own day. */
  day: string;
  startsAt: string;
  endsAt: string;
  /** What anyone pays for one, in minor units; null when it has no price. */
  casual: () => Promise<number | null>;
  /** For a room: how many it is for, the member included. */
  people: number | null;
}

const text = (value: unknown) => (typeof value === "string" && value !== "" ? value : null);

/** The objects whose records somebody can be brought to. */
export const guestObjects = () => listObjects().filter((object) => object.guests);

/** The relation of a booking to what is booked: `class`, from `class.startsAt`. */
const ofField = (object: ObjectDefinition) => object.personRules?.at.split(".")[0] as string;

const relationTo = (object: ObjectDefinition, field: string) =>
  object.fields.find((f) => f.name === field)?.options?.to;

/** The kinds of thing that can differ: a class type, a room. */
export function thingObjects(): ObjectDefinition[] {
  const out = new Map<string, ObjectDefinition>();
  for (const object of guestObjects()) {
    let at: ObjectDefinition | undefined = object;
    for (const part of object.personRules?.what?.[0]?.split(".") ?? []) {
      at = at && getObject(relationTo(at, part) ?? "");
    }
    if (at) out.set(at.name, at);
  }
  return [...out.values()];
}

/** The states of a booking that still hold it: those it is made in, and the one that says they came. */
export function holds(object: ObjectDefinition, state: unknown): boolean {
  const rules = object.personRules;
  return (
    rules?.enter.filter((s) => s !== object.claims?.waitlist?.state).includes(String(state)) ===
      true || rules?.came?.state === state
  );
}

/** Nobody is added to what has started. */
function assertAhead(ctx: HandlerContext, at: { startsAt: string }): void {
  if (Date.parse(at.startsAt) > Date.parse(ctx.now)) return;
  throw new ConflictError("This has started, so nobody can be added.", { rule: "guest_over" });
}

/** Reads what `to` names, as `memberId` could book it: not found when they can't see it. */
export async function readTarget(
  ctx: HandlerContext,
  memberId: string,
  to: To,
  /** The member is asking for themselves, not somebody on the staff for them. */
  self: boolean,
): Promise<Target> {
  if ("day" in to) return visitOn(ctx, to);
  for (const object of guestObjects()) {
    if (object.guests?.place === "own" && relationTo(object, ofField(object)) === to.object) {
      return classFor(ctx, object, memberId, to, self);
    }
    if (object.guests?.place === "inside" && object.name === to.object) {
      return roomFor(ctx, object, memberId, to);
    }
  }
  throw new NotFoundError("object", to.object);
}

async function visitOn(
  ctx: HandlerContext,
  to: { day: string; location?: string | undefined },
): Promise<Target> {
  const place = await ctx.db
    .selectFrom("core_location")
    .select(["id", "name", "timezone"])
    .where("id", "=", to.location ?? MAIN_LOCATION_ID)
    .where("state", "=", "open")
    .executeTakeFirst();
  if (!place) throw new NotFoundError("location", to.location ?? MAIN_LOCATION_ID);
  const date = parseLocalDate(to.day);
  const today = localParts(ctx.now, place.timezone).date;
  const last = localDay(ctx.now, place.timezone, 60).date;
  if (!date || to.day < today || to.day > last) {
    throw new ValidationError("Choose a day from today, in the next 60 days.", { field: "day" });
  }
  const { from, to: until } = localDay(localDateStart(date, place.timezone), place.timezone);
  return {
    booked: null,
    what: null,
    thing: null,
    host: null,
    title: place.name,
    location: place.id,
    zone: place.timezone,
    day: to.day,
    startsAt: from,
    endsAt: until,
    casual: async () => null,
    people: null,
  };
}

/** When and where a booking's values put it, and what it is of. */
export async function placed(ctx: HandlerContext, object: ObjectDefinition, values: Values) {
  const reader = pathReader(orgReader(ctx.db), object, values);
  const rules = object.personRules;
  const [starts, ends, booked, location] = await Promise.all([
    reader.read(rules?.at as string),
    reader.read(rules?.came?.ends as string),
    bookedThing(ctx, object, values, reader),
    locationOfRecord(ctx, object, values),
  ]);
  const startsAt = text(starts);
  const endsAt = text(ends);
  if (!startsAt || !endsAt) throw new NotFoundError(object.name, "");
  const [first] = booked.what;
  const thing = first
    ? {
        ...first,
        title: (await titleOf(orgReader(ctx.db), first.object, first.id)) ?? object.label,
      }
    : null;
  return {
    reader,
    of: values[ofField(object)] ?? null,
    thing,
    title: thing?.title ?? object.label,
    location: location ?? MAIN_LOCATION_ID,
    zone: booked.zone,
    day: localParts(startsAt, booked.zone).date,
    startsAt: new Date(startsAt).toISOString(),
    endsAt: new Date(endsAt).toISOString(),
  };
}

async function classFor(
  ctx: HandlerContext,
  object: ObjectDefinition,
  memberId: string,
  to: Ref,
  self: boolean,
): Promise<Target> {
  const of = getObject(to.object) as ObjectDefinition;
  if (!(await loadRecord(ctx, of, to.id))) throw new NotFoundError(of.name, to.id);
  const person = object.personRules?.person as string;
  const values: Values = { [person]: memberId, [ofField(object)]: to.id };
  const { reader, of: _, ...at } = await placed(ctx, object, values);
  assertAhead(ctx, at);
  return {
    ...at,
    booked: object,
    what: to,
    host: await ownBooking(ctx, object, memberId, to.id, self),
    people: null,
    casual: async () => {
      const moves = object.sellable?.moves;
      const price = moves ? await priceNow(reader, moves) : null;
      const currency = await loadOrderCurrency(ctx.db);
      if (price === null || price === "" || price === UNREADABLE || !currency) return null;
      return toMinorUnits(Number(price), currency);
    },
  };
}

/** The member's own live booking for one class. */
async function ownBooking(
  ctx: HandlerContext,
  object: ObjectDefinition,
  memberId: string,
  of: string,
  self: boolean,
): Promise<Ref | null> {
  const field = (name: string) => object.fields.find((f) => f.name === name)?.column as string;
  // biome-ignore lint/suspicious/noExplicitAny: extension views are not in the typed schema.
  const rows = (await (ctx.db as any)
    .selectFrom(object.source)
    .select(["id", `${field(object.states?.field as string)} as state`])
    .where(field(object.personRules?.person as string), "=", memberId)
    .where(field(ofField(object)), "=", of)
    .limit(50)
    .execute()) as { id: string; state: string }[];
  const waits = object.claims?.waitlist?.state;
  if (rows.some((row) => row.state === waits)) {
    throw new ConflictError(
      self
        ? "You're on the waitlist, so there is no place for a guest."
        : "They are on the waitlist, so there is no place for a guest.",
      {
        rule: "guest_waitlist",
      },
    );
  }
  const live = rows.find((row) => holds(object, row.state));
  return live ? { object: object.name, id: live.id } : null;
}

async function roomFor(
  ctx: HandlerContext,
  object: ObjectDefinition,
  memberId: string,
  to: Ref,
): Promise<Target> {
  const record = await loadRecord(orgReader(ctx.db), object, to.id);
  const values = record?.values ?? {};
  const state = values[object.states?.field as string];
  if (values[object.personRules?.person as string] !== memberId || !holds(object, state)) {
    throw new NotFoundError(object.name, to.id);
  }
  const { reader: _, of: __, ...at } = await placed(ctx, object, values);
  assertAhead(ctx, at);
  const spec = object.guests;
  return {
    ...at,
    booked: object,
    what: null,
    host: to,
    people: spec?.place === "inside" ? Number(values[spec.people] ?? 1) : null,
    casual: async () => null,
  };
}

/** The values of a guest's own place, which the host makes. */
export function guestPlace(target: Target, memberId: string, guestId: string): Values {
  const object = target.booked as ObjectDefinition;
  const spec = object.guests;
  const waived = object.allowance?.kind === "spender" ? object.allowance.waived : undefined;
  return {
    [object.personRules?.person as string]: guestId,
    [ofField(object)]: target.what?.id,
    [object.states?.field as string]: enterState(object),
    ...(waived ? { [waived]: true } : {}),
    ...(spec?.place === "own" ? { [spec.mark]: memberId } : {}),
  };
}

/** The values of the member's own place, as they would book it themselves. */
export const ownPlace = (target: Target): Values => {
  const object = target.booked as ObjectDefinition;
  return {
    [ofField(object)]: target.what?.id,
    [object.states?.field as string]: enterState(object),
  };
};

/** The state a place is booked in. */
const enterState = (object: ObjectDefinition): string =>
  object.sellable?.moves?.paid ?? (object.states?.initial as string);

export interface Choice {
  to: Ref;
  title: string;
  startsAt: string;
  timezone: string;
}

/** How many of what a member has booked are offered at once. */
const CHOICES = 12;

/** What a member has booked that somebody could be brought to, soonest first. */
export async function bookedToBringTo(ctx: HandlerContext, memberId: string): Promise<Choice[]> {
  const objects = new Map(guestObjects().map((object) => [object.name, object]));
  if (!objects.size) return [];
  const upcoming = (await upcomingBookings(ctx, memberId, null)).filter((b) =>
    objects.has(b.object),
  );
  const out: Choice[] = [];
  for (const booking of upcoming) {
    if (out.length === CHOICES) break;
    const object = objects.get(booking.object) as ObjectDefinition;
    const values = (await loadRecord(orgReader(ctx.db), object, booking.id))?.values ?? {};
    if (!holds(object, values[object.states?.field as string])) continue;
    const of = ofField(object);
    const own = object.guests?.place === "own";
    const to = own
      ? { object: relationTo(object, of) ?? "", id: String(values[of] ?? "") }
      : { object: object.name, id: booking.id };
    // Somebody's guest has nobody to bring.
    if (!to.id || (object.guests?.place === "own" && values[object.guests.mark])) continue;
    if (!own && Number(values[object.guests?.place === "inside" ? object.guests.people : ""]) < 2) {
      continue;
    }
    out.push({
      to,
      title: booking.title,
      startsAt: booking.startsAt,
      timezone: booking.zone,
    });
  }
  return out;
}

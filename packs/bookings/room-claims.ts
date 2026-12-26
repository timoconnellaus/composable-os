// Who has a room, for staff (stage 158). The host refuses anything else in a room that is taken and
// names nobody (ADR 0765); these read what is in it, so staff are told whose booking is in the way.
import { type ExtensionContext, OpsCallError } from "@composable-os/sdk";
import { detailsOf, flag, localInstant, localOf, num, text } from "./tools.ts";

type Ctx = ExtensionContext;
interface RecordShape {
  id: string;
  values: Record<string, unknown>;
}

const ROOM = "bookings.room";
const ROOM_BOOKING = "bookings.roombooking";
const ROOM_BLOCK = "bookings.roomblock";
const MINUTE = 60_000;
const DAY = 86_400_000;

export interface RoomClaim {
  object: string | null;
  id: string | null;
  title: string | null;
  startsAt: string | null;
  endsAt: string | null;
  takenFrom: string;
  takenTo: string;
  people: number | null;
}

/** People's names by id, for staff. */
export async function namesOf(ctx: Ctx, ids: readonly (string | null)[]) {
  const wanted = [...new Set(ids.filter((i): i is string => i !== null))];
  const names = await Promise.all(
    wanted.map(async (personId) => {
      const person = await ctx.ops
        .call<{ displayName?: string | null } | null>("person.get", { id: personId })
        .catch((error: unknown) => {
          if (error instanceof OpsCallError && error.code === "not_found") return null;
          throw error;
        });
      return [personId, person?.displayName ?? null] as const;
    }),
  );
  return new Map(names);
}

/** "Friday 26 December, 5:00 pm" in a zone. */
export function whenIn(at: string, zone: string): string {
  const date = new Date(at);
  const day = new Intl.DateTimeFormat("en-AU", {
    timeZone: zone,
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(date);
  const time = new Intl.DateTimeFormat("en-AU", {
    timeZone: zone,
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
  return `${day.replace(",", "")}, ${time.replace(/\u202f/g, " ").toLowerCase()}`;
}

/** What is in the room then, in words: whose booking, what class, what it is kept for. */
export async function whoHas(
  ctx: Ctx,
  roomId: string,
  startsAt: string,
  endsAt: string,
  /** One that does not count: the record being changed. */
  except?: string,
): Promise<string | null> {
  const { claims } = await ctx.ops.call<{ claims: RoomClaim[] }>("rooms.check", {
    roomId,
    starts: startsAt,
    ends: endsAt,
  });
  const found = claims.filter((c) => c.id !== except);
  const first = found[0];
  if (!first) return null;
  if (first.object === ROOM_BOOKING && first.id) {
    const booking = await ctx.ops.call<RecordShape>("record.get", {
      object: ROOM_BOOKING,
      id: first.id,
    });
    const person = text(booking.values.person);
    return (await namesOf(ctx, [person])).get(person ?? "") ?? "Someone";
  }
  return first.title;
}

/** Runs a write that puts something in a room; refused for the room, says who has it. */
export async function sayWhoHas<T>(
  ctx: Ctx,
  at: { roomId: string | null; startsAt: string; endsAt: string; except?: string },
  write: () => Promise<T>,
): Promise<T> {
  try {
    return await write();
  } catch (error) {
    if (!at.roomId || detailsOf(error).rule !== "room_taken") throw error;
    const who = await whoHas(ctx, at.roomId, at.startsAt, at.endsAt, at.except).catch(() => null);
    if (!who) throw error;
    throw new OpsCallError(
      "conflict",
      `The room is taken then: ${who}. Pick another time or another room.`,
      { reason: "room_taken", rule: "room_taken", who },
    );
  }
}

/**
 * Refuses weekly times put over what is booked in a room already. The host makes such a class
 * without its room (its dates are made later, one by one), so the person setting it up is told now
 * and names whose booking it is.
 */
export async function refuseOverBooked(
  ctx: Ctx,
  roomId: string,
  rows: readonly { weekdays: readonly string[]; time: string; length: number }[],
  firstDate: string,
): Promise<void> {
  const room = await ctx.ops.call<RecordShape>("record.get", { object: ROOM, id: roomId });
  // A floor many classes share is taken by none of them.
  if (!flag(room.values.bookable) && !flag(room.values.exclusive)) return;
  const { zone } = await ctx.ops.call<{ zone: string }>("staffing.week", {
    from: firstDate,
    to: firstDate,
  });
  const later = (object: string, states: string[]) =>
    ctx.ops.call<{ items: RecordShape[] }>("record.list", {
      object,
      filter: {
        and: [
          { field: "room", op: "eq", value: roomId },
          { field: "state", op: "in", value: states },
          { field: "endsAt", op: "gte", value: new Date().toISOString() },
        ],
      },
      sort: { field: "startsAt", direction: "asc" },
      limit: 200,
    });
  const [booked, blocked] = await Promise.all([
    later(ROOM_BOOKING, ["pending", "booked", "attended"]),
    later(ROOM_BLOCK, ["on"]),
  ]);
  const gap = (num(room.values.keepFree) ?? 0) * MINUTE;
  const over = (r: RecordShape, after: number) => {
    const from = Date.parse(text(r.values.startsAt) ?? "");
    const to = Date.parse(text(r.values.endsAt) ?? "") + after;
    // A class of the day before may still be on after midnight.
    return [from - DAY, from, to].some((near) => {
      const { date, weekday } = localOf(new Date(near).toISOString(), zone);
      if (date < firstDate) return false;
      return rows.some((row) => {
        if (!row.weekdays.includes(weekday)) return false;
        const starts = localInstant(date, row.time, zone);
        return starts < to && starts + row.length * MINUTE > from;
      });
    });
  };
  const hit = booked.items.find((r) => over(r, gap)) ?? blocked.items.find((r) => over(r, 0));
  if (!hit) return;
  const person = text(hit.values.person);
  const who = person
    ? ((await namesOf(ctx, [person])).get(person) ?? "Someone")
    : (text(hit.values.reason) ?? "Blocked");
  throw new OpsCallError(
    "conflict",
    `${text(room.values.name)} is taken then: ${who}, ${whenIn(text(hit.values.startsAt) ?? "", zone)}. ` +
      "Move or cancel that first, or pick another time.",
    { reason: "room_taken", who },
  );
}

// Each door's list, worked out ahead (stage 190, ADR 2501): for one person, when each door that is
// on opens for them in the next three days, and the cards and codes they open it with. It is "may
// they come in now" (may.ts) asked at every moment the answer could change (moments.ts), and there
// is no other rule: whatever that question learns to ask, the doors are told.
import type { HandlerContext } from "../operation.ts";
import type { DoorKeyRef, DoorTime, DoorTimes, HostDoor } from "./link.ts";
import { mayComeIn, type PlaceFacts, type PlaceNow, placeAt, placeFacts } from "./may.ts";
import { bookedInSpan, personMoments, placeMoments, type Span } from "./moments.ts";

const HOUR_MS = 3_600_000;

/** How far ahead a door is told. A door nothing reaches goes on with this. */
export const LIST_HOURS = 72;
/** Everybody is worked out again within this, so what a door has never covers less than 48 hours. */
export const AGAIN_HOURS = 6;

const at = (ms: number) => new Date(ms).toISOString();

/** From the start of this hour, so that the same answer a minute later is the same list. */
export function listSpan(now: string): Span {
  const hour = Math.floor(Date.parse(now) / HOUR_MS) * HOUR_MS;
  return { from: now, until: at(hour + LIST_HOURS * HOUR_MS) };
}

/** What one batch of people is worked out from: read once for all of them. */
export interface ListFacts {
  doors: HostDoor[];
  places: Map<string, { facts: PlaceFacts; moments: string[]; at: (now: string) => PlaceNow }>;
  span: Span;
}

export async function listFacts(ctx: HandlerContext, doors: HostDoor[]): Promise<ListFacts> {
  const span = listSpan(ctx.now);
  const on = doors.filter((d) => d.live);
  const places: ListFacts["places"] = new Map();
  for (const id of new Set(on.map((d) => d.row.location_id))) {
    const facts = await placeFacts(ctx, id);
    // Where people get in another way again, a door that was on opens for nobody.
    if (facts.door.way !== "door") continue;
    // Most moments are the place's own, the same for everybody.
    const known = new Map<string, PlaceNow>();
    places.set(id, {
      facts,
      moments: await placeMoments(ctx, facts, span),
      at(now) {
        const place = known.get(now) ?? placeAt(facts, now);
        known.set(now, place);
        return place;
      },
    });
  }
  return { doors: on.filter((d) => places.has(d.row.location_id)), places, span };
}

/** The same call, a while from now. */
const later = (ctx: HandlerContext, now: string) =>
  Object.create(ctx, { now: { value: now } }) as HandlerContext;

/** When each door opens for a person: only the doors that do. */
export async function timesOf(
  ctx: HandlerContext,
  personId: string,
  { doors, places, span }: ListFacts,
): Promise<DoorTimes[]> {
  // Someone in the Trash opens nothing, whatever they still hold.
  const person = await ctx.db
    .selectFrom("core_person")
    .select("id")
    .where("id", "=", personId)
    .where("deleted_at", "is", null)
    .executeTakeFirst();
  if (!person || !doors.length) return [];
  const booked = await bookedInSpan(ctx, personId, span);
  const own = await personMoments(
    ctx,
    personId,
    [...places.values()].map((p) => p.facts),
    booked,
    span,
  );
  const out: DoorTimes[] = [];
  for (const [location, { facts, moments, at: placeAsOf }] of places) {
    const here = doors.filter((d) => d.row.location_id === location);
    const kinds: DoorKeyRef["kind"][] = [
      ...(facts.door.byCard ? ["card" as const] : []),
      ...(facts.door.byCode ? ["code" as const] : []),
    ];
    if (!kinds.length) continue;
    const all = [...new Set([span.from, ...moments, ...own])].sort();
    const times = new Map<string, DoorTime[]>(here.map((d) => [d.row.provider_door, []]));
    for (const [i, from] of all.entries()) {
      const until = all[i + 1] ?? span.until;
      const now = later(ctx, from);
      const place = placeAsOf(from);
      // Doors for the same people have one answer between them.
      const answers = new Map<string, boolean>();
      for (const door of here) {
        const same = door.for ? door.row.id : "";
        const opens =
          answers.get(same) ??
          !(
            await mayComeIn(now, personId, place, {
              asked: "code",
              self: true,
              why: { why: false },
              booked,
              ...(door.for ? { door: door.for } : {}),
            })
          ).reason;
        answers.set(same, opens);
        if (!opens) continue;
        const list = times.get(door.row.provider_door) as DoorTime[];
        const last = list.at(-1);
        if (last && last.until === from) last.until = until;
        else list.push({ from: i === 0 ? hourOf(from) : from, until });
      }
    }
    for (const [door, list] of times) if (list.length) out.push({ door, kinds, times: list });
  }
  return out;
}

const hourOf = (now: string) => at(Math.floor(Date.parse(now) / HOUR_MS) * HOUR_MS);

/** The cards and codes a person has. A door is told of them all, so a try is known as theirs. */
export async function keysOf(ctx: HandlerContext, personId: string): Promise<DoorKeyRef[]> {
  return ctx.db
    .selectFrom("core_door_key")
    .select(["id", "kind"])
    .where("person_id", "=", personId)
    .where("stopped_at", "is", null)
    .orderBy("id")
    .execute();
}

// What a Person has booked around now (stage 169, ADR 2291), across every object whose records book
// one and say when they came (`personRules.came`): it opens the door a little before it starts, and
// checking in ticks it.
import type { Kysely } from "kysely";
import { registryFieldName } from "../extensions/naming.ts";
import { getObject, listObjects } from "../fields/index.ts";
import { MAIN_LOCATION_ID } from "../fields/location.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import { locationOfRecord } from "../locations/index.ts";
import type { HandlerContext } from "../operation.ts";
import { titleOf } from "../operations/record-defaults.ts";
import { bookedThing } from "../person-stops/enforce.ts";
import { viewColumnOf } from "../records/columns.ts";
import { boundMoment, pathReader, windowNumber, windowRefusal } from "../records/windows.ts";
import { orgReader, visibleSource } from "../visibility/index.ts";
import { VISIT_HOURS } from "./visits.ts";

export interface BookedNow {
  object: ObjectDefinition;
  id: string;
  title: string;
  /** The location it is at (stage 168); the main one for something at none. */
  location: string;
  startsAt: string;
  endsAt: string;
  /** They have been marked as here. */
  came: boolean;
  /** Someone marked them: not the host by itself, after it ended with nobody marked. */
  marked: boolean;
  /** Whether checking in now may tick it: the move's own window is open. */
  opens: boolean;
  /**
   * When checking oneself in for it closes, or closed (ADR 2331): from then it opens no door, and
   * only staff tick them. Null when it never does, and once they have come, by a tick or a visit.
   */
  closes: string | null;
  /** The room, or another thing, it takes while it is on (`occupies`). */
  thing: { object: string; id: string } | null;
  /** There is money to pay for it and it has not been paid: it does not open the door by itself. */
  unpaid: boolean;
  /** The adult who comes with them (`agesOf.adult`), who checks in first; null: nobody named. */
  adult: { personId: string | null; name: string } | null;
  /** An adult is asked for as it is booked, so what it says of one is the answer. */
  asksAdult: boolean;
}

/** The most bookings of one person around now that are read. */
const BOOKINGS_READ = 50;

/** The states of `enter` the host may move out of, into the state that says they came. */
export function tickedFrom(object: ObjectDefinition): string[] {
  const from = tickMoves(object).flatMap(originsOf);
  return (object.personRules?.enter ?? []).filter((state) => from.includes(state));
}

type Move = NonNullable<ObjectDefinition["states"]>["moves"][number];

const originsOf = (move: Move): readonly string[] =>
  typeof move.from === "string" ? [move.from] : move.from;

/** The moves the host may make into the state that says they came. */
function tickMoves(object: ObjectDefinition): Move[] {
  const to = object.personRules?.came?.state;
  return to ? (object.states?.moves ?? []).filter((m) => m.to === to && m.by.includes("host")) : [];
}

/**
 * Whether the move that ticks a record is open now. Its window binds staff and not the host, but
 * someone who comes early has not been to it yet: ticked, it could no longer be moved or cancelled.
 */
async function mayTick(
  ctx: HandlerContext,
  object: ObjectDefinition,
  values: Record<string, unknown>,
): Promise<boolean> {
  const from = values[object.states?.field ?? ""];
  const move = tickMoves(object).find((m) => originsOf(m).includes(String(from)));
  if (!move) return false;
  const reader = pathReader(orgReader(ctx.db), object, values);
  return !(await windowRefusal(ctx, reader, move.window, object.label));
}

/**
 * The soonest of the moments checking in closes (ADR 2331), passed or to come, or null. One whose
 * number is empty closes nothing; one that is only for those in their state by then (`madeBefore`)
 * never binds somebody booked later.
 */
async function closesAt(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
  values: Record<string, unknown>,
): Promise<string | null> {
  const closes = object.personRules?.came?.closes;
  if (!closes?.length) return null;
  const org = orgReader(ctx.db);
  const reader = pathReader(org, object, values);
  let since: number | undefined;
  let soonest: number | null = null;
  for (const one of closes) {
    const at = await boundMoment(org, reader, one.until);
    if (at === null) continue;
    if (one.madeBefore) {
      // 0 before is never, as it is for the timed move that gives the place away (ADR 2330).
      const before = typeof one.until === "string" ? undefined : one.until.minutesBefore;
      if (before !== undefined && ((await windowNumber(reader, before, Math.max)) ?? 0) <= 0) {
        continue;
      }
      since ??= await enteredAt(ctx, object, id);
      if (since >= at) continue;
    }
    if (soonest === null || at < soonest) soonest = at;
  }
  return soonest === null ? null : new Date(soonest).toISOString();
}

/** Whether they came in there for something at `starts` before `until`: they are not late for it. */
async function cameInBy(
  ctx: HandlerContext,
  personId: string,
  location: string,
  starts: string,
  until: string,
): Promise<boolean> {
  const from = new Date(Date.parse(starts) - VISIT_HOURS * 3_600_000).toISOString();
  const visit = await ctx.db
    .selectFrom("core_visit")
    .select("id")
    .where("person_id", "=", personId)
    .where("location_id", "=", location)
    .where("at", ">", from)
    .where("at", "<", until)
    .limit(1)
    .executeTakeFirst();
  return visit !== undefined;
}

/** When a record entered the state it is in (0 when it is not known: as long ago as can be). */
async function enteredAt(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
): Promise<number> {
  const row = await ctx.db
    .selectFrom("core_transition_history")
    .select("entered_at")
    .where("object_type", "=", object.name)
    .where("record_id", "=", id)
    .where("left_at", "is", null)
    .executeTakeFirst();
  return row ? Date.parse(row.entered_at) : 0;
}

/**
 * What a person has booked, or came to, that ends after `from` and starts before `until`: at one
 * location (`at`), as a booking opens no other's door, or at any.
 */
export async function bookedBetween(
  ctx: HandlerContext,
  personId: string,
  from: string,
  until: string,
  at?: string,
): Promise<BookedNow[]> {
  const out: BookedNow[] = [];
  const reader = orgReader(ctx.db);
  for (const object of listObjects()) {
    const rules = object.personRules;
    const states = tickedFrom(object);
    if (!rules?.came || !states.length) continue;
    const person = columnOf(object, rules.person);
    const state = columnOf(object, object.states?.field);
    // Its times are its own fields, or those of the one record it names (the SDK's check).
    const via = rules.at.includes(".") ? rules.at.split(".")[0] : undefined;
    const link = columnOf(object, via);
    const times = via ? relationTarget(object, via) : object;
    const time = (path: string) => {
      const name = path.split(".").at(-1) as string;
      return times && object.extension && via
        ? columnOf(times, registryFieldName(object.extension, times.name, name))
        : times && columnOf(times, name);
    };
    const starts = time(rules.at);
    const ends = time(rules.came.ends);
    const takes = times?.occupies;
    const thing = takes && times ? columnOf(times, takes.thing) : null;
    if (!person || !state || !times || !starts || !ends || (via && !link)) continue;
    // biome-ignore lint/suspicious/noExplicitAny: extension views are not in the typed schema.
    const db = ctx.db as Kysely<any>;
    const on = via ? "h" : "t";
    let query = db.selectFrom(visibleSource(reader, object, "t"));
    if (via) query = query.innerJoin(visibleSource(reader, times, "h"), "h.id", `t.${link}`);
    const rows = (await query
      .selectAll("t")
      .select([`${on}.${starts} as came_starts`, `${on}.${ends} as came_ends`])
      .$if(thing !== null, (q) => q.select(`${on}.${thing} as came_thing`))
      .where(`t.${person}`, "=", personId)
      .where(`t.${state}`, "in", [...states, rules.came.state])
      .where(`${on}.${ends}`, ">", from)
      .where(`${on}.${starts}`, "<", until)
      .limit(BOOKINGS_READ)
      .execute()) as Record<string, unknown>[];
    for (const row of rows) {
      const values: Record<string, unknown> = {};
      for (const field of object.fields) {
        const column = viewColumnOf(field);
        if (column && Object.hasOwn(row, column)) values[field.name] = row[column];
      }
      const location = (await locationOfRecord(ctx, object, values)) ?? MAIN_LOCATION_ID;
      if (at && location !== at) continue;
      const came = row[state] === rules.came.state;
      const kind = (await bookedThing(ctx, object, values)).what[0];
      const startsAt = String(row.came_starts);
      const shut = came ? null : await closesAt(ctx, object, String(row.id), values);
      out.push({
        object,
        id: String(row.id),
        title: (kind ? await titleOf(reader, kind.object, kind.id) : null) ?? object.label,
        location,
        startsAt,
        endsAt: String(row.came_ends),
        came,
        marked: came && (!rules.came.at || Boolean(values[rules.came.at])),
        opens: !came && (await mayTick(ctx, object, values)),
        closes: shut && !(await cameInBy(ctx, personId, location, startsAt, shut)) ? shut : null,
        thing:
          takes && row.came_thing
            ? { object: takes.thingObject, id: String(row.came_thing) }
            : null,
        unpaid: unpaidBy(rules.came.paid, values),
        adult: adultOf(object, values),
        asksAdult: object.agesOf?.adult !== undefined,
      });
    }
  }
  return out.sort((a, b) => a.startsAt.localeCompare(b.startsAt) || a.id.localeCompare(b.id));
}

function unpaidBy(
  paid: { amount: string; at: string } | undefined,
  values: Record<string, unknown>,
): boolean {
  return paid !== undefined && Number(values[paid.amount] ?? 0) > 0 && !values[paid.at];
}

function adultOf(object: ObjectDefinition, values: Record<string, unknown>): BookedNow["adult"] {
  const spec = object.agesOf?.adult;
  const name = spec ? values[spec.name] : null;
  if (!spec || typeof name !== "string" || !name) return null;
  const person = values[spec.with];
  return { personId: typeof person === "string" && person ? person : null, name };
}

function columnOf(object: ObjectDefinition, name: string | undefined): string | null {
  const field = name ? object.fields.find((f) => f.name === name) : undefined;
  return field ? viewColumnOf(field) : null;
}

function relationTarget(object: ObjectDefinition, name: string): ObjectDefinition | undefined {
  const to = object.fields.find((f) => f.name === name)?.options?.to;
  return to ? getObject(to) : undefined;
}

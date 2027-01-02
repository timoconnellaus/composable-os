// What a location's hours are worked out from (stage 145, ADRs 2050 and 2053): its weekly shapes,
// its special days, the closures of the timetable, and the records that keep hours (rooms).
//
// A closure made on the timetable and a special day are one thing to a person, kept as two
// records: the closure stops the classes, the special day says the hours. They are put together
// here, every time they are read, so neither can fall behind the other:
//   - a date inside a closure no special day names is a day the place is closed; a day set up
//     before it was closed on the timetable keeps the name members read, and its rooms;
//   - a special day that names the closures covering its date says that day's hours;
//   - a special day whose closure is gone (reopened on the timetable) no longer counts.
import { type DayAs, jsonColumn, jsonColumnOr } from "@composable-os/db";
import { type Kysely, sql } from "kysely";
import { addDaysToDate } from "../automations/cron.ts";
import { getObject, listObjects } from "../fields/index.ts";
import { MAIN_LOCATION_ID } from "../fields/location.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import { LIST_MAX_LIMIT } from "../list.ts";
import { closureAt, closureAtColumn, shuts } from "../locations/closures.ts";
import type { HandlerContext } from "../operation.ts";
import { jsonList } from "../records/common.ts";
import { closureObjects } from "../recurring/index.ts";
import { loadGeneralSettings } from "../settings.ts";
import type { Range } from "../staffing/hours.ts";
import { localParts, wallClockOf, wallClockToInstant } from "../time/local.ts";
import { orgReader, scopeOf, visibleObject, visibleSource } from "../visibility/index.ts";
import { guessRegion, holidayRegion, holidaysOf } from "./holidays.ts";
import {
  type DayHours,
  type DayRule,
  type HoursModel,
  joined,
  type Span,
  type ThingHours,
  thingKey,
  thingOn,
  type Weekly,
} from "./hours.ts";

// biome-ignore lint/suspicious/noExplicitAny: extension views are not in the typed schema.
type AnyDb = Kysely<any>;

/** How far ahead special days and holidays are read: 12 months. */
export const DAYS_AHEAD = 365;
/** The most records that keep hours one answer names. */
export const THINGS_MAX = LIST_MAX_LIMIT;

export interface RecordRef {
  object: string;
  id: string;
}

/** A special day as stored. */
export interface SpecialDayRow {
  id: string;
  date: string;
  name: string;
  open: DayHours;
  staffed: DayHours;
  things: (RecordRef & { as: "usual" | "closed" })[];
  closures: RecordRef[];
}

/** A closure of a schedule, by its dates (inclusive). */
export interface ClosureRow extends RecordRef {
  /** The locations it names; empty: every one (ADR 2285). */
  at?: string[];
  name: string;
  from: string;
  until: string;
}

/** A day, or a run of days, that differs or may (a public holiday on its usual hours). */
export interface DayEntry {
  date: string;
  /** The last day: the same as `date` but for a closure of several days. */
  until: string;
  name: string;
  /** The name may be told to members and the public: never the reason typed on a closure. */
  publicName: string | null;
  holiday: boolean;
  open: DayHours;
  staffed: DayHours;
  things: SpecialDayRow["things"];
  /** The closures that stop its classes, or none. */
  closures: RecordRef[];
}

const USUAL: DayHours = { as: "usual", hours: [] };
const CLOSED: DayHours = { as: "closed", hours: [] };

const dayHours = (as: DayAs, hours: unknown): DayHours => ({
  as,
  hours: as === "hours" ? jsonColumnOr<Span[]>(hours, []) : [],
});

export interface StoredHours {
  open: Weekly | null;
  staffed: Weekly | null;
  region: string | null;
}

/** The weekly shapes and region a location has, as stored. */
export async function storedHours(ctx: HandlerContext, location: string): Promise<StoredHours> {
  const row = await ctx.db
    .selectFrom("core_location_hours")
    .select(["open", "staffed", "region"])
    .where("location_id", "=", location)
    .executeTakeFirst();
  return {
    open: row?.open == null ? null : jsonColumn<Weekly>(row.open),
    staffed: row?.staffed == null ? null : jsonColumn<Weekly>(row.staffed),
    region: row?.region ?? null,
  };
}

/** The region holidays are listed for: the one picked, else the one that is certain. */
export function regionOf(
  stored: StoredHours,
  country: string | null,
  address: string | null,
): string | null {
  return holidayRegion(stored.region)?.id ?? guessRegion(country, address);
}

/** A location's special days from `from` to `until`, in order. */
export async function specialDays(
  ctx: HandlerContext,
  location: string,
  from: string,
  until: string,
): Promise<SpecialDayRow[]> {
  const rows = await ctx.db
    .selectFrom("core_special_day")
    .selectAll()
    .where("location_id", "=", location)
    .where("day", ">=", from)
    .where("day", "<=", until)
    .orderBy("day")
    .execute();
  return rows.map((row) => ({
    id: row.id,
    date: row.day,
    name: row.name,
    open: dayHours(row.open_as, row.open_hours),
    staffed: dayHours(row.staffed_as, row.staffed_hours),
    things: jsonColumn<SpecialDayRow["things"]>(row.things),
    closures: jsonColumn<RecordRef[]>(row.closures),
  }));
}

/**
 * The closures of every schedule that touch `from`..`until` and shut `location`. Read for the whole organisation: a
 * customer is told a day is closed, never the closure's words (ADR 2053).
 */
export async function closuresBetween(
  ctx: HandlerContext,
  from: string,
  until: string,
  location: string,
): Promise<ClosureRow[]> {
  const out: ClosureRow[] = [];
  for (const closure of closureObjects()) {
    const column = (field: string) =>
      closure.object.fields.find((f) => f.name === field)?.column as string | undefined;
    const fromCol = column(closure.from);
    const untilCol = column(closure.until);
    const nameCol = closure.object.titleField ? column(closure.object.titleField) : undefined;
    if (!fromCol || !untilCol) continue;
    const atCol = closureAtColumn(closure.object, closure.at);
    const rows = (await (ctx.db as AnyDb)
      .selectFrom(visibleSource(orgReader(ctx.db), closure.object))
      .select([
        "id",
        `${fromCol} as from`,
        `${untilCol} as until`,
        ...(nameCol ? [`${nameCol} as name`] : []),
        ...(atCol ? [`${atCol} as at`] : []),
      ])
      .where(fromCol, "<=", until)
      .where(untilCol, ">=", from)
      .orderBy(fromCol)
      .orderBy("id")
      .execute()) as {
      id: string;
      from: string;
      until: string;
      name?: string | null;
      at?: unknown;
    }[];
    for (const row of rows) {
      if (row.until < row.from) continue;
      const at = closureAt(row.at);
      if (!shuts(at, location)) continue;
      out.push({
        object: closure.object.name,
        at,
        id: row.id,
        name: row.name || closure.object.label,
        from: row.from,
        until: row.until,
      });
    }
  }
  return out;
}

export const sameRef = (a: RecordRef, b: RecordRef) => a.object === b.object && a.id === b.id;

const covers = (closure: ClosureRow, date: string) => closure.from <= date && date <= closure.until;

/** Whether a special day still says its date's hours, given the closures there are now. */
export function stands(row: SpecialDayRow, closures: readonly ClosureRow[]): boolean {
  const covering = closures.filter((c) => covers(c, row.date));
  return (
    row.closures.every((ref) => covering.some((c) => sameRef(c, ref))) &&
    covering.every((c) => row.closures.some((ref) => sameRef(c, ref)))
  );
}

/** The days that differ and the public holidays, from `from` to `until`, in order. */
export function dayEntries(
  rows: readonly SpecialDayRow[],
  closures: readonly ClosureRow[],
  region: string | null,
  from: string,
  until: string,
): DayEntry[] {
  const holidays = region ? holidaysOf(region, from, until) : [];
  const holidayName = (date: string) => holidays.find((h) => h.date === date)?.name ?? null;
  const entries: DayEntry[] = [];
  const said = new Set<string>();
  for (const row of rows) {
    if (!stands(row, closures)) continue;
    said.add(row.date);
    entries.push({
      date: row.date,
      until: row.date,
      name: row.name,
      publicName: row.name,
      holiday: holidayName(row.date) !== null,
      open: row.open,
      staffed: row.staffed,
      things: row.things,
      closures: row.closures,
    });
  }
  const closed = new Set<string>();
  for (const closure of closures) {
    // A closure of one day that a special day speaks for is that day.
    if (closure.from === closure.until && said.has(closure.from)) continue;
    const oneDay = closure.from === closure.until;
    // Set up first and closed on the timetable after: the day's own name is still what people read.
    const own = oneDay
      ? rows.find((r) => r.date === closure.from && !r.closures.length)
      : undefined;
    const single = own?.name ?? (oneDay ? holidayName(closure.from) : null);
    for (let d = closure.from < from ? from : closure.from; d <= closure.until && d <= until; ) {
      closed.add(d);
      d = addDaysToDate(d, 1);
    }
    entries.push({
      date: closure.from,
      until: closure.until,
      name: own?.name ?? closure.name,
      publicName: single,
      holiday: oneDay && holidayName(closure.from) !== null,
      open: CLOSED,
      staffed: CLOSED,
      things: own?.things ?? [],
      closures: [{ object: closure.object, id: closure.id }],
    });
  }
  for (const holiday of holidays) {
    if (said.has(holiday.date) || closed.has(holiday.date)) continue;
    entries.push({
      date: holiday.date,
      until: holiday.date,
      name: holiday.name,
      publicName: holiday.name,
      holiday: true,
      open: USUAL,
      staffed: USUAL,
      things: [],
      closures: [],
    });
  }
  return entries.sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));
}

/** Whether a day's hours are the usual ones and its classes run. */
export const isUsual = (entry: DayEntry) =>
  entry.open.as === "usual" &&
  entry.staffed.as === "usual" &&
  !entry.things.length &&
  !entry.closures.length;

/** The model the engine reads, with each date a day entry changes. */
export function modelOf(
  zone: string,
  stored: StoredHours,
  entries: readonly DayEntry[],
  from: string,
  until: string,
): HoursModel {
  const days = new Map<string, DayRule>();
  // A closure of several days first, so a special day inside it says its own date.
  const longest = [...entries].sort((a, b) => Number(b.until > b.date) - Number(a.until > a.date));
  for (const entry of longest) {
    if (isUsual(entry)) continue;
    const rule: DayRule = {
      open: entry.open,
      staffed: entry.staffed,
      things: new Map(entry.things.map((t) => [thingKey(t.object, t.id), t.as])),
    };
    for (let d = entry.date < from ? from : entry.date; d <= entry.until && d <= until; ) {
      days.set(d, rule);
      d = addDaysToDate(d, 1);
    }
  }
  return { zone, open: stored.open, staffed: stored.staffed, days };
}

/** A record that keeps hours, as one answer names it. */
export interface Thing extends RecordRef {
  name: string;
  /** Its object's word for one and for many. */
  label: string;
  plural: string;
  hours: ThingHours;
}

/** Every object whose records keep hours. */
export const hoursObjects = (): ObjectDefinition[] =>
  listObjects().filter((o) => o.keepsHours !== undefined);

/**
 * The records that keep hours at a location, as the caller may read them: an outsider is told of
 * a room only when its object opens its name and its hours to them. A record that says no
 * location is at the main one.
 */
export async function thingsAt(ctx: HandlerContext, location: string): Promise<Thing[]> {
  const out: Thing[] = [];
  for (const object of hoursObjects()) {
    const field = object.keepsHours?.field;
    if (!field || !object.titleField) continue;
    if (scopeOf(ctx.principal, object).kind === "none") continue;
    const readable = visibleObject(ctx, object).fields.map((f) => f.name);
    if (!readable.includes(field) || !readable.includes(object.titleField)) continue;
    if (!object.located && location !== MAIN_LOCATION_ID) continue;
    const page = await ctx.records.list(object.name, {
      sort: { field: object.titleField, direction: "asc" },
      limit: THINGS_MAX - out.length,
    });
    if (!page.items.length) continue;
    const ids = page.items.map((r) => r.id);
    const elsewhere = await notAt(ctx, object, ids, location);
    const own = new Map(
      (
        await ctx.db
          .selectFrom("core_own_hours")
          .select(["record_id", "hours"])
          .where("object_type", "=", object.name)
          .where("record_id", "in", jsonList(ids))
          .execute()
      ).map((r) => [r.record_id, jsonColumn<Weekly>(r.hours)]),
    );
    for (const record of page.items) {
      if (elsewhere.has(record.id)) continue;
      const key = thingKey(object.name, record.id);
      const as = record.values[field];
      out.push({
        object: object.name,
        id: record.id,
        name: String(record.values[object.titleField] ?? ""),
        label: object.label,
        plural: object.plural ?? object.label,
        hours:
          as === "own"
            ? { as, key, own: own.get(record.id) ?? null }
            : { as: as === "staffed" ? "staffed" : "business", key },
      });
    }
    if (out.length >= THINGS_MAX) break;
  }
  return out;
}

/** Of a located object's records, those at another location. */
async function notAt(
  ctx: HandlerContext,
  object: ObjectDefinition,
  ids: readonly string[],
  location: string,
): Promise<Set<string>> {
  const path = object.located;
  const via = path?.viaObject ? getObject(path.viaObject) : undefined;
  const holder = path?.via ? via : object;
  const column = holder?.fields.find((f) => f.name === path?.field)?.column;
  const link = path?.via ? object.fields.find((f) => f.name === path.via)?.column : undefined;
  if (!path || !holder || !column || (path.via && !link)) return new Set();
  const reader = orgReader(ctx.db);
  const rows = (await (path.via && link
    ? (ctx.db as AnyDb)
        .selectFrom(visibleSource(reader, object, "t"))
        .innerJoin(visibleSource(reader, holder, "h"), "h.id", `t.${link}`)
        .select(["t.id as id", `h.${column} as location`])
        .where("t.id", "in", jsonList(ids))
        .execute()
    : (ctx.db as AnyDb)
        .selectFrom(visibleSource(reader, object))
        .select(["id", `${column} as location`])
        .where("id", "in", jsonList(ids))
        .execute())) as { id: string; location: string | null }[];
  return new Set(
    rows.filter((r) => (r.location ?? MAIN_LOCATION_ID) !== location).map((r) => r.id),
  );
}

/**
 * When one record that keeps hours is open, for the stretches that start from `from` to `until`
 * (local dates of its location), joined and in order; null: nobody has said, so nothing is refused
 * for being outside its hours. Read for the whole organisation: what is offered inside it is the
 * caller's to be told (ADR 2181).
 */
export async function openRangesOf(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
  from: string,
  until: string,
): Promise<{ zone: string; ranges: Range[] | null }> {
  const field = object.keepsHours?.field;
  const column = object.fields.find((f) => f.name === field)?.column;
  const place = await ctx.db
    .selectFrom("core_location")
    .select(["id", "timezone", "address"])
    .where("id", "=", await locationOf(ctx, object, id))
    .executeTakeFirst();
  const settings = await loadGeneralSettings(ctx.db);
  if (!place) return { zone: settings.timezone, ranges: null };
  const zone = place.timezone;
  // The day before too: a stretch that began then may still run.
  const first = addDaysToDate(from, -1);
  const [stored, rows, closures, row, own] = await Promise.all([
    storedHours(ctx, place.id),
    specialDays(ctx, place.id, first, until),
    closuresBetween(ctx, first, until, place.id),
    column
      ? (ctx.db as AnyDb)
          .selectFrom(visibleSource(orgReader(ctx.db), object))
          .select(`${column} as as`)
          .where("id", "=", id)
          .executeTakeFirst()
      : undefined,
    ctx.db
      .selectFrom("core_own_hours")
      .select("hours")
      .where("object_type", "=", object.name)
      .where("record_id", "=", id)
      .executeTakeFirst(),
  ]);
  const region = regionOf(stored, settings.country, place.address);
  const entries = dayEntries(rows, closures, region, first, until);
  const model = modelOf(zone, stored, entries, first, until);
  const key = thingKey(object.name, id);
  const as = (row as { as?: unknown } | undefined)?.as;
  const thing: ThingHours =
    as === "own"
      ? { as, key, own: own ? jsonColumn<Weekly>(own.hours) : null }
      : { as: as === "staffed" ? "staffed" : "business", key };
  const ranges: Range[] = [];
  let said = false;
  for (let date = first; date <= until; date = addDaysToDate(date, 1)) {
    const on = thingOn(model, thing, date);
    if (on === null) {
      // Nobody has said when it is open on this date: all of it, but for a day that is closed.
      const start = wallClockToInstant(wallClockOf(date, 0), zone) / 1000;
      const end = wallClockToInstant(wallClockOf(addDaysToDate(date, 1), 0), zone) / 1000;
      ranges.push({ starts: start, ends: end });
      continue;
    }
    said = true;
    ranges.push(...on);
  }
  return { zone, ranges: said ? joined(ranges) : null };
}

/** Where a record is: its object's `located`, or the main location when it says none. */
async function locationOf(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
): Promise<string> {
  if (!object.located) return MAIN_LOCATION_ID;
  const { rows } = await sql<{ id: string }>`SELECT id FROM core_location ORDER BY id`.execute(
    ctx.db,
  );
  for (const row of rows) {
    if (!(await notAt(ctx, object, [id], row.id)).has(id)) return row.id;
  }
  return MAIN_LOCATION_ID;
}

/** A location, as its hours are read for it. */
export interface Place {
  id: string;
  name: string;
  timezone: string;
  address: string | null;
}

/** Everything one location's answers are read from, from the day before `at` (ms). */
export async function hoursOf(ctx: HandlerContext, place: Place, at: number) {
  const today = localParts(at, place.timezone).date;
  // The day before too: a stretch that began then may still run.
  const from = addDaysToDate(today, -1);
  const until = addDaysToDate(today, DAYS_AHEAD);
  const stored = await storedHours(ctx, place.id);
  const { country } = await loadGeneralSettings(ctx.db);
  const region = regionOf(stored, country, place.address);
  const rows = await specialDays(ctx, place.id, from, until);
  const closures = await closuresBetween(ctx, from, until, place.id);
  const entries = dayEntries(rows, closures, region, from, until);
  const model = modelOf(place.timezone, stored, entries, from, until);
  return { today, stored, region, rows, closures, entries, model };
}

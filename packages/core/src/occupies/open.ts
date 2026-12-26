// A thing customers book by time (`occupies.open`, stage 158, ADRs 2180 and 2181): the times a room
// is free, worked out at read time and never stored, and the check on what a customer writes.
//
// A start time is free when the room's hours cover the whole of it (its location's, or its own, with
// special days and closed days), nothing that takes the whole room touches it, margins included,
// and there is room for the people coming at every moment of it. Start times sit on the room's step
// counted from local midnight. For a customer it is also inside the days they may book ahead. Each
// is answered with the first of the room's limits the person would pass by taking it, so a screen
// can say "you've booked the sauna today" instead of showing an empty day.
//
// Staff are told and not bound: they book a room early, late or a third time in a day when they
// say so. How many people fit binds everyone. The database still decides a race: the claims'
// triggers (migration 2380) and the limits' guard refuse whichever batch commits second.
import { CompiledQuery, type Kysely, sql } from "kysely";
import { spenderOf } from "../allowance/records.ts";
import { addDaysToDate } from "../automations/cron.ts";
import { ConflictError, NotFoundError, ValidationError } from "../errors.ts";
import { objectTableOf } from "../extensions/schema.ts";
import { getObject } from "../fields/index.ts";
import type {
  ObjectDefinition,
  OccupiesDefinition,
  OccupiesOpenDefinition,
} from "../fields/types.ts";
import { openRangesOf } from "../opening/load.ts";
import type { HandlerContext } from "../operation.ts";
import type { Mover } from "../records/transitions.ts";
import {
  blocked,
  covered,
  DEFAULT_STEP_MINUTES,
  FREE_MAX_DAYS,
  grid,
  merged,
} from "../staffing/free.ts";
import type { Range } from "../staffing/hours.ts";
import { epochSeconds, literal } from "../staffing/sql.ts";
import {
  instantSeconds,
  isoWeekday,
  localParts,
  wallClockOf,
  wallClockToInstant,
} from "../time/local.ts";
import { orgReader, visibleSource } from "../visibility/index.ts";
import { marginOf } from "./index.ts";

// biome-ignore lint/suspicious/noExplicitAny: x_* tables are not in CoreDatabase; names come from the registry.
type AnyDb = Kysely<any>;

/** The limits a person may pass by taking a time, in the order they are judged. */
export const THING_LIMITS = ["overlap", "in_row", "in_day", "in_week"] as const;
export type ThingLimit = (typeof THING_LIMITS)[number];

/** Another of the person's records of the same kind. */
interface Own {
  id: string;
  thing: string;
  starts: number;
  ends: number;
}

/** What the thing says about being booked by time. */
export interface ThingRules {
  open: boolean;
  /** Seconds between start times, and those kept free before and after each. */
  step: number;
  before: number;
  after: number;
  /** The most people it fits, or null for no limit; and whether they share it. */
  most: number | null;
  shared: boolean;
  ahead: number | null;
  inDay: number | null;
  inWeek: number | null;
  inRow: boolean;
}

export interface ThingTime {
  starts: number;
  ends: number;
  /** Places left when it is taken by the place; null when it is taken whole. */
  left: number | null;
  /** The first of the thing's limits this would take the person past, or null. */
  passes: ThingLimit | null;
}

export interface ThingTimesQuery {
  object: ObjectDefinition;
  thing: string;
  /** How long, in seconds. */
  seconds: number;
  /** Start times from `from` (inclusive) to `to` (exclusive), unix seconds. */
  from: number;
  to: number;
  people?: number | undefined;
  person?: string | null | undefined;
  /** The record being moved: neither its time nor its count is in its own way. */
  exclude?: string | null | undefined;
  /** Keep to the days ahead a customer may book. */
  customerRules: boolean;
  /** Stop at this many. */
  most?: number | undefined;
}

const text = (value: unknown) => (typeof value === "string" && value !== "" ? value : null);
const columnOf = (object: ObjectDefinition | undefined, field: string | undefined) =>
  field ? object?.fields.find((f) => f.name === field)?.column : undefined;
/** A whole number from 1, or null (empty: no limit). */
const count = (value: unknown): number | null => {
  const n = value === null || value === undefined || value === "" ? Number.NaN : Number(value);
  return Number.isFinite(n) && n >= 1 ? Math.trunc(n) : null;
};
const isOn = (value: unknown) => value === true;

/** The declaration, for an object whose things customers book by time. */
export function openThings(
  object: ObjectDefinition | undefined,
): { def: OccupiesDefinition; open: OccupiesOpenDefinition } | null {
  const def = object?.occupies;
  return def?.open ? { def, open: def.open } : null;
}

/** The thing's own numbers, read for the whole organisation. Null when there is no such thing. */
export async function thingRules(
  ctx: HandlerContext,
  object: ObjectDefinition,
  thing: string,
): Promise<ThingRules | null> {
  const declared = openThings(object);
  const target = getObject(object.occupies?.thingObject ?? "");
  if (!declared || !target) return null;
  const { def, open } = declared;
  const wanted: Record<string, string | undefined> = {
    when: open.when,
    step: open.step,
    ahead: open.ahead,
    in_day: open.inDay,
    in_week: open.inWeek,
    in_row: open.inRow,
    most: def.people?.most,
    shared: def.people?.shared,
  };
  const row = (await (ctx.db as AnyDb)
    .selectFrom(visibleSource(orgReader(ctx.db), target))
    .select([
      "id",
      ...Object.entries(wanted).flatMap(([as, field]) => {
        const column = columnOf(target, field);
        return column ? [`${column} as ${as}`] : [];
      }),
    ])
    .where("id", "=", thing)
    .executeTakeFirst()) as Record<string, unknown> | undefined;
  if (!row) return null;
  const step = count(row.step);
  const values = { [def.thing]: thing };
  return {
    open: isOn(row.when),
    step: (step !== null && step >= 5 && step <= 1440 ? step : DEFAULT_STEP_MINUTES) * 60,
    before: await marginOf(ctx, def.before, values),
    after: await marginOf(ctx, def.after, values),
    most: count(row.most),
    shared: isOn(row.shared),
    ahead: row.ahead === null || row.ahead === undefined ? null : Math.max(0, Number(row.ahead)),
    inDay: count(row.in_day),
    inWeek: count(row.in_week),
    inRow: open.inRow === undefined || isOn(row.in_row),
  };
}

/** The seconds one of the thing's lengths lasts; null when it is not one of its own. */
export async function lengthOfThing(
  ctx: HandlerContext,
  object: ObjectDefinition,
  thing: string,
  length: string,
): Promise<number | null> {
  const open = object.occupies?.open;
  const lengths = open ? getObject(open.length.object) : undefined;
  const minutes = columnOf(lengths, open?.length.field);
  const of = columnOf(lengths, open?.length.of);
  if (!lengths || !minutes || !of) return null;
  const row = (await (ctx.db as AnyDb)
    .selectFrom(visibleSource(orgReader(ctx.db), lengths))
    .select(`${minutes} as minutes`)
    .where("id", "=", length)
    .where(of, "=", thing)
    .executeTakeFirst()) as { minutes: unknown } | undefined;
  const n = count(row?.minutes);
  return n === null ? null : n * 60;
}

/** Where the object keeps whose a record is, what it takes and when, as SQL over its own table. */
function columnsOf(object: ObjectDefinition) {
  const declared = openThings(object);
  const table = objectTableOf(object.name);
  if (!declared || !table) return null;
  const { def, open } = declared;
  const person = columnOf(object, open.person);
  const thing = columnOf(object, def.thing);
  const starts = columnOf(object, def.starts);
  const ends = columnOf(object, def.ends);
  const state = columnOf(object, object.states?.field);
  if (!person || !thing || !starts || !ends || !state) return null;
  return {
    table,
    person,
    thing,
    starts: epochSeconds(starts),
    ends: epochSeconds(ends),
    live: `${state} IN (${def.live.map(literal).join(", ")})`,
  };
}

/** The most of one person's records read to say which limit they pass; the guard counts them all. */
const OWN_MAX = 500;

async function ownOf(
  ctx: HandlerContext,
  object: ObjectDefinition,
  person: string,
  range: { from: number; to: number },
  except: readonly string[],
): Promise<Own[]> {
  const t = columnsOf(object);
  if (!t) return [];
  const { rows } = await ctx.db.executeQuery<{
    id: string;
    thing: string;
    starts: number | string;
    ends: number | string;
  }>(
    CompiledQuery.raw(
      `SELECT id, ${t.thing} AS thing, ${t.starts} AS starts, ${t.ends} AS ends FROM ${t.table} ` +
        `WHERE ${t.person} = ? AND deleted_at IS NULL AND ${t.live} AND ${t.ends} >= ? AND ${t.starts} <= ? ` +
        `ORDER BY ${t.starts}, id LIMIT ${OWN_MAX}`,
      [person, range.from, range.to],
    ),
  );
  return rows
    .filter((r) => !except.includes(r.id))
    .map((r) => ({ ...r, starts: Number(r.starts), ends: Number(r.ends) }));
}

const midnight = (date: string, zone: string) =>
  wallClockToInstant(wallClockOf(date, 0), zone) / 1000;

/** The local day and the week from Monday that hold an instant, in unix seconds. */
function spansAt(starts: number, zone: string): { day: Range; week: Range } {
  const { date } = localParts(starts * 1000, zone);
  const monday = addDaysToDate(date, 1 - isoWeekday(date));
  return {
    day: { starts: midnight(date, zone), ends: midnight(addDaysToDate(date, 1), zone) },
    week: { starts: midnight(monday, zone), ends: midnight(addDaysToDate(monday, 7), zone) },
  };
}

/** The first of the thing's limits a booking of `starts`..`ends` would take the person past. */
function limitPassed(
  own: readonly Own[],
  rules: ThingRules,
  thing: string,
  at: Range,
  spans: { day: Range; week: Range },
): { rule: ThingLimit; most: number; other: Own | null } | null {
  const over = own.find((o) => o.starts < at.ends && o.ends > at.starts);
  if (over) return { rule: "overlap", most: 1, other: over };
  const here = own.filter((o) => o.thing === thing);
  if (!rules.inRow) {
    const next = here.find(
      (o) => o.starts - at.ends <= rules.after && at.starts - o.ends <= rules.after,
    );
    if (next) return { rule: "in_row", most: 1, other: next };
  }
  const within = (span: Range) =>
    here.filter((o) => o.starts >= span.starts && o.starts < span.ends).length;
  if (rules.inDay !== null && within(spans.day) >= rules.inDay) {
    return { rule: "in_day", most: rules.inDay, other: null };
  }
  if (rules.inWeek !== null && within(spans.week) >= rules.inWeek) {
    return { rule: "in_week", most: rules.inWeek, other: null };
  }
  return null;
}

/** The last instant a customer may book a start at: the end of the last day ahead. */
function aheadUntil(rules: ThingRules, now: number, zone: string): number {
  if (rules.ahead === null) return Number.POSITIVE_INFINITY;
  const today = localParts(now * 1000, zone).date;
  return midnight(addDaysToDate(today, Math.trunc(rules.ahead) + 1), zone);
}

/** The free start times of one thing (see the top of this file). Reads only. */
export async function freeThingTimes(
  ctx: HandlerContext,
  query: ThingTimesQuery,
): Promise<{ zone: string; times: ThingTime[] }> {
  const { object, thing, seconds } = query;
  const def = object.occupies;
  const target = getObject(def?.thingObject ?? "");
  const rules = await thingRules(ctx, object, thing);
  if (!def || !target || !rules) throw new NotFoundError(def?.thingObject ?? object.name, thing);
  const now = Math.floor(Date.parse(ctx.now) / 1000);
  // Never a time that has started.
  const from = Math.max(query.from, now + 1);
  let to = Math.min(query.to, query.from + FREE_MAX_DAYS * 86_400);
  // The room's hours, on its location's clock: read once over every day a start here can touch.
  const dates = (zone: string) => ({
    first: localParts(from * 1000, zone).date,
    last: localParts((to + seconds) * 1000, zone).date,
  });
  const wide = dates("UTC");
  const { zone, ranges } = await openRangesOf(
    ctx,
    target,
    thing,
    addDaysToDate(wide.first, -1),
    addDaysToDate(wide.last, 1),
  );
  if (query.customerRules) to = Math.min(to, aheadUntil(rules, now, zone));
  const people = Math.max(1, Math.trunc(query.people ?? 1));
  if (!(to > from) || !(seconds > 0) || (rules.most !== null && people > rules.most)) {
    return { zone, times: [] };
  }

  const lo = from - rules.before;
  const hi = to + seconds + rules.after;
  const mine = query.exclude
    ? sql`AND NOT (object_type = ${object.name} AND record_id = ${query.exclude})`
    : sql``;
  const [whole, shares, own] = await Promise.all([
    sql<{ starts: number; ends: number }>`SELECT starts, ends FROM core_thing_time
      WHERE thing_object = ${target.name} AND thing_record = ${thing}
        AND starts < ${hi} AND ends > ${lo} ${mine}`.execute(ctx.db),
    sql<{ starts: number; ends: number; people: number }>`
      SELECT starts, ends, people FROM core_thing_share
      WHERE thing_object = ${target.name} AND thing_record = ${thing}
        AND ends > ${lo} AND starts < ${hi} ${mine}`.execute(ctx.db),
    query.person
      ? ownOf(
          ctx,
          object,
          query.person,
          { from: from - 8 * 86_400, to: to + seconds + 8 * 86_400 },
          query.exclude ? [query.exclude] : [],
        )
      : [],
  ]);
  const claims = (rows: readonly { starts: number; ends: number }[]) =>
    rows.map((r) => ({
      starts: Number(r.starts) - seconds - rules.after,
      ends: Number(r.ends) + rules.before,
    }));
  const taken = merged(claims(rules.shared ? whole.rows : [...whole.rows, ...shares.rows]));
  const there = shares.rows.map((r) => ({
    starts: Number(r.starts),
    ends: Number(r.ends),
    people: Number(r.people),
  }));
  /** The most people there at any moment of `at`. */
  const peak = (at: Range) => {
    const during = there.filter((s) => s.starts < at.ends && s.ends > at.starts);
    const moments = [at.starts, ...during.map((s) => s.starts).filter((s) => s > at.starts)];
    return Math.max(
      ...moments.map((m) =>
        during.reduce((sum, s) => sum + (s.starts <= m && s.ends > m ? s.people : 0), 0),
      ),
    );
  };

  const times: ThingTime[] = [];
  for (const starts of grid(from, to, rules.step, zone)) {
    if (query.most !== undefined && times.length >= query.most) break;
    if (ranges && !covered(ranges, starts, seconds)) continue;
    if (blocked(taken, starts)) continue;
    const ends = starts + seconds;
    let left: number | null = null;
    if (rules.shared && rules.most !== null) {
      left = rules.most - peak({ starts: starts - rules.before, ends: ends + rules.after });
      if (left < people) continue;
    }
    const passed = own.length
      ? limitPassed(own, rules, thing, { starts, ends }, spansAt(starts, zone))
      : null;
    times.push({ starts, ends, left, passes: passed?.rule ?? null });
  }
  return { zone, times };
}

// --- The check on a write ------------------------------------------------------------------------

const live = (object: ObjectDefinition, values: Record<string, unknown> | null) => {
  const state = values && object.states ? text(values[object.states.field]) : null;
  return state !== null && (object.occupies?.live.includes(state) ?? false);
};

/** What a limit's refusal says when nothing nearer the person words it. */
function limitWords(object: ObjectDefinition, rule: ThingLimit, most: number, name: string) {
  switch (rule) {
    case "overlap":
      return `They have another ${object.label.toLowerCase()} at the same time.`;
    case "in_row":
      return `They have ${name} right before or after, and two in a row are not allowed.`;
    case "in_day":
      return `The most of ${name} in a day is ${most}, and they have that many.`;
    default:
      return `The most of ${name} in a week is ${most}, and they have that many.`;
  }
}

/**
 * Judges a write of a record that takes a thing customers book by time (ADRs 2180 and 2181), when
 * it is made or comes to take it, or what it takes, when, for whom or how many come changes.
 *
 * - For everyone: no more people than the thing fits (`too_many_people`).
 * - For a customer: the thing is open to them, it lasts one of the thing's lengths (a record moved
 *   from another keeps that one's), it starts at a free time (`not_free_time`), no further ahead
 *   than they may book (`too_far_ahead`), and none of the thing's limits is passed (`limit_…`),
 *   each held again in this batch.
 */
export async function assertThingBookable(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
  before: Record<string, unknown> | null,
  after: Record<string, unknown>,
  by: Mover,
): Promise<void> {
  const def = object.occupies;
  if (!def || (!def.people && !def.open) || by === "host" || !live(object, after)) return;
  const fields = [
    def.thing,
    def.starts,
    def.ends,
    def.people?.field,
    def.open?.person,
    def.open?.length.by,
  ].filter((f): f is string => f !== undefined);
  const same = (f: string) => String(before?.[f] ?? "") === String(after[f] ?? "");
  if (before && live(object, before) && fields.every(same)) return;
  const thing = text(after[def.thing]);
  const starts = instantSeconds(after[def.starts]);
  const ends = instantSeconds(after[def.ends]);
  const target = getObject(def.thingObject);
  if (!thing || !target || starts === null || ends === null) return;
  const rules = await thingRules(ctx, object, thing);
  if (!rules) return;
  const people = def.people ? Math.trunc(Number(after[def.people.field] ?? 1)) : 1;
  if (def.people && !(people >= 1)) {
    throw new ValidationError("At least one person comes", { field: def.people.field });
  }
  if (def.people && rules.most !== null && people > rules.most) {
    throw new ValidationError(`It fits ${rules.most}, so nothing was changed.`, {
      rule: "too_many_people",
      most: rules.most,
      field: def.people.field,
    });
  }
  const { open } = def;
  if (by !== "customer" || !open) return;
  if (!rules.open) throw new NotFoundError(target.name, thing);

  const from = text(after[spenderOf(object)?.movedFrom?.field ?? ""]);
  const lasts = await lastsAsBooked(ctx, object, thing, after, from);
  if (lasts === null || ends - starts !== lasts) {
    throw new ValidationError("Choose one of the lengths it is booked for.", {
      rule: "not_free_time",
      field: open.length.by,
    });
  }
  const person = text(after[open.person]);
  const except = [id, ...(from ? [from] : [])];
  const query: ThingTimesQuery = {
    object,
    thing,
    seconds: lasts,
    from: starts,
    to: starts + 1,
    people,
    person,
    exclude: from ?? id,
    customerRules: false,
  };
  const { zone, times } = await freeThingTimes(ctx, query);
  const now = Math.floor(Date.parse(ctx.now) / 1000);
  if (starts >= aheadUntil(rules, now, zone)) {
    throw new ConflictError(
      `It can be booked up to ${rules.ahead} ${rules.ahead === 1 ? "day" : "days"} ahead.`,
      { rule: "too_far_ahead", ahead: rules.ahead },
    );
  }
  if (times[0]?.starts !== starts) {
    throw new ConflictError("That time is not free. Nothing was changed: choose another.", {
      rule: "not_free_time",
    });
  }
  if (!person) return;
  const spans = spansAt(starts, zone);
  const own = await ownOf(
    ctx,
    object,
    person,
    {
      from: Math.min(spans.week.starts, starts - rules.after),
      to: Math.max(spans.week.ends, ends + rules.after),
    },
    except,
  );
  const passed = limitPassed(own, rules, thing, { starts, ends }, spans);
  if (passed) {
    const name = text(await nameOf(ctx, target, thing)) ?? target.label.toLowerCase();
    throw new ConflictError(limitWords(object, passed.rule, passed.most, name), {
      rule: `limit_${passed.rule}`,
      object: object.name,
      most: passed.most,
      ...(passed.other
        ? {
            other: {
              id: passed.other.id,
              title: await nameOf(ctx, target, passed.other.thing),
              startsAt: new Date(passed.other.starts * 1000).toISOString(),
              endsAt: new Date(passed.other.ends * 1000).toISOString(),
            },
          }
        : {}),
    });
  }
  if (!ctx.simulation) {
    ctx.write(...guards(object, { id, person, thing, starts, ends, except }, rules, spans));
  }
}

/** How long the record lasts, in seconds: its length's minutes, or the moved record's own. */
async function lastsAsBooked(
  ctx: HandlerContext,
  object: ObjectDefinition,
  thing: string,
  after: Record<string, unknown>,
  from: string | null,
): Promise<number | null> {
  const def = object.occupies as OccupiesDefinition;
  const open = def.open as OccupiesOpenDefinition;
  const chosen = text(after[open.length.by]);
  if (from) {
    const t = columnsOf(object);
    const { rows } = t
      ? await ctx.db.executeQuery<{ lasts: number | string }>(
          CompiledQuery.raw(
            `SELECT ${t.ends} - ${t.starts} AS lasts FROM ${t.table} WHERE id = ? AND ${t.thing} = ? AND ${t.person} = ? AND deleted_at IS NULL`,
            [from, thing, text(after[open.person])],
          ),
        )
      : { rows: [] };
    if (rows[0]) return Number(rows[0].lasts);
  }
  return chosen ? lengthOfThing(ctx, object, thing, chosen) : null;
}

async function nameOf(
  ctx: HandlerContext,
  target: ObjectDefinition,
  id: string,
): Promise<string | null> {
  const column = columnOf(target, target.titleField);
  if (!column) return null;
  const row = (await (ctx.db as AnyDb)
    .selectFrom(visibleSource(orgReader(ctx.db), target))
    .select(`${column} as name`)
    .where("id", "=", id)
    .executeTakeFirst()) as { name: string | null } | undefined;
  return row?.name ?? null;
}

/** Each limit counted again once the batch runs (migrations 2330 and 2380). */
function guards(
  object: ObjectDefinition,
  write: {
    id: string;
    person: string;
    thing: string;
    starts: number;
    ends: number;
    except: readonly string[];
  },
  rules: ThingRules,
  spans: { day: Range; week: Range },
): CompiledQuery[] {
  const t = columnsOf(object);
  if (!t) return [];
  const guard = (rule: ThingLimit, most: number, where: string, values: readonly unknown[]) =>
    CompiledQuery.raw(
      `INSERT INTO core_limit_guard (object_type, record_id, rule, most, others) SELECT ?, ?, ?, ?, count(*) FROM ${t.table} ` +
        `WHERE ${t.person} = ? AND deleted_at IS NULL AND ${t.live} ` +
        `AND id NOT IN (${write.except.map(() => "?").join(", ")}) AND ${where}`,
      [object.name, write.id, rule, most, write.person, ...write.except, ...values],
    );
  const out = [
    guard("overlap", 1, `${t.starts} < ? AND ${t.ends} > ?`, [write.ends, write.starts]),
  ];
  if (!rules.inRow) {
    out.push(
      guard("in_row", 1, `${t.thing} = ? AND ${t.starts} <= ? AND ${t.ends} >= ?`, [
        write.thing,
        write.ends + rules.after,
        write.starts - rules.after,
      ]),
    );
  }
  for (const [rule, most, span] of [
    ["in_day", rules.inDay, spans.day],
    ["in_week", rules.inWeek, spans.week],
  ] as const) {
    if (most === null) continue;
    out.push(
      guard(rule, most, `${t.thing} = ? AND ${t.starts} >= ? AND ${t.starts} < ?`, [
        write.thing,
        span.starts,
        span.ends,
      ]),
    );
  }
  return out;
}

/** What staff are told a booking passes before they go on (ADR 2181): it binds them to nothing. */
export async function thingPasses(
  ctx: HandlerContext,
  query: Omit<ThingTimesQuery, "to" | "customerRules" | "most">,
): Promise<{ hours: boolean; far: boolean; limit: ThingLimit | null }> {
  const { object, thing, seconds, from: starts } = query;
  const target = getObject(object.occupies?.thingObject ?? "");
  const rules = await thingRules(ctx, object, thing);
  if (!target || !rules) throw new NotFoundError(target?.name ?? object.name, thing);
  const ends = starts + seconds;
  const { zone, ranges } = await openRangesOf(
    ctx,
    target,
    thing,
    addDaysToDate(localParts(starts * 1000, "UTC").date, -2),
    addDaysToDate(localParts(ends * 1000, "UTC").date, 1),
  );
  const own = query.person
    ? await ownOf(
        ctx,
        object,
        query.person,
        { from: starts - 8 * 86_400, to: ends + 8 * 86_400 },
        query.exclude ? [query.exclude] : [],
      )
    : [];
  const now = Math.floor(Date.parse(ctx.now) / 1000);
  return {
    hours: ranges !== null && !covered(ranges, starts, seconds),
    far: starts >= aheadUntil(rules, now, zone),
    limit: limitPassed(own, rules, thing, { starts, ends }, spansAt(starts, zone))?.rule ?? null,
  };
}

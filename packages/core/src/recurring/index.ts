// The `recurring` behaviour (stage 31, ADR 0500): a series (a record of an object that declares
// `recurring`) keeps a rule in local wall-clock time (weekly, or every N weeks, months or years:
// ADR 0860), and the host makes the dated records it generates (classes) ahead, up to the series'
// horizon.
//
// - **Generation** is the minute cron's (`runRecurringDue` → `recurring.generate`, as the host):
//   a series is due when it was written (its write sets it due now) and once a day after local
//   midnight in its zone. Each record made is keyed on the series and its local date
//   (core_recurrence_occurrence's primary key) in the batch that creates it, so a re-run, or two
//   runs at once, cannot make a date twice: the second batch fails whole.
// - **Local time is the rule.** 06:00 is 06:00 on both sides of a clock change: the instant moves,
//   the wall clock does not. A time in a change's gap moves forward by the gap; a time that
//   happens twice is the first (time/local.ts). Each record stores its instant and its zone.
// - **Exceptions** (ADR 0620, amending 0500). A copied field changed by someone other than the
//   host (a coach swapped on one class) is that record's own (core_recurrence_exception, with who
//   and when): the series never writes it again and still writes the rest. A record whose time,
//   zone or state was changed by hand is detached whole and never written by the series again;
//   one cancelled stays cancelled, and one deleted is not made again (its date's key is kept).
//   `recurring.follow` makes a field, or a record detached whole, follow the series again.
// - **Changing a series** applies at once, in the write's batch, to its future records not
//   detached whole, field by field (never a field a record keeps as its own): copied fields (places never below what is claimed), times, and dates no longer in
//   the rule (removed, or cancelled when places are claimed on them). Moving or cancelling records
//   with claimed places needs `recurring.change` with the count confirmed. **Ending** it (its
//   `ended` states) does the same for every future record, edited or not.
// - **Closures** (records of the declared closure object): nothing is made on their dates, and
//   the future records already made in them are cancelled (a host move into `cancel`).

import {
  RECURRING_EVERY_MAX,
  RECURRING_HORIZON_MAX,
  RECURRING_UNITS,
  type RecurringUnit,
  WEEKDAYS,
} from "@composable-os/sdk";
import { sql } from "kysely";
import { sameJson } from "../ai/sorted-json.ts";
import { addDaysToDate } from "../automations/cron.ts";
import { keptBack } from "../capacity/keeps.ts";
import { ConflictError, NotFoundError, ValidationError } from "../errors.ts";
import { getObject, listObjects } from "../fields/index.ts";
import type { ObjectDefinition, RecurringDefinition } from "../fields/types.ts";
import { LIST_MAX_LIMIT } from "../list.ts";
import { closureAt, closureAtColumn, shuts } from "../locations/closures.ts";
import { atClosedLocation, defaultZoneOf, locationOfRecord } from "../locations/index.ts";
import { largestAt } from "../locations/values.ts";
import { thingNotApplied, thingsTaken, withoutThings } from "../occupies/index.ts";
import type { HandlerContext } from "../operation.ts";
import { viewColumnOf } from "../records/columns.ts";
import { followersOn } from "../records/follows.ts";
import type { Mover } from "../records/transitions.ts";
import { extensionSettingValues } from "../records/windows.ts";
import type { MarkSource } from "../routine-mail/marks.ts";
import { loadGeneralSettings } from "../settings.ts";
import {
  alsoNotApplied,
  assertPlansStaffFree,
  certificateNotApplied,
  generationClash,
  generationGaps,
  patternNotApplied,
  personDeactivated,
  personWithoutAccount,
} from "../staffing/index.ts";
import { assertMayRoster } from "../staffing/rosterers.ts";
import {
  isoWeekday,
  localParts,
  parseLocalDate,
  parseLocalTime,
  wallClockOf,
  wallClockToInstant,
} from "../time/local.ts";
import { visibleSource } from "../visibility/index.ts";
import {
  armSeriesStatement,
  batchOf,
  clearExceptionStatement,
  clearExceptionsStatement,
  guardAndBumpOccurrence,
  guardAndBumpSeriesOccurrences,
  guardSeries,
  guardStatement,
  markEditedStatement,
  noteException,
  noteSeriesBump,
  occurrenceStatement,
  reattachStatement,
  recordKey,
  setExceptionStatement,
} from "./bookkeeping.ts";

/**
 * The most records one run of one series makes, and one minute tick makes across every series
 * (ADR 0500, "Cost"). A run's records go in one batch, which counts as one query against the
 * 1000 queries a Worker invocation may make on Workers Paid; the reads each record needs (about
 * five) count one each. 25 a run and 100 a tick keep a tick near 500 queries, half the limit,
 * with the rest of the minute cron beside it. A date in a room another record may take (ADR 0765)
 * reads one more, for the room's claims (whether the room is claimed is read once a run): 25
 * dates of a class read 65 queries on a shared floor and 90 in a private room
 * (packages/core/test/occupies-cost.test.ts), so a tick of such dates stays near 600. A date made
 * without its room reads three more and writes a notice.
 */
export const RECURRING_MAX_PER_RUN = 25;
export const RECURRING_MAX_PER_TICK = 100;
/** Minutes after local midnight a series' daily run is due. */
const DAILY_RUN_MINUTE = 5;

// --- The record operations, as recurring reaches them ---------------------------------------------

/** What recurring needs of the record operations (operations/record.ts registers them). */
export interface RecurringWriter {
  load(
    ctx: HandlerContext,
    object: ObjectDefinition,
    id: string,
  ): Promise<Record<string, unknown> | null>;
  create(
    ctx: HandlerContext,
    object: ObjectDefinition,
    values: Record<string, unknown>,
    options: { by: Mover; copied?: Record<string, MarkSource[]> },
  ): Promise<string>;
  update(
    ctx: HandlerContext,
    object: ObjectDefinition,
    id: string,
    values: Record<string, unknown>,
    options: {
      by: Mover;
      copied?: Record<string, MarkSource[]>;
      /** False when a value names a series made in this batch (`recurring.split`). */
      checkReferences?: boolean;
    },
  ): Promise<boolean>;
  remove(ctx: HandlerContext, object: ObjectDefinition, id: string): Promise<void>;
}

let writer: RecurringWriter | null = null;

export function setRecurringWriter(next: RecurringWriter): void {
  writer = next;
}

function records(): RecurringWriter {
  if (!writer) throw new Error("recurring: the record operations are not loaded");
  return writer;
}

// --- The rule -------------------------------------------------------------------------------------

/** A series' rule, read from its values. */
export interface SeriesRule {
  /** Every `every` weeks, months or years (ADR 0860); a weekly series is every 1 week. */
  unit: RecurringUnit;
  every: number;
  /** ISO weekdays, for `week`. */
  weekdays: ReadonlySet<number>;
  /** The day of the month (1 to 31, the month's last when shorter), for `month` and `year`. */
  day: number;
  /** The month (1 to 12), for `year`. */
  month: number;
  /** Minutes of the local day. */
  minutes: number;
  /** Minutes long, or null. */
  length: number | null;
  /** Whole days long (ending at the same wall-clock time), or null. */
  lengthDays: number | null;
  from: string;
  until: string | null;
  zone: string;
}

/** One record a rule makes: its local date and its instants. */
export interface Occurrence {
  date: string;
  starts: number;
  ends: number | null;
}

const text = (value: unknown) => (typeof value === "string" && value.trim() !== "" ? value : null);

const wholeIn = (value: unknown, min: number, max: number) =>
  typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;

/**
 * Checks a series' rule values as written (ADR 0500, 0860): the time is `HH:MM`, the length whole
 * minutes from 1 to a day (or whole days from 1 to 366), every N from 1 to 100, the day of the
 * month 1 to 31 and the month 1 to 12, the dates real and in order. A rule may be incomplete (a
 * draft makes nothing); what is given must be right.
 */
export function assertRuleValues(object: ObjectDefinition, values: Record<string, unknown>): void {
  const def = object.recurring;
  if (!def) return;
  const label = (name: string) => object.fields.find((f) => f.name === name)?.label ?? name;
  const refuse = (field: string, message: string) => {
    throw new ValidationError(`${object.label}: ${label(field)} ${message}`, {
      field,
      rule: "recurring_rule",
    });
  };
  const time = values[def.rule.time];
  if (text(time) !== null && parseLocalTime(time as string) === null) {
    refuse(def.rule.time, "must be a local time, HH:MM (00:00 to 23:59)");
  }
  const bounded: [string | undefined, number, number, string][] = [
    [def.rule.length, 1, 1440, "must be whole minutes, from 1 to 1440"],
    [def.rule.lengthDays, 1, RECURRING_HORIZON_MAX, "must be whole days, from 1 to 366"],
    [
      def.rule.every,
      1,
      RECURRING_EVERY_MAX,
      `must be a whole number, from 1 to ${RECURRING_EVERY_MAX}`,
    ],
    [def.rule.day, 1, 31, "must be a day of the month, from 1 to 31"],
    [def.rule.month, 1, 12, "must be a month, from 1 to 12"],
  ];
  for (const [field, min, max, message] of bounded) {
    if (!field) continue;
    const value = values[field];
    if (value !== null && value !== undefined && !wholeIn(value, min, max)) refuse(field, message);
  }
  const from = text(values[def.rule.from]);
  const until = def.rule.until ? text(values[def.rule.until]) : null;
  if (from && until && until < from)
    refuse(def.rule.until ?? def.rule.from, "is before the first date");
}

/** The rule a series' values give, or null when it is incomplete (nothing is made). */
export function ruleOf(
  def: RecurringDefinition,
  values: Record<string, unknown>,
  defaultZone: string,
): SeriesRule | null {
  const days = def.rule.weekdays ? values[def.rule.weekdays] : null;
  const weekdays = new Set(
    (Array.isArray(days) ? days : [])
      .map((d) => (WEEKDAYS as readonly string[]).indexOf(String(d)) + 1)
      .filter((d) => d > 0),
  );
  const minutes = parseLocalTime(text(values[def.rule.time]) ?? "");
  const from = text(values[def.rule.from]);
  const start = from ? parseLocalDate(from) : null;
  const unitValue = def.rule.unit ? text(values[def.rule.unit]) : null;
  const unit = (RECURRING_UNITS as readonly string[]).includes(unitValue ?? "")
    ? (unitValue as RecurringUnit)
    : "week";
  const read = (field: string | undefined, min: number, max: number) => {
    const value = field ? values[field] : null;
    return wholeIn(value, min, max) ? (value as number) : null;
  };
  if (minutes === null || !from || !start) return null;
  if (unit === "week" && !weekdays.size) return null;
  const lengthValue = def.rule.length ? values[def.rule.length] : null;
  const until = def.rule.until ? text(values[def.rule.until]) : null;
  return {
    unit,
    every: read(def.rule.every, 1, RECURRING_EVERY_MAX) ?? 1,
    weekdays,
    day: read(def.rule.day, 1, 31) ?? start.day,
    month: read(def.rule.month, 1, 12) ?? start.month,
    minutes,
    length: typeof lengthValue === "number" && lengthValue > 0 ? lengthValue : null,
    lengthDays: read(def.rule.lengthDays, 1, RECURRING_HORIZON_MAX),
    from,
    until: until && parseLocalDate(until) ? until : null,
    zone: text(def.rule.zone ? values[def.rule.zone] : null) ?? defaultZone,
  };
}

/** The number of days in a month (`month` 1 to 12). */
const daysInMonth = (year: number, month: number) =>
  new Date(Date.UTC(year, month, 0)).getUTCDate();

/** Days from 1970-01-01 to a `YYYY-MM-DD` date. */
const dayNumber = (date: { year: number; month: number; day: number }) =>
  Date.UTC(date.year, date.month - 1, date.day) / 86_400_000;

/**
 * Whether a rule makes a record on `date` (ADR 0860). Fixed on the calendar, counted from `from`:
 * every N weeks from the week (Monday first) holding `from`, every N months from `from`'s month,
 * every N years from `from`'s year. A day the month lacks (the 31st, 29 February) is its last day.
 */
export function ruleIncludes(rule: SeriesRule, date: string): boolean {
  if (date < rule.from || (rule.until !== null && date > rule.until)) return false;
  const d = parseLocalDate(date);
  const f = parseLocalDate(rule.from);
  if (!d || !f) return false;
  if (rule.unit === "week") {
    const weekday = isoWeekday(date);
    if (!rule.weekdays.has(weekday)) return false;
    if (rule.every === 1) return true;
    const weeks = (dayNumber(d) - (weekday - 1) - (dayNumber(f) - (isoWeekday(rule.from) - 1))) / 7;
    return weeks % rule.every === 0;
  }
  if (rule.unit === "month") {
    const months = (d.year - f.year) * 12 + (d.month - f.month);
    if (months % rule.every !== 0) return false;
  } else {
    if ((d.year - f.year) % rule.every !== 0 || d.month !== rule.month) return false;
  }
  return d.day === Math.min(rule.day, daysInMonth(d.year, d.month));
}

/** The record a rule makes on `date`. */
export function occurrenceOn(rule: SeriesRule, date: string): Occurrence {
  const starts = wallClockToInstant(wallClockOf(date, rule.minutes), rule.zone);
  // A length in days ends at the same wall-clock time that many local days on (ADR 0860).
  const ends =
    rule.lengthDays !== null
      ? wallClockToInstant(
          wallClockOf(addDaysToDate(date, rule.lengthDays), rule.minutes),
          rule.zone,
        )
      : rule.length === null
        ? null
        : starts + rule.length * 60_000;
  return { date, starts, ends };
}

/** The records a rule makes from `first` to `last` (local dates, inclusive), in order. */
export function occurrencesBetween(rule: SeriesRule, first: string, last: string): Occurrence[] {
  const out: Occurrence[] = [];
  const start = first > rule.from ? first : rule.from;
  const end = rule.until !== null && rule.until < last ? rule.until : last;
  for (let date = start; date <= end; date = addDaysToDate(date, 1)) {
    if (ruleIncludes(rule, date)) out.push(occurrenceOn(rule, date));
  }
  return out;
}

function isEnded(def: RecurringDefinition, values: Record<string, unknown>): boolean {
  if (!def.ended) return false;
  const value = values[def.ended.field];
  return typeof value === "string" && def.ended.in.includes(value);
}

const iso = (ms: number) => new Date(ms).toISOString();

/** The generated record's values for an occurrence of `series`. */
function occurrenceValues(
  def: RecurringDefinition,
  rule: SeriesRule,
  occurrence: Occurrence,
  series: Record<string, unknown>,
): Record<string, unknown> {
  const values: Record<string, unknown> = { [def.into.starts]: iso(occurrence.starts) };
  if (def.into.ends) values[def.into.ends] = occurrence.ends === null ? null : iso(occurrence.ends);
  if (def.into.zone) values[def.into.zone] = rule.zone;
  for (const [target, source] of Object.entries(def.copy)) values[target] = series[source] ?? null;
  return values;
}

/**
 * Where a generated record's values come from (ADR 0590): each copied field from its series field,
 * and its times and zone from the series' rule fields, so their marks are the series' own (an AI's
 * series title is an AI's in every class made from it).
 */
function occurrenceSources(
  def: RecurringDefinition,
  seriesObject: string,
  seriesId: string,
  series: Record<string, unknown>,
  fields: Iterable<string>,
): Record<string, MarkSource[]> {
  const ruleFields = Object.values(def.rule).filter((f): f is string => typeof f === "string");
  const fromRule = ruleFields.map((field) => ({
    object: seriesObject,
    id: seriesId,
    field,
    value: series[field] ?? null,
  }));
  const out: Record<string, MarkSource[]> = {};
  for (const field of fields) {
    const source = def.copy[field];
    if (source) {
      out[field] = [
        { object: seriesObject, id: seriesId, field: source, value: series[source] ?? null },
      ];
    } else if (field === def.into.starts || field === def.into.ends || field === def.into.zone) {
      out[field] = fromRule;
    }
  }
  return out;
}

// --- Generation ------------------------------------------------------------------------------------

function generatedOf(def: RecurringDefinition): ObjectDefinition {
  const generated = getObject(def.generates);
  if (!generated) throw new Error(`recurring: ${def.generates} is not installed`);
  return generated;
}

/** The closures' date ranges overlapping `first`..`last` that shut `location`. */
async function closureRanges(
  ctx: HandlerContext,
  def: RecurringDefinition,
  first: string,
  last: string,
  location: string | null,
): Promise<{ from: string; until: string }[]> {
  if (!def.closures) return [];
  const closure = getObject(def.closures.object);
  const fromCol = closure?.fields.find((f) => f.name === def.closures?.from)?.column;
  const untilCol = closure?.fields.find((f) => f.name === def.closures?.until)?.column;
  if (!closure || !fromCol || !untilCol) return [];
  const atCol = closureAtColumn(closure, def.closures.at);
  const rows = (await (ctx.db as AnyDb)
    .selectFrom(visibleSource(ctx, closure))
    .select([`${fromCol} as from`, `${untilCol} as until`, ...(atCol ? [`${atCol} as at`] : [])])
    .where(fromCol, "<=", last)
    .where(untilCol, ">=", first)
    .execute()) as { from: string | null; until: string | null; at?: unknown }[];
  return rows.flatMap((r) =>
    r.from && r.until && shuts(closureAt(r.at), location) ? [{ from: r.from, until: r.until }] : [],
  );
}

// biome-ignore lint/suspicious/noExplicitAny: extension views are not in the typed schema.
type AnyDb = import("kysely").Kysely<any>;

/**
 * A series' horizon in days: its declared `horizonDays`, never less than the largest value of
 * `horizonAtLeast`'s field among that object's live records (a class type's booking window), so a
 * class exists by the time its booking opens: two days more, for a clock change and for a booking
 * that opens at a time of day before the class's own (ADR 2130).
 */
export async function horizonOf(ctx: HandlerContext, def: RecurringDefinition): Promise<number> {
  let days = def.horizonDays;
  // A setting of the extension sets it when it holds a value (ADR 0626: Rostering's duty horizon).
  if (def.horizonSetting) {
    const value = (await extensionSettingValues(ctx.db, def.horizonSetting.extension))[
      def.horizonSetting.name
    ];
    if (typeof value === "number" && Number.isFinite(value) && value >= 1) {
      days = Math.min(Math.floor(value), 366);
    }
  }
  return floorOf(ctx, def, days);
}

async function floorOf(
  ctx: HandlerContext,
  def: RecurringDefinition,
  horizonDays: number,
): Promise<number> {
  const floor = def.horizonAtLeast;
  if (!floor) return horizonDays;
  const target = getObject(floor.object);
  const column = target?.fields.find((f) => f.name === floor.field)?.column;
  if (!target || !column) return horizonDays;
  const row = (await (ctx.db as AnyDb)
    .selectFrom(visibleSource(ctx, target))
    .select((eb) => eb.fn.max(column).as("days"))
    .executeTakeFirst()) as { days: number | null } | undefined;
  // A location with a longer window of its own needs its classes that far ahead too (ADR 2280).
  const longest = await largestAt(ctx.db, target.name, floor.field);
  const days = Math.ceil(Math.max(Number(row?.days ?? 0), longest ?? 0));
  return Math.min(Math.max(horizonDays, Number.isFinite(days) ? days + 2 : 0), 366);
}

/** What one run of a series did. */
export interface GenerateResult {
  made: number;
  /** More dates are due than one run makes: the series runs again on the next tick. */
  more: boolean;
  /** The records made, where others go with each (`also`). */
  records: string[];
}

/**
 * Makes `series`' records that are due and not yet made, up to its horizon, as the host, in the
 * calling operation's batch, and sets when it next runs. Records whose start has passed, dates in
 * a closure and dates already made (edited, cancelled or deleted since) are not made. At most
 * `limit` records. The batch is guarded on the series' version: a change to the series committed
 * after this run read it fails the run, which the next tick makes again from the new series.
 */
export async function generateSeries(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
  limit = RECURRING_MAX_PER_RUN,
): Promise<GenerateResult> {
  const def = object.recurring;
  if (!def) throw new ValidationError(`${object.label} has no recurring schedule`);
  await guardSeries(ctx, object.name, id);
  const now = Date.parse(ctx.now);
  const series = await records().load(ctx, object, id);
  // A located series' empty zone is its location's, else the organisation's (ADR 0911).
  const timezone = series
    ? await defaultZoneOf(ctx, object, series)
    : (await loadGeneralSettings(ctx.db)).timezone;
  const zone = series ? (ruleOf(def, series, timezone)?.zone ?? timezone) : timezone;
  const today = localParts(now, zone).date;
  const nextDaily = iso(
    wallClockToInstant(wallClockOf(addDaysToDate(today, 1), DAILY_RUN_MINUTE), zone),
  );
  // A series at a closed location makes nothing new (ADR 0911): what it made already stays, and
  // it makes again once the location reopens.
  const rule =
    series && !isEnded(def, series) && !(await atClosedLocation(ctx, object, series))
      ? ruleOf(def, series, timezone)
      : null;
  if (!series || !rule) {
    ctx.write(armSeriesStatement(object.name, id, nextDaily, ctx.now));
    noteSeriesBump(ctx, object.name, id);
    return { made: 0, more: false, records: [] };
  }
  const last = addDaysToDate(today, await horizonOf(ctx, def));
  const generated = generatedOf(def);
  const made = new Set(
    (
      await ctx.db
        .selectFrom("core_recurrence_occurrence")
        .select("local_date")
        .where("series_object", "=", object.name)
        .where("series_id", "=", id)
        .where("local_date", ">=", today)
        .execute()
    ).map((r) => r.local_date),
  );
  const closures = await closureRanges(
    ctx,
    def,
    today,
    last,
    await locationOfRecord(ctx, object, series),
  );
  const closed = (date: string) => closures.some((c) => c.from <= date && date <= c.until);
  const due = occurrencesBetween(rule, today, last).filter(
    (o) => o.starts > now && !made.has(o.date) && !closed(o.date),
  );
  const batch = due.slice(0, Math.max(0, limit));
  const staffed = generated.staffed;
  const stateField = generated.states?.field;
  const ids: string[] = [];
  for (const occurrence of batch) {
    const values: Record<string, unknown> = {
      ...occurrenceValues(def, rule, occurrence, series),
      [def.link]: id,
    };
    // The host's generation never fails on a clash (ADR 0621): a date whose pattern person is
    // already on an overlapping shift is made with nobody on it, and keeps that as its own (a
    // field exception), so the series does not write the clash back; a rosterer settles it.
    const who = staffed?.who.field;
    // A pattern still naming someone who left (a series restored from the Trash) puts nobody on
    // the date (stage 45, ADR 0624); the series keeps its value for a rosterer to change.
    if (
      who !== undefined &&
      values[who] !== null &&
      values[who] !== undefined &&
      ((await personDeactivated(ctx, generated, values)) ||
        // Nor on a profile holding no account where one is required (ADR 0760).
        (await personWithoutAccount(ctx, generated, values)))
    ) {
      values[who] = null;
    }
    const planned = {
      ...(stateField ? { [stateField]: generated.states?.initial } : {}),
      ...values,
    };
    const clash =
      who !== undefined && values[who] !== null && values[who] !== undefined
        ? await generationClash(ctx, generated, planned)
        : null;
    // Nor on somebody lacking a certificate it needs, where that stops them (ADR 2460).
    const gaps =
      clash === null && who !== undefined && values[who] !== null && values[who] !== undefined
        ? await generationGaps(ctx, generated, planned)
        : [];
    const uncovered = clash !== null || gaps.length > 0;
    if (uncovered && who) values[who] = null;
    // Nor on a room another record takes then (ADR 0765): the date is made without it, kept as
    // its own, and the rosterers are told.
    const thing = generated.occupies?.thing;
    const taken = thing ? await thingsTaken(ctx, generated, { ...planned, ...values }) : [];
    if (thing && taken.length) values[thing] = withoutThings(generated, values, taken);
    const record = await records().create(ctx, generated, values, {
      by: "host",
      copied: occurrenceSources(def, object.name, id, series, Object.keys(values)),
    });
    ids.push(record);
    // The rosterers are told the date and why (stage 45 step 3, ADR 0624).
    if (clash) await patternNotApplied(ctx, generated, record, occurrence.date, planned, clash);
    if (gaps.length) {
      await certificateNotApplied(ctx, generated, record, occurrence.date, planned, gaps);
    }
    if (taken.length) {
      await thingNotApplied(ctx, generated, record, occurrence.date, planned, taken);
    }
    ctx.write(
      occurrenceStatement({
        seriesObject: object.name,
        seriesId: id,
        date: occurrence.date,
        object: generated.name,
        record,
        now: ctx.now,
      }),
    );
    if (uncovered && who && Object.hasOwn(def.copy, who)) {
      writeException(ctx, generated.name, record, who, true);
    }
    if (taken.length && thing && Object.hasOwn(def.copy, thing)) {
      writeException(ctx, generated.name, record, thing, true);
    }
  }
  const more = due.length > batch.length;
  ctx.write(armSeriesStatement(object.name, id, more ? ctx.now : nextDaily, ctx.now));
  noteSeriesBump(ctx, object.name, id);
  if (!more) {
    ctx.write(
      ctx.db
        .updateTable("core_recurrence_series")
        .set({ generated_until: last })
        .where("object_type", "=", object.name)
        .where("record_id", "=", id),
    );
  }
  return { made: batch.length, more, records: def.also ? ids : [] };
}

/**
 * Gives a record a series made whoever else goes with it every time (stage 173, ADR 2334), after it
 * is stored: they are on shifts at its times. Each person is judged alone, by the last record before
 * it that says whether they go every time: one they were left off (busy that day) says nothing, nor
 * does somebody else put on one record only. Somebody who is on something else then, or has left, is
 * left off and the rosterers are told.
 */
export async function joinMade(
  ctx: HandlerContext,
  made: ObjectDefinition,
  id: string,
): Promise<number> {
  const row = await occurrenceOf(ctx, made.name, id);
  const def = row ? getObject(row.series_object)?.recurring : undefined;
  const goes = def?.also ? getObject(def.also.object) : undefined;
  const who = goes?.staffed?.who.field;
  const column = (object: ObjectDefinition, name: string | undefined) => {
    const field = object.fields.find((f) => f.name === name);
    return field ? viewColumnOf(field) : null;
  };
  if (!row || !def?.also || !goes || !who) return 0;
  const [on, every, whoColumn] = [def.also.on, def.also.every, who].map((n) => column(goes, n));
  const [link, starts] = [def.link, def.into.starts].map((n) => column(made, n));
  const record = await records().load(ctx, made, id);
  if (!on || !every || !whoColumn || !link || !starts || !record) return 0;
  const { rows } = await sql<{ who: string | null; every: unknown; on_id: string }>`
    SELECT * FROM (
      SELECT DISTINCT ON (g.${sql.ref(whoColumn)}) g.${sql.ref(whoColumn)} AS who,
        g.${sql.ref(every)} AS every, g.${sql.ref(on)} AS on_id
      FROM ${sql.table(goes.source)} g JOIN ${sql.table(made.source)} r ON r.id = g.${sql.ref(on)}
      WHERE r.${sql.ref(link)} = ${row.series_id}
        AND r.${sql.ref(starts)} < ${record[def.into.starts]}
        AND g.${sql.ref(every)} IS NOT NULL
      ORDER BY g.${sql.ref(whoColumn)}, r.${sql.ref(starts)} DESC, g.${sql.ref(every)} DESC
    ) before
    UNION ALL
    SELECT g.${sql.ref(whoColumn)}, g.${sql.ref(every)}, g.${sql.ref(on)}
    FROM ${sql.table(goes.source)} g
    WHERE g.${sql.ref(on)} = ${id}`.execute(ctx.db);
  const here = new Set(rows.filter((r) => r.on_id === id).map((r) => r.who));
  const always = new Set(
    rows.filter((r) => r.on_id !== id && r.every && Number(r.every) === 1).map((r) => r.who),
  );
  let joined = 0;
  for (const person of always) {
    if (!person || here.has(person)) continue;
    const times = Object.fromEntries(
      [goes.staffed?.starts, goes.staffed?.ends, goes.staffed?.zone]
        .filter((name): name is string => Boolean(name))
        .map((name) => [name, record[name] ?? null]),
    );
    const values = { [def.also.on]: id, [who]: person, [def.also.every]: true };
    // In the state it is made in: a shift only counts while it is live.
    const state = goes.states ? { [goes.states.field]: goes.states.initial } : {};
    const planned = { ...state, ...values, ...times };
    const clash = await generationClash(ctx, goes, planned);
    if (
      clash ||
      (await personDeactivated(ctx, goes, planned)) ||
      (await generationGaps(ctx, goes, planned)).length
    ) {
      const title = made.titleField ? record[made.titleField] : null;
      await alsoNotApplied(
        ctx,
        goes,
        {
          object: made.name,
          id,
          title: typeof title === "string" && title ? title : made.label,
          date: row.local_date,
        },
        planned,
        clash,
      );
      continue;
    }
    await records().create(ctx, goes, values, { by: "host" });
    joined += 1;
  }
  return joined;
}

// --- Writes to a series, a generated record or a closure (record.ts calls these) ----------------

/** The objects whose recurring declarations generate `object`'s records. */
function seriesObjectsOf(object: string): ObjectDefinition[] {
  return listObjects().filter((o) => o.recurring?.generates === object);
}

/** The recurring declarations whose closures are `object`'s records. */
function closuresOf(object: string): RecurringDefinition[] {
  return listObjects().flatMap((o) =>
    o.recurring?.closures?.object === object ? [o.recurring] : [],
  );
}

/** The fields of a generated record its series sets as one: its time, its end and its zone. */
function timeFieldsOf(def: RecurringDefinition): string[] {
  return [def.into.starts, def.into.ends, def.into.zone].filter((f): f is string => Boolean(f));
}

/** The occurrence a series made a record for, or null (a one-off record). */
async function occurrenceOf(ctx: HandlerContext, object: string, id: string) {
  return (
    (await ctx.db
      .selectFrom("core_recurrence_occurrence")
      .select(["series_object", "series_id", "local_date", "edited_at", "version"])
      .where("object_type", "=", object)
      .where("record_id", "=", id)
      .executeTakeFirst()) ?? null
  );
}

type OccurrenceRow = NonNullable<Awaited<ReturnType<typeof occurrenceOf>>>;

/**
 * Queues the guard that the record's occurrence is as read and the bump that fails a change of its
 * series planned before this write (ADR 0620): of a series change and an edit to one of its
 * records racing, exactly one commits. Edits of different records, and runs, do not contend.
 */
async function guardRecord(ctx: HandlerContext, object: string, id: string, row: OccurrenceRow) {
  await guardAndBumpOccurrence(ctx, {
    object,
    record: id,
    seriesObject: row.series_object,
    seriesId: row.series_id,
    date: row.local_date,
    version: Number(row.version),
  });
}

/** Sets or clears a field exception, and notes it for the rest of the batch. */
function writeException(
  ctx: HandlerContext,
  object: string,
  id: string,
  field: string,
  set: boolean,
): void {
  ctx.write(
    set
      ? setExceptionStatement(object, id, field, ctx.user.id, ctx.now)
      : clearExceptionStatement(object, id, field),
  );
  noteException(ctx, recordKey(object, id), field, set);
}

/** A series' values: as this batch wrote them, else as stored. */
async function seriesValuesOf(
  ctx: HandlerContext,
  seriesObject: ObjectDefinition,
  id: string,
): Promise<Record<string, unknown> | null> {
  const queued = batchOf(ctx).seriesValues.get(recordKey(seriesObject.name, id));
  if (queued) return queued;
  return records().load(ctx, seriesObject, id);
}

/**
 * A write to a generated record by someone other than the host (ADR 0500, amended by ADR 0620).
 *
 * - A change of a **copied field** (its coach, room, places) makes that field the record's own:
 *   a row in core_recurrence_exception with who and when. The series never writes that field of
 *   that record again, and still writes its others. Set by hand back to the value the series
 *   gives it now, the field follows the series again (its exception is cleared).
 * - A change of its **time, end, zone or state** detaches the whole record, as before: the
 *   occurrence is marked edited, `into.changed` is set, and the series never writes to it again.
 * - A record a series made and one its series has already detached whole: nothing more.
 *
 * Either way the write guards its occurrence's version and bumps it, so a series change planned
 * before it fails and is made again from the new state. What it did is noted for the rest of the
 * batch (a series change later in the same batch sees it). Returns the host values to add to the
 * write (`into.changed`).
 */
export async function generatedRecordEdited(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
  before: Record<string, unknown>,
  after: Record<string, unknown>,
  by: Mover,
): Promise<Record<string, unknown>> {
  if (by === "host") return {};
  const defs = seriesObjectsOf(object.name).map((o) => o.recurring as RecurringDefinition);
  if (!defs.length) return {};
  const stateField = object.states?.field;
  const differs = (f: string) => !sameJson(before[f], after[f]);
  const changedFlag = (def: RecurringDefinition | undefined) => {
    const changed = def?.into.changed ?? defs.find((d) => d.into.changed)?.into.changed;
    return changed && before[changed] !== true ? { [changed]: true } : {};
  };
  const occurrence = await occurrenceOf(ctx, object.name, id);
  const seriesObject = occurrence ? getObject(occurrence.series_object) : null;
  const def = seriesObject?.recurring;
  if (!occurrence || !seriesObject || !def) {
    // Not a record a series made (a one-off): as before, any change of what a series would set
    // marks it changed. There is no series to guard.
    const watched = new Set<string>(stateField ? [stateField] : []);
    for (const d of defs)
      for (const f of [...timeFieldsOf(d), ...Object.keys(d.copy)]) watched.add(f);
    if (![...watched].some(differs)) return {};
    ctx.write(markEditedStatement(object.name, id, ctx.now));
    return changedFlag(undefined);
  }
  const whole = [...timeFieldsOf(def), ...(stateField ? [stateField] : [])].some(differs);
  const copied = Object.keys(def.copy).filter(differs);
  if (!whole && !copied.length) return {};
  // Detached whole already (by hand, or under the rule before ADR 0620): the series leaves it be.
  const key = recordKey(object.name, id);
  const batch = batchOf(ctx);
  // Guarded and bumped detached or not: a `recurring.follow` reattaching it meanwhile must fail.
  await guardRecord(ctx, object.name, id, occurrence);
  if (occurrence.edited_at || batch.detached.has(key)) return changedFlag(def);
  batch.values.set(key, { ...(batch.values.get(key) ?? {}), ...after });
  if (whole) {
    ctx.write(markEditedStatement(object.name, id, ctx.now));
    batch.detached.add(key);
    return changedFlag(def);
  }
  const series = await seriesValuesOf(ctx, seriesObject, occurrence.series_id);
  for (const field of copied) {
    const source = def.copy[field] as string;
    writeException(
      ctx,
      object.name,
      id,
      field,
      !(series && sameJson(after[field], series[source])),
    );
  }
  return {};
}

/**
 * A series created or restored from Trash: due now, so the minute cron makes its records. Its
 * `values` as stored, when given, are kept for the batch (`recurring.split` reads them).
 */
export function seriesCreated(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
  values?: Record<string, unknown>,
): void {
  if (!object.recurring) return;
  if (values) batchOf(ctx).seriesValues.set(recordKey(object.name, id), values);
  ctx.write(armSeriesStatement(object.name, id, ctx.now, ctx.now));
  noteSeriesBump(ctx, object.name, id);
}

/** A series' values as this batch wrote them (one it created or changed); empty when it did not. */
export function seriesValuesInBatch(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
): Record<string, unknown> {
  return batchOf(ctx).seriesValues.get(recordKey(object.name, id)) ?? {};
}

/** A generated record's exceptions: whether it is detached whole, and the fields it keeps. */
export interface RecordExceptions {
  /** Made by a series (false: a one-off, which has no exceptions). */
  generated: boolean;
  series: { object: string; id: string; date: string } | null;
  /** Detached whole (its time or state changed by hand, or a copied field before ADR 0620). */
  detached: boolean;
  fields: { field: string; setBy: string; setAt: string }[];
}

/** What a record keeps as its own of what its series sets (`recurring.exceptions`). */
export async function exceptionsOf(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
): Promise<RecordExceptions> {
  const occurrence = await occurrenceOf(ctx, object.name, id);
  if (!occurrence) return { generated: false, series: null, detached: false, fields: [] };
  const rows = await ctx.db
    .selectFrom("core_recurrence_exception")
    .select(["field", "set_by", "set_at"])
    .where("object_type", "=", object.name)
    .where("record_id", "=", id)
    .orderBy("field")
    .execute();
  return {
    generated: true,
    series: {
      object: occurrence.series_object,
      id: occurrence.series_id,
      date: occurrence.local_date,
    },
    detached: occurrence.edited_at !== null,
    fields: rows.map((r) => ({ field: r.field, setBy: r.set_by, setAt: r.set_at })),
  };
}

/** What `recurring.follow` did. */
export interface FollowResult {
  /** Fields that follow the series again (their value is the series' now). */
  followed: string[];
  /** Fields kept as the record's own because they were not named (a record detached whole). */
  kept: string[];
  /** It was detached whole and is now the series' again. */
  reattached: boolean;
}

/**
 * "Follow the series" (ADR 0620): the named copied fields of a generated record (default every
 * one) take the series' values now, as the host, and follow it from now on. A record detached
 * whole (by the rule before ADR 0620, or its time put back since) is the series' again, provided
 * its time, end and zone are the series' for its date (else refused: it was moved by hand, and
 * following would move it); its copied fields that are not named and differ from the series are
 * kept as exceptions, so following changes nothing but what was asked. Past, cancelled and
 * finished records are never changed by their series, and are refused.
 */
export async function followSeries(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
  fields?: readonly string[],
): Promise<FollowResult> {
  const occurrence = await occurrenceOf(ctx, object.name, id);
  const seriesObject = occurrence ? getObject(occurrence.series_object) : null;
  const def = seriesObject?.recurring;
  if (!occurrence || !seriesObject || !def) {
    throw new ValidationError(`This ${object.label.toLowerCase()} was not made by a series`, {
      rule: "recurring_not_generated",
    });
  }
  const copied = Object.keys(def.copy);
  for (const f of fields ?? []) {
    if (!copied.includes(f)) {
      throw new ValidationError(`${f} is not a field the series sets`, {
        field: "fields",
        rule: "recurring_not_copied",
        copied,
      });
    }
  }
  // An empty list is refused rather than read as "every field" (omit it for that).
  if (fields && !fields.length) {
    throw new ValidationError("Name at least one field, or leave fields out for every one", {
      field: "fields",
      rule: "recurring_no_fields",
    });
  }
  const named = fields ? [...new Set(fields)] : copied;
  const record = await records().load(ctx, object, id);
  const series = await records().load(ctx, seriesObject, occurrence.series_id);
  if (!record) throw new NotFoundError(object.name, id);
  if (!series) throw new NotFoundError(seriesObject.name, occurrence.series_id);
  const stateField = object.states?.field;
  const finals = new Set((object.states?.moves ?? []).filter((m) => m.final).map((m) => m.to));
  const state = stateField ? record[stateField] : null;
  const starts = Date.parse(String(record[def.into.starts] ?? ""));
  if (
    !(starts > Date.parse(ctx.now)) ||
    (typeof state === "string" && (state === def.cancel || finals.has(state)))
  ) {
    throw new ConflictError(
      `This ${object.label.toLowerCase()} has passed, or is cancelled or finished: its series no longer changes it.`,
      { rule: "recurring_past" },
    );
  }
  const timezone = await defaultZoneOf(ctx, seriesObject, series);
  const rule = isEnded(def, series) ? null : ruleOf(def, series, timezone);
  if (!rule || !ruleIncludes(rule, occurrence.local_date)) {
    throw new ConflictError(
      `Its series no longer makes a ${object.label.toLowerCase()} on ${occurrence.local_date}.`,
      { rule: "recurring_not_in_series", date: occurrence.local_date },
    );
  }
  const wanted = occurrenceValues(def, rule, occurrenceOn(rule, occurrence.local_date), series);
  const reattached = occurrence.edited_at !== null;
  const kept: string[] = [];
  if (reattached) {
    const moved = timeFieldsOf(def).filter((f) => !sameJson(record[f], wanted[f]));
    // Compared with the series as it is now: a record dated before a `recurring.change { from }`
    // kept the old time, so it reads as moved too (ADR 0620, a stated limit: no series history).
    if (moved.length) {
      throw new ConflictError(
        `This ${object.label.toLowerCase()}'s time is not its series' for its date (it was moved by hand, or the series changed from a later date), so it cannot follow its series without moving. Change its time to the series' first.`,
        { rule: "recurring_moved", fields: moved },
      );
    }
    // A state changed by hand (paused) detached it too: put it back first (a made record starts
    // in the initial state, and the series would otherwise move a record its states hold back).
    const initial = object.states?.initial;
    if (stateField && initial && state !== initial) {
      throw new ConflictError(
        `This ${object.label.toLowerCase()} is ${String(state)}, changed by hand; move it back to ${initial} before it follows its series.`,
        { rule: "recurring_state", state, initial },
      );
    }
    ctx.write(reattachStatement(object.name, id));
    for (const f of copied) {
      if (named.includes(f)) continue;
      // Not named: kept as its own where it differs, and no exception left where it does not.
      const differs = !sameJson(record[f], wanted[f]);
      writeException(ctx, object.name, id, f, differs);
      if (differs) kept.push(f);
    }
  }
  await guardRecord(ctx, object.name, id, occurrence);
  const values: Record<string, unknown> = {};
  for (const f of named) {
    writeException(ctx, object.name, id, f, false);
    if (!sameJson(record[f], wanted[f])) values[f] = wanted[f] ?? null;
  }
  // Places are never set below what is claimed (capacity's own rule): kept at the claimed.
  const places = object.capacity?.places;
  if (places && typeof values[places] === "number") {
    const claimed = await claimedOn(ctx, object, id);
    if ((values[places] as number) < claimed) values[places] = claimed;
  }
  const changed = def.into.changed;
  if (reattached && changed && record[changed] === true) values[changed] = null;
  // Back to the pattern's person is still a change of who works it: a rosterer's (ADR 0626).
  const who = object.staffed?.who.field;
  if (who && Object.hasOwn(values, who)) {
    await assertMayRoster(ctx, `put a ${object.label.toLowerCase()} back to its pattern's person`);
  }
  if (Object.keys(values).length) {
    // The series' values, so their marks are the series' (ADR 0590); places raised to what is
    // claimed are the host's own.
    const sources = occurrenceSources(
      def,
      seriesObject.name,
      occurrence.series_id,
      series,
      Object.keys(values).filter((f) => sameJson(values[f], wanted[f] ?? null)),
    );
    await records().update(ctx, object, id, values, { by: "host", copied: sources });
  }
  return { followed: named, kept, reattached };
}

/** What a change to a series does to one of its future records. */
interface Planned {
  id: string;
  date: string;
  values: Record<string, unknown>;
  action: "update" | "remove" | "cancel";
  /** An update that moves the record to another date of its week (a weekday swapped for another). */
  moveTo?: string;
  /** An update that hands the record to the series a split made (`recurring.split`). */
  handed?: boolean;
  /** An update's record as it will be (a shift's claim is checked on it, ADR 0621). */
  after?: Record<string, unknown>;
  claimed: number;
  /** Live records that follow it (a class's bookings, ADR 0507), places or not. */
  followers: number;
  state: string | null;
}

/** States of `object` the host may move into `cancel` from. */
function cancellableFrom(object: ObjectDefinition, cancel: string): Set<string> {
  return new Set(
    (object.states?.moves ?? [])
      .filter((m) => m.to === cancel && m.by.includes("host"))
      .flatMap((m) => (typeof m.from === "string" ? [m.from] : [...m.from])),
  );
}

/** Refused unless `confirm` is the number of records with places taken this would move or cancel. */
function assertConfirmed(
  plans: readonly {
    id: string;
    date: string;
    action: string;
    claimed: number;
    followers?: number;
    moveTo?: string;
  }[],
  confirm: number | undefined,
  what: string,
  how: string,
): void {
  if (!plans.length || confirm === plans.length) return;
  throw new ConflictError(
    `${plans.length} ${what} have places taken and would be moved or cancelled. Confirm with that count (${how}) to go ahead.`,
    {
      rule: "recurring_confirm",
      count: plans.length,
      // How many live records that follow them (bookings) the cancel moves with them (ADR 0507).
      followers: plans.reduce((sum, p) => sum + (p.followers ?? 0), 0),
      records: plans.map(plannedRecord),
    },
  );
}

/** A planned record as a refusal or a preview names it. */
function plannedRecord(p: {
  id: string;
  date: string;
  action: string;
  followers?: number;
  moveTo?: string;
}) {
  return {
    id: p.id,
    date: p.date,
    action: p.action,
    followers: p.followers ?? 0,
    ...(p.moveTo ? { to: p.moveTo } : {}),
  };
}

/**
 * What a previewed change answers (`recurring.change { preview }`): never a result, so nothing of
 * the batch is written.
 */
export function previewRefusal(
  plans: readonly {
    id: string;
    date: string;
    action: string;
    followers?: number;
    moveTo?: string;
  }[],
): ConflictError {
  return new ConflictError("A preview: nothing was changed.", {
    rule: "recurring_preview",
    count: plans.length,
    followers: plans.reduce((sum, p) => sum + (p.followers ?? 0), 0),
    records: plans.map(plannedRecord),
  });
}

/** The options of a change to a series. */
export interface SeriesChangeOptions {
  /** How many records with places taken the caller confirms are moved or cancelled. */
  confirm?: number | undefined;
  /** The local date the change applies from (default today). Earlier records keep the old series. */
  from?: string | undefined;
  /** The series goes to Trash: its future records are dealt with as for an ended series. */
  trashed?: boolean | undefined;
  /**
   * Nothing is written: the change is refused (`recurring_preview`) with the records with places
   * taken it would move or cancel, as the confirm refusal names them (`recurring.change`).
   */
  preview?: boolean | undefined;
  /**
   * The weekdays leaving this series go to another series, made in this batch (`recurring.split`):
   * each week's record on a leaving day becomes that series' record of the week, with everything
   * that follows it, instead of being cancelled or removed.
   */
  handTo?: { id: string; values: Record<string, unknown> } | undefined;
}

/**
 * A series changed (ADR 0500): its future records follow, in this batch, and it is due now so
 * new dates are made. Records nobody edited take the new copied fields and times; dates no longer
 * in the rule are removed, or cancelled when places are claimed on them; ending (or trashing) the
 * series does that to every future record. Moving or cancelling records with claimed places is
 * refused unless `confirm` is their count (`recurring.change`). A weekday swapped for another
 * (Tuesday for Thursday, as many leaving a week as joining it) moves that week's record to the new
 * day with everything that follows it, instead of cancelling one and making another (amended
 * 2026-12-22). Only records from today (in the
 * series' zone, or `from` when later) are read. The batch is guarded: the series' version and each
 * planned record's claimed places must be as read, or it fails as a conflict to try again.
 */
export async function seriesChanged(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
  before: Record<string, unknown>,
  after: Record<string, unknown>,
  options: SeriesChangeOptions = {},
): Promise<void> {
  const def = object.recurring;
  if (!def) return;
  const watched = [
    ...Object.values(def.rule),
    ...Object.values(def.copy),
    ...(def.ended ? [def.ended.field] : []),
  ].filter((f): f is string => typeof f === "string");
  const changed = options.trashed || watched.some((f) => !sameJson(before[f], after[f]));
  await guardSeries(ctx, object.name, id);
  ctx.write(armSeriesStatement(object.name, id, ctx.now, ctx.now));
  noteSeriesBump(ctx, object.name, id);
  // A hand edit later in this batch compares with the series as written here.
  const batch = batchOf(ctx);
  batch.seriesValues.set(recordKey(object.name, id), after);
  if (!changed) return;
  const generated = generatedOf(def);
  // Each side's empty zone is its location's, else the organisation's (ADR 0911).
  const [timezone, wasZone] = await Promise.all([
    defaultZoneOf(ctx, object, after),
    defaultZoneOf(ctx, object, before),
  ]);
  const ended = options.trashed || isEnded(def, after);
  const rule = ended ? null : ruleOf(def, after, timezone);
  const now = Date.parse(ctx.now);
  // Today in either zone (a change of zone moves it), or the date the change applies from.
  const zones = [ruleOf(def, before, wasZone)?.zone ?? wasZone, rule?.zone ?? timezone];
  const today = zones.map((z) => localParts(now, z).date).sort()[0] as string;
  const first =
    options.from && parseLocalDate(options.from) && options.from > today ? options.from : today;
  // Guarded and bumped against hand edits (ADR 0620), read before the rows below: a hand edit
  // committing between the two reads would otherwise be counted yet not seen.
  await guardAndBumpSeriesOccurrences(ctx, object.name, id, first);
  const rows = await ctx.db
    .selectFrom("core_recurrence_occurrence")
    .select(["local_date", "record_id", "edited_at", "version"])
    .where("series_object", "=", object.name)
    .where("series_id", "=", id)
    .where("local_date", ">=", first)
    .orderBy("local_date")
    .execute();
  // The fields each of those records keeps as its own (ADR 0620): the series writes the rest.
  const own = new Map<string, Set<string>>();
  if (!ended) {
    const exceptions = await ctx.db
      .selectFrom("core_recurrence_exception as e")
      .innerJoin("core_recurrence_occurrence as o", (join) =>
        join.onRef("o.object_type", "=", "e.object_type").onRef("o.record_id", "=", "e.record_id"),
      )
      .select(["e.record_id", "e.field"])
      .where("o.series_object", "=", object.name)
      .where("o.series_id", "=", id)
      .where("o.local_date", ">=", first)
      .execute();
    for (const e of exceptions) {
      const fields = own.get(e.record_id) ?? new Set<string>();
      fields.add(e.field);
      own.set(e.record_id, fields);
    }
  }
  // What this batch queued before the change (a hand edit of one of its records): the reads above
  // cannot see it, so it is added here.
  for (const row of rows) {
    const queued = batch.exceptions.get(recordKey(generated.name, row.record_id));
    if (!queued) continue;
    const fields = own.get(row.record_id) ?? new Set<string>();
    for (const [field, set] of queued) {
      if (set) fields.add(field);
      else fields.delete(field);
    }
    own.set(row.record_id, fields);
  }
  // A weekday swapped for another: the week's record moves to the new day (its bookings with
  // it), when as many days leave the week as join it, the new day is from `first` on, has no
  // record of its own and is not closed. Otherwise the old day's record goes and the new day's is
  // made, as before.
  const moves = new Map<string, string>();
  const was = ended || options.trashed ? null : ruleOf(def, before, wasZone);
  if (rule && was && rule.unit === "week" && was.unit === "week") {
    const taken = new Set(rows.map((r) => r.local_date));
    const mondays = [
      ...new Set(
        rows
          .filter((r) => !ruleIncludes(rule, r.local_date))
          .map((r) => addDaysToDate(r.local_date, 1 - isoWeekday(r.local_date))),
      ),
    ].sort();
    const closed = mondays.length
      ? await closureRanges(
          ctx,
          def,
          mondays[0] as string,
          addDaysToDate(mondays.at(-1) as string, 6),
          await locationOfRecord(ctx, object, after),
        )
      : [];
    for (const monday of mondays) {
      const week = Array.from({ length: 7 }, (_, i) => addDaysToDate(monday, i));
      const leaving = week.filter((d) => ruleIncludes(was, d) && !ruleIncludes(rule, d));
      const joining = week.filter((d) => ruleIncludes(rule, d) && !ruleIncludes(was, d));
      if (leaving.length !== joining.length) continue;
      leaving.forEach((date, i) => {
        const to = joining[i] as string;
        if (
          to >= first &&
          !taken.has(to) &&
          !closed.some((c) => c.from <= to && c.until >= to) &&
          occurrenceOn(rule, to).starts > now
        ) {
          moves.set(date, to);
        }
      });
    }
  }
  // Weekdays split off into another series (`recurring.split`): each week's record on a leaving
  // day is handed to that series, on its day of the same week, when that day is from `first` on,
  // not closed and not passed. Otherwise the record goes as a dropped day's does.
  const handed = new Map<string, string>();
  const handTo = options.handTo;
  const handRule =
    handTo && rule && was && rule.unit === "week" && was.unit === "week"
      ? ruleOf(def, handTo.values, await defaultZoneOf(ctx, object, handTo.values))
      : null;
  if (handTo && handRule && rule && was && handRule.unit === "week") {
    const mondays = [
      ...new Set(
        rows
          .filter((r) => !ruleIncludes(rule, r.local_date))
          .map((r) => addDaysToDate(r.local_date, 1 - isoWeekday(r.local_date))),
      ),
    ].sort();
    const closed = mondays.length
      ? await closureRanges(
          ctx,
          def,
          mondays[0] as string,
          addDaysToDate(mondays.at(-1) as string, 6),
          await locationOfRecord(ctx, object, handTo.values),
        )
      : [];
    for (const monday of mondays) {
      const week = Array.from({ length: 7 }, (_, i) => addDaysToDate(monday, i));
      const leaving = week.filter((d) => ruleIncludes(was, d) && !ruleIncludes(rule, d));
      const joining = week.filter((d) => ruleIncludes(handRule, d));
      if (leaving.length !== joining.length) continue;
      leaving.forEach((date, i) => {
        const to = joining[i] as string;
        if (
          to >= first &&
          !closed.some((c) => c.from <= to && c.until >= to) &&
          occurrenceOn(handRule, to).starts > now
        ) {
          handed.set(date, to);
        }
      });
    }
  }
  const versions = new Map(rows.map((r) => [r.record_id, Number(r.version)]));
  const finals = new Set((generated.states?.moves ?? []).filter((m) => m.final).map((m) => m.to));
  const stateField = generated.states?.field;
  const plans: Planned[] = [];
  for (const row of rows) {
    const key = recordKey(generated.name, row.record_id);
    const handDate = handTo && handRule ? handed.get(row.local_date) : undefined;
    if ((row.edited_at || batch.detached.has(key)) && !ended) {
      // A record someone changed by hand stays as it is, and goes to the split's series with its
      // date's key, so that series does not make the date a second time.
      if (handTo && handDate) {
        await records().update(
          ctx,
          generated,
          row.record_id,
          { [def.link]: handTo.id },
          // The series was made in this batch: its values were checked as it was made.
          { by: "host", checkReferences: false },
        );
        ctx.write(
          ctx.db
            .updateTable("core_recurrence_occurrence")
            .set({ series_id: handTo.id, local_date: handDate })
            .where("object_type", "=", generated.name)
            .where("record_id", "=", row.record_id),
        );
      }
      continue;
    }
    const stored = await records().load(ctx, generated, row.record_id);
    if (!stored) continue;
    const record = { ...stored, ...(batch.values.get(key) ?? {}) };
    const starts = Date.parse(String(record[def.into.starts] ?? ""));
    if (!(starts > now)) continue;
    const state =
      stateField && typeof record[stateField] === "string" ? (record[stateField] as string) : null;
    if (state !== null && (state === def.cancel || finals.has(state))) continue;
    const claimed = await claimedOn(ctx, generated, row.record_id);
    const followers = await followersOn(ctx, generated.name, row.record_id);
    const moveTo =
      handDate ??
      (rule && !ruleIncludes(rule, row.local_date) ? moves.get(row.local_date) : undefined);
    if (!rule || (!ruleIncludes(rule, row.local_date) && !moveTo)) {
      plans.push({
        id: row.record_id,
        date: row.local_date,
        values: {},
        // Places taken, or anything following it (a waiting booking): cancelled, never removed.
        action: claimed > 0 || followers > 0 ? "cancel" : "remove",
        claimed,
        followers,
        state,
      });
      continue;
    }
    const wanted =
      handTo && handRule && handDate
        ? {
            ...occurrenceValues(def, handRule, occurrenceOn(handRule, handDate), handTo.values),
            [def.link]: handTo.id,
          }
        : occurrenceValues(def, rule, occurrenceOn(rule, moveTo ?? row.local_date), after);
    const kept = own.get(row.record_id);
    // The series now gives a kept field the record's own value: indistinguishable from following
    // it, so the exception goes (as when a person sets it back by hand).
    for (const f of kept ?? []) {
      if (Object.hasOwn(wanted, f) && sameJson(record[f], wanted[f])) {
        writeException(ctx, generated.name, row.record_id, f, false);
      }
    }
    const values = Object.fromEntries(
      Object.entries(wanted).filter(([f, v]) => !kept?.has(f) && !sameJson(record[f], v)),
    );
    // Places are never set below what is claimed (capacity's own rule): kept at the claimed.
    const places = generated.capacity?.places;
    if (places && typeof values[places] === "number" && (values[places] as number) < claimed) {
      values[places] = claimed;
    }
    if (Object.keys(values).length) {
      plans.push({
        id: row.record_id,
        date: row.local_date,
        values,
        action: "update",
        ...(moveTo && moveTo !== row.local_date ? { moveTo } : {}),
        ...(handDate ? { handed: true } : {}),
        after: { ...record, ...values },
        claimed,
        followers,
        state,
      });
    }
  }
  // A record the host cannot move into the cancel state is refused before anything is written.
  const cancellable = cancellableFrom(generated, def.cancel);
  const stuck = plans.filter(
    (p) => p.action === "cancel" && (!stateField || !cancellable.has(p.state ?? "")),
  );
  if (stuck.length) {
    throw new ConflictError(
      `${stuck.length} ${generated.plural?.toLowerCase() ?? "records"} with places taken are in a state the platform cannot cancel them from; change them by hand first.`,
      {
        rule: "recurring_cannot_cancel",
        records: stuck.map((p) => ({ id: p.id, date: p.date, state: p.state })),
      },
    );
  }
  const timeFields = [def.into.starts, def.into.ends, def.into.zone].filter(Boolean) as string[];
  const taken = plans.filter(
    (p) =>
      (p.claimed > 0 || p.followers > 0) &&
      (p.action === "cancel" || timeFields.some((f) => Object.hasOwn(p.values, f))),
  );
  if (options.preview) throw previewRefusal(taken);
  assertConfirmed(
    taken,
    options.confirm,
    `of this ${object.label.toLowerCase()}'s ${generated.plural?.toLowerCase() ?? "records"}`,
    options.trashed ? "end the series with recurring.change first" : "recurring.change",
  );
  // A change that would put a shift's person on two shifts at once on any date is refused whole,
  // naming the dates (ADR 0621): the rosterer settles those dates first.
  await assertPlansStaffFree(
    ctx,
    generated,
    plans.flatMap((p) =>
      p.action === "update" && p.after ? [{ id: p.id, date: p.date, after: p.after }] : [],
    ),
  );
  for (const plan of plans) {
    // Booked meanwhile, or given back: the plan no longer holds and the change is tried again.
    if (generated.capacity) {
      const kept = await keptBack(ctx.db, generated.name, plan.id);
      ctx.write(guardStatement("claimed", generated.name, plan.id, plan.claimed + kept));
    }
    if (plan.action === "update") {
      await records().update(ctx, generated, plan.id, plan.values, {
        by: "host",
        // A handed record names a series made in this batch, checked as it was made.
        ...(plan.handed ? { checkReferences: false } : {}),
        copied:
          plan.handed && handTo
            ? occurrenceSources(
                def,
                object.name,
                handTo.id,
                handTo.values,
                Object.keys(plan.values),
              )
            : occurrenceSources(def, object.name, id, after, Object.keys(plan.values)),
      });
      // Its date's key moves with it, so the new day is not made a second time; a handed record's
      // key becomes the other series'.
      if (plan.moveTo || (plan.handed && handTo)) {
        ctx.write(
          ctx.db
            .updateTable("core_recurrence_occurrence")
            .set({
              ...(plan.moveTo ? { local_date: plan.moveTo } : {}),
              ...(plan.handed && handTo ? { series_id: handTo.id } : {}),
            })
            .where("object_type", "=", generated.name)
            .where("record_id", "=", plan.id),
        );
      }
    } else if (plan.action === "cancel" && stateField) {
      await records().update(ctx, generated, plan.id, { [stateField]: def.cancel }, { by: "host" });
    } else {
      // Removed, and its date's key with it: the date can be made again if the rule returns to it.
      await records().remove(ctx, generated, plan.id);
      batch.removed.set(recordKey(generated.name, plan.id), {
        series: recordKey(object.name, id),
        date: plan.date,
        version: versions.get(plan.id) ?? 0,
      });
      ctx.write(
        ctx.db
          .deleteFrom("core_recurrence_occurrence")
          .where("object_type", "=", generated.name)
          .where("record_id", "=", plan.id),
        clearExceptionsStatement(generated.name, plan.id),
      );
    }
  }
}

/** Places people hold and have taken on a record (0 when its object has no capacity). */
export async function claimedOn(ctx: HandlerContext, object: ObjectDefinition, id: string) {
  if (!object.capacity) return 0;
  const row = await ctx.db
    .selectFrom("core_capacity")
    .select(["held", "taken"])
    .where("object_type", "=", object.name)
    .where("record_id", "=", id)
    .executeTakeFirst();
  return row ? row.held + row.taken - (await keptBack(ctx.db, object.name, id)) : 0;
}

/** A closure's valid range, or null. */
function rangeOf(
  closure: { from: string; until: string },
  values: Record<string, unknown> | null,
): { from: string; until: string } | null {
  if (!values) return null;
  const from = text(values[closure.from]);
  const until = text(values[closure.until]);
  if (!from || !until || !parseLocalDate(from) || !parseLocalDate(until) || until < from) {
    return null;
  }
  return { from, until };
}

/** A future record a closure cancels, with who has a place on it. */
interface ClosureTarget {
  generated: ObjectDefinition;
  stateField: string;
  cancel: string;
  /** The closure's field each of the record's own that says why is taken from (`closures.copy`). */
  told: Record<string, string>;
  id: string;
  date: string;
  claimed: number;
  followers: number;
}

/**
 * The future records that closing the range `after` gives cancels, of every object a series with
 * this closure object generates, less those the range `before` gives already covered.
 */
async function closureTargets(
  ctx: HandlerContext,
  object: ObjectDefinition,
  before: Record<string, unknown> | null,
  after: Record<string, unknown>,
): Promise<ClosureTarget[]> {
  const { timezone } = await loadGeneralSettings(ctx.db);
  const seen = new Set<string>();
  const targets: ClosureTarget[] = [];
  for (const def of closuresOf(object.name)) {
    const closure = def.closures;
    if (!closure || seen.has(def.generates)) continue;
    seen.add(def.generates);
    const range = rangeOf(closure, after);
    const old = rangeOf(closure, before);
    if (!range) continue;
    const at = closure.at ? closureAt(after[closure.at]) : [];
    const atBefore = closure.at ? closureAt(before?.[closure.at]) : [];
    if (
      old &&
      old.from === range.from &&
      old.until === range.until &&
      [...at].sort().join() === [...atBefore].sort().join()
    ) {
      continue;
    }
    const generated = generatedOf(def);
    const startsCol = generated.fields.find((f) => f.name === def.into.starts)?.column;
    const stateField = generated.states?.field;
    const stateCol = generated.fields.find((f) => f.name === stateField)?.column;
    if (!startsCol || !stateField || !stateCol) continue;
    const zoneCol = def.into.zone
      ? generated.fields.find((f) => f.name === def.into.zone)?.column
      : undefined;
    const located = generated.located?.via ? undefined : generated.located?.field;
    const placeCol = generated.fields.find((f) => f.name === located)?.column;
    // Only from states the host may move into the cancel state (a final state is left alone).
    const movable = [...cancellableFrom(generated, def.cancel)];
    if (!movable.length) continue;
    // A record's local date is in its own zone; the text range is two days wider either side to
    // cover every offset, and each record's date is then worked out exactly.
    const now = Date.parse(ctx.now);
    const rows = (await (ctx.db as AnyDb)
      .selectFrom(visibleSource(ctx, generated))
      .select([
        "id",
        `${startsCol} as starts`,
        ...(zoneCol ? [`${zoneCol} as zone`] : []),
        ...(placeCol ? [`${placeCol} as place`] : []),
      ])
      .where(startsCol, ">=", addDaysToDate(range.from, -2))
      .where(startsCol, "<", addDaysToDate(range.until, 3))
      .where(stateCol, "in", movable)
      .execute()) as {
      id: string;
      starts: string | null;
      zone?: string | null;
      place?: string | null;
    }[];
    for (const row of rows) {
      const starts = Date.parse(row.starts ?? "");
      if (!(starts > now)) continue;
      const date = localParts(starts, row.zone || timezone).date;
      if (date < range.from || date > range.until) continue;
      const place = row.place ?? null;
      if (!shuts(at, place)) continue;
      if (old && date >= old.from && date <= old.until && shuts(atBefore, place)) continue;
      const claimed = await claimedOn(ctx, generated, row.id);
      const followers = await followersOn(ctx, generated.name, row.id);
      targets.push({
        generated,
        stateField,
        cancel: def.cancel,
        told: closure.copy ?? {},
        id: row.id,
        date,
        claimed,
        followers,
      });
    }
  }
  return targets;
}

/**
 * A closure written (ADR 0500): the future records it newly covers, of every object a series
 * with this closure object generates, are cancelled as the host (one-off records too). A
 * closure's dates are local dates, from and until inclusive, each record's in its own zone
 * (`into.zone`; the organisation's when it has none). An edit that leaves the dates as they were
 * cancels nothing (a class staff reopened stays open); a changed range cancels only the dates it
 * did not cover before. Shortening or deleting a closure brings nothing back: dates never made are
 * made by the next run. Cancelling records with places taken is refused unless `confirm` is their
 * count (`recurring.close`, destructive: an AI asks, a person approves).
 */
export async function closureWritten(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
  before: Record<string, unknown> | null,
  after: Record<string, unknown>,
  confirm?: number,
): Promise<void> {
  if (!closuresOf(object.name).length) return;
  const targets = await closureTargets(ctx, object, before, after);
  assertConfirmed(
    targets
      .filter((t) => t.claimed > 0 || t.followers > 0)
      .map((t) => ({
        id: t.id,
        date: t.date,
        action: "cancel",
        claimed: t.claimed,
        followers: t.followers,
      })),
    confirm,
    "of the records this closure covers",
    "recurring.close",
  );
  for (const t of targets) {
    if (t.generated.capacity) {
      const kept = await keptBack(ctx.db, t.generated.name, t.id);
      ctx.write(guardStatement("claimed", t.generated.name, t.id, t.claimed + kept));
    }
    // Why is the closure's own words, so their mark is too (ADR 0590): a person's reason is emailed.
    const why = Object.entries(t.told).map(([to, from]) => ({
      to,
      from,
      value: after[from] ?? null,
    }));
    await records().update(
      ctx,
      t.generated,
      t.id,
      { ...Object.fromEntries(why.map((w) => [w.to, w.value])), [t.stateField]: t.cancel },
      {
        by: "host",
        copied: Object.fromEntries(
          why.map((w) => [w.to, [{ object: object.name, id, field: w.from, value: w.value }]]),
        ),
      },
    );
  }
}

/** A closure object of the installed schedules, by the fields that say when it is shut. */
export interface ClosureObject {
  object: ObjectDefinition;
  from: string;
  until: string;
  /** The relation naming the locations it shuts, when it can shut only some (ADR 2285). */
  at?: string | undefined;
  /** Its text fields that say why to whoever had a place (`closures.copy`). */
  said: string[];
}

/** Every closure object of the installed schedules, each once (stage 145). */
export function closureObjects(): ClosureObject[] {
  const out = new Map<string, ClosureObject>();
  for (const { recurring } of listObjects()) {
    const object = recurring?.closures ? getObject(recurring.closures.object) : undefined;
    if (!recurring?.closures || !object || out.has(object.name)) continue;
    out.set(object.name, {
      object,
      from: recurring.closures.from,
      until: recurring.closures.until,
      at: recurring.closures.at,
      said: Object.values(recurring.closures.copy ?? {}).filter(
        (name) => object.fields.find((f) => f.name === name)?.type === "text",
      ),
    });
  }
  return [...out.values()];
}

/** What closing one date would do (stage 145): what is on, and what is asked about. */
export interface ClosurePreview {
  /** What the schedules hold on the date, made already or still to be made. */
  count: number;
  /** How many of them somebody has a place on: the count `recurring.close` takes as `confirm`. */
  confirm: number;
  /** How many people's records (bookings) go with them. */
  followers: number;
  /** The generated object's words, for one and for many. */
  label: string;
  plural: string;
}

/**
 * What a closure of `object` on `date` alone would cancel or keep from being made. Counts the
 * dates a series has not reached yet: a holiday months ahead has no records of its own, and the
 * closure is what stops them. Null when nothing the closure covers is generated here.
 */
export async function closurePreview(
  ctx: HandlerContext,
  closure: ClosureObject,
  date: string,
  location?: string,
): Promise<ClosurePreview | null> {
  const defs = closuresOf(closure.object.name);
  const first = defs[0];
  if (!first) return null;
  const targets = await closureTargets(ctx, closure.object, null, {
    [closure.from]: date,
    [closure.until]: date,
    ...(closure.at && location ? { [closure.at]: [location] } : {}),
  });
  const generated = generatedOf(first);
  const asked = targets.filter((t) => t.claimed > 0 || t.followers > 0);
  let count = targets.length;
  const { timezone } = await loadGeneralSettings(ctx.db);
  for (const object of listObjects()) {
    const def = object.recurring;
    if (def?.closures?.object !== closure.object.name) continue;
    const made = new Set(
      (
        await ctx.db
          .selectFrom("core_recurrence_occurrence")
          .select("series_id")
          .where("series_object", "=", object.name)
          .where("local_date", "=", date)
          .execute()
      ).map((r) => r.series_id),
    );
    /** Whether a location is shut that day already, by location. */
    const shut = new Map<string | null, boolean>();
    let cursor: string | undefined;
    do {
      const page = await ctx.records.list(object.name, {
        limit: LIST_MAX_LIMIT,
        ...(cursor ? { cursor } : {}),
      });
      for (const series of page.items) {
        if (made.has(series.id) || isEnded(def, series.values)) continue;
        const at = await locationOfRecord(ctx, object, series.values);
        if (closure.at && location && at !== location) continue;
        if (!shut.has(at)) {
          shut.set(at, (await closureRanges(ctx, def, date, date, at)).length > 0);
        }
        if (shut.get(at)) continue;
        const rule = ruleOf(def, series.values, timezone);
        if (rule && ruleIncludes(rule, date)) {
          if (occurrenceOn(rule, date).starts > Date.parse(ctx.now)) count += 1;
        }
      }
      cursor = page.nextCursor ?? undefined;
    } while (cursor);
  }
  return {
    count,
    confirm: asked.length,
    followers: asked.reduce((sum, t) => sum + t.followers, 0),
    label: generated.label,
    plural: generated.plural ?? generated.label,
  };
}

/** Refuses a recurring operation on an object that has no schedule. */
export function requireSeriesObject(name: string): ObjectDefinition {
  const object = getObject(name);
  if (!object?.recurring) {
    throw new ValidationError(`${name} has no recurring schedule`, { field: "object" });
  }
  return object;
}

/** Refuses `recurring.close` on an object that is no schedule's closures. */
export function requireClosureObject(name: string): ObjectDefinition {
  const object = getObject(name);
  if (!object || !closuresOf(name).length) {
    throw new ValidationError(`${name} is not the closures of a recurring schedule`, {
      field: "object",
    });
  }
  return object;
}

// When a place is open, and when someone is on (stage 145, ADR 2050): the shapes, and the
// arithmetic. Pure: no database, no clock of its own. Everything is said in the location's own
// wall clock and turned into instants on the fly (time/local.ts), so 6:00 am is 6:00 am on both
// sides of a clock change and "open now" is right on the night the clocks move.
//
// - A **stretch** is some weekdays with a from and a to. One that ends at or before it starts runs
//   into the next day; one that ends when it starts is the whole 24 hours.
// - A **weekly** shape is a list of stretches. `null` is "not set", which is not the same as an
//   empty list ("never"): a business that has said nothing is told nothing.
// - A **special day** stands in place of the weekly shape for the stretches that start on its date.
//   A stretch of the day before still runs into it.
// - "Staffed" and a thing's own hours never reach past the hours the place is open, on any day.
//   Where nobody has said when it is open, they are taken as they stand.
import { z } from "zod";
import { addDaysToDate } from "../automations/cron.ts";
import { type Range, WEEKDAYS } from "../staffing/hours.ts";
import {
  isoWeekday,
  localParts,
  parseLocalTime,
  wallClockOf,
  wallClockToInstant,
} from "../time/local.ts";

export const TIME = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "A time is HH:MM, 00:00 to 23:59")
  .describe("A time on the location's own clock, HH:MM");

/** The most stretches one weekly shape holds: seven days of several each. */
export const STRETCHES_MAX = 50;

export const spanSchema = z.object({
  from: TIME,
  to: TIME.describe(
    "HH:MM. At or before `from`, it runs into the next day; the same as `from` is 24 hours",
  ),
});
export type Span = z.infer<typeof spanSchema>;

export const stretchSchema = spanSchema.extend({
  days: z
    .array(z.enum(WEEKDAYS))
    .min(1)
    .max(7)
    .transform((days) => WEEKDAYS.filter((d) => days.includes(d)))
    .describe("The weekdays it starts on"),
});
export type Stretch = z.infer<typeof stretchSchema>;

export const weeklySchema = z.array(stretchSchema).max(STRETCHES_MAX);
export type Weekly = Stretch[];

/** 24 hours, every day. */
export const ALWAYS: Weekly = [{ days: [...WEEKDAYS], from: "00:00", to: "00:00" }];

export const DAY_AS = ["usual", "hours", "closed"] as const;

/** How one of a special day's two shapes stands. */
export interface DayHours {
  as: (typeof DAY_AS)[number];
  /** For `hours`. */
  hours: Span[];
}

/** One date that differs. `things` names records shut, or not, that day by `object:id`. */
export interface DayRule {
  open: DayHours;
  staffed: DayHours;
  things: ReadonlyMap<string, "usual" | "closed">;
}

/** Everything the answer for one location is worked out from. */
export interface HoursModel {
  zone: string;
  open: Weekly | null;
  staffed: Weekly | null;
  /** By local date. */
  days: ReadonlyMap<string, DayRule>;
}

/** What a record that keeps hours goes by. */
export type ThingHours =
  | { as: "business"; key: string }
  | { as: "staffed"; key: string }
  | { as: "own"; key: string; own: Weekly | null };

export const thingKey = (object: string, id: string) => `${object}:${id}`;

function spanRange(date: string, span: Span, zone: string): Range {
  const from = parseLocalTime(span.from) ?? 0;
  const to = parseLocalTime(span.to) ?? 0;
  const end = to > from ? date : addDaysToDate(date, 1);
  return {
    starts: wallClockToInstant(wallClockOf(date, from), zone) / 1000,
    ends: wallClockToInstant(wallClockOf(end, to), zone) / 1000,
  };
}

/** In order, touching and overlapping ones joined. */
export function joined(ranges: readonly Range[]): Range[] {
  const out: Range[] = [];
  for (const r of [...ranges].sort((a, b) => a.starts - b.starts)) {
    const last = out[out.length - 1];
    if (r.ends <= r.starts) continue;
    if (last && r.starts <= last.ends) last.ends = Math.max(last.ends, r.ends);
    else out.push({ ...r });
  }
  return out;
}

/** The parts of `ranges` inside `within`. */
function clipped(ranges: readonly Range[], within: readonly Range[]): Range[] {
  return joined(
    ranges.flatMap((r) =>
      within.map((w) => ({
        starts: Math.max(r.starts, w.starts),
        ends: Math.min(r.ends, w.ends),
      })),
    ),
  );
}

/** The stretches of `weekly` that start on `date`; null when it was never set. */
function weeklyOn(weekly: Weekly | null, date: string, zone: string): Range[] | null {
  if (!weekly) return null;
  const day = WEEKDAYS[isoWeekday(date) - 1];
  return joined(
    weekly.filter((s) => s.days.some((d) => d === day)).map((s) => spanRange(date, s, zone)),
  );
}

function dayOn(hours: DayHours, weekly: Weekly | null, date: string, zone: string) {
  if (hours.as === "closed") return [];
  if (hours.as === "hours") return joined(hours.hours.map((s) => spanRange(date, s, zone)));
  return weeklyOn(weekly, date, zone);
}

/** When the place is open, for the stretches that start on `date`; null: nobody has said. */
export function openOn(model: HoursModel, date: string): Range[] | null {
  const rule = model.days.get(date);
  return rule
    ? dayOn(rule.open, model.open, date, model.zone)
    : weeklyOn(model.open, date, model.zone);
}

/**
 * `ranges`, which start on `date`, kept inside the hours the place is open. The day before and the
 * day after count too: either's opening may hold part of a stretch that crosses midnight.
 */
function whileOpen(model: HoursModel, date: string, ranges: Range[] | null): Range[] | null {
  if (!ranges || openOn(model, date) === null) return ranges;
  const near = [addDaysToDate(date, -1), date, addDaysToDate(date, 1)];
  return clipped(ranges, joined(near.flatMap((d) => openOn(model, d) ?? [])));
}

/** When someone is on, for the stretches that start on `date`; null: nobody has said. */
export function staffedOn(model: HoursModel, date: string): Range[] | null {
  const rule = model.days.get(date);
  const staffed = rule
    ? dayOn(rule.staffed, model.staffed, date, model.zone)
    : weeklyOn(model.staffed, date, model.zone);
  return whileOpen(model, date, staffed);
}

/** When a record that keeps hours is open, for the stretches that start on `date`. */
export function thingOn(model: HoursModel, thing: ThingHours, date: string): Range[] | null {
  const rule = model.days.get(date);
  const named = rule?.things.get(thing.key);
  if (named === "closed") return [];
  if (thing.as === "business") return openOn(model, date);
  if (thing.as === "staffed") return staffedOn(model, date);
  // Its own hours: shut on a day the place is shut or nobody is on, unless that day says it keeps
  // its usual ones, and never open while the place is not.
  if (rule && !named && (rule.open.as === "closed" || rule.staffed.as === "closed")) return [];
  return whileOpen(model, date, weeklyOn(thing.own, date, model.zone));
}

/** Whether something is on now, and when that next changes. */
export interface HoursState {
  /** Null: nobody has said. */
  now: boolean | null;
  /** The instant it next changes, or null when it never does (or nobody has said). */
  changesAt: string | null;
  /** On at every hour of the usual week. */
  always: boolean;
}

/** How far ahead the usual week is read: eight days hold every weekday and its overnight end. */
const WEEK_AHEAD = 8;

/** Whether the stretches cover the usual week from end to end. */
function coversWeek(on: (date: string) => Range[] | null, from: string, zone: string): boolean {
  const days = Array.from({ length: WEEK_AHEAD + 1 }, (_, i) => addDaysToDate(from, i - 1));
  const ranges = joined(days.flatMap((d) => on(d) ?? []));
  const start = wallClockToInstant(wallClockOf(from, 0), zone) / 1000;
  const end = wallClockToInstant(wallClockOf(addDaysToDate(from, 7), 0), zone) / 1000;
  return ranges.some((r) => r.starts <= start && r.ends >= end);
}

/**
 * The state at `at` (ms) of what `on` gives for each date. The usual week is read eight days
 * ahead; if nothing changes in it, nothing can before the next special day, so only the days
 * around those are read after it.
 */
export function stateAt(
  model: HoursModel,
  at: number,
  on: (model: HoursModel, date: string) => Range[] | null,
): HoursState {
  const now = at / 1000;
  const today = localParts(at, model.zone).date;
  const usual = { ...model, days: new Map() };
  const always = coversWeek((date) => on(usual, date), today, model.zone);
  const yesterday = addDaysToDate(today, -1);
  const running = (on(model, yesterday) ?? []).some((r) => r.starts <= now && now < r.ends);
  if (on(model, today) === null && !running) return { now: null, changesAt: null, always: false };

  const read = new Set<string>();
  for (let i = -1; i <= WEEK_AHEAD; i++) read.add(addDaysToDate(today, i));
  // The day before a special day, and the week after it: whatever it changes has ended by then.
  for (const date of [...model.days.keys()].sort()) {
    if (date < today) continue;
    for (let i = -1; i <= WEEK_AHEAD; i++) read.add(addDaysToDate(date, i));
  }
  const dates = [...read].sort();
  let open: boolean | null = null;
  let changes: number | null = null;
  // Runs of dates one after the other are read as one piece; a gap between runs is weeks that
  // hold no special day, which are as the usual week is.
  let run: string[] = [];
  const pieces: string[][] = [];
  for (const date of dates) {
    const last = run[run.length - 1];
    if (last && addDaysToDate(last, 1) !== date) {
      pieces.push(run);
      run = [];
    }
    run.push(date);
  }
  if (run.length) pieces.push(run);
  for (const piece of pieces) {
    const first = piece[0] as string;
    const last = piece[piece.length - 1] as string;
    // Only what is certain inside the piece: from its second day's start (the first is read for
    // what runs over from it) to its last day's start.
    const from = wallClockToInstant(wallClockOf(addDaysToDate(first, 1), 0), model.zone) / 1000;
    const until = wallClockToInstant(wallClockOf(last, 0), model.zone) / 1000;
    const ranges = joined(piece.flatMap((d) => on(model, d) ?? []));
    if (open === null) open = ranges.some((r) => r.starts <= now && now < r.ends);
    const edges = ranges
      .flatMap((r) => (open ? [r.ends] : [r.starts]))
      .filter((edge) => edge > now && edge >= from && edge < until)
      .sort((a, b) => a - b);
    // In a later piece the state may already differ at its start (a day shut from midnight).
    const heldAtStart = ranges.some((r) => r.starts <= from && from < r.ends);
    if (piece !== pieces[0] && heldAtStart !== open) changes = from;
    else changes = edges[0] ?? null;
    if (changes !== null) break;
  }
  return {
    now: open,
    changesAt: changes === null ? null : new Date(changes * 1000).toISOString(),
    always,
  };
}

/** A range as the times it reads on the location's clock, for a date's list. */
export function spanOf(range: Range, zone: string): Span {
  const clock = (seconds: number) => {
    const p = localParts(seconds * 1000, zone);
    return `${String(p.hour).padStart(2, "0")}:${String(p.minute).padStart(2, "0")}`;
  };
  return { from: clock(range.starts), to: clock(range.ends) };
}

/** What a date's stretches read as: null when nobody has said. */
export function spansOf(ranges: readonly Range[] | null, zone: string): Span[] | null {
  return ranges ? ranges.map((r) => spanOf(r, zone)) : null;
}

/** Whether a list of spans overlaps itself on one day (a from inside another's times). */
export function overlapping(spans: readonly Span[]): boolean {
  const minutes = spans
    .map((s) => {
      const from = parseLocalTime(s.from) ?? 0;
      const to = parseLocalTime(s.to) ?? 0;
      return { from, to: to > from ? to : to + 24 * 60 };
    })
    .sort((a, b) => a.from - b.from);
  return minutes.some((m, i) => i > 0 && m.from < (minutes[i - 1]?.to ?? 0));
}

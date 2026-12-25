// Wall clocks and instants in a time zone. The first part (the zone's offset, a real wall clock)
// was private to subscriptions/offers.ts (`paidUpMoment`) and is moved here unchanged, shared with
// stage 31's timetable; below it, what the allowance's periods need (stage 32b, ADR 0493).

/** The offset of `timeZone` from UTC at `at`, in milliseconds. */
export function zoneOffset(at: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(at));
  const n = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return Date.UTC(n("year"), n("month") - 1, n("day"), n("hour"), n("minute"), n("second")) - at;
}

/** Whether these are a real day and time (no 30 February, no 24:00), checked by a round trip. */
export function realWallClock(y: number, m: number, d: number, h = 0, mi = 0, s = 0): boolean {
  const at = new Date(Date.UTC(y, m - 1, d, h, mi, s));
  return (
    at.getUTCFullYear() === y &&
    at.getUTCMonth() === m - 1 &&
    at.getUTCDate() === d &&
    at.getUTCHours() === h &&
    at.getUTCMinutes() === mi &&
    at.getUTCSeconds() === s
  );
}

// --- Wall clocks to instants and back (stage 32b, ADR 0493) --------------------------------------
//
// A wall-clock time in a zone (06:00 in Australia/Sydney on a date) is turned into the instant it
// names, across a change of clocks; an instant is read back as its zone's date, weekday and minute
// of the day. Where a wall clock is not one instant:
//   - a time that does not exist (02:30 on the morning clocks go forward) moves forward by the
//     gap: it is read with the offset in force before the change (03:30 after it);
//   - a time that happens twice (01:30 on the morning clocks go back) is the first of the two.

const offsetFormatters = new Map<string, Intl.DateTimeFormat>();

function offsetFormatter(timeZone: string): Intl.DateTimeFormat {
  let f = offsetFormatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      weekday: "short",
    });
    offsetFormatters.set(timeZone, f);
  }
  return f;
}

/** A wall clock: a date and a time of day, with no zone. Months and days count from 1. */
export interface WallClock {
  year: number;
  month: number;
  day: number;
  hour?: number;
  minute?: number;
  second?: number;
}

/** What an instant reads as in a zone. `weekday` is ISO: 1 is Monday, 7 is Sunday. */
export interface LocalParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  weekday: number;
  /** `YYYY-MM-DD`. */
  date: string;
  /** Minutes since the local midnight, 0 to 1439. */
  minuteOfDay: number;
}

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const pad = (n: number) => String(n).padStart(2, "0");

/** The date, time and weekday of the instant `at` (ms since the epoch) in `timeZone`. */
export function localParts(at: number | Date | string, timeZone: string): LocalParts {
  const ms = typeof at === "number" ? at : new Date(at).getTime();
  const parts = Object.fromEntries(
    offsetFormatter(timeZone)
      .formatToParts(new Date(ms))
      .map((p) => [p.type, p.value]),
  );
  const year = Number(parts.year);
  const month = Number(parts.month);
  const day = Number(parts.day);
  const hour = Number(parts.hour) % 24;
  const minute = Number(parts.minute);
  const second = Number(parts.second);
  return {
    year,
    month,
    day,
    hour,
    minute,
    second,
    weekday: WEEKDAYS.indexOf(String(parts.weekday)) + 1,
    date: `${year}-${pad(month)}-${pad(day)}`,
    minuteOfDay: hour * 60 + minute,
  };
}

const HOUR = 3_600_000;

/**
 * The instant (ms since the epoch) a wall clock names in `timeZone`. A time skipped by a change
 * of clocks moves forward by the gap; a time that happens twice is the first.
 */
export function wallClockToInstant(wall: WallClock, timeZone: string): number {
  const asUtc = Date.UTC(
    wall.year,
    wall.month - 1,
    wall.day,
    wall.hour ?? 0,
    wall.minute ?? 0,
    wall.second ?? 0,
  );
  // The offsets either side of any change near this time: a change of clocks is at most a few
  // hours, and never two within a day.
  const before = zoneOffset(asUtc - 14 * HOUR, timeZone);
  const after = zoneOffset(asUtc + 14 * HOUR, timeZone);
  const reads = (at: number) => {
    const p = localParts(at, timeZone);
    return (
      Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) ===
      asUtc - (((asUtc % 1000) + 1000) % 1000)
    );
  };
  const candidates = [asUtc - before, asUtc - after].filter(reads).sort((a, b) => a - b);
  // A skipped time: read it with the offset before the change, which lands past the gap.
  return candidates[0] ?? asUtc - before;
}

/** The ISO string of `wallClockToInstant`. */
export function wallClockToIso(wall: WallClock, timeZone: string): string {
  return new Date(wallClockToInstant(wall, timeZone)).toISOString();
}

/** The local date `days` after `date` (`YYYY-MM-DD`), as a wall clock at midnight. */
export function addLocalDays(date: { year: number; month: number; day: number }, days: number) {
  const at = new Date(Date.UTC(date.year, date.month - 1, date.day + days));
  return { year: at.getUTCFullYear(), month: at.getUTCMonth() + 1, day: at.getUTCDate() };
}

// --- Local dates as text (stage 31, ADR 0500) -----------------------------------------------------
//
// What `recurring`, closures and booking windows add, in terms of the helpers above: dates as
// `YYYY-MM-DD` text (the occurrence key), local times as `HH:MM`, and whole local days before an
// instant at the same time of day.

/** A `YYYY-MM-DD` date's parts, or null when it is not a real date. */
export function parseLocalDate(date: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  return realWallClock(year, month, day) ? { year, month, day } : null;
}

function requireDate(date: string) {
  const parts = parseLocalDate(date);
  if (!parts) throw new RangeError(`Not a date: ${date}`);
  return parts;
}

/** `HH:MM` (00:00 to 23:59) as minutes of the day, or null. */
export function parseLocalTime(time: string): number | null {
  const match = /^(\d{2}):(\d{2})$/.exec(time.trim());
  if (!match) return null;
  const [h, mi] = [Number(match[1]), Number(match[2])];
  return h < 24 && mi < 60 ? h * 60 + mi : null;
}

/** The wall clock of a `YYYY-MM-DD` date at `minutes` past its midnight. */
export function wallClockOf(date: string, minutes: number): WallClock {
  return { ...requireDate(date), hour: Math.floor(minutes / 60), minute: minutes % 60 };
}

/** The ISO weekday of a `YYYY-MM-DD` date: 1 is Monday, 7 is Sunday. */
export function isoWeekday(date: string): number {
  const d = requireDate(date);
  const day = new Date(Date.UTC(d.year, d.month - 1, d.day)).getUTCDay();
  return day === 0 ? 7 : day;
}

/**
 * The instant `days` local days before `at` (after, when negative), at the same wall clock in
 * `timeZone`, seconds and milliseconds kept: "opens 7 days before" is 06:00 a week earlier across
 * a change of clocks. With `atMinute` (minutes from local midnight) that day at that time instead:
 * 480 is 8:00 am there, whatever the clocks did between.
 */
export function localDaysBefore(
  at: number,
  days: number,
  timeZone: string,
  atMinute?: number | null,
): number {
  const p = localParts(at, timeZone);
  const date = addLocalDays(p, -days);
  if (atMinute !== undefined && atMinute !== null) {
    const time = { hour: Math.floor(atMinute / 60), minute: atMinute % 60, second: 0 };
    return wallClockToInstant({ ...date, ...time }, timeZone);
  }
  const ms = ((at % 1000) + 1000) % 1000;
  const wall = { ...date, hour: p.hour, minute: p.minute, second: p.second };
  return wallClockToInstant(wall, timeZone) + ms;
}

// --- The business's day (stage 60 step 1, ADR 0871) ----------------------------------------------
//
// A local date's [from, to) as instants: from its first instant to the next date's first, so a day
// across a change of clocks is 23 or 25 hours. Dashboards' date windows (issue #306), Today's
// items and Finance reports' days all resolve through this.

/** The first instant (ms) of a local date in `timeZone`; month and day may overflow (day 0, 32). */
export function localDateStart(
  date: { year: number; month: number; day: number },
  timeZone: string,
): number {
  return wallClockToInstant(addLocalDays(date, 0), timeZone);
}

/** A local date as `[from, to)` ISO instants, and the date itself (`YYYY-MM-DD`). */
export interface LocalDay {
  date: string;
  from: string;
  to: string;
}

/**
 * The local day `offsetDays` after the one `now` falls on in `timeZone` (before, when negative):
 * `localDay(now, zone)` is today, `-1` yesterday, `-7` the same day last week.
 */
export function localDay(now: number | Date | string, timeZone: string, offsetDays = 0): LocalDay {
  const date = addLocalDays(localParts(now, timeZone), offsetDays);
  return {
    date: `${date.year}-${pad(date.month)}-${pad(date.day)}`,
    from: new Date(localDateStart(date, timeZone)).toISOString(),
    to: new Date(localDateStart(addLocalDays(date, 1), timeZone)).toISOString(),
  };
}

/** An ISO instant as unix seconds (rounded down); null for anything that is not one. */
export const instantSeconds = (value: unknown): number | null => {
  const ms = typeof value === "string" ? Date.parse(value) : Number.NaN;
  return Number.isFinite(ms) ? Math.floor(ms / 1000) : null;
};

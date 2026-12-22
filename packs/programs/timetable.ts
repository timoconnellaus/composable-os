// Class programs and the timetable (stage 93 step 20, ADR 1290), as pure functions the tools and
// the screens share. A class program's week has sessions numbered 1, 2, 3; each weekly class of
// the timetable (Bookings' series) runs one number, set by Programs' own field on it
// (`programs.sessionNumber`, empty is 1); a class type runs a queue of programs, each from a start
// week. Nothing here reads or writes: the tools read the records and pass them in.
import { type Layout, type Session, type Week, weeksAsRun } from "./layout.ts";

// --- The gym's phases (stage 93 step 21, ADR 1300) ---------------------------------------------------

/** The colours a phase may take: the shared parts' kind colours, and grey. */
export const PHASE_COLOURS = [
  "sky",
  "emerald",
  "violet",
  "amber",
  "rose",
  "teal",
  "orange",
  "indigo",
  "grey",
] as const;
export type PhaseColour = (typeof PHASE_COLOURS)[number];
/** A phase's colours as its field's options. */
export const PHASE_COLOUR_OPTIONS = PHASE_COLOURS.map((value) => ({
  value,
  label: `${value.charAt(0).toUpperCase()}${value.slice(1)}`,
}));

/** The phases a new gym starts with (decision 47). Seeds: applied once, then the gym's own. */
export const PHASE_SEEDS: Record<string, Record<string, unknown>> = {
  base: { name: "Base", colour: "sky", purpose: "Steady volume to build on", order: 0 },
  build: { name: "Build", colour: "emerald", purpose: "More sets, harder levels", order: 1 },
  peak: { name: "Peak", colour: "violet", purpose: "The hardest weeks", order: 2 },
  deload: { name: "Deload", colour: "amber", purpose: "Lighter weeks to recover", order: 3 },
  test: { name: "Test", colour: "rose", purpose: "Testing where each person is", order: 4 },
};

// --- Dates and weekdays --------------------------------------------------------------------------

/** Bookings' weekday values (a series' `weekdays`), Monday first. */
export const WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
export type Weekday = (typeof WEEKDAYS)[number];

const DAY_MS = 86_400_000;
const dayNumber = (date: string) => Date.parse(`${date}T00:00:00Z`) / DAY_MS;

/** A date `days` later (YYYY-MM-DD). */
export function addDays(date: string, days: number): string {
  return new Date((dayNumber(date) + days) * DAY_MS).toISOString().slice(0, 10);
}

/** The weekday of a date: `mon` … `sun`. */
export function weekdayOf(date: string): Weekday {
  // 1970-01-01 was a Thursday.
  const i = (((Math.floor(dayNumber(date)) + 3) % 7) + 7) % 7;
  return WEEKDAYS[i] as Weekday;
}

/** The clock time "HH:MM" of an instant in a zone (UTC when the zone is unknown). */
export function timeInZone(at: Date, zone: string | null | undefined): string {
  const read = (timeZone: string) =>
    new Intl.DateTimeFormat("en-GB", {
      timeZone,
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).format(at);
  try {
    return read(zone || "UTC");
  } catch {
    return read("UTC");
  }
}

/**
 * A moment's calendar date (`2027-01-11`) in a time zone: the gym's day, which at nine on a Monday
 * morning in Sydney is not UTC's (still Sunday). An unknown zone reads as UTC.
 */
export function dateInZone(at: Date, zone: string | null | undefined): string {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: zone || "UTC",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(at);
    const part = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
    return `${part("year")}-${part("month")}-${part("day")}`;
  } catch {
    return at.toISOString().slice(0, 10);
  }
}

/** The Monday of a date's week. */
export function mondayOf(date: string): string {
  return addDays(date, -WEEKDAYS.indexOf(weekdayOf(date)));
}

/**
 * The Monday a class's next program is offered from on a plan showing `from` up to `until`: the
 * week after its last program ends (`after`; none: this week), never a week before this one, and
 * the first week shown when that is later. Null when it is past what is shown.
 */
export function offeredStart(
  after: string | null,
  thisWeek: string,
  from: string,
  until: string,
): string | null {
  const earliest = [after ?? thisWeek, thisWeek, from].sort().at(-1) as string;
  const monday = mondayOf(earliest) === earliest ? earliest : addDays(mondayOf(earliest), 7);
  return monday < until ? monday : null;
}

/** The week of a program started on `start` that `date` falls in, 1 the first; null before it. */
export function weekOfProgram(start: string, date: string): number | null {
  const days = Math.round(dayNumber(date) - dayNumber(start));
  return days < 0 ? null : Math.floor(days / 7) + 1;
}

// --- Weekly classes ------------------------------------------------------------------------------

/** A weekly class of the timetable as these functions read it. */
export interface SeriesShape {
  id: string;
  title: string | null;
  classType: string | null;
  weekdays: readonly string[];
  time: string | null;
  firstDate: string | null;
  lastDate: string | null;
  state: string | null;
  /** Programs' field on it: the session it runs; null runs 1. */
  sessionNumber: number | null;
}

/** The session a weekly class runs: its number, or 1 when it names none. */
export function sessionNumberOf(series: Pick<SeriesShape, "sessionNumber">): number {
  return series.sessionNumber ?? 1;
}

/** Whether a weekly class makes a class on a date: live, in its dates, on that weekday. */
export function runsOn(series: SeriesShape, date: string): boolean {
  if (series.state === "ended") return false;
  if (series.firstDate && date < series.firstDate) return false;
  if (series.lastDate && date > series.lastDate) return false;
  return series.weekdays.includes(weekdayOf(date));
}

/**
 * How a person reads a class's session (decision 44): "Handstands 1 · Press day", the session's
 * name after its number. A week with one session reads as the class type alone, "Bodyweight"
 * (with its name after it when it has one).
 */
export function sessionLabel(s: {
  classTypeName: string | null;
  number: number;
  name?: string | null;
  sessionsInWeek: number;
}): string {
  const type = s.classTypeName?.trim() || "Class";
  const head = s.sessionsInWeek <= 1 ? type : `${type} ${s.number}`;
  return s.name?.trim() ? `${head} · ${s.name.trim()}` : head;
}

// --- A class type's queue --------------------------------------------------------------------------

/** A queued class program as these functions read it. */
export interface QueuedShape {
  id: string;
  startDate: string;
  endDate: string | null;
  state: string | null;
}

/**
 * The program of a class type's queue that runs on a date: the one whose weeks the date is in
 * (no two share a week). Ended or cancelled ones never run.
 */
export function currentOf<Q extends QueuedShape>(queue: readonly Q[], date: string): Q | null {
  const live = queue.filter((q) => q.state === "active" || q.state === "generating");
  return (
    live
      .filter((q) => q.startDate <= date && (!q.endDate || date <= q.endDate))
      .sort((a, b) => b.startDate.localeCompare(a.startDate))[0] ?? null
  );
}

/** The queued programs whose weeks a new one from `start` to `end` would share, earliest first. */
export function overlapsOf<Q extends QueuedShape>(
  queue: readonly Q[],
  start: string,
  end: string,
): Q[] {
  return queue
    .filter((q) => q.state === "active" || q.state === "generating")
    .filter((q) => q.startDate <= end && start <= (q.endDate ?? "9999-12-31"))
    .sort((a, b) => a.startDate.localeCompare(b.startDate));
}

/** Each weekly class and whether the week's sessions have its number (decision 41). */
export function seriesRuns(
  series: readonly SeriesShape[],
  sessionsInWeek: number,
  /** "Same session every day" (stage 100): every class runs session 1, whatever it names. */
  same = false,
): { series: SeriesShape; number: number; runs: boolean }[] {
  return series.map((s) => {
    const number = same ? 1 : sessionNumberOf(s);
    return { series: s, number, runs: number >= 1 && number <= sessionsInWeek };
  });
}

// --- Sessions run in turn (ADR 1680) -------------------------------------------------------------

/**
 * The session numbers a class type's live weekly classes name, in order, each once ([1] when none
 * names one). Each is a slot of the week: two classes that name the same number (a morning and an
 * evening class on one day) share a slot, and so run the same session. A number no class names
 * (1 and 3, with 2 ended) is not a slot.
 */
export function turnNumbers(
  series: readonly Pick<SeriesShape, "sessionNumber" | "state">[],
): number[] {
  const live = series.filter((s) => s.state !== "ended").map((s) => sessionNumberOf(s));
  const numbers = [...new Set(live)].filter((n) => n >= 1).sort((a, b) => a - b);
  return numbers.length ? numbers : [1];
}

/** The numbers a queue entry was dealt over, as it keeps them ("1,2,3"), and read back. */
export const turnNumbersText = (numbers: readonly number[]) => numbers.join(",");
export function turnNumbersOf(text: string | null | undefined): number[] | null {
  const numbers = (text ?? "")
    .split(",")
    .map((n) => Number(n))
    .filter((n) => Number.isInteger(n) && n >= 1);
  return numbers.length ? numbers : null;
}

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);

/**
 * A program whose sessions run in turn, as the weeks its classes run: the sessions it writes are
 * one list in order (a repeating week adds none), and each slot of each week (`numbers`, the
 * session numbers the classes name) takes the next, starting again after the last. It runs the
 * fewest weeks that end on the list's last session (four sessions over three slots: four weeks),
 * so the same program queued again carries on without a break. A number below the highest that
 * no class names holds the session before it and takes no turn, so no session of the list is
 * dealt where no class runs. The turn goes by the calendar: a class that does not run (cancelled,
 * a public holiday) misses its session, and every later date keeps the session it had.
 */
export function weeksInTurn(layout: Layout, numbers: readonly number[]): Week[] {
  const list = layout.weeks.filter((w) => !w.repeat).flatMap((w) => w.sessions);
  const used = new Set(numbers.filter((n) => Number.isInteger(n) && n >= 1));
  if (!used.size) used.add(1);
  if (!list.length) return [];
  const highest = Math.max(...used);
  const weeks = list.length / gcd(list.length, used.size);
  let turn = 0;
  return Array.from({ length: weeks }, () => {
    const sessions: Session[] = [];
    for (let number = 1; number <= highest; number += 1) {
      const next = list[turn % list.length] as Session;
      if (used.has(number)) {
        sessions.push(next);
        turn += 1;
      } else sessions.push(sessions.at(-1) ?? next);
    }
    return { sessions };
  });
}

// --- Coverage: the sessions the timetable runs (chart F, stage 93 step 20) ------------------------

/**
 * How many classes run each session of a queued class program from `from` for `days` days: each
 * live weekly class of its class type, on each date it makes a class, runs the session its number
 * names in the week that date falls in. What chart F weights a class program by, session by
 * session (a number the week lacks counts nowhere). A program with "Same session every day"
 * (stage 100) counts every class at session 1, whatever number the class names.
 */
export function classSessionCounts(
  program: {
    startDate: string;
    endDate: string | null;
    layout: Layout;
    sameSession?: boolean;
    inTurn?: boolean;
    /** The numbers its queue entry was dealt over; left out, the timetable's as it is. */
    turnNumbers?: readonly number[] | null;
  },
  series: readonly SeriesShape[],
  from: string,
  days = 28,
): { week: number; number: number; classes: number }[] {
  const weeks = program.inTurn
    ? weeksInTurn(program.layout, program.turnNumbers ?? turnNumbers(series))
    : weeksAsRun(program.layout);
  const counts = new Map<string, { week: number; number: number; classes: number }>();
  for (let d = 0; d < days; d += 1) {
    const date = addDays(from, d);
    if (date < program.startDate || (program.endDate && date > program.endDate)) continue;
    const week = weekOfProgram(program.startDate, date);
    const sessions = week ? (weeks[week - 1]?.sessions.length ?? 0) : 0;
    if (!week || !sessions) continue;
    for (const s of series) {
      if (!runsOn(s, date)) continue;
      const number = program.sameSession ? 1 : sessionNumberOf(s);
      if (number > sessions) continue;
      const key = `${week}:${number}`;
      const at = counts.get(key) ?? { week, number, classes: 0 };
      at.classes += 1;
      counts.set(key, at);
    }
  }
  return [...counts.values()].sort((a, b) => a.week - b.week || a.number - b.number);
}

// --- The one-off move of live class programs (decision 45) ----------------------------------------

/** What the move makes of one program's layout, and the weekday each number came from. */
export interface MovedLayout {
  layout: Layout;
  /** Week 1's weekdays by the number they became: Tuesday 1, Thursday 2. */
  numbers: Map<Weekday, number>;
  /** Weeks whose weekdays number differently from week 1's, which a person checks. */
  differs: number[];
}

/**
 * A class program's layout with each week's sessions numbered in weekday order (Tuesday 1,
 * Thursday 2, Saturday 3) and their weekdays dropped. A session with no weekday keeps its place
 * after those with one.
 */
export function numberedLayout(layout: Layout): MovedLayout {
  const numbers = new Map<Weekday, number>();
  const differs: number[] = [];
  const weeks: Week[] = layout.weeks.map((week, w) => {
    const ordered = week.sessions
      .map((session, i) => ({ session, i }))
      .sort((a, b) => (a.session.day ?? 99) - (b.session.day ?? 99) || a.i - b.i);
    let other = false;
    const sessions = ordered.map(({ session }, n): Session => {
      const day = session.day ? WEEKDAYS[session.day - 1] : undefined;
      if (day) {
        if (w === 0) numbers.set(day, n + 1);
        else if (numbers.get(day) !== n + 1) other = true;
      }
      const { day: _dropped, ...rest } = session;
      return rest;
    });
    if (other) differs.push(w + 1);
    return { ...week, sessions };
  });
  return { layout: { ...layout, weeks }, numbers, differs };
}

/**
 * The number each weekly class of the class type should run once its program is numbered: the
 * number its weekdays' sessions became. A class on weekdays that became different numbers, or on
 * a weekday the program had no session, is for a person to settle (`problem`).
 */
export function seriesNumbers(
  series: readonly SeriesShape[],
  numbers: ReadonlyMap<Weekday, number>,
): { series: SeriesShape; number: number | null; problem: string | null }[] {
  return series.map((s) => {
    const found = [
      ...new Set(
        s.weekdays
          .map((d) => numbers.get(d as Weekday))
          .filter((n): n is number => n !== undefined),
      ),
    ];
    if (found.length === 1) {
      const missing = s.weekdays.filter((d) => !numbers.has(d as Weekday));
      return {
        series: s,
        number: found[0] as number,
        problem: missing.length
          ? `It also runs on ${missing.join(", ")}, when the program had no session`
          : null,
      };
    }
    if (!found.length)
      return {
        series: s,
        number: null,
        problem: "The program had no session on its weekdays",
      };
    return {
      series: s,
      number: null,
      problem: `Its weekdays ran different sessions (${found.join(", ")}): make it one weekly class a day`,
    };
  });
}

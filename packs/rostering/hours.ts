// Usual hours (stage 104 step 8, ADR 1389): the sums the hours tools and the screens share. A
// person's usual hours are lines (some weekdays, a start, a length, an unpaid break); a day that
// differs is an exception. Nothing here reads or writes: the tools do (hours-tools.ts).

export const WEEKDAY_KEYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
export type Weekday = (typeof WEEKDAY_KEYS)[number];

export const DAY_OFF_REASON_KEYS = ["tafe", "training", "rdo", "other"] as const;
export type DayOffReason = (typeof DAY_OFF_REASON_KEYS)[number];

/** One set of hours: the days it is worked, when it starts (HH:MM), its minutes and its break. */
export interface HoursLine {
  days: Weekday[];
  starts: string;
  length: number;
  breakMinutes: number;
}

/** A weekday not worked, with why. */
export interface DayOff {
  weekday: Weekday;
  reason: DayOffReason;
}

const LABELS: Record<Weekday, string> = {
  mon: "Monday",
  tue: "Tuesday",
  wed: "Wednesday",
  thu: "Thursday",
  fri: "Friday",
  sat: "Saturday",
  sun: "Sunday",
};
export const weekdayLabel = (day: Weekday): string => LABELS[day];

/** Minutes into the day of a time written HH:MM. */
export function minutesOf(time: string): number {
  const [h = 0, m = 0] = time.split(":").map(Number);
  return h * 60 + m;
}

/** What is wrong with a person's usual hours, in words; null when they can be kept. */
export function hoursProblem(
  lines: readonly HoursLine[],
  daysOff: readonly DayOff[],
): string | null {
  const worked = new Map<Weekday, { from: number; to: number }[]>();
  for (const line of lines) {
    if (!line.days.length) return "Choose the days";
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(line.starts)) return "Enter the start time";
    if (!(line.length >= 5 && line.length <= 1440)) return "Enter the finish time";
    if (line.breakMinutes < 0 || line.breakMinutes >= line.length) {
      return "The break is longer than the day";
    }
    const from = minutesOf(line.starts);
    for (const day of line.days) {
      const spans = worked.get(day) ?? [];
      if (spans.some((s) => from < s.to && s.from < from + line.length)) {
        return `${LABELS[day]} has two sets of hours at the same time`;
      }
      spans.push({ from, to: from + line.length });
      worked.set(day, spans);
    }
  }
  const off = new Set<Weekday>();
  for (const day of daysOff) {
    if (off.has(day.weekday)) return `${LABELS[day.weekday]} has two reasons`;
    off.add(day.weekday);
    if (worked.has(day.weekday)) return `${LABELS[day.weekday]} is worked and not worked`;
  }
  return null;
}

/** The paid minutes of one day of a line. */
export const paidMinutes = (line: Pick<HoursLine, "length" | "breakMinutes">): number =>
  Math.max(0, line.length - line.breakMinutes);

/** The paid minutes of a usual week. */
export function paidMinutesAWeek(lines: readonly HoursLine[]): number {
  return lines.reduce((sum, line) => sum + paidMinutes(line) * line.days.length, 0);
}

/** Two lines that say the same hours. */
export function sameLine(a: HoursLine, b: HoursLine): boolean {
  return (
    a.starts === b.starts &&
    a.length === b.length &&
    a.breakMinutes === b.breakMinutes &&
    WEEKDAY_KEYS.every((day) => a.days.includes(day) === b.days.includes(day))
  );
}

/** A local date (YYYY-MM-DD) some days on. */
export function addDays(date: string, days: number): string {
  const [y = 1970, m = 1, d = 1] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** The weekday of a local date. */
export function weekdayOf(date: string): Weekday {
  const [y = 1970, m = 1, d = 1] = date.split("-").map(Number);
  const day = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return WEEKDAY_KEYS[(day + 6) % 7] as Weekday;
}

/** An instant as its local date and time (HH:MM) in a zone. */
export function localOf(instant: string, zone: string): { date: string; time: string } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(instant));
  const of = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return {
    date: `${of("year")}-${of("month")}-${of("day")}`,
    time: `${of("hour")}:${of("minute")}`,
  };
}

/** The line a person usually works on a weekday that starts at a time, if any. */
export function lineAt<L extends HoursLine>(
  lines: readonly L[],
  weekday: Weekday,
  time?: string,
): L | null {
  return (
    lines.find((l) => l.days.includes(weekday) && (time === undefined || l.starts === time)) ?? null
  );
}

/** Minutes into the day (any number, wrapped to a day) as a time written HH:MM. */
export function timeOf(minutes: number): string {
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

/**
 * The instant a local date and time (HH:MM) is in a zone, as ISO text. A time the clocks skip
 * reads as the hour after; one they repeat as its first.
 */
export function instantAt(date: string, time: string, zone: string): string {
  const wall = Date.parse(`${date}T${time}:00Z`);
  let at = wall;
  // Twice: the first guess can sit on the other side of a clock change.
  for (let i = 0; i < 2; i++) {
    const local = localOf(new Date(at).toISOString(), zone);
    at += wall - Date.parse(`${local.date}T${local.time}:00Z`);
  }
  return new Date(at).toISOString();
}

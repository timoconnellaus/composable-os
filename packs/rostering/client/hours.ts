// Usual hours in words (stage 104 step 8, ADR 1389): what the Hours screens say of a person's
// usual week, a day not worked and the warning on one. Words and sums only: which hours apply,
// which day differs and whether hours may be given are the tools' answers.
import { formatClockValue, formatMinutes } from "@composable-os/client";
import {
  type DayOff,
  type DayOffReason,
  type HoursLine,
  minutesOf,
  WEEKDAY_KEYS,
  type Weekday,
} from "../hours.ts";

export {
  addDays as hoursAddDays,
  hoursProblem,
  paidMinutes,
  paidMinutesAWeek,
  WEEKDAY_KEYS,
  weekdayOf,
} from "../hours.ts";
export type { DayOff, DayOffReason, HoursLine, Weekday };

const SHORT: Record<Weekday, string> = {
  mon: "Mon",
  tue: "Tue",
  wed: "Wed",
  thu: "Thu",
  fri: "Fri",
  sat: "Sat",
  sun: "Sun",
};
const LONG: Record<Weekday, string> = {
  mon: "Monday",
  tue: "Tuesday",
  wed: "Wednesday",
  thu: "Thursday",
  fri: "Friday",
  sat: "Saturday",
  sun: "Sunday",
};
export const weekdayName = (day: Weekday, long = true): string => (long ? LONG : SHORT)[day];

/** The reasons a weekday is not worked, as a person picks one. */
export const DAY_OFF_REASONS: readonly { value: DayOffReason; label: string }[] = [
  { value: "tafe", label: "TAFE" },
  { value: "training", label: "Training" },
  { value: "rdo", label: "RDO" },
  { value: "other", label: "Other" },
];
export const reasonLabel = (reason: DayOffReason): string =>
  DAY_OFF_REASONS.find((r) => r.value === reason)?.label ?? "Other";

/** "A, B and C". */
const listed = (parts: readonly string[]): string =>
  parts.length < 2 ? (parts[0] ?? "") : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;

/** Some weekdays as a person says them: "Mon to Thu", "Mon to Wed and Fri", "Sat and Sun". */
export function daysWords(days: readonly Weekday[], long = false): string {
  const name = (day: Weekday) => weekdayName(day, long);
  const runs: Weekday[][] = [];
  for (const day of WEEKDAY_KEYS) {
    if (!days.includes(day)) continue;
    const last = runs.at(-1);
    const before = WEEKDAY_KEYS[WEEKDAY_KEYS.indexOf(day) - 1];
    if (last && before && last.at(-1) === before) last.push(day);
    else runs.push([day]);
  }
  return listed(
    runs.flatMap((run) => {
      const [first, ...rest] = run;
      const end = rest.at(-1);
      if (!first) return [];
      // Two days in a row are named one by one; three or more are a span.
      return run.length >= 3 && end ? [`${name(first)} to ${name(end)}`] : run.map(name);
    }),
  );
}

/** When a time written HH:MM ends, some minutes on, as HH:MM. */
export function finishOf(starts: string, length: number): string {
  const at = (minutesOf(starts) + length) % 1440;
  return `${String(Math.floor(at / 60)).padStart(2, "0")}:${String(at % 60).padStart(2, "0")}`;
}

/** The minutes from a start to a finish, both HH:MM; a finish at or before the start is the next day. */
export function lengthBetween(starts: string, finishes: string): number {
  const length = minutesOf(finishes) - minutesOf(starts);
  return length > 0 ? length : length + 1440;
}

/** A line's hours of the day: "7:30 am to 4:00 pm". */
export const clockWords = (line: Pick<HoursLine, "starts" | "length">): string =>
  `${formatClockValue(line.starts)} to ${formatClockValue(finishOf(line.starts, line.length))}`;

/** Paid time as a person reads it: "32 h", "7 h 30 min", "0 h". */
export const hoursWords = (minutes: number): string => formatMinutes(minutes) || "0 h";

/**
 * A person's usual week on one line: "usually Mon to Wed and Fri, 7:00 am to 3:30 pm, TAFE on
 * Thu". With no hours: "no usual hours".
 */
export function usualWords(lines: readonly HoursLine[], daysOff: readonly DayOff[] = []): string {
  if (!lines.length) return "no usual hours";
  const hours = lines.map((line) => `${daysWords(line.days)}, ${clockWords(line)}`).join("; ");
  const off = daysOff.map(
    (day) => `${reasonLabel(day.reason)} on ${weekdayName(day.weekday, false)}`,
  );
  return `usually ${[hours, ...off].join(", ")}`;
}

/** What a day not worked reads as: "At TAFE", "Not working". */
export function notWorkedWords(reason: DayOffReason | null): string {
  if (reason === "tafe") return "At TAFE";
  if (reason === "training") return "At training";
  if (reason === "rdo") return "RDO";
  return "Not working";
}

/** The warning before hours are given on a day marked not worked. */
export function usuallyOffWords(name: string, weekday: Weekday, reason: DayOffReason): string {
  const day = weekdayName(weekday);
  const why =
    reason === "tafe"
      ? `is usually at TAFE on ${day}s`
      : reason === "training"
        ? `is usually at training on ${day}s`
        : reason === "rdo"
          ? `usually has an RDO on ${day}s`
          : `does not usually work ${day}s`;
  return `${name} ${why}. Going ahead changes this ${day} only.`;
}

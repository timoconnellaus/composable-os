// A coach's clients (stage 101, ADR 1350): one person or a small group, the days they train, and
// where each session of their program falls. Pure: the tools (client-tools.ts) read and write the
// records, and the screens read the same rules through the pack's client.
//
// The training days are the client's, never the program's: a program written for one client goes
// to another unchanged. A client with no set days does their sessions in order, whenever they
// train (numbered, as an online program's are).
import { addDays, mondayOf, WEEKDAYS, type Weekday } from "./timetable.ts";

/** A client's training days as ISO numbers (1 Monday to 7 Sunday), in the week's order. */
export function trainingDays(value: unknown): number[] {
  if (!Array.isArray(value)) return [];
  const days = value.map((v) => WEEKDAYS.indexOf(v as Weekday) + 1).filter((n) => n >= 1 && n <= 7);
  return [...new Set(days)].sort((a, b) => a - b);
}

/** Training days as the record holds them (`mon`, `thu`). */
export function dayKeys(days: readonly number[]): Weekday[] {
  return [...new Set(days)]
    .filter((n) => n >= 1 && n <= 7)
    .sort((a, b) => a - b)
    .map((n) => WEEKDAYS[n - 1] as Weekday);
}

/** One session of a client's program as it is made: where it is in the program, and its day. */
export interface ClientSlot {
  /** The week of the program, from 1. */
  week: number;
  /** Its place in its week, from 0. */
  position: number;
  /** Session 1, 2, 3 of the whole program, in order. */
  number: number;
  /** The date it falls on: its training day, or a suggestion when it has none. */
  date: string;
  /** Its training day (1 Monday to 7 Sunday); null when the client has no day for this place. */
  day: number | null;
}

/**
 * Where each session of a client's program falls. Week 1 is the week `startDate` is in, from its
 * Monday. The first session of a week is on the client's first training day, the second on the
 * next, and so on; a session past the client's days (three sessions, two days) has no day and
 * is dated the day after the one before it, as a suggestion. With no days at all every session is
 * a suggestion, spread evenly over its week.
 */
export function clientSlots(
  startDate: string,
  days: readonly number[],
  sessionsByWeek: readonly number[],
): ClientSlot[] {
  const first = mondayOf(startDate);
  const out: ClientSlot[] = [];
  let number = 0;
  sessionsByWeek.forEach((count, w) => {
    const monday = addDays(first, w * 7);
    let last = monday;
    for (let position = 0; position < count; position++) {
      number += 1;
      const day = days[position] ?? null;
      const date =
        day !== null
          ? addDays(monday, day - 1)
          : days.length
            ? // Past the client's days: after the last one, never past the week's Sunday.
              ([addDays(last, 1), addDays(monday, 6)].sort()[0] ?? monday)
            : addDays(monday, Math.floor((position * 7) / Math.max(1, count)));
      last = date;
      out.push({ week: w + 1, position, number, date, day });
    }
  });
  return out;
}

/** The last day of a client's program of `weeks` weeks that starts in the week of `startDate`. */
export function clientEnd(startDate: string, weeks: number): string {
  return addDays(mondayOf(startDate), Math.max(1, weeks) * 7 - 1);
}

/** The Monday a client's next program starts: the week after `endDate`, never before this week. */
export function nextStart(endDate: string | null, today: string): string {
  const thisWeek = mondayOf(today);
  if (!endDate) return thisWeek;
  const after = addDays(mondayOf(endDate), 7);
  return after < thisWeek ? thisWeek : after;
}

/** The week of a program `day` is in, from 1; null before it starts or after `weeks` weeks. */
export function clientWeek(startDate: string, weeks: number, day: string): number | null {
  const from = mondayOf(startDate);
  if (day < from) return null;
  const week = Math.floor((Date.parse(mondayOf(day)) - Date.parse(from)) / (7 * 86_400_000)) + 1;
  return week > weeks ? null : week;
}

/** A group's name when none is given: `Ari, Mia and Rafael`. */
export function groupName(names: readonly string[]): string {
  const firsts = names.map((n) => n.trim().split(/\s+/)[0] ?? "").filter(Boolean);
  if (firsts.length <= 1) return names[0]?.trim() ?? "";
  return `${firsts.slice(0, -1).join(", ")} and ${firsts.at(-1)}`;
}

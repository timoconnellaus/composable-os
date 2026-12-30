// What the gym's classes do, week by week: programs one after the other, and weeks planned a day at a time.
import { addDays, type Look, mondayOf, weeksBetween } from "../model.ts";
import type { Week } from "./blocks.ts";
import { MOST_WEEKS, type Phase } from "./phases.ts";
import { TODAY } from "./when.ts";

export const THIS_WEEK = mondayOf(TODAY);

export interface ClassProgram {
  id: string;
  name: string;
  /** A Monday. */
  from: string;
  phases: Phase[];
}

export interface GymClass {
  id: string;
  name: string;
  stream: string;
  /** The days it is on, Monday being 0, each with its times. */
  days: { day: number; times: string[] }[];
  /** In the order they run, never two at once. */
  programs: ClassProgram[];
  /** The Monday it is planned a day at a time from, in the weeks without a program. */
  daily?: string | undefined;
  /** Those workouts, by date. */
  written: Record<string, Week>;
}

export interface Stream extends Look {
  id: string;
  name: string;
}

export const lengthOf = (phases: Phase[]) => phases.reduce((n, p) => n + p.weeks.length, 0);
/** The Monday after its last week. */
export const endOf = (p: ClassProgram) => addDays(p.from, 7 * lengthOf(p.phases));

/** A stretch of weeks: with a program, planned by the day, or with nothing. */
export type Stretch = { from: string; to: string } & (
  | { kind: "program"; program: ClassProgram }
  | { kind: "days" }
  | { kind: "empty"; follows: boolean }
);

export function stretchesOf(c: GymClass, from: string, until: string): Stretch[] {
  const out: Stretch[] = [];
  const free = (a: string, b: string, follows: boolean) => {
    const split = c.daily && c.daily < b ? (c.daily > a ? c.daily : a) : b;
    // Weeks that are over are not offered.
    const start = a > THIS_WEEK ? a : THIS_WEEK;
    if (start < split) out.push({ kind: "empty", from: start, to: split, follows });
    if (split < b) out.push({ kind: "days", from: split, to: b });
  };
  let at = from;
  for (const program of c.programs) {
    const to = endOf(program);
    if (to <= from || program.from >= until) continue;
    if (program.from > at) free(at, program.from, at > from);
    out.push({ kind: "program", program, from: program.from > from ? program.from : from, to });
    at = to;
  }
  const ended = c.programs.some((p) => endOf(p) <= at);
  if (at < until) free(at, until, ended);
  return out;
}

/** Where the next program can start: after all that is planned. */
export function nextStart(c: GymClass): string {
  const last = c.programs.at(-1);
  const lastDay = Object.keys(c.written).sort().at(-1);
  return [THIS_WEEK, last ? endOf(last) : "", lastDay ? addDays(mondayOf(lastDay), 7) : ""]
    .sort()
    .at(-1) as string;
}

/** Longer repeats its last phase's first week; shorter loses weeks from its end. */
export function withWeeks(phases: Phase[], weeks: number): Phase[] {
  const more = weeks - lengthOf(phases);
  if (more > 0)
    return phases.map((p, i) =>
      i < phases.length - 1
        ? p
        : {
            ...p,
            weeks: [
              ...p.weeks,
              ...Array.from({ length: more }, () => ({ id: crypto.randomUUID() })),
            ],
          },
    );
  let left = weeks;
  return phases.flatMap((p) => {
    const kept = p.weeks.slice(0, Math.max(0, left));
    left -= p.weeks.length;
    return kept.length > 0 ? [{ ...p, weeks: kept }] : [];
  });
}

/** How long it can be pulled: to the next thing planned, and no longer than a phase can be. */
export function mostWeeks(c: GymClass, program: ClassProgram): number {
  const next = c.programs.find((p) => p.from > program.from)?.from;
  const day = Object.keys(c.written)
    .filter((d) => d >= endOf(program))
    .sort()[0];
  const stop = [next, day && mondayOf(day)].filter((d) => !!d).sort()[0];
  const now = lengthOf(program.phases);
  const last = program.phases.at(-1)?.weeks.length ?? 0;
  const longest = Math.max(now, now + MOST_WEEKS - last);
  return stop ? Math.min(longest, weeksBetween(program.from, stop)) : longest;
}

/** Each starts when the one before it ends, if it would have started sooner. */
export function afterEachOther(programs: ClassProgram[]): ClassProgram[] {
  let free = "";
  return programs
    .toSorted((a, b) => a.from.localeCompare(b.from))
    .map((p) => {
      const moved = p.from < free ? { ...p, from: free } : p;
      free = endOf(moved);
      return moved;
    });
}

/** The dates it is on in the week from this Monday. */
export const datesIn = (c: GymClass, monday: string) =>
  c.days.map(({ day, times }) => ({ date: addDays(monday, day), times }));

export const isWritten = (week: Week | undefined): week is Week =>
  !!week && week.groups.some((g) => g.exercises.length > 0);

export const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const inWords = (list: string[]) =>
  list.length < 2 ? list.join("") : `${list.slice(0, -1).join(", ")} and ${list.at(-1)}`;
export const timesText = (times: string[]) => inWords(times);
/** "Mon, Wed and Fri", "Mon to Sat". */
export function daysText(c: GymClass): string {
  const days = c.days.map((d) => d.day);
  const [first = 0] = days;
  const last = days.at(-1) ?? first;
  return days.length > 2 && last - first === days.length - 1
    ? `${DAYS[first]} to ${DAYS[last]}`
    : inWords(days.map((d) => DAYS[d] ?? ""));
}

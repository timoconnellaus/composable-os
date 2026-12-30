// What the gym's classes do on the calendar: programs one after the other. Some are only a week long, with a workout for each day.
import { addDays, dateLine, type Look, mondayOf, weekdayOf, weeksBetween } from "../model.ts";
import {
  copyOfWeek,
  newWorkout,
  onlyWorkout,
  type Week,
  withoutWorkout,
  withWorkout,
} from "./blocks.ts";
import { MOST_WEEKS, type Phase, weeksOf } from "./phases.ts";
import { TODAY } from "./when.ts";

export const THIS_WEEK = mondayOf(TODAY);

const laterOf = (a: string, b: string) => [a, b].toSorted().at(-1) ?? a;

export interface ClassProgram {
  id: string;
  name: string;
  /** A Monday. */
  from: string;
  phases: Phase[];
  /** One week, written by itself: it has a workout for each of the class's days, in order. */
  weekly?: boolean;
}

export interface GymClass {
  id: string;
  name: string;
  stream: string;
  /** The days it is on, Monday being 0, each with its times. */
  days: { day: number; times: string[] }[];
  /** In the order they run, never two at once. */
  programs: ClassProgram[];
}

export interface Stream extends Look {
  id: string;
  name: string;
}

export const daysBetween = (a: string, b: string) =>
  Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
export const lengthOf = (phases: Phase[]) => phases.reduce((n, p) => n + p.weeks.length, 0);
/** The Monday after its last week. */
export const endOf = (p: ClassProgram) => addDays(p.from, 7 * lengthOf(p.phases));

export const hasExercises = (week: Week, workout: string) => {
  const blocks = week.blocks.filter((b) => b.workout === workout).map((b) => b.id);
  return week.groups.some((g) => blocks.includes(g.block) && g.exercises.length > 0);
};

export interface DayWorkout {
  date: string;
  week: Week;
  /** The workout's id. */
  id: string;
  name: string;
  written: boolean;
}
/** The workout of each of the class's days while this program runs. Fewer than its days start again. */
export const workoutsOf = (c: GymClass, p: ClassProgram): DayWorkout[] =>
  weeksOf(p.phases).flatMap(({ week }, n) =>
    c.days.flatMap(({ day }, i) => {
      const workout = week.workouts[i % Math.max(1, week.workouts.length)];
      return workout
        ? [
            {
              ...{ date: addDays(p.from, 7 * n + day), week, id: workout.id, name: workout.name },
              written: hasExercises(week, workout.id),
            },
          ]
        : [];
    }),
  );
export const writtenIn = (c: GymClass, p: ClassProgram) =>
  workoutsOf(c, p).filter((w) => w.written).length;
/** Days still to come that a week started to be written for doesn't have. */
export const missingIn = (c: GymClass, p: ClassProgram) =>
  p.weekly ? workoutsOf(c, p).filter((w) => !w.written && w.date >= TODAY) : [];

/** Several weeks written one by one, as one bar. */
export interface Run {
  kind: "run";
  programs: ClassProgram[];
}
/** A stretch of the calendar: with a program, or with nothing. */
export type Stretch = { from: string; to: string } & (
  | { kind: "program"; program: ClassProgram }
  | Run
  | { kind: "empty"; after?: ClassProgram | undefined }
);

export function stretchesOf(c: GymClass, from: string, until: string, runs: boolean): Stretch[] {
  const out: Stretch[] = [];
  let at = from;
  let after: ClassProgram | undefined;
  const free = (to: string) => {
    // Weeks that are over are not offered.
    const start = laterOf(at, THIS_WEEK);
    if (start < to) out.push({ kind: "empty", from: start, to, after });
  };
  for (const program of c.programs) {
    const to = endOf(program);
    if (program.from >= until) break;
    if (to > from) {
      const last = out.at(-1);
      if (program.from > at) free(program.from);
      if (runs && program.weekly && last?.kind === "run" && last.to === program.from) {
        last.programs.push(program);
        last.to = to;
      } else if (runs && program.weekly)
        out.push({ kind: "run", programs: [program], from: program.from, to });
      else out.push({ kind: "program", program, from: program.from, to });
      at = to;
    }
    after = program;
  }
  if (at < until) free(until);
  return out;
}

/** Where the next program can start: after all that is planned. */
export function nextStart(c: GymClass): string {
  const last = c.programs.at(-1);
  const end = last ? endOf(last) : THIS_WEEK;
  return laterOf(end, THIS_WEEK);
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
  const now = lengthOf(program.phases);
  const last = program.phases.at(-1)?.weeks.length ?? 0;
  const longest = Math.max(now, now + MOST_WEEKS - last);
  return next ? Math.min(longest, weeksBetween(program.from, next)) : longest;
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

export const together = (weeks: Week[]): Week => ({
  workouts: weeks.flatMap((w) => w.workouts),
  blocks: weeks.flatMap((w) => w.blocks),
  groups: weeks.flatMap((w) => w.groups),
});
/** One week, with a workout or nothing yet for each of the class's days. */
export const weekFrom = (from: string, days: (Week | undefined)[]): ClassProgram => ({
  id: crypto.randomUUID(),
  name: "",
  from,
  weekly: true,
  phases: [
    {
      id: crypto.randomUUID(),
      weeks: [{ id: crypto.randomUUID(), own: together(days.map((d) => d ?? newWorkout())) }],
    },
  ],
});
export const newWeek = (c: GymClass, from: string) =>
  weekFrom(
    from,
    c.days.map(() => undefined),
  );

/** Another workout on the day this one is on. */
export function inPlaceOf(week: Week, id: string, its: Week): Week {
  const at = week.workouts.findIndex((w) => w.id === id);
  return at < 0 ? week : withWorkout(withoutWorkout(week, id), its, at);
}
/** The days without a workout, with what they had the week before. */
export function gapsIn(c: GymClass, p: ClassProgram): { id: string; from: DayWorkout }[] {
  const before = c.programs.flatMap((o) => workoutsOf(c, o)).filter((w) => w.written);
  return workoutsOf(c, p).flatMap((w) => {
    const from = before.find((b) => b.date === addDays(w.date, -7));
    return !w.written && from ? [{ id: w.id, from }] : [];
  });
}
export const filled = (week: Week, gaps: ReturnType<typeof gapsIn>): Week =>
  gaps.reduce(
    (now, { id, from }) => inPlaceOf(now, id, copyOfWeek(onlyWorkout(from.week, from.id))),
    week,
  );

export const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const LONG = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
export const longDays = (c: GymClass) => c.days.map((d) => LONG[d.day] ?? "");
/** "Friday 1 Jan" */
export const longDate = (date: string) => `${LONG[weekdayOf(date)]} ${dateLine(date)}`;
const inWords = (list: string[]) =>
  list.length < 2 ? list.join("") : `${list.slice(0, -1).join(", ")} and ${list.at(-1)}`;
export const timesText = (times: string[]) => inWords(times);
/** "Mon, Wed, Fri", "Mon to Sat". */
export function daysText(c: GymClass): string {
  const days = c.days.map((d) => d.day);
  const [first = 0] = days;
  const last = days.at(-1) ?? first;
  return days.length > 2 && last - first === days.length - 1
    ? `${DAYS[first]} to ${DAYS[last]}`
    : days.map((d) => DAYS[d]).join(", ");
}

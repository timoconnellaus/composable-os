// What the gym's classes do on the calendar: programs one after the other. Some are only a week long, with a workout for each day.
import { addDays, type Look, mondayOf, weeksBetween } from "../model.ts";
import { newWorkout, type Week } from "./blocks.ts";
import { DAYS, hasExercises, onDays, together } from "./class-days.ts";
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
  /** Its workouts are a list, and each class does the next one. Otherwise each is on its own days. */
  turns?: boolean;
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

export interface DayWorkout {
  date: string;
  week: Week;
  /** The workout's id. */
  id: string;
  name: string;
  written: boolean;
}
export const isWeekly = (p: ClassProgram) => lengthOf(p.phases) === 1;
export const workoutCount = (p: ClassProgram) => weeksOf(p.phases)[0]?.week.workouts.length ?? 0;
export const classDays = (c: GymClass) => c.days.map((d) => d.day);

/** The workout of each class while this program runs. */
export const workoutsOf = (c: GymClass, p: ClassProgram): DayWorkout[] =>
  weeksOf(p.phases).flatMap(({ week }, n) =>
    c.days.flatMap(({ day }, i) => {
      const workout = p.turns
        ? week.workouts[(n * c.days.length + i) % week.workouts.length]
        : week.workouts.find((w) => w.days?.includes(day));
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
const countOf = (all: DayWorkout[]) => new Set(all.map((w) => w.id)).size;
export const writtenIn = (c: GymClass, p: ClassProgram) =>
  countOf(workoutsOf(c, p).filter((w) => w.written));
/** How many are still to be written for classes to come. */
export const missingIn = (c: GymClass, p: ClassProgram) =>
  countOf(workoutsOf(c, p).filter((w) => !w.written && w.date >= TODAY));

const workoutsText = (n: number) => `${n} ${n === 1 ? "workout" : "workouts"}`;
export const weeksLine = (n: number) => `${n} ${n === 1 ? "week" : "weeks"}`;
/** Its name, or what it is without one. */
export function nameOf(c: GymClass, p: ClassProgram): string {
  if (p.name) return p.name;
  if (!isWeekly(p)) return weeksLine(lengthOf(p.phases));
  const all = weeksOf(p.phases)[0]?.week.workouts ?? [];
  return (all.length === 1 && all[0]?.name) || workoutsText(writtenIn(c, p));
}
/** What its bar says. */
export function barText(c: GymClass, p: ClassProgram, full: boolean): string {
  const n = missingIn(c, p);
  if (n === 0) return nameOf(c, p);
  const missing = `${full ? workoutsText(n) : n} missing`;
  return isWeekly(p) && !p.name ? missing : `${nameOf(c, p)}, ${missing}`;
}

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
      if (runs && isWeekly(program) && last?.kind === "run" && last.to === program.from) {
        last.programs.push(program);
        last.to = to;
      } else if (runs && isWeekly(program))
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

/** One week, with a workout or nothing yet for each of these days. */
export const weekFrom = (
  from: string,
  days: { day: number; its?: Week | undefined }[],
): ClassProgram => ({
  id: crypto.randomUUID(),
  name: "",
  from,
  phases: [
    {
      id: crypto.randomUUID(),
      weeks: [
        {
          id: crypto.randomUUID(),
          own: together(
            days.map(({ day, its = newWorkout() }) => ({
              ...its,
              workouts: its.workouts.map((w) => ({ ...w, days: [day] })),
            })),
          ),
        },
      ],
    },
  ],
});
/** Nothing written yet, with the same days together as the last week before it. */
export function blankWeek(c: GymClass, from: string): Week {
  const last = c.programs.findLast((p) => p.from < from && !p.turns);
  const days =
    last &&
    weeksOf(last.phases)
      .at(-1)
      ?.week.workouts.map((w) => w.days ?? []);
  const groups = days?.filter((d) => d.length > 0) ?? classDays(c).map((d) => [d]);
  return together(
    groups.map((on) => {
      const its = newWorkout();
      return { ...its, workouts: its.workouts.map((w) => ({ ...w, days: on })) };
    }),
  );
}
/** Every week that was written, changed. */
export const eachWeek = (phases: Phase[], change: (own: Week, id: string) => Week): Phase[] =>
  phases.map((p) => ({
    ...p,
    weeks: p.weeks.map((w) => (w.own ? { ...w, own: change(w.own, w.id) } : w)),
  }));
/** Taking turns, or each on its days. */
export function withTurns(c: GymClass, p: ClassProgram, turns: boolean): ClassProgram {
  const { turns: _, ...rest } = p;
  if (!turns) return { ...rest, phases: eachWeek(p.phases, (own) => onDays(own, classDays(c))) };
  return {
    ...rest,
    turns,
    phases: eachWeek(p.phases, (own) => {
      const some = own.workouts.filter((w) => w.name || hasExercises(own, w.id));
      const list = some.length > 0 ? some : own.workouts.slice(0, 1);
      return { ...own, workouts: list.map(({ days: _days, ...w }) => w) };
    }),
  };
}
/** The week before this program, where the class had one. */
export function weekBefore(c: GymClass, p: ClassProgram): Week | undefined {
  const before = c.programs.find((o) => !o.turns && endOf(o) === p.from);
  return before && weeksOf(before.phases).at(-1)?.week;
}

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

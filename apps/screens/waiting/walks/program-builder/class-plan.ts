// What a class does, week by week: a workout for each of its days, or the same as an earlier week.
import { addDays, type Look, mondayOf, weekdayOf } from "../model.ts";
import { copyOfWeek, onlyWorkout, type Week } from "./blocks.ts";
import { type Phase, weeksOf } from "./phases.ts";
import { TODAY } from "./when.ts";

export const THIS_WEEK = mondayOf(TODAY);

export const latest = (...dates: string[]) => dates.toSorted().at(-1) ?? "";

export interface ClassWeek {
  id: string;
  /** A workout by the day it is on, Monday being 0. */
  own: Record<number, Week>;
  /** The id of the week it repeats. Then it has none of its own. */
  repeats?: string | undefined;
  /** Its phase's label. */
  label?: string | undefined;
}

export interface GymClass {
  id: string;
  name: string;
  look: Look;
  /** The days it is on, each with its times. */
  days: { day: number; times: string[] }[];
  /** By their Monday. */
  weeks: Record<string, ClassWeek>;
}

export const isWritten = (week: Week | undefined): week is Week =>
  !!week && week.groups.some((g) => g.exercises.length > 0);

const byDate = (weeks: GymClass["weeks"]) =>
  Object.entries(weeks).sort(([a], [b]) => a.localeCompare(b));

/** What is done in a week, and the Monday it was written for. */
export function contentOf(c: GymClass, monday: string) {
  const week = c.weeks[monday];
  if (!week?.repeats) return { own: week?.own ?? {}, from: monday };
  const [from, first] = byDate(c.weeks).find(([, w]) => w.id === week.repeats) ?? [monday, week];
  return { own: first.own, from };
}
export const workoutOn = (c: GymClass, date: string): Week | undefined =>
  contentOf(c, mondayOf(date)).own[weekdayOf(date)];

export const datesIn = (c: GymClass, monday: string) =>
  c.days.map(({ day, times }) => ({ date: addDays(monday, day), times }));
const writtenIn = (c: GymClass, monday: string) =>
  datesIn(c, monday).filter((d) => isWritten(workoutOn(c, d.date)));
export const isEmptyWeek = (c: GymClass, monday: string) => writtenIn(c, monday).length === 0;

/** The last day with a workout. */
export function plannedTo(c: GymClass): string | undefined {
  return byDate(c.weeks)
    .flatMap(([monday]) => writtenIn(c, monday).map((d) => d.date))
    .at(-1);
}
/** The days without a workout from today until the last that has one, or the next one when none has. */
export function missingIn(c: GymClass): string[] {
  const last = plannedTo(c);
  const out: string[] = [];
  for (let monday = THIS_WEEK; last && monday <= last; monday = addDays(monday, 7))
    for (const { date } of datesIn(c, monday))
      if (date >= TODAY && date < last && !isWritten(workoutOn(c, date))) out.push(date);
  return out;
}
/** Nothing is written for it, and it is on within a week. */
export const isPressing = (date: string) => date >= TODAY && date < addDays(TODAY, 7);

/** The first week after all that is planned. */
export function nextStart(c: GymClass): string {
  const last = plannedTo(c);
  const after = last ? addDays(mondayOf(last), 7) : THIS_WEEK;
  return latest(after, THIS_WEEK);
}

const copyOfDays = (own: ClassWeek["own"]): ClassWeek["own"] =>
  Object.fromEntries(Object.entries(own).map(([day, week]) => [day, copyOfWeek(week)]));

/** Puts a week in the place of another. What repeated the old one keeps what it had. */
export function withWeekAt(c: GymClass, monday: string, next: ClassWeek | undefined): GymClass {
  const { [monday]: was, ...others } = c.weeks;
  const weeks = { ...others };
  if (was && was.id !== next?.id) {
    const [first, ...rest] = byDate(others).filter(([, w]) => w.repeats === was.id);
    if (first) {
      const [at, week] = first;
      weeks[at] = { ...week, repeats: undefined, own: was.own };
      for (const [to, w] of rest) weeks[to] = { ...w, repeats: week.id };
    }
  }
  if (next) weeks[monday] = next;
  return { ...c, weeks };
}

/** Only for a week that repeats nothing. */
export function withWorkout(c: GymClass, date: string, workout: Week | undefined): GymClass {
  const monday = mondayOf(date);
  const week = c.weeks[monday] ?? { id: crypto.randomUUID(), own: {} };
  const { [weekdayOf(date)]: _, ...own } = week.own;
  return withWeekAt(c, monday, {
    ...week,
    own: workout ? { ...own, [weekdayOf(date)]: workout } : own,
  });
}

/** The same as the week before, for as long as that changes. */
export function repeating(c: GymClass, monday: string): GymClass {
  const before = c.weeks[addDays(monday, -7)];
  if (!before) return c;
  return withWeekAt(c, monday, {
    id: crypto.randomUUID(),
    own: {},
    repeats: before.repeats ?? before.id,
    label: before.label,
  });
}
export function different(c: GymClass, monday: string): GymClass {
  const week = c.weeks[monday];
  return week
    ? withWeekAt(c, monday, {
        ...week,
        repeats: undefined,
        own: copyOfDays(contentOf(c, monday).own),
      })
    : c;
}
/** The days with nothing written, as they were the week before. */
export const gapsIn = (c: GymClass, monday: string) =>
  datesIn(c, monday).filter(
    (d) => !isWritten(workoutOn(c, d.date)) && isWritten(workoutOn(c, addDays(d.date, -7))),
  );
export const filled = (c: GymClass, monday: string): GymClass =>
  gapsIn(c, monday).reduce((now, { date }) => {
    const was = workoutOn(c, addDays(date, -7));
    return was ? withWorkout(now, date, copyOfWeek(was)) : now;
  }, c);

/** This week and all after it, a week later or sooner. */
export const moved = (c: GymClass, from: string, by: 7 | -7): GymClass => ({
  ...c,
  weeks: Object.fromEntries(
    Object.entries(c.weeks).map(([monday, w]) => [monday < from ? monday : addDays(monday, by), w]),
  ),
});

/** When a week has more or fewer workouts than the class has days. */
export type Order = "again" | "on";

/** Which of a week's workouts each day has, by their places. */
export function placesIn(workouts: number, days: number, order: Order, weeks: number): number[][] {
  let at = 0;
  return Array.from({ length: weeks }, () => {
    if (order === "again") at = 0;
    return Array.from({ length: days }, () => at++ % Math.max(1, workouts));
  });
}

/** A program's workouts on the class's days, from this Monday. */
export function withProgram(
  c: GymClass,
  phases: Phase[],
  from: string,
  order: Order = "again",
): GymClass {
  const weeks = weeksOf(phases);
  const ids = new Map(weeks.map((w) => [w.id, crypto.randomUUID()]));
  let turn = 0;
  return weeks.reduce((now, { id, week, repeats, phase }, i) => {
    const count = Math.max(1, week.workouts.length);
    if (order === "again") turn = 0;
    // One that carries on is not the same each week, unless there is only one workout.
    const same = repeats && (order === "again" || count === 1) ? ids.get(repeats.id) : undefined;
    const own: ClassWeek["own"] = {};
    for (const { day } of c.days) {
      const workout = week.workouts[turn++ % count];
      if (workout && !same) own[day] = copyOfWeek(onlyWorkout(week, workout.id));
    }
    return withWeekAt(now, addDays(from, 7 * i), {
      id: ids.get(id) ?? id,
      own,
      repeats: same,
      label: phase.label,
    });
  }, c);
}

export const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export const inWords = (list: string[]) =>
  list.length < 2 ? list.join("") : `${list.slice(0, -1).join(", ")} and ${list.at(-1)}`;
/** "Mon, Wed and Fri 6:00 am", "Mon to Sat". */
export function whenText(c: GymClass): string {
  const days = c.days.map((d) => d.day);
  const [first = 0] = days;
  const last = days.at(-1) ?? first;
  const names =
    days.length > 2 && last - first === days.length - 1
      ? `${DAYS[first]} to ${DAYS[last]}`
      : inWords(days.map((d) => DAYS[d] ?? ""));
  const times = new Set(c.days.map((d) => inWords(d.times)));
  return times.size === 1 ? `${names} ${[...times][0]}` : names;
}

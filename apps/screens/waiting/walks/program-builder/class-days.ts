// Which days each workout is on. A workout can be on several days, and a day has one at most.
import { dateLine, LONG, weekdayOf } from "../model.ts";
import {
  copyOfWeek,
  inOrder,
  onlyWorkout,
  type Week,
  type Workout,
  withoutWorkout,
} from "./blocks.ts";

export const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export const hasExercises = (week: Week, workout: string) => {
  const own = week.blocks.filter((b) => b.workout === workout);
  const blocks = own.map((b) => b.id);
  if (own.some((b) => b.onTheDay)) return true;
  return week.groups.some((g) => blocks.includes(g.block) && g.exercises.length > 0);
};
export const isBlank = (week: Week, w: Workout) =>
  !w.name &&
  !w.note &&
  !w.coachNote &&
  !week.blocks.some((b) => b.workout === w.id && (b.name || b.type)) &&
  !hasExercises(week, w.id);

const plus = (a: Week, b: Week): Week => ({
  workouts: [...a.workouts, ...b.workouts],
  blocks: [...a.blocks, ...b.blocks],
  groups: [...a.groups, ...b.groups],
});
export const together = (weeks: Week[]): Week =>
  weeks.reduce(plus, { workouts: [], blocks: [], groups: [] });

const mapped = (week: Week, change: (w: Workout, i: number) => Workout): Week => ({
  ...week,
  workouts: week.workouts.map(change),
});
export const withoutDays = (week: Week): Week => mapped(week, ({ days: _, ...w }) => w);

const byDay = (week: Week): Week => {
  const first = (w: Workout) => w.days?.[0] ?? 9;
  return inOrder({ ...week, workouts: week.workouts.toSorted((a, b) => first(a) - first(b)) });
};

/** Each workout on its days, in the order of the days. Ones that have none yet take turns over these. */
export function onDays(week: Week, days: number[]): Week {
  const list = week.workouts.filter((w) => !isBlank(week, w));
  const some = (list.length > 0 ? list : week.workouts).map((w) => w.id);
  return week.workouts.some((w) => w.days)
    ? byDay(mapped(week, (w) => ({ ...w, days: w.days ?? [] })))
    : byDay(
        mapped(week, (w) => ({
          ...w,
          days: some.includes(w.id) ? days.filter((_, i) => some[i % some.length] === w.id) : [],
        })),
      );
}

/** After a change. A new one goes on a day that is free, and one moved above another gets that one's days, and so on down. */
export function keptOnDays(before: Week, after: Week, days: number[]): Week {
  const had = before.workouts.map((w) => w.id);
  const ids = after.workouts.map((w) => w.id);
  if (had.join() !== ids.join() && had.toSorted().join() === ids.toSorted().join())
    return byDay(mapped(after, (w, i) => ({ ...w, days: before.workouts[i]?.days ?? [] })));
  const taken = after.workouts.filter((w) => had.includes(w.id)).flatMap((w) => w.days ?? []);
  let now = after;
  for (const { id, days: its } of after.workouts) {
    if (had.includes(id) || (its && its.length > 0 && !its.some((d) => taken.includes(d))))
      continue;
    const added = now.workouts.find((w) => w.id === id);
    // One that is written takes the place of one still empty.
    const empty =
      added && !isBlank(now, added)
        ? now.workouts.find((w) => w.id !== id && w.days?.length && isBlank(now, w))
        : undefined;
    const free = days.find((d) => !taken.includes(d));
    const on = empty?.days ?? (free === undefined ? [] : [free]);
    taken.push(...on);
    now = mapped(now, (w) => (w.id === id ? { ...w, days: on } : w));
    if (empty) now = withoutWorkout(now, empty.id);
  }
  return byDay(now);
}

/** Another week whose workouts were on the same days gets the same change of days. */
export function daysFollowed(week: Week, before: Week, after: Week): Week {
  const key = (w: Workout | undefined) => w?.days?.join() ?? "";
  const all = (x: Week) => x.workouts.map(key).toSorted().join(" ");
  if (all(week) !== all(before) || before.workouts.length !== after.workouts.length) return week;
  const next = new Map(
    before.workouts.map((w) => [key(w), after.workouts.find((x) => x.id === w.id)?.days]),
  );
  return byDay(mapped(week, (w) => ({ ...w, days: next.get(key(w)) ?? w.days ?? [] })));
}

/** Puts a workout on a day, in place of the one there, or takes it off. */
export const withDay = (week: Week, id: string, day: number, on: boolean): Week =>
  mapped(week, (w) => {
    const others = (w.days ?? []).filter((d) => d !== day);
    return { ...w, days: on && w.id === id ? [...others, day].toSorted() : others };
  });

/** From another class or the library: on the same days if they fit, or in order. */
export function movedTo(week: Week, days: number[]): Week {
  const had = week.workouts.flatMap((w) => w.days ?? []);
  const fits = had.length > 0 && had.every((d) => days.includes(d));
  return onDays(fits ? week : withoutDays(week), days);
}

/** Another workout on this one's days. */
export function inPlaceOf(week: Week, id: string, its: Week): Week {
  const at = week.workouts.findIndex((w) => w.id === id);
  const { days } = week.workouts[at] ?? {};
  if (at < 0) return week;
  const next = days ? mapped(its, (w) => ({ ...w, days })) : its;
  return inOrder({
    ...plus(week, next),
    workouts: week.workouts.toSpliced(at, 1, ...next.workouts),
  });
}

/** These days as they were in another week. One on several of them stays one workout. */
export function filledFrom(week: Week, other: Week, free: number[]): Week {
  const added = other.workouts.flatMap((w) => {
    const days = (w.days ?? []).filter((d) => free.includes(d));
    return days.length > 0 && hasExercises(other, w.id)
      ? [mapped(copyOfWeek(onlyWorkout(other, w.id)), (x) => ({ ...x, days }))]
      : [];
  });
  return byDay(together([withoutThose(week, free), ...added]));
}
/** Without the workouts of these days. One that is on others too stays on those. */
export function withoutThose(week: Week, days: number[]): Week {
  const left = mapped(week, (w) => ({
    ...w,
    days: (w.days ?? []).filter((d) => !days.includes(d)),
  }));
  return inOrder({ ...left, workouts: left.workouts.filter((w) => w.days?.length) });
}

/** Spread over a week, for someone who can come on any day. */
const SPREAD = [[], [0], [0, 3], [0, 2, 4], [0, 1, 3, 4], [0, 1, 2, 3, 4], [0, 1, 2, 3, 4, 5]];
export const spread = (week: Week): Week =>
  onDays(week, SPREAD[week.workouts.length] ?? [0, 1, 2, 3, 4, 5, 6]);

/** "Monday", "Monday, Wednesday, Friday", "Every day". */
export function daysName(on: number[] | undefined, days: number[]): string {
  if (!on || on.length === 0) return "No day";
  if (on.length === days.length && on.length > 2) return "Every day";
  return on.map((d) => LONG[d]).join(", ");
}
/** "Fri 1 Jan" */
export const shortDay = (date: string) => `${DAYS[weekdayOf(date)]} ${dateLine(date)}`;

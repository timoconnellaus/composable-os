// Which of a class's days each workout is on. Every day has one, written or still empty, and a workout can be on several.
import { dateLine, LONG, weekdayOf } from "../model.ts";
import { copyOfWeek, inOrder, newWorkout, onlyWorkout, type Week, type Workout } from "./blocks.ts";

export const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export const hasExercises = (week: Week, workout: string) => {
  const blocks = week.blocks.filter((b) => b.workout === workout).map((b) => b.id);
  return week.groups.some((g) => blocks.includes(g.block) && g.exercises.length > 0);
};
const isBlank = (week: Week, w: Workout) =>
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

/** Every day of the class has one workout, in the order of the days. One left without a day is last. */
export function onDays(week: Week, days: number[]): Week {
  let now = week;
  if (week.workouts.every((w) => !w.days)) {
    // In order, and from the first again when there are fewer than the class has days.
    const some = week.workouts.filter((w) => !isBlank(week, w)).map((w) => w.id);
    now = mapped(week, (w) => ({
      ...w,
      days: some.includes(w.id) ? days.filter((_, i) => some[i % some.length] === w.id) : [],
    }));
  }
  const free = now.workouts.filter((w) => w.days?.length && isBlank(now, w));
  const given = new Map<string, number[]>();
  for (const w of now.workouts)
    if (!w.days) {
      // A new one goes on a day that has nothing yet.
      const empty = isBlank(now, w) ? undefined : free.shift();
      given.set(w.id, empty?.days ?? []);
      if (empty) given.set(empty.id, []);
    }
  now = mapped(now, (w) => ({ ...w, days: given.get(w.id) ?? w.days ?? [] }));
  now = { ...now, workouts: now.workouts.filter((w) => w.days?.length || !isBlank(now, w)) };
  const without = days.filter((d) => !now.workouts.some((w) => w.days?.includes(d)));
  now = together([now, ...without.map((d) => mapped(newWorkout(), (w) => ({ ...w, days: [d] })))]);
  const first = (w: Workout) => w.days?.[0] ?? 9;
  return inOrder({ ...now, workouts: now.workouts.toSorted((a, b) => first(a) - first(b)) });
}

/** After a change. One moved above another gets that one's days, and so on down. */
export function keptOnDays(before: Week, after: Week, days: number[]): Week {
  const ids = (w: Week) => w.workouts.map((x) => x.id);
  const moved =
    ids(before).join() !== ids(after).join() &&
    ids(before).toSorted().join() === ids(after).toSorted().join();
  return onDays(
    moved ? mapped(after, (w, i) => ({ ...w, days: before.workouts[i]?.days ?? [] })) : after,
    days,
  );
}

/** Puts a workout on a day, in place of the one there, or takes it off. */
export const withDay = (week: Week, id: string, day: number, on: boolean): Week =>
  mapped(week, (w) => {
    const others = (w.days ?? []).filter((d) => d !== day);
    return { ...w, days: on && w.id === id ? [...others, day].toSorted() : others };
  });

/** From another class or the library: on the same days if they fit, or in order. */
export function movedTo(week: Week, days: number[]): Week {
  const had = week.workouts.flatMap((w) => w.days ?? []).toSorted();
  return onDays(had.join() === days.join() ? week : withoutDays(week), days);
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

/** The days that have nothing, as they were in another week. One on several of them stays one workout. */
export function filledFrom(week: Week, other: Week): Week {
  const free = week.workouts.filter((w) => !hasExercises(week, w.id)).flatMap((w) => w.days ?? []);
  const added = other.workouts.flatMap((w) => {
    const days = (w.days ?? []).filter((d) => free.includes(d));
    return days.length > 0 && hasExercises(other, w.id)
      ? [mapped(copyOfWeek(onlyWorkout(other, w.id)), (x) => ({ ...x, days }))]
      : [];
  });
  const taken = added.flatMap((a) => a.workouts.flatMap((w) => w.days ?? []));
  return together([
    mapped(week, (w) => ({ ...w, days: (w.days ?? []).filter((d) => !taken.includes(d)) })),
    ...added,
  ]);
}

/** "Monday", "Monday, Wednesday, Friday", "Every day". */
export function daysName(on: number[] | undefined, days: number[]): string {
  if (!on || on.length === 0) return "No day";
  if (on.length === days.length && on.length > 2) return "Every day";
  return on.map((d) => LONG[d]).join(", ");
}
/** "Fri 1 Jan" */
export const shortDay = (date: string) => `${DAYS[weekdayOf(date)]} ${dateLine(date)}`;

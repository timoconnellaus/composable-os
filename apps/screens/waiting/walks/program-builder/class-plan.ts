// What the gym's classes do on the calendar. A class is dates: a program fills in some of them, and a workout can be written on any.
import {
  addDays,
  clock,
  type Look,
  mondayOf,
  type Row,
  weekdayOf,
  weeksBetween,
} from "../model.ts";
import { copyOfWeek, newWorkout, type Week, withoutWorkout } from "./blocks.ts";
import {
  DAYS,
  daysFollowed,
  filledFrom,
  hasExercises,
  isBlank,
  keptOnDays,
  onDays,
  together,
  withoutDays,
} from "./class-days.ts";
import { MOST_WEEKS, type Phase, weeksOf } from "./phases.ts";
import type { Plan } from "./publish.ts";
import { TODAY } from "./when.ts";

export const THIS_WEEK = mondayOf(TODAY);

/** Whichever date is later. */
export const laterOf = (a: string, b: string) => [a, b].toSorted().at(-1) ?? a;

export interface ClassProgram {
  id: string;
  /** As the class sees it. None until some of it is published. */
  given?: Plan;
  name: string;
  /** A Monday. */
  from: string;
  phases: Phase[];
  /** In order: each class does the next workout. Otherwise each is on its own days. */
  turns?: boolean;
}

export interface GymClass {
  id: string;
  name: string;
  stream: string;
  /** The days it is on, Monday being 0, each with its times ("17:30"). */
  days: { day: number; times: string[] }[];
  /** As they were last typed, with how long each is. */
  rows?: Row[];
  /** In the order they run, never two at once. Each fills the days its workouts are on. */
  programs: ClassProgram[];
  /** Workouts written for dates, by the Monday of their week. One is done in place of a program's. */
  own: Record<string, Week>;
  /** Blocks written on the day, by the date and the program's block. */
  filled: Record<string, Week>;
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

export const classDays = (c: GymClass) => c.days.map((d) => d.day);

/** What a class does on a date. */
export interface DayWorkout {
  date: string;
  week: Week;
  /** The workout's id. */
  id: string;
  name: string;
  written: boolean;
  /** Its blocks that are still to be written. */
  toWrite: string[];
  /** Where it is from, and how many weeks in. Without one, it was written for the date. */
  from?: { program: ClassProgram; week: number };
}
export const fillKey = (date: string, block: string) => `${date} ${block}`;

const ownOn = (c: GymClass, date: string): DayWorkout | undefined => {
  const week = c.own[mondayOf(date)];
  const workout = week?.workouts.find((w) => w.days?.includes(weekdayOf(date)));
  return week && workout
    ? {
        ...{ date, week, id: workout.id, name: workout.name, toWrite: [] },
        written: hasExercises(week, workout.id),
      }
    : undefined;
};

/** With the blocks that were written for this date. */
function onDate(c: GymClass, date: string, week: Week, id: string) {
  const later = week.blocks.filter((b) => b.workout === id && b.onTheDay);
  const its = (block: string) => c.filled[fillKey(date, block)];
  const groups = later.flatMap((b) =>
    (its(b.id)?.groups ?? []).map((g) => ({ ...g, block: b.id })),
  );
  return {
    toWrite: later
      .filter((b) => !groups.some((g) => g.block === b.id && g.exercises.length > 0))
      .map((b) => b.name || "A block"),
    week:
      groups.length > 0
        ? {
            ...week,
            blocks: week.blocks.map((b) => {
              const [mine] = its(b.id)?.blocks ?? [];
              return mine ? { ...mine, id: b.id, workout: b.workout, onTheDay: true } : b;
            }),
            groups: [...week.groups, ...groups],
          }
        : week,
  };
}

/** What a program gives each class while it runs. Dates with a workout of their own are left out. */
export function workoutsOf(c: GymClass, program: ClassProgram): DayWorkout[] {
  let turn = 0;
  return weeksOf(program.phases).flatMap(({ week }, n) =>
    classDays(c).flatMap((day) => {
      const date = addDays(program.from, 7 * n + day);
      if (ownOn(c, date)) return [];
      const workout = program.turns
        ? week.workouts[turn++ % week.workouts.length]
        : week.workouts.find((w) => w.days?.includes(day));
      if (!workout) return [];
      const { id, name } = workout;
      return [
        {
          ...{ date, id, name, written: hasExercises(week, id), from: { program, week: n } },
          ...onDate(c, date, week, id),
        },
      ];
    }),
  );
}
export const programAt = (c: GymClass, date: string) =>
  c.programs.find((p) => p.from <= date && endOf(p) > date);
export function dayOn(c: GymClass, date: string): DayWorkout | undefined {
  const program = programAt(c, date);
  return ownOn(c, date) ?? (program && workoutsOf(c, program).find((w) => w.date === date));
}
/** The program that has something else for a date with a workout of its own. */
export function insteadOf(c: GymClass, date: string): ClassProgram | undefined {
  const program = programAt(c, date);
  const days = program && weeksOf(program.phases)[weeksBetween(program.from, mondayOf(date))]?.week;
  return program?.turns || days?.workouts.some((w) => w.days?.includes(weekdayOf(date)))
    ? program
    : undefined;
}

/** The dates of a program that have a workout of their own instead. */
export const replacedIn = (c: GymClass, program: ClassProgram) =>
  Object.entries(c.own)
    .flatMap(([monday, its]) =>
      its.workouts.flatMap((w) =>
        (w.days ?? []).map((day) => ({ date: addDays(monday, day), day, name: w.name })),
      ),
    )
    .filter((r) => insteadOf(c, r.date) === program)
    .map((r) => ({ ...r, week: weeksBetween(program.from, mondayOf(r.date)) }));

export interface ClassDate {
  date: string;
  workout: DayWorkout | undefined;
  missing: boolean;
}
/** Every date of the class in this stretch. */
export function datesOf(c: GymClass, from: string, until: string): ClassDate[] {
  const given = new Map(
    c.programs
      .filter((p) => p.from < until && endOf(p) > from)
      .flatMap((p) => workoutsOf(c, p))
      .map((w) => [w.date, w]),
  );
  const out: ClassDate[] = [];
  for (let monday = mondayOf(from); monday < until; monday = addDays(monday, 7))
    for (const day of classDays(c)) {
      const date = addDays(monday, day);
      if (date < from || date >= until) continue;
      const workout = ownOn(c, date) ?? given.get(date);
      out.push({ date, workout, missing: !workout?.written && isDue(c, date) });
    }
  return out;
}
/** In the next seven days, for a class that had workouts lately. */
export const isDue = (c: GymClass, date: string) =>
  date >= TODAY &&
  date < addDays(TODAY, 7) &&
  (c.programs.some((p) => p.from <= TODAY && endOf(p) > addDays(TODAY, -14)) ||
    [0, -7, -14].some((n) => c.own[addDays(THIS_WEEK, n)]));

/** Changes the workouts written for a week's dates. */
export function withOwn(c: GymClass, date: string, change: (its: Week) => Week): GymClass {
  const monday = mondayOf(date);
  const { [monday]: its = together([]), ...others } = c.own;
  const next = change(its);
  return { ...c, own: next.workouts.length > 0 ? { ...others, [monday]: next } : others };
}
/** To write for one date, from a program or another date. */
export function forOneDate(week: Week): Week {
  const copy = copyOfWeek(week);
  return { ...copy, blocks: copy.blocks.map(({ onTheDay: _, ...b }) => b) };
}
/** Without the dates that were opened and left empty. */
export const withoutBlank = (c: GymClass): GymClass =>
  Object.keys(c.own).reduce(
    (now, monday) =>
      withOwn(now, monday, (its) =>
        its.workouts
          .filter((w) => isBlank(its, w))
          .reduce((left, { id }) => withoutWorkout(left, id), its),
      ),
    c,
  );
/** The dates of this week that have nothing yet, as they were the week before. */
export function copiedFromLast(c: GymClass, monday: string): GymClass | undefined {
  const last = c.own[addDays(monday, -7)];
  const free = datesOf(c, monday, addDays(monday, 7))
    .filter((d) => d.date >= TODAY && !d.workout?.written)
    .map((d) => weekdayOf(d.date))
    .filter((d) => last?.workouts.some((w) => w.days?.includes(d)));
  return last && free.length > 0
    ? withOwn(c, monday, (its) => filledFrom(its, last, free))
    : undefined;
}

const countOf = (all: DayWorkout[]) => new Set(all.map((w) => w.id)).size;
/** How many are still to be written for classes to come. */
export const missingIn = (c: GymClass, p: ClassProgram) =>
  countOf(workoutsOf(c, p).filter((w) => !w.written && w.date >= TODAY));
export const isWritten = (p: ClassProgram) =>
  weeksOf(p.phases).some(({ week }) => week.workouts.some((w) => hasExercises(week, w.id)));

export const weeksLine = (n: number) => `${n} ${n === 1 ? "week" : "weeks"}`;
/** Its name, or how long it is without one. */
export const nameOf = (p: ClassProgram) => p.name || weeksLine(lengthOf(p.phases));
/** What its bar says. */
export function barText(c: GymClass, p: ClassProgram, full: boolean): string {
  const n = missingIn(c, p);
  const what = full ? ` ${n === 1 ? "workout" : "workouts"}` : "";
  return n === 0 ? nameOf(p) : `${nameOf(p)}, ${n}${what} missing`;
}

/** A stretch of the calendar: with a program, or with nothing. */
export type Stretch = { from: string; to: string } & (
  | { kind: "program"; program: ClassProgram }
  | { kind: "free" }
);

export function stretchesOf(c: GymClass, from: string, until: string): Stretch[] {
  const out: Stretch[] = [];
  let at = from;
  for (const program of c.programs) {
    const to = endOf(program);
    if (program.from >= until || to <= from) continue;
    if (program.from > at) out.push({ kind: "free", from: at, to: program.from });
    out.push({ kind: "program", program, from: program.from, to });
    at = to;
  }
  if (at < until) out.push({ kind: "free", from: at, to: until });
  return out;
}
/** Where nothing is planned any more in a free stretch, from this week on. */
export function emptyFrom(c: GymClass, from: string, to: string): string {
  const last = datesOf(c, from, to).findLast((d) => d.missing || d.workout)?.date;
  return laterOf(laterOf(from, THIS_WEEK), last ? addDays(mondayOf(last), 7) : from);
}

/** The Mondays a program can start on, for a year. */
export const freeMondays = (c: GymClass) =>
  Array.from({ length: 52 }, (_, i) => addDays(THIS_WEEK, 7 * i)).filter((m) => !programAt(c, m));
/** The Mondays a program fits on if it is moved, for a year. */
export function mondaysFor(c: GymClass, program: ClassProgram): string[] {
  const others = { ...c, programs: c.programs.filter((p) => p !== program) };
  return freeMondays(others).filter((m) => {
    const end = addDays(m, 7 * lengthOf(program.phases));
    return !others.programs.some((p) => p.from < end && endOf(p) > m);
  });
}
/** On other days. What was on a day it no longer has goes to the day that took its place, from this week on. */
export function withNewDays(c: GymClass, days: GymClass["days"]): GymClass {
  const next = days.map((d) => d.day);
  const gone = classDays(c).filter((d) => !next.includes(d));
  const added = next.filter((d) => !classDays(c).includes(d));
  if (gone.length === 0) return { ...c, days };
  const to = new Map(gone.map((d, i) => [d, added[i]]));
  const moved = (its: Week): Week => ({
    ...its,
    workouts: its.workouts.map(({ days: had, ...w }) => {
      const now = had?.map((d) => (to.has(d) ? to.get(d) : d)).filter((d) => d !== undefined);
      return now && now.length > 0 ? { ...w, days: now.toSorted((a, b) => a - b) } : w;
    }),
  });
  return {
    ...c,
    days,
    programs: c.programs.map((p) =>
      p.turns || endOf(p) <= THIS_WEEK ? p : { ...p, phases: eachWeek(p.phases, moved) },
    ),
    own: Object.fromEntries(
      Object.entries(c.own).map(([monday, its]) => [monday, monday < THIS_WEEK ? its : moved(its)]),
    ),
  };
}
/** Where the next program can start: after all that is planned. */
export function nextStart(c: GymClass): string {
  const last = c.programs.at(-1);
  const own = Object.keys(c.own).toSorted().at(-1);
  return [THIS_WEEK, ...(last ? [endOf(last)] : []), ...(own ? [addDays(own, 7)] : [])].reduce(
    laterOf,
  );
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

/** Nothing written yet, on these days. */
export const blankOn = (groups: number[][]): Week =>
  together(
    groups.map((on) => {
      const its = newWorkout();
      return { ...its, workouts: its.workouts.map((w) => ({ ...w, days: on })) };
    }),
  );
export const mostWorkouts = (phases: Phase[]) =>
  Math.max(...weeksOf(phases).map(({ week }) => week.workouts.length));
/** Which days are together, in the last week of this. */
export const groupsOf = (phases: Phase[]): number[][] =>
  (weeksOf(phases).at(-1)?.week.workouts ?? [])
    .map((w) => w.days ?? [])
    .filter((d) => d.length > 0);
/** Nothing written yet, with the same days together as the program before it. */
export function blankWeek(c: GymClass, from: string): Week {
  const last = c.programs.findLast((p) => p.from < from && !p.turns);
  const groups = last ? groupsOf(last.phases) : [];
  return blankOn(groups.length > 0 ? groups : classDays(c).map((d) => [d]));
}
/** Every week that was written, changed. */
export const eachWeek = (phases: Phase[], change: (own: Week, id: string) => Week): Phase[] =>
  phases.map((p) => ({
    ...p,
    weeks: p.weeks.map((w) => (w.own ? { ...w, own: change(w.own, w.id) } : w)),
  }));
/** After a change to a program on set days. Moving a workout to other days moves it in every week. */
export function withDaysKept(before: Phase[], after: Phase[], days: number[]): Phase[] {
  const had = new Map(before.flatMap((x) => x.weeks).map((w) => [w.id, w.own]));
  const groups = groupsOf(before);
  const moved: { id: string; from: Week; to: Week }[] = [];
  const kept = eachWeek(after, (own, id) => {
    const was = had.get(id);
    if (own === was) return own;
    // A new phase starts with the same days as the rest.
    if (!was && own.workouts.every((w) => !w.days && isBlank(own, w)))
      return groups.length > 0 ? blankOn(groups) : own;
    const next = was ? keptOnDays(was, own, days) : onDays(own, days);
    const on = (w: Week) => w.workouts.map((x) => `${x.id} ${x.days}`).toSorted();
    const same = was && was.workouts.length === next.workouts.length;
    if (same && on(was).join() !== on(next).join()) moved.push({ id, from: was, to: next });
    return next;
  });
  const [change] = moved;
  return change
    ? eachWeek(kept, (own, id) =>
        id === change.id ? own : daysFollowed(own, change.from, change.to),
      )
    : kept;
}
/** Its workouts one after the other, whatever the day. */
export const anyDay = (week: Week): Week => {
  const some = week.workouts.filter((w) => !isBlank(week, w));
  return withoutDays({ ...week, workouts: some.length > 0 ? some : week.workouts.slice(0, 1) });
};
/** In order, or each on its days. */
export function withTurns(c: GymClass, p: ClassProgram, turns: boolean): ClassProgram {
  const { turns: _, ...rest } = p;
  return turns
    ? { ...rest, turns, phases: eachWeek(p.phases, anyDay) }
    : { ...rest, phases: eachWeek(p.phases, (own) => onDays(own, classDays(c))) };
}

const inWords = (list: string[]) =>
  list.length < 2 ? list.join("") : `${list.slice(0, -1).join(", ")} and ${list.at(-1)}`;
export const timesText = (times: string[]) => inWords(times.map(clock));
/** "Mon, Wed, Fri", "Mon to Sat". */
export function daysText(c: GymClass): string {
  const days = c.days.map((d) => d.day);
  const [first = 0] = days;
  const last = days.at(-1) ?? first;
  return days.length > 2 && last - first === days.length - 1
    ? `${DAYS[first]} to ${DAYS[last]}`
    : days.map((d) => DAYS[d]).join(", ");
}

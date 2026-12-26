// A member's own workouts (stage 143): the rules the pack's tools and its screens share. Pure: no
// reads, no React. A workout is a list of exercises with their sets, as the member's phone holds
// it; the session record keeps it as a plan of the layout's shape, so every reader of a session
// (the history, the coach's client view, the bests) reads an own workout as any other.
import type { DocumentSchema } from "@composable-os/sdk";
import type { Item, Session, SetTarget } from "./layout.ts";
import { addDays, mondayOf } from "./timetable.ts";

/** What a set of an exercise records: the bank's "Measured by". */
export const MEASURES = ["weight_reps", "reps", "time", "hold", "distance"] as const;
export type Measure = (typeof MEASURES)[number];

/** The most exercises a workout holds, and sets an exercise. */
export const OWN_EXERCISES_MAX = 30;
export const OWN_SETS_MAX = 12;
/** Items a block of the layout holds: a longer workout goes on in the next block. */
const ITEMS_PER_BLOCK = 10;

/** One set of a workout: the numbers it has, and whether it was done. */
export interface OwnSet {
  reps?: number;
  seconds?: number;
  /** Kilograms. */
  load?: number;
  metres?: number;
  done?: boolean;
}

/** An exercise of a workout: one of the bank's or the member's own, once each. */
export interface OwnItem {
  exercise: string;
  sets: OwnSet[];
}

/** The measure a value names; the bank's own default for one it does not. */
export const measureOf = (value: unknown): Measure =>
  MEASURES.find((m) => m === value) ?? "weight_reps";

const number = (value: unknown): number | undefined =>
  typeof value === "number" && Number.isFinite(value) ? value : undefined;

/**
 * A set as the layout writes one. A set with no number yet (the member has not typed one) is "as
 * many as they can" (`max`), the one kind that says no number.
 */
export function targetOf(set: OwnSet, measure: Measure): SetTarget {
  const load = set.load !== undefined ? { load: set.load } : {};
  if (measure === "distance") {
    return set.metres && set.metres >= 1
      ? { kind: "distance", metres: Math.min(100_000, Math.round(set.metres)), ...load }
      : { kind: "max", of: "time", ...load };
  }
  if (measure === "time" || measure === "hold") {
    if (!set.seconds || set.seconds < 1) return { kind: "max", of: "time", ...load };
    // A hold the layout takes is at most ten minutes; a longer one is a time.
    return measure === "hold" && set.seconds <= 600
      ? { kind: "hold", seconds: set.seconds, ...load }
      : { kind: "time", seconds: set.seconds, ...load };
  }
  return set.reps && set.reps >= 1
    ? { kind: "reps", reps: set.reps, ...load }
    : { kind: "max", of: "reps", ...load };
}

/** The numbers of a set as the layout writes one. */
export function setOf(target: SetTarget): OwnSet {
  const load = target.load !== undefined ? { load: target.load } : {};
  if (target.kind === "reps") return { reps: target.reps, ...load };
  if (target.kind === "time" || target.kind === "hold") return { seconds: target.seconds, ...load };
  if (target.kind === "distance") return { metres: target.metres, ...load };
  return load;
}

/** The label of a workout's nth exercise (from 0): A1 to A10, then B1. */
export const itemLabel = (index: number): string =>
  `${String.fromCharCode(65 + Math.floor(index / ITEMS_PER_BLOCK))}${(index % ITEMS_PER_BLOCK) + 1}`;

/** A workout as a session's plan. */
export function planOf(
  name: string,
  items: readonly OwnItem[],
  measures: ReadonlyMap<string, Measure>,
): Session {
  const blocks: Session["blocks"] = [];
  items.forEach((item, i) => {
    if (i % ITEMS_PER_BLOCK === 0) {
      blocks.push({ label: String.fromCharCode(65 + i / ITEMS_PER_BLOCK), items: [] });
    }
    const measure = measures.get(item.exercise) ?? "weight_reps";
    const written: Item = {
      kind: "all",
      label: itemLabel(i),
      exercises: [{ exercise: item.exercise, sets: item.sets.map((s) => targetOf(s, measure)) }],
    };
    blocks.at(-1)?.items.push(written);
  });
  return { name, blocks };
}

/** A set logged on a workout, by its exercise and number. */
export interface LoggedOwnSet {
  exercise: string | null;
  setNumber: number | null;
  reps: number | null;
  seconds: number | null;
  load: number | null;
  metres: number | null;
}

/** A plan read back as a workout, with what was logged on it. */
export function itemsOf(
  plan: Session | null | undefined,
  logged: readonly LoggedOwnSet[] = [],
): OwnItem[] {
  const out: OwnItem[] = [];
  for (const block of plan?.blocks ?? []) {
    for (const item of block.items) {
      if (item.kind !== "all") continue;
      for (const p of item.exercises) {
        const sets = p.sets.map((target, i): OwnSet => {
          const done = logged.find((l) => l.exercise === p.exercise && l.setNumber === i + 1);
          if (!done) return setOf(target);
          const values = Object.fromEntries(
            (["reps", "seconds", "load", "metres"] as const).flatMap((k) => {
              const value = number(done[k]);
              return value === undefined ? [] : [[k, value]];
            }),
          );
          return { ...values, done: true };
        });
        out.push({ exercise: p.exercise, sets });
      }
    }
  }
  return out;
}

/** The numbers a set of this measure keeps: kilograms never go on a set counted in reps alone. */
export function kept(set: OwnSet, measure: Measure): OwnSet {
  const out: OwnSet = set.done ? { done: true } : {};
  if (measure === "weight_reps" || measure === "reps") {
    if (set.reps !== undefined) out.reps = set.reps;
  }
  if (measure === "weight_reps" && set.load !== undefined) out.load = set.load;
  if ((measure === "time" || measure === "hold" || measure === "distance") && set.seconds)
    out.seconds = set.seconds;
  if (measure === "distance" && set.metres !== undefined) out.metres = set.metres;
  return out;
}

// --- The weekly goal ------------------------------------------------------------------------------

/** A number of workouts a week, from the Monday it began. */
export interface GoalNumber {
  from: string;
  perWeek: number;
}

/** The numbers a member's goal has had, oldest first (`programs.goal`'s `numbers`). */
export const GOAL_NUMBERS_SCHEMA: DocumentSchema = {
  root: {
    type: "object",
    fields: {
      all: {
        type: "array",
        max: 200,
        of: {
          type: "object",
          fields: {
            from: {
              type: "text",
              min: 10,
              max: 10,
              description: "The Monday it began: YYYY-MM-DD",
            },
            perWeek: { type: "number", min: 1, max: 7, integer: true },
          },
        },
      },
    },
  },
};

/**
 * The numbers with a new one from this week on. A week already met on the number it had stays
 * met: only this week and the weeks after it go by the new one.
 */
export function withGoal(
  numbers: readonly GoalNumber[],
  perWeek: number,
  today: string,
  before: number,
): GoalNumber[] {
  const from = mondayOf(today);
  // The first pick: the weeks before it went by the gym's own number.
  const past = numbers.length
    ? numbers.filter((n) => n.from < from)
    : [{ from: "2000-01-03", perWeek: before }];
  return [...past, { from, perWeek }].slice(-200);
}

/** The number a week went by. */
export function goalFor(numbers: readonly GoalNumber[], week: string, fallback: number): number {
  let found: number | null = null;
  for (const n of numbers) if (n.from <= week) found = n.perWeek;
  return found ?? fallback;
}

/**
 * This week against the member's goal, and the weeks in a row they met it: this week once it is
 * met, and every week before it back to the first one missed. A missed week starts the count
 * again; what they did stays done.
 */
export function goalProgress(
  days: readonly string[],
  today: string,
  numbers: readonly GoalNumber[],
  fallback: number,
): { perWeek: number; thisWeek: number; weeksInARow: number } {
  const byWeek = new Map<string, number>();
  for (const day of days) {
    if (day > today) continue;
    const week = mondayOf(day);
    byWeek.set(week, (byWeek.get(week) ?? 0) + 1);
  }
  const monday = mondayOf(today);
  const met = (week: string) => (byWeek.get(week) ?? 0) >= goalFor(numbers, week, fallback);
  let weeksInARow = met(monday) ? 1 : 0;
  for (let week = addDays(monday, -7); met(week); week = addDays(week, -7)) weeksInARow += 1;
  return {
    perWeek: goalFor(numbers, monday, fallback),
    thisWeek: byWeek.get(monday) ?? 0,
    weeksInARow,
  };
}

// --- Bests ----------------------------------------------------------------------------------------

/** The best of an exercise: the heaviest load, the most reps, the longest time and distance. */
export interface OwnBest {
  load: number | null;
  reps: number | null;
  seconds: number | null;
  metres: number | null;
}

/** The set that says how it went: the heaviest, then the most reps; else the most of its count. */
export function topSet(sets: readonly OwnSet[], measure: Measure): OwnSet | null {
  const size = (s: OwnSet): [number, number] =>
    measure === "weight_reps"
      ? [s.load ?? 0, s.reps ?? 0]
      : measure === "reps"
        ? [s.reps ?? 0, 0]
        : measure === "distance"
          ? [s.metres ?? 0, 0]
          : [s.seconds ?? 0, 0];
  let top: OwnSet | null = null;
  for (const s of sets) {
    const [a, b] = size(s);
    const [c, d] = top ? size(top) : [0, 0];
    if ((a > c || (a === c && b > d)) && (a > 0 || b > 0)) top = s;
  }
  return top;
}

/**
 * How far this workout's top set beats the member's best before it, in the exercise's own unit
 * (kilograms, reps, seconds, metres); null when it does not, or when there was none to beat.
 */
export function bestBy(
  sets: readonly OwnSet[],
  before: OwnBest | null | undefined,
  measure: Measure,
): number | null {
  const top = topSet(sets, measure);
  if (!top || !before) return null;
  const field =
    measure === "weight_reps"
      ? "load"
      : measure === "reps"
        ? "reps"
        : measure === "distance"
          ? "metres"
          : "seconds";
  const [now, was] = [top[field], before[field]];
  if (now === undefined || was === null || was === 0 || now <= was) return null;
  return Math.round((now - was) * 100) / 100;
}

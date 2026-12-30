// A week's workouts in order, the blocks in each and the exercises in those. Blocks and groups are one list each, workout by workout.
import type { BlockSettings, BlockType } from "./block-types.ts";
import { type ProgramExercise, pastKey, sourceKey } from "./model.ts";
import { type Group, join, single } from "./supersets.ts";

export interface Workout {
  id: string;
  /** Optional: without one it goes by its place, like Workout 1. */
  name: string;
  /** Words for the member. */
  note?: string;
  /** Words only coaches see. */
  coachNote?: string;
  /** On set days: which ones, Monday being 0. */
  days?: number[];
}

export interface Block extends BlockSettings {
  id: string;
  /** The workout it is in. */
  workout: string;
  /** Optional: the letter comes from its place. */
  name: string;
  /** Words for the member. */
  note?: string;
  /** Words only coaches see. */
  coachNote?: string;
  /** How it is run. Without one, its exercises are done in order, each with its own sets. */
  type?: BlockType | undefined;
  /** In a class's program: left empty, and written for each class. */
  onTheDay?: boolean | undefined;
}

/** As many rounds as the block had sets, and the rest its superset had. */
const firstRounds = (own: Group[]): Pick<Block, "rounds" | "rest"> => ({
  rounds: String(
    Math.max(
      1,
      ...own
        .flatMap((g) => g.exercises)
        .map((x) => x.sets.filter((s) => s.type === "normal").length),
    ),
  ),
  rest: own.find((g) => g.exercises.length > 1)?.rest || "1:30",
});

export interface Week {
  workouts: Workout[];
  blocks: Block[];
  groups: Group[];
}

export type ChangeWeek = (change: (week: Week) => Week) => void;

/** A to Z, then AA. */
export const letterOf = (i: number): string =>
  (i < 26 ? "" : letterOf(Math.floor(i / 26) - 1)) + String.fromCharCode(65 + (i % 26));

/** A1, A2 and so on, or plain 1, 2, by each exercise's key. The letters start again in each workout. */
export const numbersOf = ({ workouts, blocks, groups }: Week, plain = false) =>
  new Map(
    workouts.flatMap((w) =>
      blocks
        .filter((b) => b.workout === w.id)
        .flatMap((b, i) =>
          groups
            .filter((g) => g.block === b.id)
            .flatMap((g) => g.exercises)
            .map((x, n) => [x.key, `${plain ? "" : letterOf(i)}${n + 1}`] as const),
        ),
    ),
  );

export function inOrder(week: Week): Week {
  const blocks = week.workouts.flatMap((w) => week.blocks.filter((b) => b.workout === w.id));
  return {
    workouts: week.workouts,
    blocks,
    groups: blocks.flatMap((b) => week.groups.filter((g) => g.block === b.id)),
  };
}

const moved = <T extends { id: string }>(all: T[], id: string, before: number): T[] => {
  const at = all.findIndex((x) => x.id === id);
  const moving = all[at];
  return moving
    ? all.toSpliced(at, 1).toSpliced(before > at ? before - 1 : before, 0, moving)
    : all;
};

/**
 * Run another way. A block type has every exercise in the round, so a superset comes apart, and what
 * is still side by side goes back together when the block type goes.
 */
export function withType(week: Week, id: string, type?: BlockType): Week {
  const { blocks, groups } = week;
  const apart = (g: Group): Group[] =>
    g.exercises.length === 1
      ? [g]
      : g.exercises.map((x) => ({ ...single(x, g.block), was: { id: g.id, rest: g.rest } }));
  const together = (all: Group[], { was, ...g }: Group): Group[] => {
    const last = all.at(-1);
    return was && last?.id === was.id
      ? [...all.slice(0, -1), { ...last, exercises: [...last.exercises, ...g.exercises] }]
      : [...all, was ? { ...g, ...was } : g];
  };
  const own = groups.filter((g) => g.block === id);
  return inOrder({
    ...week,
    blocks: blocks.map((b) =>
      b.id === id
        ? { ...(type === "rounds" || type === "forTime" ? firstRounds(own) : {}), ...b, type }
        : b,
    ),
    groups: [
      ...groups.filter((g) => g.block !== id),
      ...(type ? own.flatMap(apart) : own.reduce(together, [])),
    ],
  });
}

/** Into this workout, before the block that stands at `before` now. */
export const moveBlock = (week: Week, id: string, before: number, workout: string): Week =>
  inOrder({
    ...week,
    blocks: moved(week.blocks, id, before).map((b) => (b.id === id ? { ...b, workout } : b)),
  });

/** Before the workout that stands at `before` now. */
export const moveWorkout = (week: Week, id: string, before: number): Week =>
  inOrder({ ...week, workouts: moved(week.workouts, id, before) });

export const withoutBlock = (week: Week, id: string): Week => ({
  ...week,
  blocks: week.blocks.filter((b) => b.id !== id),
  groups: week.groups.filter((g) => g.block !== id),
});

export const withBlock = (week: Week, block: Block, at: number, its: Group[]): Week =>
  inOrder({
    ...week,
    blocks: week.blocks.toSpliced(at, 0, block),
    groups: [...week.groups, ...its],
  });

/** One workout, with its blocks and their exercises. */
export function onlyWorkout({ workouts, blocks, groups }: Week, id: string): Week {
  const own = blocks.filter((b) => b.workout === id);
  return {
    workouts: workouts.filter((w) => w.id === id),
    blocks: own,
    groups: groups.filter((g) => own.some((b) => b.id === g.block)),
  };
}

export const withoutWorkout = (week: Week, id: string): Week =>
  inOrder({ ...week, workouts: week.workouts.filter((w) => w.id !== id) });

export const withWorkout = (week: Week, its: Week, at: number): Week =>
  inOrder({
    workouts: week.workouts.toSpliced(at, 0, ...its.workouts),
    blocks: [...week.blocks, ...its.blocks],
    groups: [...week.groups, ...its.groups],
  });

export const newBlock = (workout: string): Block => ({
  id: crypto.randomUUID(),
  workout,
  name: "",
});

/** An empty one, with a block to start in. */
export function newWorkout(): Week {
  const id = crypto.randomUUID();
  return { workouts: [{ id, name: "" }], blocks: [newBlock(id)], groups: [] };
}

export function copyOfExercise(x: ProgramExercise): ProgramExercise {
  const levels = x.levels?.map(copyOfExercise);
  const pick = levels?.[x.levels?.findIndex((l) => l.key === x.pick) ?? -1]?.key;
  return {
    ...x,
    key: crypto.randomUUID(),
    exercise: pastKey(x),
    copyOf: sourceKey(x),
    ...(levels ? { levels } : {}),
    ...(pick ? { pick } : {}),
    ...(x.parts ? { parts: { ...x.parts, exercises: x.parts.exercises.map(copyOfExercise) } } : {}),
  };
}

/** The same workouts again, under keys of their own. */
export function copyOfWeek({ workouts, blocks, groups }: Week): Week {
  const ids = new Map<string, string>();
  const fresh = (old: string) => {
    const known = ids.get(old) ?? crypto.randomUUID();
    ids.set(old, known);
    return known;
  };
  return {
    workouts: workouts.map((w) => ({ ...w, id: fresh(w.id) })),
    blocks: blocks.map((b) => ({ ...b, id: fresh(b.id), workout: fresh(b.workout) })),
    groups: groups.map((g) => ({
      ...g,
      id: fresh(g.id),
      block: fresh(g.block),
      exercises: g.exercises.map(copyOfExercise),
      ...(g.was ? { was: { ...g.was, id: fresh(g.was.id) } } : {}),
    })),
  };
}

export function copyOfWorkout(week: Week, id: string): Week {
  const copy = copyOfWeek(onlyWorkout(week, id));
  return {
    ...copy,
    workouts: copy.workouts.map((w) => ({ ...w, name: w.name && `${w.name} copy` })),
  };
}

/** At this place in its block, or as near as the block has. */
export function withGroup(week: Week, group: Group, at: number): Week {
  const { groups } = week;
  const own = groups.filter((g) => g.block === group.block);
  const others = groups.filter((g) => g.block !== group.block);
  return inOrder({ ...week, groups: [...others, ...own.toSpliced(at, 0, group)] });
}

/** A new one at the end of a block, or of the superset that one is in. */
export function withNew(week: Week, block: string, x: ProgramExercise, beside?: string): Week {
  const added = withGroup(week, single(x, block), week.groups.length);
  const last = beside && groupOf(week.groups, beside)?.exercises.at(-1);
  return last ? { ...added, groups: join(added.groups, x.key, last.key, "after") } : added;
}

export const groupOf = (groups: Group[], key: string) =>
  groups.find((g) => g.exercises.some((x) => x.key === key));

/** Puts back an exercise that was removed, into its superset if that is still there. */
export function withBack(
  week: Week,
  { group, at, exercise }: { group: Group; at: number; exercise: ProgramExercise },
): Week {
  const i = group.exercises.findIndex((x) => x.key === exercise.key);
  if (!week.groups.some((g) => g.id === group.id))
    return withGroup(week, { ...group, exercises: [exercise] }, at);
  return {
    ...week,
    groups: week.groups.map((g) =>
      g.id === group.id ? { ...g, exercises: g.exercises.toSpliced(i, 0, exercise) } : g,
    ),
  };
}

const inside = (x: ProgramExercise): ProgramExercise[] => [
  // One with others in it is them, not one more.
  ...(x.parts ? x.parts.exercises.flatMap(inside) : [x]),
  ...(x.levels ?? []).flatMap(inside),
];

/** How many times each exercise is in a workout, by its name; a progression by its name and "levels". */
export function countsIn({ blocks, groups }: Week, workout: string | undefined) {
  const own = new Set(blocks.filter((b) => b.workout === workout).map((b) => b.id));
  const counts = new Map<string, number>();
  for (const x of groups
    .filter((g) => own.has(g.block))
    .flatMap((g) => g.exercises.flatMap(inside))) {
    const id = countId(x.name, !!x.levels);
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return counts;
}

export const countId = (name: string, levels: boolean) =>
  `${name.trim().toLowerCase()}${levels ? " levels" : ""}`;

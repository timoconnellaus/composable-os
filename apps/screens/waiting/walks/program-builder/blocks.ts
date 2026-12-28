// A workout's blocks, in order, and the exercises in each. The groups are one list, block by block.
import type { ProgramExercise } from "./model.ts";
import { type Group, single } from "./supersets.ts";

export interface Block {
  id: string;
  /** Optional: the letter comes from its place. */
  name: string;
  /** Words for the member. */
  note?: string;
  /** Words only coaches see. */
  coachNote?: string;
}

export interface Workout {
  blocks: Block[];
  groups: Group[];
}

export type ChangeWorkout = (change: (workout: Workout) => Workout) => void;

/** A to Z, then AA. */
export const letterOf = (i: number): string =>
  (i < 26 ? "" : letterOf(Math.floor(i / 26) - 1)) + String.fromCharCode(65 + (i % 26));

/** A1, A2 and so on, by each exercise's key. */
export const numbersOf = ({ blocks, groups }: Workout) =>
  new Map(
    blocks.flatMap((b, i) =>
      groups
        .filter((g) => g.block === b.id)
        .flatMap((g) => g.exercises)
        .map((x, n) => [x.key, `${letterOf(i)}${n + 1}`] as const),
    ),
  );

const inOrder = (blocks: Block[], groups: Group[]): Workout => ({
  blocks,
  groups: blocks.flatMap((b) => groups.filter((g) => g.block === b.id)),
});

/** Before the block that stands at `before` now. */
export function moveBlock({ blocks, groups }: Workout, id: string, before: number): Workout {
  const at = blocks.findIndex((b) => b.id === id);
  const moving = blocks[at];
  if (!moving) return { blocks, groups };
  return inOrder(
    blocks.toSpliced(at, 1).toSpliced(before > at ? before - 1 : before, 0, moving),
    groups,
  );
}

export const withoutBlock = ({ blocks, groups }: Workout, id: string): Workout => ({
  blocks: blocks.filter((b) => b.id !== id),
  groups: groups.filter((g) => g.block !== id),
});

export const withBlock = (
  { blocks, groups }: Workout,
  block: Block,
  at: number,
  its: Group[],
): Workout => inOrder(blocks.toSpliced(at, 0, block), [...groups, ...its]);

/** At this place in its block, or as near as the block has. */
export function withGroup({ blocks, groups }: Workout, group: Group, at: number): Workout {
  const own = groups.filter((g) => g.block === group.block);
  const others = groups.filter((g) => g.block !== group.block);
  return inOrder(blocks, [...others, ...own.toSpliced(at, 0, group)]);
}

/** A new one at the end of a block, to be named. */
export const withNew = (workout: Workout, block: string): Workout => {
  const exercise: ProgramExercise = {
    key: crypto.randomUUID(),
    name: "",
    type: "weight-reps",
    moves: ["Down", "Up"],
    added: [],
    sets: [1, 2, 3].map((id) => ({ id, type: "normal", weight: "", reps: "" })),
  };
  return withGroup(workout, single(exercise, block), workout.groups.length);
};

/** Puts back an exercise that was removed, into its superset if that is still there. */
export function withBack(
  workout: Workout,
  { group, at, exercise }: { group: Group; at: number; exercise: ProgramExercise },
): Workout {
  const i = group.exercises.findIndex((x) => x.key === exercise.key);
  if (!workout.groups.some((g) => g.id === group.id))
    return withGroup(workout, { ...group, exercises: [exercise] }, at);
  return {
    ...workout,
    groups: workout.groups.map((g) =>
      g.id === group.id ? { ...g, exercises: g.exercises.toSpliced(i, 0, exercise) } : g,
    ),
  };
}

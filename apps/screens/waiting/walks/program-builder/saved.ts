// Blocks and workouts saved for any program: what is kept of one, and a fresh copy of it to add.
import { type Block, copyOfWeek, type Week, type Workout } from "./blocks.ts";
import type { LibraryItem } from "./library.ts";
import type { ProgramExercise } from "./model.ts";
import type { Group } from "./supersets.ts";

export type SavedKind = "block" | "workout";
export interface Saved {
  id: string;
  kind: SavedKind;
  name: string;
  /** A block stands in it with no workout around it. */
  its: Week;
}

/** Without the weights, or anything about the member it was written for. */
export function forAnyone(x: ProgramExercise): ProgramExercise {
  const { clinicianNotes: _, pick: __, ...kept } = x;
  return {
    ...kept,
    sets: x.sets.map(({ weight: _, ...set }) => set),
    ...(x.rounds ? { rounds: x.rounds.map(({ weight: _, ...asks }) => asks) } : {}),
    ...(x.levels ? { levels: x.levels.map(forAnyone) } : {}),
    ...(x.parts ? { parts: { ...x.parts, exercises: x.parts.exercises.map(forAnyone) } } : {}),
  };
}
const eachOf = (groups: Group[], change: (x: ProgramExercise) => ProgramExercise): Group[] =>
  groups.map((g) => ({ ...g, exercises: g.exercises.map(change) }));

export const blockToSave = (block: Block, groups: Group[]): Week => ({
  workouts: [],
  blocks: [{ ...block, workout: "" }],
  groups: eachOf(
    groups.filter((g) => g.block === block.id),
    forAnyone,
  ),
});
export const workoutToSave = (week: Week): Week => ({
  ...week,
  workouts: week.workouts.map(({ days: _, ...w }) => w),
  groups: eachOf(week.groups, forAnyone),
});

export function savedAs(kind: SavedKind, name: string, its: Week): Saved {
  const named = <T extends Block | Workout>(all: T[]) => all.map((one) => ({ ...one, name }));
  return {
    id: crypto.randomUUID(),
    kind,
    name,
    its:
      kind === "block"
        ? { ...its, blocks: named(its.blocks) }
        : { ...its, workouts: named(its.workouts) },
  };
}

/** As it goes into a program, with what clinicians have written for this member. */
export function fromSaved({ its }: Saved, library: LibraryItem[]): Week {
  const noted = (x: ProgramExercise): ProgramExercise => {
    const notes = library.find((i) => i.name === x.name && !i.progression)?.clinicianNotes;
    return {
      ...x,
      ...(notes ? { clinicianNotes: notes } : {}),
      ...(x.levels ? { levels: x.levels.map(noted) } : {}),
      ...(x.parts ? { parts: { ...x.parts, exercises: x.parts.exercises.map(noted) } } : {}),
    };
  };
  const copy = copyOfWeek(its);
  return { ...copy, groups: eachOf(copy.groups, noted) };
}

/** Its name, its blocks' names and its exercises', to search in. */
export const wordsIn = ({ name, its }: Saved) =>
  [
    name,
    ...its.blocks.map((b) => b.name),
    ...its.groups.flatMap((g) => g.exercises.map((x) => x.name)),
  ].join(" ");

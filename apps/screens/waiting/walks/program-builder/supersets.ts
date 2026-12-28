// Which exercises are done together, and what moving one does. An exercise on its own is a group of one.
import type { ProgramExercise } from "./model.ts";

export interface Group {
  id: string;
  /** After the last exercise of each round, once there are two or more. */
  rest: string;
  exercises: ProgramExercise[];
}

export const FIRST_REST = "1:30";

const alone = (exercise: ProgramExercise): Group => ({
  id: exercise.key,
  rest: "",
  exercises: [exercise],
});

/** The rest is the superset's, so an exercise joining one stops showing its own. */
export function superset(exercises: ProgramExercise[], rest?: string): Group {
  const own = exercises.find((x) => x.added.includes("rest") && x.sets[0]?.rest);
  return {
    id: exercises.map((x) => x.key).join(" + "),
    rest: rest || own?.sets[0]?.rest || FIRST_REST,
    exercises: exercises.map((x) => ({ ...x, added: x.added.filter((f) => f !== "rest") })),
  };
}

export const startWith = (all: (ProgramExercise | Group)[]): Group[] =>
  all.map((x) => ("exercises" in x ? x : alone(x)));

/** An exercise, or a level of a progression. */
export const find = (groups: Group[], key: string) =>
  groups
    .flatMap((g) => g.exercises)
    .flatMap((x) => [x, ...(x.levels ?? [])])
    .find((x) => x.key === key);

/** A progression that loses its last level goes too. */
const without = (groups: Group[], key: string) =>
  groups.map((g) => ({
    ...g,
    exercises: g.exercises
      .filter((x) => x.key !== key)
      .map((x) => (x.levels ? { ...x, levels: x.levels.filter((l) => l.key !== key) } : x))
      .filter((x) => x.levels?.length !== 0),
  }));

const filled = (groups: Group[]) => groups.filter((g) => g.exercises.length > 0);

/** Joined to another, or to the superset that one is in, right after or right before it. */
export function join(groups: Group[], key: string, to: string, side: "after" | "before"): Group[] {
  const moving = find(groups, key);
  if (!moving || key === to) return groups;
  return filled(
    without(groups, key).map((g) => {
      const at = g.exercises.findIndex((x) => x.key === to);
      if (at < 0) return g;
      const rest = g.exercises.length > 1 ? g.rest : undefined;
      const [joining] = superset([moving], rest).exercises;
      if (!joining) return g;
      const all = g.exercises.toSpliced(side === "after" ? at + 1 : at, 0, joining);
      // Those already in the superset keep a rest a coach has added to them.
      return rest === undefined ? superset(all) : { ...g, exercises: all };
    }),
  );
}

/** On its own, in the gap before the group that stands at `before` now. */
export function moveOut(groups: Group[], key: string, before: number): Group[] {
  const moving = find(groups, key);
  if (!moving) return groups;
  return filled(without(groups, key).toSpliced(before, 0, alone(moving)));
}

/** Into a progression, as the level before the one that stands at `before` now. */
export function moveInto(
  groups: Group[],
  key: string,
  progression: string,
  before: number,
): Group[] {
  const moving = find(groups, key);
  if (!moving || moving.levels) return groups;
  return filled(
    without(groups, key).map((g) => ({
      ...g,
      exercises: g.exercises.map((x) =>
        x.key === progression && x.levels
          ? { ...x, levels: x.levels.toSpliced(before, 0, moving) }
          : x,
      ),
    })),
  );
}

const moved = (all: ProgramExercise[], key: string, before: number) => {
  const at = all.findIndex((x) => x.key === key);
  const moving = all[at];
  if (!moving) return all;
  return all.toSpliced(at, 1).toSpliced(before > at ? before - 1 : before, 0, moving);
};

/** To another place in its superset or its progression, before the one that stands at `before` now. */
export function moveWithin(groups: Group[], key: string, before: number): Group[] {
  return groups.map((g) => ({
    ...g,
    exercises: moved(g.exercises, key, before).map((x) =>
      x.levels ? { ...x, levels: moved(x.levels, key, before) } : x,
    ),
  }));
}

/** "Set 4 is Back squat only", when some exercises have more sets than others. */
export function unevenText(all: ProgramExercise[]): string | undefined {
  // Each level of a progression has sets of its own, so there is no one number to compare.
  const exercises = all.filter((x) => !x.levels);
  const counts = exercises.map((x) => x.sets.filter((s) => s.type === "normal").length);
  const least = Math.min(...counts);
  const most = Math.max(...counts);
  if (least === most) return undefined;
  const parts: string[] = [];
  for (let from = least + 1; from <= most; ) {
    const names = exercises.filter((_, i) => (counts[i] ?? 0) >= from).map((x) => x.name);
    const to = Math.min(...counts.filter((n) => n >= from));
    parts.push(
      `${from === to ? `Set ${from} is` : `Sets ${from}–${to} are`} ${names.join(" and ")} only`,
    );
    from = to + 1;
  }
  return parts.join(". ");
}

// Which exercises are done together, and what moving one does. An exercise on its own is a group of one.
import type { ProgramExercise } from "./model.ts";

export interface Group {
  id: string;
  /** After the last exercise of each round, once there are two or more. */
  rest: string;
  exercises: ProgramExercise[];
}

const FIRST_REST = "1:30";

const alone = (exercise: ProgramExercise): Group => ({
  id: exercise.name,
  rest: "",
  exercises: [exercise],
});

/** The rest is the superset's, so an exercise joining one stops showing its own. */
export function superset(exercises: ProgramExercise[], rest?: string): Group {
  const own = exercises.find((x) => x.added.includes("rest") && x.sets[0]?.rest);
  return {
    id: exercises.map((x) => x.name).join(" + "),
    rest: rest || own?.sets[0]?.rest || FIRST_REST,
    exercises: exercises.map((x) => ({ ...x, added: x.added.filter((f) => f !== "rest") })),
  };
}

export const startWith = (all: (ProgramExercise | Group)[]): Group[] =>
  all.map((x) => ("exercises" in x ? x : alone(x)));

const find = (groups: Group[], name: string) =>
  groups.flatMap((g) => g.exercises).find((x) => x.name === name);

const without = (groups: Group[], name: string) =>
  groups.map((g) => ({ ...g, exercises: g.exercises.filter((x) => x.name !== name) }));

const filled = (groups: Group[]) => groups.filter((g) => g.exercises.length > 0);

/** Joined to another, or to the superset that one is in, right after or right before it. */
export function join(groups: Group[], name: string, to: string, side: "after" | "before"): Group[] {
  const moving = find(groups, name);
  if (!moving || name === to) return groups;
  return filled(
    without(groups, name).map((g) => {
      const at = g.exercises.findIndex((x) => x.name === to);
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
export function moveOut(groups: Group[], name: string, before: number): Group[] {
  const moving = find(groups, name);
  if (!moving) return groups;
  return filled(without(groups, name).toSpliced(before, 0, alone(moving)));
}

/** To another place in the superset it is in, before the one that stands at `before` now. */
export function moveWithin(groups: Group[], name: string, before: number): Group[] {
  return groups.map((g) => {
    const at = g.exercises.findIndex((x) => x.name === name);
    const moving = g.exercises[at];
    if (!moving) return g;
    return {
      ...g,
      exercises: g.exercises
        .toSpliced(at, 1)
        .toSpliced(before > at ? before - 1 : before, 0, moving),
    };
  });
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

// Which exercises are done together, and what moving one does. An exercise on its own is a group of one.
import { alternativesOf, mainOf, ownExercise, withAlternatives } from "./alternatives.ts";
import { type Parts, type ProgramExercise, pastKey } from "./model.ts";

export interface Group {
  id: string;
  /** The block it is in. */
  block: string;
  /** After the last exercise of each round, once there are two or more. */
  rest: string;
  exercises: ProgramExercise[];
  /** The superset it was in before its block got a block type. */
  was?: { id: string; rest: string };
}

const FIRST_REST = "1:30";

export const single = (exercise: ProgramExercise, block: string): Group => ({
  id: exercise.key,
  block,
  rest: "",
  // A level is named apart from the exercise it is.
  exercises: [{ ...exercise, name: mainOf(exercise).name }],
});

const noRest = (x: ProgramExercise): ProgramExercise => ({
  ...x,
  added: x.added.filter((f) => f !== "rest"),
  ...(x.parts ? { parts: { ...x.parts, exercises: x.parts.exercises.map(noRest) } } : {}),
});

/** The rest is the superset's, so an exercise joining one stops showing its own. */
export function superset(exercises: ProgramExercise[], rest?: string): Omit<Group, "block"> {
  const own = exercises.map(mainOf).find((x) => x.added.includes("rest") && x.sets[0]?.rest);
  return {
    id: exercises.map((x) => x.key).join(" + "),
    rest: rest || own?.sets[0]?.rest || FIRST_REST,
    exercises: exercises.map(noRest),
  };
}

/** A level with these exercises. When one is left, the level is that one. */
export function withParts(level: ProgramExercise, parts: Parts): ProgramExercise {
  const [only, second] = parts.exercises;
  return only && !second
    ? { ...only, key: level.key, name: level.name, exercise: pastKey(only) }
    : { ...level, parts };
}

const inLevel = (level: ProgramExercise) => level.parts?.exercises ?? [];
const levelsOf = (groups: Group[]) =>
  groups.flatMap((g) => g.exercises).flatMap((x) => x.levels ?? []);

/** The superset inside a level that this one is in. */
export const supersetInLevel = (groups: Group[], key: string) =>
  levelsOf(groups).find((l) => l.parts?.as === "superset" && inLevel(l).some((x) => x.key === key))
    ?.parts?.exercises;

const all = (x: ProgramExercise): ProgramExercise[] => [
  x,
  ...[...(x.levels ?? []), ...inLevel(x)].flatMap(all),
];
/** Whether it is this one, or this one is anywhere in it. */
export const holds = (x: ProgramExercise, key: string) => all(x).some((y) => y.key === key);

/** What it could be joined to inside progressions: a level, or one of a level's superset. */
export const joinableInLevels = (groups: Group[], key: string) =>
  find(groups, key)?.levels
    ? []
    : levelsOf(groups)
        .flatMap((l) => {
          if (l.parts?.as !== "superset") return [l];
          return inLevel(l).some((x) => x.key === key) ? [] : inLevel(l);
        })
        .filter((x) => x.name && !holds(x, key));

const changeLevels = (
  groups: Group[],
  change: (levels: ProgramExercise[]) => ProgramExercise[],
): Group[] =>
  groups.map((g) => ({
    ...g,
    exercises: g.exercises.map((x) => (x.levels ? { ...x, levels: change(x.levels) } : x)),
  }));

/** An exercise, wherever it is: on its own, a level, or one of several that stand together. */
export const find = (groups: Group[], key: string) =>
  groups
    .flatMap((g) => g.exercises)
    .flatMap(all)
    .find((x) => x.key === key);

const others = (x: ProgramExercise, key: string) =>
  inLevel(x)
    .filter((y) => y.key !== key)
    .map((y) => exerciseWithout(y, key));

const exerciseWithout = (x: ProgramExercise, key: string): ProgramExercise =>
  alternativesOf(x) && holds(x, key) ? withAlternatives(x, others(x, key)) : x;

const levelWithout = (level: ProgramExercise, key: string) =>
  level.parts && holds(level, key)
    ? withParts(level, { ...level.parts, exercises: others(level, key) })
    : level;

/** A progression that loses its last level goes too. */
export const without = (groups: Group[], key: string) =>
  changeLevels(groups, (levels) => levels.map((l) => levelWithout(l, key))).map((g) => ({
    ...g,
    exercises: g.exercises
      .filter((x) => x.key !== key)
      .map((x) => exerciseWithout(x, key))
      .map((x) => (x.levels ? { ...x, levels: x.levels.filter((l) => l.key !== key) } : x))
      .filter((x) => x.levels?.length !== 0),
  }));

export const filled = (groups: Group[]) => groups.filter((g) => g.exercises.length > 0);

function joinLevel(level: ProgramExercise, to: string, moving: ProgramExercise): ProgramExercise {
  if (level.key === to && level.parts?.as !== "superset") {
    const own = ownExercise(level, crypto.randomUUID());
    const { rest, exercises } = superset([own, moving]);
    return { ...level, parts: { as: "superset", rest, exercises } };
  }
  const at = inLevel(level).findIndex((x) => x.key === to);
  if (at < 0 || !level.parts) return level;
  const joining = superset([moving], level.parts.rest).exercises;
  return {
    ...level,
    parts: { ...level.parts, exercises: inLevel(level).toSpliced(at + 1, 0, ...joining) },
  };
}

/** Joined to another, or to the superset that one is in, right after or right before it. */
export function join(groups: Group[], key: string, to: string, side: "after" | "before"): Group[] {
  const moving = find(groups, key);
  if (!moving || key === to) return groups;
  if (joinableInLevels(groups, key).some((x) => x.key === to))
    return filled(
      changeLevels(without(groups, key), (levels) => levels.map((l) => joinLevel(l, to, moving))),
    );
  return filled(
    without(groups, key).map((g) => {
      const at = g.exercises.findIndex((x) => x.key === to);
      if (at < 0) return g;
      const rest = g.exercises.length > 1 ? g.rest : undefined;
      const [joining] = superset([moving], rest).exercises;
      if (!joining) return g;
      const all = g.exercises.toSpliced(side === "after" ? at + 1 : at, 0, joining);
      // Those already in the superset keep a rest a coach has added to them.
      return rest === undefined ? { ...superset(all), block: g.block } : { ...g, exercises: all };
    }),
  );
}

/** On its own in this block, in the gap before the group that stands at `before` now. */
export function moveOut(groups: Group[], key: string, before: number, block: string): Group[] {
  const moving = find(groups, key);
  if (!moving) return groups;
  return filled(without(groups, key).toSpliced(before, 0, single(moving, block)));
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

/** To another place in its superset, its level or its progression, before the one that stands at `before` now. */
export function moveWithin(groups: Group[], key: string, before: number): Group[] {
  return groups.map((g) => ({
    ...g,
    exercises: moved(g.exercises, key, before).map((x) =>
      x.levels
        ? {
            ...x,
            levels: moved(x.levels, key, before).map((l) =>
              l.parts
                ? { ...l, parts: { ...l.parts, exercises: moved(inLevel(l), key, before) } }
                : l,
            ),
          }
        : x,
    ),
  }));
}

/** "Set 4 is Back squat only", when some exercises have more sets than others. */
export function unevenText(all: ProgramExercise[]): string | undefined {
  // Each level of a progression has sets of its own, so there is no one number to compare.
  const exercises = all.filter((x) => !x.levels);
  const counts = exercises.map((x) => mainOf(x).sets.filter((s) => s.type === "normal").length);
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

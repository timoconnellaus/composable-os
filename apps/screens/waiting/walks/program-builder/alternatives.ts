// The exercises to choose one from. They stand in one exercise's place, the first being the main one.
import { type ProgramExercise, pastKey } from "./model.ts";

type Several = [ProgramExercise, ...ProgramExercise[]];

export const alternativesOf = (x: ProgramExercise): Several | undefined => {
  const [first, ...others] = x.parts?.as === "alternatives" ? x.parts.exercises : [];
  return first && [first, ...others];
};

/** The one that stands for it where only one can be shown or counted. */
export const mainOf = (x: ProgramExercise) => alternativesOf(x)?.[0] ?? x;

/** Everything in it that is one exercise, however it is put together. */
export const singlesOf = (x: ProgramExercise): ProgramExercise[] =>
  x.parts ? x.parts.exercises.flatMap(singlesOf) : [x];

/** Itself as the first of several, under a key of its own. */
export function ownExercise(x: ProgramExercise, key: string): ProgramExercise {
  const { name } = mainOf(x);
  return { ...x, key, name, exercise: pastKey(x) };
}

/** An exercise with these to choose from. When one is left, it is that one. */
export function withAlternatives(x: ProgramExercise, all: ProgramExercise[]): ProgramExercise {
  const [first, second] = all;
  if (!first) return x;
  return second
    ? { ...x, name: first.name, parts: { as: "alternatives", rest: "", exercises: all } }
    : { ...first, key: x.key, exercise: pastKey(first) };
}

/** With one more. It starts with the main one's sets, but another exercise needs another weight. */
export function withAlternative(x: ProgramExercise): ProgramExercise {
  const all = alternativesOf(x) ?? [ownExercise(x, crypto.randomUUID())];
  const { type, moves, added, sets, rounds } = all[0];
  return withAlternatives(x, [
    ...all,
    {
      ...{ key: crypto.randomUUID(), name: "", type, moves, added },
      sets: sets.map((s) => (s.weight ? { ...s, weight: "" } : s)),
      ...(rounds ? { rounds: rounds.map((r) => ({ ...r, weight: "" })) } : {}),
    },
  ]);
}

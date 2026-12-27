// What a session's screen reads to show its cards (stage 100): the bank's exercises and the ones
// the session names, the library's progressions and saved warm-ups, and the two things a card can
// save to them. One hook, so the program builder and the library's own screen read the same way.
import {
  type LadderLevel,
  ladderExercises,
  type ProgramsHooks,
  type WarmupContent,
} from "@composable-os/pack-programs/client";
import {
  type ExerciseInfo,
  exerciseInfo,
  type LibraryActions,
  type Lookup,
  type ProgressionInfo,
  type SavedWarmup,
} from "./class-session.tsx";

export type SessionReadHooks = Pick<
  ProgramsHooks,
  | "useBank"
  | "useExercises"
  | "useProgressionPage"
  | "useSaveWarmup"
  | "useWarmups"
  | "useWriteProgression"
>;

export function useSessionReads(programs: SessionReadHooks, exerciseIds: readonly string[]) {
  const bankPage = programs.useBank();
  const progressionPage = programs.useProgressionPage();
  const progressions: ProgressionInfo[] = (progressionPage.data?.items ?? []).map((r) => {
    const ladder = r.values.ladder as { levels?: LadderLevel[] } | null;
    return { id: r.id, name: String(r.values.name ?? ""), levels: ladder?.levels ?? [] };
  });
  const writeProgression = programs.useWriteProgression();
  const saveWarmup = programs.useSaveWarmup();
  // Read apart, and only those the bank's page left out: a read holds 200, and a library of long
  // levels must not crowd out the session's own.
  const own = programs.useExercises(exerciseIds);
  const banked = new Set((bankPage.data?.items ?? []).map((r) => r.id));
  const inLevels = programs.useExercises(
    bankPage.data
      ? progressions
          .flatMap((p) => p.levels.flatMap(ladderExercises))
          .filter((id) => !banked.has(id))
      : [],
  );
  const warmupPage = programs.useWarmups();
  const warmups: SavedWarmup[] = (warmupPage.data?.items ?? []).map((r) => ({
    id: r.id,
    name: String(r.values.name ?? ""),
    content: (r.values.content as WarmupContent | null) ?? {},
  }));
  const library: LibraryActions = {
    writeProgression: async (input) => {
      const out = await writeProgression.mutateAsync(input);
      await progressionPage.refetch?.();
      return out.progressionId;
    },
    saveWarmup: async (name, content) => {
      const made = await saveWarmup.mutateAsync({ name, content });
      await warmupPage.refetch?.();
      return made.id;
    },
  };
  const exercises = new Map<string, ExerciseInfo>();
  for (const r of [
    ...(bankPage.data?.items ?? []),
    ...(inLevels.data?.items ?? []),
    ...(own.data?.items ?? []),
  ])
    exercises.set(r.id, exerciseInfo(r));
  const lookup: Lookup = {
    exercise: (id) => exercises.get(id),
    progression: (id) => progressions.find((p) => p.id === id),
    name: (id) =>
      id.startsWith("progression:")
        ? (progressions.find((p) => `progression:${p.id}` === id)?.name ?? "")
        : (exercises.get(id)?.name ?? ""),
  };
  return { progressions, warmups, library, lookup };
}

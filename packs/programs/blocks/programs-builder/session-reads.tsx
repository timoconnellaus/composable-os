// What a session's screen reads to show its cards (stage 100): the bank's exercises and the ones
// the session names, the library's progressions and saved warm-ups, and the two things a card can
// save to them. One hook, so the program builder and the library's own screen read the same way.
import type { ProgramsHooks, WarmupContent } from "@composable-os/pack-programs/client";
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
    const ladder = (r.values.ladder as {
      levels?: { exercise: string; label?: string; moveOn?: string }[];
    } | null) ?? { levels: [] };
    const levels = ladder.levels ?? [];
    return {
      id: r.id,
      name: String(r.values.name ?? ""),
      levels: levels.map((l) => l.exercise),
      labels: levels.map((l) => l.label ?? ""),
      moveOn: levels.map((l) => l.moveOn ?? ""),
    };
  });
  const writeProgression = programs.useWriteProgression();
  const saveWarmup = programs.useSaveWarmup();
  const own = programs.useExercises([...exerciseIds, ...progressions.flatMap((p) => p.levels)]);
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
  for (const r of [...(bankPage.data?.items ?? []), ...(own.data?.items ?? [])])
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

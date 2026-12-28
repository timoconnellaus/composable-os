// The gym's library, made up: exercises with their types, and progressions with their levels.
import { createContext } from "react";
import { copyOfExercise } from "./blocks.ts";
import { EXERCISES, type ExerciseType, example, type ProgramExercise } from "./model.ts";

export interface LibraryItem {
  name: string;
  /** The one used most first. */
  types: [ExerciseType, ...ExerciseType[]];
  moves: ProgramExercise["moves"];
  /** What clinicians have written for this member about how it moves. */
  clinicianNotes?: NonNullable<ProgramExercise["clinicianNotes"]>;
  /** A progression, to be copied. */
  progression?: ProgramExercise;
}

const DOWN: LibraryItem["moves"] = ["Down", "Up"];
const UP: LibraryItem["moves"] = ["Up", "Down"];
const PULL: LibraryItem["moves"] = ["Pull", "Return"];
const items = (
  names: string,
  types: LibraryItem["types"],
  moves: LibraryItem["moves"],
): LibraryItem[] => names.split(", ").map((name) => ({ name, types, moves }));

const overhead = EXERCISES.find((x) => x.name === "Overhead press")?.clinicianNotes ?? [];
const levelsOf = (name: string, levels: string[]): ProgramExercise => ({
  ...example(name, UP, "", ""),
  type: "reps",
  levels: levels.map((level) => ({ ...example(level, UP, "", ""), type: "reps" })),
});
const PROGRESSIONS = [
  ...EXERCISES.filter((x) => x.levels),
  levelsOf("Pull-up", [
    "Dead hang",
    "Scapular pull-up",
    "Jackknife pull-up",
    "Banded pull-up",
    "Slow lowering pull-up",
    "Full pull-up",
  ]),
  levelsOf("Push-up", ["Wall push-up", "Bench push-up", "Full push-up", "Ring push-up"]),
  levelsOf("Pistol squat", ["Box pistol squat", "Counterweight pistol squat", "Full pistol squat"]),
];

export const LIBRARY: LibraryItem[] = [
  ...items(
    "Back squat, Front squat, Goblet squat, Romanian deadlift, Deadlift, Single-leg deadlift, Bulgarian split squat, Bench press, Incline bench press, Hip thrust",
    ["weight-reps"],
    DOWN,
  ),
  ...items("Seated row, Face pull, Lat pulldown, Cable row", ["weight-reps"], PULL),
  ...items("Biceps curl, Calf raise, Lateral raise, Kettlebell swing", ["weight-reps"], UP),
  ...items(
    "Overhead press, Arnold press, Kettlebell high pull, Push press",
    ["weight-reps"],
    UP,
  ).map((x) => ({ ...x, clinicianNotes: overhead })),
  ...items("Pull-up, Chin-up, Ring row", ["reps", "weight-reps"], UP),
  ...items("Push-up, Ring dip, Walking lunge, Step-up", ["reps", "weight-reps"], DOWN),
  ...items("Sit-up, Toes to bar, Box jump, Wall walks, Band pull-apart", ["reps"], UP),
  ...items("Plank, Side plank, L-sit, Hollow hold, Dead hang", ["time", "weight-reps"], UP),
  ...items("Farmer's carry, Sled push", ["distance", "time"], UP),
  ...items("Run, Row, Bike, Ski", ["distance", "time"], UP),
  ...PROGRESSIONS.map(
    (x): LibraryItem => ({
      name: x.name,
      types: [x.type],
      moves: x.moves,
      progression: x,
    }),
  ),
];

export const LibraryContext = createContext<{
  library: LibraryItem[];
  onCreate: (item: LibraryItem) => void;
}>({ library: LIBRARY, onCreate: () => undefined });

/** As it goes into a program, its sets still to be filled in. */
export function fromLibrary(item: LibraryItem, type: ExerciseType): ProgramExercise {
  if (item.progression) {
    // It starts on the level the member is at.
    const { pick: _, ...copy } = copyOfExercise(item.progression);
    return copy;
  }
  return {
    key: crypto.randomUUID(),
    exercise: item.name,
    name: item.name,
    type,
    moves: item.moves,
    added: [],
    sets: [1, 2, 3].map((id) => ({ id, type: "normal", weight: "", reps: "" })),
    ...(item.clinicianNotes ? { clinicianNotes: item.clinicianNotes } : {}),
  };
}

const plain = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** Those with a word starting with each word typed, the ones that start the way it does first. */
export function search(library: LibraryItem[], typed: string): LibraryItem[] {
  const words = plain(typed).split(" ").filter(Boolean);
  if (words.length === 0) return [];
  const starts = (x: LibraryItem) => plain(x.name).startsWith(words.join(" "));
  return library
    .filter((x) => words.every((w) => ` ${plain(x.name)}`.includes(` ${w}`)))
    .sort(
      (a, b) =>
        Number(starts(b)) - Number(starts(a)) ||
        a.name.localeCompare(b.name) ||
        Number(!!a.progression) - Number(!!b.progression),
    );
}

export const isNamed = (item: LibraryItem, typed: string) => plain(item.name) === plain(typed);

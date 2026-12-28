// The gym's library, made up: exercises with their types, and progressions with their levels.
import { createContext } from "react";
import { copyOfExercise } from "./blocks.ts";
import { EXERCISES, type ExerciseType, example, type ProgramExercise } from "./model.ts";
import type { Saved } from "./saved.ts";

export interface LibraryItem {
  name: string;
  /** The one used most first. */
  types: [ExerciseType, ...ExerciseType[]];
  moves: ProgramExercise["moves"];
  areas: string[];
  equipment: string[];
  /** Squat, hinge and so on. */
  movements: string[];
  /** What clinicians have written for this member about how it moves. */
  clinicianNotes?: NonNullable<ProgramExercise["clinicianNotes"]>;
  /** A progression, to be copied. */
  progression?: ProgramExercise;
  /** Said here, or else worked out from what the made-up ones have. */
  movement?: "spot" | "held" | "ground" | "machine";
  cues?: string;
  video?: string;
  difficulty?: string;
  perSide?: boolean;
  swaps?: Swap[];
}

export type How = "Easier" | "About the same" | "Harder";
/** One to do instead, and how hard it is beside this one. */
export interface Swap {
  name: string;
  how: How;
  /** The joint it is kinder to. */
  kinder?: string | undefined;
}

/** Each on a line: its name, types, first move, body areas, equipment and movement. */
const EXERCISE_LINES = `
Back squat|w|Down|Quads, Glutes|Barbell|Squat
Front squat|w|Down|Quads, Core|Barbell|Squat
Goblet squat|w|Down|Quads, Glutes|Dumbbell, Kettlebell|Squat
Bulgarian split squat|w|Down|Quads, Glutes|Dumbbell, Bench|Lunge
Walking lunge|rw|Down|Quads, Glutes||Lunge
Step-up|rw|Up|Quads, Glutes|Box|Lunge
Deadlift|w|Up|Hamstrings, Glutes, Back|Barbell|Hinge
Romanian deadlift|w|Down|Hamstrings, Glutes|Barbell|Hinge
Dumbbell Romanian deadlift|w|Down|Hamstrings, Glutes|Dumbbell|Hinge
Single-leg deadlift|w|Down|Hamstrings, Glutes|Dumbbell, Kettlebell|Hinge
Hip thrust|w|Up|Glutes, Hamstrings|Barbell, Bench|Hinge
Kettlebell swing|w|Up|Glutes, Hamstrings|Kettlebell|Hinge
Hamstring curl|w|Up|Hamstrings|Machine|Hinge
Calf raise|w|Up|Calves|Dumbbell|
Bench press|w|Down|Chest, Triceps|Barbell, Bench|Push
Incline bench press|w|Down|Chest, Shoulders|Dumbbell, Bench|Push
Push-up|rw|Down|Chest, Triceps||Push
Ring dip|rw|Down|Chest, Triceps|Rings|Push
Overhead press|w|Up|Shoulders, Triceps|Barbell|Push, Overhead
Arnold press|w|Up|Shoulders|Dumbbell|Push, Overhead
Push press|w|Up|Shoulders, Quads|Barbell|Push, Overhead
Kettlebell high pull|w|Up|Shoulders, Glutes|Kettlebell|Pull, Overhead
Lateral raise|w|Up|Shoulders|Dumbbell|
Seated row|w|Pull|Back, Biceps|Cable|Pull
Cable row|w|Pull|Back, Biceps|Cable|Pull
Lat pulldown|w|Pull|Back, Biceps|Cable|Pull
Face pull|w|Pull|Shoulders, Back|Cable, Band|Pull
Band pull-apart|r|Pull|Shoulders, Back|Band|Pull
Pull-up|rw|Up|Back, Biceps|Bar|Pull
Chin-up|rw|Up|Back, Biceps|Bar|Pull
Ring row|rw|Up|Back, Biceps|Rings|Pull
Biceps curl|w|Up|Biceps|Dumbbell|
Sit-up|r|Up|Core||
Toes to bar|r|Up|Core|Bar|
Plank|tw|Up|Core||
Side plank|tw|Up|Core||
Hollow hold|tw|Up|Core||
L-sit|tw|Up|Core, Quads|Rings|
Dead hang|tw|Up|Forearms, Back|Bar|
Wall walks|r|Up|Shoulders, Core||Push, Overhead
Box jump|r|Up|Quads, Calves|Box|Jump
Farmer's carry|dt|Up|Forearms, Core|Dumbbell, Kettlebell|Carry
Sled push|dt|Up|Quads, Calves|Sled|Carry
Run|dt|Up|Whole body||Cardio
Row|dt|Pull|Whole body|Machine|Cardio
Bike|dt|Down|Whole body|Machine|Cardio
Ski|dt|Pull|Whole body|Machine|Cardio`;
const LETTERS: Record<string, ExerciseType> = {
  w: "weight-reps",
  r: "reps",
  t: "time",
  d: "distance",
};
const SECOND = { Down: "Up", Up: "Down", Pull: "Return" };
const words = (text = "") => text.split(", ").filter(Boolean);

/** What to think of, by how it moves. */
const CUES: Record<string, string> = {
  Squat: "Keep your heels down and your chest up.",
  Lunge: "Keep your front heel down and your hips square.",
  Hinge: "Push your hips back and keep the weight close to your legs.",
  Overhead: "Squeeze your glutes and finish with your arms by your ears.",
  Push: "Keep your elbows at 45 degrees and your body tight.",
  Pull: "Start by pulling your shoulders down, then bend your elbows.",
};
/** One, another to swap for it, and how hard that one is beside it. */
const SWAPS = `
Back squat|Goblet squat|Easier
Back squat|Front squat|About the same
Goblet squat|Step-up|About the same
Bulgarian split squat|Walking lunge|Easier
Deadlift|Romanian deadlift|About the same
Romanian deadlift|Dumbbell Romanian deadlift|Easier
Romanian deadlift|Hamstring curl|Easier
Dumbbell Romanian deadlift|Single-leg deadlift|Harder
Bench press|Push-up|Easier
Bench press|Incline bench press|About the same
Push-up|Ring dip|Harder
Overhead press|Arnold press|About the same
Overhead press|Lateral raise|Easier
Pull-up|Lat pulldown|Easier
Pull-up|Ring row|Easier
Pull-up|Chin-up|About the same
Seated row|Ring row|About the same
Seated row|Cable row|About the same
Toes to bar|Sit-up|Easier
Plank|Hollow hold|Harder
Run|Bike|Easier`
  .trim()
  .split("\n")
  .map((line) => line.split("|") as [string, string, How]);
export const FLIPPED: Record<How, How> = {
  Easier: "Harder",
  Harder: "Easier",
  "About the same": "About the same",
};

/** What can be done instead of it. The link works both ways. */
export const swapsOf = ({ name, swaps }: LibraryItem): Swap[] =>
  swaps ??
  SWAPS.flatMap(([one, other, how]) =>
    one === name
      ? [{ name: other, how }]
      : other === name
        ? [{ name: one, how: FLIPPED[how] }]
        : [],
  );
export const cueOf = ({ movements, cues }: LibraryItem) =>
  cues ??
  (["Overhead", ...movements] as const)
    .filter((m) => movements.includes(m))
    .map((m) => CUES[m])
    .find(Boolean);

const overhead = EXERCISES.find((x) => x.name === "Overhead press")?.clinicianNotes ?? [];
const levelsOf = (name: string, levels: string[]): ProgramExercise => ({
  ...example(name, ["Up", "Down"], "", ""),
  type: "reps",
  levels: levels.map((level) => ({ ...example(level, ["Up", "Down"], "", ""), type: "reps" })),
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

const EXERCISE_ITEMS = EXERCISE_LINES.trim()
  .split("\n")
  .map((line): LibraryItem => {
    const [name = "", letters = "", first, areas, equipment, movements] = line.split("|");
    const [main = "reps", ...others] = [...letters].flatMap((l) => LETTERS[l] ?? []);
    const move = first as keyof typeof SECOND;
    return {
      name,
      types: [main, ...others],
      moves: [move, SECOND[move]],
      areas: words(areas),
      equipment: words(equipment || "No equipment"),
      movements: words(movements),
      ...(movements?.includes("Overhead") ? { clinicianNotes: overhead } : {}),
    };
  });

/** What a progression works, when no exercise has its name. */
const LIKE: Record<string, string> = {
  "Front lever": "Pull-up",
  Handstand: "Wall walks",
  "Pistol squat": "Walking lunge",
};
export const LIBRARY: LibraryItem[] = [
  ...EXERCISE_ITEMS,
  ...PROGRESSIONS.map((x): LibraryItem => {
    const like = EXERCISE_ITEMS.find((e) => e.name === (LIKE[x.name] ?? x.name));
    return {
      name: x.name,
      types: [x.type],
      moves: x.moves,
      areas: like?.areas ?? [],
      equipment: like?.equipment ?? [],
      movements: like?.movements ?? [],
      progression: x,
    };
  }),
];

/** What the library can be narrowed by. */
export const FILTERS = [
  { of: "areas", name: "Body area" },
  { of: "equipment", name: "Equipment" },
  { of: "movements", name: "Movement" },
] as const;
export type Picked = Record<(typeof FILTERS)[number]["of"], string[]>;

export const NOTHING_PICKED: Picked = { areas: [], equipment: [], movements: [] };

/** Any of those picked in a filter, and something from every filter used. */
export const narrowed = (library: LibraryItem[], picked: Picked) =>
  library.filter((x) =>
    FILTERS.every(({ of }) => picked[of].length === 0 || picked[of].some((p) => x[of].includes(p))),
  );
export const byName = (a: LibraryItem, b: LibraryItem) =>
  a.name.localeCompare(b.name) || Number(!!a.progression) - Number(!!b.progression);

export const LibraryContext = createContext<{
  library: LibraryItem[];
  onCreate: (item: LibraryItem) => void;
  /** The blocks and workouts. */
  saved: Saved[];
  onSave: (saved: Saved) => void;
}>({ library: LIBRARY, onCreate: () => undefined, saved: [], onSave: () => undefined });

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

/** One that the library doesn't have yet. */
export const newItem = (typed: string, type: ExerciseType): LibraryItem => ({
  name: typed.trim().replace(/^./, (c) => c.toUpperCase()),
  types: [type],
  moves: ["Down", "Up"],
  areas: [],
  equipment: [],
  movements: [],
});

const plain = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** Whether a word in it starts with each word typed. */
export const hasWords = (text: string, typed: string) =>
  plain(typed)
    .split(" ")
    .every((w) => ` ${plain(text)}`.includes(` ${w}`));

/** Those with a word starting with each word typed, the ones that start the way it does first. */
export function search(library: LibraryItem[], typed: string): LibraryItem[] {
  if (!plain(typed)) return [];
  const starts = (x: LibraryItem) => plain(x.name).startsWith(plain(typed));
  return library
    .filter((x) => hasWords(x.name, typed))
    .sort((a, b) => Number(starts(b)) - Number(starts(a)) || byName(a, b));
}

export const isNamed = (item: LibraryItem, typed: string) => plain(item.name) === plain(typed);

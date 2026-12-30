// What the made-up gym has saved: blocks and workouts for any program.
import type { BlockSettings, BlockType } from "./block-types.ts";
import type { Block, Week } from "./blocks.ts";
import { fromLibrary, LIBRARY, type LibraryItem } from "./library.ts";
import type { ProgramExercise } from "./model.ts";
import { type Saved, savedAs } from "./saved.ts";
import { single, superset } from "./supersets.ts";

/** "Plank 3 0:30" is three sets of it. One alone in a block type has one. */
function ask(text: string): ProgramExercise {
  const [, name = "", sets = "1", amount = ""] = /^(.*?) (\d+) (\S*)$/.exec(text) ?? [];
  const item = LIBRARY.find((x) => x.name === name && !x.progression) as LibraryItem;
  const type = item.types[0];
  return {
    ...fromLibrary(item, type),
    sets: Array.from({ length: Number(sets) }, (_, i) => ({
      id: i + 1,
      type: "normal" as const,
      [type === "weight-reps" ? "reps" : type]: amount,
    })),
  };
}

/** Each text is an exercise, or a superset of some with a plus between them. */
export function block(
  name: string,
  texts: string[],
  settings: BlockSettings & { type?: BlockType; note?: string } = {},
): Week {
  const id = crypto.randomUUID();
  const own: Block = { id, workout: "", name, ...settings };
  return {
    workouts: [],
    blocks: [own],
    groups: texts.map((text) => {
      const [first, ...others] = text.split(" + ").map(ask) as [
        ProgramExercise,
        ...ProgramExercise[],
      ];
      return others.length > 0 ? { ...superset([first, ...others]), block: id } : single(first, id);
    }),
  };
}
export function workout(name: string, blocks: Week[]): Week {
  const id = crypto.randomUUID();
  return {
    workouts: [{ id, name }],
    blocks: blocks.flatMap((b) => b.blocks).map((b) => ({ ...b, workout: id })),
    groups: blocks.flatMap((b) => b.groups),
  };
}

const warmUp = () =>
  block("Shoulder warm-up", ["Band pull-apart 1 15", "Dead hang 1 0:30", "Wall walks 1 3"], {
    type: "rounds",
    rounds: "2",
    rest: "0:30",
    note: "Move slowly and stay in a range that feels good.",
  });
const core = () =>
  block("Ten-minute core", ["Hollow hold 1 0:20", "Sit-up 1 12", "Side plank 1 0:20"], {
    type: "amrap",
    time: "10:00",
  });

export const SAVED: Saved[] = [
  savedAs("block", "Shoulder warm-up", warmUp()),
  savedAs(
    "block",
    "Hip warm-up",
    block("Hip warm-up", ["Walking lunge 2 10", "Goblet squat 2 8", "Side plank 2 0:20"]),
  ),
  savedAs("block", "Ten-minute core", core()),
  savedAs(
    "block",
    "Push and pull",
    block("Push and pull", [
      "Bench press 3 8 + Cable row 3 10",
      "Lateral raise 3 12 + Face pull 3 15",
    ]),
  ),
  savedAs(
    "block",
    "Bike intervals",
    block("Bike intervals", ["Bike 1 "], { type: "intervals", work: "0:30", off: "0:30" }),
  ),
  savedAs(
    "workout",
    "Full body strength",
    workout("Full body strength", [
      warmUp(),
      block("Main lifts", ["Front squat 4 6", "Incline bench press 3 8 + Lat pulldown 3 10"]),
      core(),
    ]),
  ),
  savedAs(
    "workout",
    "No equipment",
    workout("No equipment", [
      block("Legs and push", ["Walking lunge 3 12 + Push-up 3 10"]),
      block("Core", ["Plank 3 0:40", "Hollow hold 3 0:20"]),
    ]),
  ),
];

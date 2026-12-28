// Made up: saved programs, and which programs use what the gym has saved.

import { copyOfWeek, type Week, withWorkout } from "./blocks.ts";
import { LIBRARY, newItem } from "./library.ts";
import type { Phase } from "./phases.ts";
import { workoutToSave } from "./saved.ts";
import { SAVED } from "./saved-samples.ts";
import { type Thing, thingOfItem, thingOfSaved, type Use } from "./shelf.ts";

const USES: Record<string, Use[]> = {
  "Shoulder warm-up": [
    { program: "Monday strength" },
    { program: "Lunchtime circuits" },
    { program: "Program for Alex", own: { "Dead hang": "0:15" } },
  ],
  "Hip warm-up": [{ program: "Monday strength" }, { program: "Program for Jo" }],
  "Ten-minute core": [{ program: "Lunchtime circuits" }],
  "Full body strength": [{ program: "Lunchtime circuits" }],
  Handstand: [{ program: "Skills class" }, { program: "Program for Jo" }],
  "Pull-up": [{ program: "Program for Alex" }],
  "12-week strength": [{ program: "Monday strength" }],
};

const saved = (name: string) => SAVED.find((s) => s.name === name)?.its as Week;
const weekOf = (names: string[]): Week =>
  names.reduce<Week>((week, name) => withWorkout(week, copyOfWeek(saved(name)), 9), {
    workouts: [],
    blocks: [],
    groups: [],
  });
const phase = (label: string, length: number, names: string[]): Phase => ({
  id: crypto.randomUUID(),
  label,
  weeks: Array.from({ length }, (_, i) => ({
    id: crypto.randomUUID(),
    ...(i === 0 ? { own: workoutToSave(weekOf(names)) } : {}),
  })),
});
const both = ["Full body strength", "No equipment"];
const PROGRAMS: [name: string, phases: Phase[]][] = [
  [
    "12-week strength",
    [phase("base", 5, both), phase("build", 5, both), phase("deload", 2, both.slice(1))],
  ],
  ["Four weeks at home", [phase("base", 4, ["No equipment"])]],
];

export const THINGS: Thing[] = [
  ...LIBRARY.map(({ clinicianNotes: _, ...item }) => thingOfItem(item)),
  ...SAVED.map(thingOfSaved),
  ...PROGRAMS.map(
    ([name, phases]): Thing => ({ id: name, kind: "program", given: { name, phases }, uses: [] }),
  ),
].map((t) => {
  const uses = t.kind === "exercise" ? undefined : USES[t.given?.name ?? ""];
  return uses ? { ...t, uses } : t;
});

/** Taken out of the library a while ago. */
export const REMOVED: Thing[] = [
  thingOfItem({
    ...newItem("Leg press", "weight-reps"),
    ...{ areas: ["Quads", "Glutes"], equipment: ["Machine"], movements: ["Squat"] },
  }),
];

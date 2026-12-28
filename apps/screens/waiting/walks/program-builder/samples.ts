// A made-up week, with a block of each block type to look at.
import {
  type Block,
  copyOfWeek,
  onlyWorkout,
  type Week,
  type Workout,
  withoutWorkout,
} from "./blocks.ts";
import { type ExerciseType, example, type ProgramExercise } from "./model.ts";
import type { Phase, PhaseLabel } from "./phases.ts";

const one = (name: string, type: ExerciseType, amount: string, weight = ""): ProgramExercise => ({
  ...example(name, ["Down", "Up"], weight, ""),
  type,
  sets: [{ id: 1, type: "normal", weight, [type === "weight-reps" ? "reps" : type]: amount }],
});
const each = (x: ProgramExercise, reps: string[]): ProgramExercise => ({
  ...x,
  rounds: reps.map((n) => ({ ...x.sets[0], reps: n })),
});

export const WORKOUTS: Workout[] = [
  { id: "1", name: "Strength and skills" },
  { id: "2", name: "Conditioning", note: "Keep a steady pace. You should be able to talk." },
  { id: "3", name: "" },
];

export const SAMPLES: { block: Block; exercises: ProgramExercise[] }[] = [
  {
    block: {
      id: "circuit",
      workout: "2",
      name: "Circuit",
      type: "rounds",
      rounds: "4",
      rest: "1:30",
    },
    exercises: [
      each(one("Goblet squat", "weight-reps", "10", "20"), ["10", "8", "6", "6"]),
      one("Ring row", "reps", "10"),
      one("Plank", "time", "0:30"),
    ],
  },
  {
    block: { id: "finisher", workout: "1", name: "Finisher", type: "amrap", time: "10:00" },
    exercises: [
      one("Pull-up", "reps", "5"),
      one("Push-up", "reps", "10"),
      one("Run", "distance", "200"),
    ],
  },
  {
    block: {
      id: "engine",
      workout: "2",
      name: "Engine",
      type: "everyMinute",
      every: "1:00",
      time: "10:00",
    },
    exercises: [one("Kettlebell swing", "weight-reps", "15", "24"), one("Box jump", "reps", "8")],
  },
  {
    block: { id: "sprints", workout: "2", name: "Sprints", type: "intervals" },
    exercises: [one("Bike sprint", "reps", ""), one("Battle ropes", "reps", "")],
  },
  {
    block: { id: "race", workout: "3", name: "Race", type: "forTime", rounds: "3", cap: "12:00" },
    exercises: [
      each(one("Thruster", "weight-reps", "21", "30"), ["21", "15", "9"]),
      each(one("Wall ball", "weight-reps", "21", "6"), ["21", "15", "9"]),
    ],
  },
  {
    block: { id: "play", workout: "3", name: "Balance", type: "practice", time: "15:00" },
    exercises: [one("Crow pose", "time", "")],
  },
  {
    block: {
      id: "climb",
      workout: "3",
      name: "Climb",
      type: "ladder",
      from: "1",
      to: "10",
      step: "1",
    },
    exercises: [one("Dumbbell clean", "weight-reps", "", "15"), one("Toes to bar", "reps", "")],
  },
  {
    block: { id: "last", workout: "3", name: "Last one", type: "deathBy", first: "1" },
    exercises: [one("Sit-up", "reps", "")],
  },
];

/** What a new gym starts with. */
export const LABELS: PhaseLabel[] = [
  { id: "base", name: "Base", colour: "sky" },
  { id: "build", name: "Build", colour: "emerald" },
  { id: "peak", name: "Peak", colour: "violet" },
  { id: "deload", name: "Deload", colour: "amber" },
  { id: "test", name: "Test", colour: "rose" },
];

/** With other sets, or another level, for some of its exercises. */
function asking(
  week: Week,
  asks: Record<string, [sets: number, reps: string, weight: string]>,
  pick?: string,
): Week {
  return {
    ...week,
    groups: week.groups.map((g) => ({
      ...g,
      exercises: g.exercises.map((x) => {
        const [sets, reps, weight] = asks[x.name] ?? [];
        const level = x.levels?.find((l) => l.name === pick);
        return {
          ...x,
          ...(level ? { pick: level.key } : {}),
          ...(sets
            ? {
                sets: Array.from({ length: sets }, (_, i) => ({
                  id: i + 1,
                  type: "normal" as const,
                  reps,
                  weight,
                })),
              }
            : {}),
        };
      }),
    })),
  };
}

/** Eight weeks: heavier in Build, whose last week is different, and one easy week. */
export function phasesFrom(week: Week): Phase[] {
  const heavy = asking(
    copyOfWeek(week),
    { "Back squat": [5, "5", "75"], "Overhead press": [4, "5", "35"] },
    "Full",
  );
  const easy = asking(copyOfWeek(onlyWorkout(week, "1")), {
    "Back squat": [2, "8", "50"],
    "Overhead press": [2, "8", "25"],
    "Seated row": [2, "10", "30"],
  });
  return [
    {
      id: "base",
      label: "base",
      weeks: [{ id: "w1", own: week }, { id: "w2" }, { id: "w3" }, { id: "w4" }],
    },
    {
      id: "build",
      label: "build",
      weeks: [
        { id: "w5", own: heavy },
        { id: "w6" },
        {
          id: "w7",
          own: asking(withoutThird(copyOfWeek(heavy)), { "Back squat": [5, "3", "82.5"] }),
        },
      ],
    },
    { id: "deload", label: "deload", weeks: [{ id: "w8", own: easy }] },
  ];
}

const withoutThird = (week: Week) => withoutWorkout(week, week.workouts[2]?.id ?? "");

// One block of each block type, made up, to look at.
import type { Block } from "./blocks.ts";
import { type ExerciseType, example, type ProgramExercise } from "./model.ts";

const one = (name: string, type: ExerciseType, amount: string, weight = ""): ProgramExercise => ({
  ...example(name, ["Down", "Up"], weight, ""),
  type,
  sets: [{ id: 1, type: "normal", weight, [type === "weight-reps" ? "reps" : type]: amount }],
});
const each = (x: ProgramExercise, reps: string[]): ProgramExercise => ({
  ...x,
  rounds: reps.map((n) => ({ ...x.sets[0], reps: n })),
});

export const SAMPLES: { block: Block; exercises: ProgramExercise[] }[] = [
  {
    block: { id: "circuit", name: "Circuit", type: "rounds", rounds: "4", rest: "1:30" },
    exercises: [
      each(one("Goblet squat", "weight-reps", "10", "20"), ["10", "8", "6", "6"]),
      one("Ring row", "reps", "10"),
      one("Plank", "time", "0:30"),
    ],
  },
  {
    block: { id: "finisher", name: "Finisher", type: "amrap", time: "10:00" },
    exercises: [
      one("Pull-up", "reps", "5"),
      one("Push-up", "reps", "10"),
      one("Run", "distance", "200"),
    ],
  },
  {
    block: { id: "engine", name: "Engine", type: "everyMinute", every: "1:00", time: "10:00" },
    exercises: [one("Kettlebell swing", "weight-reps", "15", "24"), one("Box jump", "reps", "8")],
  },
  {
    block: { id: "sprints", name: "Sprints", type: "intervals" },
    exercises: [one("Bike sprint", "reps", ""), one("Battle ropes", "reps", "")],
  },
  {
    block: { id: "race", name: "Race", type: "forTime", rounds: "3", cap: "12:00" },
    exercises: [
      each(one("Thruster", "weight-reps", "21", "30"), ["21", "15", "9"]),
      each(one("Wall ball", "weight-reps", "21", "6"), ["21", "15", "9"]),
    ],
  },
  {
    block: { id: "play", name: "Balance", type: "practice", time: "15:00" },
    exercises: [one("Crow pose", "time", "")],
  },
  {
    block: { id: "climb", name: "Climb", type: "ladder", from: "1", to: "10", step: "1" },
    exercises: [one("Dumbbell clean", "weight-reps", "", "15"), one("Toes to bar", "reps", "")],
  },
  {
    block: { id: "last", name: "Last one", type: "deathBy", first: "1" },
    exercises: [one("Sit-up", "reps", "")],
  },
];

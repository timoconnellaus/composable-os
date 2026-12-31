// Made up: the gym's members, what each has done, and the programs they are on.
import { addDays } from "../model.ts";
import { inOrder } from "./blocks.ts";
import type { History, Person } from "./context.ts";
import { THINGS } from "./library-samples.ts";
import { EXERCISES, type ProgramExercise } from "./model.ts";
import type { PersonProgram } from "./people.ts";
import type { Phase } from "./phases.ts";
import { planOf } from "./publish.ts";
import { phasesFrom, SAMPLES, WORKOUTS } from "./samples.ts";
import { single, superset } from "./supersets.ts";
import { TODAY } from "./when.ts";

const [squat, press, row, deadlift, ...skills] = EXERCISES as [
  ProgramExercise,
  ProgramExercise,
  ProgramExercise,
  ProgramExercise,
  ...ProgramExercise[],
];
const WEEK = inOrder({
  workouts: WORKOUTS,
  blocks: [
    { id: "strength", workout: "1", name: "Strength", note: "Take your time between sets." },
    { id: "skills", workout: "1", name: "Skills" },
    ...SAMPLES.map((s) => s.block),
  ],
  groups: [
    single(squat, "strength"),
    { ...superset([press, row]), block: "strength" },
    single(deadlift, "strength"),
    ...skills.map((x) => single(x, "skills")),
    ...SAMPLES.flatMap((s) => s.exercises.map((x) => single(x, s.block.id))),
  ],
});

const START = phasesFrom(WEEK);
/** Before Tess made Week 5's squats heavier, and added a plank and put the rows up. */
const SEEN = START.map((p) => ({
  ...p,
  weeks: p.weeks.map((w) => ({
    ...w,
    own: w.own && {
      ...w.own,
      groups: w.own.groups
        .filter((g) => w.id !== "w1" || g.exercises[0]?.name !== "Plank")
        .map((g) => ({
          ...g,
          exercises: g.exercises.map((x) => {
            const less = w.id === "w5" && x.name === "Back squat" ? "72.5" : undefined;
            const row = w.id === "w8" && x.name === "Seated row" ? "27.5" : less;
            return row ? { ...x, sets: x.sets.map((s) => ({ ...s, weight: row })) } : x;
          }),
        })),
    },
  })),
}));

type Done = [on: string, amounts: string, weight?: string];
/** Made-up times, oldest first: ["2026-12-21", "8 8 6", "57.5"]. */
const did = (type: "time" | "weight-reps", first: Done, ...others: Done[]): History => {
  const session = ([on, amounts, weight = ""]: Done) => ({
    on,
    sets: amounts.split(" ").map((n) => (type === "time" ? { time: n } : { reps: n, weight })),
  });
  return { type, sessions: [session(first), ...others.map(session)] };
};

// Made up. No Romanian deadlift and no handstand shrugs yet.
const SAM: Person = {
  name: "Sam",
  history: {
    "Back squat": did(
      "weight-reps",
      ["2026-08-31", "8 8 8", "42.5"],
      ["2026-09-07", "8 8 8", "45"],
      ["2026-09-21", "8 8 7", "47.5"],
      ["2026-09-28", "8 8 8", "47.5"],
      ["2026-10-12", "8 8 8", "50"],
      ["2026-10-19", "8 7 7", "52.5"],
      ["2026-11-02", "5 5 5", "62.5"],
      ["2026-11-23", "8 8 8", "52.5"],
      ["2026-12-07", "8 8 8", "55"],
      ["2026-12-14", "8 8 7", "55"],
      ["2026-12-21", "8 8 6", "57.5"],
    ),
    "Overhead press": did(
      "weight-reps",
      ["2026-10-03", "8 8 8", "22.5"],
      ["2026-10-24", "8 8 7", "25"],
      ["2026-11-09", "5 5 4", "30"],
      ["2026-12-05", "8 8 8", "25"],
      ["2026-12-19", "8 8 6", "27.5"],
      ["2026-12-26", "8 8 8", "27.5"],
    ),
    "Seated row": did(
      "weight-reps",
      ["2026-08-06", "10 10 10", "37.5"],
      ["2026-08-20", "8 8 8", "45"],
      ["2026-09-10", "10 10 9", "40"],
    ),
    "Chest to wall hold": did(
      "time",
      ["2026-11-24", "0:25 0:20 0:20"],
      ["2026-12-14", "0:35 0:30 0:25"],
      ["2026-12-21", "0:35 0:35 0:35"],
    ),
    "Front lever 1": did(
      "time",
      ["2026-09-14", "0:10 0:10 0:08"],
      ["2026-10-05", "0:15 0:15 0:12"],
      ["2026-10-19", "0:25 0:20 0:20"],
      ["2026-11-03", "0:20 0:20 0:20"],
    ),
    "Front lever 2": did(
      "time",
      ["2026-10-26", "0:08 0:08 0:06"],
      ["2026-11-17", "0:15 0:12 0:10"],
      ["2026-11-24", "0:12 0:12 0:12"],
    ),
    "Front lever 3": did(
      "time",
      ["2026-12-07", "0:08 0:06 0:06"],
      ["2026-12-14", "0:12 0:10 0:08"],
      ["2026-12-21", "0:11 0:11 0:09"],
    ),
  },
  currentLevels: {
    "Front lever": { key: "Front lever 3", name: "One leg" },
    Handstand: { key: "Handstand 1", name: "Chest to wall" },
  },
};

export const PEOPLE: Person[] = [
  SAM,
  ...["Alex", "Casey", "Jo", "Morgan", "Pat", "Riley", "Robin"].map((name) => ({
    ...{ name, history: {}, currentLevels: {} },
  })),
];

const saved = (name: string): Phase[] =>
  THINGS.find((t) => t.kind === "program" && t.given?.name === name)?.given?.phases ?? [];
const given = (
  person: string,
  name: string,
  /** In weeks from this one. */
  starts: number,
  times: number,
  phases = saved(name),
  /** What they see, where some of it has changed since. */
  seen = phases,
): PersonProgram => {
  const its = {
    ...{ id: `${person} ${name}`, person, name, times, phases, turns: true },
    from: addDays(TODAY, 7 * starts),
  };
  // One that is still to come hasn't been published.
  return starts > 0 ? its : { ...its, given: { ...planOf(its), phases: seen } };
};
export const PROGRAMS: PersonProgram[] = [
  given("Sam", "Strength and skills", -2, 2, START, SEEN),
  given("Alex", "12-week strength", -11, 2),
  given("Jo", "Four weeks at home", -5, 1),
  given("Morgan", "Four weeks at home", -1, 1),
  given("Morgan", "12-week strength", 3, 2),
  given("Riley", "12-week strength", -4, 2),
  given("Casey", "Four weeks at home", 1, 1),
];

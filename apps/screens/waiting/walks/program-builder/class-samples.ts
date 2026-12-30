// Made up: the gym's classes and what they have planned.
import { addDays, type Look, weekdayOf } from "../model.ts";
import type { Week } from "./blocks.ts";
import { type GymClass, THIS_WEEK, withProgram, withWorkout } from "./class-plan.ts";
import type { Phase } from "./phases.ts";
import { workoutToSave } from "./saved.ts";
import { block, workout } from "./saved-samples.ts";

const STRENGTH: Look = { colour: "purple", icon: "weight" };
const FITNESS: Look = { colour: "orange", icon: "flame" };
const MOBILITY: Look = { colour: "teal", icon: "waves" };

const one = (name: string, blocks: Week[]) => workoutToSave(workout(name, blocks));
const together = (weeks: Week[]): Week => ({
  workouts: weeks.flatMap((w) => w.workouts),
  blocks: weeks.flatMap((w) => w.blocks),
  groups: weeks.flatMap((w) => w.groups),
});
const phase = (label: string, length: number, workouts: Week[]): Phase => ({
  id: crypto.randomUUID(),
  label,
  weeks: Array.from({ length }, (_, i) => ({
    id: crypto.randomUUID(),
    ...(i === 0 ? { own: together(workouts) } : {}),
  })),
});

const barbell = (sets: string) => [
  one("Squat", [
    block("Main lift", [`Back squat ${sets}`]),
    block("Accessories", ["Walking lunge 3 10 + Plank 3 0:40"]),
  ]),
  one("Press", [
    block("Main lift", [`Bench press ${sets}`]),
    block("Accessories", ["Cable row 3 10 + Lateral raise 3 12"]),
  ]),
  one("Deadlift", [
    block("Main lift", [`Deadlift ${sets}`]),
    block("Accessories", ["Goblet squat 3 10 + Side plank 3 0:30"]),
  ]),
];
const kettlebells = () => [
  one("Swings", [
    block("Skill", ["Kettlebell swing 5 10"]),
    block("Finisher", ["Goblet squat 1 10", "Push-up 1 10"], { type: "amrap", time: "10:00" }),
  ]),
  one("Presses and carries", [
    block("Strength", ["Kettlebell high pull 4 8 + Goblet squat 4 8"]),
    block("Carries", ["Farmer's carry 4 40"]),
  ]),
];
const DAILY = [
  () =>
    one("Squats and rows", [
      block("Strength", ["Front squat 5 5"]),
      block("Finisher", ["Row 1 250", "Push-up 1 10"], { type: "amrap", time: "12:00" }),
    ]),
  () =>
    one("Engine", [
      block("Bike", ["Bike 1 "], { type: "intervals", work: "0:40", off: "0:20" }),
      block("Core", ["Plank 3 0:40", "Hollow hold 3 0:20"]),
    ]),
  () =>
    one("Press and pull", [
      block("Strength", ["Bench press 4 6 + Cable row 4 8"]),
      block("Accessories", ["Lateral raise 3 12 + Face pull 3 15"]),
    ]),
  () =>
    one("Bodyweight", [
      block("Three rounds", ["Walking lunge 1 20", "Push-up 1 15", "Sit-up 1 20"], {
        type: "rounds",
        rounds: "3",
      }),
    ]),
  () =>
    one("Goblets and lunges", [
      block("Strength", ["Goblet squat 4 10"]),
      block("Legs", ["Walking lunge 3 12", "Side plank 3 0:30"]),
    ]),
  () =>
    one("Team Saturday", [
      block("In pairs", ["Row 1 250", "Sit-up 1 15", "Goblet squat 1 15"], {
        type: "amrap",
        time: "24:00",
      }),
    ]),
  // Another of each for the weeks between.
  () =>
    one("Deadlifts", [
      block("Strength", ["Deadlift 5 3"]),
      block("Finisher", ["Box jump 1 8", "Ring row 1 10"], { type: "amrap", time: "10:00" }),
    ]),
  () => one("Long row", [block("Row", ["Row 4 750"]), block("Core", ["Sit-up 3 20"])]),
  () =>
    one("Overhead", [
      block("Strength", ["Push press 5 5"]),
      block("Accessories", ["Ring row 3 10 + Arnold press 3 10"]),
    ]),
  () =>
    one("Run and carry", [
      block("Four rounds", ["Run 1 400", "Farmer's carry 1 40", "Push-up 1 12"], {
        type: "rounds",
        rounds: "4",
      }),
    ]),
  () =>
    one("Single leg", [
      block("Strength", ["Bulgarian split squat 4 8"]),
      block("Legs", ["Single-leg deadlift 3 10", "Calf raise 3 15"]),
    ]),
  () =>
    one("Partner bikes", [
      block("In pairs", ["Bike 1 500", "Wall walks 1 3"], { type: "amrap", time: "20:00" }),
    ]),
];

const days = (list: number[], ...times: string[]) => list.map((day) => ({ day, times }));
const cls = (name: string, look: Look, on: GymClass["days"]): GymClass => ({
  id: name,
  name,
  look,
  days: on,
  weeks: {},
});
const inWeeks = (n: number) => addDays(THIS_WEEK, 7 * n);

/** Up to next Wednesday, with one left to write this Friday. */
const daily = Array.from({ length: 31 }, (_, i) => addDays(THIS_WEEK, i - 21))
  .filter((date) => weekdayOf(date) < 6 && date !== addDays(THIS_WEEK, 4))
  .reduce(
    (c, date) => {
      const other = Math.round((Date.parse(date) - Date.parse(THIS_WEEK)) / 86_400_000 + 21) % 14;
      const write = DAILY[weekdayOf(date) + (other > 6 ? 6 : 0)];
      return write ? withWorkout(c, date, write()) : c;
    },
    cls("Daily workout", FITNESS, [
      ...days([0, 1, 2, 3, 4], "6:00 am", "9:30 am", "5:30 pm"),
      ...days([5], "8:00 am"),
    ]),
  );

export const CLASSES: GymClass[] = [
  withProgram(
    cls("Barbell basics", STRENGTH, days([0, 2, 4], "6:00 am")),
    [phase("base", 4, barbell("4 8")), phase("build", 4, barbell("5 5"))],
    inWeeks(-3),
  ),
  withProgram(
    cls("Kettlebells", STRENGTH, days([1, 3], "5:30 pm")),
    [phase("base", 3, kettlebells())],
    inWeeks(-2),
  ),
  daily,
  cls("Deep stretch", MOBILITY, days([1], "9:30 am")),
];

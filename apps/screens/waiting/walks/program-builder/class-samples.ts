// Made up: the gym's classes and what they have planned.
import { addDays, weekdayOf } from "../model.ts";
import { copyOfWeek, type Week } from "./blocks.ts";
import { type GymClass, type Stream, THIS_WEEK, withWeeks } from "./class-plan.ts";
import { THINGS } from "./library-samples.ts";
import type { Phase } from "./phases.ts";
import { workoutToSave } from "./saved.ts";
import { block, workout } from "./saved-samples.ts";

export const STREAMS: Stream[] = [
  { id: "strength", name: "Strength", colour: "purple", icon: "weight" },
  { id: "fitness", name: "Fitness", colour: "orange", icon: "flame" },
  { id: "mobility", name: "Mobility", colour: "teal", icon: "waves" },
];

const phasesOf = (name: string): Phase[] =>
  (THINGS.find((t) => t.kind === "program" && t.given?.name === name)?.given?.phases ?? []).map(
    (p) => ({
      ...p,
      id: crypto.randomUUID(),
      weeks: p.weeks.map((w) => ({
        id: crypto.randomUUID(),
        ...(w.own ? { own: copyOfWeek(w.own) } : {}),
      })),
    }),
  );
const program = (name: string, starts: number, weeks: number, like = "12-week strength") => ({
  id: crypto.randomUUID(),
  name,
  from: addDays(THIS_WEEK, 7 * starts),
  phases: withWeeks(phasesOf(like), weeks),
});

const one = (name: string, blocks: Week[]) => workoutToSave(workout(name, blocks));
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
];
/** The last two weeks, this one, and the start of the next. */
const written = Object.fromEntries(
  Array.from({ length: 24 }, (_, i) => addDays(THIS_WEEK, i - 14))
    .filter((date) => weekdayOf(date) < 6)
    .map((date) => [date, (DAILY[weekdayOf(date)] as () => Week)()]),
);
// One left to write, this week.
delete written[addDays(THIS_WEEK, 4)];

const days = (list: number[], ...times: string[]) => list.map((day) => ({ day, times }));
const cls = (c: Pick<GymClass, "name" | "stream" | "days"> & Partial<GymClass>): GymClass => ({
  id: c.name,
  programs: [],
  written: {},
  ...c,
});

export const CLASSES: GymClass[] = [
  cls({
    ...{ name: "Barbell basics", stream: "strength", days: days([0, 2, 4], "6:00 am") },
    programs: [program("Strong start", -2, 8), program("Heavier singles", 6, 6)],
  }),
  cls({
    ...{ name: "Kettlebells", stream: "strength", days: days([1, 3], "5:30 pm") },
    programs: [program("Swing and snatch", 0, 5)],
  }),
  cls({
    name: "Daily workout",
    stream: "fitness",
    days: [...days([0, 1, 2, 3, 4], "6:00 am", "9:30 am", "5:30 pm"), ...days([5], "8:00 am")],
    daily: addDays(THIS_WEEK, -14),
    written,
  }),
  cls({
    ...{ name: "Lunchtime circuits", stream: "fitness", days: days([1, 3], "12:15 pm") },
    programs: [program("Four weeks at home", -2, 4, "Four weeks at home")],
  }),
  cls({ name: "Deep stretch", stream: "mobility", days: days([1], "9:30 am") }),
];

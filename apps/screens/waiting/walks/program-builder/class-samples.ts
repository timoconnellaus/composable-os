// Made up: the gym's classes, and what each has on the calendar.
import { addDays } from "../model.ts";
import type { Week } from "./blocks.ts";
import { onDays, together } from "./class-days.ts";
import {
  type ClassProgram,
  dayOn,
  eachWeek,
  fillKey,
  type GymClass,
  type Stream,
  THIS_WEEK,
} from "./class-plan.ts";
import type { Phase } from "./phases.ts";
import { planOf } from "./publish.ts";
import { workoutToSave } from "./saved.ts";
import { block, workout } from "./saved-samples.ts";

export const STREAMS: Stream[] = [
  { id: "strength", name: "Strength", colour: "purple", icon: "weight" },
  { id: "fitness", name: "Fitness", colour: "orange", icon: "flame" },
  { id: "mobility", name: "Mobility", colour: "teal", icon: "waves" },
];

const one = (name: string, blocks: Week[]) => workoutToSave(workout(name, blocks));
const phase = (label: string, length: number, workouts: Week[]): Phase => ({
  id: crypto.randomUUID(),
  ...(label ? { label } : {}),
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
  one("Swings and legs", [
    block("Skill", ["Kettlebell swing 8 15"]),
    block("Accessories", ["Ring row 3 10 + Side plank 3 0:30"]),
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
      block("Bike", ["Bike 1 500"], { type: "intervals", work: "0:40", off: "0:20" }),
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

const program = (name: string, starts: number, phases: Phase[]): ClassProgram => ({
  id: crypto.randomUUID(),
  name,
  from: addDays(THIS_WEEK, 7 * starts),
  phases,
});
/** Workouts written for the dates of a week, each on its days. */
const dates = (week: number, ...all: [days: number[], its: Week][]): Record<string, Week> => ({
  [addDays(THIS_WEEK, 7 * week)]: together(
    all.map(([days, its]) => ({ ...its, workouts: its.workouts.map((w) => ({ ...w, days })) })),
  ),
});
const lunch = (week: number, name: string, blocks: Week[]) =>
  dates(week, [[1, 3], one(name, blocks)]);

const DAILY_DAYS = [0, 1, 2, 3, 4, 5];
/** The last three weeks, this one with Friday left to write, and the start of the next. */
const daily = [-3, -2, -1, 0, 1].map((w) =>
  dates(
    w,
    ...DAILY_DAYS.flatMap((day): [number[], Week][] => {
      const its = DAILY[day + (w % 2 === 0 ? 6 : 0)]?.();
      const left = (w === 0 && day === 4) || (w === 1 && day > 2);
      return its && !left ? [[[day], its]] : [];
    }),
  ),
);
/** Saturdays of a class whose program is on its other days. */
const saturdays = [
  dates(-1, [[5], one("Team relay", [block("In teams", ["Run 1 400", "Goblet squat 1 20"])])]),
  dates(0, [
    [5],
    one("Partner row", [block("In pairs", ["Row 1 250"], { type: "amrap", time: "24:00" })]),
  ]),
];
/** Written for each class. */
const onTheDay = (name: string): Week => {
  const its = block(name, []);
  return { ...its, blocks: its.blocks.map((b) => ({ ...b, onTheDay: true })) };
};

const days = (list: number[], ...times: string[]) => list.map((day) => ({ day, times }));
const cls = (
  name: string,
  stream: string,
  on: GymClass["days"],
  programs: ClassProgram[] = [],
  own: Record<string, Week>[] = [],
): GymClass => ({
  ...{ id: name, name, stream, days: on, own: Object.assign({}, ...own), filled: {} },
  programs: programs.map((p) => {
    const its = {
      ...p,
      phases: p.turns
        ? p.phases
        : eachWeek(p.phases, (own) =>
            onDays(
              own,
              on.map((d) => d.day),
            ),
          ),
    };
    // One that is still to come hasn't been published.
    return p.from > THIS_WEEK ? its : { ...its, given: planOf(its) };
  }),
});

/** With this block written for one of its classes. */
function withFill(c: GymClass, date: string, its: Week): GymClass {
  const day = dayOn(c, date);
  const left = day?.week.blocks.find((b) => b.workout === day.id && b.onTheDay);
  const written = {
    ...its,
    workouts: [{ id: "", name: "" }],
    blocks: its.blocks.map((b) => ({ ...b, workout: "" })),
  };
  return left ? { ...c, filled: { [fillKey(date, left.id)]: written } } : c;
}

export const CLASSES: GymClass[] = [
  cls(
    "Barbell basics",
    "strength",
    days([0, 2, 4], "06:00"),
    [
      program("Strong start", -2, [
        phase("base", 4, barbell("4 8")),
        phase("build", 4, barbell("5 5")),
      ]),
      program("Heavier singles", 6, [phase("peak", 6, barbell("6 1"))]),
    ],
    [
      dates(0, [
        [4],
        one("New Year ladders", [
          block("Ladder", ["Deadlift 5 5", "Push-up 5 10"]),
          block("Finisher", ["Farmer's carry 4 40"]),
        ]),
      ]),
    ],
  ),
  cls("Kettlebells", "strength", days([1, 3], "17:30"), [
    // Three over two classes a week, so they take turns.
    { ...program("Swing and carry", -2, [phase("base", 6, kettlebells())]), turns: true },
  ]),
  cls(
    "Daily workout",
    "fitness",
    [...days([0, 1, 2, 3, 4], "06:00", "09:30", "17:30"), ...days([5], "08:00")],
    [],
    daily,
  ),
  withFill(
    cls(
      "Sunrise conditioning",
      "fitness",
      days([0, 1, 2, 3, 4, 5], "05:15"),
      [
        program("Summer engine", -1, [
          phase(
            "base",
            6,
            [
              one("Intervals", [
                block("Bike", ["Bike 1 500"], { type: "intervals", work: "0:40", off: "0:20" }),
                block("Core", ["Plank 3 0:40"]),
              ]),
              one("Strength circuit", [
                block("Three rounds", ["Goblet squat 1 12", "Push-up 1 12", "Ring row 1 10"], {
                  type: "rounds",
                  rounds: "3",
                }),
                onTheDay("Finisher"),
              ]),
            ].map((its, i) => ({
              ...its,
              workouts: its.workouts.map((w) => ({ ...w, days: i === 0 ? [0, 2, 4] : [1, 3] })),
            })),
          ),
        ]),
      ],
      saturdays,
    ),
    addDays(THIS_WEEK, 1),
    block("Finisher", ["Box jump 1 8", "Row 1 200"], { type: "amrap", time: "8:00" }),
  ),
  cls(
    "Lunchtime circuits",
    "fitness",
    days([1, 3], "12:15"),
    [],
    [
      lunch(-1, "Rowing", [block("Row", ["Row 5 500"]), block("Core", ["Plank 3 0:40"])]),
      lunch(0, "Hill run", [block("Run", ["Run 6 200"]), block("Core", ["Sit-up 3 15"])]),
      lunch(1, "Carries", [
        block("Carry", ["Farmer's carry 5 40"]),
        block("Legs", ["Goblet squat 3 12"]),
      ]),
    ],
  ),
  cls("Deep stretch", "mobility", days([1], "09:30")),
];

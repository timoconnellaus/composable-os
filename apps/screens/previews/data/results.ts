// A member's tests, whole workouts, body scans and goals, for the previews and the drawn screens
// (stage 172). The answers are shaped as the host gives them; the people and numbers are made up.
import {
  type GoalShown,
  type ResultMeasure,
  type ResultShown,
  resultText,
  type ScanShown,
  type ScansOut,
  type TestShown,
  type TestsOut,
  type WorkoutResultOut,
} from "@composable-os/pack-programs/client";
import { dayAfter } from "../../src/fake.ts";

const COACH = "Tess Walker";

const result = (
  id: string,
  measure: ResultMeasure,
  value: number,
  date: string,
  more: Partial<ResultShown> = {},
): ResultShown => ({
  id,
  date,
  measure,
  value,
  text: resultText(measure, value),
  weightUsed: null,
  scaling: null,
  note: null,
  recordedAs: "staff",
  recordedByName: COACH,
  ...more,
});

const test = (
  id: string,
  name: string,
  measure: ResultMeasure,
  results: ResultShown[],
  more: Partial<TestShown> = {},
): TestShown => {
  const better = more.better ?? "higher";
  const best = [...results].sort((a, b) =>
    better === "lower" ? a.value - b.value : b.value - a.value,
  )[0];
  return {
    id,
    name,
    measure,
    better,
    againEvery: 12,
    coachesOnly: false,
    mayAdd: true,
    best: best ?? null,
    latest: results.at(-1) ?? null,
    next: dayAfter(28),
    results,
    ...more,
  };
};

const ROUNDS = (rounds: number, reps: number) => rounds * 1000 + reps;

export const row2k = test(
  "tst_row",
  "2 km row",
  "time",
  [
    result("res_row1", "time", 541, dayAfter(-252)),
    result("res_row2", "time", 530, dayAfter(-168)),
    result("res_row3", "time", 522, dayAfter(-84)),
    result("res_row4", "time", 501, dayAfter(-28), { note: "Felt strong at the end" }),
  ],
  { better: "lower" },
);

const benchmark = [
  result("res_wod1", "rounds", ROUNDS(7, 4), dayAfter(-120), {
    weightUsed: "35 kg",
    scaling: "changed",
    recordedAs: "customer",
  }),
  result("res_wod2", "rounds", ROUNDS(9, 12), dayAfter(-30), {
    weightUsed: "43 kg",
    scaling: "written",
    recordedAs: "customer",
  }),
];

export const testsOut: TestsOut = {
  tests: [
    row2k,
    test("tst_pull", "Most pull-ups", "reps", [
      result("res_pull1", "reps", 9, dayAfter(-84)),
      result("res_pull2", "reps", 8, dayAfter(-28)),
    ]),
    test("tst_reach", "Sit and reach", "score", [result("res_reach", "score", 14, dayAfter(-28))], {
      coachesOnly: true,
      mayAdd: false,
    }),
    test("tst_press", "Bench press, one rep", "weight", [], { next: null }),
  ],
  workouts: [
    {
      key: "amrap-20",
      name: "Pull, push, squat for 20 minutes",
      best: benchmark[1] as ResultShown,
      latest: benchmark[1] as ResultShown,
      results: benchmark,
    },
  ],
  capped: false,
};

export const NUMBERS: ScansOut["numbers"] = [
  { id: "bnm_weight", name: "Weight", unit: "kg" },
  { id: "bnm_fat", name: "Body fat", unit: "%" },
  { id: "bnm_muscle", name: "Muscle", unit: "kg" },
  { id: "bnm_waist", name: "Waist", unit: "cm" },
];

const scan = (
  id: string,
  days: number,
  values: number[],
  more: Partial<ScanShown> = {},
): ScanShown => ({
  id,
  date: dayAfter(days),
  numbers: values.map((value, i) => {
    const n = NUMBERS[i] as ScansOut["numbers"][number];
    return { id: n.id, name: n.name, ...(n.unit ? { unit: n.unit } : {}), value };
  }),
  file: null,
  addedAs: "staff",
  addedByName: COACH,
  ...more,
});

export const scansOut: ScansOut = {
  state: "on",
  mayAdd: true,
  numbers: NUMBERS,
  scans: [
    scan("scn_1", -364, [68.4, 31.2, 25.1, 82]),
    scan("scn_2", -210, [67.8, 29.6, 25.7, 80]),
    scan("scn_3", -112, [67.9, 28.4, 26.4, 79], { addedAs: "customer", addedByName: "Jordan Lee" }),
    scan("scn_4", -28, [67.1, 27.3, 26.9, 77.5], { file: "fil_scan4" }),
  ],
};

const goal = (id: string, words: string, more: Partial<GoalShown> = {}): GoalShown => ({
  id,
  kind: "number",
  words,
  measure: null,
  testId: null,
  exerciseId: null,
  target: null,
  start: null,
  now: null,
  nowText: null,
  percent: null,
  by: null,
  reachedOn: null,
  setOn: dayAfter(-60),
  setAs: "customer",
  setByName: "Jordan Lee",
  ...more,
});

export const goalsOut: { goals: GoalShown[] } = {
  goals: [
    goal("tgt_dead", "Deadlift 100 kg", {
      measure: "weight",
      exerciseId: "ex_deadlift",
      target: 100,
      start: 80,
      now: 92.5,
      nowText: "92.5 kg",
      percent: 63,
      by: dayAfter(120),
      setAs: "staff",
      setByName: COACH,
    }),
    goal("tgt_words", "Walk the coast track without stopping", { kind: "words" }),
    goal("tgt_row", "2 km row in 8:30", {
      measure: "time",
      testId: "tst_row",
      target: 510,
      start: 541,
      now: 501,
      nowText: "8:21",
      percent: 100,
      reachedOn: dayAfter(-28),
    }),
  ],
};

/** A session whose last part is as many rounds as possible, done once before. */
export const workoutResultOut: WorkoutResultOut = {
  measure: "rounds",
  result: null,
  last: benchmark[1] as ResultShown,
};

/** What a coach reads of a client of theirs: the same, with a photo of the last scan kept. */
export const resultsAnswers = {
  "x.programs.tests": testsOut,
  "x.programs.scans": scansOut,
  "x.programs.targets": goalsOut,
  "x.programs.workoutResult": { measure: null, result: null, last: null },
  "photo.open": {
    items: [
      {
        id: "fil_scan4",
        type: "application/pdf" as const,
        width: null,
        height: null,
        url: "/scan.pdf",
        smallUrl: null,
        until: `${dayAfter(1)}T00:00:00Z`,
      },
    ],
  },
};

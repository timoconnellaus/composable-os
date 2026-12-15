// The sample programs the builder's one-person and online frames are drawn with
// (design/apps/gym.figcraft#331547 "Session, for one person" and #333628 "Session, online"):
// Sam Lee's eight weeks with Tess Walker, and "Planche from zero", six weeks online. As
// programs-sample.ts is for the class program, the document is drawn by hand from these
// (packs/programs/blocks/programs-builder/builder-parts.tsx).
import type {
  BankNames,
  Layout,
  Prescription,
  SetTarget,
  Standing,
} from "@composable-os/pack-programs/client";
import type {
  LevelsOfPeople,
  ProgressionChoice,
} from "../../../../packs/programs/blocks/programs-builder/builder-parts.tsx";
import { BANK } from "./programs-sample.ts";

const EXTRA = [
  { id: "bench", name: "Bench press", measure: "weight_reps", equipment: "Barbell" },
  { id: "ringrow", name: "Ring row", measure: "reps", equipment: "Rings" },
  { id: "pl1", name: "Tuck planche", measure: "hold" },
  { id: "pl2", name: "Advanced tuck planche", measure: "hold" },
  { id: "pl3", name: "Straddle planche", measure: "hold" },
  { id: "pl4", name: "Half lay planche", measure: "hold" },
  { id: "pl5", name: "Full planche", measure: "hold" },
];

export const PEOPLE_NAMES: BankNames = new Map([
  ...BANK.map((e) => [e.id, { name: e.name, measure: e.measure }] as const),
  ...EXTRA.map(
    (e) =>
      [
        e.id,
        { name: e.name, measure: e.measure, ...(e.equipment ? { equipment: e.equipment } : {}) },
      ] as const,
  ),
]);

/** The library's Planche progression, its five levels with their standards to move on. */
export const PROGRESSIONS: ProgressionChoice[] = [
  {
    id: "planche",
    name: "Planche",
    levels: ["pl1", "pl2", "pl3", "pl4", "pl5"],
    moveOn: ["3 × 0:10 clean", "3 × 0:08 with a flat back", "3 × 0:05"],
  },
];

const times = (n: number, set: SetTarget) => Array.from({ length: n }, () => ({ ...set }));
const p = (exercise: string, sets: SetTarget[]): Prescription => ({ exercise, sets });
const WARMUP = { text: "Wrist prep, 2 × 10 scapula push-ups, 2 × 10 band dislocates" };

/** The planche row both programs hold: levels 1 to 3 of 5, each with its own sets. */
const planche = (label: string) =>
  ({
    kind: "progression",
    label,
    progression: "planche",
    from: 1,
    to: 3,
    levels: [
      { level: 1, sets: times(5, { kind: "hold", seconds: 10, rest: 90 }) },
      { level: 2, sets: times(5, { kind: "hold", seconds: 8, rest: 90 }) },
      { level: 3, sets: times(4, { kind: "hold", seconds: 5, rest: 120 }) },
    ],
  }) as const;

function personWeek(label: string): Layout["weeks"][number] {
  const session = (n: number) => ({
    name: `Session ${n}`,
    warmup: WARMUP,
    blocks: [
      {
        label: "A",
        name: "Strength",
        items: [
          {
            kind: "all" as const,
            label: "A1",
            exercises: [p("bench", times(4, { kind: "reps", reps: 5, percent: 75, rest: 120 }))],
          },
          {
            kind: "all" as const,
            label: "A2",
            exercises: [p("ringrow", times(4, { kind: "reps", reps: 10 }))],
          },
        ],
      },
      { label: "B", name: "Skill", items: [planche("B1")] },
    ],
  });
  return { label, sessions: [session(1), session(2), session(3)] };
}

/** Sam's eight weeks: Base (1 to 3), Ease off (4), Build (5, 6), Peak (7), Test (8). */
export const PERSON_LAYOUT: Layout = {
  weeks: ["Base", "Base", "Base", "Ease off", "Build", "Build", "Peak", "Test"].map(personWeek),
};

function onlineWeek(label: string): Layout["weeks"][number] {
  const session = (n: number) => ({
    name: `Session ${n}`,
    warmup: WARMUP,
    blocks: [{ label: "A", name: "Skill", items: [planche("A1")] }],
  });
  return { label, sessions: [session(1), session(2), session(3)] };
}

/** "Planche from zero": Learn (1, 2), Build (3 to 5), Test (6). */
export const ONLINE_LAYOUT: Layout = {
  weeks: ["Learn", "Learn", "Build", "Build", "Build", "Test"].map(onlineWeek),
};

const day = (date: string, value: number, more: Partial<Standing["history"][number]> = {}) => ({
  date,
  value,
  reps: null,
  load: null,
  seconds: null,
  tested: false,
  best: false,
  ...more,
});

/** Where Sam stands on each exercise, as `x.programs.standing` answers it. */
export const SAM_STANDING: ReadonlyMap<string, Standing> = new Map([
  [
    "bench",
    {
      exerciseId: "bench",
      measure: "oneRepMax",
      latest: day("2026-12-03", 80, { tested: true, best: true }),
      change: { by: 10, since: "2026-09-08" },
      trend: [70, 72, 72, 75, 77.5, 80],
      history: [
        day("2026-12-03", 80, { tested: true, best: true }),
        day("2026-11-19", 77.5, { reps: 5, load: 62.5 }),
        day("2026-11-05", 75, { reps: 5, load: 60 }),
      ],
      loads: [{ percent: 75, kg: 60 }],
    },
  ],
  [
    "ringrow",
    {
      exerciseId: "ringrow",
      measure: "reps",
      latest: day("2026-12-09", 12, { reps: 12, best: true }),
      change: null,
      trend: [9, 9, 10, 11, 11, 12],
      history: [day("2026-12-09", 12, { reps: 12, best: true }), day("2026-11-25", 11)],
      loads: [],
    },
  ],
  [
    "pl2",
    {
      exerciseId: "pl2",
      measure: "seconds",
      latest: day("2026-12-09", 6, { seconds: 6 }),
      change: null,
      trend: [3, 4, 4, 5, 6, 6],
      history: [day("2026-12-09", 6, { seconds: 6 })],
      loads: [],
    },
  ],
]);

/** Sam on the planche: level 2 since Sat 14 Nov. */
export const SAM_ON_PLANCHE: LevelsOfPeople = {
  counts: [{ level: 2, people: 1 }],
  people: [{ personId: "per_sam", name: "Sam Lee", level: 2, since: "2026-11-14" }],
};

/** The 208 people on "Planche from zero", by their level on the planche. */
export const ONLINE_ON_PLANCHE: LevelsOfPeople = {
  counts: [
    { level: 1, people: 128 },
    { level: 2, people: 61 },
    { level: 3, people: 19 },
  ],
  people: [],
};

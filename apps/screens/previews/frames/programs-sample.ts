// The sample program the builder's frames are drawn with (design/apps/gym.figcraft#152300 and its
// states, #160450 the weeks): "Bodyweight, term 1", eight weeks in five phases, as the design's
// story tells it. The document, the side panel and the phone's session are drawn by hand from it
// (packs/programs/blocks/programs-builder/builder-parts.tsx).
import type {
  BankNames,
  Layout,
  Prescription,
  SetTarget,
} from "@composable-os/pack-programs/client";
import type { BankEntry } from "../../../../packs/programs/blocks/programs-builder/builder-parts.tsx";

export const BANK: BankEntry[] = [
  { id: "ohp", name: "Overhead press", measure: "weight_reps" },
  { id: "tuck", name: "Tuck planche", measure: "hold" },
  { id: "rsh", name: "Ring support hold", measure: "hold" },
  { id: "rdip", name: "Ring dip", measure: "reps" },
  { id: "wdip", name: "Weighted ring dip", measure: "weight_reps" },
  { id: "hollow", name: "Hollow body hold", measure: "hold" },
  { id: "pike", name: "Pike compression lift", measure: "reps" },
  { id: "lean", name: "Planche lean", measure: "hold" },
  { id: "wpu", name: "Weighted pull-up", measure: "weight_reps" },
  { id: "row", name: "Ring row", measure: "reps" },
  { id: "cwh", name: "Chest-to-wall handstand", measure: "time" },
  { id: "squat", name: "Back squat", measure: "weight_reps" },
  { id: "nordic", name: "Nordic curl", measure: "reps" },
  { id: "pikepu", name: "Pike push-up", measure: "reps" },
  { id: "epikepu", name: "Elevated pike push-up", measure: "reps" },
  { id: "fpu", name: "Push-up, feet raised", measure: "reps" },
];

export const NAMES: BankNames = new Map(
  BANK.map((e) => [e.id, { name: e.name, measure: e.measure }]),
);

/** A search of the sample bank, as the builder's picker asks the host. */
export const searchSample = (query: string): BankEntry[] =>
  BANK.filter((e) => e.name.toLowerCase().includes(query.trim().toLowerCase()));

const reps = (n: number, more: Partial<SetTarget> = {}): SetTarget =>
  ({ kind: "reps", reps: n, ...more }) as SetTarget;
const hold = (s: number, more: Partial<SetTarget> = {}): SetTarget =>
  ({ kind: "hold", seconds: s, ...more }) as SetTarget;
const times = (n: number, set: SetTarget) => Array.from({ length: n }, () => ({ ...set }));
const p = (
  exercise: string,
  sets: SetTarget[],
  more: Partial<Prescription> = {},
): Prescription => ({
  exercise,
  sets,
  ...more,
});

function week(load: number, label: string): Layout["weeks"][number] {
  return {
    label,
    sessions: [
      {
        name: "Push and planche",
        day: 1,
        focus: "Heavy press, then straight-arm strength",
        warmup: { text: "Wrist prep, 2 × 10 scapula push-ups, 2 × 10 band dislocates" },
        blocks: [
          {
            label: "A",
            name: "Strength",
            items: [
              {
                kind: "all",
                label: "A1",
                exercises: [p("ohp", times(4, reps(5, { load, tempo: "31X1", rest: 180 })))],
                notes: [{ text: "Stop a rep short of a grind." }],
              },
            ],
          },
          {
            label: "B",
            name: "Skill",
            items: [
              {
                kind: "all",
                label: "B1",
                exercises: [p("tuck", times(5, hold(8, { rest: 120 })))],
              },
              {
                kind: "levels",
                label: "B2",
                name: "Dip",
                levels: [
                  { mode: "one", level: 1, exercise: p("rsh", times(3, hold(20, { rest: 60 }))) },
                  {
                    mode: "one",
                    level: 2,
                    exercise: p("rdip", times(3, reps(6, { repsMax: 8, tempo: "30X1", rest: 90 }))),
                  },
                  {
                    mode: "one",
                    level: 3,
                    exercise: p("wdip", times(3, reps(5, { load: 10, rest: 90 }))),
                  },
                ],
                notes: [{ text: "Shoulders down, elbows locked at the top", members: true }],
              },
            ],
          },
          {
            label: "C",
            name: "Core circuit",
            rounds: 3,
            items: [
              { kind: "all", label: "C1", exercises: [p("hollow", [hold(30)])] },
              { kind: "all", label: "C2", exercises: [p("pike", [])] },
              {
                kind: "all",
                label: "C3",
                exercises: [p("lean", times(3, hold(20, { rest: 90 })))],
              },
            ],
          },
        ],
      },
      {
        name: "Pull and handstand",
        day: 3,
        focus: "Weighted pulls, then time upside down",
        warmup: { text: "Shoulder circles, 2 × 8 scapula pull-ups" },
        blocks: [
          {
            label: "A",
            items: [
              {
                kind: "all",
                label: "A1",
                exercises: [p("wpu", times(4, reps(5, { load: 10, rest: 180 })))],
              },
            ],
          },
          {
            label: "B",
            items: [
              { kind: "all", label: "B1", exercises: [p("row", times(3, reps(10, { rest: 90 })))] },
              {
                kind: "all",
                label: "B2",
                exercises: [p("cwh", times(3, { kind: "time", seconds: 30, rest: 60 }))],
              },
              {
                kind: "all",
                label: "B3",
                exercises: [p("missing", times(3, hold(20)), { rx: "Ring support turn out" })],
              },
            ],
          },
        ],
      },
      {
        name: "Legs and core",
        day: 5,
        focus: "Squat strength, then hamstrings",
        blocks: [
          {
            label: "A",
            items: [
              {
                kind: "all",
                label: "A1",
                exercises: [p("squat", times(4, reps(5, { load: 60, rest: 180 })))],
              },
            ],
          },
          {
            label: "B",
            items: [
              {
                kind: "all",
                label: "B1",
                exercises: [p("nordic", times(3, reps(5, { rest: 120 })))],
              },
            ],
          },
        ],
      },
    ],
  };
}

/** Eight weeks: Base (1 to 3), Ease off (4), Build (5, 6), Peak (7), Test (8). */
export const LAYOUT: Layout = {
  weeks: [
    week(40, "Base"),
    week(40, "Base"),
    week(42.5, "Base"),
    week(35, "Ease off"),
    week(45, "Build"),
    week(47.5, "Build"),
    week(50, "Peak"),
    week(40, "Test"),
  ],
};

/** The host's fault on the last save: C2 on Monday of week 1 has no sets. */
export const FAULTS: ReadonlyMap<string, string> = new Map([
  ["weeks.0.sessions.0.blocks.2.items.1.exercises.0.sets", "At least 1"],
]);

/** A program just started: one week, nothing in it. */
export const EMPTY: Layout = { weeks: [{ sessions: [] }] };

// A class program as data, in the shape a coach's document has (written for these tests): a
// warm-up with words and an exercise, a block of "About 3-5 rounds", items labelled as written
// (B1, B3, B4), an item with five levels, levels of two exercises together and two alternatives, an
// item with an exercise for everyone beside its levels, tempos, a hold, notes for coaches and
// notes shown to members. `BANK` is the exercise bank it names.
import type { ProgramData } from "../program-data.ts";

export const BANK = [
  { id: "rec_ex0", name: "Wall sit", measure: "time" },
  { id: "rec_ex1", name: "Calf raise", measure: "reps" },
  { id: "rec_ex2", name: "Split squats", measure: "reps" },
  { id: "rec_ex3", name: "Step-ups", measure: "reps" },
  { id: "rec_ex4", name: "Box jump", measure: "reps" },
  { id: "rec_ex5", name: "Goblet squat", measure: "weight_reps" },
  { id: "rec_ex6", name: "Reverse lunge", measure: "reps" },
  { id: "rec_ex7", name: "Hollow hold", measure: "hold" },
  { id: "rec_ex8", name: "Leg swings", measure: "reps" },
  { id: "rec_ex9", name: "Pistol squat", measure: "reps" },
  { id: "rec_ex10", name: "Dragon flag", measure: "reps" },
  { id: "rec_ex11", name: "Single-leg wall sit", measure: "time" },
] as const;

const reps = (n: number, count: number, more: Record<string, unknown> = {}) =>
  Array.from({ length: count }, () => ({ kind: "reps" as const, reps: n, ...more }));

export const PROGRAM: ProgramData = {
  title: "Strength block",
  kind: "class",
  guidance: "Keep to the reps and the tempo; the rounds may vary.\nRest more at the higher levels.",
  weeks: [
    {
      sessions: [
        {
          name: "Monday",
          focus: "Slow, controlled reps",
          warmup: {
            text: "Hips, ankles and five easy squats\n- Ankle circles",
            exercises: [{ exercise: "Leg swings", sets: reps(10, 1) }],
          },
          blocks: [
            {
              label: "A",
              rounds: 4,
              roundsText: "About 3-5 rounds",
              items: [
                {
                  label: "A1",
                  levels: [
                    {
                      level: 1,
                      exercises: [
                        {
                          exercise: "Wall sit",
                          sets: Array.from({ length: 4 }, () => ({
                            kind: "time" as const,
                            seconds: 8,
                          })),
                          note: "20-30 sec, knees soft",
                        },
                        {
                          exercise: "calf raise",
                          sets: Array.from({ length: 4 }, () => ({
                            kind: "hold" as const,
                            seconds: 5,
                            holds: 3,
                          })),
                        },
                      ],
                    },
                    {
                      level: 3,
                      mode: "alternatives",
                      exercises: [
                        { exercise: "Split squats", sets: reps(3, 4, { tempo: "31X2" }) },
                        { exercise: "Step-ups", sets: reps(3, 4) },
                      ],
                    },
                    {
                      level: 5,
                      exercises: [{ exercise: "Box jump", sets: reps(3, 4, { tempo: "31X2" }) }],
                    },
                  ],
                  notes: [
                    { text: "Squat to lunge", members: true },
                    { text: "swap to step-ups when the split squat hurts a knee" },
                    { text: "Breathe out on the press", members: true },
                  ],
                },
                {
                  label: "A2",
                  exercises: [
                    { exercise: "Goblet squat", sets: reps(5, 4, { tempo: "4040", rpe: 7 }) },
                  ],
                  notes: [{ text: "hold a heavier bell to make it harder" }],
                },
              ],
            },
            {
              label: "B",
              rounds: 3,
              items: [
                {
                  label: "B1",
                  exercises: [
                    { exercise: "Reverse lunge", sets: reps(8, 3, { repsMax: 12, rest: 90 }) },
                  ],
                },
                {
                  label: "B3",
                  exercises: [
                    {
                      exercise: "Hollow hold",
                      sets: Array.from({ length: 3 }, () => ({
                        kind: "hold" as const,
                        seconds: 30,
                      })),
                    },
                  ],
                  levels: [
                    { level: 1, exercises: [{ exercise: "Goblet squat", sets: reps(5, 3) }] },
                    { level: 2, exercises: [{ exercise: "Dragon flag", sets: reps(3, 3) }] },
                    { level: 3, exercises: [{ exercise: "Pistol squat", sets: reps(1, 3) }] },
                    { level: 4, exercises: [{ exercise: "Box jump", sets: reps(3, 3) }] },
                    {
                      level: 5,
                      exercises: [
                        {
                          exercise: "Single-leg wall sit",
                          sets: Array.from({ length: 3 }, () => ({
                            kind: "time" as const,
                            seconds: 5,
                          })),
                        },
                      ],
                    },
                  ],
                  notes: [{ text: "everyone holds it after their level" }],
                },
                { label: "B4", exercises: [{ exercise: "Dragon flag", sets: reps(5, 3) }] },
              ],
              notes: [{ text: "Rest 2 min between rounds", members: true }],
            },
          ],
        },
        {
          name: "Thursday",
          blocks: [
            {
              label: "A",
              rounds: 2,
              items: [{ label: "A1", exercises: [{ exercise: "Split squats", sets: reps(5, 2) }] }],
            },
          ],
        },
      ],
    },
  ],
};

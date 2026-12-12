// A class program as data, in the shape a coach's document has (written for these tests): a
// warm-up with words and an exercise, a block of "Approx 4-7 rounds", items labelled as written
// (B1, B3, B4), an item with five levels, levels of two exercises together and two alternatives, an
// item with an exercise for everyone beside its levels, tempos, a hold, notes for coaches and
// notes shown to members. `BANK` is the exercise bank it names.
import type { ProgramData } from "../program-data.ts";

export const BANK = [
  { id: "rec_ex0", name: "L sit", measure: "time" },
  { id: "rec_ex1", name: "Planche lean", measure: "reps" },
  { id: "rec_ex2", name: "Pike push throughs", measure: "reps" },
  { id: "rec_ex3", name: "L-sit walk ups", measure: "reps" },
  { id: "rec_ex4", name: "Tuck planche", measure: "reps" },
  { id: "rec_ex5", name: "Ring rows", measure: "weight_reps" },
  { id: "rec_ex6", name: "Ring push ups", measure: "reps" },
  { id: "rec_ex7", name: "Hollow hold", measure: "hold" },
  { id: "rec_ex8", name: "Scap push ups", measure: "reps" },
  { id: "rec_ex9", name: "Muscle up", measure: "reps" },
  { id: "rec_ex10", name: "Dragon flag", measure: "reps" },
  { id: "rec_ex11", name: "Straddle planche", measure: "time" },
] as const;

const reps = (n: number, count: number, more: Record<string, unknown> = {}) =>
  Array.from({ length: count }, () => ({ kind: "reps" as const, reps: n, ...more }));

export const PROGRAM: ProgramData = {
  title: "Strength block",
  kind: "class",
  guidance:
    "Reps and tempo are followed literally; rounds are a guide.\nHarder levels need longer rest.",
  weeks: [
    {
      sessions: [
        {
          name: "Monday",
          day: 1,
          focus: "Slow, controlled reps",
          warmup: {
            text: "Wrists, shoulders and a light forward fold\n- Wrist circles",
            exercises: [{ exercise: "Scap push ups", sets: reps(10, 1) }],
          },
          blocks: [
            {
              label: "A",
              rounds: 4,
              roundsText: "Approx 4-7 rounds",
              items: [
                {
                  label: "A1",
                  levels: [
                    {
                      level: 1,
                      exercises: [
                        {
                          exercise: "L sit",
                          sets: Array.from({ length: 4 }, () => ({
                            kind: "time" as const,
                            seconds: 8,
                          })),
                          note: "8-12 sec, legs as straight as possible",
                        },
                        {
                          exercise: "planche lean",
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
                        { exercise: "Pike push throughs", sets: reps(3, 4, { tempo: "32X3" }) },
                        { exercise: "L-sit walk ups", sets: reps(3, 4) },
                      ],
                    },
                    {
                      level: 5,
                      exercises: [
                        { exercise: "Tuck planche", sets: reps(3, 4, { tempo: "32X3" }) },
                      ],
                    },
                  ],
                  notes: [
                    { text: "L sit to planche", members: true },
                    { text: "if this is too hard they can do L-sit walk ups" },
                    { text: "Breathe out on the press", members: true },
                  ],
                },
                {
                  label: "A2",
                  exercises: [
                    { exercise: "Ring rows", sets: reps(5, 4, { tempo: "5050", load: 10 }) },
                  ],
                  notes: [{ text: "elevate the feet to make it harder" }],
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
                    { exercise: "Ring push ups", sets: reps(8, 3, { repsMax: 12, rest: 90 }) },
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
                    { level: 1, exercises: [{ exercise: "Ring rows", sets: reps(5, 3) }] },
                    { level: 2, exercises: [{ exercise: "Dragon flag", sets: reps(3, 3) }] },
                    { level: 3, exercises: [{ exercise: "Muscle up", sets: reps(1, 3) }] },
                    { level: 4, exercises: [{ exercise: "Tuck planche", sets: reps(3, 3) }] },
                    {
                      level: 5,
                      exercises: [
                        {
                          exercise: "Straddle planche",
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
          day: 4,
          blocks: [
            {
              label: "A",
              rounds: 2,
              items: [
                { label: "A1", exercises: [{ exercise: "Pike push throughs", sets: reps(5, 2) }] },
              ],
            },
          ],
        },
      ],
    },
  ],
};

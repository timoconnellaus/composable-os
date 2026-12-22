// What a wall screen draws from a class session (display.ts, stage 83 step 5): a target as the
// coach wrote it, made consistent for reading across a room; a block's rounds and its loading;
// its movements as level lanes, ALL lanes and set-up choices; only the notes written for everyone.
import { describe, expect, it } from "vitest";
import { displayRx, laneGroups, parseLoading, setsLine, splitRounds } from "../display.ts";
import type { Item } from "../layout.ts";

const names: Record<string, string> = {
  rec_lsit: "Wall sit",
  rec_lean: "Calf raise",
  rec_pike: "Split squat",
  rec_walk: "Step-up",
  rec_raise: "Glute bridge",
  rec_row: "Ring row",
};
const name = (id: string) => names[id] ?? id;

describe("a target as written", () => {
  it.each([
    ["4 reps with a 6 sec hold each rep", "4 reps · 6 sec hold each"],
    ["4 reps with a 3-4 sec hold each rep", "4 reps · 3–4 sec hold each"],
    ["4 reps with a 12 sec hold", "4 reps · 12 sec hold"],
    ["4 with a 6 sec hold", "4 × 6 sec hold"],
    ["4 with a 6 sec hold each rep", "4 × 6 sec hold each"],
    ["20-30 sec (knees soft)", "20–30 sec · knees soft"],
    // A bare number never gains a unit: the coach may have meant seconds or metres.
    ["3", "× 3"],
    ["60", "× 60"],
    ["400", "× 400"],
    ["500", "× 500"],
    ["4-6", "× 4–6"],
    ["1", "× 1"],
    ["1 reps", "1 rep"],
    ["1 rep", "1 rep"],
    ["3 reps", "3 reps"],
    // Fractions are left alone.
    ["1/2 range", "1/2 range"],
    ["1 1/2 reps", "1 1/2 reps"],
    ["1/2", "1/2"],
    ["12/12/12", "12 / 12 / 12"],
    ["8/8", "8 / 8"],
    // One dash style through a sequence.
    ["10-8-6", "10–8–6"],
    ["10 - 8 – 6 reps", "10–8–6 reps"],
    ["3-4 (each side)", "3–4 each side"],
    ["5 (each leg)", "5 each leg"],
    ["3 (per side)", "3 per side"],
    ["5 (each)", "5 each"],
    ["5 each side", "5 each side"],
    ["6 sec x 4", "6 sec × 4"],
    ["5 x 3 reps", "5 × 3 reps"],
    ["60 sec", "60 sec"],
    [
      "6 to the knee, 6 from the knee and then 6 full reps",
      "6 to the knee, 6 from the knee and then 6 full reps",
    ],
    [
      "slow and even, with a 2 sec stop at each end of the rep",
      "slow and even, with a 2 sec stop at each end of the rep",
    ],
    ["3 reps,", "3 reps"],
  ])("%s -> %s", (input, out) => expect(displayRx(input)).toBe(out));

  it("reads typed sets aloud when nothing is written", () => {
    expect(
      setsLine([
        { kind: "reps", reps: 5 },
        { kind: "reps", reps: 5 },
        { kind: "reps", reps: 5 },
      ]),
    ).toBe("3 × 5 reps");
    expect(setsLine([{ kind: "time", seconds: 30 }])).toBe("30 sec");
  });
});

describe("a block's rounds and loading", () => {
  it("keeps the rounds large and the rest as a quieter note", () => {
    expect(splitRounds("3 rounds, take a full rest because both sets are slow")).toEqual({
      rounds: "3 rounds",
      note: "take a full rest because both sets are slow",
    });
    expect(splitRounds("4 rounds, rest 90 sec")).toEqual({
      rounds: "4 rounds",
      note: "rest 90 sec",
    });
    expect(splitRounds("About 3-5 rounds")).toEqual({ rounds: "About 3-5 rounds", note: "" });
  });

  it("reads loading across rounds as one box per round, with its note", () => {
    expect(
      parseLoading(
        "Wave loading: Round 1 = 10 reps, Round 2 = 6 reps, Round 3 = 4 reps\nGo heavier when the reps come down",
      ),
    ).toEqual({
      title: "Wave loading",
      rounds: [
        { round: 1, count: "10", unit: "reps" },
        { round: 2, count: "6", unit: "reps" },
        { round: 3, count: "4", unit: "reps" },
      ],
      note: "Go heavier when the reps come down",
    });
    // Anything else stays text.
    expect(parseLoading("Heavy today")).toBeNull();
  });
});

describe("a block's lanes", () => {
  const items: Item[] = [
    {
      kind: "levels",
      label: "A1",
      name: "Squat to lunge",
      levels: [
        {
          mode: "together",
          level: 1,
          exercises: [
            {
              exercise: "rec_lsit",
              sets: [{ kind: "time", seconds: 8 }],
              rx: "20-30 sec (knees soft)",
            },
            {
              exercise: "rec_lean",
              sets: [{ kind: "reps", reps: 3 }],
              rx: "4 reps with a 6 sec hold each rep",
            },
          ],
        },
        {
          mode: "alternatives",
          level: 3,
          exercises: [
            { exercise: "rec_pike", sets: [{ kind: "reps", reps: 3, tempo: "31X2" }] },
            { exercise: "rec_walk", sets: [{ kind: "reps", reps: 1 }], rx: "" },
          ],
          notes: [
            { text: "Coaches: hips to shoulder height first" },
            { text: "Hips high", members: true },
          ],
        },
      ],
      notes: [{ text: "Coaches only: watch the elbows" }],
    },
    {
      kind: "levels",
      label: "B2",
      name: "",
      exercises: [
        {
          exercise: "rec_raise",
          sets: [{ kind: "reps", reps: 7 }],
          rx: "6 to the knee, then 6 full reps",
        },
      ],
      levels: [
        {
          mode: "one",
          level: 1,
          exercise: {
            exercise: "rec_raise",
            sets: [{ kind: "reps", reps: 7 }],
            rx: "",
            note: "floor",
          },
        },
        {
          mode: "one",
          level: 2,
          exercise: { exercise: "rec_raise", sets: [{ kind: "reps", reps: 7 }], rx: "" },
        },
      ],
    },
    {
      kind: "all",
      label: "B3",
      exercises: [{ exercise: "rec_row", sets: [{ kind: "reps", reps: 8 }] }],
    },
  ];

  it("draws levelled movements as lanes with every level, together, an alternative and a tempo; a run of missing levels as one stub", () => {
    const [lanes] = laneGroups(items, name);
    expect(lanes?.kind).toBe("levels");
    expect(lanes?.rows).toEqual([{ level: 1 }, { gap: [2] }, { level: 3 }]);
    const a1 = lanes?.movements[0];
    expect(a1?.name).toBe("Squat to lunge");
    expect(a1?.levels[0]?.exercises).toEqual([
      { name: "Wall sit", rx: "20–30 sec · knees soft", tempo: "", note: "" },
      { name: "Calf raise", rx: "4 reps · 6 sec hold each", tempo: "", note: "" },
    ]);
    expect(a1?.levels[1]).toMatchObject({
      exercises: [{ name: "Split squat", rx: "3 reps", tempo: "31X2" }],
      alternatives: [{ name: "Step-up", rx: "" }],
    });
  });

  it("shows only the notes written for everyone: a coach's stay off the wall", () => {
    const [lanes] = laneGroups(items, name);
    expect(lanes?.movements[0]?.notes).toEqual([]);
    expect(lanes?.movements[0]?.levels[1]?.notes).toEqual(["Hips high"]);
  });

  it("draws a movement whose levels are only a set-up choice inside an ALL lane, beside one for everyone", () => {
    const [, all] = laneGroups(items, name);
    expect(all?.kind).toBe("all");
    expect(all?.movements.map((m) => [m.label, m.kind])).toEqual([
      ["B2", "setup"],
      ["B3", "all"],
    ]);
    expect(all?.movements[0]?.everyone[0]?.rx).toBe("6 to the knee, then 6 full reps");
    expect(all?.movements[0]?.levels.map((l) => l.level)).toEqual([1, 2]);
    // Nothing written and typed sets: the sets, read aloud.
    expect(all?.movements[1]?.everyone[0]?.rx).toBe("8 reps");
  });
});

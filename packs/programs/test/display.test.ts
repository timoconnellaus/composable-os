// What a wall screen draws from a class session (display.ts, stage 83 step 5): a target as the
// coach wrote it, made consistent for reading across a room; a block's rounds and its loading;
// its movements as level lanes, ALL lanes and set-up choices; only the notes written for everyone.
import { describe, expect, it } from "vitest";
import { displayRx, laneGroups, parseLoading, setsLine, splitRounds } from "../display.ts";
import type { Item } from "../layout.ts";

const names: Record<string, string> = {
  rec_lsit: "L sit",
  rec_lean: "Planche lean",
  rec_pike: "Pike push through",
  rec_walk: "L-sit walk up",
  rec_raise: "Leg raise",
  rec_row: "Ring row",
};
const name = (id: string) => names[id] ?? id;

describe("a target as written", () => {
  it.each([
    ["3 reps with a 5 sec hold each rep", "3 reps · 5 sec hold each"],
    ["3 reps with a 2-3 sec hold each rep", "3 reps · 2–3 sec hold each"],
    ["3 reps with a 10 sec hold", "3 reps · 10 sec hold"],
    ["3 with a 5 sec hold", "3 × 5 sec hold"],
    ["3 with a 5 sec hold each rep", "3 × 5 sec hold each"],
    ["8-12 sec (legs as straight as possible)", "8–12 sec · legs as straight as possible"],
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
    ["10/10/10", "10 / 10 / 10"],
    ["8/8", "8 / 8"],
    // One dash style through a sequence.
    ["10-8-6", "10–8–6"],
    ["10 - 8 – 6 reps", "10–8–6 reps"],
    ["2-3 (each side)", "2–3 each side"],
    ["5 (each leg)", "5 each leg"],
    ["3 (per side)", "3 per side"],
    ["5 (each)", "5 each"],
    ["5 each side", "5 each side"],
    ["5 sec x 3", "5 sec × 3"],
    ["5 x 3 reps", "5 × 3 reps"],
    ["60 sec", "60 sec"],
    [
      "7 to half way, 7 to half to full and then 7 full reps",
      "7 to half way, 7 to half to full and then 7 full reps",
    ],
    [
      "controlled tempo with a 1 sec pause at the top and bottom of each rep",
      "controlled tempo with a 1 sec pause at the top and bottom of each rep",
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
    expect(splitRounds("3 rounds, decent rest here as B1 and B2 are long sets")).toEqual({
      rounds: "3 rounds",
      note: "decent rest here as B1 and B2 are long sets",
    });
    expect(splitRounds("4 rounds, rest 90 sec")).toEqual({
      rounds: "4 rounds",
      note: "rest 90 sec",
    });
    expect(splitRounds("Approx 4-7 rounds")).toEqual({ rounds: "Approx 4-7 rounds", note: "" });
  });

  it("reads loading across rounds as one box per round, with its note", () => {
    expect(
      parseLoading(
        "Pyramid loading: Round 1 = 8 reps, Round 2 = 5 reps, Round 3 = 3 reps\nAs reps decrease, intensity should increase",
      ),
    ).toEqual({
      title: "Pyramid loading",
      rounds: [
        { round: 1, count: "8", unit: "reps" },
        { round: 2, count: "5", unit: "reps" },
        { round: 3, count: "3", unit: "reps" },
      ],
      note: "As reps decrease, intensity should increase",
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
      name: "L sit to planche",
      levels: [
        {
          mode: "together",
          level: 1,
          exercises: [
            {
              exercise: "rec_lsit",
              sets: [{ kind: "time", seconds: 8 }],
              rx: "8-12 sec (legs as straight as possible)",
            },
            {
              exercise: "rec_lean",
              sets: [{ kind: "reps", reps: 3 }],
              rx: "3 reps with a 5 sec hold each rep",
            },
          ],
        },
        {
          mode: "alternatives",
          level: 3,
          exercises: [
            { exercise: "rec_pike", sets: [{ kind: "reps", reps: 3, tempo: "32X3" }] },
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
          rx: "7 to half way, then 7 full reps",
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
    expect(a1?.name).toBe("L sit to planche");
    expect(a1?.levels[0]?.exercises).toEqual([
      { name: "L sit", rx: "8–12 sec · legs as straight as possible", tempo: "", note: "" },
      { name: "Planche lean", rx: "3 reps · 5 sec hold each", tempo: "", note: "" },
    ]);
    expect(a1?.levels[1]).toMatchObject({
      exercises: [{ name: "Pike push through", rx: "3 reps", tempo: "32X3" }],
      alternatives: [{ name: "L-sit walk up", rx: "" }],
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
    expect(all?.movements[0]?.everyone[0]?.rx).toBe("7 to half way, then 7 full reps");
    expect(all?.movements[0]?.levels.map((l) => l.level)).toEqual([1, 2]);
    // Nothing written and typed sets: the sets, read aloud.
    expect(all?.movements[1]?.everyone[0]?.rx).toBe("8 reps");
  });
});

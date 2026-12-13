// The whole program and one session across the weeks (stage 93 step 21, decision 57): what the
// screens draw is the client's `programGrid` and `acrossTheWeeks`, over a working copy.
import { describe, expect, it } from "vitest";
import {
  acrossTheWeeks,
  makeWeekDifferent,
  newClassLayout,
  programGrid,
  setPhaseLength,
} from "../client/class-builder.ts";
import type { Item, Layout, Session } from "../layout.ts";

const NAMES: Record<string, string> = {
  ex_press: "Press to handstand",
  ex_lift: "Compression lift",
  ex_hold: "Wall-free hold",
  ex_max: "Max freestanding hold",
};
const name = (id: string) => NAMES[id] ?? id;

const card = (label: string, exercise: string, reps: number): Item => ({
  kind: "all",
  label,
  exercises: [{ exercise, sets: [{ kind: "reps", reps }] }],
});

const pressDay = (reps = 8): Session => ({
  name: "Press day",
  warmup: { text: "Wrists" },
  blocks: [
    {
      label: "A",
      name: "Press",
      format: { kind: "rounds", rounds: 4 },
      items: [card("A1", "ex_press", 3), card("A2", "ex_lift", reps)],
    },
    { label: "B", name: "Balance", items: [card("B1", "ex_hold", 5)] },
  ],
});

/**
 * Base for three weeks (week 1 written, 2 and 3 repeating it), then Test for one, whose session
 * holds only the test block.
 */
function program(): Layout {
  let l: Layout = { ...newClassLayout("ph_base"), weeks: [{ sessions: [pressDay()] }] };
  l = setPhaseLength(l, 0, 3);
  return {
    ...l,
    weeks: [
      ...l.weeks,
      {
        sessions: [
          {
            name: "Press day",
            blocks: [{ label: "A", name: "Test", items: [card("A1", "ex_max", 1)] }],
          },
        ],
      },
    ],
    phases: [...(l.phases ?? []), { phase: "ph_test", from: 4, to: 4 }],
  };
}

describe("the whole program", () => {
  it("lists each cell's warm-up, blocks by letter and name, and its exercises", () => {
    const grid = programGrid(program(), name);
    expect(grid.rows).toHaveLength(1);
    const [first, second, , test] = grid.rows[0]?.cells ?? [];
    expect(first).toMatchObject({ week: 0, repeat: false, warmup: true, empty: false });
    expect(first?.blocks.map((b) => [b.label, b.name, b.exercises])).toEqual([
      ["A", "Press", ["Press to handstand", "Compression lift"]],
      ["B", "Balance", ["Wall-free hold"]],
    ]);
    // A repeat is its phase's first week's, drawn striped.
    expect(second).toMatchObject({ week: 1, repeat: true, different: false });
    expect(test).toMatchObject({ warmup: false, different: false });
    expect(test?.blocks[0]?.exercises).toEqual(["Max freestanding hold"]);
  });

  it("marks a week made different", () => {
    const grid = programGrid(makeWeekDifferent(program(), 2), name);
    expect(grid.rows[0]?.cells[2]).toMatchObject({ repeat: false, different: true });
  });
});

describe("one session across the weeks", () => {
  it("gives each card a row, its amount in each written week and repeats striped", () => {
    const layout = program();
    // Week 3 made different, with more of the compression lift.
    const changed = makeWeekDifferent(layout, 2);
    const week3 = changed.weeks[2]?.sessions[0]?.blocks[0]?.items[1];
    if (week3?.kind === "all")
      week3.exercises[0] = { exercise: "ex_lift", sets: [{ kind: "reps", reps: 10 }] };
    const across = acrossTheWeeks(changed, 0, name);
    expect(across.blocks.map((b) => [b.letter, b.name, b.facts])).toEqual([
      ["A", "Press", "4 rounds"],
      ["B", "Balance", ""],
      // A block in one week only says which.
      ["A", "Test", "Week 4"],
    ]);
    const lift = across.blocks[0]?.rows[1];
    expect(lift?.name).toBe("Compression lift");
    expect(lift?.cells).toEqual([
      { kind: "value", amount: "8", levels: null },
      { kind: "repeat" },
      { kind: "value", amount: "10", levels: null },
      { kind: "none" },
    ]);
    const test = across.blocks[2]?.rows[0];
    expect(test?.cells.map((c) => c.kind)).toEqual(["none", "none", "none", "value"]);
  });

  it("shows a progression's levels beside its amount", () => {
    const layout: Layout = {
      weeks: [
        {
          sessions: [
            {
              blocks: [
                {
                  label: "A",
                  items: [
                    {
                      kind: "progression",
                      label: "A1",
                      progression: "pg_press",
                      from: 1,
                      to: 3,
                      levels: [1, 2, 3].map((level) => ({
                        level,
                        sets: [{ kind: "reps" as const, reps: 5 }],
                      })),
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
    };
    const cell = acrossTheWeeks(layout, 0, name).blocks[0]?.rows[0]?.cells[0];
    expect(cell).toEqual({ kind: "value", amount: "5", levels: { count: 3, library: true } });
  });
});

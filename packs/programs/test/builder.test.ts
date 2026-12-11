// The builder's reading of a layout (client/builder.ts): what the designed builder's views are
// given, as words and rows, and which of the design's states it is in.
import { describe, expect, it } from "vitest";
import {
  type BankNames,
  builderState,
  columnsToAdd,
  columnValue,
  contentsOf,
  copyRulesOf,
  layoutEdits as e,
  endDay,
  itemRow,
  layoutChanges,
  otherWeeksOf,
  previewLine,
  progressed,
  readCell,
  readColumn,
  restText,
  setCells,
  setColumns,
  setFacts,
  startDays,
  statusWords,
  toCheckOf,
  weeksByPhase,
  weeksGrid,
} from "../client/index.ts";
import type { Layout, SetTarget } from "../layout.ts";

const reps = (n: number, more: Partial<SetTarget> = {}) =>
  ({ kind: "reps", reps: n, ...more }) as SetTarget;
const hold = (s: number, more: Partial<SetTarget> = {}) =>
  ({ kind: "hold", seconds: s, ...more }) as SetTarget;
const times = (n: number, set: SetTarget) => Array.from({ length: n }, () => ({ ...set }));

const NAMES: BankNames = new Map([
  ["ohp", { name: "Overhead press", measure: "weight_reps" }],
  ["rsh", { name: "Ring support hold", measure: "hold" }],
  ["rdip", { name: "Ring dip", measure: "reps" }],
  ["pike", { name: "Pike compression lift", measure: "reps" }],
]);

function week(load: number, label?: string): Layout["weeks"][number] {
  return {
    ...(label ? { label } : {}),
    sessions: [
      {
        name: "Push and planche",
        day: 1,
        blocks: [
          {
            label: "A",
            items: [
              {
                kind: "all",
                label: "A1",
                exercises: [
                  { exercise: "ohp", sets: times(4, reps(5, { load, tempo: "31X1", rest: 180 })) },
                ],
              },
            ],
          },
          {
            label: "B",
            items: [
              {
                kind: "levels",
                label: "B1",
                name: "Dip",
                levels: [
                  {
                    mode: "one",
                    level: 1,
                    exercise: { exercise: "rsh", sets: times(3, hold(20, { rest: 60 })) },
                  },
                  {
                    mode: "one",
                    level: 2,
                    exercise: { exercise: "rdip", sets: times(3, reps(6, { repsMax: 8 })) },
                  },
                ],
              },
              { kind: "all", label: "B2", exercises: [{ exercise: "pike", sets: [] }] },
              {
                kind: "all",
                label: "B3",
                exercises: [{ exercise: "gone", rx: "Ring support turn out", sets: [hold(20)] }],
              },
            ],
          },
        ],
      },
    ],
  };
}

const LAYOUT: Layout = { weeks: [week(40, "Base"), week(40, "Base"), week(42.5, "Build")] };
const A1 = { week: 0, session: 0, block: 0, item: 0 };

describe("sets as the builder words them", () => {
  it("runs of the same set, with load, tempo and rest", () => {
    expect(setFacts(times(4, reps(5, { load: 70, tempo: "31X1", rest: 180 })))).toBe(
      "4 × 5 at 70 kg · tempo 31X1 · rest 3:00",
    );
    expect(setFacts([reps(5), reps(5), reps(3)])).toBe("2 × 5, then 3");
    expect(setFacts([])).toBe("No sets");
    expect(restText(90)).toBe("1:30");
  });

  it("a set's cells, and what a typed cell reads as", () => {
    const cells = setCells(reps(6, { repsMax: 8, rest: 90 }), 3);
    expect(cells.map((c) => [c.label, c.value])).toEqual([
      ["Sets", "3"],
      ["Reps", "6–8"],
      ["Load", ""],
      ["Tempo", ""],
      ["Rest", "1:30"],
    ]);
    expect(readCell("reps", "6-8")).toEqual({ ok: true, values: { reps: 6, repsMax: 8 } });
    expect(readCell("sets", "13")).toEqual({ ok: false, message: "Sets is a number from 1 to 12" });
    expect(readCell("rest", "1:30")).toMatchObject({ ok: true, values: { rest: 90 } });
  });
});

describe("the builder's rows and lists", () => {
  it("the contents: phases, the open week and its sessions", () => {
    const groups = contentsOf(LAYOUT, { week: 0, session: 0 });
    expect(groups.map((g) => g.label)).toEqual(["Base", "Build"]);
    expect(groups[0]?.rows.map((r) => [r.title, r.level, r.state])).toEqual([
      ["Week 1", "top", "open"],
      ["Push and planche", "inner", "current"],
      ["Week 2", "top", "rest"],
    ]);
  });

  it("an item's row: its title, facts, levels and faults", () => {
    const b = LAYOUT.weeks[0]?.sessions[0]?.blocks[1];
    if (!b) throw new Error("no block");
    const levels = itemRow(b.items[0] as never, NAMES);
    expect(levels).toMatchObject({ label: "B1", title: "Dip", tag: "2 levels" });
    expect(levels.under.map((u) => [u.label, u.title, u.facts])).toEqual([
      ["L1", "Ring support hold", "3 × 20 s hold · rest 1:00"],
      ["L2", "Ring dip", "3 × 6–8"],
    ]);
    expect(itemRow(b.items[1] as never, NAMES, ["At least 1"])).toMatchObject({
      facts: "No sets",
      tone: "check",
    });
    expect(itemRow(b.items[2] as never, NAMES)).toMatchObject({
      facts: "Not in the exercise bank",
      tone: "check",
    });
  });

  it("to check: the host's faults first, then an exercise not in the bank once across its weeks", () => {
    const checks = toCheckOf(
      LAYOUT,
      NAMES,
      new Map([["weeks.0.sessions.0.blocks.1.items.1.exercises.0.sets", "At least 1"]]),
    );
    expect(checks.map((c) => [c.where, c.problem, c.action])).toEqual([
      ["Week 1, Mon B2", "Pike compression lift has no sets", "Add sets"],
      [
        "Weeks 1 to 3, Mon B3",
        "“Ring support turn out” is not in the exercise bank",
        "Choose an exercise",
      ],
    ]);
    // Until the bank is read, nothing is said to be missing from it.
    expect(toCheckOf(LAYOUT, null, new Map())).toEqual([]);
  });

  it("other weeks: where the item is the same, and copying it on", () => {
    const other = otherWeeksOf(LAYOUT, A1);
    expect(other.same).toEqual([1]);
    expect(other.later).toEqual([1, 2]);
    const copied = e.copyItemToWeeks(LAYOUT, A1, [2]);
    expect(copied.weeks[2]?.sessions[0]?.blocks[0]?.items[0]).toEqual(
      LAYOUT.weeks[0]?.sessions[0]?.blocks[0]?.items[0],
    );
  });

  it("duplicating an item puts its copy after it, with the next label", () => {
    const next = e.duplicateItem(LAYOUT, A1);
    expect(next.weeks[0]?.sessions[0]?.blocks[0]?.items.map((i) => i.label)).toEqual(["A1", "A2"]);
  });

  it("the weeks side by side: a cell changed where its load moves", () => {
    const grid = weeksGrid(LAYOUT, 0, NAMES);
    expect(grid.phases.map((p) => [p.label, p.weeks])).toEqual([
      ["Base", 2],
      ["Build", 1],
    ]);
    const a1 = grid.rows.find((r) => r.label === "A1");
    expect(a1?.cells.map((c) => c.state)).toEqual(["changed", "same", "changed"]);
  });

  it("the changes since the published version", () => {
    const after = e.duplicateItem(LAYOUT, A1);
    expect(layoutChanges(LAYOUT, after, NAMES).map((c) => [c.where, c.what])).toEqual([
      ["Week 1, Mon A2", "Overhead press added"],
    ]);
  });
});

describe("assigning, the status and the state", () => {
  it("start days: Mondays for classes, every day for a client; the last day", () => {
    const mondays = startDays("2026-12-09", true);
    expect(mondays).toHaveLength(8);
    expect(mondays[0]?.value).toBe("2026-12-14");
    expect(startDays("2026-12-09", false)[0]?.value).toBe("2026-12-09");
    expect(endDay("2026-12-14", 3)).toBe("2027-01-03");
  });

  it("the status line", () => {
    expect(statusWords({ state: "saved", savedAt: "2:08 pm", version: null, changed: true })).toBe(
      "Draft · saved 2:08 pm",
    );
    expect(statusWords({ state: "saved", savedAt: null, version: 2, changed: false })).toBe(
      "Published · version 2",
    );
    expect(
      statusWords({ state: "refused", savedAt: "2:08 pm", version: null, changed: true }),
    ).toBe("Not saved · last saved 2:08 pm");
  });

  it("one design state at a time, a sheet first", () => {
    const base = {
      sheet: null,
      toCheckOpen: false,
      empty: false,
      untitled: false,
      publishedUnchanged: false,
      notSaved: false,
      checks: 0,
    };
    expect(builderState({ ...base, sheet: "assign", notSaved: true })).toBe("assign");
    expect(builderState({ ...base, empty: true, untitled: true })).toBe("newProgram");
    expect(builderState({ ...base, publishedUnchanged: true })).toBe("published");
    expect(builderState({ ...base, notSaved: true })).toBe("notSaved");
    expect(builderState(base)).toBe("nothingToCheck");
    // The list of what is still to check opens only while there is something in it.
    expect(builderState({ ...base, checks: 2, toCheckOpen: true })).toBe("toCheck");
    expect(builderState({ ...base, toCheckOpen: true })).toBe("nothingToCheck");
    expect(builderState({ ...base, checks: 2 })).toBeNull();
  });
});

describe("an exercise's set table", () => {
  it("shows only the columns its sets use, and those asked for", () => {
    const press = times(4, reps(5, { percent: 60, tempo: "31X1", rest: 120 }));
    expect(setColumns(press).map((c) => [c.key, c.label])).toEqual([
      ["reps", "Reps"],
      ["percent", "Load, % of 1RM"],
      ["tempo", "Tempo"],
      ["rest", "Rest"],
    ]);
    expect(setColumns(times(5, hold(8, { rest: 120 }))).map((c) => c.key)).toEqual([
      "hold",
      "rest",
    ]);
    // A column the coach asked for shows before it has a value; a hold never has a tempo.
    expect(setColumns([hold(30)], ["load", "tempo"]).map((c) => c.key)).toEqual(["hold", "load"]);
    // Kilograms beside a percentage: the percentage is no longer the only load.
    expect(setColumns([reps(5, { percent: 70, load: 20 })]).map((c) => c.label)).toEqual([
      "Reps",
      "% of 1RM",
      "Load",
    ]);
    expect(setColumns([reps(5, { percent: 70 })], [], true)[1]?.label).toBe("% 1RM");
    expect(columnsToAdd([reps(5)], ["reps"]).map((c) => c.label)).toEqual([
      "Add load",
      "Add % of 1RM",
      "Add tempo",
      "Add rest",
    ]);
  });

  it("a cell's words: times as a clock, a load with its unit", () => {
    const set = reps(6, { repsMax: 8, percent: 62.5, load: 10, tempo: "30X1", rest: 90 });
    expect(
      (["reps", "percent", "load", "tempo", "rest"] as const).map((c) => columnValue(set, c)),
    ).toEqual(["6–8", "62.5%", "10 kg", "30X1", "1:30"]);
    expect(columnValue(hold(8), "hold")).toBe("0:08");
    expect(columnValue(hold(8), "rest")).toBe("");
  });

  it("reads what is typed in a column", () => {
    expect(readColumn("hold", "0:20")).toEqual({ ok: true, values: { seconds: 20 } });
    expect(readColumn("percent", "72.5%")).toEqual({ ok: true, values: { percent: 72.5 } });
    expect(readColumn("percent", "")).toEqual({ ok: true, values: { percent: undefined } });
    expect(readColumn("percent", "20").ok).toBe(false);
    expect(readColumn("load", "12.5 kg")).toEqual({ ok: true, values: { load: 12.5 } });
    expect(readColumn("reps", "lots").ok).toBe(false);
  });
});

describe("copying to other weeks", () => {
  const PRESS: Layout = {
    weeks: [0, 1, 2, 3].map((w) => ({
      label: w < 3 ? "Base" : "Ease off",
      sessions: [
        {
          name: "Push",
          day: 1,
          blocks:
            w === 0
              ? [
                  {
                    label: "A",
                    items: [
                      {
                        kind: "all" as const,
                        label: "A1",
                        exercises: [
                          {
                            exercise: "ohp",
                            sets: [60, 65, 70, 70].map((percent) => reps(5, { percent })),
                          },
                        ],
                      },
                    ],
                  },
                ]
              : [],
        },
      ],
    })),
  };

  it("the rules an item may be copied with follow the numbers its sets have", () => {
    const item = PRESS.weeks[0]?.sessions[0]?.blocks[0]?.items[0];
    if (!item) throw new Error("no item");
    expect(copyRulesOf(item).map((r) => [r.id, r.label, r.aWeek])).toEqual([
      ["same", "The same", "The same every week"],
      ["percent", "Add 2.5% of 1RM", "Add 2.5% of 1RM a week"],
      ["reps", "Add 1 rep", "Add 1 rep a week"],
    ]);
    const next = progressed(item, { kind: "percent", step: 2.5 }, 2);
    expect(previewLine(next.kind === "all" ? (next.exercises[0]?.sets ?? []) : [])).toBe(
      "5 at 65%, 70%, 75%, 75%",
    );
    expect(previewLine(times(3, hold(20)))).toBe("3 × 0:20");
  });

  it("a copy moves on by the rule for each week between, and never past what a set may hold", () => {
    const copied = e.copyItemToWeeks(PRESS, A1, [1, 3], { kind: "percent", step: 2.5 });
    const percents = (w: number) =>
      copied.weeks[w]?.sessions[0]?.blocks[0]?.items[0]?.kind === "all"
        ? (
            copied.weeks[w]?.sessions[0]?.blocks[0]?.items[0] as {
              exercises: { sets: SetTarget[] }[];
            }
          ).exercises[0]?.sets.map((set) => set.percent)
        : null;
    expect(percents(1)).toEqual([62.5, 67.5, 72.5, 72.5]);
    expect(percents(3)).toEqual([67.5, 72.5, 77.5, 77.5]);
    // Week 3 was not chosen: nothing goes there.
    expect(copied.weeks[2]?.sessions[0]?.blocks).toEqual([]);
    const far = progressed(
      {
        kind: "all",
        label: "A1",
        exercises: [{ exercise: "ohp", sets: [reps(5, { percent: 105 })] }],
      },
      { kind: "percent", step: 2.5 },
      8,
    );
    expect(far.kind === "all" && far.exercises[0]?.sets[0]?.percent).toBe(110);
  });

  it("a session goes in place of the one on its day; a week's sessions in place of another's", () => {
    const other = e.setSession(PRESS, { week: 2, session: 0 }, { day: 3, name: "Pull" });
    const copied = e.copySessionToWeeks(other, { week: 0, session: 0 }, [1, 2]);
    expect(copied.weeks[1]?.sessions.map((s) => [s.day, s.blocks.length])).toEqual([[1, 1]]);
    // Week 3 had nothing on Monday: the session is added beside its Wednesday.
    expect(copied.weeks[2]?.sessions.map((s) => [s.day, s.name])).toEqual([
      [1, "Push"],
      [3, "Pull"],
    ]);
    const weeks = e.copyWeekToWeeks(other, 0, [2, 3]);
    expect(weeks.weeks[2]?.sessions.map((s) => s.name)).toEqual(["Push"]);
    // A week keeps its own phase.
    expect(weeks.weeks[3]?.label).toBe("Ease off");
    expect(weeks.weeks[3]?.sessions[0]?.blocks).toHaveLength(1);
  });

  it("the weeks a copy may go to, in their phases", () => {
    expect(
      weeksByPhase(PRESS, [1, 2, 3]).map((g) => [g.phase, g.weeks.map((w) => w.label)]),
    ).toEqual([
      ["Base", ["2", "3"]],
      ["Ease off", ["4"]],
    ]);
  });
});

describe("moving, adding and taking out", () => {
  it("an item moved is named again in order, and a block goes with its last item", () => {
    const moved = e.placeItem(
      LAYOUT,
      { week: 0, session: 0, block: 1, item: 2 },
      { block: 1, item: 0 },
    );
    expect(moved.weeks[0]?.sessions[0]?.blocks[1]?.items.map((i) => i.label)).toEqual([
      "B1",
      "B2",
      "B3",
    ]);
    expect(moved.weeks[0]?.sessions[0]?.blocks[1]?.items[0]?.kind).toBe("all");
    // Into another block: both are named again, and the block left empty goes.
    const over = e.placeItem(LAYOUT, A1, { block: 1, item: 0 });
    expect(over.weeks[0]?.sessions[0]?.blocks.map((b) => b.items.map((i) => i.label))).toEqual([
      ["B1", "B2", "B3", "B4"],
    ]);
    const taken = e.takeItem(LAYOUT, A1);
    expect(taken.weeks[0]?.sessions[0]?.blocks.map((b) => b.label)).toEqual(["B"]);
  });

  it("a new block starts with its first exercise, so it is never empty", () => {
    const next = e.addBlockWithItem(LAYOUT, { week: 0, session: 0 }, "rdip", "reps");
    const block = next.weeks[0]?.sessions[0]?.blocks[2];
    expect([block?.label, block?.items.map((i) => i.label)]).toEqual(["C", ["C1"]]);
  });

  it("the weeks' cells: a percentage under the sets, and what a draft still needs", () => {
    const grid = weeksGrid(
      {
        weeks: [
          {
            sessions: [
              {
                name: "Push",
                day: 1,
                blocks: [
                  {
                    label: "A",
                    items: [
                      {
                        kind: "all",
                        label: "A1",
                        exercises: [
                          {
                            exercise: "ohp",
                            sets: [60, 65, 70, 70].map((percent) => reps(5, { percent })),
                          },
                        ],
                      },
                    ],
                  },
                  {
                    label: "B",
                    rounds: 3,
                    items: [
                      {
                        kind: "all",
                        label: "B1",
                        exercises: [{ exercise: "rsh", sets: [hold(30)] }],
                      },
                      { kind: "all", label: "B2", exercises: [{ exercise: "pike", sets: [] }] },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
      0,
      NAMES,
    );
    expect(grid.rows.map((r) => [r.label, r.cells[0]?.value, r.cells[0]?.second])).toEqual([
      ["A1", "4 × 5", "60–70%"],
      ["B1", "0:30", undefined],
      ["B2", "Add the sets", undefined],
    ]);
  });
});

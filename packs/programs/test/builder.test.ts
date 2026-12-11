// The builder's reading of a layout (client/builder.ts): what the designed builder's views are
// given, as words and rows, and which of the design's states it is in.
import { describe, expect, it } from "vitest";
import {
  type BankNames,
  builderState,
  contentsOf,
  layoutEdits as e,
  endDay,
  itemRow,
  layoutChanges,
  otherWeeksOf,
  readCell,
  restText,
  setCells,
  setFacts,
  startDays,
  statusWords,
  toCheckOf,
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
      phone: false,
      itemOpen: false,
      empty: false,
      untitled: false,
      publishedUnchanged: false,
      notSaved: false,
      checks: 0,
    };
    expect(builderState({ ...base, sheet: "assign", notSaved: true })).toBe("assign");
    expect(builderState({ ...base, phone: true, itemOpen: true })).toBe("selected");
    expect(builderState({ ...base, empty: true, untitled: true })).toBe("newProgram");
    expect(builderState({ ...base, publishedUnchanged: true })).toBe("published");
    expect(builderState({ ...base, notSaved: true })).toBe("notSaved");
    expect(builderState(base)).toBe("nothingToCheck");
    expect(builderState({ ...base, checks: 2, itemOpen: true })).toBe("selected");
    expect(builderState({ ...base, checks: 2 })).toBeNull();
  });
});

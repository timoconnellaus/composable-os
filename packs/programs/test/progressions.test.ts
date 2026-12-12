// A program item that names a progression (stage 93 step 2, ADR 1270 as amended): kept in the
// layout with its range of levels and each level's sets, saved and read back as data, and made
// each person's own level when read. The real host is apps/runner/test/programs-progressions.test.ts.
import { validateDocument } from "@composable-os/sdk";
import { createTestHost } from "@composable-os/sdk/testing";
import { describe, expect, it } from "vitest";
import { layoutEdits } from "../client/index.ts";
import programs from "../index.ts";
import {
  LAYOUT_SCHEMA,
  type Layout,
  PROGRESSION_LEVELS_SCHEMA,
  type ProgressionItem,
  type ProgressionShape,
  progressionEntry,
  progressionsIn,
  resolveProgressions,
  type Session,
} from "../layout.ts";
import { dataOf, layoutOf, type ProgramData } from "../program-data.ts";

const bank = [
  { id: "ex_tuck", name: "Tuck lever", measure: "hold", theme: null, level: null },
  { id: "ex_adv", name: "Advanced tuck lever", measure: "hold", theme: null, level: null },
  { id: "ex_full", name: "Full lever", measure: "hold", theme: null, level: null },
  { id: "ex_row", name: "Ring rows", measure: "reps", theme: null, level: null },
];
const progressions = [{ id: "prg_lever", name: "Front lever" }];
const shapes = new Map<string, ProgressionShape>([
  [
    "prg_lever",
    {
      id: "prg_lever",
      name: "Front lever",
      levels: [{ exercise: "ex_tuck" }, { exercise: "ex_adv" }, { exercise: "ex_full" }],
    },
  ],
]);

const item: ProgressionItem = {
  kind: "progression",
  label: "A1",
  progression: "prg_lever",
  from: 1,
  to: 2,
  levels: [
    { level: 1, sets: [{ kind: "hold", seconds: 20 }] },
    { level: 2, sets: [{ kind: "hold", seconds: 10 }], rx: "Hips level" },
  ],
} as ProgressionItem;

const session = (): Session =>
  ({
    name: "Levers",
    day: 1,
    blocks: [{ label: "A", items: [item] }],
  }) as unknown as Session;

const data = (progression: Record<string, unknown>): ProgramData =>
  ({
    title: "Levers",
    kind: "class",
    weeks: [
      {
        sessions: [
          {
            name: "Levers",
            day: 1,
            blocks: [{ label: "A", items: [{ label: "A1", progression }] }],
          },
        ],
      },
    ],
  }) as unknown as ProgramData;

describe("a progression item", () => {
  it("is kept in the layout, and a progression's levels are a document of their own", () => {
    const layout = { weeks: [{ sessions: [session()] }] } as unknown as Layout;
    expect(validateDocument(LAYOUT_SCHEMA, layout)).toMatchObject({ ok: true });
    expect(
      validateDocument(PROGRESSION_LEVELS_SCHEMA, {
        levels: [{ exercise: "ex_tuck", moveOn: "3 x 10 s" }, { exercise: "ex_adv" }],
      }),
    ).toMatchObject({ ok: true });
    expect(
      validateDocument(PROGRESSION_LEVELS_SCHEMA, { levels: [{ exercise: "ex_tuck" }] }).ok,
    ).toBe(false);
    expect(progressionsIn(session())).toEqual(["prg_lever"]);
  });

  it("takes a level's own sets, else the nearest below", () => {
    expect(progressionEntry(item, 2).sets).toEqual([{ kind: "hold", seconds: 10 }]);
    expect(progressionEntry(item, 3).sets).toEqual([{ kind: "hold", seconds: 10 }]);
    expect(progressionEntry(item, 1).sets).toEqual([{ kind: "hold", seconds: 20 }]);
  });

  it("is each person's own level when read for them, and every level in range for no one", () => {
    const mine = resolveProgressions(session(), shapes, () => 2);
    expect(mine.blocks[0]?.items[0]).toMatchObject({
      kind: "all",
      label: "A1",
      name: "Front lever",
      exercises: [{ exercise: "ex_adv", sets: [{ kind: "hold", seconds: 10 }], rx: "Hips level" }],
      progression: { id: "prg_lever", level: 2, levelSet: true, outOfRange: false },
    });
    // No level set: the range's first.
    const none = resolveProgressions(session(), shapes, () => null);
    expect(none.blocks[0]?.items[0]).toMatchObject({
      exercises: [{ exercise: "ex_tuck" }],
      progression: { level: 1, levelSet: false },
    });
    // Beyond the range: their own level still, marked as outside it.
    const above = resolveProgressions(session(), shapes, () => 3);
    expect(above.blocks[0]?.items[0]).toMatchObject({
      exercises: [{ exercise: "ex_full" }],
      progression: { level: 3, outOfRange: true },
    });
    const coach = resolveProgressions(session(), shapes, null);
    const levels = coach.blocks[0]?.items[0];
    if (levels?.kind !== "levels") throw new Error("a coach reads every level");
    expect(levels.levels.map((l) => l.level)).toEqual([1, 2]);
    // A progression the host no longer has leaves the item out.
    expect(resolveProgressions(session(), new Map(), () => 1).blocks[0]?.items).toEqual([]);
  });
});

describe("a progression item as data", () => {
  it("names its progression by name, and reads back as it was saved", () => {
    const given = {
      progression: "front LEVER",
      from: 1,
      to: 2,
      levels: [
        { level: 1, sets: [{ kind: "hold", seconds: 20 }] },
        { level: 2, sets: [{ kind: "hold", seconds: 10 }] },
      ],
    };
    const { layout, problems } = layoutOf(data(given), bank, progressions);
    expect(problems).toEqual([]);
    const saved = layout.weeks[0]?.sessions[0]?.blocks[0]?.items[0];
    expect(saved).toMatchObject({ kind: "progression", progression: "prg_lever", from: 1, to: 2 });
    const back = dataOf({ title: "Levers", kind: "class" }, layout);
    expect(back.weeks[0]?.sessions[0]?.blocks[0]?.items[0]).toMatchObject({
      label: "A1",
      progression: { progression: "prg_lever", from: 1, to: 2, levels: given.levels },
    });
  });

  it("refuses a progression the host does not have, and a range the wrong way round", () => {
    const missing = layoutOf(
      data({ progression: "Planche", from: 1, to: 2, levels: [] }),
      bank,
      progressions,
    );
    expect(JSON.stringify(missing.problems)).toContain("Planche");
    const backwards = layoutOf(
      data({ progression: "prg_lever", from: 3, to: 1, levels: [] }),
      bank,
      progressions,
    );
    expect(backwards.problems.length).toBeGreaterThan(0);
  });
});

describe("the builder's edits of a progression item", () => {
  const at = { week: 0, session: 0, block: 0 };
  const empty = (): Layout =>
    ({
      weeks: [{ sessions: [{ name: "Levers", day: 1, blocks: [{ label: "A", items: [] }] }] }],
    }) as unknown as Layout;

  it("adds one over every level, narrows its range, and gives a level its own sets", () => {
    let layout = layoutEdits.addProgressionItem(empty(), at, "prg_lever", 3, { measure: "hold" });
    const item = () => layout.weeks[0]?.sessions[0]?.blocks[0]?.items[0] as ProgressionItem;
    expect(item()).toMatchObject({ kind: "progression", label: "A1", from: 1, to: 3 });
    expect(item().levels.map((l) => l.level)).toEqual([1, 2, 3]);
    expect(validateDocument(LAYOUT_SCHEMA, layout)).toMatchObject({ ok: true });
    layout = layoutEdits.setProgressionRange(layout, { ...at, item: 0 }, 3, 2);
    expect([item().from, item().to]).toEqual([2, 3]);
    layout = layoutEdits.removeProgressionLevel(layout, { ...at, item: 0, level: 1 });
    expect(item().levels.map((l) => l.level)).toEqual([1, 3]);
    layout = layoutEdits.addProgressionLevel(layout, { ...at, item: 0 }, 2);
    expect(item().levels.map((l) => l.level)).toEqual([1, 2, 3]);
    // A level's sets are changed as any exercise's are.
    layout = layoutEdits.addSet(layout, { ...at, item: 0, level: 1 });
    expect(item().levels[1]?.sets.length).toBe((item().levels[0]?.sets.length ?? 0) + 1);
  });
});

describe("the level operations on the SDK's test host", () => {
  const STAFF = { kind: "staff", userId: "usr_coach", name: "Coach Sam" } as const;
  const host = () =>
    createTestHost(programs, {
      validate: { knownObjects: ["bookings.classtype"] },
      records: {
        "programs.exercise": bank.map((e) => ({ id: e.id, name: e.name, measure: e.measure })),
        "programs.program": [
          { id: "prg_class", title: "Levers", kind: "class", layout: { weeks: [] } },
        ],
      },
    });

  it("progressionWrite makes a progression from bank names, and refuses one the bank lacks", async () => {
    const h = host();
    const made = await h.runTool<{ progressionId: string; outcome: string }>(
      "progressionWrite",
      { name: "Front lever", levels: [{ exercise: "tuck lever" }, { exercise: "ex_full" }] },
      { caller: STAFF },
    );
    expect(made.outcome).toBe("made");
    expect(h.records.get("programs.progression")?.get(made.progressionId)).toMatchObject({
      name: "Front lever",
      ladder: { levels: [{ exercise: "ex_tuck" }, { exercise: "ex_full" }] },
    });
    await expect(
      h.runTool(
        "progressionWrite",
        { name: "Planche", levels: [{ exercise: "Tuck planche" }, { exercise: "ex_full" }] },
        { caller: STAFF },
      ),
    ).rejects.toThrow(/Tuck planche/);
  });

  it("levelSet sets a level and levelMove moves it one, each leaving a move; levelCounts reads none", async () => {
    const h = host();
    const { progressionId } = await h.runTool<{ progressionId: string }>(
      "progressionWrite",
      {
        name: "Front lever",
        levels: [{ exercise: "ex_tuck" }, { exercise: "ex_adv" }, { exercise: "ex_full" }],
      },
      { caller: STAFF },
    );
    const set = await h.runTool<{ level: number; exerciseId: string }>(
      "levelSet",
      { personId: "per_a", progressionId, level: 2 },
      { caller: STAFF },
    );
    expect(set).toMatchObject({ level: 2, exerciseId: "ex_adv" });
    const up = await h.runTool<{ level: number }>(
      "levelMove",
      { personId: "per_a", progressionId, direction: "up" },
      { caller: STAFF },
    );
    expect(up.level).toBe(3);
    await expect(
      h.runTool(
        "levelMove",
        { personId: "per_a", progressionId, direction: "up" },
        { caller: STAFF },
      ),
    ).rejects.toThrow(/last level/);
    const moves = [...(h.records.get("programs.move")?.values() ?? [])];
    expect(moves.map((m) => [m.from, m.to, m.reason])).toEqual([
      [null, 2, "set"],
      [2, 3, "up"],
    ]);
    const counts = await h.runTool<{ kind: string; counts: { people: number }[] }>(
      "levelCounts",
      { programId: "prg_class", progressionId },
      { caller: STAFF },
    );
    expect(counts.kind).toBe("class");
    expect(counts.counts.map((c) => c.people)).toEqual([0, 0, 0]);
  });
});

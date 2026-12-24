// The Stock pack against the SDK's test host (stage 105 step 2): the manifest passes the contract,
// and each rule a tool holds is held: one stocktake not finished for a place, a count kept once
// and the later of two kept, a part used after it was counted ending right, parts nobody counted
// left alone, a finish undone, and a place's holder reaching only their place.
//
// What a place holds is the host's, so it is faked here: `held` is the level of each part at each
// place and `ledger` its movements, as `stock.levels` and `stock.movements` answer them. That
// finishing sets the place (the count lines' `stockMoves`) is the host's too and is tested against
// the real host in packages/core/test/stock-moves.test.ts; here a finish is followed by `apply`,
// which sets the fake levels to each line's `final` as the host would.
import { createTestHost, type TestHost } from "@composable-os/sdk/testing";
import { beforeEach, describe, expect, it } from "vitest";
import stock from "../index.ts";
import {
  LINE,
  PART,
  PLACE,
  PUT_BACK_MINUTES,
  PUTBACK,
  STOCKTAKE,
  UNDO_MINUTES,
  USED,
} from "../tools.ts";

const SAM = { kind: "staff", userId: "usr_sam", name: "Sam" } as const;
const KIM = { kind: "staff", userId: "usr_kim", name: "Kim" } as const;

const WAREHOUSE = "rec_warehouse";
const VAN = "rec_van";
const HOSE = "rec_hose";
const TAPE = "rec_tape";
const TRAP = "rec_trap";

let host: TestHost;
let held: Map<string, number>;
let ledger: { id: string; place: string; part: string; quantity: number; at: string }[];

const key = (place: string, part: string) => `${place}|${part}`;
const level = (place: string, part: string) => held.get(key(place, part)) ?? 0;
/** A movement at a place, as a sale, a correction or a part taken off a van would write it. */
function move(place: string, part: string, quantity: number, at = new Date().toISOString()) {
  held.set(key(place, part), level(place, part) + quantity);
  ledger.unshift({ id: `mov_${ledger.length + 1}`, place, part, quantity, at });
}
/** What the host does as a stocktake is finished: each line sets its part at the place. */
function apply(stocktakeId: string) {
  const take = host.records.get(STOCKTAKE)?.get(stocktakeId);
  for (const line of host.records.get(LINE)?.values() ?? []) {
    if (line.stocktake !== stocktakeId) continue;
    const place = String(take?.place);
    const part = String(line.part);
    const by = Number(line.final) - level(place, part);
    if (by !== 0) move(place, part, by);
  }
}

beforeEach(() => {
  held = new Map();
  ledger = [];
  host = createTestHost(stock, {
    records: {
      [PLACE]: [
        { id: WAREHOUSE, name: "Warehouse", kind: "warehouse", inUse: true },
        { id: VAN, name: "Van 2", kind: "vehicle", inUse: true },
      ],
      [PART]: [
        { id: HOSE, name: "Flexi hose 450 mm", code: "FH450", unit: null },
        { id: TAPE, name: "PTFE tape", code: "PT12", unit: "Rolls" },
        { id: TRAP, name: "PVC trap 50 mm", code: null, unit: null },
      ],
      "stockkeeping.holder": [{ id: "rec_h1", name: "Kim", place: VAN, staff: KIM.userId }],
    },
    operations: {
      "stock.levels": (input) => {
        const ids = input.ids as string[] | undefined;
        const items = [...held.entries()]
          .map(([k, onHand]) => ({ place: k.split("|")[0], id: k.split("|")[1] as string, onHand }))
          .filter((row) => row.place === input.place && row.onHand !== 0)
          .filter((row) => !ids || ids.includes(row.id))
          .map(({ id, onHand }) => ({ id, onHand }));
        return { object: PART, place: input.place, items, nextCursor: null };
      },
      "stock.movements": (input) => ({
        object: PART,
        id: input.id,
        items: ledger
          .filter((m) => m.part === input.id && m.place === input.place)
          .map(({ id, quantity, at }) => ({ id, quantity, at })),
        nextCursor: null,
      }),
      "record.count": (input) => {
        const filter = input.filter as { field: string; value: unknown };
        const rows = [...(host.records.get(String(input.object))?.values() ?? [])];
        return { count: rows.filter((row) => row[filter.field] === filter.value).length };
      },
    },
  });
  move(WAREHOUSE, HOSE, 10, "2026-01-01T00:00:00.000Z");
  move(WAREHOUSE, TAPE, 4, "2026-01-01T00:00:00.000Z");
  move(VAN, HOSE, 6, "2026-01-01T00:00:00.000Z");
  move(VAN, TAPE, 2, "2026-01-01T00:00:00.000Z");
});

interface Line {
  id: string;
  partId: string;
  counted: number;
  recorded: number;
  moved: number;
  final: number;
  difference: number;
  countedByName: string | null;
  firstCountedByName: string | null;
}
interface Detail {
  id: string;
  state: string;
  undone: boolean;
  continues: string | null;
  lines: Line[];
  notCounted: { partId: string; onHand: number }[];
  short: number;
  over: number;
  undoUntil: string | null;
  finishedByName: string | null;
}

/** Starts a stocktake, as if ten minutes ago, so a count can be dated a little before now. */
async function start(placeId: string, caller: typeof SAM | typeof KIM = SAM, requestId?: string) {
  const made = await host.runTool<{ stocktakeId: string }>(
    "startStocktake",
    { placeId, ...(requestId ? { requestId } : {}) },
    { caller },
  );
  const take = host.records.get(STOCKTAKE)?.get(made.stocktakeId);
  if (take) take.startedAt = new Date(Date.now() - 600_000).toISOString();
  return made;
}
let counts = 0;
const count = (
  stocktakeId: string,
  partId: string,
  counted: number,
  extra: { countId?: string; countedAt?: string; caller?: typeof SAM | typeof KIM } = {},
) => {
  counts += 1;
  return host.runTool<{ line: Line; kept: string }>(
    "count",
    {
      stocktakeId,
      partId,
      counted,
      countId: extra.countId ?? `count-${counts}-${partId}`,
      ...(extra.countedAt ? { countedAt: extra.countedAt } : {}),
    },
    { caller: extra.caller ?? SAM },
  );
};
const read = (stocktakeId: string) => host.runTool<Detail>("stocktake", { stocktakeId });
const lineFor = (detail: Detail, part: string) => detail.lines.find((l) => l.partId === part);
const refusal = async (call: Promise<unknown>) => {
  try {
    await call;
  } catch (error) {
    const e = error as { code?: string; message: string; details?: Record<string, unknown> };
    return { code: e.code, message: e.message, ...(e.details ?? {}) };
  }
  throw new Error("The call was not refused");
};

describe("the manifest", () => {
  it("passes the contract", () => {
    expect(host.issues).toEqual([]);
  });

  it("opens nothing to a customer or the public", () => {
    for (const [name, tool] of Object.entries(stock.tools ?? {})) {
      expect(tool.audiences ?? ["staff"], name).toEqual(["staff"]);
    }
    for (const [name, object] of Object.entries(stock.objects)) {
      expect("customer" in object, name).toBe(false);
    }
  });

  it("moves a stocktake to finished only through the tools a person approves", () => {
    expect(stock.objects.stocktake?.states?.moves).toEqual([
      {
        from: "counting",
        to: "finished",
        by: ["host"],
        tools: ["finishStocktake", "undoFinish", "startStocktake"],
        final: true,
      },
    ]);
    expect(stock.tools?.startStocktake?.personApproves).toBe(true);
    expect(stock.tools?.finishStocktake?.personApproves).toBe(true);
    expect(stock.tools?.undoFinish?.personApproves).toBe(true);
  });
});

describe("a place's stock", () => {
  it("is each part the place holds, with its own number", async () => {
    const van = await host.runTool<{ parts: { partId: string; onHand: number }[] }>("stockAt", {
      placeId: VAN,
    });
    expect(van.parts.map((p) => [p.partId, p.onHand])).toEqual([
      [HOSE, 6],
      [TAPE, 2],
    ]);
  });

  it("lists the places in use, with the stocktake open at each and the last one finished", async () => {
    host.records.get(PLACE)?.set("rec_old", { id: "rec_old", name: "Old shed", inUse: false });
    const { stocktakeId } = await start(VAN);
    const first = await start(WAREHOUSE);
    await count(first.stocktakeId, HOSE, 10);
    await host.runTool("finishStocktake", { stocktakeId: first.stocktakeId });
    const { places } = await host.runTool<{
      places: { id: string; stocktakeId: string | null; lastFinishedAt: string | null }[];
    }>("places", {});
    expect(places).toMatchObject([
      { id: VAN, name: "Van 2", stocktakeId, lastFinishedAt: null },
      { id: WAREHOUSE, name: "Warehouse", stocktakeId: null },
    ]);
    expect(places[1]?.lastFinishedAt).not.toBeNull();
  });

  it("lists every part with each place's number and the total", async () => {
    const list = await host.runTool<{
      places: { id: string }[];
      parts: { partId: string; total: number; at: { placeId: string; onHand: number }[] }[];
    }>("stockList", {});
    expect(list.places.map((p) => p.id)).toEqual([VAN, WAREHOUSE]);
    expect(list.parts.map((p) => [p.partId, p.total, p.at])).toEqual([
      [
        HOSE,
        16,
        [
          { placeId: VAN, onHand: 6 },
          { placeId: WAREHOUSE, onHand: 10 },
        ],
      ],
      [
        TAPE,
        6,
        [
          { placeId: VAN, onHand: 2 },
          { placeId: WAREHOUSE, onHand: 4 },
        ],
      ],
      [TRAP, 0, []],
    ]);
    const found = await host.runTool<{ parts: { partId: string }[] }>("stockList", {
      search: "PTFE",
    });
    expect(found.parts.map((p) => p.partId)).toEqual([TAPE]);
  });

  it("finds a part the place holds none of by its name", async () => {
    const found = await host.runTool<{ parts: { partId: string; onHand: number }[] }>("stockAt", {
      placeId: VAN,
      search: "PVC",
    });
    expect(found.parts).toMatchObject([{ partId: TRAP, onHand: 0 }]);
  });
});

describe("starting a stocktake", () => {
  it("refuses a second of a place with one not finished, naming who started it", async () => {
    const first = await start(VAN);
    expect(await refusal(start(VAN, KIM))).toMatchObject({
      code: "conflict",
      rule: "stocktake_open",
      stocktakeId: first.stocktakeId,
      startedByName: "Sam",
      message: "A stocktake of this place is not finished: Sam started it",
    });
    // Another place is its own.
    await expect(start(WAREHOUSE, KIM)).resolves.toBeTruthy();
  });

  it("makes one for a start sent twice", async () => {
    const first = await start(VAN, SAM, "start-0001");
    const again = await start(VAN, SAM, "start-0001");
    expect(again.stocktakeId).toBe(first.stocktakeId);
    expect(host.records.get(STOCKTAKE)?.size).toBe(1);
  });

  it("refuses a place no longer in use", async () => {
    host.records.get(PLACE)?.set(VAN, { id: VAN, name: "Van 2", inUse: false });
    expect(await refusal(start(VAN))).toMatchObject({ rule: "place_not_in_use" });
  });
});

describe("counting", () => {
  it("keeps what was counted and what the place held", async () => {
    const { stocktakeId } = await start(VAN);
    const { line, kept } = await count(stocktakeId, HOSE, 5);
    expect(kept).toBe("this");
    expect(line).toMatchObject({ counted: 5, recorded: 6, moved: 0, final: 5, difference: -1 });
    // Nothing moved: counting changes no stock.
    expect(level(VAN, HOSE)).toBe(6);
  });

  it("keeps a count sent twice once", async () => {
    const { stocktakeId } = await start(VAN);
    await count(stocktakeId, HOSE, 5, { countId: "count-aaaa" });
    const again = await count(stocktakeId, HOSE, 5, { countId: "count-aaaa" });
    expect(again.kept).toBe("same");
    expect(host.records.get(LINE)?.size).toBe(1);
  });

  it("keeps the later of two counts of a part, whichever arrived first", async () => {
    const { stocktakeId } = await start(VAN);
    const later = new Date(Date.now() - 60_000).toISOString();
    const earlier = new Date(Date.now() - 120_000).toISOString();
    await count(stocktakeId, HOSE, 4, { countedAt: later, caller: KIM });
    const late = await count(stocktakeId, HOSE, 7, { countedAt: earlier });
    expect(late.kept).toBe("later");
    expect(late.line).toMatchObject({ counted: 4, countedByName: "Kim" });
  });

  it("replaces a count when the part is counted again, keeping both people", async () => {
    const { stocktakeId } = await start(VAN);
    await count(stocktakeId, HOSE, 4, { countedAt: new Date(Date.now() - 60_000).toISOString() });
    const second = await count(stocktakeId, HOSE, 6, { caller: KIM });
    expect(second.line).toMatchObject({
      counted: 6,
      countedByName: "Kim",
      firstCountedByName: "Sam",
    });
    expect(host.records.get(LINE)?.size).toBe(1);
  });

  it("counts a part found at a place that held none", async () => {
    const { stocktakeId } = await start(VAN);
    const { line } = await count(stocktakeId, TRAP, 1);
    expect(line).toMatchObject({ recorded: 0, counted: 1, difference: 1 });
  });

  it("takes a count made before a movement that arrived after it (poor signal)", async () => {
    const { stocktakeId } = await start(VAN);
    const countedAt = new Date(Date.now() - 300_000).toISOString();
    // One was used after the count was entered on the phone and before the phone sent it.
    move(VAN, HOSE, -1, new Date(Date.now() - 60_000).toISOString());
    const { line } = await count(stocktakeId, HOSE, 6, { countedAt });
    expect(line).toMatchObject({ counted: 6, recorded: 6, moved: -1, final: 5, difference: 0 });
  });

  it("never takes a count as older than its stocktake", async () => {
    const { stocktakeId } = await start(VAN);
    // The opening stock is a movement of years ago: a count dated before it must not read it
    // as "moved since".
    const { line } = await count(stocktakeId, HOSE, 5, { countedAt: "2000-01-01T00:00:00.000Z" });
    expect(line).toMatchObject({ counted: 5, recorded: 6, moved: 0, final: 5 });
  });

  it("refuses whole units below nothing, and a part that does not exist", async () => {
    const { stocktakeId } = await start(VAN);
    await expect(count(stocktakeId, HOSE, -1)).rejects.toThrow();
    await expect(count(stocktakeId, HOSE, 1.5)).rejects.toThrow();
    expect(await refusal(count(stocktakeId, "rec_nothing", 1))).toMatchObject({
      code: "not_found",
    });
  });
});

describe("a stocktake's differences", () => {
  it("lists what is short, what is over and what nobody counted", async () => {
    const { stocktakeId } = await start(VAN);
    await count(stocktakeId, HOSE, 5);
    await count(stocktakeId, TRAP, 1);
    const detail = await read(stocktakeId);
    expect(detail).toMatchObject({
      state: "counting",
      short: 1,
      over: 1,
      undoUntil: null,
      partsCounted: 2,
      partsLeft: 1,
      differences: null,
    });
    const list = await host.runTool<{ stocktakes: Record<string, unknown>[] }>("stocktakes", {});
    expect(list.stocktakes).toMatchObject([{ id: stocktakeId, partsCounted: 2, partsLeft: 1 }]);
    expect(detail.notCounted).toMatchObject([{ partId: TAPE, onHand: 2 }]);
  });

  it("follows a part used after it was counted", async () => {
    const { stocktakeId } = await start(VAN);
    await count(stocktakeId, HOSE, 6);
    move(VAN, HOSE, -2);
    expect(lineFor(await read(stocktakeId), HOSE)).toMatchObject({
      counted: 6,
      recorded: 6,
      moved: -2,
      final: 4,
      difference: 0,
    });
  });
});

describe("finishing", () => {
  it("sets each counted part and leaves every other part and place alone", async () => {
    const { stocktakeId } = await start(VAN);
    await count(stocktakeId, HOSE, 5);
    await count(stocktakeId, TRAP, 1);
    const done = await host.runTool<Detail>("finishStocktake", { stocktakeId });
    apply(stocktakeId);
    expect(done).toMatchObject({
      state: "finished",
      finishedByName: "Admin",
      short: 1,
      over: 1,
      partsCounted: 2,
      partsLeft: null,
      differences: 2,
    });
    expect(done.undoUntil).not.toBeNull();
    expect([level(VAN, HOSE), level(VAN, TRAP), level(VAN, TAPE)]).toEqual([5, 1, 2]);
    expect([level(WAREHOUSE, HOSE), level(WAREHOUSE, TAPE)]).toEqual([10, 4]);
  });

  it("ends a part used after it was counted at the right number", async () => {
    const { stocktakeId } = await start(VAN);
    // Counted 5 where 6 were recorded: one short. Then two are used on a job.
    await count(stocktakeId, HOSE, 5);
    move(VAN, HOSE, -2);
    const done = await host.runTool<Detail>("finishStocktake", { stocktakeId });
    expect(lineFor(done, HOSE)).toMatchObject({ counted: 5, moved: -2, final: 3, difference: -1 });
    apply(stocktakeId);
    expect(level(VAN, HOSE)).toBe(3);
  });

  it("is refused with nothing counted, and twice", async () => {
    const { stocktakeId } = await start(VAN);
    expect(await refusal(host.runTool("finishStocktake", { stocktakeId }))).toMatchObject({
      rule: "nothing_counted",
    });
    await count(stocktakeId, HOSE, 6);
    await host.runTool("finishStocktake", { stocktakeId });
    expect(await refusal(host.runTool("finishStocktake", { stocktakeId }))).toMatchObject({
      rule: "stocktake_finished",
    });
  });

  it("keeps no count sent after it", async () => {
    const { stocktakeId } = await start(VAN);
    await count(stocktakeId, HOSE, 6);
    await host.runTool("finishStocktake", { stocktakeId });
    expect(await refusal(count(stocktakeId, TAPE, 2))).toMatchObject({
      rule: "stocktake_finished",
      message: "This stocktake is finished: the count was not kept",
    });
  });

  it("lets the place be counted again afterwards", async () => {
    const { stocktakeId } = await start(VAN);
    await count(stocktakeId, HOSE, 6);
    await host.runTool("finishStocktake", { stocktakeId });
    await expect(start(VAN)).resolves.toBeTruthy();
  });
});

describe("undoing a finish", () => {
  async function finished() {
    const { stocktakeId } = await start(VAN);
    await count(stocktakeId, HOSE, 5);
    await count(stocktakeId, TRAP, 1);
    await count(stocktakeId, TAPE, 2);
    await host.runTool("finishStocktake", { stocktakeId });
    apply(stocktakeId);
    return stocktakeId;
  }

  it("puts the place back and carries the counts on in a new stocktake", async () => {
    const stocktakeId = await finished();
    expect([level(VAN, HOSE), level(VAN, TRAP)]).toEqual([5, 1]);
    const { stocktakeId: next } = await host.runTool<{ stocktakeId: string }>("undoFinish", {
      stocktakeId,
    });
    const undo = [...(host.records.get(STOCKTAKE)?.values() ?? [])].find(
      (t) => t.undoes === stocktakeId,
    );
    expect(undo).toMatchObject({ state: "finished", place: VAN });
    apply(String(undo?.id));
    expect([level(VAN, HOSE), level(VAN, TRAP), level(VAN, TAPE)]).toEqual([6, 0, 2]);

    expect(await read(stocktakeId)).toMatchObject({ undone: true, undoUntil: null });
    const carried = await read(next);
    expect(carried).toMatchObject({ state: "counting", continues: stocktakeId, short: 1, over: 1 });
    expect(carried.lines.map((l) => [l.partId, l.counted, l.recorded, l.final])).toEqual(
      expect.arrayContaining([
        [HOSE, 5, 6, 5],
        [TRAP, 1, 0, 1],
        [TAPE, 2, 2, 2],
      ]),
    );
    // The list shows the two a person made, never the one that put the place back.
    const list = await host.runTool<{ stocktakes: { id: string; undone: boolean }[] }>(
      "stocktakes",
      { placeId: VAN },
    );
    expect(list.stocktakes.map((t) => [t.id, t.undone]).sort()).toEqual(
      [
        [stocktakeId, true],
        [next, false],
      ].sort(),
    );
  });

  it("is refused twice", async () => {
    const stocktakeId = await finished();
    await host.runTool("undoFinish", { stocktakeId });
    expect(await refusal(host.runTool("undoFinish", { stocktakeId }))).toMatchObject({
      rule: "already_undone",
    });
  });

  it("carries the counts over on the next try when it died after putting the place back", async () => {
    const stocktakeId = await finished();
    const { stocktakeId: next } = await host.runTool<{ stocktakeId: string }>("undoFinish", {
      stocktakeId,
    });
    // As if it had died before the carry-on was made: the place is back, nothing is open.
    host.records.get(STOCKTAKE)?.delete(next);
    const again = await host.runTool<{ stocktakeId: string }>("undoFinish", { stocktakeId });
    const carried = await read(again.stocktakeId);
    expect(carried).toMatchObject({ state: "counting", continues: stocktakeId });
    expect(carried.lines.map((l) => [l.partId, l.counted]).sort()).toEqual(
      [
        [HOSE, 5],
        [TRAP, 1],
        [TAPE, 2],
      ].sort(),
    );
    expect(await refusal(host.runTool("undoFinish", { stocktakeId }))).toMatchObject({
      rule: "already_undone",
    });
  });

  describe("when it died before putting the place back", () => {
    /** The undo's own stocktake, made and never finished. */
    function left(stocktakeId: string, startedAt: string) {
      const id = `rec_left_${stocktakeId}`;
      host.records.get(STOCKTAKE)?.set(id, {
        id,
        name: "Van 2",
        place: VAN,
        state: "counting",
        undoes: stocktakeId,
        startedBy: SAM.userId,
        startedByName: SAM.name,
        startedAt,
      });
      return id;
    }
    const old = () => new Date(Date.now() - 5 * 60_000).toISOString();

    it("shows it nowhere and lets nobody finish or count in it", async () => {
      const dead = left(await finished(), old());
      expect(await host.runTool("myPlaces", {}, { caller: KIM })).toEqual({
        places: [{ id: VAN, name: "Van 2", kind: "vehicle", stocktakeId: null }],
      });
      expect(await refusal(host.runTool("finishStocktake", { stocktakeId: dead }))).toMatchObject({
        rule: "undo_stocktake",
      });
    });

    it("undoes on the next try", async () => {
      const stocktakeId = await finished();
      const dead = left(stocktakeId, old());
      const { stocktakeId: next } = await host.runTool<{ stocktakeId: string }>("undoFinish", {
        stocktakeId,
      });
      expect(host.records.get(STOCKTAKE)?.has(dead)).toBe(false);
      expect(await read(next)).toMatchObject({ state: "counting", continues: stocktakeId });
    });

    it("lets a new stocktake of the place start", async () => {
      const dead = left(await finished(), old());
      await expect(start(VAN, KIM)).resolves.toBeTruthy();
      expect(host.records.get(STOCKTAKE)?.has(dead)).toBe(false);
    });

    it("leaves alone an undo still running", async () => {
      const stocktakeId = await finished();
      left(stocktakeId, new Date().toISOString());
      expect(await refusal(start(VAN, KIM))).toMatchObject({ rule: "undo_running" });
      expect(await refusal(host.runTool("undoFinish", { stocktakeId }))).toMatchObject({
        rule: "undo_running",
      });
    });
  });

  it("is refused after its few minutes", async () => {
    const stocktakeId = await finished();
    const take = host.records.get(STOCKTAKE)?.get(stocktakeId);
    if (take) {
      take.finishedAt = new Date(Date.now() - (UNDO_MINUTES + 1) * 60_000).toISOString();
    }
    expect(await refusal(host.runTool("undoFinish", { stocktakeId }))).toMatchObject({
      rule: "undo_too_late",
    });
    expect((await read(stocktakeId)).undoUntil).toBeNull();
  });

  it("is refused when a part found has been used since", async () => {
    const stocktakeId = await finished();
    move(VAN, TRAP, -1);
    expect(await refusal(host.runTool("undoFinish", { stocktakeId }))).toMatchObject({
      rule: "used_since",
      partId: TRAP,
    });
  });

  it("is refused once another stocktake of the place has started", async () => {
    const stocktakeId = await finished();
    await start(VAN, KIM);
    expect(await refusal(host.runTool("undoFinish", { stocktakeId }))).toMatchObject({
      rule: "stocktake_open",
      startedByName: "Kim",
    });
  });

  it("is not for a stocktake still being counted", async () => {
    const { stocktakeId } = await start(VAN);
    expect(await refusal(host.runTool("undoFinish", { stocktakeId }))).toMatchObject({
      rule: "not_finished",
    });
  });
});

describe("a place's holder", () => {
  it("sees the places they hold and the stocktake open at each", async () => {
    expect(await host.runTool("myPlaces", {}, { caller: SAM })).toEqual({ places: [] });
    const { stocktakeId } = await start(VAN);
    expect(await host.runTool("myPlaces", {}, { caller: KIM })).toEqual({
      places: [{ id: VAN, name: "Van 2", kind: "vehicle", stocktakeId }],
    });
  });

  it("reads their place's stock and no other place's", async () => {
    const mine = await host.runTool<{ parts: unknown[] }>(
      "myStockAt",
      { placeId: VAN },
      { caller: KIM },
    );
    expect(mine.parts).toHaveLength(2);
    expect(
      await refusal(host.runTool("myStockAt", { placeId: WAREHOUSE }, { caller: KIM })),
    ).toMatchObject({ code: "forbidden", message: "You do not hold this place" });
    expect(
      await refusal(host.runTool("myStocktake", { placeId: WAREHOUSE }, { caller: KIM })),
    ).toMatchObject({ code: "forbidden" });
  });

  it("counts in the stocktake of their place, and in no other", async () => {
    const van = await start(VAN);
    const warehouse = await start(WAREHOUSE);
    const mine = (stocktakeId: string) =>
      host.runTool<{ line: Line; kept: string }>(
        "countMine",
        { stocktakeId, partId: HOSE, counted: 6, countId: `mine-${stocktakeId}` },
        { caller: KIM },
      );
    expect((await mine(van.stocktakeId)).line).toMatchObject({ counted: 6, countedByName: "Kim" });
    expect(await refusal(mine(warehouse.stocktakeId))).toMatchObject({ code: "forbidden" });
    const open = await host.runTool<{ stocktake: Detail | null }>(
      "myStocktake",
      { placeId: VAN },
      { caller: KIM },
    );
    expect(open.stocktake?.lines).toHaveLength(1);
  });

  it("has no tool that starts or finishes a stocktake", () => {
    const open = Object.entries(stock.tools ?? {})
      .filter(([, tool]) => tool.anyStaff)
      .map(([name]) => name)
      .sort();
    expect(open).toEqual([
      "countMine",
      "myPlaces",
      "myStockAt",
      "myStocktake",
      "myTransfers",
      "partsToAsk",
    ]);
  });
});

describe("a part used from a place you hold", () => {
  /** What the host does as a use is made or a part put back: the place's stock moves once. */
  const moved = new Set<string>();
  function settle() {
    for (const [object, state, sign] of [
      [USED, "used", -1],
      [PUTBACK, "back", 1],
    ] as const) {
      for (const [recordId, row] of host.records.get(object) ?? []) {
        if (row.state !== state || moved.has(recordId)) continue;
        moved.add(recordId);
        move(String(row.place), String(row.part), sign * Number(row.quantity));
      }
    }
  }
  beforeEach(() => moved.clear());
  const use = async (
    input: { placeId?: string; partId?: string; quantity?: number; requestId?: string } = {},
    caller: typeof SAM | typeof KIM = KIM,
  ) => {
    const out = await host.runTool<{
      useId: string;
      quantity: number;
      onHand: number;
      putBackUntil: string;
    }>(
      "useMine",
      {
        placeId: VAN,
        partId: HOSE,
        quantity: 2,
        usedOn: "12 Example Street",
        requestId: "use-key-0001",
        ...input,
      },
      { caller },
    );
    settle();
    return out;
  };
  const putBack = async (useId: string, caller: typeof SAM | typeof KIM = KIM) => {
    const out = await host.runTool<{ putBackId: string }>("putBackMine", { useId }, { caller });
    settle();
    return out;
  };

  it("takes it off the van once, however often the press is sent", async () => {
    const first = await use();
    expect(level(VAN, HOSE)).toBe(4);
    const again = await use();
    expect(again.useId).toBe(first.useId);
    expect(level(VAN, HOSE)).toBe(4);
    expect(host.records.get(USED)?.get(first.useId)).toMatchObject({
      state: "used",
      quantity: 2,
      usedOn: "12 Example Street",
      usedByName: "Kim",
    });
  });

  it("answers a press sent again with another number as the use that was made", async () => {
    // The answer to "Use 2" was lost, and the press is sent again as 1: two came off the van.
    const first = await use();
    const again = await use({ quantity: 1 });
    expect(again).toMatchObject({ useId: first.useId, quantity: 2, onHand: 4 });
    expect(level(VAN, HOSE)).toBe(4);
    expect(host.records.get(USED)?.get(first.useId)).toMatchObject({ quantity: 2 });
  });

  it("takes the number asked for now when the first try took nothing", async () => {
    // The use was made and the host refused to take it: nothing came off the van.
    const first = await use();
    const row = host.records.get(USED)?.get(first.useId);
    if (row) row.state = "taking";
    moved.delete(first.useId);
    move(VAN, HOSE, 2);
    const again = await use({ quantity: 1 });
    expect(again).toMatchObject({ useId: first.useId, quantity: 1 });
    expect(level(VAN, HOSE)).toBe(5);
    // The time to put it back runs from now, when it came off, not from the first try.
    expect(Date.parse(again.putBackUntil)).toBeGreaterThan(Date.parse(first.putBackUntil) - 1);
    expect(Date.parse(again.putBackUntil) - Date.now()).toBeGreaterThan(
      (PUT_BACK_MINUTES - 1) * 60_000,
    );
    expect(host.records.get(USED)?.get(first.useId)).toMatchObject({ state: "used", quantity: 1 });
    expect(host.records.get(USED)?.size).toBe(1);
  });

  it("refuses a key sent again for another part", async () => {
    await use();
    expect(await refusal(use({ partId: TAPE }))).toMatchObject({ code: "invalid_input" });
    expect(level(VAN, HOSE)).toBe(4);
    expect(host.records.get(USED)?.size).toBe(1);
  });

  it("is refused for more than the van has, saying how many it has", async () => {
    expect(await refusal(use({ quantity: 7 }))).toMatchObject({
      code: "conflict",
      message: "Van 2 has 6 of Flexi hose 450 mm",
      rule: "not_enough",
      onHand: 6,
    });
    expect(level(VAN, HOSE)).toBe(6);
    expect(host.records.get(USED)?.size ?? 0).toBe(0);
  });

  it("is refused for a place the caller does not hold", async () => {
    expect(await refusal(use({ placeId: WAREHOUSE }))).toMatchObject({ code: "forbidden" });
    expect(await refusal(use({}, SAM))).toMatchObject({ code: "forbidden" });
    expect(level(VAN, HOSE)).toBe(6);
  });

  it("puts it back once, and only for the one who used it", async () => {
    const { useId } = await use();
    expect(await refusal(putBack(useId, SAM))).toMatchObject({ code: "forbidden" });
    const back = await putBack(useId);
    expect(level(VAN, HOSE)).toBe(6);
    expect((await putBack(useId)).putBackId).toBe(back.putBackId);
    expect(level(VAN, HOSE)).toBe(6);
    expect(host.records.get(PUTBACK)?.size).toBe(1);
  });

  it("is not put back by someone who no longer holds the van", async () => {
    const { useId } = await use();
    const holders = host.records.get("stockkeeping.holder");
    for (const [holderId, row] of holders ?? []) {
      if (row.place === VAN && row.staff === KIM.userId) holders?.delete(holderId);
    }
    expect(await refusal(putBack(useId))).toMatchObject({ code: "forbidden" });
    expect(level(VAN, HOSE)).toBe(4);
  });

  it("is not put back after the time to undo has gone", async () => {
    const { useId } = await use();
    const row = host.records.get(USED)?.get(useId);
    if (row) row.usedAt = new Date(Date.now() - (PUT_BACK_MINUTES + 1) * 60_000).toISOString();
    expect(await refusal(putBack(useId))).toMatchObject({
      code: "conflict",
      rule: "too_late",
    });
    expect(level(VAN, HOSE)).toBe(4);
  });

  it("moves stock only through tools a person calls with the permission", () => {
    for (const name of ["useMine", "putBackMine"] as const) {
      expect(stock.tools?.[name]).toMatchObject({
        humanOnly: true,
        permission: "stockkeeping:use",
      });
    }
    expect(stock.grantable).toEqual(["stockkeeping:use"]);
  });
});

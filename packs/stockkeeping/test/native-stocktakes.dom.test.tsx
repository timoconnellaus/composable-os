// @vitest-environment happy-dom
// The phone's stocktake screens (stage 105 step 4) pressed as a person presses them, against the
// pack's own tools on the SDK's test host: a van's stocktake started, two parts counted on the
// keypad, the differences read and the stocktake finished. React Native is drawn with plain
// elements (blocks/test/react-native-shim.tsx); what a place holds is faked as in
// stockkeeping.test.ts.
import { createTestHost, type TestHost } from "@composable-os/sdk/testing";
import { act, type ComponentProps, useCallback, useEffect, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { MyStockScreen } from "../blocks/stockkeeping-native-my-stock/my-stock-screen.tsx";
import { StocktakesScreen } from "../blocks/stockkeeping-native-stocktakes/stocktakes-screen.tsx";
import stock from "../index.ts";
import { LINE, PART, PLACE, STOCKTAKE } from "../tools.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SAM = { kind: "staff", userId: "usr_sam", name: "Sam" } as const;
const KIM = { kind: "staff", userId: "usr_kim", name: "Kim" } as const;
/** Who holds the phone. */
let caller: typeof SAM | typeof KIM = SAM;
const VAN = "rec_van";
const HOSE = "rec_hose";
const TAPE = "rec_tape";

let host: TestHost;
let el: HTMLElement;
let root: Root;
const held = new Map<string, number>();

/** A read of one of the pack's tools, as the typed client's query hook answers it. */
function useTool<T>(name: string, input: unknown, enabled = true) {
  const [state, setState] = useState<{ data?: T; error: unknown; isPending: boolean }>({
    error: null,
    isPending: true,
  });
  const key = JSON.stringify(input);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the input is compared by its words.
  const refetch = useCallback(async () => {
    try {
      const data = await host.runTool<T>(name, JSON.parse(key), { caller });
      setState({ data, error: null, isPending: false });
    } catch (error) {
      setState({ error, isPending: false });
    }
  }, [name, key]);
  useEffect(() => {
    if (enabled) void refetch();
  }, [enabled, refetch]);
  return { ...state, refetch };
}
const useAct = (name: string) => ({
  isPending: false,
  mutateAsync: (input: unknown) => host.runTool(name, input as never, { caller }),
});

// The hooks the screen takes, backed by the tools themselves.
const hooks = {
  useStocktakes: () => useTool("stocktakes", {}),
  usePlaces: (enabled = true) => useTool("places", {}, enabled),
  useStocktake: (stocktakeId: string | null) =>
    useTool("stocktake", { stocktakeId }, !!stocktakeId),
  useStockAt: (input: unknown) => useTool("stockAt", input ?? { placeId: "" }, input !== null),
  useStartStocktake: () => useAct("startStocktake"),
  useCount: () => useAct("count"),
  useFinishStocktake: () => useAct("finishStocktake"),
  useUndoFinish: () => useAct("undoFinish"),
} as unknown as ComponentProps<typeof StocktakesScreen>["stockkeeping"];
const myHooks = {
  useMyPlaces: (enabled = true) => useTool("myPlaces", {}, enabled),
  useMyStockAt: (input: unknown) => useTool("myStockAt", input ?? { placeId: "" }, input !== null),
  useMyStocktake: (placeId: string | null) => useTool("myStocktake", { placeId }, !!placeId),
  useCountMine: () => useAct("countMine"),
} as unknown as ComponentProps<typeof MyStockScreen>["stockkeeping"];

beforeEach(() => {
  caller = SAM;
  held.clear();
  held.set(`${VAN}|${HOSE}`, 6);
  held.set(`${VAN}|${TAPE}`, 2);
  host = createTestHost(stock, {
    records: {
      [PLACE]: [{ id: VAN, name: "Van 2", kind: "vehicle", inUse: true }],
      "stockkeeping.holder": [{ id: "rec_h1", name: "Kim", place: VAN, staff: KIM.userId }],
      [PART]: [
        { id: HOSE, name: "Flexi hose 450 mm", code: "FH450", unit: null },
        { id: TAPE, name: "PTFE tape", code: "PT12", unit: "Rolls" },
      ],
    },
    operations: {
      "stock.levels": (input) => {
        const ids = input.ids as string[] | undefined;
        const items = [...held.entries()]
          .map(([k, onHand]) => ({ place: k.split("|")[0], id: k.split("|")[1] as string, onHand }))
          .filter((row) => row.place === input.place && (!ids || ids.includes(row.id)))
          .map(({ id, onHand }) => ({ id, onHand }));
        return { object: PART, place: input.place, items, nextCursor: null };
      },
      "stock.movements": (input) => ({ object: PART, id: input.id, items: [], nextCursor: null }),
      "record.count": (input) => {
        const filter = input.filter as { field: string; value: unknown };
        const rows = [...(host.records.get(String(input.object))?.values() ?? [])];
        return { count: rows.filter((row) => row[filter.field] === filter.value).length };
      },
    },
  });
  el = document.createElement("div");
  document.body.append(el);
  root = createRoot(el);
});
afterEach(() => {
  act(() => root.unmount());
  el.remove();
});

/** Lets the tools' answers land and the screen draw them. */
const settle = () =>
  act(async () => {
    for (let i = 0; i < 20; i++) await new Promise((done) => setTimeout(done, 0));
  });
/** Presses the last thing drawn that says `words` (a sheet is drawn after the screen under it). */
async function press(words: string, exact = false) {
  const found = [...el.querySelectorAll<HTMLElement>("rn-pressable")].filter((node) =>
    exact
      ? node.textContent === words
      : (node.textContent ?? "").includes(words) || node.dataset.label === words,
  );
  const target = found.at(-1);
  if (!target) throw new Error(`nothing to press says "${words}": ${el.textContent}`);
  await act(async () => target.click());
  await settle();
}

describe("a stocktake on the phone", () => {
  it("is started, counted on the keypad and finished", async () => {
    act(() => root.render(<StocktakesScreen stockkeeping={hooks} />));
    await settle();
    expect(el.textContent).toContain("No stocktakes yet");

    await press("New stocktake");
    await press("Van 2");
    await press("Start counting Van 2");
    expect(el.textContent).toContain("Van 2 stocktake");
    expect(el.textContent).toContain("0 of 2 parts counted");

    // One short: the van is recorded as holding 6.
    await press("Flexi hose 450 mm");
    await press("5", true);
    await press("Save 5 counted");
    expect(el.textContent).toContain("1 of 2 parts counted");

    // Two keys make a number, and delete takes the last away.
    await press("PTFE tape");
    await press("2", true);
    await press("1", true);
    expect(el.textContent).toContain("Save 21 counted");
    await press("Delete");
    await press("Save 2 counted");
    expect(el.textContent).toContain("2 of 2 parts counted");
    const lines = [...(host.records.get(LINE)?.values() ?? [])];
    expect(lines.map((line) => [line.part, line.counted]).sort()).toEqual(
      [
        [HOSE, 5],
        [TAPE, 2],
      ].sort(),
    );

    await press("See the differences");
    expect(el.textContent).toContain("Parts short");
    expect(el.textContent).toContain("1 short");
    expect(el.textContent).toContain("Recorded 6, counted 5");
    expect(el.textContent).toContain("Van 2's stock is set to what was counted.");

    await press("Finish stocktake");
    const [take] = [...(host.records.get(STOCKTAKE)?.values() ?? [])];
    expect(take).toMatchObject({ state: "finished", partsCounted: 2, differences: 1 });
    expect(el.textContent).toContain("Van 2's stocktake finished");
    expect(el.textContent).toContain("Undo");
  });

  it("says the tool's refusal when a second stocktake of a place is started", async () => {
    await host.runTool(
      "startStocktake",
      { placeId: VAN },
      { caller: { ...SAM, userId: "usr_kim", name: "Kim" } },
    );
    act(() => root.render(<StocktakesScreen stockkeeping={hooks} />));
    await settle();
    // The list shows it, and choosing its place carries on in it, not a second.
    await press("New stocktake");
    await press("Stocktake not finished");
    await press("Carry on counting Van 2");
    expect(el.textContent).toContain("Van 2 stocktake");
    expect(host.records.get(STOCKTAKE)?.size).toBe(1);
  });
});

describe("a holder's own van on the phone", () => {
  it("shows what the van holds, and counts it once the storeperson has started a stocktake", async () => {
    caller = KIM;
    act(() => root.render(<MyStockScreen stockkeeping={myHooks} />));
    await settle();
    // One van: the screen opens on it. No stocktake is open, so there is nothing to count.
    expect(el.textContent).toContain("Van 2");
    expect(el.textContent).toContain("Flexi hose 450 mmFH4506");
    expect(el.textContent).not.toContain("Count Van 2");
    act(() => root.unmount());

    await host.runTool("startStocktake", { placeId: VAN }, { caller: SAM });
    root = createRoot(el);
    act(() => root.render(<MyStockScreen stockkeeping={myHooks} />));
    await settle();
    await press("Count Van 2");
    expect(el.textContent).toContain("0 of 2 parts counted");
    await press("Flexi hose 450 mm");
    await press("6", true);
    await press("Save 6 counted");
    expect(el.textContent).toContain("1 of 2 parts counted");
    const [line] = [...(host.records.get(LINE)?.values() ?? [])];
    expect(line).toMatchObject({ part: HOSE, counted: 6, countedBy: KIM.userId });
    // Finishing is the storeperson's: the holder's screen offers neither it nor the differences.
    expect(el.textContent).not.toContain("Finish stocktake");
    expect(el.textContent).not.toContain("See the differences");
  });

  it("says so to someone who holds no stock", async () => {
    act(() => root.render(<MyStockScreen stockkeeping={myHooks} />));
    await settle();
    expect(el.textContent).toContain("You hold no stock");
  });
});

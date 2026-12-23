// @vitest-environment happy-dom
// Using a part from the van on the phone (blocks/stockkeeping-native-use-part), pressed as a
// person presses it, against the pack's own tools on the SDK's test host: a part found by name,
// two of it used, a second part used without leaving the list, and the last one put back with
// Undo. What a place holds is the host's, so it is faked: a use made or put back moves `held`
// as the host's ledger would.
import { createTestHost, type TestHost } from "@composable-os/sdk/testing";
import { act, type ComponentProps, useCallback, useEffect, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { inputs } from "../../../blocks/test/react-native-shim.tsx";
import { type UsedPart, UsePartScreen } from "../blocks/stockkeeping-native-use-part/use-part.tsx";
import stock from "../index.ts";
import { PART, PLACE, PUTBACK, USED } from "../tools.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const KIM = { kind: "staff", userId: "usr_kim", name: "Kim" } as const;
const VAN = "rec_van";
const HOSE = "rec_hose";
const TAPE = "rec_tape";

let host: TestHost;
let el: HTMLElement;
let root: Root;
const held = new Map<string, number>();
const moved = new Set<string>();
/** What the host does as a use is made or a part put back. */
function moveStock() {
  for (const [object, state, sign] of [
    [USED, "used", -1],
    [PUTBACK, "back", 1],
  ] as const) {
    for (const [recordId, row] of host.records.get(object) ?? []) {
      if (row.state !== state || moved.has(recordId)) continue;
      moved.add(recordId);
      const key = `${row.place}|${row.part}`;
      held.set(key, (held.get(key) ?? 0) + sign * Number(row.quantity));
    }
  }
}

function useTool<T>(name: string, input: unknown, enabled = true) {
  const [state, setState] = useState<{ data?: T; error: unknown; isPending: boolean }>({
    error: null,
    isPending: true,
  });
  const key = JSON.stringify(input);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the input is compared by its words.
  const refetch = useCallback(async () => {
    try {
      const data = await host.runTool<T>(name, JSON.parse(key), { caller: KIM });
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
  mutateAsync: async (input: unknown) => {
    const out = await host.runTool(name, input as never, { caller: KIM });
    moveStock();
    return out;
  },
});
const hooks = {
  useMyPlaces: (enabled = true) => useTool("myPlaces", {}, enabled),
  useMyStockAt: (input: unknown) => useTool("myStockAt", input ?? { placeId: "" }, input !== null),
  useUseMine: () => useAct("useMine"),
  usePutBackMine: () => useAct("putBackMine"),
} as unknown as ComponentProps<typeof UsePartScreen>["stockkeeping"];

beforeEach(() => {
  held.clear();
  moved.clear();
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
          .filter((row) => ids || row.onHand !== 0)
          .map(({ id, onHand }) => ({ id, onHand }));
        return { object: PART, place: input.place, items, nextCursor: null };
      },
      "stock.movements": (input) => ({ object: PART, id: input.id, items: [], nextCursor: null }),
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

const settle = () =>
  act(async () => {
    for (let i = 0; i < 20; i++) await new Promise((done) => setTimeout(done, 0));
  });
async function press(words: string) {
  const target = [...el.querySelectorAll<HTMLElement>("rn-pressable")]
    .filter((node) => (node.textContent ?? "").includes(words) || node.dataset.label === words)
    .at(-1);
  if (!target) throw new Error(`nothing to press says "${words}": ${el.textContent}`);
  await act(async () => target.click());
  await settle();
}

describe("using a part from the van on the phone", () => {
  it("uses two parts without leaving the list, and puts the last one back", async () => {
    const used: UsedPart[] = [];
    const back: UsedPart[] = [];
    let left = 0;
    act(() =>
      root.render(
        <UsePartScreen
          stockkeeping={hooks}
          usedOn="12 Example Street"
          on="on this job"
          back="Parts used"
          onBack={() => {
            left += 1;
          }}
          onUsed={async (part) => void used.push(part)}
          onPutBack={async (part) => void back.push(part)}
        />,
      ),
    );
    await settle();
    expect(el.textContent).toContain("Add a part");
    expect(el.textContent).toContain("6 in Van 2");
    expect(el.textContent).toContain("2 rolls in Van 2");

    // Found by name, as on a van with a few hundred parts.
    await act(async () => inputs.get("Search Van 2")?.("hose"));
    await settle();
    expect(el.textContent).toContain("Flexi hose 450 mm");
    expect(el.textContent).not.toContain("PTFE tape");

    await press("Flexi hose 450 mm");
    await press("Increase Flexi hose 450 mm");
    await press("Use 2 on this job");
    expect(held.get(`${VAN}|${HOSE}`)).toBe(4);
    expect(el.textContent).toContain("2 Flexi hose 450 mm used from Van 2");
    expect(el.textContent).toContain("4 in Van 2");
    expect(used).toEqual([
      expect.objectContaining({ name: "Flexi hose 450 mm", code: "FH450", quantity: 2 }),
    ]);
    expect([...(host.records.get(USED)?.values() ?? [])][0]).toMatchObject({
      usedOn: "12 Example Street",
      state: "used",
    });

    // The list is still open: a second part is one more press.
    await act(async () => inputs.get("Search Van 2")?.(""));
    await settle();
    await press("PTFE tape");
    await press("Use 1 on this job");
    expect(held.get(`${VAN}|${TAPE}`)).toBe(1);
    expect(el.textContent).toContain("1 PTFE tape used from Van 2");
    expect(left).toBe(0);

    await press("Undo");
    expect(held.get(`${VAN}|${TAPE}`)).toBe(2);
    expect(back).toEqual([expect.objectContaining({ name: "PTFE tape", quantity: 1 })]);
    expect(el.textContent).not.toContain("used from Van 2");
    expect(held.get(`${VAN}|${HOSE}`)).toBe(4);
  });

  it("cannot use more than the van has", async () => {
    act(() =>
      root.render(<UsePartScreen stockkeeping={hooks} back="Parts used" onBack={() => {}} />),
    );
    await settle();
    await press("PTFE tape");
    await press("Increase PTFE tape");
    await press("Increase PTFE tape");
    await press("Increase PTFE tape");
    expect(el.textContent).toContain("Use 2");
    expect(el.textContent).not.toContain("Use 3");
  });
});

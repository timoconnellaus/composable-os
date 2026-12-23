// @vitest-environment happy-dom
// Using a part from the van on the phone (blocks/stockkeeping-native-use-part), pressed as a
// person presses it, against the pack's own tools on the SDK's test host: a part found by name,
// two of it used, a second part used without leaving the list, and the last one put back with
// Undo. What a place holds is the host's, so it is faked: a use made or put back moves `held`
// as the host's ledger would.
import { createTestHost, type TestHost } from "@composable-os/sdk/testing";
import { act, type ComponentProps, useCallback, useEffect, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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
/** How many answers are lost on the way back: the host has acted, the phone hears nothing. */
let lost = 0;
/** How many calls do not reach the host at all. */
let unsent = 0;
const offline = () => Object.assign(new Error("Network request failed"), { name: "NetworkError" });
const useAct = (name: string) => ({
  isPending: false,
  mutateAsync: async (input: unknown) => {
    if (unsent > 0) {
      unsent -= 1;
      throw offline();
    }
    // A tool's refusal reaches the phone as the host hands it on: inside its own error.
    const out = await host.runTool(name, input as never, { caller: KIM }).catch((error) => {
      throw Object.assign(new Error(error.message), {
        code: "extension_error",
        details: { ...error.details, code: error.code, message: error.message },
      });
    });
    moveStock();
    if (lost > 0) {
      lost -= 1;
      throw offline();
    }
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
  lost = 0;
  unsent = 0;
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
async function press(words: string, which: "last" | "first" = "last") {
  const target = [...el.querySelectorAll<HTMLElement>("rn-pressable")]
    .filter((node) => (node.textContent ?? "").includes(words) || node.dataset.label === words)
    .at(which === "last" ? -1 : 0);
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

    // The newest is first, with its own Undo.
    await press("Undo", "first");
    expect(held.get(`${VAN}|${TAPE}`)).toBe(2);
    expect(back).toEqual([expect.objectContaining({ name: "PTFE tape", quantity: 1 })]);
    expect(el.textContent).not.toContain("1 PTFE tape used from Van 2");
    expect(held.get(`${VAN}|${HOSE}`)).toBe(4);

    // The first part keeps its own Undo.
    expect(el.textContent).toContain("2 Flexi hose 450 mm used from Van 2");
    await press("Undo");
    expect(held.get(`${VAN}|${HOSE}`)).toBe(6);
    expect(back).toHaveLength(2);
    expect(el.textContent).not.toContain("used from Van 2");
  });

  it("takes a part once when the answer is lost, and says how many came off", async () => {
    const used: UsedPart[] = [];
    act(() =>
      root.render(
        <UsePartScreen
          stockkeeping={hooks}
          back="Parts used"
          onBack={() => {}}
          onUsed={async (part) => void used.push(part)}
        />,
      ),
    );
    await settle();
    await press("Flexi hose 450 mm");
    await press("Increase Flexi hose 450 mm");
    lost = 1;
    await press("Use 2");
    expect(el.textContent).toContain("No signal. Try again when you have some.");
    expect(held.get(`${VAN}|${HOSE}`)).toBe(4);
    expect(used).toEqual([]);

    // The sheet closed, the press is still owed an answer, and the part pressed again is the
    // same use at the number it was sent with.
    await press("Close");
    expect(el.textContent).toContain("No signal when you used 2 Flexi hose 450 mm");
    await press("Flexi hose 450 mm", "first");
    expect(el.textContent).toContain("Use 2");
    await press("Decrease Flexi hose 450 mm");
    await press("Use 1");
    expect(held.get(`${VAN}|${HOSE}`)).toBe(4);
    expect(host.records.get(USED)?.size).toBe(1);
    expect(el.textContent).toContain("2 Flexi hose 450 mm used from Van 2");
    expect(el.textContent).not.toContain("No signal when you used");
    expect(used).toEqual([expect.objectContaining({ quantity: 2 })]);
  });

  it("still owes the answer after the picker is left and opened again", async () => {
    const kept = { current: null as unknown };
    const used: UsedPart[] = [];
    const picker = () => (
      <UsePartScreen
        stockkeeping={hooks}
        back="Parts used"
        onBack={() => {}}
        onUsed={async (part) => void used.push(part)}
        kept={kept}
      />
    );
    act(() => root.render(picker()));
    await settle();
    // The last one on the van: once it is off, its row is gone from the list.
    held.set(`${VAN}|${TAPE}`, 1);
    await press("PTFE tape");
    lost = 1;
    await press("Use 1");
    expect(held.get(`${VAN}|${TAPE}`)).toBe(0);
    act(() => root.unmount());
    root = createRoot(el);
    act(() => root.render(picker()));
    await settle();
    expect(el.textContent).not.toContain("in Van 2PTFE");
    expect(el.textContent).toContain("No signal when you used 1 PTFE tape");
    await press("Try again");
    expect(host.records.get(USED)?.size).toBe(1);
    expect(held.get(`${VAN}|${TAPE}`)).toBe(0);
    expect(used).toEqual([expect.objectContaining({ name: "PTFE tape", quantity: 1 })]);
    expect(el.textContent).toContain("1 PTFE tape used from Van 2");
  });

  it("says a part is not back in the van while Undo is half done, and finishes it", async () => {
    const back: UsedPart[] = [];
    act(() =>
      root.render(
        <UsePartScreen
          stockkeeping={hooks}
          back="Parts used"
          onBack={() => {}}
          onPutBack={async (part) => void back.push(part)}
        />,
      ),
    );
    await settle();
    await press("PTFE tape");
    await press("Use 1");
    // Off the job, and the van is not reached.
    unsent = 1;
    await press("Undo");
    expect(back).toHaveLength(1);
    expect(held.get(`${VAN}|${TAPE}`)).toBe(1);
    expect(el.textContent).toContain("1 PTFE tape is not back in Van 2 yet");
    expect(el.textContent).not.toContain("Undo");
    // It is still said after the time to undo, and still finished.
    const clock = vi.spyOn(Date, "now").mockReturnValue(Date.now() + 9.8 * 60_000);
    await press("Try again");
    clock.mockRestore();
    expect(held.get(`${VAN}|${TAPE}`)).toBe(2);
    expect(el.textContent).not.toContain("not back in Van 2");
  });

  it("says so when a press sent again from the list is turned down", async () => {
    act(() =>
      root.render(<UsePartScreen stockkeeping={hooks} back="Parts used" onBack={() => {}} />),
    );
    await settle();
    await press("PTFE tape");
    unsent = 1;
    await press("Use 1");
    await press("Close");
    expect(el.textContent).toContain("No signal when you used 1 PTFE tape");
    // Someone else has used the van's last two meanwhile.
    held.set(`${VAN}|${TAPE}`, 0);
    await press("Try again");
    expect(el.textContent).toContain("1 PTFE tape was not used. Van 2 has 0 of PTFE tape");
    expect(el.textContent).not.toContain("No signal when you used");
    expect(host.records.get(USED)?.size ?? 0).toBe(0);
  });

  it("offers no Undo once the time to put a part back has gone", async () => {
    const back: UsedPart[] = [];
    act(() =>
      root.render(
        <UsePartScreen
          stockkeeping={hooks}
          back="Parts used"
          onBack={() => {}}
          onPutBack={async (part) => void back.push(part)}
        />,
      ),
    );
    await settle();
    await press("PTFE tape");
    await press("Use 1");
    expect(el.textContent).toContain("Undo");
    const now = Date.now();
    const clock = vi.spyOn(Date, "now").mockReturnValue(now + 10 * 60_000);
    await press("Undo");
    clock.mockRestore();
    // Nothing is taken off the job for a part the van would not take back.
    expect(back).toEqual([]);
    expect(host.records.get(PUTBACK)?.size ?? 0).toBe(0);
    expect(el.textContent).not.toContain("Undo");
    expect(held.get(`${VAN}|${TAPE}`)).toBe(1);
  });

  it("keeps a part the job did not take, to send again, and still puts it back", async () => {
    let refuse = true;
    const told: string[] = [];
    act(() =>
      root.render(
        <UsePartScreen
          stockkeeping={hooks}
          back="Parts used"
          onBack={() => {}}
          onUsed={async (part) => {
            told.push(part.useId);
            if (refuse) throw new Error("1 PTFE tape not on the job yet. No signal.");
          }}
          onPutBack={async () => {
            if (refuse) {
              throw Object.assign(new Error("The office has approved this material"), {
                code: "extension_error",
                details: { code: "conflict" },
              });
            }
          }}
        />,
      ),
    );
    await settle();
    await press("PTFE tape");
    await press("Use 1");
    expect(held.get(`${VAN}|${TAPE}`)).toBe(1);
    expect(el.textContent).toContain("1 PTFE tape not on the job yet. No signal.");
    expect(el.textContent).toContain("1 PTFE tape used from Van 2");

    // Undo that the job refuses leaves the part used, and says why.
    await press("Undo");
    expect(held.get(`${VAN}|${TAPE}`)).toBe(1);
    expect(el.textContent).toContain("The office has approved this material");
    expect(host.records.get(PUTBACK)?.size ?? 0).toBe(0);

    refuse = false;
    await press("Try again");
    expect(told).toHaveLength(2);
    expect(new Set(told).size).toBe(1);
    expect(el.textContent).not.toContain("not on the job yet");
    expect(held.get(`${VAN}|${TAPE}`)).toBe(1);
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

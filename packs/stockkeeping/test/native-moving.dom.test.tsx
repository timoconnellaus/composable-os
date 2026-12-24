// @vitest-environment happy-dom
// Moving stock on the phone (blocks/stockkeeping-native-my-stock, moving.tsx), pressed as a
// person presses it, against the pack's own tools on the SDK's test host: a van's load received
// with one part short and the receipt undone, parts sent to another van and the send undone, a
// place that has fewer than were asked for, and a sent transfer cancelled. What a place holds is
// the host's, so it is faked: a transfer sent, an arrival made and a receipt undone move `held`
// as the host's ledger would.
import { createTestHost, type TestHost } from "@composable-os/sdk/testing";
import { act, type ComponentProps, useCallback, useEffect, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { MyStockScreen } from "../blocks/stockkeeping-native-my-stock/my-stock-screen.tsx";
import stock from "../index.ts";
import { PART, PLACE } from "../tools.ts";
import {
  ARRIVAL,
  ARRIVAL_LINE,
  TRANSFER,
  TRANSFER_LINE,
  UNRECEIVE,
  UNRECEIVE_LINE,
} from "../transfers.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SAM = { kind: "staff", userId: "usr_sam", name: "Sam Okafor" } as const;
const JO = { kind: "staff", userId: "usr_jo", name: "Jo Marsh" } as const;
const PAT = { kind: "staff", userId: "usr_pat", name: "Pat Marsh" } as const;
const WAREHOUSE = "rec_warehouse";
const VAN1 = "rec_van1";
const VAN2 = "rec_van2";
const POINT = "rec_point";
const BOX = "rec_box";

let host: TestHost;
let el: HTMLElement;
let root: Root;
const held = new Map<string, number>();
const moved = new Set<string>();
const rows = (object: string) => [...(host.records.get(object)?.entries() ?? [])];
/** What the host does as a transfer is sent, an arrival is made or a receipt is undone. */
function moveStock() {
  const move = (id: string, place: unknown, part: unknown, by: number) => {
    if (moved.has(id)) return;
    moved.add(id);
    held.set(`${place}|${part}`, (held.get(`${place}|${part}`) ?? 0) + by);
  };
  const through = (
    lines: string,
    parent: string,
    field: string,
    state: string,
    place: string,
    sign: number,
  ) => {
    for (const [id, line] of rows(lines)) {
      const of = host.records.get(parent)?.get(String(line[field]));
      if (of?.state === state) move(id, of[place], line.part, sign * Number(line.quantity));
    }
  };
  through(TRANSFER_LINE, TRANSFER, "transfer", "sent", "from", -1);
  through(ARRIVAL_LINE, ARRIVAL, "arrival", "arrived", "place", 1);
  through(UNRECEIVE_LINE, UNRECEIVE, "unreceive", "undone", "place", -1);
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
      const data = await host.runTool<T>(name, JSON.parse(key), { caller: SAM });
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
    // A tool's refusal reaches the phone as the host hands it on: inside its own error.
    const out = await host.runTool(name, input as never, { caller: SAM }).catch((error) => {
      throw Object.assign(new Error(error.message), {
        code: "extension_error",
        details: { ...error.details, code: error.code, message: error.message },
      });
    });
    moveStock();
    return out;
  },
});
const hooks = {
  useMyPlaces: (enabled = true) => useTool("myPlaces", {}, enabled),
  useMyStockAt: (input: unknown) => useTool("myStockAt", input ?? { placeId: "" }, input !== null),
  useMyStocktake: (placeId: string | null) =>
    useTool("myStocktake", { placeId: placeId ?? "" }, Boolean(placeId)),
  useCountMine: () => useAct("countMine"),
  useMyTransfers: (enabled = true) => useTool("myTransfers", {}, enabled),
  useSendMine: () => useAct("sendMine"),
  useUndoSendMine: () => useAct("undoSendMine"),
  useReceiveMine: () => useAct("receiveMine"),
  useUndoReceiveMine: () => useAct("undoReceiveMine"),
  useCancelMine: () => useAct("cancelMine"),
  usePartsToAsk: (placeId: string, search = "", enabled = true) =>
    useTool(
      "partsToAsk",
      { placeId, ...(search.trim().length >= 2 ? { search: search.trim() } : {}) },
      enabled,
    ),
  useAskMine: () => useAct("askMine"),
  useCancelAskMine: () => useAct("cancelAskMine"),
} as unknown as ComponentProps<typeof MyStockScreen>["stockkeeping"];

let keys = 0;
/** The office asks for a transfer; with `by`, that person marks it sent. */
async function asked(
  fromId: string,
  toId: string,
  partId: string,
  quantity: number,
  by?: typeof PAT,
) {
  const made = await host.runTool<{ id: string }>(
    "askTransfer",
    { fromId, toId, lines: [{ partId, quantity }], requestId: `request-${++keys}` },
    { caller: JO },
  );
  if (by) {
    await host.runTool("sendTransfer", { transferId: made.id }, { caller: by });
    moveStock();
  }
  return made.id;
}

beforeEach(() => {
  held.clear();
  moved.clear();
  held.set(`${WAREHOUSE}|${POINT}`, 40);
  held.set(`${WAREHOUSE}|${BOX}`, 30);
  held.set(`${VAN1}|${POINT}`, 2);
  held.set(`${VAN1}|${BOX}`, 9);
  host = createTestHost(stock, {
    records: {
      [PLACE]: [
        { id: WAREHOUSE, name: "Warehouse", kind: "warehouse", inUse: true },
        { id: VAN1, name: "Van 1", kind: "vehicle", inUse: true },
        { id: VAN2, name: "Van 2", kind: "vehicle", inUse: true },
      ],
      "stockkeeping.holder": [
        { id: "rec_h1", name: "Van 1", place: VAN1, staff: SAM.userId },
        { id: "rec_h2", name: "Warehouse", place: WAREHOUSE, staff: PAT.userId },
      ],
      [PART]: [
        { id: POINT, name: "Double power point 10 A", code: null, unit: null },
        { id: BOX, name: "Junction box", code: null, unit: null },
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
    for (let i = 0; i < 12; i += 1) await new Promise((done) => setTimeout(done, 0));
  });
const said = () => el.textContent ?? "";
async function press(words: string, which: "last" | "first" = "last") {
  const target = [...el.querySelectorAll<HTMLElement>("rn-pressable")]
    .filter((node) => (node.textContent ?? "").includes(words) || node.dataset.label === words)
    .at(which === "last" ? -1 : 0);
  if (!target) throw new Error(`nothing to press says "${words}": ${el.textContent}`);
  await act(async () => target.click());
  await settle();
}
async function mount() {
  await act(async () => root.render(<MyStockScreen stockkeeping={hooks} />));
  await settle();
}
const has = (place: string, part: string) => held.get(`${place}|${part}`) ?? 0;

describe("a van's load list", () => {
  it("receives what was sent, one part short, and Undo leaves it to receive again", async () => {
    await asked(WAREHOUSE, VAN1, POINT, 12, PAT);
    await asked(WAREHOUSE, VAN1, BOX, 4);
    await mount();
    expect(said()).toContain("Load list1 part to receive · 1 not sent yet");
    await press("Load list");
    expect(said()).toContain("Van 1 load list");
    expect(said()).toContain("Sent from Warehouse");
    expect(said()).toContain("Sent by Pat Marsh");
    expect(said()).toContain("Not sent yet");
    expect(said()).toContain("Asked for by Jo Marsh");
    await press("Double power point 10 A");
    expect(said()).toContain("Arrived of 12 sent");
    await press("Decrease Double power point 10 A");
    await press("Save 11 arrived, 1 short");
    expect(said()).toContain("11 arrived, 1 short");
    await press("Receive 1 part, 1 short");
    expect(has(VAN1, POINT)).toBe(13);
    expect(said()).toContain("1 part received in Van 1, 1 short");
    expect(said()).toContain("Load list1 not sent yet");
    await press("Undo");
    expect(has(VAN1, POINT)).toBe(2);
    expect(said()).toContain("Load list1 part to receive · 1 not sent yet");
    // All 12 this time.
    await press("Load list");
    await press("Receive 1 part");
    expect(has(VAN1, POINT)).toBe(14);
  });

  it("says when nothing is on its way", async () => {
    await mount();
    expect(said()).toContain("Nothing on its way to Van 1");
    await press("Load list");
    expect(said()).toContain("Nothing on its way to Van 1");
    expect(said()).not.toContain("Receive");
  });
});

describe("parts a van is asked to send", () => {
  it("sends them with one press, and Undo puts them back and leaves them to send", async () => {
    await asked(VAN1, VAN2, BOX, 3);
    await mount();
    expect(said()).toContain("To send");
    await press("3 Junction box to Van 2");
    expect(said()).toContain("Van 1 to Van 2");
    expect(said()).toContain("9 in Van 1");
    await press("Send 3 Junction box to Van 2");
    expect(has(VAN1, BOX)).toBe(6);
    expect(said()).toContain("3 Junction box sent to Van 2");
    expect(said()).toContain("Sent, not received yet");
    await press("Undo");
    expect(has(VAN1, BOX)).toBe(9);
    expect(said()).not.toContain("Sent, not received yet");
    expect(said()).toContain("3 Junction box to Van 2");
  });

  it("sends what the van has when it has fewer, and the rest stays to send", async () => {
    await asked(VAN1, VAN2, BOX, 5);
    held.set(`${VAN1}|${BOX}`, 2);
    await mount();
    await press("5 Junction box to Van 2");
    expect(said()).toContain("2 of 5");
    await press("Send 2 Junction box to Van 2");
    expect(has(VAN1, BOX)).toBe(0);
    expect(said()).toContain("Sent to Van 2 · 3 Junction box still to send");
    expect(said()).toContain("Still to send · None in Van 1");
    expect(said()).toContain("0 of 3");
    // Nothing more to press until the van has some.
    expect(said()).not.toContain("Send 0");
  });

  it("shares what the van has between two requests for the same part", async () => {
    await asked(VAN1, VAN2, BOX, 2);
    await asked(VAN1, VAN2, BOX, 3);
    held.set(`${VAN1}|${BOX}`, 2);
    await mount();
    await press("2 parts to Van 2");
    // Two in the van: one request takes them, and the other has none left to take.
    expect(said()).toMatch(/0 of [23]/);
    await press("Send 2 Junction box to Van 2");
    // Two went and no more: the request with none to take is still to send.
    expect(has(VAN1, BOX)).toBe(0);
    expect(said()).toMatch(/[Ss]ent to Van 2/);
    expect(said()).toContain("None in Van 1");
  });

  it("cancels a sent transfer from its own screen, which asks first", async () => {
    const id = await asked(VAN1, VAN2, BOX, 3);
    await host.runTool("sendMine", { transferId: id }, { caller: SAM });
    moveStock();
    await mount();
    await press("3 Junction box to Van 2");
    expect(said()).toContain("Parts sent");
    await press("Cancel transfer");
    expect(said()).toContain("It has been sent. Cancelling puts 3 Junction box back in Van 1.");
    expect(has(VAN1, BOX)).toBe(6);
    await press("Cancel transfer");
    expect(has(VAN1, BOX)).toBe(9);
    expect(said()).toContain("Transfer cancelled. 3 Junction box back in Van 1");
    expect(said()).not.toContain("Sent, not received yet");
  });
});

describe("a van asking the warehouse for parts", () => {
  it("asks for two parts one after the other, each with what the van and the warehouse hold", async () => {
    await mount();
    await press("Ask for parts");
    expect(said()).toContain("From Warehouse");
    expect(said()).toContain("Double power point 10 A2 in Van 1 · 40 in Warehouse");
    expect(said()).toContain("Junction box9 in Van 1 · 30 in Warehouse");
    await press("Junction box");
    await press("Increase Junction box");
    await press("Ask for 2");
    // The list stays open, and the part says what is asked for.
    expect(said()).toContain("2 Junction box asked for from Warehouse");
    expect(said()).toContain("9 in Van 1 · 30 in Warehouse · 2 asked for");
    await press("Double power point 10 A");
    await press("Ask for 1");
    expect(said()).toContain("1 Double power point 10 A asked for from Warehouse");
    // Nothing has moved: the warehouse sends them.
    expect(has(WAREHOUSE, BOX)).toBe(30);
    await press("Van 1", "first");
    expect(said()).toContain("Load list2 not sent yet");
  });

  it("asks for a part the warehouse has none of, and Undo takes the request back", async () => {
    held.set(`${WAREHOUSE}|${BOX}`, 0);
    await mount();
    await press("Ask for parts");
    expect(said()).toContain("Junction box9 in Van 1 · None in Warehouse");
    await press("Junction box");
    await press("Ask for 1");
    expect(said()).toContain("1 Junction box asked for from Warehouse");
    expect(said()).toContain("1 asked for");
    await press("Undo");
    expect(said()).not.toContain("asked for");
  });

  it("cancels the person's own request from the load list, and Undo asks again", async () => {
    await asked(WAREHOUSE, VAN1, POINT, 4);
    await host.runTool(
      "askMine",
      { toId: VAN1, lines: [{ partId: BOX, quantity: 6 }], requestId: "request-mine" },
      { caller: SAM },
    );
    await mount();
    await press("Load list");
    expect(said()).toContain("Asked for by Jo Marsh");
    expect(said()).toContain("Asked for by you");
    // Someone else's request does not open.
    await press("Double power point 10 A");
    expect(said()).toContain("Van 1 load list");
    await press("Junction box");
    expect(said()).toContain("Warehouse to Van 1");
    expect(said()).toContain("Parts asked for");
    await press("Cancel request");
    expect(said()).toContain("Request cancelled");
    expect(said()).not.toContain("Junction box");
    await press("Undo");
    expect(said()).toContain("Junction box");
    expect(said()).toContain("Asked for by you");
  });
});

// @vitest-environment happy-dom
// The office's Stock and Transfers screens (ADR 1890), pressed as a person presses them: the list
// below minimum, "Move stock in" with its suggestion, the tick a move below the other place's
// minimum needs, Undo, and a transfer marked sent, received and cancelled.
import type {
  StockList,
  StockScreenHooks,
  Transfer,
  TransfersHooks,
} from "@composable-os/pack-stockkeeping/client";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Stock } from "../blocks/stockkeeping-stock/stock.tsx";
import { Transfers } from "../blocks/stockkeeping-transfers/transfers.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const LIST: StockList = {
  places: [
    { id: "van1", name: "Van 1", kind: "vehicle", holders: ["usr_sam"] },
    { id: "van2", name: "Van 2", kind: "vehicle", holders: ["usr_dale", "usr_liam"] },
    { id: "wh", name: "Warehouse", kind: "warehouse", holders: ["usr_pat"] },
  ],
  parts: [
    {
      partId: "cart",
      name: "Ceramic disc cartridge 35 mm",
      code: null,
      unit: null,
      total: 17,
      at: [
        { placeId: "van1", onHand: 3 },
        { placeId: "wh", onHand: 14 },
      ],
      minimums: [
        { placeId: "van1", minimum: 2 },
        { placeId: "van2", minimum: 2 },
        { placeId: "wh", minimum: 8 },
      ],
      moving: [],
    },
    {
      partId: "tape",
      name: "PTFE tape",
      code: null,
      unit: "Rolls",
      total: 9,
      at: [{ placeId: "wh", onHand: 9 }],
      minimums: [],
      moving: [],
    },
  ],
  truncated: false,
  morePlaces: false,
};
const STAFF = {
  items: [
    { id: "usr_sam", name: "Sam Okafor" },
    { id: "usr_dale", name: "Dale Nguyen" },
    { id: "usr_liam", name: "Liam Kelly" },
    { id: "usr_pat", name: "Pat Marsh" },
  ],
  nextCursor: null,
};
const transfer = (over: Partial<Transfer> = {}): Transfer => ({
  id: "t1",
  from: { id: "wh", name: "Warehouse" },
  to: { id: "van2", name: "Van 2" },
  state: "asked",
  parts: 1,
  items: 2,
  short: 0,
  belowMinimum: false,
  restOf: null,
  askedByName: "Jo Marsh",
  askedAt: "2026-03-02T09:02:00.000Z",
  sentByName: null,
  sentAt: null,
  endedByName: null,
  endedAt: null,
  sendBy: ["usr_pat"],
  receiveBy: ["usr_dale", "usr_liam"],
  lines: [
    {
      partId: "cart",
      name: "Ceramic disc cartridge 35 mm",
      unit: null,
      quantity: 2,
      arrived: null,
      atFrom: 14,
      atTo: 0,
    },
  ],
  ...over,
});
const refused = (rule: string, message: string) =>
  Object.assign(new Error(message), { code: "conflict", details: { rule, message } });

let root: Root | null = null;
let box: HTMLElement;
async function mount(node: React.ReactNode) {
  box = document.body.appendChild(document.createElement("div"));
  root = createRoot(box);
  await act(async () => root?.render(node));
}
afterEach(async () => {
  await act(async () => root?.unmount());
  box.remove();
});
// A sheet is drawn outside the screen (a portal): everything is read off the page.
const said = () => document.body.textContent ?? "";
const controls = () => [
  ...document.body.querySelectorAll<HTMLElement>("button, [role=radio], [role=checkbox]"),
];
const named = (name: string) =>
  controls().find((b) => b.getAttribute("aria-label") === name || b.textContent?.trim() === name);
const press = (name: string) =>
  act(async () => {
    const found = named(name);
    if (!found) throw new Error(`Nothing to press called "${name}"`);
    found.click();
  });
const type = (value: string) =>
  act(async () => {
    const input = document.body.querySelector<HTMLInputElement>('input[inputmode="numeric"]');
    if (!input) throw new Error("No number field");
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });

function office(over: Partial<Record<keyof StockScreenHooks, unknown>> = {}) {
  const ask = vi.fn(async (_input: Record<string, unknown>) => transfer());
  const cancel = vi.fn(async (_input: Record<string, unknown>) => transfer({ state: "cancelled" }));
  const refetch = vi.fn(async () => ({}));
  const stock = {
    useStockList: () => ({ data: LIST, isPending: false, error: null, refetch }),
    useOpeningStock: () => ({ mutateAsync: vi.fn(), isPending: false }),
    useCorrectStock: () => ({ mutateAsync: vi.fn(), isPending: false }),
    useSetMinimum: () => ({ mutateAsync: vi.fn(), isPending: false }),
    useAskTransfer: () => ({ mutateAsync: ask, isPending: false }),
    useCancelTransfer: () => ({ mutateAsync: cancel, isPending: false }),
    useStaff: () => ({ data: STAFF, isPending: false, error: null }),
    ...over,
  } as unknown as StockScreenHooks;
  return { stock, ask, cancel, refetch };
}

describe("stock below minimum", () => {
  it("says where each part is short in the list of all places", async () => {
    const { stock } = office();
    await mount(<Stock stockkeeping={stock} />);
    expect(said()).toContain("Van 1: 3 · Van 2: none, minimum 2 · Warehouse: 14");
    expect(said()).toContain("Below minimum · 1");
  });

  it("suggests the place that can spare most and asks for the transfer, with Undo", async () => {
    const { stock, ask, cancel, refetch } = office();
    await mount(<Stock stockkeeping={stock} />);
    await press("Below minimum · 1");
    expect(said()).toContain("Van 2: none, minimum 2");
    expect(said()).not.toContain("PTFE tape");
    await press("Move stock in: Ceramic disc cartridge 35 mm, Van 2");
    expect(said()).toContain("Move stock to Van 2");
    // The Warehouse can spare six, Van 1 one: the Warehouse first, and the two Van 2 needs.
    expect(said()).toContain("14 on hand · Can spare 6 · minimum 8");
    expect(said()).toContain("3 on hand · Can spare 1 · minimum 2");
    expect(said()).toContain("Van 2 will have 2.");
    expect(said()).toContain("Pat MarshSends it from Warehouse");
    expect(said()).toContain("Dale Nguyen and Liam KellyReceive it in Van 2");
    await press("Ask for transfer");
    expect(ask).toHaveBeenCalledTimes(1);
    expect(ask.mock.calls[0]?.[0]).toMatchObject({
      fromId: "wh",
      toId: "van2",
      lines: [{ partId: "cart", quantity: 2 }],
    });
    expect(ask.mock.calls[0]?.[0]).not.toHaveProperty("anyway");
    expect(refetch).toHaveBeenCalled();
    expect(said()).toContain(
      "Transfer asked for: 2 Ceramic disc cartridge 35 mm from Warehouse to Van 2",
    );
    expect(said()).toContain("Pat Marsh to send");
    await press("Undo");
    expect(cancel).toHaveBeenCalledWith({ transferId: "t1" });
    expect(said()).not.toContain("Transfer asked for");
  });

  it("asks without a word when it leaves the other place below its own minimum", async () => {
    const { stock, ask } = office();
    await mount(<Stock stockkeeping={stock} />);
    await press("Below minimum · 1");
    await press("Move stock in: Ceramic disc cartridge 35 mm, Van 2");
    await type("7");
    expect(said()).not.toContain("below its minimum of 8.");
    expect(document.body.querySelector("[role=checkbox]")).toBeNull();
    await press("Ask for transfer");
    expect(ask.mock.calls[0]?.[0]).toMatchObject({
      fromId: "wh",
      lines: [{ partId: "cart", quantity: 7 }],
    });
    expect(ask.mock.calls[0]?.[0]).not.toHaveProperty("anyway");
  });

  it("says how many to order for a warehouse below its minimum, and not for a van", async () => {
    const short: StockList = {
      ...LIST,
      parts: LIST.parts.map((part) =>
        part.partId === "cart"
          ? {
              ...part,
              at: [
                { placeId: "van1", onHand: 3 },
                { placeId: "wh", onHand: 5 },
              ],
            }
          : part,
      ),
    };
    const { stock } = office({
      useStockList: () => ({ data: short, isPending: false, error: null, refetch: vi.fn() }),
    });
    await mount(<Stock stockkeeping={stock} />);
    await press("Below minimum · 2");
    expect(said()).toContain("Warehouse: 5, minimum 8 · 3 to order");
    expect(said()).toContain("Van 2: none, minimum 2");
    expect(said()).not.toContain("2 to order");
  });

  it("never asks for more than the place has", async () => {
    const { stock, ask } = office();
    await mount(<Stock stockkeeping={stock} />);
    await press("Below minimum · 1");
    await press("Move stock in: Ceramic disc cartridge 35 mm, Van 2");
    await type("15");
    expect(said()).toContain("Warehouse has 14 to give. Move 14 or fewer.");
    expect(document.body.querySelector("[role=checkbox]")).toBeNull();
    await press("Ask for transfer");
    expect(ask).not.toHaveBeenCalled();
  });

  it("follows the place chosen until a number is typed", async () => {
    const { stock, ask } = office();
    await mount(<Stock stockkeeping={stock} />);
    await press("Below minimum · 1");
    await press("Move stock in: Ceramic disc cartridge 35 mm, Van 2");
    // Van 1 can spare one: one is suggested, and Van 2 stays one short.
    const van1 = [...document.body.querySelectorAll("label")]
      .find((label) => label.textContent?.startsWith("Van 1"))
      ?.querySelector<HTMLElement>("[role=radio]");
    await act(async () => van1?.click());
    expect(said()).toContain("Van 2 will have 1, still 1 below its minimum.");
    await press("Ask for transfer");
    expect(ask.mock.calls[0]?.[0]).toMatchObject({
      fromId: "van1",
      lines: [{ partId: "cart", quantity: 1 }],
    });
  });

  it("shows the tool's refusal when the stock moved meanwhile, and reads the list again", async () => {
    const ask = vi.fn(async () => {
      throw refused("not_enough", "Warehouse has 1 of Ceramic disc cartridge 35 mm to give");
    });
    const { stock, refetch } = office({
      useAskTransfer: () => ({ mutateAsync: ask, isPending: false }),
    });
    await mount(<Stock stockkeeping={stock} />);
    await press("Below minimum · 1");
    await press("Move stock in: Ceramic disc cartridge 35 mm, Van 2");
    await press("Ask for transfer");
    expect(said()).toContain("Warehouse has 1 of Ceramic disc cartridge 35 mm to give");
    expect(refetch).toHaveBeenCalled();
    expect(said()).toContain("Move stock to Van 2");
  });

  it("says plainly that a transfer already sent is not undone from here", async () => {
    const cancel = vi.fn(async () => {
      throw refused("already_sent", "Pat Marsh has already sent this transfer");
    });
    const { stock } = office({
      useCancelTransfer: () => ({ mutateAsync: cancel, isPending: false }),
    });
    await mount(<Stock stockkeeping={stock} />);
    await press("Below minimum · 1");
    await press("Move stock in: Ceramic disc cartridge 35 mm, Van 2");
    await press("Ask for transfer");
    await press("Undo");
    expect(said()).toContain(
      "Pat Marsh has already sent this transfer. To put the parts back in Warehouse, cancel it in Transfers.",
    );
    expect(named("Undo")).toBeUndefined();
  });
});

describe("transfers", () => {
  function desk(open: Transfer[], ended: Transfer[] = []) {
    const send = vi.fn(async (_input: Record<string, unknown>) => transfer({ state: "sent" }));
    const receive = vi.fn(async (_input: Record<string, unknown>) =>
      transfer({ state: "received" }),
    );
    const cancel = vi.fn(async (_input: Record<string, unknown>) =>
      transfer({ state: "cancelled" }),
    );
    const refetch = vi.fn(async () => ({}));
    const stock = {
      useTransfers: () => ({
        data: { open, ended, truncated: false },
        isPending: false,
        error: null,
        refetch,
      }),
      useSendTransfer: () => ({ mutateAsync: send, isPending: false }),
      useReceiveTransfer: () => ({ mutateAsync: receive, isPending: false }),
      useCancelTransfer: () => ({ mutateAsync: cancel, isPending: false }),
      useStaff: () => ({ data: STAFF, isPending: false, error: null }),
    } as unknown as TransfersHooks;
    return { stock, send, receive, cancel, refetch };
  }
  const OPEN = "Open Warehouse to Van 2, 2 Ceramic disc cartridge 35 mm";

  it("lists what is not received yet with who it waits on, and marks one sent", async () => {
    const { stock, send, refetch } = desk([transfer()]);
    await mount(<Transfers stockkeeping={stock} />);
    expect(said()).toContain("Transfers not received yet");
    expect(said()).toContain("Warehouse to Van 2");
    expect(said()).toContain("Asked for by Jo Marsh");
    expect(said()).toContain("Pat Marsh to send");
    await press(OPEN);
    expect(said()).toContain("Parts to send");
    expect(said()).toContain("In Warehouse: 14 · In Van 2: none");
    await press("Mark transfer sent");
    expect(send).toHaveBeenCalledWith({ transferId: "t1" });
    expect(refetch).toHaveBeenCalled();
  });

  it("says which transfer is the rest of one sent with fewer than were asked for", async () => {
    const { stock } = desk([transfer({ restOf: "t0" })]);
    await mount(<Transfers stockkeeping={stock} />);
    expect(said()).toContain("Still to send · Asked for by Jo Marsh");
  });

  it("cancels one not sent at once, and asks before putting a sent one back", async () => {
    const first = desk([transfer()]);
    await mount(<Transfers stockkeeping={first.stock} />);
    await press(OPEN);
    await press("Cancel transfer");
    expect(first.cancel).toHaveBeenCalledWith({ transferId: "t1" });
    await act(async () => root?.unmount());
    box.remove();

    const sent = desk([
      transfer({ state: "sent", sentByName: "Pat Marsh", sentAt: "2026-03-02T10:00:00.000Z" }),
    ]);
    await mount(<Transfers stockkeeping={sent.stock} />);
    expect(said()).toContain("Dale Nguyen and Liam Kelly to receive");
    await press(OPEN);
    await press("Cancel transfer");
    expect(sent.cancel).not.toHaveBeenCalled();
    expect(said()).toContain(
      "It has been sent. Cancelling puts 2 Ceramic disc cartridge 35 mm back in Warehouse.",
    );
    const confirm = controls().filter((c) => c.textContent?.trim() === "Cancel transfer");
    await act(async () => confirm[confirm.length - 1]?.click());
    expect(sent.cancel).toHaveBeenCalledWith({ transferId: "t1", putBack: true });
  });

  it("marks a sent one received, and shows a refusal", async () => {
    const { stock, receive } = desk([transfer({ state: "sent", sentByName: "Pat Marsh" })]);
    receive.mockRejectedValueOnce(
      refused("already_returned", "This transfer was cancelled and its parts were put back"),
    );
    await mount(<Transfers stockkeeping={stock} />);
    await press(OPEN);
    await press("Mark transfer received");
    expect(receive).toHaveBeenCalledWith({ transferId: "t1" });
    expect(said()).toContain("This transfer was cancelled and its parts were put back");
  });

  it("says what came short of one received, and when nothing is waiting", async () => {
    const { stock } = desk(
      [],
      [
        transfer({
          state: "received",
          short: 1,
          sentByName: "Pat Marsh",
          endedAt: "2026-03-02T14:05:00.000Z",
          lines: [{ ...transfer().lines[0], arrived: 1, atFrom: null, atTo: null } as never],
        }),
      ],
    );
    await mount(<Transfers stockkeeping={stock} />);
    expect(said()).toContain("Every transfer is received");
    expect(said()).toContain("1 Ceramic disc cartridge 35 mm short");
    expect(said()).toContain("Sent by Pat Marsh");
    expect(said()).toContain("Received");
    await press(OPEN);
    expect(said()).toContain("1 of 2 arrived");
    expect(named("Mark transfer sent")).toBeUndefined();
    expect(named("Cancel transfer")).toBeUndefined();
  });
});

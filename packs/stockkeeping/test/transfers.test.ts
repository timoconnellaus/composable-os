// Minimums and transfers against the SDK's test host (ADR 1890): what a tool refuses and what the
// lists say. That sending and receiving move the stock is the host's (`stockMoves`), tested
// against the real host in apps/runner/test/stockkeeping.test.ts; here `held` is what each place
// holds and a test moves it by hand where the host would.
import { createTestHost, type TestHost } from "@composable-os/sdk/testing";
import { beforeEach, describe, expect, it } from "vitest";
import { PART, PLACE } from "../host.ts";
import stock from "../index.ts";
import {
  canGive,
  isBelow,
  leavesBelow,
  needs,
  type PlaceStock,
  spare,
  suggestMove,
} from "../minimums.ts";
import { ARRIVAL, ARRIVAL_LINE, MINIMUM, TRANSFER, TRANSFER_LINE } from "../transfers.ts";

const JO = { kind: "staff", userId: "usr_jo", name: "Jo" } as const;
const PAT = { kind: "staff", userId: "usr_pat", name: "Pat" } as const;
const WAREHOUSE = "rec_warehouse";
const VAN = "rec_van";
const HOSE = "rec_hose";
const TRAP = "rec_trap";

let host: TestHost;
let held: Map<string, number>;
const key = (place: string, part: string) => `${place}|${part}`;

beforeEach(() => {
  held = new Map([
    [key(WAREHOUSE, HOSE), 10],
    [key(VAN, HOSE), 1],
    [key(WAREHOUSE, TRAP), 3],
  ]);
  host = createTestHost(stock, {
    records: {
      [PLACE]: [
        { id: WAREHOUSE, name: "Warehouse", kind: "warehouse", inUse: true },
        { id: VAN, name: "Van 2", kind: "vehicle", inUse: true },
      ],
      [PART]: [
        { id: HOSE, name: "Flexi hose 450 mm", code: "FH450", unit: null },
        { id: TRAP, name: "PVC trap 50 mm", code: null, unit: null },
      ],
      "stockkeeping.holder": [
        { id: "rec_h1", name: "Warehouse", place: WAREHOUSE, staff: PAT.userId },
      ],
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
    },
  });
});

interface Transfer {
  id: string;
  state: string;
  parts: number;
  items: number;
  short: number;
  belowMinimum: boolean;
  askedByName: string | null;
  sentByName: string | null;
  endedByName: string | null;
  sendBy: string[];
  receiveBy: string[];
  lines: { partId: string; quantity: number; arrived: number | null; atFrom: number | null }[];
}
let keys = 0;
const ask = (
  quantity: number,
  extra: Record<string, unknown> = {},
  caller: typeof JO | typeof PAT = JO,
) =>
  host.runTool<Transfer>(
    "askTransfer",
    {
      fromId: WAREHOUSE,
      toId: VAN,
      lines: [{ partId: HOSE, quantity }],
      requestId: `request-${++keys}`,
      ...extra,
    },
    { caller },
  );
const rule = async (call: Promise<unknown>) => {
  try {
    await call;
  } catch (error) {
    return (error as { details?: Record<string, unknown> }).details ?? { code: String(error) };
  }
  throw new Error("expected a refusal");
};
const rows = (object: string) => [...(host.records.get(object)?.values() ?? [])];
/** Puts a record straight in the fake host, as a call that died left it. */
function leftBehind(object: string, row: Record<string, unknown> & { id: string }) {
  if (!host.records.has(object)) host.records.set(object, new Map());
  host.records.get(object)?.set(row.id, row);
}
const listed = async () =>
  (
    await host.runTool<{
      parts: {
        partId: string;
        minimums: { placeId: string; minimum: number }[];
        moving: { placeId: string; in: number; out: number }[];
      }[];
    }>("stockList", {}, { caller: JO })
  ).parts.find((p) => p.partId === HOSE);

describe("the sums", () => {
  const at = (onHand: number, minimum: number, moving: Partial<PlaceStock> = {}): PlaceStock => ({
    onHand,
    minimum,
    in: 0,
    out: 0,
    ...moving,
  });
  it("say what a place needs and can give, counting what is moving", () => {
    expect([isBelow(at(1, 4)), needs(at(1, 4)), needs(at(1, 4, { in: 2 }))]).toEqual([true, 3, 1]);
    // Enough is on its way: still below now, and needing nothing more.
    expect([isBelow(at(1, 4, { in: 3 })), needs(at(1, 4, { in: 3 }))]).toEqual([true, 0]);
    // At its minimum now and asked to give some: below once they have gone.
    expect(isBelow(at(4, 4, { out: 1 }))).toBe(true);
    expect(isBelow(at(0, 0))).toBe(false);
    expect([canGive(at(8, 5, { out: 2 })), spare(at(8, 5, { out: 2 }))]).toEqual([6, 1]);
    expect([leavesBelow(at(8, 5), 3), leavesBelow(at(8, 5), 4), leavesBelow(at(8, 0), 8)]).toEqual([
      false,
      true,
      false,
    ]);
  });
  it("suggest the place that can spare most, and no more than it can spare", () => {
    const others = [
      { placeId: "a", stock: at(5, 4) },
      { placeId: "b", stock: at(14, 8) },
      { placeId: "c", stock: at(0, 2) },
    ];
    const suggested = suggestMove(at(0, 2), others);
    expect(suggested).toMatchObject({ from: "b", quantity: 2 });
    expect(suggested.sources.map((s) => s.placeId)).toEqual(["b", "a"]);
    expect(suggestMove(at(0, 9), others)).toMatchObject({ from: "b", quantity: 6 });
    // Nowhere can spare any: no place is chosen for the office.
    expect(suggestMove(at(0, 2), [{ placeId: "a", stock: at(4, 4) }])).toMatchObject({
      from: null,
      quantity: 2,
    });
    expect(suggestMove(at(0, 2), []).sources).toEqual([]);
  });
});

describe("a minimum", () => {
  it("is one for a part at a place, changed and cleared", async () => {
    const set = (minimum: number) =>
      host.runTool("setMinimum", { placeId: VAN, partId: HOSE, minimum }, { caller: JO });
    await set(4);
    await set(3);
    expect(rows(MINIMUM)).toHaveLength(1);
    expect((await listed())?.minimums).toEqual([{ placeId: VAN, minimum: 3 }]);
    await set(0);
    expect((await listed())?.minimums).toEqual([]);
  });
});

describe("asking for a transfer", () => {
  it("makes one with its parts, once for a key, and says who holds each place", async () => {
    const first = await ask(2, { requestId: "request-same" });
    const again = await ask(2, { requestId: "request-same" });
    expect(again.id).toBe(first.id);
    expect(rows(TRANSFER)).toHaveLength(1);
    expect(rows(TRANSFER_LINE)).toHaveLength(1);
    expect(first).toMatchObject({
      state: "asked",
      parts: 1,
      items: 2,
      askedByName: "Jo",
      sendBy: [PAT.userId],
      receiveBy: [],
    });
    expect(first.lines).toMatchObject([{ partId: HOSE, quantity: 2, atFrom: 10, arrived: null }]);
    expect((await listed())?.moving).toEqual([
      { placeId: VAN, in: 2, out: 0 },
      { placeId: WAREHOUSE, in: 0, out: 2 },
    ]);
  });

  it("finishes one a call left without its parts, and shows none until then", async () => {
    leftBehind(TRANSFER, {
      id: "rec_left",
      from: WAREHOUSE,
      to: VAN,
      state: "asked",
      askedBy: JO.userId,
      asked: "c4639b87-bf564869-10",
      requestKey: "request-left",
    });
    const open = () =>
      host.runTool<{ open: Transfer[] }>("transfers", {}, { caller: JO }).then((t) => t.open);
    expect(await open()).toEqual([]);
    expect(
      await rule(host.runTool("sendTransfer", { transferId: "rec_left" }, { caller: PAT })),
    ).toBeDefined();
    const finished = await ask(2, { requestId: "request-left" });
    expect(finished.id).toBe("rec_left");
    expect((await open()).map((t) => t.id)).toEqual(["rec_left"]);
    // Someone else's key, or the same key for other places, is refused.
    await expect(ask(2, { requestId: "request-left" }, PAT)).rejects.toThrow(/another transfer/);
  });

  it("refuses the same place twice, a part twice and more than the place has to give", async () => {
    await expect(ask(1, { toId: WAREHOUSE })).rejects.toThrow(/two different places/);
    await expect(
      ask(1, {
        lines: [
          { partId: HOSE, quantity: 1 },
          { partId: HOSE, quantity: 2 },
        ],
      }),
    ).rejects.toThrow(/each part once/);
    expect(await rule(ask(11))).toMatchObject({ rule: "not_enough", canGive: 10 });
    await ask(4);
    expect(await rule(ask(7))).toMatchObject({ rule: "not_enough", canGive: 6 });
    expect(rows(TRANSFER)).toHaveLength(1);
  });

  it("refuses a key used for other parts or numbers, and a place no longer in use", async () => {
    const first = await ask(2, { requestId: "request-same" });
    // The same key never asks for anything that was not judged when it was made.
    await expect(ask(9, { requestId: "request-same" })).rejects.toThrow(/another transfer/);
    await expect(
      ask(2, { requestId: "request-same", lines: [{ partId: TRAP, quantity: 2 }] }),
    ).rejects.toThrow(/another transfer/);
    expect(rows(TRANSFER_LINE)).toMatchObject([{ part: HOSE, quantity: 2 }]);
    expect((await ask(2, { requestId: "request-same" })).id).toBe(first.id);
    const van = host.records.get(PLACE)?.get(VAN);
    if (van) van.inUse = false;
    expect(await rule(ask(1))).toMatchObject({ rule: "not_in_use" });
    expect(rows(TRANSFER)).toHaveLength(1);
  });

  it("refuses one that leaves the place below its minimum unless asked for anyway", async () => {
    await host.runTool(
      "setMinimum",
      { placeId: WAREHOUSE, partId: HOSE, minimum: 8 },
      { caller: JO },
    );
    expect(await rule(ask(3))).toMatchObject({ rule: "below_minimum", left: 7, minimum: 8 });
    expect((await ask(2)).belowMinimum).toBe(false);
    expect((await ask(1, { anyway: true })).belowMinimum).toBe(true);
    // Anyway never takes more than there is.
    expect(await rule(ask(8, { anyway: true }))).toMatchObject({ rule: "not_enough", canGive: 7 });
  });
});

describe("taking one back, sending and receiving", () => {
  /** What the host does as a transfer is sent: its parts leave the place. */
  const leave = (transfer: Transfer) => {
    for (const line of transfer.lines) {
      held.set(
        key(WAREHOUSE, line.partId),
        (held.get(key(WAREHOUSE, line.partId)) ?? 0) - line.quantity,
      );
    }
  };
  const send = (transferId: string) =>
    host.runTool<Transfer>("sendTransfer", { transferId }, { caller: PAT });
  const cancel = (transferId: string, putBack?: boolean) =>
    host.runTool<Transfer>(
      "cancelTransfer",
      { transferId, ...(putBack ? { putBack } : {}) },
      { caller: JO },
    );

  it("judges the minimum again as it is sent", async () => {
    await host.runTool(
      "setMinimum",
      { placeId: WAREHOUSE, partId: HOSE, minimum: 8 },
      { caller: JO },
    );
    const asked = await ask(2);
    expect(asked.belowMinimum).toBe(false);
    // A part was used from the warehouse since: sending now leaves it with 7.
    held.set(key(WAREHOUSE, HOSE), 9);
    expect(await rule(send(asked.id))).toMatchObject({
      rule: "below_minimum",
      partId: HOSE,
      left: 7,
      minimum: 8,
    });
    expect(rows(TRANSFER)).toMatchObject([{ state: "asked" }]);
    const sent = await host.runTool<Transfer>(
      "sendTransfer",
      { transferId: asked.id, anyway: true },
      { caller: PAT },
    );
    expect(sent).toMatchObject({ state: "sent", belowMinimum: true });
  });

  it("cancels one not sent, once, and it is no longer moving or sendable", async () => {
    const asked = await ask(2);
    expect(await cancel(asked.id)).toMatchObject({ state: "cancelled", endedByName: "Jo" });
    expect((await cancel(asked.id)).state).toBe("cancelled");
    expect((await listed())?.moving).toEqual([]);
    expect(await rule(send(asked.id))).toMatchObject({ rule: "cancelled" });
    expect(rows(ARRIVAL)).toEqual([]);
  });

  it("refuses to take back one already sent, naming who sent it, unless it is put back", async () => {
    const asked = await ask(2);
    const sent = await send(asked.id);
    leave(sent);
    expect(sent).toMatchObject({ state: "sent", sentByName: "Pat" });
    expect((await send(asked.id)).state).toBe("sent");
    // On its way: coming in to the van, and no longer asked to leave the warehouse.
    expect((await listed())?.moving).toEqual([{ placeId: VAN, in: 2, out: 0 }]);
    expect(await rule(cancel(asked.id))).toMatchObject({
      rule: "already_sent",
      sentByName: "Pat",
    });
    expect(rows(ARRIVAL)).toEqual([]);
    const back = await cancel(asked.id, true);
    expect(back).toMatchObject({ state: "returned", endedByName: "Jo", short: 0 });
    expect(rows(ARRIVAL)).toMatchObject([{ place: WAREHOUSE, kind: "returned", state: "arrived" }]);
    expect(rows(ARRIVAL_LINE)).toMatchObject([{ part: HOSE, quantity: 2 }]);
    expect((await cancel(asked.id, true)).state).toBe("returned");
    expect(rows(ARRIVAL)).toHaveLength(1);
    expect(
      await rule(host.runTool("receiveTransfer", { transferId: asked.id }, { caller: JO })),
    ).toMatchObject({ rule: "already_returned" });
    expect((await listed())?.moving).toEqual([]);
  });

  it("receives what arrived, says what came short, and ends once", async () => {
    const asked = await ask(3, {
      lines: [
        { partId: HOSE, quantity: 3 },
        { partId: TRAP, quantity: 2 },
      ],
    });
    const receive = (arrived?: { partId: string; quantity: number }[]) =>
      host.runTool<Transfer>(
        "receiveTransfer",
        { transferId: asked.id, ...(arrived ? { arrived } : {}) },
        { caller: JO },
      );
    expect(await rule(receive())).toMatchObject({ rule: "not_sent" });
    leave(await send(asked.id));
    await expect(receive([{ partId: HOSE, quantity: 4 }])).rejects.toThrow(/Only 3 were sent/);
    await expect(receive([{ partId: "rec_other", quantity: 1 }])).rejects.toThrow(/not in this/);
    // No trap arrived and one hose is missing: one line, for the two hoses that came.
    const received = await receive([
      { partId: HOSE, quantity: 2 },
      { partId: TRAP, quantity: 0 },
    ]);
    expect(received).toMatchObject({ state: "received", short: 3, endedByName: "Jo" });
    expect(received.lines.map((l) => [l.partId, l.arrived])).toEqual([
      [HOSE, 2],
      [TRAP, 0],
    ]);
    expect(rows(ARRIVAL)).toMatchObject([{ place: VAN, kind: "received", state: "arrived" }]);
    expect(rows(ARRIVAL_LINE)).toMatchObject([{ part: HOSE, quantity: 2 }]);
    expect((await receive()).short).toBe(3);
    expect(rows(ARRIVAL_LINE)).toHaveLength(1);
    expect(await rule(cancel(asked.id, true))).toMatchObject({ rule: "already_received" });
    const lists = await host.runTool<{ open: Transfer[]; ended: Transfer[] }>(
      "transfers",
      {},
      { caller: JO },
    );
    expect(lists.open).toEqual([]);
    expect(lists.ended.map((t) => [t.id, t.state])).toEqual([[asked.id, "received"]]);
  });

  it("finishes an arrival a call left half made, with the numbers asked for now", async () => {
    const asked = await ask(3);
    leave(await send(asked.id));
    leftBehind(ARRIVAL, {
      id: "rec_arr",
      transfer: asked.id,
      place: VAN,
      kind: "received",
      state: "arriving",
      at: new Date(Date.now() - 5 * 60_000).toISOString(),
    });
    leftBehind(ARRIVAL_LINE, {
      id: "rec_al",
      arrival: "rec_arr",
      part: HOSE,
      quantity: 1,
    });
    // Cancelled instead: the arrival left behind had moved nothing, and is taken as a put-back.
    const back = await cancel(asked.id, true);
    expect(back.state).toBe("returned");
    expect(rows(ARRIVAL)).toMatchObject([
      { id: "rec_arr", place: WAREHOUSE, kind: "returned", state: "arrived" },
    ]);
    expect(rows(ARRIVAL_LINE)).toMatchObject([{ id: "rec_al", quantity: 3 }]);
  });

  it("shows one that ended and was never marked among the ended, and marks it", async () => {
    const asked = await ask(3);
    leave(await send(asked.id));
    // The call that received it died before it wrote how the transfer ended.
    leftBehind(ARRIVAL, {
      id: "rec_arr",
      transfer: asked.id,
      place: VAN,
      kind: "received",
      state: "arrived",
      byName: "Jo",
      at: "2026-03-02T10:00:00.000Z",
    });
    leftBehind(ARRIVAL_LINE, { id: "rec_al", arrival: "rec_arr", part: HOSE, quantity: 2 });
    const lists = () =>
      host.runTool<{ open: Transfer[]; ended: Transfer[] }>("transfers", {}, { caller: JO });
    expect((await lists()).open).toEqual([]);
    expect((await lists()).ended).toMatchObject([{ id: asked.id, state: "received", short: 1 }]);
    expect(await rule(cancel(asked.id, true))).toMatchObject({ rule: "already_received" });
    expect(rows(TRANSFER)).toMatchObject([
      { outcome: "received", endedByName: "Jo", endedAt: "2026-03-02T10:00:00.000Z", short: 1 },
    ]);
    expect((await lists()).ended).toHaveLength(1);
  });

  it("stays ended when its arrival's record is gone: nothing arrives twice", async () => {
    const asked = await ask(3);
    leave(await send(asked.id));
    const receive = () =>
      host.runTool<Transfer>("receiveTransfer", { transferId: asked.id }, { caller: JO });
    expect((await receive()).state).toBe("received");
    host.records.get(ARRIVAL)?.clear();
    host.records.get(ARRIVAL_LINE)?.clear();
    expect((await receive()).state).toBe("received");
    expect(rows(ARRIVAL)).toEqual([]);
    expect(await rule(cancel(asked.id, true))).toMatchObject({ rule: "already_received" });
    expect(rows(ARRIVAL)).toEqual([]);
    const lists = await host.runTool<{ open: Transfer[]; ended: Transfer[] }>(
      "transfers",
      {},
      { caller: JO },
    );
    expect(lists.open).toEqual([]);
    expect(lists.ended).toMatchObject([{ state: "received", endedByName: "Jo" }]);
  });

  it("leaves an arrival someone is making this minute alone", async () => {
    const asked = await ask(3);
    leave(await send(asked.id));
    leftBehind(ARRIVAL, {
      id: "rec_arr",
      transfer: asked.id,
      place: VAN,
      kind: "received",
      state: "arriving",
      at: new Date().toISOString(),
    });
    expect(await rule(cancel(asked.id, true))).toMatchObject({ rule: "ending" });
    // Received instead, the same minute: left alone too, so two calls never mix their numbers.
    expect(
      await rule(host.runTool("receiveTransfer", { transferId: asked.id }, { caller: JO })),
    ).toMatchObject({ rule: "ending" });
    expect(rows(ARRIVAL_LINE)).toEqual([]);
  });
});

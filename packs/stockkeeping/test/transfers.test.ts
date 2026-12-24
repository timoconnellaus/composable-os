// Minimums and transfers against the SDK's test host (ADR 1890): what a tool refuses and what the
// lists say. That sending and receiving move the stock is the host's (`stockMoves`), tested
// against the real host in apps/runner/test/stockkeeping.test.ts; here `held` is what each place
// holds and a test moves it by hand where the host would.
import { createTestHost, type TestHost } from "@composable-os/sdk/testing";
import { beforeEach, describe, expect, it } from "vitest";
import { belowWords, rowsBelow, toOrderWords } from "../client/index.ts";
import { PART, PLACE } from "../host.ts";
import stock from "../index.ts";
import { canGive, isBelow, needs, type PlaceStock, spare, suggestMove } from "../minimums.ts";
import {
  ARRIVAL,
  ARRIVAL_LINE,
  MINIMUM,
  TRANSFER,
  TRANSFER_LINE,
  UNRECEIVE,
  UNRECEIVE_LINE,
} from "../transfers.ts";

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
    // Asked for more than it holds: short by what it cannot send, with no minimum at all.
    expect([isBelow(at(1, 0, { out: 3 })), needs(at(1, 0, { out: 3 }))]).toEqual([true, 2]);
    expect([canGive(at(8, 5, { out: 2 })), spare(at(8, 5, { out: 2 }))]).toEqual([6, 1]);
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

  it("is never held up by a minimum, and never takes more than there is", async () => {
    await host.runTool(
      "setMinimum",
      { placeId: WAREHOUSE, partId: HOSE, minimum: 8 },
      { caller: JO },
    );
    expect(await ask(3)).toMatchObject({ state: "asked", belowMinimum: false });
    expect(await rule(ask(8))).toMatchObject({ rule: "not_enough", canGive: 7 });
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

  it("sends below a minimum without a word, and keeps that it did", async () => {
    await host.runTool(
      "setMinimum",
      { placeId: WAREHOUSE, partId: HOSE, minimum: 8 },
      { caller: JO },
    );
    const asked = await ask(3);
    expect(await send(asked.id)).toMatchObject({ state: "sent", belowMinimum: true });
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

describe("a place with fewer than were asked for", () => {
  const send = (transferId: string) =>
    host.runTool<Transfer & { restOf: string | null }>(
      "sendTransfer",
      { transferId },
      { caller: PAT },
    );
  const open = async () =>
    (
      await host.runTool<{ open: (Transfer & { restOf: string | null })[] }>(
        "transfers",
        {},
        { caller: JO },
      )
    ).open;

  it("sends what it has, and the rest stays asked for as a transfer of its own", async () => {
    const asked = await ask(5);
    held.set(key(WAREHOUSE, HOSE), 2);
    const sent = await send(asked.id);
    expect(sent).toMatchObject({ state: "sent", parts: 1, items: 2, restOf: null });
    expect(sent.lines).toMatchObject([{ partId: HOSE, quantity: 2 }]);
    held.set(key(WAREHOUSE, HOSE), 0);
    const rest = (await open()).find((t) => t.restOf === asked.id);
    expect(rest).toMatchObject({ state: "asked", items: 3, askedByName: "Jo" });
    expect(rest?.lines).toMatchObject([{ partId: HOSE, quantity: 3 }]);
    // 2 on their way and 3 still asked for: the van is promised all 5.
    expect((await listed())?.moving).toEqual([
      { placeId: VAN, in: 5, out: 0 },
      { placeId: WAREHOUSE, in: 0, out: 3 },
    ]);
    // Sent again, nothing changes: one rest, the same numbers.
    expect((await send(asked.id)).items).toBe(2);
    expect(rows(TRANSFER)).toHaveLength(2);
    // The rest cannot go while the place has none, and goes when it has.
    expect(await rule(send(rest?.id ?? ""))).toMatchObject({ rule: "not_enough", onHand: 0 });
    held.set(key(WAREHOUSE, HOSE), 3);
    expect(await send(rest?.id ?? "")).toMatchObject({ state: "sent", items: 3 });
    expect(rows(TRANSFER)).toHaveLength(2);
  });

  it("leaves a part it has none of wholly to the rest", async () => {
    const asked = await ask(0, {
      lines: [
        { partId: HOSE, quantity: 2 },
        { partId: TRAP, quantity: 3 },
      ],
    });
    held.set(key(WAREHOUSE, TRAP), 0);
    const sent = await send(asked.id);
    expect(sent.lines).toMatchObject([{ partId: HOSE, quantity: 2 }]);
    const rest = (await open()).find((t) => t.restOf === asked.id);
    expect(rest?.lines).toMatchObject([{ partId: TRAP, quantity: 3 }]);
  });

  it("works the numbers out again after a send that died halfway", async () => {
    const asked = await ask(5);
    // A try that found 2, wrote the line and the rest, and died before the move.
    const line = rows(TRANSFER_LINE).find((l) => l.transfer === asked.id);
    if (line) Object.assign(line, { quantity: 2, asked: 5 });
    leftBehind(TRANSFER, {
      id: "rec_rest",
      name: "Warehouse to Van 2",
      from: WAREHOUSE,
      to: VAN,
      state: "asked",
      requestKey: `rest-${asked.id}`,
      restOf: asked.id,
    });
    leftBehind(TRANSFER_LINE, {
      id: "rec_restline",
      name: "Flexi hose 450 mm",
      transfer: "rec_rest",
      part: HOSE,
      quantity: 3,
    });
    // Not shown while it is not ready.
    expect(await open()).toHaveLength(1);
    // Now the place has 4: 4 go and 1 is left.
    held.set(key(WAREHOUSE, HOSE), 4);
    expect((await send(asked.id)).items).toBe(4);
    const rest = (await open()).find((t) => t.restOf === asked.id);
    expect(rest).toMatchObject({ id: "rec_rest", items: 1 });
  });
});

describe("the one who holds a place", () => {
  const SAM = { kind: "staff", userId: "usr_sam", name: "Sam" } as const;
  type Mine = { transfer: Transfer; undoUntil: string };
  const mine = <T>(tool: string, transferId: string, caller: typeof SAM | typeof PAT, extra = {}) =>
    host.runTool<T>(tool, { transferId, ...extra }, { caller });
  /** What the host does as stock moves: the fake keeps no ledger. */
  const move = (place: string, part: string, by: number) =>
    held.set(key(place, part), (held.get(key(place, part)) ?? 0) + by);
  beforeEach(() => {
    leftBehind("stockkeeping.holder", {
      id: "rec_h2",
      name: "Van 2",
      place: VAN,
      staff: SAM.userId,
    });
  });

  it("sees only what leaves or comes to their place, and not what the other place holds", async () => {
    await ask(2);
    await ask(1, { fromId: VAN, toId: WAREHOUSE });
    const sam = await host.runTool<{ placeIds: string[]; open: Transfer[] }>(
      "myTransfers",
      {},
      { caller: SAM },
    );
    expect(sam.placeIds).toEqual([VAN]);
    expect(sam.open).toHaveLength(2);
    const coming = sam.open.find((t) => t.lines[0]?.quantity === 2);
    expect(coming?.lines[0]).toMatchObject({ atFrom: null, atTo: 1 });
    expect(
      (await host.runTool<{ open: Transfer[] }>("myTransfers", {}, { caller: JO })).open,
    ).toEqual([]);
  });

  it("sends from their own place only, and undoes their own send by asking again", async () => {
    const asked = await ask(2);
    await expect(mine("sendMine", asked.id, SAM)).rejects.toMatchObject({ code: "forbidden" });
    const sent = await mine<Mine>("sendMine", asked.id, PAT);
    move(WAREHOUSE, HOSE, -2);
    expect(sent.transfer).toMatchObject({ state: "sent", sentByName: "Pat" });
    expect(Date.parse(sent.undoUntil)).toBeGreaterThan(Date.now());
    const again = await mine<Transfer>("undoSendMine", asked.id, PAT);
    move(WAREHOUSE, HOSE, 2);
    expect(again).toMatchObject({ state: "asked", items: 2, askedByName: "Jo" });
    expect(again.id).not.toBe(asked.id);
    expect(rows(ARRIVAL)).toMatchObject([{ kind: "returned", state: "arrived", place: WAREHOUSE }]);
    // Undone again, the same transfer is answered and nothing more moves.
    expect((await mine<Transfer>("undoSendMine", asked.id, PAT)).id).toBe(again.id);
    expect(rows(TRANSFER)).toHaveLength(2);
    expect(rows(ARRIVAL)).toHaveLength(1);
  });

  it("does not undo a send someone else made, one received, or one sent long ago", async () => {
    const first = await ask(1);
    await host.runTool("sendTransfer", { transferId: first.id }, { caller: JO });
    await expect(mine("undoSendMine", first.id, PAT)).rejects.toMatchObject({ code: "forbidden" });
    const second = await ask(1);
    await mine("sendMine", second.id, PAT);
    await mine("receiveMine", second.id, SAM);
    expect(await rule(mine("undoSendMine", second.id, PAT))).toMatchObject({
      rule: "already_received",
    });
    const third = await ask(1);
    await mine("sendMine", third.id, PAT);
    const row = host.records.get(TRANSFER)?.get(third.id);
    if (row) row.sentAt = new Date(Date.now() - 11 * 60_000).toISOString();
    expect(await rule(mine("undoSendMine", third.id, PAT))).toMatchObject({
      rule: "undo_too_late",
    });
    // Later it is taken back by cancelling, which the holder may do.
    expect(await mine<Transfer>("cancelMine", third.id, PAT)).toMatchObject({ state: "returned" });
    await expect(mine("cancelMine", third.id, SAM)).rejects.toMatchObject({ code: "forbidden" });
    expect(await rule(mine("cancelMine", (await ask(1)).id, PAT))).toMatchObject({
      rule: "not_sent",
    });
  });

  it("leaves a transfer another call is sending alone for a minute, then takes it", async () => {
    const asked = await ask(2);
    const row = host.records.get(TRANSFER)?.get(asked.id);
    if (row) Object.assign(row, { token: "another-call", tokenAt: new Date().toISOString() });
    expect(await rule(mine("sendMine", asked.id, PAT))).toMatchObject({ rule: "sending" });
    expect(row?.state).toBe("asked");
    if (row) row.tokenAt = new Date(Date.now() - 61_000).toISOString();
    expect((await mine<Mine>("sendMine", asked.id, PAT)).transfer.state).toBe("sent");
    // A send the place refuses holds nothing: the next try goes when the place has some.
    const none = await ask(1, { lines: [{ partId: TRAP, quantity: 1 }] });
    held.set(key(WAREHOUSE, TRAP), 0);
    expect(await rule(mine("sendMine", none.id, PAT))).toMatchObject({ rule: "not_enough" });
    held.set(key(WAREHOUSE, TRAP), 3);
    expect((await mine<Mine>("sendMine", none.id, PAT)).transfer.state).toBe("sent");
  });

  it("answers the holder without what the other place holds, and never revives a cancel", async () => {
    const asked = await ask(2);
    const sent = await mine<Mine>("sendMine", asked.id, PAT);
    expect(sent.transfer.lines[0]).toMatchObject({ atFrom: 10, atTo: null });
    expect(await mine<Transfer>("cancelMine", asked.id, PAT)).toMatchObject({ state: "returned" });
    expect(await rule(mine("undoSendMine", asked.id, PAT))).toMatchObject({
      rule: "already_returned",
    });
    expect(rows(TRANSFER)).toHaveLength(1);
  });

  it("receives at their own place only, and undoes the receipt so it can arrive again", async () => {
    const asked = await ask(4);
    await mine("sendMine", asked.id, PAT);
    move(WAREHOUSE, HOSE, -4);
    await expect(mine("receiveMine", asked.id, PAT)).rejects.toMatchObject({ code: "forbidden" });
    const got = await mine<Mine>("receiveMine", asked.id, SAM, {
      arrived: [{ partId: HOSE, quantity: 3 }],
    });
    move(VAN, HOSE, 3);
    expect(got.transfer).toMatchObject({ state: "received", short: 1, endedByName: "Sam" });
    await expect(mine("undoReceiveMine", asked.id, PAT)).rejects.toMatchObject({
      code: "forbidden",
    });
    const undone = await mine<Transfer>("undoReceiveMine", asked.id, SAM);
    move(VAN, HOSE, -3);
    expect(undone).toMatchObject({ state: "sent", short: 0, endedByName: null });
    expect(undone.lines).toMatchObject([{ quantity: 4, arrived: null }]);
    expect(rows(UNRECEIVE)).toMatchObject([{ state: "undone", place: VAN, finished: true }]);
    expect(rows(UNRECEIVE_LINE)).toMatchObject([{ part: HOSE, quantity: 3 }]);
    // Undone again, nothing more comes off.
    expect((await mine<Transfer>("undoReceiveMine", asked.id, SAM)).state).toBe("sent");
    expect(rows(UNRECEIVE)).toHaveLength(1);
    // All 4 can arrive this time.
    const again = await mine<Mine>("receiveMine", asked.id, SAM);
    expect(again.transfer).toMatchObject({ state: "received", short: 0 });
    expect(rows(ARRIVAL)).toHaveLength(2);
  });

  it("finishes an undone receipt a call left halfway, and refuses one made long ago", async () => {
    const asked = await ask(2);
    await mine("sendMine", asked.id, PAT);
    await mine("receiveMine", asked.id, SAM);
    const arrival = rows(ARRIVAL)[0] as { id: string; at: string; transfer: string | null };
    // Died after the parts came off and the arrival let go.
    leftBehind(UNRECEIVE, {
      id: "rec_undo",
      name: "Warehouse to Van 2",
      transfer: asked.id,
      arrival: arrival.id,
      place: VAN,
      state: "undone",
      by: SAM.userId,
      finished: false,
    });
    arrival.transfer = null;
    expect((await mine<Transfer>("undoReceiveMine", asked.id, SAM)).state).toBe("sent");
    expect(rows(UNRECEIVE)).toMatchObject([{ finished: true }]);

    await mine("receiveMine", asked.id, SAM);
    const second = rows(ARRIVAL).find((a) => a.transfer === asked.id);
    if (second) second.at = new Date(Date.now() - 11 * 60_000).toISOString();
    expect(await rule(mine("undoReceiveMine", asked.id, SAM))).toMatchObject({
      rule: "undo_too_late",
    });
  });

  type ToAsk = {
    from: { id: string; name: string | null } | null;
    parts: { id: string; onHand: number; atFrom: number; asked: number }[];
  };
  const askMine = (quantity: number, caller: typeof SAM | typeof PAT = SAM, extra = {}) =>
    host.runTool<Transfer>(
      "askMine",
      {
        toId: VAN,
        lines: [{ partId: HOSE, quantity }],
        requestId: `mine-${quantity}-${caller.userId}`,
        ...extra,
      },
      { caller },
    );

  it("asks the warehouse for parts for their own place, whatever the warehouse holds", async () => {
    // Someone who does not hold the van cannot ask for it, nor read what it could ask for.
    await expect(askMine(2, PAT)).rejects.toMatchObject({ code: "forbidden" });
    await expect(
      host.runTool("partsToAsk", { placeId: VAN }, { caller: PAT }),
    ).rejects.toMatchObject({ code: "forbidden" });
    // Only a warehouse is asked.
    expect(await rule(askMine(2, SAM, { fromId: VAN }))).toMatchObject({ rule: "not_a_warehouse" });

    const made = await askMine(2);
    expect(made).toMatchObject({ state: "asked", askedByName: "Sam", items: 2 });
    expect(made).toMatchObject({ from: { id: WAREHOUSE } });
    expect(made.lines[0]).toMatchObject({ atFrom: null, atTo: 1 });
    // Sent twice, one transfer.
    expect((await askMine(2)).id).toBe(made.id);
    // More than the warehouse holds is not refused: it sends what it has when it sends.
    const more = await askMine(20);
    expect(more.state).toBe("asked");

    const list = await host.runTool<ToAsk>("partsToAsk", { placeId: VAN }, { caller: SAM });
    expect(list.from).toMatchObject({ id: WAREHOUSE });
    expect(list.parts.find((p) => p.id === HOSE)).toMatchObject({
      onHand: 1,
      atFrom: 10,
      asked: 22,
    });
    const found = await host.runTool<ToAsk>(
      "partsToAsk",
      { placeId: VAN, search: "hose" },
      { caller: SAM },
    );
    expect(found.parts.map((p) => p.id)).toEqual([HOSE]);

    const sam = await host.runTool<{ open: Transfer[]; askedByMe: string[] }>(
      "myTransfers",
      {},
      { caller: SAM },
    );
    expect(sam.askedByMe.sort()).toEqual([made.id, more.id].sort());
  });

  it("cancels their own request until it is sent, and nobody else's", async () => {
    const office = await ask(2);
    await expect(mine("cancelAskMine", office.id, SAM)).rejects.toMatchObject({
      code: "forbidden",
    });
    const made = await askMine(2);
    expect((await mine<Transfer>("cancelAskMine", made.id, SAM)).state).toBe("cancelled");
    // Cancelled again, nothing changes.
    expect((await mine<Transfer>("cancelAskMine", made.id, SAM)).state).toBe("cancelled");

    const sent = await askMine(3);
    await mine("sendMine", sent.id, PAT);
    expect(await rule(mine("cancelAskMine", sent.id, SAM))).toMatchObject({
      rule: "already_sent",
    });
    // The sender undoes the send: the request stands again as a new transfer, and the one that
    // was sent is not answered as cancelled.
    const again = await mine<Transfer>("undoSendMine", sent.id, PAT);
    expect(await rule(mine("cancelAskMine", sent.id, SAM))).toMatchObject({
      rule: "already_sent",
    });
    expect((await mine<Transfer>("cancelAskMine", again.id, SAM)).state).toBe("cancelled");
  });

  it("lists a part asked for beyond what the warehouse holds as one to order", async () => {
    await askMine(14);
    const list = await host.runTool<Parameters<typeof rowsBelow>[0]>(
      "stockList",
      {},
      {
        caller: JO,
      },
    );
    const short = rowsBelow(list).find(
      (row) => row.part.partId === HOSE && row.place.id === WAREHOUSE,
    );
    expect(short).toBeDefined();
    if (!short) return;
    // Ten held, fourteen asked for, no minimum: four to order, and nothing to move in.
    expect(toOrderWords(short.place, short.at)).toBe("4 to order");
    expect(belowWords(short.place.name, short.at)).toBe("Warehouse: 10, 14 asked for");
  });
});

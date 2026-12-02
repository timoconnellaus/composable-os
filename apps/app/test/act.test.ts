// How a declared action is done and undone (stage 86 Part F, ADR 1080 decision 3): a move that has
// a reverse is undone by it; a tool is undone by its declared `undo` (a tool or a move); a `final`
// tool, and a move the states mark final, are held five seconds (`hold`), never reversed; `with`
// inputs always go to the tool; the record's input is `record`, else `<object>Id`; a sheet's
// fields go to the tool under their `input` names. The calls are caught where every operation
// call from the UI goes (`#/server/call-operation`, the tests' stub).
import type { ActAction } from "@composable-os/sdk";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { runnable } from "../src/lib/act.ts";
import { answerOperations } from "./stubs/call-operation.ts";

const calls: { name: string; input: Record<string, unknown> }[] = [];

/** A Shop order: unpaid → packed → sent (final), packed ↔ unpacked by staff. */
const order = {
  name: "shop.order",
  extension: "shop",
  queue: null,
  fields: [
    {
      name: "state",
      label: "State",
      type: "select",
      options: [
        { value: "packed", label: "Packed" },
        { value: "unpacked", label: "To pack" },
        { value: "sent", label: "Sent" },
      ],
    },
  ],
  states: {
    field: "state",
    initial: "unpacked",
    moves: [
      { from: "unpacked", to: "packed", by: ["staff"] },
      { from: "packed", to: "unpacked", by: ["staff"] },
      { from: "packed", to: "sent", by: ["staff"], final: true },
    ],
  },
  // biome-ignore lint/suspicious/noExplicitAny: a partial ObjectInfo, the fields `runnable` reads.
} as any;

const record = (state: string) => ({ id: "rec_1", values: { state } });

beforeEach(() => {
  calls.length = 0;
  answerOperations((call) => {
    calls.push(call);
    return { ok: true, data: {} };
  });
});
afterAll(() => answerOperations(null));

describe("a move", () => {
  it("is made from the state it was read in, and undone by its reverse move", async () => {
    const written = vi.fn();
    const done = runnable({ move: "packed" }, order, record("unpacked"), written);
    expect(done.label).toBe("Packed");
    await done.run();
    expect(calls).toEqual([
      {
        name: "record.update",
        input: { object: "shop.order", id: "rec_1", from: "unpacked", values: { state: "packed" } },
      },
    ]);
    expect(done.undo?.kind).toBe("reverse");
    if (done.undo?.kind !== "reverse") throw new Error("not reversible");
    await done.undo.run();
    expect(calls[1]).toEqual({
      name: "record.update",
      input: { object: "shop.order", id: "rec_1", from: "packed", values: { state: "unpacked" } },
    });
    expect(written).toHaveBeenCalledTimes(2);
  });

  it("the states mark final is held, not reversible", () => {
    const sent = runnable({ move: "sent", label: "Mark sent" }, order, record("packed"), vi.fn());
    expect(sent.label).toBe("Mark sent");
    expect(sent.undo).toEqual({ kind: "hold" });
  });

  it("with no reverse move has nothing to undo", () => {
    const sent = { ...order, states: { ...order.states, moves: [order.states.moves[0]] } };
    expect(runnable({ move: "packed" }, sent, record("unpacked"), vi.fn()).undo).toBeUndefined();
  });

  it("takes a sheet's values as the record's fields", async () => {
    await runnable({ move: "packed" }, order, record("unpacked"), vi.fn()).run({ note: "Fragile" });
    expect(calls[0]?.input.values).toEqual({ note: "Fragile", state: "packed" });
  });
});

describe("a tool", () => {
  it("is called as x.<pack>.<tool> with the record as <object>Id and its `with` inputs", async () => {
    const action: ActAction = { tool: "acknowledge", with: { action: "acknowledge" } };
    const done = runnable(action, order, record("unpacked"), vi.fn());
    expect(done.label).toBe("Acknowledge");
    await done.run();
    expect(calls).toEqual([
      { name: "x.shop.acknowledge", input: { action: "acknowledge", orderId: "rec_1" } },
    ]);
    expect(done.undo).toBeUndefined();
  });

  it("names the record by `record` when declared", async () => {
    await runnable({ tool: "refund", record: "sale" }, order, record("sent"), vi.fn()).run();
    expect(calls[0]).toEqual({ name: "x.shop.refund", input: { sale: "rec_1" } });
  });

  it("is undone by its `undo` tool", async () => {
    const done = runnable(
      { tool: "hold", undo: { tool: "release", record: "id" } },
      order,
      record("unpacked"),
      vi.fn(),
    );
    expect(done.undo?.kind).toBe("reverse");
    if (done.undo?.kind !== "reverse") throw new Error("not reversible");
    await done.undo.run();
    expect(calls).toEqual([{ name: "x.shop.release", input: { id: "rec_1" } }]);
  });

  it("is undone by its `undo` move, from wherever the tool left the record", async () => {
    const done = runnable(
      { tool: "pack", undo: { move: "unpacked" } },
      order,
      record("unpacked"),
      vi.fn(),
    );
    if (done.undo?.kind !== "reverse") throw new Error("not reversible");
    await done.undo.run();
    expect(calls).toEqual([
      {
        name: "record.update",
        input: { object: "shop.order", id: "rec_1", values: { state: "unpacked" } },
      },
    ]);
  });

  it("declared `final` is held five seconds, even with an undo declared", () => {
    const done = runnable(
      { tool: "send", final: true, undo: { tool: "unsend" } },
      order,
      record("packed"),
      vi.fn(),
    );
    expect(done.undo).toEqual({ kind: "hold" });
  });

  it("takes a sheet's fields under their input names, and `with` wins over the sheet", async () => {
    await runnable({ tool: "send", with: { notify: true } }, order, record("packed"), vi.fn(), {
      courier: "carrier",
    }).run({ courier: "Aus Post", tracking: "AP123", notify: false });
    expect(calls[0]).toEqual({
      name: "x.shop.send",
      input: { carrier: "Aus Post", tracking: "AP123", notify: true, orderId: "rec_1" },
    });
  });
});

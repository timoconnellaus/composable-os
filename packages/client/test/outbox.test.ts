// The outbox (stage 105 step 5, ADR 1388): a write is kept on the device at once, sent oldest
// first when the host can be reached, kept when it cannot, marked with the host's words when it is
// refused, and still there after the app is closed and opened again.
import { describe, expect, it } from "vitest";
import { ApiError, createOutbox, type KeptWrite, NetworkError } from "../src/index.ts";

interface Count {
  part: string;
  counted: number;
}

function device() {
  const kept = new Map<string, string>();
  return {
    kept,
    storage: {
      getItem: async (key: string) => kept.get(key) ?? null,
      setItem: async (key: string, value: string) => {
        kept.set(key, value);
      },
    },
  };
}

/** A host that can be out of reach, and refuses what it is told to. */
function hostOf() {
  const state = { reachable: true, refuse: new Set<string>(), got: [] as string[] };
  const send = async (write: KeptWrite<Count>) => {
    if (!state.reachable) throw new NetworkError("No signal");
    if (state.refuse.has(write.id)) {
      throw new ApiError("conflict", "This stocktake is finished already", 409);
    }
    state.got.push(write.id);
  };
  return { state, send };
}

const times = () => {
  let n = 0;
  return () => new Date(Date.UTC(2026, 11, 4, 3, n++));
};

describe("the outbox", () => {
  it("keeps a write with no signal and sends it, oldest first, when signal returns", async () => {
    const { storage } = device();
    const { state, send } = hostOf();
    const outbox = createOutbox<Count>({ storage, key: "k", send, now: times() });
    state.reachable = false;
    await outbox.add("count", { part: "hose", counted: 5 }, "c1");
    await outbox.add("count", { part: "tape", counted: 2 }, "c2");
    await outbox.flush();
    expect(outbox.entries().map((w) => [w.id, w.refusal])).toEqual([
      ["c1", null],
      ["c2", null],
    ]);
    expect(state.got).toEqual([]);

    state.reachable = true;
    await outbox.flush();
    expect(state.got).toEqual(["c1", "c2"]);
    expect(outbox.entries()).toEqual([]);
  });

  it("is still there after the app is closed and opened again", async () => {
    const { storage } = device();
    const { state, send } = hostOf();
    state.reachable = false;
    const first = createOutbox<Count>({ storage, key: "k", send });
    await first.add("count", { part: "hose", counted: 5 }, "c1");
    await first.flush();

    const again = createOutbox<Count>({ storage, key: "k", send });
    await again.ready();
    expect(again.entries().map((w) => w.id)).toEqual(["c1"]);
    state.reachable = true;
    await again.flush();
    expect(state.got).toEqual(["c1"]);
    // And nothing is sent a second time by a third opening.
    const third = createOutbox<Count>({ storage, key: "k", send });
    await third.flush();
    expect(state.got).toEqual(["c1"]);
  });

  it("marks a write the host refuses with its words, sends the rest, and keeps it until dismissed", async () => {
    const { storage } = device();
    const { state, send } = hostOf();
    const outbox = createOutbox<Count>({ storage, key: "k", send });
    state.refuse.add("c1");
    await outbox.add("count", { part: "hose", counted: 5 }, "c1");
    await outbox.add("count", { part: "tape", counted: 2 }, "c2");
    await outbox.flush();
    expect(state.got).toEqual(["c2"]);
    expect(outbox.entries().map((w) => [w.id, w.refusal])).toEqual([
      ["c1", "This stocktake is finished already"],
    ]);
    // A refused write is not sent again.
    state.refuse.clear();
    await outbox.flush();
    expect(state.got).toEqual(["c2"]);
    await outbox.dismiss("c1");
    expect(outbox.entries()).toEqual([]);
  });

  it("replaces a write entered again with the same id, never doubling it", async () => {
    const { storage } = device();
    const { state, send } = hostOf();
    state.reachable = false;
    const outbox = createOutbox<Count>({ storage, key: "k", send });
    await outbox.add("count", { part: "hose", counted: 5 }, "c1");
    await outbox.add("count", { part: "hose", counted: 6 }, "c1");
    expect(outbox.entries().map((w) => w.input.counted)).toEqual([6]);
  });

  it("sends one write at a time however often it is asked, and tells who listens", async () => {
    const { storage } = device();
    const { state, send } = hostOf();
    const outbox = createOutbox<Count>({ storage, key: "k", send });
    let told = 0;
    const stop = outbox.subscribe(() => told++);
    await outbox.add("count", { part: "hose", counted: 5 }, "c1");
    await Promise.all([outbox.flush(), outbox.flush(), outbox.flush()]);
    expect(state.got).toEqual(["c1"]);
    expect(told).toBeGreaterThanOrEqual(2);
    stop();
    const before = told;
    await outbox.add("count", { part: "tape", counted: 1 }, "c2");
    expect(told).toBe(before);
  });

  it("starts empty over text it did not write", async () => {
    const { storage, kept } = device();
    kept.set("k", "not json");
    const outbox = createOutbox<Count>({ storage, key: "k", send: async () => undefined });
    await outbox.ready();
    expect(outbox.entries()).toEqual([]);
  });

  it("keeps apart what two people keep on one device", async () => {
    const { storage } = device();
    const { state, send } = hostOf();
    state.reachable = false;
    const pat = createOutbox<Count>({ storage, key: "outbox:pat", send });
    await pat.add("count", { part: "hose", counted: 5 }, "c1");
    const sam = createOutbox<Count>({ storage, key: "outbox:sam", send });
    await sam.ready();
    expect(sam.entries()).toEqual([]);
  });
  it("keeps waiting a write the host never judged: a cut-off answer, a 5xx, an expired session", async () => {
    const { storage } = device();
    const got: string[] = [];
    let fail: Error | null = new ApiError("internal", "The host answered 200 without JSON", 200);
    const send = async (write: KeptWrite<Count>) => {
      if (fail) throw fail;
      got.push(write.id);
    };
    const outbox = createOutbox<Count>({ storage, key: "k", send });
    await outbox.add("count", { part: "hose", counted: 5 }, "c1");
    for (const error of [
      fail,
      new ApiError("internal", "Bad gateway", 502),
      new ApiError("unauthenticated", "Sign in", 401),
      new ApiError("rate_limited", "Slow down", 429),
      new TypeError("undefined is not a function"),
    ]) {
      fail = error;
      await outbox.flush();
      expect(outbox.entries().map((w) => [w.id, w.refusal])).toEqual([["c1", null]]);
    }
    fail = null;
    await outbox.flush();
    expect(got).toEqual(["c1"]);
  });

  it("sends in the same run a write added while another was on its way", async () => {
    const { storage } = device();
    const got: string[] = [];
    let release: () => void = () => undefined;
    const held = new Promise<void>((done) => {
      release = done;
    });
    const outbox = createOutbox<Count>({
      storage,
      key: "k",
      send: async (write) => {
        if (write.id === "c1") await held;
        got.push(write.id);
      },
    });
    await outbox.add("count", { part: "hose", counted: 5 }, "c1");
    const run = outbox.flush();
    await outbox.add("count", { part: "tape", counted: 2 }, "c2");
    const joined = outbox.flush();
    release();
    await Promise.all([run, joined]);
    expect(got).toEqual(["c1", "c2"]);
    expect(outbox.entries()).toEqual([]);
  });

  it("starts empty and still works when the device cannot be read", async () => {
    const { storage } = device();
    const outbox = createOutbox<Count>({
      storage: { ...storage, getItem: async () => Promise.reject(new Error("locked")) },
      key: "k",
      send: async () => undefined,
    });
    await outbox.ready();
    await outbox.add("count", { part: "hose", counted: 5 }, "c1");
    expect(outbox.entries().map((w) => w.id)).toEqual(["c1"]);
  });

  it("does not show as kept a write the device could not store", async () => {
    const { storage } = device();
    let full = true;
    const outbox = createOutbox<Count>({
      storage: {
        ...storage,
        setItem: async (key, value) => {
          if (full) throw new Error("The device is full");
          await storage.setItem(key, value);
        },
      },
      key: "k",
      send: async () => undefined,
    });
    await expect(outbox.add("count", { part: "hose", counted: 5 }, "c1")).rejects.toThrow(/full/);
    expect(outbox.entries()).toEqual([]);
    // And the outbox goes on once there is room.
    full = false;
    await outbox.add("count", { part: "hose", counted: 5 }, "c2");
    expect(outbox.entries().map((w) => w.id)).toEqual(["c2"]);
  });

  it("ignores kept text that is not a write of its own shape", async () => {
    const { storage, kept } = device();
    kept.set(
      "k",
      JSON.stringify([
        { id: "a", kind: "count", at: "2026-12-04T00:00:00Z" },
        {
          id: "b",
          kind: "count",
          at: "2026-12-04T00:00:00Z",
          input: { part: "x", counted: 1 },
          refusal: null,
        },
      ]),
    );
    const outbox = createOutbox<Count>({ storage, key: "k", send: async () => undefined });
    await outbox.ready();
    expect(outbox.entries().map((w) => w.id)).toEqual(["b"]);
  });
});

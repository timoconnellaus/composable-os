// The in-place action's undo (stage 86 Part F, acceptance step 1 item 6): a reversible action is
// undone by its reverse move; a final one is held five seconds and not made when undone; a held
// one is sent when the page hides. Drawn against the ui-row-action block, which is packages/ui's
// row-action.tsx as a client app copies it.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  act,
  createHeldQueue,
  type PageHide,
  type RowActionNotice,
  secondsLeft,
} from "../ui-row-action/row-action.tsx";

/** A toast that keeps what it was told, and its Undo to press. */
function notices() {
  const shown: { message: string; undo: (() => void) | null; ms?: number; gone: boolean }[] = [];
  const notice: RowActionNotice = {
    show(message, undo, ms) {
      const entry = { message, undo: undo?.run ?? null, ms, gone: false };
      shown.push(entry);
      return () => {
        entry.gone = true;
      };
    },
  };
  return { shown, notice };
}

/** A page that can be hidden on demand. */
function page() {
  const listeners = new Set<() => void>();
  const hide: PageHide = {
    onHide(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  return { hide, listening: () => listeners.size, hidePage: () => [...listeners].map((l) => l()) };
}

const words = {
  done: "Order #1039 marked sent",
  undoLabel: "Undo",
  undone: "Order #1039 not sent",
};

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("a reversible action", () => {
  it("is made at once, and Undo runs its reverse move", async () => {
    const queue = createHeldQueue({ page: page().hide });
    const { shown, notice } = notices();
    const made = vi.fn(async () => {});
    const reversed = vi.fn(async () => {});
    await act({
      id: "ord_1",
      onAct: made,
      undo: { kind: "reverse", run: reversed },
      ...words,
      queue,
      notice,
    });
    expect(made).toHaveBeenCalledOnce();
    expect(queue.list()).toEqual([]);
    expect(shown[0]?.message).toBe(words.done);
    shown[0]?.undo?.();
    await vi.runAllTimersAsync();
    expect(reversed).toHaveBeenCalledOnce();
    expect(shown.at(-1)?.message).toBe(words.undone);
  });

  it("throws a refusal for the row to show", async () => {
    const queue = createHeldQueue({ page: page().hide });
    const refusal = new Error("refused");
    await expect(
      act({
        id: "ord_1",
        onAct: async () => {
          throw refusal;
        },
        undo: { kind: "reverse", run: async () => {} },
        ...words,
        queue,
        notice: notices().notice,
      }),
    ).rejects.toBe(refusal);
  });
});

describe("a final action", () => {
  it("is held five seconds, then made", async () => {
    const { hide } = page();
    const queue = createHeldQueue({ page: hide, now: () => Date.now() });
    const { shown, notice } = notices();
    const made = vi.fn(async () => {});
    await act({ id: "ord_1", onAct: made, undo: { kind: "hold" }, ...words, queue, notice });
    expect(made).not.toHaveBeenCalled();
    expect(queue.list()).toMatchObject([{ id: "ord_1", state: "held" }]);
    expect(shown[0]).toMatchObject({ message: words.done, ms: 5000 });
    const held = queue.list()[0];
    expect(held && secondsLeft(held)).toBe(5);
    await vi.advanceTimersByTimeAsync(4999);
    expect(made).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(made).toHaveBeenCalledOnce();
    expect(queue.list()).toEqual([]);
    expect(shown[0]?.gone).toBe(true);
  });

  it("is never made when undone", async () => {
    const queue = createHeldQueue({ page: page().hide });
    const { shown, notice } = notices();
    const made = vi.fn(async () => {});
    await act({ id: "ord_1", onAct: made, undo: { kind: "hold" }, ...words, queue, notice });
    shown[0]?.undo?.();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(made).not.toHaveBeenCalled();
    expect(queue.list()).toEqual([]);
    expect(shown.at(-1)?.message).toBe(words.undone);
  });

  it("is sent at once when the page hides, each held one with it", async () => {
    const p = page();
    const queue = createHeldQueue({ page: p.hide });
    const { notice } = notices();
    const first = vi.fn(async () => {});
    const second = vi.fn(async () => {});
    expect(p.listening()).toBe(0);
    await act({ id: "ord_1", onAct: first, undo: { kind: "hold" }, ...words, queue, notice });
    await vi.advanceTimersByTimeAsync(2000);
    await act({
      id: "ord_2",
      onAct: second,
      undo: { kind: "hold", seconds: 10 },
      ...words,
      queue,
      notice,
    });
    expect(queue.list().map((h) => h.id)).toEqual(["ord_1", "ord_2"]);
    p.hidePage();
    await vi.advanceTimersByTimeAsync(0);
    expect(first).toHaveBeenCalledOnce();
    expect(second).toHaveBeenCalledOnce();
    expect(queue.list()).toEqual([]);
    // Nothing is held, so the page is no longer listened to, and nothing is sent twice.
    expect(p.listening()).toBe(0);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(first).toHaveBeenCalledOnce();
  });

  it("keeps its own timer when another is held", async () => {
    const queue = createHeldQueue({ page: page().hide });
    const { notice } = notices();
    const first = vi.fn(async () => {});
    const second = vi.fn(async () => {});
    await act({ id: "ord_1", onAct: first, undo: { kind: "hold" }, ...words, queue, notice });
    await vi.advanceTimersByTimeAsync(3000);
    await act({ id: "ord_2", onAct: second, undo: { kind: "hold" }, ...words, queue, notice });
    await vi.advanceTimersByTimeAsync(2000);
    expect(first).toHaveBeenCalledOnce();
    expect(second).not.toHaveBeenCalled();
    expect(queue.cancel("ord_2")).toBe(true);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(second).not.toHaveBeenCalled();
  });

  it("stays on its row as refused when making it fails", async () => {
    const queue = createHeldQueue({ page: page().hide });
    const refusal = new Error("refused");
    const refused = vi.fn();
    await act({
      id: "ord_1",
      onAct: async () => {
        throw refusal;
      },
      undo: { kind: "hold" },
      ...words,
      queue,
      notice: notices().notice,
      onRefused: refused,
    });
    await vi.advanceTimersByTimeAsync(5000);
    expect(queue.list()).toMatchObject([{ id: "ord_1", state: "refused", error: refusal }]);
    expect(refused).toHaveBeenCalledWith(refusal);
    queue.clear("ord_1");
    expect(queue.list()).toEqual([]);
  });
});

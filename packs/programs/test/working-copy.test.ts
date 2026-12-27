// The builder's working copy (client/working-copy.ts): what a coach writes reaches the host or
// stays with them. Leaving at once, no signal, a refresh and the same program open twice each lost
// work before (docs/research/program-builder-usability.md, findings 6 to 8).
import { ApiError, NetworkError } from "@composable-os/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createWorkingCopy,
  type Layout,
  pushEdit,
  rebaseUndo,
  SAVE_AFTER_MS,
  undo,
  undoStack,
  type WorkingRecord,
} from "../client/index.ts";

const program = (...reps: number[]): Layout =>
  ({
    weeks: [
      {
        sessions: [
          {
            blocks: reps.map((r, i) => ({
              kind: "strength",
              items: [
                {
                  kind: "all",
                  exercises: [{ exercise: `exc_${i}`, sets: [{ kind: "reps", reps: r }] }],
                },
              ],
            })),
          },
        ],
      },
    ],
  }) as unknown as Layout;
const repsOf = (layout: unknown) =>
  (layout as ReturnType<typeof JSON.parse>).weeks[0].sessions[0].blocks.map(
    (b: ReturnType<typeof JSON.parse>) => b.items[0].exercises[0].sets[0].reps,
  );

/** A host with one program, which refuses a save made from an old copy as the real one does. */
function host() {
  let tick = 1;
  const stamp = () => `2026-01-01T00:00:00.${String(tick++).padStart(3, "0")}Z`;
  let record: WorkingRecord = {
    values: { layout: program(5, 5), title: "Strength", guidance: null },
    updatedAt: stamp(),
  };
  /** The answers of saves that were made, by key: the same key again has the same answer. */
  const answers = new Map<string, WorkingRecord>();
  const it = {
    reachable: true,
    refusal: null as Error | null,
    saves: 0,
    /** The host saves, and its answer is lost on the way back: the next one, or all. */
    lose: null as "one" | "all" | null,
    /** What happens as the answer is lost. */
    after: () => undefined as unknown,
    /** Called while a save is on its way. */
    during: null as (() => void) | null,
    get reps() {
      return repsOf(record.values.layout);
    },
    get title() {
      return record.values.title;
    },
    record: () => record,
    /** A save by someone else. */
    elsewhere(values: Record<string, unknown>) {
      record = { values: { ...record.values, ...values }, updatedAt: stamp() };
    },
    async read() {
      if (!it.reachable) throw new NetworkError("Could not reach the host");
      return structuredClone(record);
    },
    async send(values: Record<string, unknown>, unchangedSince: string | undefined, key: string) {
      await Promise.resolve(); // On its way.
      it.during?.();
      it.during = null;
      if (!it.reachable) throw new NetworkError("Could not reach the host");
      const before = key && answers.get(key);
      if (before) return structuredClone(before);
      if (it.refusal) throw it.refusal;
      if (unchangedSince && unchangedSince !== record.updatedAt)
        throw new ApiError("conflict", "Changed somewhere else", 409, {
          reason: "changed_meanwhile",
        });
      it.saves++;
      record = {
        values: structuredClone({ ...record.values, ...values }),
        updatedAt: stamp(),
      };
      answers.set(key, structuredClone(record));
      if (it.lose) {
        if (it.lose === "one") it.lose = null;
        it.after();
        throw new NetworkError("The answer was lost");
      }
      return structuredClone(record);
    },
  };
  return it;
}

/** One browser tab: its own storage, which a refresh keeps, and what the page tells it. */
function tab(on: ReturnType<typeof host>) {
  const kept = new Map<string, string>();
  const storage = { full: false };
  let listeners = new Map<string, Set<(event: unknown) => void>>();
  const open = () => {
    const mine = new Map<string, Set<(event: unknown) => void>>();
    listeners = mine;
    const store = createWorkingCopy({
      key: "pgm_1",
      read: () => on.read(),
      send: (...of) => on.send(...of),
      storage: {
        getItem: (k) => kept.get(k) ?? null,
        setItem(k, v) {
          if (storage.full) throw new Error("QuotaExceededError");
          kept.set(k, v);
        },
        removeItem: (k) => void kept.delete(k),
      },
      page: {
        addEventListener: (name, fn) => void mine.set(name, (mine.get(name) ?? new Set()).add(fn)),
        removeEventListener: (name, fn) => void mine.get(name)?.delete(fn),
      },
    });
    const close = store.subscribe(() => undefined);
    store.offer(structuredClone(on.record()));
    return { store, close };
  };
  return {
    open,
    kept,
    storage,
    tell(name: string) {
      const event = {
        asked: false,
        preventDefault() {
          event.asked = true;
        },
      };
      for (const fn of [...(listeners.get(name) ?? [])]) fn(event);
      return event.asked;
    },
  };
}

const settle = () => vi.advanceTimersByTimeAsync(0);
const pause = () => vi.advanceTimersByTimeAsync(SAVE_AFTER_MS);

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe("leaving soon after a change (finding 6)", () => {
  it("saves at once when the screen is left", async () => {
    const h = host();
    const { store, close } = tab(h).open();
    store.change({ layout: program(6, 5) });
    close();
    await settle();
    expect(h.reps).toEqual([6, 5]);
  });

  it("asks before the page goes, and has the change after a refresh that beat the save", async () => {
    const h = host();
    const t = tab(h);
    t.open().store.change({ layout: program(6, 5) });
    h.reachable = false; // The page is gone before the save lands.
    expect(t.tell("beforeunload")).toBe(true);
    await settle();
    h.reachable = true;
    const { store } = t.open();
    expect(repsOf(store.getState().doc?.layout)).toEqual([6, 5]);
    await pause();
    expect(h.reps).toEqual([6, 5]);
    expect(store.getState().state).toBe("saved");
    expect(t.kept.size).toBe(0);
    expect(t.tell("beforeunload")).toBe(false);
  });

  it("does not put back a change that was saved, over newer work", async () => {
    const h = host();
    const t = tab(h);
    t.open().store.change({ layout: program(6, 5) });
    await pause();
    h.elsewhere({ layout: program(6, 9) });
    expect(repsOf(t.open().store.getState().doc?.layout)).toEqual([6, 9]);
  });
});

describe("the same program open twice (finding 7)", () => {
  it("keeps both changes when they are of different things", async () => {
    const h = host();
    const [one, two] = [tab(h).open().store, tab(h).open().store];
    one.change({ layout: program(6, 5) });
    await pause();
    two.change({ layout: program(5, 8) });
    await pause();
    expect(h.reps).toEqual([6, 8]);
    expect(repsOf(two.getState().doc?.layout)).toEqual([6, 8]);
    expect(two.getState().state).toBe("saved");
  });

  it("saves over nothing when both changed the same number, and asks", async () => {
    const h = host();
    const { store } = tab(h).open();
    h.elsewhere({ layout: program(3, 9) });
    store.change({ layout: program(6, 5) });
    await pause();
    expect(h.reps).toEqual([3, 9]);
    expect(store.getState()).toMatchObject({ state: "refused", clash: true });
    // Another change is kept, and nothing is sent until the coach has chosen.
    store.change({ title: "Power" });
    await pause();
    expect(h.title).toBe("Strength");
    expect(await store.saveNow()).toBe(false);
    store.settle("mine");
    await settle();
    expect(h.reps).toEqual([6, 9]);
    expect(h.title).toBe("Power");
    expect(store.getState()).toMatchObject({ state: "saved", clash: false });
  });

  it("takes the other's when the coach says so, and undo brings back only the coach's", async () => {
    const h = host();
    const { store } = tab(h).open();
    h.elsewhere({ layout: program(3, 9) });
    store.change({ layout: program(6, 5) });
    await pause();
    const both = store.settle("theirs");
    expect(repsOf(both?.mine.layout)).toEqual([6, 9]);
    expect(repsOf(both?.doc.layout)).toEqual([3, 9]);
    await pause();
    expect(repsOf(store.getState().doc?.layout)).toEqual([3, 9]);
    expect(h.reps).toEqual([3, 9]);
    expect(store.getState().state).toBe("saved");
  });

  it("asks again after a refresh", async () => {
    const h = host();
    const t = tab(h);
    const { store } = t.open();
    h.elsewhere({ layout: program(3, 5) });
    store.change({ layout: program(6, 5) });
    await pause();
    const again = t.open().store;
    await pause();
    expect(again.getState()).toMatchObject({ clash: true, state: "refused" });
    expect(h.reps).toEqual([3, 5]);
  });

  it("asks where one added a week and the other moved the phases, which count weeks", async () => {
    const h = host();
    const { store } = tab(h).open();
    const base = program(5, 5);
    h.elsewhere({ layout: { ...base, phases: [{ phase: "p", from: 1, to: 1 }] } });
    store.change({ layout: { weeks: [...base.weeks, ...base.weeks] } as Layout });
    await pause();
    expect(store.getState().clash).toBe(true);
  });

  it("shows what was saved elsewhere when nothing here waits", () => {
    const h = host();
    const { store } = tab(h).open();
    h.elsewhere({ layout: program(3, 5) });
    store.offer(h.record());
    expect(repsOf(store.getState().doc?.layout)).toEqual([3, 5]);
  });

  it("saves again when only the record moved, not the program", async () => {
    const h = host();
    const { store } = tab(h).open();
    h.elsewhere({ kind: "class" });
    store.change({ layout: program(6, 5) });
    await pause();
    expect(h.reps).toEqual([6, 5]);
  });
});

describe("no signal (finding 8)", () => {
  it("says why, tries again by itself and sends once the connection is back", async () => {
    const h = host();
    const t = tab(h);
    const { store } = t.open();
    h.reachable = false;
    store.change({ layout: program(6, 5) });
    await pause();
    expect(store.getState().state).toBe("refused");
    expect(store.getState().message).toMatch(/connection/);
    h.reachable = true;
    t.tell("online");
    await settle();
    expect(h.reps).toEqual([6, 5]);
    expect(store.getState()).toMatchObject({ state: "saved", message: null });
  });

  it("tries again with no word from the page, and holds an unsaved change over a refresh", async () => {
    const h = host();
    const t = tab(h);
    h.reachable = false;
    t.open().store.change({ layout: program(6, 5) });
    await pause();
    const { store } = t.open();
    await pause();
    h.reachable = true;
    await vi.advanceTimersByTimeAsync(60_000);
    expect(h.reps).toEqual([6, 5]);
    expect(store.getState().state).toBe("saved");
  });

  it("is saved, not a clash, when the save landed and only its answer was lost", async () => {
    const h = host();
    const { store } = tab(h).open();
    h.lose = "one";
    store.change({ layout: program(6, 5) });
    await pause();
    expect(store.getState().state).toBe("refused");
    await vi.advanceTimersByTimeAsync(60_000);
    expect(store.getState()).toMatchObject({ state: "saved", clash: false });
  });
});

describe("saving", () => {
  it("is not said to be saved while a newer change waits", async () => {
    const h = host();
    const { store } = tab(h).open();
    const said: string[] = [];
    store.subscribe(() => said.push(store.getState().state));
    store.change({ layout: program(6, 5) });
    h.during = () => store.change({ layout: program(7, 5) });
    await pause();
    expect(h.reps).toEqual([7, 5]);
    expect(h.saves).toBe(2);
    expect(said.filter((s) => s === "saved")).toHaveLength(1);
    expect(said.at(-1)).toBe("saved");
  });

  it("answers whether it saved, and keeps the host's words for a refusal", async () => {
    const h = host();
    const { store } = tab(h).open();
    expect(await store.saveNow()).toBe(true);
    expect(h.saves).toBe(0);
    h.refusal = new ApiError("invalid_input", "Reps: at most 999", 400, {
      field: "layout",
      issues: [{ path: ["weeks", 0], message: "at most 999" }],
    });
    store.change({ layout: program(5000, 5) });
    expect(await store.saveNow()).toBe(false);
    expect(store.getState()).toMatchObject({ state: "refused", message: "Reps: at most 999" });
    expect([...store.getState().faults]).toEqual([["weeks.0", "at most 999"]]);
    await vi.advanceTimersByTimeAsync(120_000);
    expect(store.getState().state).toBe("refused");
    h.refusal = null;
    store.change({ layout: program(50, 5) });
    await pause();
    expect(store.getState()).toMatchObject({ state: "saved", message: null });
    expect(store.getState().faults.size).toBe(0);
  });

  it("saves what waits before a version is put back, and nothing while it is", async () => {
    const h = host();
    const { store } = tab(h).open();
    store.change({ layout: program(6, 5) });
    await store.putBack(async () => {
      expect(h.reps).toEqual([6, 5]);
      // Typed while the host puts it back: the version takes its place.
      store.change({ layout: program(7, 5) });
      void store.saveNow();
      await vi.advanceTimersByTimeAsync(SAVE_AFTER_MS);
      expect(h.reps).toEqual([6, 5]);
      h.elsewhere({ layout: program(1, 1) });
      return h.record();
    });
    expect(repsOf(store.getState().doc?.layout)).toEqual([1, 1]);
    await pause();
    expect(h.reps).toEqual([1, 1]);
    store.change({ layout: program(1, 2) });
    await pause();
    expect(h.reps).toEqual([1, 2]);
  });
});

describe("a store left behind by one opened since", () => {
  it("does not send its old change over newer work", async () => {
    const h = host();
    const t = tab(h);
    const old = t.open();
    h.reachable = false;
    old.store.change({ layout: program(6, 5) });
    old.close();
    await settle();
    const { store } = t.open();
    expect(repsOf(store.getState().doc?.layout)).toEqual([6, 5]);
    h.reachable = true;
    store.change({ layout: program(7, 5) });
    await pause();
    expect(h.reps).toEqual([7, 5]);
    await vi.advanceTimersByTimeAsync(120_000);
    expect(h.reps).toEqual([7, 5]);
    expect(store.getState()).toMatchObject({ state: "saved", clash: false });
    expect(t.kept.size).toBe(0);
  });

  it("drops its change when the tab is another person's now", async () => {
    const h = host();
    const t = tab(h);
    const { store } = t.open();
    h.reachable = false;
    store.change({ layout: program(6, 5) });
    await pause();
    t.kept.clear();
    h.reachable = true;
    expect(t.tell("beforeunload")).toBe(false);
    await vi.advanceTimersByTimeAsync(120_000);
    expect(h.reps).toEqual([5, 5]);
  });

  it("knows its own save when only the answer was lost and the number changed again", async () => {
    const h = host();
    const { store } = tab(h).open();
    h.lose = "one";
    store.change({ layout: program(6, 5) });
    await pause();
    store.change({ layout: program(7, 5) });
    await pause();
    expect(h.reps).toEqual([7, 5]);
    expect(store.getState()).toMatchObject({ state: "saved", clash: false });
  });

  it("still saves, and leaves nothing old behind, when the tab's storage is full", async () => {
    const h = host();
    const t = tab(h);
    const { store } = t.open();
    store.change({ layout: program(6, 5) });
    t.storage.full = true;
    store.change({ layout: program(7, 5) });
    expect(t.kept.size).toBe(0);
    await pause();
    expect(h.reps).toEqual([7, 5]);
  });
});

describe("a correction made while a save is refused", () => {
  it("is sent", async () => {
    const h = host();
    const { store } = tab(h).open();
    h.refusal = new ApiError("invalid_input", "Reps: at most 999", 400);
    h.during = () => {
      store.change({ layout: program(50, 5) });
      void Promise.resolve().then(() => {
        h.refusal = null;
      });
    };
    store.change({ layout: program(5000, 5) });
    await pause();
    await pause();
    expect(h.reps).toEqual([50, 5]);
    expect(store.getState().state).toBe("saved");
  });
});

describe("a set-up change", () => {
  const field = (h: ReturnType<typeof host>, name: string) => h.record().values[name];

  it("is saved with what waits, and is not a clash with it", async () => {
    const h = host();
    const { store } = tab(h).open();
    store.change({ layout: program(6, 5) });
    expect(await store.beside({ inTurn: true })).toBe(true);
    expect(field(h, "inTurn")).toBe(true);
    expect(h.reps).toEqual([6, 5]);
    expect(store.getState().state).toBe("saved");
  });

  it("with no signal is shown, held over a refresh and sent later", async () => {
    const h = host();
    const t = tab(h);
    h.reachable = false;
    const { store } = t.open();
    expect(await store.beside({ inTurn: true })).toBe(false);
    expect(store.getState()).toMatchObject({ state: "refused", setup: { inTurn: true } });
    expect(t.tell("beforeunload")).toBe(true);
    const again = t.open().store;
    expect(again.getState().setup).toEqual({ inTurn: true });
    h.reachable = true;
    await vi.advanceTimersByTimeAsync(60_000);
    expect(field(h, "inTurn")).toBe(true);
    expect(again.getState().state).toBe("saved");
  });

  it("refused for good is said and taken back, and the program is still saved", async () => {
    const h = host();
    const { store } = tab(h).open();
    h.refusal = new ApiError("forbidden", "You can’t change this", 403);
    h.during = () => {
      void Promise.resolve().then(() => {
        h.refusal = null;
      });
    };
    store.change({ layout: program(6, 5) });
    expect(await store.beside({ inTurn: true })).toBe(false);
    expect(store.getState()).toMatchObject({
      state: "refused",
      message: "You can’t change this",
      setup: {},
    });
    expect(h.reps).toEqual([6, 5]);
    expect(field(h, "inTurn")).toBeUndefined();
  });

  it("is saved while a clash waits, and the clash still waits", async () => {
    const h = host();
    const { store } = tab(h).open();
    h.elsewhere({ layout: program(3, 9) });
    store.change({ layout: program(6, 5) });
    await pause();
    await store.beside({ inTurn: true });
    expect(field(h, "inTurn")).toBe(true);
    expect(store.getState()).toMatchObject({ state: "refused", clash: true });
    expect(h.reps).toEqual([3, 9]);
  });
});

describe("whoever waits for the program to be saved", () => {
  it("is told when a later try lands", async () => {
    const h = host();
    const { store, close } = tab(h).open();
    h.reachable = false;
    store.change({ layout: program(6, 5) });
    close();
    let told = 0;
    void store.onceSaved().then(() => told++);
    await settle();
    expect(told).toBe(0);
    h.reachable = true;
    await vi.advanceTimersByTimeAsync(60_000);
    expect(told).toBe(1);
    await store.onceSaved();
  });

  it("does not hold a version put back that failed", async () => {
    const h = host();
    const { store } = tab(h).open();
    await expect(
      store.putBack(async () => {
        store.change({ layout: program(6, 5) });
        throw new Error("No");
      }),
    ).rejects.toThrow("No");
    await pause();
    expect(h.reps).toEqual([6, 5]);
  });
});

describe("undo after the program came in changed (finding 7)", () => {
  const doc = (...reps: number[]) => ({ layout: program(...reps), title: "Strength" });
  it("takes back the coach's own change and leaves the other's", () => {
    const stack = pushEdit(undoStack(doc(5, 5)), doc(6, 5), "6 reps");
    const moved = rebaseUndo(stack, doc(6, 9));
    expect(repsOf(undo(moved).present.layout)).toEqual([5, 9]);
  });

  it("drops a step the other's change is in the way of", () => {
    const stack = pushEdit(undoStack(doc(5, 5)), doc(6, 5), "6 reps");
    expect(rebaseUndo(stack, doc(3, 5)).past).toEqual([]);
  });

  it("is the same stack when nothing came in", () => {
    const stack = pushEdit(undoStack(doc(5, 5)), doc(6, 5), "6 reps");
    expect(rebaseUndo(stack, doc(6, 5))).toBe(stack);
  });
});

describe("another's save that lands beside this one", () => {
  /** The next save lands, and its answer is lost on its way back. */
  const loseOne = (h: ReturnType<typeof host>, after: () => void = () => undefined) => {
    h.lose = "one";
    h.after = after;
  };

  it("is kept when it came back in the answer to this one", async () => {
    const h = host();
    const send = h.send;
    let once = true;
    h.send = async (values, since, key) => {
      const out = await send(values, since, key);
      if (!once) return out;
      once = false;
      h.elsewhere({ layout: program(6, 9) }); // The host reads its answer after it saves.
      return structuredClone(h.record());
    };
    const { store } = tab(h).open();
    store.change({ layout: program(6, 5) });
    await pause();
    expect(repsOf(store.getState().doc?.layout)).toEqual([6, 9]);
    store.change({ title: "New name" });
    await pause();
    expect(h.title).toBe("New name");
    expect(h.reps).toEqual([6, 9]);
  });

  for (const last of [5, 7])
    it(`is told from a save of its own whose answer was lost, however many tries follow (${last})`, async () => {
      const h = host();
      loseOne(h, () => {
        h.reachable = false;
      });
      const { store } = tab(h).open();
      store.change({ layout: program(6, 5) });
      await pause();
      for (const reps of [8, 9, 10, last]) {
        store.change({ layout: program(reps, 5) });
        await pause();
      }
      await vi.advanceTimersByTimeAsync(20_000);
      h.reachable = true;
      await vi.advanceTimersByTimeAsync(30_000);
      expect(store.getState()).toMatchObject({ clash: false, state: "saved" });
      expect(repsOf(store.getState().doc?.layout)).toEqual([last, 5]);
      expect(h.reps).toEqual([last, 5]);
    });

  it("does not take back a number put back after a lost answer", async () => {
    const h = host();
    loseOne(h, () => h.elsewhere({ layout: program(6, 9) }));
    const { store } = tab(h).open();
    store.change({ layout: program(6, 5) });
    await pause();
    store.change({ layout: program(5, 5) });
    await vi.advanceTimersByTimeAsync(30_000);
    expect(store.getState()).toMatchObject({ clash: false, state: "saved" });
    expect(h.reps).toEqual([5, 9]);
  });

  it("asks where it wrote over a save whose answer was lost, and keeps the coach's if they say so", async () => {
    const h = host();
    loseOne(h, () => h.elsewhere({ layout: program(8, 5) }));
    const { store } = tab(h).open();
    store.change({ layout: program(6, 5) });
    await pause();
    store.change({ layout: program(5, 5) });
    await vi.advanceTimersByTimeAsync(30_000);
    expect(store.getState().clash).toBe(true);
    store.settle("mine");
    await settle();
    expect(h.reps).toEqual([5, 5]);
  });
});

describe("a save without an answer", () => {
  const lost = async (h: ReturnType<typeof host>, reps: number[]) => {
    const t = tab(h);
    const { store } = t.open();
    h.reachable = false;
    store.change({ layout: program(...reps) });
    await pause();
    return { t, store };
  };

  it("that never landed is not taken for one that did", async () => {
    const h = host();
    const { store } = await lost(h, [6, 7]);
    store.change({ layout: program(8, 7) });
    h.reachable = true;
    h.elsewhere({ layout: program(8, 5) });
    await vi.advanceTimersByTimeAsync(30_000);
    expect(h.reps).toEqual([8, 7]);
    expect(store.getState()).toMatchObject({ state: "saved", clash: false });
  });

  it("that never landed does not make a clash of another's change elsewhere", async () => {
    const h = host();
    const { store } = await lost(h, [6, 7]);
    store.change({ layout: program(5, 7) });
    h.reachable = true;
    h.elsewhere({ layout: program(8, 5) });
    await vi.advanceTimersByTimeAsync(30_000);
    expect(store.getState()).toMatchObject({ state: "saved", clash: false });
    expect(h.reps).toEqual([8, 7]);
  });

  it("does not write a block added in it twice", async () => {
    const h = host();
    const { store } = tab(h).open();
    h.lose = "one";
    h.after = () => h.elsewhere({ layout: program(9, 5, 5) });
    store.change({ layout: program(5, 5, 5) });
    await pause();
    store.change({ layout: program(5, 5, 5, 4) });
    await vi.advanceTimersByTimeAsync(30_000);
    expect(h.reps).toEqual([9, 5, 5, 4]);
    expect(store.getState()).toMatchObject({ state: "saved", clash: false });
  });

  it("keeps the other's change elsewhere when the coach keeps theirs", async () => {
    const h = host();
    const { store } = tab(h).open();
    h.lose = "one";
    h.after = () => h.elsewhere({ layout: program(8, 9), title: "Other" });
    store.change({ layout: program(6, 5) });
    await pause();
    store.change({ layout: program(7, 5) });
    await vi.advanceTimersByTimeAsync(30_000);
    expect(store.getState().clash).toBe(true);
    store.settle("mine");
    await settle();
    expect(h.reps).toEqual([7, 9]);
    expect(h.title).toBe("Other");
  });

  it("is told apart after a refresh too", async () => {
    const h = host();
    const t = tab(h);
    h.lose = "one";
    h.after = () => h.elsewhere({ layout: program(6, 9) });
    const { store } = t.open();
    store.change({ layout: program(6, 5) });
    await pause();
    store.change({ layout: program(5, 5) });
    const again = t.open().store;
    await vi.advanceTimersByTimeAsync(30_000);
    expect(h.reps).toEqual([5, 9]);
    expect(again.getState()).toMatchObject({ state: "saved", clash: false });
  });

  it("is sent at once when the page goes, with nothing read first", async () => {
    const h = host();
    const { t } = await lost(h, [6, 5]);
    h.reachable = true;
    h.read = () => new Promise(() => undefined);
    t.tell("pagehide");
    await settle();
    expect(h.reps).toEqual([6, 5]);
  });

  it("answered with a fault of the host's after it landed is still known", async () => {
    const h = host();
    const { store } = tab(h).open();
    const send = h.send;
    const failed = new Set<string>();
    h.send = async (values, since, key) => {
      const fault = new ApiError("internal", "Something went wrong", 500);
      if (failed.has(key)) throw fault; // The host keeps that answer for the key.
      const out = await send(values, since, key);
      if (failed.size) return out;
      failed.add(key);
      throw fault;
    };
    store.change({ layout: program(6, 5) });
    await pause();
    store.change({ layout: program(7, 5) });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(h.reps).toEqual([7, 5]);
    expect(store.getState()).toMatchObject({ state: "saved", clash: false });
  });

  it("landed, when the host says so without its answer", async () => {
    const h = host();
    const { store } = tab(h).open();
    const send = h.send;
    let first: string | null = null;
    h.send = async (values, since, key) => {
      if (key === first)
        throw new ApiError("conflict", "Applied", 409, { reason: "idempotency_response_lost" });
      return send(values, since, key);
    };
    h.lose = "one";
    h.after = () => h.elsewhere({ layout: program(6, 9) });
    const { send: through } = h;
    h.send = async (values, since, key) => {
      try {
        return await through(values, since, key);
      } finally {
        first ??= key;
      }
    };
    store.change({ layout: program(6, 5) });
    await pause();
    store.change({ layout: program(5, 5) });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(h.reps).toEqual([5, 9]);
    expect(store.getState()).toMatchObject({ state: "saved", clash: false });
  });
});

describe("a clash in a tab that is another person's now", () => {
  it("is let go of, whatever is chosen", async () => {
    const h = host();
    const t = tab(h);
    const { store } = t.open();
    h.elsewhere({ layout: program(3, 9) });
    store.change({ layout: program(6, 5) });
    await pause();
    expect(store.getState().clash).toBe(true);
    t.kept.clear();
    expect(store.settle("mine")).toBeNull();
    await pause();
    expect(h.reps).toEqual([3, 9]);
    expect(store.getState().clash).toBe(false);
  });
});

describe("a tab that is another person's now", () => {
  const refused = async () => {
    const h = host();
    const t = tab(h);
    const { store } = t.open();
    h.refusal = new ApiError("forbidden", "Signed out", 403, {});
    store.change({ layout: program(6, 5) });
    await pause();
    expect(store.getState().state).toBe("refused");
    t.kept.clear();
    h.refusal = null;
    return { h, store };
  };

  it("does not send the first's change with an edit", async () => {
    const { h, store } = await refused();
    store.change({ layout: program(6, 7), title: "New name" });
    await pause();
    expect(h.reps).toEqual([5, 5]);
    expect(repsOf(store.getState().doc?.layout)).toEqual([5, 5]);
  });

  it("nor with a set-up change", async () => {
    const { h, store } = await refused();
    await store.beside({ online: true });
    await pause();
    expect(h.reps).toEqual([5, 5]);
  });
});

describe("putting a version back while something cannot be saved", () => {
  const putBack = async (
    h: ReturnType<typeof host>,
    store: ReturnType<typeof createWorkingCopy>,
  ) => {
    let put = false;
    const done = await store.putBack(async () => {
      put = true;
      h.elsewhere({ layout: program(1, 1) });
      return structuredClone(h.record());
    });
    return { put, done };
  };

  it("does not, and keeps the change, with no signal", async () => {
    const h = host();
    const { store } = tab(h).open();
    h.reachable = false;
    store.change({ layout: program(6, 5) });
    await pause();
    expect(await putBack(h, store)).toEqual({ put: false, done: false });
    expect(store.getState().state).toBe("refused");
    expect(repsOf(store.getState().doc?.layout)).toEqual([6, 5]);
  });

  it("does not while a clash waits", async () => {
    const h = host();
    const { store } = tab(h).open();
    h.elsewhere({ layout: program(8, 5) });
    store.change({ layout: program(6, 5) });
    await pause();
    expect(await putBack(h, store)).toEqual({ put: false, done: false });
    expect(store.getState().clash).toBe(true);
  });
});

describe("a save whose answer was lost, and then a refusal", () => {
  /** Saved on the host, with no answer; then the coach put the number back to what it was. */
  const lost = async () => {
    const h = host();
    const { store } = tab(h).open();
    h.lose = "one";
    h.after = () => {
      h.reachable = false;
    };
    store.change({ layout: program(6, 5) });
    await pause();
    expect(h.reps).toEqual([6, 5]);
    store.change({ layout: program(5, 5) });
    h.reachable = true;
    return { h, store };
  };
  /** The host also refuses a key it knows: who asks is checked before what was asked. */
  const refuseAll = (h: ReturnType<typeof host>, error: Error, reads = true) => {
    const { send, read } = h;
    let on = true;
    h.send = async (...of) => {
      if (on) throw error;
      return send(...of);
    };
    h.read = async () => {
      if (on && !reads) throw error;
      return read();
    };
    return () => {
      on = false;
    };
  };

  it.each([
    ["the program can be read", true],
    ["nor can it be read", false],
  ])("still sends what the coach did after it: %s", async (_, reads) => {
    const { h, store } = await lost();
    const allow = refuseAll(h, signedOut(), reads);
    await store.saveNow();
    expect(store.getState().state).toBe("refused");
    expect(repsOf(store.getState().doc?.layout)).toEqual([5, 5]);
    allow();
    await store.saveNow();
    expect(repsOf(store.getState().doc?.layout)).toEqual([5, 5]);
    expect(h.reps).toEqual([5, 5]);
    expect(store.getState()).toMatchObject({ state: "saved", clash: false });
  });
});

describe("a host that breaks on one thing", () => {
  const broken = () => new ApiError("internal", "Something went wrong", 500);

  it("does not stop the change that puts it right", async () => {
    const h = host();
    const { store } = tab(h).open();
    const { send } = h;
    h.send = async (...of) => {
      if (repsOf(of[0].layout)[0] === 6) throw broken();
      return send(...of);
    };
    store.change({ layout: program(6, 5) });
    await pause();
    expect(store.getState().state).toBe("refused");
    store.change({ layout: program(7, 5) });
    await pause();
    expect(h.reps).toEqual([7, 5]);
    expect(store.getState().state).toBe("saved");
  });

  it("over a set-up value still saves the program", async () => {
    const h = host();
    const { store } = tab(h).open();
    const { send } = h;
    let breaks = true;
    h.send = async (...of) => {
      if (breaks && "inTurn" in of[0]) throw broken();
      return send(...of);
    };
    store.change({ layout: program(6, 5) });
    expect(await store.beside({ inTurn: true })).toBe(false);
    expect(h.reps).toEqual([6, 5]);
    expect(store.getState()).toMatchObject({ state: "refused", setup: { inTurn: true } });
    breaks = false;
    await vi.advanceTimersByTimeAsync(60_000);
    expect(h.record().values.inTurn).toBe(true);
    expect(store.getState().state).toBe("saved");
  });
});

describe("a refusal that passes by itself", () => {
  it.each([
    ["timeout", undefined],
    ["config", undefined],
    ["conflict", { reason: "idempotency_key_in_flight" }],
  ])("is tried again: %s", async (code, details) => {
    const h = host();
    const { store } = tab(h).open();
    h.refusal = new ApiError(code, "Not now", 409, details);
    store.change({ layout: program(6, 5) });
    await pause();
    expect(store.getState().state).toBe("refused");
    h.refusal = null;
    await vi.advanceTimersByTimeAsync(60_000);
    expect(h.reps).toEqual([6, 5]);
    expect(store.getState().state).toBe("saved");
  });

  it("is not called no connection when it is a fault of the page's own", async () => {
    const h = host();
    const { store } = tab(h).open();
    h.refusal = new TypeError("x is not a function");
    store.change({ layout: program(6, 5) });
    await pause();
    expect(store.getState().message).toBe("The server didn’t answer. Trying again.");
  });
});

describe("taking the other's change", () => {
  it("keeps what the coach changed elsewhere in the program, and saves it", async () => {
    const h = host();
    const { store } = tab(h).open();
    h.elsewhere({ layout: program(3, 5) });
    store.change({ layout: program(6, 9), title: "Power" });
    await pause();
    expect(store.getState().clash).toBe(true);
    const both = store.settle("theirs");
    expect(repsOf(both?.doc.layout)).toEqual([3, 9]);
    expect(repsOf(both?.mine.layout)).toEqual([6, 9]);
    await pause();
    expect(h.reps).toEqual([3, 9]);
    expect(h.title).toBe("Power");
    expect(store.getState()).toMatchObject({ state: "saved", clash: false });
  });
});

describe("a version put back without an answer", () => {
  it("is shown when the host has it", async () => {
    const h = host();
    const { store } = tab(h).open();
    const done = await store.putBack(async () => {
      if (h.reps[0] === 1) return structuredClone(h.record()); // The same call: its answer.
      h.elsewhere({ layout: program(1, 1) });
      throw new NetworkError("The answer was lost");
    });
    expect(done).toBe(true);
    expect(repsOf(store.getState().doc?.layout)).toEqual([1, 1]);
    expect(store.getState().state).toBe("saved");
  });

  it("is said to have failed when the host does not, or refused it", async () => {
    const h = host();
    const { store } = tab(h).open();
    const gone = new NetworkError("No signal");
    await expect(store.putBack(() => Promise.reject(gone))).rejects.toBe(gone);
    const refused = new ApiError("forbidden", "You can’t", 403);
    await expect(
      store.putBack(async () => {
        h.elsewhere({ title: "Someone else’s" });
        throw refused;
      }),
    ).rejects.toBe(refused);
    expect(repsOf(store.getState().doc?.layout)).toEqual([5, 5]);
  });
});

describe("a set-up change whose answer was lost", () => {
  it.each([["here"], ["after a refresh"]])(
    "does not go over a newer one when sent again %s",
    async (where) => {
      const h = host();
      const t = tab(h);
      const { store } = t.open();
      h.lose = "one";
      h.after = () => h.elsewhere({ online: false });
      expect(await store.beside({ online: true })).toBe(false);
      const now = where === "here" ? store : t.open().store;
      await vi.advanceTimersByTimeAsync(60_000);
      expect(h.record().values.online).toBe(false);
      expect(now.getState().state).toBe("saved");
      now.change({ title: "Power" });
      await pause();
      expect(h.title).toBe("Power");
      expect(now.getState()).toMatchObject({ state: "saved", clash: false });
    },
  );
});

/** The host makes the next save, and its answer is this error: kept, and said again for its key. */
const breakAfter = (h: ReturnType<typeof host>, error: Error) => {
  const { send } = h;
  const broke = new Set<string>();
  let next = true;
  h.send = async (values, since, key) => {
    if (broke.has(key)) throw error;
    const out = await send(values, since, key);
    if (!next) return out;
    next = false;
    broke.add(key);
    throw error;
  };
};
const internal = () => new ApiError("internal", "Something went wrong", 500);
const signedOut = () => new ApiError("unauthenticated", "Sign in again", 401);

describe("a set-up value the host has, though it answered with a fault", () => {
  it("is seen to be there", async () => {
    const h = host();
    const { store } = tab(h).open();
    breakAfter(h, internal());
    await store.beside({ online: true });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(h.record().values.online).toBe(true);
    expect(store.getState().state).toBe("saved");
    expect(await store.saveNow()).toBe(true);
  });

  it("goes again as a new save when the host does not have it", async () => {
    const h = host();
    const { store } = tab(h).open();
    const { send } = h;
    const broke = new Set<string>();
    h.send = async (values, since, key) => {
      if (broke.size === 0 || broke.has(key)) {
        broke.add(key);
        throw internal();
      }
      return send(values, since, key);
    };
    await store.beside({ online: true });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(h.record().values.online).toBe(true);
    expect(store.getState().state).toBe("saved");
  });
});

describe("a set-up value set after one whose answer was lost", () => {
  it("does not take the first over someone's newer one", async () => {
    const h = host();
    const { store } = tab(h).open();
    h.lose = "one";
    h.after = () => h.elsewhere({ online: false });
    await store.beside({ online: true });
    await store.beside({ library: true });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(h.record().values).toMatchObject({ online: false, library: true });
    expect(store.getState().state).toBe("saved");
  });
});

describe("a set-up value set while signed out", () => {
  it.each([
    ["unauthenticated", 401],
    ["unknown_operation", 404], // What the public is told of an operation for staff.
  ])("is kept, and saved after signing in again: %s", async (code, status) => {
    const h = host();
    const t = tab(h);
    const { store } = t.open();
    h.refusal = new ApiError(code, "Sign in again", status);
    expect(await store.beside({ online: true })).toBe(false);
    expect(store.getState()).toMatchObject({ state: "refused", setup: { online: true } });
    h.refusal = null;
    const again = t.open().store;
    expect(again.getState().setup).toEqual({ online: true });
    await pause();
    expect(h.record().values.online).toBe(true);
    expect(again.getState().state).toBe("saved");
  });
});

describe("a version put back, when someone else saved since the program was opened", () => {
  it("is not said to be back when it never got there", async () => {
    const h = host();
    const { store } = tab(h).open();
    h.elsewhere({ title: "Someone else’s" });
    const gone = new NetworkError("No signal");
    await expect(store.putBack(() => Promise.reject(gone))).rejects.toBe(gone);
    expect(h.title).toBe("Someone else’s");
  });

  it("is asked for again when its answer was lost", async () => {
    const h = host();
    const { store } = tab(h).open();
    h.elsewhere({ title: "Someone else’s" });
    let asked = 0;
    const done = await store.putBack(async () => {
      if (++asked === 1) throw new NetworkError("The answer was lost");
      h.elsewhere({ layout: program(1, 1) });
      return structuredClone(h.record());
    });
    expect(done).toBe(true);
    expect(repsOf(store.getState().doc?.layout)).toEqual([1, 1]);
  });
});

describe("a save cut off by a refresh, and then a refusal", () => {
  it("does not take back what the coach did after it", async () => {
    const h = host();
    const t = tab(h);
    const { store } = t.open();
    store.change({ layout: program(6, 5) });
    // It lands, and the page is gone before the answer.
    const { send } = h;
    h.send = async (...of) => {
      await send(...of);
      return new Promise(() => undefined);
    };
    await pause();
    expect(h.reps).toEqual([6, 5]);
    h.send = async () => {
      throw signedOut();
    };
    const again = t.open().store;
    again.change({ layout: program(5, 5) });
    await pause();
    expect(again.getState().state).toBe("refused");
    h.send = send;
    await again.saveNow();
    expect(h.reps).toEqual([5, 5]);
    expect(again.getState()).toMatchObject({ state: "saved", clash: false });
  });
});

describe("a host that times out, or is set up wrong, on one thing", () => {
  it.each([["timeout"], ["config"]])("still saves what the coach writes next: %s", async (code) => {
    const h = host();
    const { store } = tab(h).open();
    const { send } = h;
    h.send = async (...of) => {
      if (repsOf(of[0].layout)[0] === 6) throw new ApiError(code, "Not now", 503);
      return send(...of);
    };
    store.change({ layout: program(6, 5) });
    await pause();
    store.change({ layout: program(7, 5) });
    await pause();
    expect(h.reps).toEqual([7, 5]);
    expect(store.getState().state).toBe("saved");
  });
});

describe("a save that may have landed under another's, when the host will not say", () => {
  /** 6 landed with no answer, someone saved `theirs` on it, and the coach then wrote `last`. */
  const under = async (theirs: Layout, last: number) => {
    const h = host();
    const { store } = tab(h).open();
    h.lose = "one";
    h.after = () => {
      h.elsewhere({ layout: theirs });
      h.reachable = false;
    };
    store.change({ layout: program(6, 5) });
    await pause();
    store.change({ layout: program(last, 5) });
    h.reachable = true;
    const { send } = h;
    h.send = async () => {
      throw signedOut();
    };
    await store.saveNow();
    h.send = send;
    await store.saveNow();
    return { h, store };
  };

  it.each([[5], [7]])("keeps what the coach wrote after it, and the other's: %s", async (last) => {
    const { h, store } = await under(program(6, 9), last);
    expect(store.getState()).toMatchObject({ state: "saved", clash: false });
    expect(h.reps).toEqual([last, 9]);
  });

  it("asks where the other wrote over it", async () => {
    const { h, store } = await under(program(8, 5), 5);
    expect(h.reps).toEqual([8, 5]);
    expect(store.getState().clash).toBe(true);
    store.settle("mine");
    await settle();
    expect(h.reps).toEqual([5, 5]);
  });

  it("does not undo a number put back when the save lands after the host was read", async () => {
    const h = host();
    const { store } = tab(h).open();
    const { send } = h;
    let first: Parameters<typeof send> | null = null;
    h.send = async (...of) => {
      if (first) return send(...of);
      first = of;
      store.change({ layout: program(5, 5) });
      throw internal(); // A gateway's: the save itself is still on its way.
    };
    const { read } = h;
    h.read = async () => {
      const out = await read();
      h.read = read;
      await send(...(first as unknown as Parameters<typeof send>));
      return out;
    };
    store.change({ layout: program(6, 5) });
    await pause();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(h.reps).toEqual([5, 5]);
    expect(store.getState()).toMatchObject({ state: "saved", clash: false });
  });
});

describe("a store let go of while its save is out", () => {
  it("does not take up that save again with the wrong copy", async () => {
    const h = host();
    const t = tab(h);
    const a = t.open().store;
    const { send } = h;
    let answer = () => undefined as unknown;
    h.send = async (...of) => {
      const out = await send(...of);
      await new Promise((resolve) => {
        answer = () => resolve(undefined);
      });
      return out;
    };
    a.change({ layout: program(6, 5) });
    await pause();
    h.send = send;
    const b = t.open().store; // The screen opened again in the same tab.
    a.change({ title: "Not A’s any more" });
    await b.saveNow();
    a.change({ title: "Power" });
    answer();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(h.reps).toEqual([6, 5]);
    expect(h.title).toBe("Power");
  });
});

describe("a clash where it is not known whether an earlier save landed", () => {
  /** (6,7) broke on the host, someone wrote 8 in the first, and the coach put their 6 back to 5. */
  const unclear = async () => {
    const h = host();
    const t = tab(h);
    const { store } = t.open();
    const { send } = h;
    h.send = async () => {
      throw internal();
    };
    store.change({ layout: program(6, 7) });
    await pause();
    h.send = send;
    h.elsewhere({ layout: program(8, 5) });
    store.change({ layout: program(5, 7) });
    await pause();
    expect(store.getState().clash).toBe(true);
    return { h, t, store };
  };

  it.each([
    ["mine", [5, 7]],
    ["theirs", [8, 7]],
  ] as const)("keeps the coach's other change, whichever they choose: %s", async (whose, reps) => {
    const { h, store } = await unclear();
    store.settle(whose);
    await pause();
    expect(h.reps).toEqual(reps);
    expect(store.getState()).toMatchObject({ state: "saved", clash: false });
  });

  it("is asked again after a refresh", async () => {
    const { h, t } = await unclear();
    const { store } = t.open();
    await pause();
    expect(store.getState().clash).toBe(true);
    store.settle("mine");
    await pause();
    expect(h.reps).toEqual([5, 7]);
  });

  it("keeps a change made beside one that clashes anyway", async () => {
    const h = host();
    const { store } = tab(h).open();
    h.lose = "one";
    h.after = () => h.elsewhere({ layout: program(8, 7) });
    store.change({ layout: program(6, 7) });
    await pause();
    const { send } = h;
    h.send = async () => {
      throw signedOut();
    };
    store.change({ layout: program(9, 5) });
    await pause();
    h.send = send;
    expect(store.getState().clash).toBe(true);
    store.settle("theirs");
    await pause();
    expect(h.reps).toEqual([8, 5]);
  });
});

describe("a clash beside blocks added and taken away, after a save that broke", () => {
  /** Blocks by their exercise's letter, each with its reps. */
  const blocks = (...of: [string, number][]): Layout => {
    const layout = program(...of.map(([, reps]) => reps)) as ReturnType<typeof JSON.parse>;
    of.forEach(([letter], i) => {
      layout.weeks[0].sessions[0].blocks[i].items[0].exercises[0].exercise = `exc_${letter}`;
    });
    return layout;
  };
  const lettersOf = (layout: unknown) =>
    (layout as ReturnType<typeof JSON.parse>).weeks[0].sessions[0].blocks
      .map((b: ReturnType<typeof JSON.parse>) => b.items[0].exercises[0].exercise.slice(4))
      .join("");
  type Block = [string, number];
  const a: Block = ["a", 5];
  const b: Block = ["b", 5];
  const c: Block = ["c", 5];
  const d: Block = ["d", 5];

  const run = async (first: Layout, theirs: Layout, last: Layout, whose: "mine" | "theirs") => {
    const h = host();
    h.elsewhere({ layout: blocks(a, b, c, d) });
    const { store } = tab(h).open();
    const { send } = h;
    h.send = async () => {
      throw internal();
    };
    store.change({ layout: first });
    await pause();
    h.send = send;
    h.elsewhere({ layout: theirs });
    store.change({ layout: last });
    await pause();
    if (store.getState().clash) store.settle(whose);
    await pause();
    expect(store.getState()).toMatchObject({ state: "saved", clash: false });
    return lettersOf(h.record().values.layout);
  };

  it.each([["at the top"], ["at the end"]])("keeps the block the other added %s", async (where) => {
    const theirs: [string, number][] = [["a", 6], b, c, d];
    const o: [string, number] = ["o", 5];
    const out = await run(
      blocks(b, c, d),
      where === "at the top" ? blocks(o, ...theirs) : blocks(...theirs, o),
      blocks(b, c),
      "mine",
    );
    expect(out).toBe(where === "at the top" ? "obc" : "bco");
  });

  it.each([["mine"], ["theirs"]] as const)("does not double one put back: %s", async (whose) => {
    const theirs = blocks(a, b, ["d", 6]);
    expect(await run(blocks(b, c), theirs, blocks(b, c, d), whose)).toBe("bd");
  });
});

describe("two saves that broke, the first of which lands late", () => {
  it("does not take back the second", async () => {
    const h = host();
    const { store } = tab(h).open();
    const { send, read } = h;
    let late: Parameters<typeof send> | null = null;
    h.send = async (...of) => {
      late ??= of;
      throw internal();
    };
    store.change({ layout: program(6, 5) });
    await pause();
    h.read = async () => {
      h.read = read;
      h.send = send;
      await send(...(late as unknown as Parameters<typeof send>));
      return read();
    };
    store.change({ layout: program(5, 5) });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(h.reps).toEqual([5, 5]);
    expect(store.getState()).toMatchObject({ state: "saved", clash: false });
  });
});

describe("a store let go of while it reads what a broken save came to", () => {
  it("does not undo the save the other store then made", async () => {
    const h = host();
    const t = tab(h);
    const a = t.open().store;
    const { send, read } = h;
    let answer = () => undefined as unknown;
    h.send = async () => {
      throw internal();
    };
    h.read = async () => {
      const out = await read();
      await new Promise((resolve) => {
        answer = () => resolve(undefined);
      });
      return out;
    };
    a.change({ layout: program(6, 5) });
    await pause();
    h.send = send;
    h.read = read;
    const b = t.open().store;
    a.change({ title: "Not A’s any more" });
    answer();
    await settle();
    await b.saveNow();
    a.change({ title: "Power" });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(h.reps).toEqual([6, 5]);
    expect(h.title).toBe("Power");
  });
});

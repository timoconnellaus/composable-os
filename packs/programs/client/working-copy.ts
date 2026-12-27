// The builder's working copy of one program, and how it gets to the host. No React.
//
// The rule: what a coach writes is on the host or still with them, never in neither place.
//
// - Every change is kept in the tab's own storage as it is made and taken out once it is saved, so
//   a refresh or a page that went before its save landed has it again.
// - A change is saved `SAVE_AFTER_MS` after the last, and at once when the screen is left or the
//   page is going. One save at a time; a change made during one is saved after it.
// - A save that did not reach the host is tried again, and when the connection is back.
// - A save says which copy it was made from (`record.update`'s `unchangedSince`, ADR 0865). When the
//   program was saved somewhere else since, the two are put together (merge.ts); where both changed
//   the same thing nothing is saved until the coach says whose to keep (`settle`).
import { isRetryable } from "@composable-os/client";
import type { Layout } from "../layout.ts";
import { t } from "../messages/en.ts";
import { faultsOf } from "./faults.ts";
import { equal, mergePrograms } from "./merge.ts";

/** How long the builder waits after the last edit before it saves the working copy. */
export const SAVE_AFTER_MS = 800;

export type SaveState = "saved" | "saving" | "unsaved" | "refused";

/** What the builder writes of a program. */
export interface WorkingDoc {
  layout: Layout;
  title: string;
  guidance: string;
}

/** A program as the host answers it, as far as the working copy reads it. */
export interface WorkingRecord {
  values: Record<string, unknown>;
  /** When it last changed; a client that says none saves without the check. */
  updatedAt?: string;
}

export interface WorkingState {
  /** Null until the program is read. */
  doc: WorkingDoc | null;
  state: SaveState;
  /** What the host refused, by path. */
  faults: Map<string, string>;
  /** Why the last save was not made, in words for the coach. */
  message: string | null;
  /** Someone saved a different change to the same thing: waits for `settle`. */
  clash: boolean;
}

/** The page's events this listens to while something is not saved; a phone app has none. */
export interface WorkingPage {
  addEventListener(name: string, fn: (event: unknown) => void): void;
  removeEventListener(name: string, fn: (event: unknown) => void): void;
}

export interface WorkingCopyOptions {
  /** The program's id. */
  key: string;
  read(): Promise<WorkingRecord>;
  send(values: Record<string, unknown>, unchangedSince: string | undefined): Promise<WorkingRecord>;
  /** The tab's own storage (`sessionStorage`), which a refresh keeps. */
  storage?:
    | {
        getItem(key: string): string | null;
        setItem(key: string, value: string): void;
        removeItem(key: string): void;
      }
    | undefined;
  page?: WorkingPage | undefined;
}

export type WorkingCopyStore = ReturnType<typeof createWorkingCopy>;

/** A copy both sides started from: the program as the host had it, and when that was. */
interface Base {
  doc: WorkingDoc;
  stamp: string | undefined;
}

export function emptyLayout(): Layout {
  return { weeks: [{ sessions: [] }] };
}

/** What the builder writes, of a program the host answered. */
export function workingDoc(record: WorkingRecord): WorkingDoc {
  return {
    layout: (record.values.layout as Layout | null) ?? emptyLayout(),
    title: String(record.values.title ?? ""),
    guidance: String(record.values.guidance ?? ""),
  };
}

const baseOf = (record: WorkingRecord): Base => ({
  doc: workingDoc(record),
  stamp: record.updatedAt,
});

const later = (fn: () => void, ms: number): unknown =>
  (globalThis as unknown as { setTimeout(fn: () => void, ms: number): unknown }).setTimeout(fn, ms);
const cancel = (handle: unknown) =>
  (globalThis as unknown as { clearTimeout(handle: unknown): void }).clearTimeout(handle);

/** Refused only because the program was saved somewhere else after this copy was read. */
const isStale = (error: unknown) => {
  const e = error as { code?: string; details?: { reason?: string } } | null;
  const reason = e?.details?.reason;
  return e?.code === "conflict" && (reason === "changed_meanwhile" || reason === "moved_meanwhile");
};
const isOffline = (error: unknown) =>
  error instanceof Error && (error.name === "NetworkError" || error.name === "TypeError");
/** The host did not answer, or not about this program: the same save may do later. */
const mayPass = (error: unknown) =>
  isOffline(error) ||
  isRetryable(error) ||
  ["internal", "unavailable", "rate_limited"].includes(
    (error as { code?: string } | null)?.code ?? "",
  );
const retryAfter = (tries: number) => Math.min(30_000, 2000 * 2 ** (tries - 1));
/** How often one save is put together with another's before it waits its turn. */
const ROUNDS = 5;

export function createWorkingCopy({ key, read, send, storage, page }: WorkingCopyOptions) {
  const keptAs = `cos.programs.unsaved.${key}`;
  const listeners = new Set<() => void>();
  let state: WorkingState = {
    doc: null,
    state: "saved",
    faults: new Map(),
    message: null,
    clash: false,
  };
  let base: Base | null = null;
  /** The program as someone else saved it, while a clash waits. */
  let theirs: Base | null = null;
  // Changes counted: made, and the last of them the host has.
  let made = 0;
  let saved = 0;
  let running: Promise<boolean> | null = null;
  /** Moved on by `reset`: a save from before it says nothing any more. */
  let epoch = 0;
  let timer: unknown = null;
  let tries = 0;
  /** What this store last put in the tab's storage. */
  let written: string | null = null;

  const waiting = () => made !== saved;
  const set = (next: Partial<WorkingState>) => {
    state = { ...state, ...next };
    for (const listener of [...listeners]) listener();
  };
  const unplan = () => {
    if (timer !== null) cancel(timer);
    timer = null;
  };
  const plan = (ms: number) => {
    unplan();
    timer = later(() => {
      timer = null;
      void saveNow();
    }, ms);
  };

  // --- The tab's storage and the page's events, while something waits ---
  let heard = false;
  const onOnline = () => void saveNow();
  const onLeave = (event: unknown) => {
    void saveNow();
    // The browser asks before the page goes, which gives the save the time to land.
    (event as { preventDefault?: () => void }).preventDefault?.();
  };
  const hear = (on: boolean) => {
    if (!page || heard === on) return;
    heard = on;
    const change = on ? page.addEventListener.bind(page) : page.removeEventListener.bind(page);
    change("online", onOnline);
    change("beforeunload", onLeave);
    change("pagehide", onOnline);
  };
  const keep = () => {
    hear(waiting());
    try {
      if (waiting()) {
        written = JSON.stringify({ base, doc: state.doc });
        storage?.setItem(keptAs, written);
      } else {
        // Another store of this tab may have written since: its change is not this one's to drop.
        if (written !== null && storage?.getItem(keptAs) === written) storage.removeItem(keptAs);
        written = null;
      }
    } catch {
      // Storage full or off: the change is still here and still saved, only a refresh loses it.
    }
  };
  /** A change this tab had not saved when the page went. */
  const wake = () => {
    if (waiting() || running) return;
    let text: string | null = null;
    let found: { base?: Base; doc?: WorkingDoc } | null = null;
    try {
      text = storage?.getItem(keptAs) ?? null;
      found = text ? JSON.parse(text) : null;
    } catch {
      return;
    }
    if (!found?.base?.doc?.layout || !found.doc?.layout) return;
    written = text;
    base = found.base;
    made++;
    set({ doc: found.doc, state: "unsaved" });
    hear(true);
    plan(SAVE_AFTER_MS);
  };

  // --- Saving ---
  const settled = () => {
    saved = made;
    tries = 0;
    theirs = null;
    keep();
    set({ state: "saved", faults: new Map(), message: null, clash: false });
  };
  const refuse = (error: unknown) => {
    if (mayPass(error)) {
      tries++;
      plan(retryAfter(tries));
      set({
        state: "refused",
        message: isOffline(error)
          ? t("gym.programs.builder.noConnection")
          : t("gym.programs.builder.tryingAgain"),
      });
      return;
    }
    set({
      state: "refused",
      faults: faultsOf(error),
      message: (error as { message?: string } | null)?.message ?? null,
    });
  };
  const save = async (): Promise<boolean> => {
    const at = epoch;
    set({ state: "saving" });
    let rounds = 0;
    while (waiting() && base && state.doc) {
      const doc = state.doc;
      const upTo = made;
      try {
        try {
          const out = await send(
            { layout: doc.layout, title: doc.title, guidance: doc.guidance || null },
            base.stamp,
          );
          if (at !== epoch) return true;
          base = { doc, stamp: out.updatedAt };
          saved = upTo;
          keep();
          continue;
        } catch (error) {
          if (at !== epoch) return true;
          if (!isStale(error) || ++rounds > ROUNDS) throw error;
        }
        const now = baseOf(await read());
        if (at !== epoch) return true;
        const both = mergePrograms(base.doc, state.doc, now.doc);
        if (both.clash) {
          theirs = now;
          keep();
          set({
            state: "refused",
            faults: new Map(),
            message: t("gym.programs.builder.alsoChanged"),
            clash: true,
          });
          return false;
        }
        base = now;
        if (equal(both.value, now.doc)) saved = made;
        if (!equal(both.value, state.doc)) set({ doc: both.value });
        keep();
      } catch (error) {
        if (at !== epoch) return true;
        refuse(error);
        return false;
      }
    }
    settled();
    return true;
  };
  /** Saves what waits now; whether the host has everything. */
  function saveNow(): Promise<boolean> {
    if (running) return running;
    if (theirs) return Promise.resolve(false);
    if (!waiting()) {
      if (state.state !== "saved") set({ state: "saved", message: null });
      return Promise.resolve(true);
    }
    unplan();
    const run: Promise<boolean> = save().finally(() => {
      if (running === run) running = null;
    });
    running = run;
    return run;
  }

  return {
    getState: () => state,
    /** Hears of every change; the last to stop listening has left the screen. */
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      wake();
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0 && waiting()) void saveNow();
      };
    },
    /** The program as it was just read. One older than what this has says nothing new. */
    offer(record: WorkingRecord) {
      const now = baseOf(record);
      if (!base) {
        base = now;
        set({ doc: now.doc });
        return;
      }
      if (running || theirs || !now.stamp || (base.stamp && now.stamp <= base.stamp)) return;
      if (!waiting()) {
        base = now;
        if (!equal(now.doc, state.doc)) set({ doc: now.doc });
      } else if (equal(now.doc, base.doc)) base = now;
    },
    /** An edit: shown at once, saved shortly after. */
    change(next: Partial<WorkingDoc>) {
      if (!state.doc) return;
      made++;
      tries = 0;
      state = { ...state, doc: { ...state.doc, ...next } };
      keep();
      if (theirs) return set({});
      if (!running) plan(SAVE_AFTER_MS);
      set({ state: "unsaved" });
    },
    saveNow,
    /** Whose change to keep where both changed the same thing. The rest of both is kept. */
    settle(whose: "mine" | "theirs"): WorkingDoc | null {
      if (!theirs || !base || !state.doc) return state.doc;
      const now = theirs;
      if (whose === "theirs") {
        base = now;
        state = { ...state, doc: now.doc };
        settled();
        return now.doc;
      }
      const { value } = mergePrograms(base.doc, state.doc, now.doc);
      base = now;
      theirs = null;
      made++;
      set({ doc: value, clash: false, message: null });
      keep();
      void saveNow();
      return value;
    },
    /** The program as a version had it, once the host has put that back. */
    reset(next: Partial<WorkingDoc>, stamp: string | undefined) {
      if (!state.doc) return;
      epoch++;
      running = null;
      unplan();
      const doc = { ...state.doc, ...next };
      base = { doc, stamp: stamp ?? base?.stamp };
      state = { ...state, doc };
      settled();
    },
    /** A write beside the working copy (an online program's set-up), said as one of its saves. */
    async beside(write: () => Promise<WorkingRecord>): Promise<void> {
      set({ state: "saving" });
      try {
        const now = baseOf(await write());
        if (!running && base && now.stamp && equal(now.doc, base.doc)) base = now;
        if (theirs) set({ state: "refused" });
        else if (!running)
          set(waiting() ? { state: "unsaved" } : { state: "saved", message: null });
      } catch (error) {
        set({
          state: "refused",
          message: isOffline(error)
            ? t("gym.programs.builder.setupNotSaved")
            : ((error as { message?: string } | null)?.message ?? null),
        });
      }
    },
  };
}

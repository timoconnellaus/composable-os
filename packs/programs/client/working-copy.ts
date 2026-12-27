// The builder's working copy of one program, and how it gets to the host. No React.
//
// The rule: what a coach writes is on the host or still with them, never in neither place.
//
// - Every change is kept in the tab's own storage as it is made and taken out once it is saved, so
//   a refresh or a page that went before its save landed has it again. The last store to write
//   there has the change: one left behind by it (the screen opened again) sends nothing more.
// - A change is saved `SAVE_AFTER_MS` after the last, and at once when the screen is left or the
//   page is going. One save at a time; a change made during one is saved after it.
// - A save that did not reach the host is tried again, and when the connection is back.
// - A save says which copy it was made from (`record.update`'s `unchangedSince`, ADR 0865). When the
//   program was saved somewhere else since, the two are put together (merge.ts); where both changed
//   the same thing nothing is saved until the coach says whose to keep (`settle`).
// - A set-up change (`beside`) is a value of its own: saved first, and never part of a clash.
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
  /** Set-up values changed here that the program, as it was last read, may not have yet. */
  setup: Record<string, unknown>;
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

/** What the tab's storage keeps of a change not saved yet. */
interface Stash {
  /** Which store wrote it. */
  by: string;
  base: Base;
  doc: WorkingDoc;
  setup: Record<string, unknown> | null;
  /** Programs sent without an answer: the host may have any of them. */
  sent: WorkingDoc[];
}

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
/** How many unanswered saves are remembered. */
const SENT = 3;
/** How often one save is put together with another's before it waits its turn. */
const ROUNDS = 5;

export function createWorkingCopy({ key, read, send, storage, page }: WorkingCopyOptions) {
  const keptAs = `cos.programs.unsaved.${key}`;
  const by = `${Date.now()}.${Math.random()}`;
  const listeners = new Set<() => void>();
  let state: WorkingState = {
    doc: null,
    state: "saved",
    faults: new Map(),
    message: null,
    clash: false,
    setup: {},
  };
  let base: Base | null = null;
  /** The program as someone else saved it, while a clash waits. */
  let theirs: Base | null = null;
  // Changes to the program counted: made, and the last of them the host has.
  let made = 0;
  let saved = 0;
  /** Set-up values the host does not have yet. */
  let setup: Record<string, unknown> | null = null;
  let sent: WorkingDoc[] = [];
  /** A save, or a version being put back: one at a time. */
  let running: Promise<boolean> | null = null;
  let timer: unknown = null;
  let tries = 0;
  /** What this store last put in the tab's storage. */
  let written: string | null = null;
  let whenSaved: (() => void)[] = [];

  /** The program has a change the host does not. */
  const waiting = () => made !== saved;
  const pending = () => waiting() || setup !== null;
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
    if (!owned()) return retire();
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
    hear(pending());
    try {
      if (pending() && base && state.doc) {
        const stash: Stash = { by, base, doc: state.doc, setup, sent };
        const text = JSON.stringify(stash);
        storage?.setItem(keptAs, text);
        written = storage ? text : null;
        return;
      }
      // Another store of this tab may have written since: its change is not this one's to drop.
      if (owned() && written !== null) storage?.removeItem(keptAs);
    } catch {
      // Storage full or off: the change is still here and still saved, only a refresh loses it.
      // What was kept before is older than the change, so it must not come back in its place.
      try {
        storage?.removeItem(keptAs);
      } catch {}
    }
    written = null;
  };
  /**
   * Whether what waits is still this store's to save: not once the same tab's storage holds
   * another's, or was emptied (the screen was opened again, or another person signed in).
   */
  function owned(): boolean {
    if (written === null) return true;
    try {
      return storage?.getItem(keptAs) === written;
    } catch {
      return true;
    }
  }
  /** Lets go of what waits: another store has it now. */
  function retire(): void {
    unplan();
    saved = made;
    setup = null;
    sent = [];
    theirs = null;
    written = null;
    whenSaved = [];
    hear(false);
    set({
      doc: base?.doc ?? state.doc,
      state: "saved",
      faults: new Map(),
      message: null,
      clash: false,
      setup: {},
    });
  }
  /** A change this tab had not saved when the page went. */
  const wake = () => {
    if (pending() || running) return;
    let found: Partial<Stash> | null = null;
    try {
      const text = storage?.getItem(keptAs);
      found = text ? JSON.parse(text) : null;
    } catch {
      return;
    }
    if (!found?.base?.doc?.layout || !found.doc?.layout) return;
    base = found.base;
    setup = found.setup ?? null;
    sent = found.sent ?? [];
    if (setup === null || !equal(found.doc, base.doc)) made++;
    state = { ...state, doc: found.doc, setup: { ...setup } };
    keep();
    plan(SAVE_AFTER_MS);
    set({ state: "unsaved" });
  };

  // --- Saving ---
  /** The host has all of it. */
  const settled = () => {
    saved = made;
    tries = 0;
    theirs = null;
    sent = [];
    keep();
    set({
      state: pending() ? "unsaved" : "saved",
      faults: new Map(),
      message: null,
      clash: false,
    });
    if (pending()) return;
    const told = whenSaved;
    whenSaved = [];
    for (const tell of told) tell();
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
  const clashes = () =>
    set({
      state: "refused",
      faults: new Map(),
      message: t("gym.programs.builder.alsoChanged"),
      clash: true,
    });
  /** Sends the set-up values that wait. Throws when they may still get there later. */
  const saveSetup = async (values: Record<string, unknown>): Promise<unknown> => {
    let refusal: unknown = null;
    let out: WorkingRecord | null = null;
    try {
      out = await send(values, undefined);
    } catch (error) {
      if (mayPass(error)) throw error;
      refusal = error;
    }
    if (!owned()) return null;
    // What was changed again while this was out still waits.
    const left = Object.entries(setup ?? {}).filter(([k, v]) => !(k in values) || values[k] !== v);
    setup = left.length ? Object.fromEntries(left) : null;
    if (refusal)
      state = {
        ...state,
        setup: Object.fromEntries(
          Object.entries(state.setup).filter(([k]) => !(k in values) || (setup && k in setup)),
        ),
      };
    if (out) {
      const now = baseOf(out);
      if (base && equal(now.doc, base.doc)) base = now;
      else if (!waiting()) {
        base = now;
        state = { ...state, doc: now.doc };
      }
    }
    keep();
    return refusal;
  };
  /**
   * What this copy and the host's last had in common. A save of its own whose answer was lost may be
   * in the host's, with another's on top: what came after it is new, even a number put back.
   */
  const commonWith = (from: WorkingDoc, mine: WorkingDoc, now: WorkingDoc): WorkingDoc => {
    const exact = sent.find((d) => equal(d, now));
    if (exact) return exact;
    const others = sent.filter((d) => !equal(d, from)).reverse();
    const landed = others.find((d) => {
      const both = mergePrograms(from, d, now);
      return !both.clash && equal(both.value, now);
    });
    if (landed) return landed;
    // The other wrote where this copy had, and the coach has put that back since: theirs to decide.
    if (mergePrograms(from, mine, now).clash) return from;
    return others.find((d) => mergePrograms(from, d, now).clash) ?? from;
  };
  const save = async (): Promise<boolean> => {
    // A clash that waits stays on the screen while a set-up change is saved beside it.
    if (!theirs) set({ state: "saving" });
    let rounds = 0;
    /** Why a set-up value was refused for good. */
    let refusal: unknown = null;
    while (pending() && base && state.doc) {
      if (!owned()) {
        retire();
        return false;
      }
      if (setup) {
        try {
          refusal = (await saveSetup(setup)) ?? refusal;
        } catch (error) {
          if (theirs) plan(retryAfter(++tries));
          else refuse(error);
          return false;
        }
        continue;
      }
      if (theirs) break;
      const doc = state.doc;
      const upTo = made;
      try {
        let now: Base | null = null;
        // Whether an unanswered save landed is asked before another goes: at most a few can be open.
        if (sent.length) {
          now = baseOf(await read());
          if (!owned()) continue;
          if (now.stamp && now.stamp === base.stamp) now = null;
        }
        if (!now) {
          const again = sent.some((d) => equal(d, doc));
          try {
            // Said before it goes: a page closed now does not hear whether it landed.
            if (!again) sent = [...sent, doc].slice(-SENT);
            keep();
            const out = baseOf(
              await send(
                { layout: doc.layout, title: doc.title, guidance: doc.guidance || null },
                base.stamp,
              ),
            );
            if (!owned()) continue;
            saved = upTo;
            sent = [];
            if (equal(out.doc, doc)) {
              base = out;
              keep();
              continue;
            }
            // The host reads its answer after it saves: another's save may be in it already.
            base = { doc, stamp: base.stamp };
            now = out;
          } catch (error) {
            if (!owned()) continue;
            if (!mayPass(error) && !again) sent = sent.filter((d) => d !== doc);
            if (!isStale(error) || ++rounds > ROUNDS) throw error;
            now = baseOf(await read());
            if (!owned()) continue;
          }
        }
        const from = commonWith(base.doc, state.doc, now.doc);
        const both = mergePrograms(from, state.doc, now.doc);
        if (both.clash) {
          theirs = now;
          base = { doc: from, stamp: base.stamp };
          keep();
          break;
        }
        base = now;
        sent = [];
        if (equal(both.value, now.doc)) saved = made;
        if (!equal(both.value, state.doc)) set({ doc: both.value });
        keep();
      } catch (error) {
        // Changed while it was out (the number put right): that has not been refused.
        if (!mayPass(error) && made !== upTo) {
          keep();
          continue;
        }
        refuse(error);
        return false;
      }
    }
    if (theirs) {
      clashes();
      return false;
    }
    settled();
    if (!refusal) return true;
    refuse(refusal);
    return false;
  };
  /** One thing at a time with the host. */
  const run = (what: () => Promise<boolean>): Promise<boolean> => {
    unplan();
    const now: Promise<boolean> = what().finally(() => {
      if (running === now) running = null;
    });
    running = now;
    return now;
  };
  /** Saves what waits now; whether the host has everything. */
  function saveNow(): Promise<boolean> {
    if (running) return running;
    if (pending() && !owned()) retire();
    if (theirs && !setup) return Promise.resolve(false);
    if (!pending()) {
      if (state.state !== "saved") set({ state: "saved", message: null });
      return Promise.resolve(true);
    }
    return run(save);
  }

  return {
    getState: () => state,
    /** Hears of every change; the last to stop listening has left the screen. */
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      wake();
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0 && pending()) void saveNow();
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
      const older = Boolean(now.stamp && base.stamp && now.stamp < base.stamp);
      // The set-up values saved from here are in it.
      if (!setup && !older && Object.keys(state.setup).length) set({ setup: {} });
      if (running || theirs || !now.stamp || (base.stamp && now.stamp <= base.stamp)) return;
      if (!waiting()) {
        base = now;
        if (!equal(now.doc, state.doc)) set({ doc: now.doc });
      } else if (equal(now.doc, base.doc)) base = now;
    },
    /** An edit: shown at once, saved shortly after. */
    change(next: Partial<WorkingDoc>) {
      if (!state.doc) return;
      // Made on what is no longer this store's: it cannot be told from the rest of it.
      if (pending() && !owned()) return retire();
      made++;
      tries = 0;
      state = { ...state, doc: { ...state.doc, ...next } };
      keep();
      if (theirs) return set({});
      if (!running) plan(SAVE_AFTER_MS);
      set({ state: "unsaved" });
    },
    saveNow,
    /** Once the host has everything, however many tries that takes. */
    onceSaved(): Promise<void> {
      if (!pending() && !running) return Promise.resolve();
      return new Promise((resolve) => void whenSaved.push(resolve));
    },
    /**
     * Whose change to keep where both changed the same thing; the rest of both is kept. Answers the
     * program as it now is (`doc`), and as it would be with the coach's kept (`mine`), for undo.
     */
    settle(whose: "mine" | "theirs"): { doc: WorkingDoc; mine: WorkingDoc } | null {
      if (!theirs || !base || !state.doc) return null;
      const now = theirs;
      const mine = mergePrograms(base.doc, state.doc, now.doc).value;
      base = now;
      if (whose === "theirs") {
        state = { ...state, doc: now.doc };
        settled();
        return { doc: now.doc, mine };
      }
      theirs = null;
      sent = [];
      made++;
      set({ doc: mine, clash: false, message: null });
      keep();
      void saveNow();
      return { doc: mine, mine };
    },
    /**
     * Has the host put a version back (`put`) and shows it. What waits is saved first, and nothing
     * is sent while it is out: a save landing after it would undo it. Answers false, with nothing put
     * back, where what waits cannot be saved: it would be lost.
     */
    async putBack(put: () => Promise<WorkingRecord>): Promise<boolean> {
      if (!(await saveNow())) return false;
      while (running) await running;
      if (pending()) return false;
      let failed: { error: unknown } | null = null;
      await run(async () => {
        try {
          await Promise.resolve(); // So that a change made as it goes out finds it running.
          base = baseOf(await put());
          state = { ...state, doc: base.doc };
          settled();
        } catch (error) {
          failed = { error };
        }
        return !failed;
      });
      if (pending() && !theirs) plan(SAVE_AFTER_MS);
      if (failed) throw (failed as { error: unknown }).error;
      return true;
    },
    /**
     * Set-up values beside the program (an online program's, a class program's), saved at once.
     * Whether the host then has everything.
     */
    beside(values: Record<string, unknown>): Promise<boolean> {
      if (pending() && !owned()) {
        retire();
        return Promise.resolve(false);
      }
      setup = { ...setup, ...values };
      tries = 0;
      state = { ...state, setup: { ...state.setup, ...values } };
      keep();
      set({});
      return saveNow();
    },
  };
}

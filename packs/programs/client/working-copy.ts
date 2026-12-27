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
// - A save without an answer may have landed. It is sent again with its own key before anything
//   else goes: the host then answers as it did, saves it now, or says the program moved on
//   without it (ADR 0416). So which copy both sides started from is known, not guessed. Where the
//   host refuses to say (signed out since), the program is read, or asked for again later.
// - A save says which copy it was made from (`record.update`'s `unchangedSince`, ADR 0865). When the
//   program was saved somewhere else since, the two are put together (merge.ts); where both changed
//   the same thing nothing is saved until the coach says whose to keep (`settle`).
// - What is refused for who asked (signed out) is kept, and goes when something is next saved.
// - A set-up change (`beside`) is a value of its own: saved first, and never part of a clash.
import { defaultRandomKey, isRetryable } from "@composable-os/client";
import type { Layout } from "../layout.ts";
import { t } from "../messages/en.ts";
import { faultsOf } from "./faults.ts";
import { equal, mergePrograms, sameShape } from "./merge.ts";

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
  /** Saves. The same `idempotencyKey` again is the same save: its answer, not a second one. */
  send(
    values: Record<string, unknown>,
    unchangedSince: string | undefined,
    idempotencyKey: string,
  ): Promise<WorkingRecord>;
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

/** A save of the program that is out, or whose answer was lost: what it says, to say it again. */
interface Sent {
  key: string;
  doc: WorkingDoc;
  since: string | undefined;
  /** When it first went (ms): the host remembers a key for a day. */
  at: number;
  /** It went at least once with no clear answer: the host may have it. */
  unsure?: boolean;
}

/** What a save came to: the host's copy, and the copy this one and it both started from. */
interface Exchanged {
  from: Base;
  /** What they may have started from instead: the host does not say which. */
  or?: Sent | null;
  now: Base;
}

/** Set-up values that went: the same values again are the same save. */
interface SetupSent {
  key: string;
  values: Record<string, unknown>;
}

/** What the tab's storage keeps of a change not saved yet. */
interface Stash {
  /** Which store wrote it. */
  by: string;
  base: Base;
  doc: WorkingDoc;
  setup: Record<string, unknown> | null;
  /** A save without an answer: the host may have it. */
  sent: Sent | null;
  setupSent: SetupSent | null;
  /** A save let go of as not landed. */
  doubted: Sent | null;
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
const reasonOf = (error: unknown) =>
  (error as { details?: { reason?: string } } | null)?.details?.reason;
const codeOf = (error: unknown) => (error as { code?: string } | null)?.code;
/** The save landed, and the host did not keep its answer. */
const isAnswerLost = (error: unknown) => reasonOf(error) === "idempotency_response_lost";
const isOffline = (error: unknown) => error instanceof Error && error.name === "NetworkError";
/** Broken, here or on the host: it says nothing of what was sent, nor whether it landed. */
const isBroken = (error: unknown) =>
  !isOffline(error) && ["internal", "timeout", "config"].includes(codeOf(error) ?? "internal");
/** Refused for who asked, not what: signed out, a caller is told a staff operation is not there. */
const isSignedOut = (error: unknown) =>
  ["unauthenticated", "unknown_operation"].includes(codeOf(error) ?? "");
/** The host did not answer, or not about this program: the same save may do later. */
const mayPass = (error: unknown) =>
  isOffline(error) ||
  isBroken(error) ||
  isRetryable(error) ||
  ["unavailable", "rate_limited"].includes(codeOf(error) ?? "") ||
  reasonOf(error) === "idempotency_key_in_flight";
const retryAfter = (tries: number) => Math.min(30_000, 2000 * 2 ** (tries - 1));
/** How long a key surely still names its save: less than the host keeps it (24 hours). */
const KEY_KNOWN_MS = 23 * 3600 * 1000;
/**
 * The host's copy as it is `now`, and what this one had in common with it, where the host does not
 * say which of `outs` landed, the newest first. Nothing of another's in the way, the copy itself
 * says: it has what was sent, or not. Where someone wrote over the same thing, it may have (`or`).
 */
function startOf(outs: (Sent | null)[], since: Base, now: Base): Exchanged {
  let or: Sent | null = null;
  for (const out of outs) {
    // One that put everything back to `since` says nothing: the copy has that anyway.
    if (!out || equal(out.doc, since.doc)) continue;
    const had = mergePrograms(since.doc, out.doc, now.doc);
    if (had.clash) or ??= out;
    else if (equal(had.value, now.doc)) return { from: { doc: out.doc, stamp: out.since }, now };
  }
  return { from: since, or, now };
}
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
  let sent: Sent | null = null;
  let setupSent: SetupSent | null = null;
  /**
   * A save let go of as not landed, on the word of the program: it may have landed since. While a
   * clash waits, the one that is not known to be in `theirs`.
   */
  let doubted: Sent | null = null;
  /** How often this store let go of what it had: a save out from before is not its own any more. */
  let retired = 0;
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
        const stash: Stash = { by, base, doc: state.doc, setup, sent, setupSent, doubted };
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
    retired++;
    saved = made;
    setup = null;
    sent = null;
    setupSent = null;
    doubted = null;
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
    // The page went without hearing of it: it may have landed.
    sent = found.sent?.key ? { ...found.sent, unsure: true } : null;
    setupSent = found.setupSent?.key ? found.setupSent : null;
    doubted = found.doubted?.key ? found.doubted : null;
    if (setup === null || sent || !equal(found.doc, base.doc)) made++;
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
    sent = null;
    doubted = null;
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
  /**
   * Sends the set-up values that wait, or first those that have no answer yet: sent again with
   * their own key they do not go over someone's newer ones. Throws when they may still get there.
   */
  const saveSetup = async (
    waits: Record<string, unknown>,
    ours: () => boolean,
  ): Promise<unknown> => {
    setupSent ??= { key: defaultRandomKey(), values: waits };
    const { values } = setupSent;
    let refusal: unknown = null;
    let out: WorkingRecord | null = null;
    keep();
    try {
      out = await send(values, undefined, setupSent.key);
    } catch (error) {
      if (isBroken(error)) {
        // The host says the same for the same key: the program itself says whether it has them.
        const now = await read().catch(() => null);
        if (!now || !ours()) throw error;
        if (!Object.entries(values).every(([k, v]) => equal(now.values[k] ?? null, v ?? null))) {
          setupSent = null;
          throw error;
        }
        out = now;
      } else if (mayPass(error) || isSignedOut(error)) throw error;
      else if (!isAnswerLost(error)) refusal = error;
    }
    if (!ours()) return null;
    setupSent = null;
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
    // The answer to a save made before is as old as that save: it says nothing new.
    const old = Boolean(out?.updatedAt && base?.stamp && out.updatedAt < base.stamp);
    if (out && !old) {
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
   * Sends the program, or first the save that has no answer yet. Answers the host's copy and what
   * this one had in common with it (`from`). Throws when it was refused, or has no answer; `sent`
   * is then left only where the save may still have landed, or is to go again as it was.
   */
  const exchange = async (since: Base, doc: WorkingDoc): Promise<Exchanged> => {
    sent ??= { key: defaultRandomKey(), doc, since: since.stamp, at: Date.now() };
    const out = sent;
    // Kept before it goes: a page closed now does not hear whether it landed.
    keep();
    const landed = { doc: out.doc, stamp: out.since };
    try {
      const { layout, title, guidance } = out.doc;
      const now = await send({ layout, title, guidance: guidance || null }, out.since, out.key);
      // The host reads its answer after it saves: another's save may be in it already.
      return { from: landed, now: baseOf(now) };
    } catch (error) {
      if (isAnswerLost(error)) {
        out.unsure = true; // Should the read fail and the host then refuse to say so again.
        return { from: landed, now: baseOf(await read()) };
      }
      if (isStale(error)) {
        const now = baseOf(await read());
        // A host that has forgotten the key does not say whether this save landed.
        const forgotten = Date.now() - out.at > KEY_KNOWN_MS;
        return startOf(forgotten ? [out, doubted] : [doubted], since, now);
      }
      const broken = isBroken(error);
      if (mayPass(error)) {
        out.unsure = true;
        if (!broken) throw error;
      }
      // Refused, and never sent before without an answer: it did not land.
      if (!out.unsure) {
        sent = null;
        throw error;
      }
      // It may have landed, now or before: the program itself says. Not read, it is asked again.
      let now: Base;
      try {
        now = baseOf(await read());
      } catch {
        throw error;
      }
      if (equal(now.doc, out.doc) || now.stamp !== out.since)
        return startOf([out, doubted], since, now);
      // It is not there. What broke on this may not on a save made anew.
      sent = null;
      doubted = out;
      throw error;
    }
  };
  const save = async (): Promise<boolean> => {
    // A clash that waits stays on the screen while a set-up change is saved beside it.
    if (!theirs) set({ state: "saving" });
    const started = retired;
    const ours = () => started === retired && owned();
    /** Another store has what this was saving; what was changed here since is saved by itself. */
    const letGo = () => {
      if (!owned()) retire();
      sent = null;
      doubted = null;
      if (pending()) plan(SAVE_AFTER_MS);
      return false;
    };
    let rounds = 0;
    /** Why a set-up value was refused for good. */
    let refusal: unknown = null;
    /** Why a set-up value waits for another try: the program does not wait for it. */
    let held: unknown = null;
    while ((waiting() || (setup && !held)) && base && state.doc) {
      if (!ours()) return letGo();
      if (setup && !held) {
        try {
          refusal = (await saveSetup(setup, ours)) ?? refusal;
          if (!ours()) return letGo();
        } catch (error) {
          if (!ours()) return letGo();
          if (isOffline(error) && !theirs) {
            refuse(error);
            return false;
          }
          held = error;
        }
        continue;
      }
      if (theirs) break;
      const doc = state.doc;
      const going = sent?.doc ?? doc;
      try {
        const { from, or, now } = await exchange(base, doc);
        if (!ours()) return letGo();
        sent = null;
        doubted = or ?? null;
        const both = mergePrograms(from.doc, state.doc, now.doc);
        const other = or && mergePrograms(or.doc, state.doc, now.doc);
        // Not known which, and it matters: the coach says.
        const unclear = Boolean(other && !both.clash && !equal(other.value, both.value));
        if (both.clash || unclear) {
          theirs = now;
          base = from;
          keep();
          break;
        }
        doubted = null;
        base = now;
        if (equal(both.value, now.doc)) saved = made;
        if (!equal(both.value, state.doc)) set({ doc: both.value });
        keep();
        if (pending() && ++rounds > ROUNDS) {
          // Saved elsewhere again and again: let it rest.
          plan(retryAfter(++tries));
          set({ state: "unsaved" });
          return false;
        }
      } catch (error) {
        if (!ours()) return letGo();
        keep();
        // Changed since it was written (the number put right): that has not been refused.
        if (!sent && !equal(going, state.doc)) continue;
        refuse(error);
        return false;
      }
    }
    if (theirs) {
      clashes();
      if (held && mayPass(held)) plan(retryAfter(++tries));
      return false;
    }
    const tried = tries;
    settled();
    if (held) tries = tried;
    const why = held ?? refusal;
    if (!why) return true;
    refuse(why);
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
      if (!owned()) {
        retire();
        return null;
      }
      const now = theirs;
      const [coach, start] = [state.doc, base.doc];
      /** With the coach's kept over the other's, or the other way round. */
      const both = (coachFirst: boolean) => {
        const from = (then: WorkingDoc, at: WorkingDoc) =>
          (coachFirst ? mergePrograms(then, coach, at) : mergePrograms(then, at, coach)).value;
        const first = from(start, now.doc);
        if (!doubted) return first;
        // What the coach put back since a save that may have landed is theirs too: values only,
        // as a block missing from one copy may as well be one the other person added.
        const second = from(doubted.doc, first);
        return sameShape(first.layout, second.layout) ? second : first;
      };
      const mine = both(true);
      const doc = whose === "mine" ? mine : both(false);
      base = now;
      doubted = null;
      if (equal(doc, now.doc)) {
        state = { ...state, doc: now.doc };
        settled();
        return { doc: now.doc, mine };
      }
      theirs = null;
      made++;
      set({ doc, clash: false, message: null });
      keep();
      void saveNow();
      return { doc, mine };
    },
    /**
     * Has the host put a version back (`put`) and shows it. What waits is saved first, and nothing
     * is sent while it is out: a save landing after it would undo it. Answers false, with nothing put
     * back, where what waits cannot be saved: it would be lost. With no answer `put` is called once
     * more, and must be the same call (the same key), which the host does once.
     */
    async putBack(put: () => Promise<WorkingRecord>): Promise<boolean> {
      if (!(await saveNow())) return false;
      while (running) await running;
      if (pending()) return false;
      let failed: { error: unknown } | null = null;
      const answered = async (again: boolean): Promise<Base> => {
        try {
          return baseOf(await put());
        } catch (error) {
          if (isAnswerLost(error)) return baseOf(await read());
          if (!again || !mayPass(error)) throw error;
          return answered(false).catch(() => Promise.reject(error));
        }
      };
      await run(async () => {
        try {
          await Promise.resolve(); // So that a change made as it goes out finds it running.
          base = await answered(true);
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

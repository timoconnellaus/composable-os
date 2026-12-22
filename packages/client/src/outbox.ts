// Writes kept on the device until they reach the host (stage 105 step 5, ADR 1388). A screen used
// where signal is poor (a stocktake in a shed, a visit marked done in a basement) hands its write
// to an outbox: it is stored at once, shown as kept, and sent when the host can be reached, oldest
// first. Each write carries its own id, which the operation takes as its idempotency key (a
// count's `countId`), so one sent twice changes nothing.
//
// What is kept is the call's input and nothing the host decides: the host still judges every
// write when it arrives. One it refuses stays in the outbox with the host's words until the
// person dismisses it; one that did not reach the host stays to be sent again.
//
// No React and no storage of its own: an app gives it somewhere to keep text (AsyncStorage on a
// phone, localStorage in a browser) and the call that sends one write.

import { ApiError } from "./errors.ts";

/** Somewhere to keep text on the device: AsyncStorage's and localStorage's shape. */
export interface OutboxStorage {
  getItem(key: string): string | null | Promise<string | null>;
  setItem(key: string, value: string): void | Promise<void>;
}

/** One write kept on the device. */
export interface KeptWrite<I> {
  /** The write's own id, made where it was entered: its idempotency key at the host. */
  id: string;
  /** Which write it is, for an outbox that keeps more than one kind ("count"). */
  kind: string;
  input: I;
  /** When it was entered on the device (ISO). */
  at: string;
  /** The host's words when it refused the write; null while it waits to be sent. */
  refusal: string | null;
}

export interface Outbox<I> {
  /** Resolves once what the device kept from before has been read. */
  ready(): Promise<void>;
  /** What is kept, oldest first: the same array until something changes. */
  entries(): readonly KeptWrite<I>[];
  /**
   * Keeps a write. One with the same id and not yet refused is replaced, never doubled: that is
   * for the same input entered again. A changed input takes a new id, because the host answers a
   * key it has already seen with what it did the first time.
   */
  add(kind: string, input: I, id: string): Promise<KeptWrite<I>>;
  /**
   * Sends what waits, oldest first, until nothing new waits. Stops at the first write the host
   * did not answer (the rest wait their turn); a write the host refuses is marked with its words
   * and passed over.
   */
  flush(): Promise<void>;
  /** Takes a write out: a refused one the person has read. */
  dismiss(id: string): Promise<void>;
  /** Called after every change; returns the way to stop. */
  subscribe(listener: () => void): () => void;
}

export interface OutboxOptions<I> {
  storage: OutboxStorage;
  /** The storage key: one for each signed-in person and host, so nobody sends another's writes. */
  key: string;
  /** Sends one write to the host. A refusal or a failure to reach it is thrown. */
  send: (write: KeptWrite<I>) => Promise<unknown>;
  /** The words of a refusal, for the person. Default: the error's message. */
  words?: (error: unknown) => string;
  /**
   * Whether a failed send is the host refusing the write, as against the write not having got
   * through. Default: `isRefusal`. Anything else keeps the write waiting.
   */
  refused?: (error: unknown) => boolean;
  now?: () => Date;
}

/** A request the host did not judge: asked to wait, to try later, or to sign in first. */
const NOT_JUDGED = new Set([401, 408, 425, 429]);

/**
 * Whether an error is the host's own refusal of a write: its envelope, with a code of its own and
 * a status that says the request was judged and turned down. A dropped connection, an answer cut
 * off, a proxy's page, a 5xx, an expired session and a bug are none of them a refusal: the write
 * may not have been judged at all, so it is kept and sent again.
 */
export function isRefusal(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    error.status >= 400 &&
    error.status < 500 &&
    !NOT_JUDGED.has(error.status) &&
    error.code !== "internal"
  );
}

function messageOf(error: unknown): string {
  const message = (error as { message?: unknown } | null)?.message;
  return typeof message === "string" && message ? message : "That did not work.";
}

function readKept<I>(text: string | null): KeptWrite<I>[] {
  if (!text) return [];
  try {
    const parsed: unknown = JSON.parse(text);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (row): row is KeptWrite<I> =>
        row !== null &&
        typeof row === "object" &&
        typeof (row as KeptWrite<I>).id === "string" &&
        typeof (row as KeptWrite<I>).kind === "string" &&
        typeof (row as KeptWrite<I>).at === "string" &&
        typeof (row as KeptWrite<I>).input === "object" &&
        (row as KeptWrite<I>).input !== null &&
        ((row as KeptWrite<I>).refusal === null ||
          typeof (row as KeptWrite<I>).refusal === "string"),
    );
  } catch {
    // Text this outbox did not write: nothing is kept, and the next change writes it afresh.
    return [];
  }
}

export function createOutbox<I>(options: OutboxOptions<I>): Outbox<I> {
  const { storage, key, send } = options;
  const words = options.words ?? messageOf;
  const refused = options.refused ?? isRefusal;
  const now = options.now ?? (() => new Date());
  const listeners = new Set<() => void>();
  let kept: readonly KeptWrite<I>[] = [];
  let flushing: Promise<void> | null = null;

  // Storage that cannot be read starts the outbox empty: counting goes on, and what was kept
  // before is left as it is until the next write.
  const loaded = (async () => {
    try {
      kept = readKept<I>(await storage.getItem(key));
    } catch {
      kept = [];
    }
    for (const listener of listeners) listener();
  })();

  // One change at a time, and the device first: what is shown as kept is kept. A change that
  // cannot be stored is not made, and its caller hears why.
  let last: Promise<unknown> = loaded;
  function change(make: (now: readonly KeptWrite<I>[]) => readonly KeptWrite<I>[]) {
    const done = last.then(async () => {
      const next = make(kept);
      if (next === kept) return;
      await storage.setItem(key, JSON.stringify(next));
      kept = next;
      for (const listener of listeners) listener();
    });
    last = done.catch(() => undefined);
    return done;
  }

  async function sendAll() {
    await loaded;
    // Each waiting write is tried once in a run, oldest first, and one added while the run is
    // under way is taken up by it too.
    const tried = new Set<KeptWrite<I>>();
    for (;;) {
      const write = kept.find((w) => w.refusal === null && !tried.has(w));
      if (!write) return;
      tried.add(write);
      try {
        await send(write);
      } catch (error) {
        // Not judged by the host: this write and those behind it wait for the next run.
        if (!refused(error)) return;
        const said = words(error);
        await change((now) => now.map((w) => (w === write ? { ...w, refusal: said } : w)));
        continue;
      }
      // Only the write that was sent is taken out: one replaced while it was on its way stays.
      await change((now) => (now.includes(write) ? now.filter((w) => w !== write) : now));
    }
  }

  return {
    ready: () => loaded,
    entries: () => kept,
    async add(kind, input, id) {
      const write: KeptWrite<I> = { id, kind, input, at: now().toISOString(), refusal: null };
      await change((now) => [...now.filter((w) => w.id !== id || w.refusal !== null), write]);
      return write;
    },
    flush() {
      flushing ??= sendAll().finally(() => {
        flushing = null;
      });
      return flushing;
    },
    async dismiss(id) {
      await change((now) => (now.some((w) => w.id === id) ? now.filter((w) => w.id !== id) : now));
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

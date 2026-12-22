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

import { isRetryable } from "./errors.ts";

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
  /** Keeps a write. One with the same id and not yet refused is replaced, never doubled. */
  add(kind: string, input: I, id: string): Promise<KeptWrite<I>>;
  /**
   * Sends what waits, oldest first. Stops at the first write that does not reach the host (the
   * rest wait their turn); a write the host refuses is marked with its words and passed over.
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
  now?: () => Date;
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
        typeof (row as KeptWrite<I>).at === "string",
    );
  } catch {
    // Text this outbox did not write: nothing is kept, and the next change writes it afresh.
    return [];
  }
}

export function createOutbox<I>(options: OutboxOptions<I>): Outbox<I> {
  const { storage, key, send } = options;
  const words = options.words ?? messageOf;
  const now = options.now ?? (() => new Date());
  const listeners = new Set<() => void>();
  let kept: readonly KeptWrite<I>[] = [];
  let flushing: Promise<void> | null = null;

  const loaded = (async () => {
    const before = readKept<I>(await storage.getItem(key));
    // A write added before the read finished is newer than everything read.
    kept = [...before.filter((old) => !kept.some((w) => w.id === old.id)), ...kept];
    for (const listener of listeners) listener();
  })();

  async function set(next: readonly KeptWrite<I>[]) {
    kept = next;
    for (const listener of listeners) listener();
    await storage.setItem(key, JSON.stringify(next));
  }

  async function sendAll() {
    await loaded;
    // Each write is looked up again before it is sent: one dismissed or replaced meanwhile is not.
    for (const id of kept.filter((w) => w.refusal === null).map((w) => w.id)) {
      const write = kept.find((w) => w.id === id && w.refusal === null);
      if (!write) continue;
      try {
        await send(write);
        // Only the write that was sent is taken out: one replaced while it was on its way stays.
        await set(kept.filter((w) => w !== write));
      } catch (error) {
        if (isRetryable(error)) return;
        await set(kept.map((w) => (w === write ? { ...w, refusal: words(error) } : w)));
      }
    }
  }

  return {
    ready: () => loaded,
    entries: () => kept,
    async add(kind, input, id) {
      await loaded;
      const write: KeptWrite<I> = { id, kind, input, at: now().toISOString(), refusal: null };
      await set([...kept.filter((w) => w.id !== id || w.refusal !== null), write]);
      return write;
    },
    flush() {
      flushing ??= sendAll().finally(() => {
        flushing = null;
      });
      return flushing;
    },
    async dismiss(id) {
      await loaded;
      await set(kept.filter((w) => w.id !== id));
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

// The fake provider's books as key-value rows (stage 73 step 4). The ledger was a Durable Object
// whose storage answered at once; here its keys are rows in the client's schema, read whole
// before a ledger call and the changed ones written back after it (`ledgerOver`), one call at a
// time per ledger. The fake's books are small: a development and test stand-in only.

/** The ledger's storage, answering at once, as a Durable Object's key-value storage did. */
export interface LedgerKv {
  get<T>(key: string): T | undefined;
  put<T = unknown>(key: string, value: T): void;
  delete(key: string): boolean;
  /** Keys under `prefix`, in key order. */
  list<T>(options: { prefix: string }): Iterable<[string, T]>;
}

/** The async store the ledger's rows live in (the payments resource's own keys). */
export interface LedgerStore {
  get<T>(key: string): Promise<T | null>;
  put(key: string, value: unknown): Promise<void>;
  delete(key: string): Promise<void>;
  list<T>(prefix?: string): Promise<[string, T][]>;
}

/** The ledger's keys under this prefix of the store. */
export const LEDGER_PREFIX = "ledger:";

/** A snapshot of the rows under a prefix of a store, that remembers what changed. */
export class Snapshot implements LedgerKv {
  readonly #prefix: string;
  readonly #rows: Map<string, unknown>;
  readonly #changed = new Set<string>();

  constructor(prefix: string, rows: [string, unknown][]) {
    this.#prefix = prefix;
    this.#rows = new Map(rows.map(([key, value]) => [key.slice(prefix.length), value]));
  }

  /** The rows under `prefix` of `store`, read now. */
  static async load(store: LedgerStore, prefix: string): Promise<Snapshot> {
    return new Snapshot(prefix, await store.list<unknown>(prefix));
  }

  get<T>(key: string): T | undefined {
    const value = this.#rows.get(key);
    return value === undefined ? undefined : (structuredClone(value) as T);
  }

  put<T = unknown>(key: string, value: T): void {
    this.#rows.set(key, structuredClone(value));
    this.#changed.add(key);
  }

  delete(key: string): boolean {
    const had = this.#rows.delete(key);
    this.#changed.add(key);
    return had;
  }

  *list<T>({ prefix }: { prefix: string }): Iterable<[string, T]> {
    const keys = [...this.#rows.keys()].filter((k) => k.startsWith(prefix)).sort();
    for (const key of keys) yield [key, structuredClone(this.#rows.get(key)) as T];
  }

  /** Writes what changed back to `store`. */
  async flush(store: LedgerStore): Promise<void> {
    for (const key of this.#changed) {
      const value = this.#rows.get(key);
      if (value === undefined) await store.delete(this.#prefix + key);
      else await store.put(this.#prefix + key, value);
    }
    this.#changed.clear();
  }
}

const lanes = new Map<string, Promise<unknown>>();

/** Runs `work` after every earlier call on `lane` has finished. */
async function inLane<T>(lane: string, work: () => Promise<T>): Promise<T> {
  const before = lanes.get(lane) ?? Promise.resolve();
  const run = before.then(work, work);
  const tail = run.catch(() => undefined);
  lanes.set(lane, tail);
  try {
    return await run;
  } finally {
    if (lanes.get(lane) === tail) lanes.delete(lane);
  }
}

/**
 * The object `make` builds over a snapshot of `store`'s ledger rows, each method call run in
 * `lane` (one at a time), its changes written back when it returns.
 */
export function snapshotted<L extends object>(
  lane: string,
  store: LedgerStore,
  make: (kv: LedgerKv) => L,
): L {
  return new Proxy({} as L, {
    get(_target, method) {
      if (typeof method !== "string" || method === "then") return undefined;
      return (...args: unknown[]) =>
        inLane(lane, async () => {
          const snapshot = await Snapshot.load(store, LEDGER_PREFIX);
          const target = make(snapshot) as Record<string, (...a: unknown[]) => unknown>;
          const fn = target[method];
          if (typeof fn !== "function") throw new TypeError(`No ledger method ${method}`);
          const result = await fn.apply(target, args);
          await snapshot.flush(store);
          return structuredClone(result);
        });
    },
  });
}

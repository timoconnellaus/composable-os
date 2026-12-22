// The message store (ADR 0340): where a thread's messages live, and their search index. It is
// asynchronous (stage 72 step 2): the thread is rows in the client's Postgres schema
// (`PostgresMessageStore` in @composable-os/core), written by one process at a time under the
// thread's lock. `MemoryMessageStore` is for tests and tools; `describeMessageStore`
// (`@composable-os/agent-core/testing`, test/message-store-cases.ts) is the behaviour every store passes.
// The synchronous store over a Durable Object's SQLite went with the last objects that used it
// (stage 72 step 3).
import {
  isSearchable,
  type NewMessage,
  type Playout,
  readableText,
  type ThreadMessage,
} from "./thread.ts";

export interface ListOptions {
  /** Only messages after this seq. */
  afterSeq?: number;
  /** Only messages before this seq (the newest `limit` of them). */
  beforeSeq?: number;
  /** At most this many (newest when `beforeSeq` is set or nothing else is, oldest otherwise). */
  limit?: number;
  includeDeleted?: boolean;
}

export interface SearchHit {
  seq: number;
  turn: number;
  role: ThreadMessage["role"];
  createdAt: string;
  /** The message's words, cut to about 300 characters around the first match. */
  text: string;
}

export interface MessageStore {
  append(messages: readonly NewMessage[]): Promise<ThreadMessage[]>;
  /** Messages in seq order. */
  list(options?: ListOptions): Promise<ThreadMessage[]>;
  get(seq: number): Promise<ThreadMessage | null>;
  /** Every message (deleted ones included) of a turn. */
  turn(turn: number): Promise<ThreadMessage[]>;
  /** Marks messages deleted, drops their content and removes them from search. */
  delete(seqs: readonly number[], at: string): Promise<void>;
  /** Rewrites a message's parts (an erase redacting it) and reindexes it. */
  replace(seq: number, parts: ThreadMessage["parts"]): Promise<void>;
  /** Records what was heard of a spoken message (W9). */
  setPlayout(seq: number, playout: Playout): Promise<void>;
  /** Messages whose words match every term of `query`, newest first. */
  search(query: string, limit?: number): Promise<SearchHit[]>;
  lastSeq(): Promise<number>;
  lastTurn(): Promise<number>;
}

/** The words search indexes for a message, or null when it is not searchable. */
export function searchTextOf(message: Pick<ThreadMessage, "role" | "parts">): string | null {
  return isSearchable(message) ? readableText(message) || null : null;
}

/** A limit on search hits: 1 to 100, 20 when not given. */
export function searchLimit(limit = 20): number {
  return Math.min(Math.max(limit, 1), 100);
}

/** Search terms: words of letters and digits, at most 8. */
export function searchTerms(query: string): string[] {
  return (query.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).slice(0, 8);
}

/** About `max` characters of `text` around the first term it contains. */
export function excerpt(text: string, terms: readonly string[], max = 300): string {
  const flat = text.replace(/\s+/g, " ").trim();
  if (flat.length <= max) return flat;
  const lower = flat.toLowerCase();
  const at = Math.min(...terms.map((t) => lower.indexOf(t)).filter((i) => i >= 0), flat.length);
  const start = at >= flat.length ? 0 : Math.max(0, at - Math.floor(max / 3));
  const cut = flat.slice(start, start + max);
  return `${start > 0 ? "…" : ""}${cut}${start + max < flat.length ? "…" : ""}`;
}

/** A word with its accents taken off, as the stores' search sees it (café is cafe). */
function withoutAccents(word: string): string {
  return word
    .normalize("NFD")
    .replace(/[\u0300-\u036f]+/g, "")
    .normalize("NFC");
}

/** An in-memory store with the same behaviour (search is a plain prefix match). */
export class MemoryMessageStore implements MessageStore {
  readonly #messages: ThreadMessage[] = [];

  async append(messages: readonly NewMessage[]): Promise<ThreadMessage[]> {
    return messages.map((m) => {
      const stored: ThreadMessage = {
        ...m,
        seq: (this.#messages.at(-1)?.seq ?? 0) + 1,
        createdAt: m.createdAt ?? new Date().toISOString(),
      };
      this.#messages.push(stored);
      return { ...stored };
    });
  }

  async list(options: ListOptions = {}): Promise<ThreadMessage[]> {
    let out = this.#messages.filter(
      (m) =>
        (options.includeDeleted || !m.deletedAt) &&
        (options.afterSeq === undefined || m.seq > options.afterSeq) &&
        (options.beforeSeq === undefined || m.seq < options.beforeSeq),
    );
    if (options.limit !== undefined) {
      out =
        options.afterSeq !== undefined && options.beforeSeq === undefined
          ? out.slice(0, options.limit)
          : out.slice(Math.max(0, out.length - options.limit));
    }
    return out.map((m) => ({ ...m }));
  }

  async get(seq: number): Promise<ThreadMessage | null> {
    const found = this.#messages.find((m) => m.seq === seq);
    return found ? { ...found } : null;
  }

  async turn(turn: number): Promise<ThreadMessage[]> {
    return this.#messages.filter((m) => m.turn === turn).map((m) => ({ ...m }));
  }

  async delete(seqs: readonly number[], at: string): Promise<void> {
    for (const m of this.#messages) {
      if (seqs.includes(m.seq) && !m.deletedAt) {
        m.deletedAt = at;
        m.parts = [];
        delete m.playout;
      }
    }
  }

  async replace(seq: number, parts: ThreadMessage["parts"]): Promise<void> {
    const m = this.#messages.find((x) => x.seq === seq);
    if (m) m.parts = parts;
  }

  async setPlayout(seq: number, playout: Playout): Promise<void> {
    const m = this.#messages.find((x) => x.seq === seq);
    if (m && !m.deletedAt) m.playout = playout;
  }

  async search(query: string, limit = 20): Promise<SearchHit[]> {
    const terms = searchTerms(query);
    if (!terms.length) return [];
    const wanted = terms.map(withoutAccents);
    return this.#messages
      .filter((m) => !m.deletedAt && isSearchable(m))
      .filter((m) => {
        const words = (
          readableText(m)
            .toLowerCase()
            .match(/[\p{L}\p{N}]+/gu) ?? []
        ).map(withoutAccents);
        return wanted.every((t) => words.some((w) => w.startsWith(t)));
      })
      .reverse()
      .slice(0, searchLimit(limit))
      .map((m) => ({
        seq: m.seq,
        turn: m.turn,
        role: m.role,
        createdAt: m.createdAt,
        text: excerpt(readableText(m), terms),
      }));
  }

  async lastSeq(): Promise<number> {
    return this.#messages.at(-1)?.seq ?? 0;
  }

  async lastTurn(): Promise<number> {
    return this.#messages.reduce((n, m) => Math.max(n, m.turn), 0);
  }
}

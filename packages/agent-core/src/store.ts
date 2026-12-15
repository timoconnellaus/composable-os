// The message store (ADR 0340): where a thread's messages live, and their search index. It is
// asynchronous (stage 72 step 2): the thread is rows in the client's Postgres schema
// (`PostgresMessageStore` in @composable-os/core), written by one process at a time under the
// thread's lock. `MemoryMessageStore` is for tests and tools; `describeMessageStore`
// (`@composable-os/agent-core/testing`, test/message-store-cases.ts) is the behaviour every store passes.
//
// `SqliteMessageStore` is the synchronous store over a Durable Object's SQLite (FTS5). It stays
// only for the Durable Objects that still use it (AssistantAgent and BuilderAgent) and is deleted
// with them (stage 72 step 3).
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

/** An FTS5 MATCH expression for `query`: every term, as a prefix, quoted (no operators). */
export function ftsQuery(query: string): string | null {
  const terms = searchTerms(query);
  if (!terms.length) return null;
  return terms.map((t) => `"${t}"*`).join(" ");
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

/** The SQL surface a Durable Object's `ctx.storage.sql` provides. */
export interface SqlLike {
  // biome-ignore lint/suspicious/noExplicitAny: bindings are whatever the SQLite driver accepts.
  exec(query: string, ...bindings: any[]): { toArray(): Record<string, unknown>[] };
}

interface Row {
  seq: number;
  turn: number;
  role: string;
  via: string;
  parts: string;
  playout: string | null;
  created_at: string;
  deleted_at: string | null;
}

function fromRow(row: Row): ThreadMessage {
  return {
    seq: row.seq,
    turn: row.turn,
    role: row.role as ThreadMessage["role"],
    via: row.via as ThreadMessage["via"],
    parts: JSON.parse(row.parts) as ThreadMessage["parts"],
    ...(row.playout ? { playout: JSON.parse(row.playout) as ThreadMessage["playout"] } : {}),
    createdAt: row.created_at,
    ...(row.deleted_at ? { deletedAt: row.deleted_at } : {}),
  };
}

/** The tables `SqliteMessageStore` uses. Idempotent: run it on every start. */
export const THREAD_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS thread_messages (
    seq INTEGER PRIMARY KEY AUTOINCREMENT,
    turn INTEGER NOT NULL,
    role TEXT NOT NULL,
    via TEXT NOT NULL,
    parts TEXT NOT NULL,
    playout TEXT,
    created_at TEXT NOT NULL,
    deleted_at TEXT
  )`,
  "CREATE INDEX IF NOT EXISTS thread_messages_turn ON thread_messages (turn)",
  // The search index: one row per message with words, rowid = seq.
  `CREATE VIRTUAL TABLE IF NOT EXISTS thread_search USING fts5(
    text, tokenize = 'unicode61 remove_diacritics 2'
  )`,
];

/** The Durable Objects' synchronous store (deleted with them, stage 72 step 3). */
export class SqliteMessageStore {
  readonly #sql: SqlLike;

  constructor(sql: SqlLike) {
    this.#sql = sql;
    for (const statement of THREAD_SCHEMA) sql.exec(statement);
  }

  #rows(query: string, ...bindings: unknown[]): ThreadMessage[] {
    return (this.#sql.exec(query, ...bindings).toArray() as unknown as Row[]).map(fromRow);
  }

  #index(seq: number, text: string) {
    this.#sql.exec("DELETE FROM thread_search WHERE rowid = ?", seq);
    if (text) this.#sql.exec("INSERT INTO thread_search (rowid, text) VALUES (?, ?)", seq, text);
  }

  append(messages: readonly NewMessage[]): ThreadMessage[] {
    const out: ThreadMessage[] = [];
    for (const message of messages) {
      const createdAt = message.createdAt ?? new Date().toISOString();
      const row = this.#sql
        .exec(
          `INSERT INTO thread_messages (turn, role, via, parts, playout, created_at)
           VALUES (?, ?, ?, ?, ?, ?) RETURNING seq`,
          message.turn,
          message.role,
          message.via,
          JSON.stringify(message.parts),
          message.playout ? JSON.stringify(message.playout) : null,
          createdAt,
        )
        .toArray()[0] as { seq: number };
      const stored: ThreadMessage = {
        seq: row.seq,
        turn: message.turn,
        role: message.role,
        via: message.via,
        parts: message.parts,
        ...(message.playout ? { playout: message.playout } : {}),
        createdAt,
      };
      if (isSearchable(stored)) this.#index(stored.seq, readableText(stored));
      out.push(stored);
    }
    return out;
  }

  list(options: ListOptions = {}): ThreadMessage[] {
    const where: string[] = [];
    const bindings: unknown[] = [];
    if (!options.includeDeleted) where.push("deleted_at IS NULL");
    if (options.afterSeq !== undefined) {
      where.push("seq > ?");
      bindings.push(options.afterSeq);
    }
    if (options.beforeSeq !== undefined) {
      where.push("seq < ?");
      bindings.push(options.beforeSeq);
    }
    const clause = where.length ? `WHERE ${where.join(" AND ")}` : "";
    const limit = options.limit ?? -1;
    if (options.afterSeq !== undefined && options.beforeSeq === undefined) {
      return this.#rows(
        `SELECT * FROM thread_messages ${clause} ORDER BY seq ASC LIMIT ?`,
        ...bindings,
        limit,
      );
    }
    return this.#rows(
      `SELECT * FROM (SELECT * FROM thread_messages ${clause} ORDER BY seq DESC LIMIT ?) ORDER BY seq ASC`,
      ...bindings,
      limit,
    );
  }

  get(seq: number): ThreadMessage | null {
    return this.#rows("SELECT * FROM thread_messages WHERE seq = ?", seq)[0] ?? null;
  }

  turn(turn: number): ThreadMessage[] {
    return this.#rows("SELECT * FROM thread_messages WHERE turn = ? ORDER BY seq", turn);
  }

  delete(seqs: readonly number[], at: string): void {
    for (const seq of seqs) {
      this.#sql.exec(
        "UPDATE thread_messages SET parts = '[]', playout = NULL, deleted_at = ? WHERE seq = ? AND deleted_at IS NULL",
        at,
        seq,
      );
      this.#sql.exec("DELETE FROM thread_search WHERE rowid = ?", seq);
    }
  }

  setPlayout(seq: number, playout: Playout): void {
    this.#sql.exec(
      "UPDATE thread_messages SET playout = ? WHERE seq = ? AND deleted_at IS NULL",
      JSON.stringify(playout),
      seq,
    );
  }

  replace(seq: number, parts: ThreadMessage["parts"]): void {
    this.#sql.exec(
      "UPDATE thread_messages SET parts = ? WHERE seq = ?",
      JSON.stringify(parts),
      seq,
    );
    const message = this.get(seq);
    if (message && !message.deletedAt && isSearchable(message)) {
      this.#index(seq, readableText(message));
    }
  }

  search(query: string, limit = 20): SearchHit[] {
    const match = ftsQuery(query);
    if (!match) return [];
    const rows = this.#sql
      .exec(
        `SELECT m.seq, m.turn, m.role, m.created_at, s.text
         FROM thread_search s JOIN thread_messages m ON m.seq = s.rowid
         WHERE thread_search MATCH ? AND m.deleted_at IS NULL
         ORDER BY m.seq DESC LIMIT ?`,
        match,
        searchLimit(limit),
      )
      .toArray() as unknown as {
      seq: number;
      turn: number;
      role: string;
      created_at: string;
      text: string;
    }[];
    const terms = searchTerms(query);
    return rows.map((r) => ({
      seq: r.seq,
      turn: r.turn,
      role: r.role as ThreadMessage["role"],
      createdAt: r.created_at,
      text: excerpt(r.text, terms),
    }));
  }

  lastSeq(): number {
    const row = this.#sql.exec("SELECT MAX(seq) AS seq FROM thread_messages").toArray()[0];
    return Number(row?.seq ?? 0);
  }

  lastTurn(): number {
    const row = this.#sql.exec("SELECT MAX(turn) AS turn FROM thread_messages").toArray()[0];
    return Number(row?.turn ?? 0);
  }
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

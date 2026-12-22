// A person's assistant thread as rows in the client's schema (stage 72 step 2, ADR 1310):
// agent-core's MessageStore over `core_assistant_message` (migration 1780), in place of the
// AssistantAgent Durable Object's SQLite. One store is one person's thread.
//
// The thread has one writer at a time (the turn holds the thread's lock, stage 72 step 3), so
// `append` numbers new messages from the last seq; the primary key (person, seq) refuses a second
// writer that raced it rather than interleaving. Readers need no lock.
//
// Search is Postgres's: `words` is generated from `search_text` (the words a person reads, set only
// for a searchable message) and matched with core_search_query, every word required, each as a
// prefix: what the FTS5 query did (`ftsQuery`). The excerpt is made here, as before.
import {
  excerpt,
  type ListOptions,
  type MessageStore,
  type NewMessage,
  type Playout,
  type SearchHit,
  searchLimit,
  searchTerms,
  searchTextOf,
  type ThreadMessage,
} from "@composable-os/agent-core";
import { type CrmDb, jsonColumn } from "@composable-os/db";
import { sql } from "kysely";

interface Row {
  seq: number | string;
  turn: number | string;
  role: string;
  via: string;
  parts: unknown;
  playout: unknown;
  created_at: string;
  deleted_at: string | null;
}

const COLUMNS = [
  "seq",
  "turn",
  "role",
  "via",
  "parts",
  "playout",
  "created_at",
  "deleted_at",
] as const;

function fromRow(row: Row): ThreadMessage {
  const playout = row.playout === null ? null : jsonColumn<Playout>(row.playout);
  return {
    seq: Number(row.seq),
    turn: Number(row.turn),
    role: row.role as ThreadMessage["role"],
    via: row.via as ThreadMessage["via"],
    parts: jsonColumn<ThreadMessage["parts"]>(row.parts),
    ...(playout ? { playout } : {}),
    createdAt: row.created_at,
    ...(row.deleted_at ? { deletedAt: row.deleted_at } : {}),
  };
}

export class PostgresMessageStore implements MessageStore {
  readonly #db: CrmDb;
  readonly #userId: string;

  constructor(db: CrmDb, userId: string) {
    this.#db = db;
    this.#userId = userId;
  }

  get #q() {
    return this.#db.query;
  }

  #mine() {
    return this.#q.selectFrom("core_assistant_message").where("user_id", "=", this.#userId);
  }

  async append(messages: readonly NewMessage[]): Promise<ThreadMessage[]> {
    if (!messages.length) return [];
    const last = await this.lastSeq();
    const now = new Date().toISOString();
    const rows = messages.map((message, i) => ({
      user_id: this.#userId,
      seq: last + i + 1,
      turn: message.turn,
      role: message.role,
      via: message.via,
      parts: JSON.stringify(message.parts),
      playout: message.playout ? JSON.stringify(message.playout) : null,
      search_text: searchTextOf(message),
      created_at: message.createdAt ?? now,
    }));
    const stored = await this.#q
      .insertInto("core_assistant_message")
      .values(rows)
      .returning(COLUMNS)
      .execute();
    return (stored as unknown as Row[]).map(fromRow);
  }

  async list(options: ListOptions = {}): Promise<ThreadMessage[]> {
    let query = this.#mine().select(COLUMNS);
    if (!options.includeDeleted) query = query.where("deleted_at", "is", null);
    if (options.afterSeq !== undefined) query = query.where("seq", ">", options.afterSeq);
    if (options.beforeSeq !== undefined) query = query.where("seq", "<", options.beforeSeq);
    // After a seq alone: the oldest first. Otherwise the newest `limit`, then in seq order.
    const oldestFirst = options.afterSeq !== undefined && options.beforeSeq === undefined;
    query = query.orderBy("seq", oldestFirst ? "asc" : "desc");
    if (options.limit !== undefined) query = query.limit(options.limit);
    const rows = (await query.execute()) as unknown as Row[];
    const messages = rows.map(fromRow);
    return oldestFirst ? messages : messages.reverse();
  }

  async get(seq: number): Promise<ThreadMessage | null> {
    const row = await this.#mine().select(COLUMNS).where("seq", "=", seq).executeTakeFirst();
    return row ? fromRow(row as unknown as Row) : null;
  }

  async turn(turn: number): Promise<ThreadMessage[]> {
    const rows = await this.#mine()
      .select(COLUMNS)
      .where("turn", "=", turn)
      .orderBy("seq", "asc")
      .execute();
    return (rows as unknown as Row[]).map(fromRow);
  }

  async delete(seqs: readonly number[], at: string): Promise<void> {
    if (!seqs.length) return;
    await this.#q
      .updateTable("core_assistant_message")
      .set({ parts: "[]", playout: null, search_text: null, deleted_at: at })
      .where("user_id", "=", this.#userId)
      .where("seq", "in", [...seqs])
      .where("deleted_at", "is", null)
      .execute();
  }

  async replace(seq: number, parts: ThreadMessage["parts"]): Promise<void> {
    const message = await this.get(seq);
    if (!message) return;
    // A deleted message keeps its parts' change but stays out of search.
    const searchText = message.deletedAt ? null : searchTextOf({ role: message.role, parts });
    await this.#q
      .updateTable("core_assistant_message")
      .set({ parts: JSON.stringify(parts), search_text: searchText })
      .where("user_id", "=", this.#userId)
      .where("seq", "=", seq)
      .execute();
  }

  async setPlayout(seq: number, playout: Playout): Promise<void> {
    await this.#q
      .updateTable("core_assistant_message")
      .set({ playout: JSON.stringify(playout) })
      .where("user_id", "=", this.#userId)
      .where("seq", "=", seq)
      .where("deleted_at", "is", null)
      .execute();
  }

  async search(query: string, limit = 20): Promise<SearchHit[]> {
    const terms = searchTerms(query);
    if (!terms.length) return [];
    const rows = await this.#mine()
      .select(["seq", "turn", "role", "created_at", "search_text"])
      .where("deleted_at", "is", null)
      .where(sql<boolean>`words @@ core_search_query(${terms.join(" ")}, true, true, false)`)
      .orderBy("seq", "desc")
      .limit(searchLimit(limit))
      .execute();
    return rows.map((row) => ({
      seq: Number(row.seq),
      turn: Number(row.turn),
      role: row.role as ThreadMessage["role"],
      createdAt: row.created_at as string,
      text: excerpt(row.search_text ?? "", terms),
    }));
  }

  async lastSeq(): Promise<number> {
    const row = await this.#mine()
      .select((eb) => eb.fn.max("seq").as("seq"))
      .executeTakeFirst();
    return Number(row?.seq ?? 0);
  }

  async lastTurn(): Promise<number> {
    const row = await this.#mine()
      .select((eb) => eb.fn.max("turn").as("turn"))
      .executeTakeFirst();
    return Number(row?.turn ?? 0);
  }
}

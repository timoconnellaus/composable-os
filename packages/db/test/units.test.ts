// The Postgres handle's units of work (stage 67, "The Postgres handle"): a batch is one
// transaction that all applies or none does; a single write through `query` is a batch of one and
// holds the client's lock; `readOnly()` refuses a write with ReadOnlyDatabaseError; `size()`;
// interactive transactions stay refused; a failed unit leaves its connection idle and reusable.
import { type Kysely, sql } from "kysely";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { DatabaseError } from "../src/database-error.ts";
import { type CrmDb, ReadOnlyDatabaseError } from "../src/handle.ts";
import { createPostgresCrmDb } from "../src/postgres.ts";
import { freshSchema, testPool } from "../testing/postgres.ts";

interface Tables {
  item: { id: string; n: number };
}

// One connection: every unit below must leave it idle, or the next one would fail or hang.
const pool = testPool(1);
let db: CrmDb;
let q: Kysely<Tables>;
let schema: string;
let drop: () => Promise<void>;

beforeAll(async () => {
  const fresh = await freshSchema(pool, "units");
  ({ schema, drop } = fresh);
  db = createPostgresCrmDb({ connection: pool, schema });
  q = db.query as unknown as Kysely<Tables>;
  await db.batch([sql`CREATE TABLE item (id text PRIMARY KEY, n bigint NOT NULL)`.compile(q)]);
});

afterAll(async () => {
  await drop();
});

const ids = async () =>
  (await q.selectFrom("item").select("id").orderBy("id").execute()).map((r) => r.id);

describe("batch", () => {
  it("applies every statement in order, each seeing the ones before it", async () => {
    await db.batch([
      q.insertInto("item").values({ id: "a", n: 1 }),
      q.updateTable("item").set({ n: sql`n + 1` }).where("id", "=", "a"),
      q.insertInto("item").values({ id: "b", n: sql`(SELECT n FROM item WHERE id = 'a')` }),
    ]);
    expect(await q.selectFrom("item").selectAll().orderBy("id").execute()).toEqual([
      { id: "a", n: 2 },
      { id: "b", n: 2 },
    ]);
  });

  it("rolls all of it back when one statement fails, and gives that statement's error", async () => {
    const failed = await db
      .batch([
        q.insertInto("item").values({ id: "c", n: 1 }),
        q.insertInto("item").values({ id: "a", n: 1 }),
        q.insertInto("item").values({ id: "d", n: 1 }),
      ])
      .then(
        () => null,
        (error: DatabaseError) => error,
      );
    expect(failed?.failure).toMatchObject({ kind: "unique", sqlState: "23505", columns: ["id"] });
    expect(await ids()).toEqual(["a", "b"]);
    // The one connection is idle again: a write and a read go through.
    await q.insertInto("item").values({ id: "c", n: 3 }).execute();
    expect(await ids()).toEqual(["a", "b", "c"]);
  });

  it("does nothing for no statements", async () => {
    await db.batch([]);
  });
});

describe("a single write through query", () => {
  it("returns its rows and the rows it touched", async () => {
    const inserted = await q.insertInto("item").values({ id: "e", n: 5 }).returning("id").execute();
    expect(inserted).toEqual([{ id: "e" }]);
    const updated = await q
      .updateTable("item")
      .set({ n: 6 })
      .where("id", "=", "e")
      .executeTakeFirst();
    expect(updated.numUpdatedRows).toBe(1n);
    const deleted = await q.deleteFrom("item").where("id", "=", "e").executeTakeFirst();
    expect(deleted.numDeletedRows).toBe(1n);
  });

  it("holds the client's lock, so it waits for a batch that holds it", async () => {
    // A second pool, so the write and the batch use two connections. Pools are not ended in these
    // suites: pg-cloudflare 1.4.1 rejects a read nobody awaits when a socket is closed under it.
    const other = createPostgresCrmDb({ connection: testPool(2), schema });
    const slow = other.batch([
      sql`SELECT pg_sleep(0.4)`.compile(q),
      q.insertInto("item").values({ id: "f", n: 1 }),
    ]);
    await new Promise((resolve) => setTimeout(resolve, 100));
    // A raw write, told apart from a read by its first word.
    const started = Date.now();
    await sql`UPDATE item SET n = 10 WHERE id = 'f'`.execute(other.query);
    const waited = Date.now() - started;
    await slow;
    // It ran after the batch committed: it waited, and found the row the batch inserted.
    expect(waited).toBeGreaterThan(150);
    expect(await q.selectFrom("item").select("n").where("id", "=", "f").executeTakeFirst()).toEqual(
      { n: 10 },
    );
  });

  it("runs a raw statement that reads first and writes after all as a write", async () => {
    const { rows } = await sql<{ id: string }>`
      WITH made AS (INSERT INTO item (id, n) VALUES ('g', 1) RETURNING id) SELECT id FROM made`.execute(
      q,
    );
    expect(rows).toEqual([{ id: "g" }]);
    expect(await ids()).toContain("g");
  });
});

describe("readOnly()", () => {
  it("reads, and refuses a write when it runs with ReadOnlyDatabaseError", async () => {
    const reader = db.readOnly?.();
    if (!reader) throw new Error("expected a read-only handle");
    const rq = reader.query as unknown as Kysely<Tables>;
    expect((await rq.selectFrom("item").select("id").where("id", "=", "a").execute()).length).toBe(
      1,
    );
    await expect(rq.insertInto("item").values({ id: "h", n: 1 }).execute()).rejects.toBeInstanceOf(
      ReadOnlyDatabaseError,
    );
    await expect(sql`DELETE FROM item`.execute(rq)).rejects.toBeInstanceOf(ReadOnlyDatabaseError);
    await expect(
      sql`WITH x AS (DELETE FROM item RETURNING id) SELECT * FROM x`.execute(rq),
    ).rejects.toBeInstanceOf(ReadOnlyDatabaseError);
    await expect(reader.batch([q.deleteFrom("item")])).rejects.toBeInstanceOf(
      ReadOnlyDatabaseError,
    );
    expect(reader.readOnly?.()).toBe(reader);
    expect(await ids()).not.toContain("h");
    expect((await ids()).length).toBeGreaterThan(0);
  });
});

describe("readWithSettings()", () => {
  it("reads with its settings in the read's own unit, and leaves none behind", async () => {
    const read = db.readWithSettings;
    if (!read) throw new Error("expected readWithSettings");
    const setting = sql<{
      timeout: string;
      n: number;
    }>`SELECT current_setting('statement_timeout') AS timeout, count(*)::int AS n FROM item WHERE id = ${"a"}`.compile(
      q,
    );
    expect(
      await read<{ timeout: string; n: number }>({ statement_timeout: "4321" }, setting),
    ).toEqual([{ timeout: "4321ms", n: 1 }]);
    // The next unit, on the same (only) connection, has the server's own value again.
    const [after] = await read<{ timeout: string }>({}, setting);
    expect(after?.timeout).not.toBe("4321ms");
    // The read-only twin runs it too, and it still cannot write.
    const reader = db.readOnly?.();
    expect(
      await reader?.readWithSettings?.<{ n: number }>({ statement_timeout: "1000" }, setting),
    ).toMatchObject([{ n: 1 }]);
    await expect(
      read({}, sql`DELETE FROM item WHERE id = 'nothing'`.compile(q)),
    ).rejects.toBeTruthy();
  });
});

describe("size()", () => {
  it("is the schema's tables and indexes in bytes, and grows with them", async () => {
    const before = await db.size?.();
    expect(before).toBeGreaterThan(0);
    await db.batch([
      sql`INSERT INTO item (id, n) SELECT 'bulk' || i, i FROM generate_series(1, 5000) AS i`.compile(
        q,
      ),
    ]);
    expect(await db.size?.()).toBeGreaterThan(before ?? 0);
  });
});

describe("interactive transactions", () => {
  it("are refused", async () => {
    await expect(q.transaction().execute(async () => null)).rejects.toThrow(
      /interactive transactions/,
    );
  });
});

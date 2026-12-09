// The handle's units as one message group with one Sync (stage 67, "The Postgres handle"; the finding
// in docs/research/postgres-through-hyperdrive.md). A unit is one implicit transaction: a failed
// statement at any place in it keeps nothing, a read refuses a write, every statement of a unit sees
// the same transaction, and the connection is idle after it whatever happened. What comes back is
// read exactly as `client.query` with the handle's type readers reads it. Against the real local
// Postgres through workerd, as the other suites run.
import { CompiledQuery, type Kysely, sql } from "kysely";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DatabaseError } from "../src/database-error.ts";
import { type CrmDb, ReadOnlyDatabaseError } from "../src/handle.ts";
import {
  AbortedUnitError,
  createPostgresCrmDb,
  createPostgresPool,
  EMPTY_SCHEMA,
  TYPES,
} from "../src/postgres.ts";
import { freshSchema, testPool } from "../testing/postgres.ts";

interface Tables {
  item: { id: string; n: number };
  probe: { id: string; iso: string; ro: string; path: string; tx: string; at: string };
}

// One connection: every unit must leave it idle, or the next one would fail or hang.
const pool = testPool(1);
let db: CrmDb;
let q: Kysely<Tables>;
let schema: string;
const drops: (() => Promise<void>)[] = [];

beforeAll(async () => {
  const fresh = await freshSchema(pool, "onesync");
  ({ schema } = fresh);
  drops.push(fresh.drop);
  db = createPostgresCrmDb({ connection: pool, schema });
  q = db.query as unknown as Kysely<Tables>;
  await db.batch([
    sql`CREATE TABLE item (id text PRIMARY KEY, n bigint NOT NULL)`.compile(q),
    sql`CREATE TABLE probe (id text PRIMARY KEY, iso text, ro text, path text, tx text, at text)`.compile(
      q,
    ),
    q.insertInto("item").values({ id: "base", n: 1 }),
  ]);
});

afterAll(async () => {
  for (const drop of drops) await drop();
});

const ids = async () =>
  (await q.selectFrom("item").select("id").orderBy("id").execute()).map((r) => r.id);

/** The one connection's state between units: idle, and no path left on it. */
async function idleWithNoPath() {
  const client = await pool.connect();
  try {
    expect(client.getTransactionStatus()).toBe("I");
    const path = await client.query("SHOW search_path");
    expect(path.rows[0]?.search_path).toBe(EMPTY_SCHEMA);
  } finally {
    client.release();
  }
}

describe("a unit is one transaction", () => {
  const insert = (id: string) => q.insertInto("item").values({ id, n: 1 });
  // A failure at each stage of a statement: Parse (a syntax error), Bind (a value the column's type
  // refuses) and Execute (a unique key), at the first, a middle and the last place.
  const failures: [string, () => CompiledQuery][] = [
    ["a syntax error", () => CompiledQuery.raw("INSERT INTO item VALUES (")],
    [
      "a value its type refuses",
      () => sql`INSERT INTO item (id, n) VALUES ('x', ${"not a number"})`.compile(q),
    ],
    ["a unique key", () => insert("base").compile()],
  ];
  for (const [what, failing] of failures) {
    for (const at of [0, 1, 3]) {
      it(`keeps nothing when ${what} fails at place ${at}`, async () => {
        const statements = [insert("k1"), insert("k2"), insert("k3")].map((s) => s.compile());
        statements.splice(at, 0, failing());
        const error = await db.batch(statements).then(
          () => null,
          (thrown: unknown) => thrown,
        );
        expect(error).toBeInstanceOf(DatabaseError);
        expect(await ids()).toEqual(["base"]);
        await idleWithNoPath();
      });
    }
  }

  it("throws the failing statement's own failure", async () => {
    const error = (await db
      .batch([insert("k1"), insert("base"), CompiledQuery.raw("SELECT 1 / 0")])
      .catch((thrown: unknown) => thrown)) as DatabaseError;
    expect(error.failure).toMatchObject({ kind: "unique", columns: ["id"], sqlState: "23505" });
  });

  it("runs every statement of a batch in one transaction at READ COMMITTED, with the path", async () => {
    const row = (id: string) =>
      sql`INSERT INTO probe VALUES (${id}, current_setting('transaction_isolation'),
        current_setting('transaction_read_only'), current_setting('search_path'),
        txid_current()::text, now()::text)`.compile(q);
    await db.batch([row("w1"), sql`SELECT pg_sleep(0.02)`.compile(q), row("w2")]);
    const [w1, w2] = await q.selectFrom("probe").selectAll().orderBy("id").execute();
    expect(w1).toMatchObject({ iso: "read committed", ro: "off", path: `"${schema}", extensions` });
    expect(w2?.tx).toBe(w1?.tx);
    expect(w2?.at).toBe(w1?.at);
  });

  it("runs a read at READ COMMITTED, read only, with the path", async () => {
    const { rows } = await sql<{ iso: string; ro: string; path: string }>`
      SELECT current_setting('transaction_isolation') AS iso,
        current_setting('transaction_read_only') AS ro, current_setting('search_path') AS path`.execute(
      q,
    );
    expect(rows).toEqual([{ iso: "read committed", ro: "on", path: `"${schema}", extensions` }]);
  });

  it("refuses a write in a read, keeps nothing, and the connection is idle after", async () => {
    const reader = db.readOnly?.();
    if (!reader) throw new Error("expected a read-only handle");
    const rq = reader.query as unknown as Kysely<Tables>;
    await expect(rq.insertInto("item").values({ id: "ro", n: 1 }).execute()).rejects.toBeInstanceOf(
      ReadOnlyDatabaseError,
    );
    await expect(sql`SELECT id FROM item FOR UPDATE`.execute(rq)).rejects.toBeInstanceOf(
      ReadOnlyDatabaseError,
    );
    expect(await ids()).toEqual(["base"]);
    await idleWithNoPath();
  });

  it("a read's READ ONLY is the server's: a write it cannot see coming is refused there (25006)", async () => {
    // A statement that reads like a read and writes: the handle sends it as a read; the server
    // refuses it, and the handle runs it again as a write (the write path is the one that may).
    await db.batch([sql`CREATE SEQUENCE IF NOT EXISTS seq`.compile(q)]);
    const reader = db.readOnly?.();
    if (!reader) throw new Error("expected a read-only handle");
    const rq = reader.query as unknown as Kysely<Tables>;
    const sneaky = sql`WITH x AS (INSERT INTO item VALUES ('sneaky', 1) RETURNING id) SELECT id FROM x`;
    await expect(sneaky.execute(rq)).rejects.toBeInstanceOf(ReadOnlyDatabaseError);
    await expect(sql`SELECT nextval('seq') AS n`.execute(rq)).rejects.toBeInstanceOf(
      ReadOnlyDatabaseError,
    );
    expect(await ids()).toEqual(["base"]);
    await idleWithNoPath();
  });

  it("runs at the level asked or not at all: a session at another level refuses the unit (25001)", async () => {
    // The one connection's default made REPEATABLE READ, as a role's or a database's setting would.
    const client = await pool.connect();
    await client.query("SET default_transaction_isolation = 'repeatable read'");
    client.release();
    try {
      const read = await sql`SELECT current_setting('transaction_isolation') AS iso`
        .execute(q)
        .catch((thrown: unknown) => thrown);
      expect(read).toBeInstanceOf(DatabaseError);
      expect((read as DatabaseError).failure.sqlState).toBe("25001");
      const write = await db
        .batch([q.insertInto("item").values({ id: "other-level", n: 1 }).compile()])
        .catch((thrown: unknown) => thrown);
      expect((write as DatabaseError).failure.sqlState).toBe("25001");
    } finally {
      const reset = await pool.connect();
      await reset.query("RESET default_transaction_isolation");
      reset.release();
    }
    expect(await ids()).toEqual(["base"]);
  });

  it("sets its level and READ ONLY with no warning to the client or the server's log", async () => {
    const client = await pool.connect();
    const notices: string[] = [];
    const heard = (notice: { message?: string }) => notices.push(String(notice.message));
    client.on("notice", heard);
    client.release();
    try {
      await sql`SELECT 1 AS n`.execute(q);
      await db.batch([q.updateTable("item").set({ n: 1 }).where("id", "=", "base").compile()]);
    } finally {
      const again = await pool.connect();
      again.off("notice", heard);
      again.release();
    }
    expect(notices).toEqual([]);
  });

  it("a read that fails is followed by a unit that works, on the same connection", async () => {
    await expect(sql`SELECT 1 / 0 AS n`.execute(q)).rejects.toBeInstanceOf(DatabaseError);
    await expect(sql`SELECT * FROM no_such_table`.execute(q)).rejects.toBeInstanceOf(DatabaseError);
    expect(await ids()).toEqual(["base"]);
    await db.batch([insert("after")]);
    expect(await ids()).toEqual(["after", "base"]);
    await db.batch([q.deleteFrom("item").where("id", "=", "after")]);
  });
});

describe("what a unit holds", () => {
  it("statements that return no rows, and empty ones, keep their places", async () => {
    await db.batch([
      CompiledQuery.raw(""),
      sql`CREATE TABLE empty_ok (id text)`.compile(q),
      CompiledQuery.raw("-- nothing but a comment"),
      sql`INSERT INTO item (id, n) VALUES ('e1', 1)`.compile(q),
      sql`SELECT 1 WHERE false`.compile(q),
      sql`INSERT INTO item (id, n) VALUES ('e2', 2)`.compile(q),
    ]);
    expect(await ids()).toEqual(["base", "e1", "e2"]);
    const none = await q.selectFrom("item").selectAll().where("id", "=", "nobody").execute();
    expect(none).toEqual([]);
    const updated = await q
      .updateTable("item")
      .set({ n: 5 })
      .where("id", "like", "e%")
      .executeTakeFirst();
    expect(updated.numUpdatedRows).toBe(2n);
    const deleted = await q.deleteFrom("item").where("id", "like", "e%").executeTakeFirst();
    expect(deleted.numDeletedRows).toBe(2n);
    const { rows } = await sql``.execute(q);
    expect(rows).toEqual([]);
  });

  it("a large result comes back whole", async () => {
    const { rows } = await sql<{ i: number; pad: string }>`
      SELECT i::bigint AS i, repeat('x', 200) AS pad FROM generate_series(1, 30000) AS i`.execute(
      q,
    );
    expect(rows).toHaveLength(30000);
    expect(rows[29999]).toEqual({ i: 30000, pad: "x".repeat(200) });
  });

  it("a large batch runs whole, in order", async () => {
    await db.batch(
      Array.from({ length: 300 }, (_, i) =>
        q.insertInto("item").values({ id: `big${String(i).padStart(3, "0")}`, n: i }),
      ),
    );
    const { rows } = await sql<{ c: number; s: number }>`
      SELECT count(*) AS c, sum(n) AS s FROM item WHERE id LIKE 'big%'`.execute(q);
    expect(rows[0]).toEqual({ c: 300, s: (299 * 300) / 2 });
    await db.batch([q.deleteFrom("item").where("id", "like", "big%")]);
  });

  it("parameter types are inferred by the server, with no prepared statement", async () => {
    const { rows } = await sql<Record<string, unknown>>`
      SELECT ${"5"}::int + 1 AS sum, ${"text"} AS plain, (SELECT n FROM item WHERE n = ${"1"}) AS n,
        ${7} = ANY(${[1, 7]}) AS found, ${null}::text AS nothing, ${true}::boolean AS yes,
        ${{ a: [1, "b"] }}::jsonb AS doc, ${12345678901234n}::bigint AS big`.execute(q);
    expect(rows[0]).toEqual({
      sum: 6,
      plain: "text",
      n: 1,
      found: true,
      nothing: null,
      yes: true,
      doc: { a: [1, "b"] },
      big: 12345678901234,
    });
    // Nothing was prepared on the connection by name.
    const client = await pool.connect();
    try {
      const prepared = await client.query("SELECT count(*)::int AS n FROM pg_prepared_statements");
      expect(prepared.rows[0]?.n).toBe(0);
    } finally {
      client.release();
    }
  });
});

describe("values", () => {
  /** Every kind the handle reads its own way or pg's way, with nulls, in columns and in arrays. */
  const EVERY_KIND = `SELECT
    true AS t, false AS f, NULL::boolean AS nb, ARRAY[true, NULL, false] AS bools,
    1::smallint AS i2, 2::int AS i4, 9007199254740991::bigint AS i8, NULL::bigint AS n8,
    12.5::numeric AS num, 1.25::double precision AS dbl, 1.5::real AS flt,
    'tekst ü ✓'::text AS txt, ''::text AS blank, NULL::text AS ntxt, ARRAY['a', NULL, 'c'] AS texts,
    '{"a": [1, null, "x"], "b": {"c": true}}'::jsonb AS doc, '[1, 2]'::json AS js, 'null'::jsonb AS jnull,
    NULL::jsonb AS njs, ARRAY['{"a": 1}'::jsonb, NULL] AS docs,
    '2026-12-08 10:00:00.123+11'::timestamptz AS ts, NULL::timestamptz AS nts,
    ARRAY['2026-12-08T00:00:00Z'::timestamptz, NULL] AS tss,
    '2026-02-28'::date AS d, ARRAY['2026-01-01'::date, NULL] AS ds, '09:30'::time AS tm,
    '09:30:15.5'::time AS tms, ARRAY['09:30'::time] AS tms2,
    ARRAY[1, NULL, 3]::bigint[] AS i8s, ARRAY[1.5, NULL]::numeric[] AS nums, ARRAY[1, 2]::int[] AS i4s,
    '2026-12-08 10:00:00'::timestamp AS plain_ts, 'abc'::bytea AS bytes, '1 day'::interval AS iv,
    'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11'::uuid AS id`;

  it("every kind reads exactly as client.query reads it with the handle's type readers", async () => {
    const { rows } = await sql<Record<string, unknown>>`${sql.raw(EVERY_KIND)}`.execute(q);
    const client = await pool.connect();
    let expected: Record<string, unknown>[];
    try {
      await client.query("SET TIME ZONE 'UTC'");
      expected = (await client.query({ text: EVERY_KIND, types: TYPES })).rows;
      await client.query("RESET TIME ZONE");
    } finally {
      client.release();
    }
    expect(rows).toEqual(expected);
    expect(rows[0]).toMatchObject({
      t: true,
      nb: null,
      bools: [true, null, false],
      i8: 9007199254740991,
      n8: null,
      num: 12.5,
      doc: { a: [1, null, "x"], b: { c: true } },
      jnull: null,
      docs: [{ a: 1 }, null],
      ts: "2026-12-07T23:00:00.123Z",
      tss: ["2026-12-08T00:00:00.000Z", null],
      d: "2026-02-28",
      ds: ["2026-01-01", null],
      tm: "09:30",
      tms: "09:30:15.5",
      i8s: [1, null, 3],
      nums: [1.5, null],
    });
  });

  it("each kind goes in as a parameter and comes back as it went", async () => {
    await db.batch([
      sql`CREATE TABLE kinds (id text PRIMARY KEY, b boolean, i bigint, num numeric, d double precision,
        t text, j jsonb, ts timestamptz, day date, tm time, tags text[], ns bigint[])`.compile(q),
    ]);
    const value = {
      id: "k1",
      b: false,
      i: -42,
      num: 0.5,
      d: 3.25,
      t: 'it\'s "quoted" \\ and ü',
      j: { list: [1, "two", null], nested: { ok: true } },
      ts: "2026-12-08T00:00:00.000Z",
      day: "2026-12-31",
      tm: "23:59",
      tags: ["a", "b,c", 'd"e', null],
      ns: [1, -2, null],
    };
    const nulls = {
      id: "k2",
      b: null,
      i: null,
      num: null,
      d: null,
      t: null,
      j: null,
      ts: null,
      day: null,
      tm: null,
      tags: null,
      ns: null,
    };
    const kq = db.query as unknown as Kysely<{ kinds: typeof value }>;
    await db.batch([
      kq.insertInto("kinds").values(value),
      kq.insertInto("kinds").values(nulls as unknown as typeof value),
    ]);
    const back = await kq.selectFrom("kinds").selectAll().orderBy("id").execute();
    expect(back).toEqual([value, nulls]);
  });

  it("a value past 2^53 throws, and the connection is idle after", async () => {
    await expect(sql`SELECT 9007199254740993::bigint AS n`.execute(q)).rejects.toThrow(RangeError);
    await idleWithNoPath();
  });
});

describe("the connection after a unit", () => {
  it("a statement that opens its own transaction is refused, keeps nothing, and its connection goes", async () => {
    const error = await db
      .batch([CompiledQuery.raw("BEGIN"), q.insertInto("item").values({ id: "opened", n: 1 })])
      .catch((thrown: unknown) => thrown);
    expect(error).toBeInstanceOf(AbortedUnitError);
    expect(await ids()).toEqual(["base"]);
    await idleWithNoPath();
  });

  it("COPY from a stream is refused and keeps nothing", async () => {
    const error = await db
      .batch([
        q.insertInto("item").values({ id: "copy", n: 1 }),
        CompiledQuery.raw("COPY item FROM STDIN"),
      ])
      .catch((thrown: unknown) => thrown);
    expect(String(error)).toMatch(/does not copy from a stream/);
    expect(await ids()).toEqual(["base"]);
    await idleWithNoPath();
  });

  it("a connection the server ends mid-unit is discarded, and the next unit gets a new one", async () => {
    const own = createPostgresPool(pool.options.connectionString as string, { max: 1 });
    const ended = createPostgresCrmDb({ connection: own, schema });
    const before = (await sql<{ pid: number }>`SELECT pg_backend_pid() AS pid`.execute(ended.query))
      .rows[0]?.pid;
    const error = await ended
      .batch([
        CompiledQuery.raw("INSERT INTO item (id, n) VALUES ('killed', 1)"),
        CompiledQuery.raw("SELECT pg_terminate_backend(pg_backend_pid())"),
      ])
      .catch((thrown: unknown) => thrown);
    expect((error as DatabaseError).failure.kind).toBe("connection");
    const after = (await sql<{ pid: number }>`SELECT pg_backend_pid() AS pid`.execute(ended.query))
      .rows[0]?.pid;
    expect(after).not.toBe(before);
    expect(await ids()).toEqual(["base"]);
  });
});

describe("concurrent units on a small pool", () => {
  it("never see each other's schema path, with failures among them", async () => {
    const small = testPool(2);
    const handles: { name: string; db: CrmDb; q: Kysely<Tables> }[] = [];
    for (const name of ["left", "right"]) {
      const fresh = await freshSchema(small, `onesync_${name}`);
      drops.push(fresh.drop);
      const handle = createPostgresCrmDb({ connection: small, schema: fresh.schema });
      const hq = handle.query as unknown as Kysely<Tables>;
      await handle.batch([
        sql`CREATE TABLE item (id text PRIMARY KEY, n bigint NOT NULL)`.compile(hq),
        hq.insertInto("item").values({ id: name, n: 0 }),
      ]);
      handles.push({ name, db: handle, q: hq });
    }
    const work = Array.from({ length: 120 }, async (_, i) => {
      const h = handles[i % 2] as (typeof handles)[number];
      if (i % 3 === 0) {
        // A batch that fails after setting its path: it must leave nothing behind.
        await h.db
          .batch([
            h.q.insertInto("item").values({ id: `w${i}`, n: 1 }),
            h.q.insertInto("item").values({ id: h.name, n: 1 }),
          ])
          .catch(() => undefined);
        return true;
      }
      if (i % 3 === 1) {
        await h.db.batch([h.q.updateTable("item").set({ n: sql`n + 1` }).where("id", "=", h.name)]);
        return true;
      }
      const rows = await h.q.selectFrom("item").select("id").execute();
      return rows.length === 1 && rows[0]?.id === h.name;
    });
    expect((await Promise.all(work)).every(Boolean)).toBe(true);
    const [left, right] = handles as [(typeof handles)[number], (typeof handles)[number]];
    expect(await left.q.selectFrom("item").selectAll().execute()).toEqual([{ id: "left", n: 20 }]);
    expect(await right.q.selectFrom("item").selectAll().execute()).toEqual([
      { id: "right", n: 20 },
    ]);
  });
});

describe("createPostgresPool", () => {
  it("hears the error a closed connection emits, so ending a pool throws nothing", async () => {
    const heard: Error[] = [];
    const own = createPostgresPool(pool.options.connectionString as string, {
      max: 2,
      onError: (error) => heard.push(error),
    });
    const handle = createPostgresCrmDb({ connection: own, schema });
    await Promise.all([sql`SELECT 1`.execute(handle.query), sql`SELECT 2`.execute(handle.query)]);
    await own.end();
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(own.listenerCount("error")).toBeGreaterThan(0);
  });
});

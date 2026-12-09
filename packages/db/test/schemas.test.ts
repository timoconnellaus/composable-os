// A schema per client (stage 67, "A schema per client"; acceptance criterion 6): two schemas in one
// database, each with a table of the same name. A handle for one cannot read or write the other's
// rows through any CrmDb method; a statement with no path set finds no table; and the path is set
// with the work, never left on a connection, so reads of both clients interleaved over a few pooled
// connections each see only their own rows.
import { type Kysely, sql } from "kysely";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { CrmDb } from "../src/handle.ts";
import { createPostgresCrmDb, EMPTY_SCHEMA } from "../src/postgres.ts";
import { freshSchema, testPool } from "../testing/postgres.ts";

interface Tables {
  note: { id: string; owner: string };
}

const pool = testPool(3);
const clients: { schema: string; db: CrmDb; q: Kysely<Tables> }[] = [];
const drops: (() => Promise<void>)[] = [];

beforeAll(async () => {
  for (const name of ["a", "b"]) {
    const { schema, drop } = await freshSchema(pool, `client_${name}`);
    drops.push(drop);
    const db = createPostgresCrmDb({ connection: pool, schema });
    const q = db.query as unknown as Kysely<Tables>;
    await db.batch([
      sql`CREATE TABLE note (id text PRIMARY KEY, owner text NOT NULL)`.compile(q),
      q.insertInto("note").values({ id: "shared-id", owner: name }),
    ]);
    clients.push({ schema, db, q });
  }
});

afterAll(async () => {
  for (const drop of drops) await drop();
});

const owners = async (q: Kysely<Tables>) =>
  (await q.selectFrom("note").select("owner").orderBy("id").execute()).map((r) => r.owner);

describe("two schemas in one database", () => {
  it("each handle reads only its own rows through query", async () => {
    const [a, b] = clients as [(typeof clients)[0], (typeof clients)[0]];
    expect(await owners(a.q)).toEqual(["a"]);
    expect(await owners(b.q)).toEqual(["b"]);
  });

  it("writes through query, batch and a raw statement reach only the handle's schema", async () => {
    const [a, b] = clients as [(typeof clients)[0], (typeof clients)[0]];
    await a.q.insertInto("note").values({ id: "q", owner: "a" }).execute();
    await a.db.batch([a.q.insertInto("note").values({ id: "batch", owner: "a" })]);
    await sql`INSERT INTO note (id, owner) VALUES ('raw', 'a')`.execute(a.q);
    await a.q.updateTable("note").set({ owner: "a2" }).where("id", "=", "shared-id").execute();
    expect(await owners(b.q)).toEqual(["b"]);
    await a.q.deleteFrom("note").execute();
    expect(await owners(a.q)).toEqual([]);
    expect(await owners(b.q)).toEqual(["b"]);
  });

  it("the read-only twin and size() are the handle's schema too", async () => {
    const [a, b] = clients as [(typeof clients)[0], (typeof clients)[0]];
    const reader = b.db.readOnly?.();
    if (!reader) throw new Error("expected a read-only handle");
    expect(await owners(reader.query as unknown as Kysely<Tables>)).toEqual(["b"]);
    await b.db.batch([
      sql`INSERT INTO note (id, owner) SELECT 'n' || i, 'b' FROM generate_series(1, 3000) AS i`.compile(
        b.q,
      ),
    ]);
    expect(await b.db.size?.()).toBeGreaterThan((await a.db.size?.()) ?? 0);
  });

  it("a name with no schema in front never reaches another schema, and none is accepted that is not a plain name", () => {
    expect(() =>
      createPostgresCrmDb({ connection: pool, schema: 'a"; DROP SCHEMA b; --' }),
    ).toThrow(/not a schema name/);
    expect(() => createPostgresCrmDb({ connection: pool, schema: "pg_catalog" })).toThrow(
      /not a schema name/,
    );
  });
});

describe("the path is set with the work", () => {
  it("a statement with no path set finds no table", async () => {
    const client = await pool.connect();
    try {
      const path = await client.query("SHOW search_path");
      expect(path.rows[0]?.search_path).toBe(EMPTY_SCHEMA);
      await expect(client.query("SELECT * FROM note")).rejects.toMatchObject({ code: "42P01" });
    } finally {
      client.release();
    }
  });

  it("leaves no path on a connection after a read or a write", async () => {
    const [a] = clients as [(typeof clients)[0]];
    await owners(a.q);
    await a.db.batch([a.q.insertInto("note").values({ id: "after", owner: "a" })]);
    // Every connection in the pool, held at once so none is skipped.
    const held = await Promise.all([pool.connect(), pool.connect(), pool.connect()]);
    try {
      for (const client of held) {
        const path = await client.query("SHOW search_path");
        expect(path.rows[0]?.search_path).toBe(EMPTY_SCHEMA);
      }
    } finally {
      for (const client of held) client.release();
    }
  });

  it("keeps two clients' reads apart when they are interleaved over three pooled connections", async () => {
    const [a, b] = clients as [(typeof clients)[0], (typeof clients)[0]];
    await a.db.batch([
      a.q.deleteFrom("note"),
      a.q.insertInto("note").values({ id: "x", owner: "a" }),
    ]);
    await b.db.batch([
      b.q.deleteFrom("note"),
      b.q.insertInto("note").values({ id: "x", owner: "b" }),
    ]);
    const reads = Array.from({ length: 60 }, (_, i) => {
      const client = i % 2 === 0 ? a : b;
      return client.q
        .selectFrom("note")
        .select("owner")
        .execute()
        .then((rows) => ({ want: i % 2 === 0 ? "a" : "b", got: rows.map((r) => r.owner) }));
    });
    for (const { want, got } of await Promise.all(reads)) expect(got).toEqual([want]);
  });
});

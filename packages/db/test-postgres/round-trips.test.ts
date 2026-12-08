// What a unit costs in round trips (stage 67, "The Postgres handle"). A unit goes out as one message
// group with one Sync, so a read (SET TRANSACTION, the path, the statement) and a batch (SET
// TRANSACTION, the lock, the path, the statements) each cost one round trip, whatever their size. Measured
// through a proxy (testing/postgres-global-setup.ts) that holds every message to the server for
// PROXY_DELAY_MS: a unit that waited for each statement in turn would take a delay per statement.
import { type Kysely, sql } from "kysely";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import type { CrmDb } from "../src/handle.ts";
import {
  createPostgresCrmDb,
  createPostgresPool,
  createSchema,
  dropSchema,
} from "../src/postgres.ts";
import { uniqueSchema } from "../testing/postgres.ts";

/** testing/postgres-global-setup.ts's PROXY_DELAY_MS (that module runs in Node, not here). */
const DELAY = 150;

interface Tables {
  item: { id: string };
}

const pool = createPostgresPool(inject("slowPostgresUrl"), { max: 1 });
let db: CrmDb;
let q: Kysely<Tables>;
let schema: string;

beforeAll(async () => {
  schema = uniqueSchema("trips");
  await createSchema(pool, schema);
  db = createPostgresCrmDb({ connection: pool, schema });
  q = db.query as unknown as Kysely<Tables>;
  await db.batch([sql`CREATE TABLE item (id text PRIMARY KEY)`.compile(q)]);
  // The connection is open (its start-up's round trips are behind us).
  await q.selectFrom("item").selectAll().execute();
});

afterAll(async () => {
  await dropSchema(pool, schema);
});

async function timed(work: () => Promise<unknown>): Promise<number> {
  const started = Date.now();
  await work();
  return Date.now() - started;
}

describe("a unit of work", () => {
  it("a read costs one round trip", async () => {
    const took = await timed(() => q.selectFrom("item").selectAll().execute());
    expect(took).toBeGreaterThanOrEqual(DELAY - 5);
    expect(took).toBeLessThan(2 * DELAY);
  });

  it("a batch of six statements costs one round trip", async () => {
    const took = await timed(() =>
      db.batch(["a", "b", "c", "d", "e", "f"].map((id) => q.insertInto("item").values({ id }))),
    );
    expect(took).toBeLessThan(2 * DELAY);
  });

  it("a batch of sixty statements costs one round trip too", async () => {
    const took = await timed(() =>
      db.batch(Array.from({ length: 60 }, () => sql`SELECT 1`.compile(q))),
    );
    expect(took).toBeLessThan(2 * DELAY);
  });

  it("a read through the read-only twin costs one round trip", async () => {
    const reader = db.readOnly?.();
    if (!reader) throw new Error("expected a read-only handle");
    const took = await timed(() =>
      (reader.query as unknown as Kysely<Tables>).selectFrom("item").selectAll().execute(),
    );
    expect(took).toBeLessThan(2 * DELAY);
  });

  it("a failed batch costs one round trip too, and is rolled back", async () => {
    const fail = () =>
      db
        .batch([q.insertInto("item").values({ id: "g" }), q.insertInto("item").values({ id: "a" })])
        .catch(() => null);
    // The first failure on a unique index costs one more, once: its columns are read from the
    // catalogue for the error's normal form (stage 67 step 2) and kept.
    const first = await timed(fail);
    expect(first).toBeGreaterThanOrEqual(2 * DELAY - 5);
    expect(first).toBeLessThan(3 * DELAY);
    const took = await timed(fail);
    expect(took).toBeLessThan(2 * DELAY);
    expect(await q.selectFrom("item").select("id").where("id", "=", "g").execute()).toEqual([]);
  });

  it("the same four statements one after another cost four (the control)", async () => {
    const client = await pool.connect();
    try {
      const took = await timed(async () => {
        await client.query("BEGIN READ ONLY");
        await client.query("SELECT set_config('search_path', 'cos_empty', true)");
        await client.query("SELECT 1");
        await client.query("COMMIT");
      });
      expect(took).toBeGreaterThanOrEqual(4 * DELAY - 5);
    } finally {
      client.release();
    }
  });
});

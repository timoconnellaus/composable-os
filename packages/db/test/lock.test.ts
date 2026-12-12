// The client's lock (stage 67, "Writes, guards and the lock"; acceptance criteria 4 and 5 in
// miniature): every batch takes a transaction advisory lock on its schema first, so two batches for
// one client run one at a time, and a guard that compares what a plan read with what is there now
// sees everything the batch before it committed (READ COMMITTED takes a fresh snapshot per
// statement). With the lock removed (the handle's test-only `withoutLock`), the same batches
// overlap and the guard lets more than one take through: the lock is what makes it hold.
import { sql } from "kysely";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { CrmDb } from "../src/handle.ts";
import { createPostgresCrmDb } from "../src/postgres.ts";
import { freshSchema, testPool } from "../testing/postgres.ts";

const pool = testPool(10);
let schema: string;
let db: CrmDb;
const drops: (() => Promise<void>)[] = [];

beforeAll(async () => {
  const fresh = await freshSchema(pool, "lock");
  schema = fresh.schema;
  drops.push(fresh.drop);
  db = createPostgresCrmDb({ connection: pool, schema });
  const ddl = [
    sql`CREATE TABLE offer (id text PRIMARY KEY, taken_by text)`,
    sql`CREATE TABLE take_log (who text PRIMARY KEY, started timestamptz NOT NULL, ended timestamptz)`,
    // A guard as core_write_guard is ported: a table that stores nothing, whose BEFORE INSERT
    // trigger raises the rule code when what the plan read has moved.
    sql`CREATE TABLE take_guard (offer_id text NOT NULL)`,
    sql`CREATE FUNCTION take_guard_check() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        IF (SELECT taken_by FROM offer WHERE id = NEW.offer_id) IS NOT NULL THEN
          RAISE EXCEPTION 'offer_taken';
        END IF;
        RETURN NULL;
      END $$`,
    sql`CREATE TRIGGER take_guard_check BEFORE INSERT ON take_guard
      FOR EACH ROW EXECUTE FUNCTION take_guard_check()`,
  ];
  await db.batch(ddl.map((statement) => statement.compile(db.query)));
});

afterAll(async () => {
  for (const drop of drops) await drop();
});

/** One take of `offer` by `who`: the guard, a pause that widens the race, the update. */
function take(handle: CrmDb, offer: string, who: string) {
  const q = handle.query;
  return handle
    .batch([
      sql`INSERT INTO take_log (who, started) VALUES (${who}, clock_timestamp())`.compile(q),
      sql`INSERT INTO take_guard (offer_id) VALUES (${offer})`.compile(q),
      sql`SELECT pg_sleep(0.05)`.compile(q),
      sql`UPDATE offer SET taken_by = ${who} WHERE id = ${offer}`.compile(q),
      sql`UPDATE take_log SET ended = clock_timestamp() WHERE who = ${who}`.compile(q),
    ])
    .then(
      () => "taken" as const,
      (error: Error) => error.message,
    );
}

async function race(handle: CrmDb, offer: string, takers: number) {
  await db.batch([sql`INSERT INTO offer (id) VALUES (${offer})`.compile(db.query)]);
  const outcomes = await Promise.all(
    Array.from({ length: takers }, (_, i) => take(handle, offer, `${offer}-${i}`)),
  );
  const { rows } = await sql<{ started: string; ended: string }>`
    SELECT started, ended FROM take_log WHERE who LIKE ${`${offer}-%`} AND ended IS NOT NULL
    ORDER BY started`.execute(db.query);
  const overlapping = rows.some((row, i) => i > 0 && row.started < (rows[i - 1]?.ended ?? ""));
  return { outcomes, overlapping };
}

describe("the client's lock", () => {
  it("runs twenty concurrent takes of one offer one at a time: one is taken, nineteen refused", async () => {
    const { outcomes, overlapping } = await race(db, "o1", 20);
    expect(outcomes.filter((o) => o === "taken")).toHaveLength(1);
    expect(outcomes.filter((o) => o === "offer_taken")).toHaveLength(19);
    expect(overlapping).toBe(false);
  });

  it("is what makes it hold: without it the takes overlap and more than one goes through", async () => {
    const unlocked = createPostgresCrmDb({
      connection: pool,
      schema,
      testing: { withoutLock: true },
    });
    const { outcomes, overlapping } = await race(unlocked, "o2", 20);
    expect(overlapping).toBe(true);
    expect(outcomes.filter((o) => o === "taken").length).toBeGreaterThan(1);
  });

  it("does not hold up another client's batches", async () => {
    const { schema: other, drop } = await freshSchema(pool, "lock_other");
    drops.push(drop);
    const otherDb = createPostgresCrmDb({ connection: pool, schema: other });
    const holding = db.batch([sql`SELECT pg_sleep(0.5)`.compile(db.query)]);
    await new Promise((resolve) => setTimeout(resolve, 50));
    const started = Date.now();
    await otherDb.batch([sql`CREATE TABLE t (id text)`.compile(otherDb.query)]);
    expect(Date.now() - started).toBeLessThan(400);
    await holding;
  });
});

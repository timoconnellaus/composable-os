// An open unit (ADR 2601): one transaction several operations share. It keeps all of what was
// written in it or none; it holds the client's lock while it is open; a statement that fails, code
// that stops, or a caller that gives up undoes it and gives the connection back; what was handed
// over to be written apart is kept either way, and what was to be told once kept is told only then.
import { type Kysely, sql } from "kysely";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { CrmDb } from "../src/handle.ts";
import { databaseOf } from "../src/handle.ts";
import { type OpenUnit, openUnit, UnitEndedError } from "../src/open-unit.ts";
import { createPostgresCrmDb } from "../src/postgres.ts";
import { freshSchema, testPool } from "../testing/postgres.ts";

interface Tables {
  item: { id: string; n: number };
}

// Two connections: the unit's, and one for what waits for it. A unit that kept its own would
// leave the later tests with none.
const pool = testPool(2);
let db: CrmDb;
let q: Kysely<Tables>;
let drop: () => Promise<void>;
const log = vi.fn();
const open = (limitMs = 2_000) => openUnit(db, limitMs, log);
const on = (unit: OpenUnit) => unit.db.query as unknown as Kysely<Tables>;
const add = (handle: Kysely<Tables>, id: string, n = 1) =>
  handle.insertInto("item").values({ id, n });
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

beforeAll(async () => {
  const fresh = await freshSchema(pool, "open_unit");
  drop = fresh.drop;
  db = createPostgresCrmDb({ connection: pool, schema: fresh.schema });
  q = db.query as unknown as Kysely<Tables>;
  await db.batch([sql`CREATE TABLE item (id text PRIMARY KEY, n bigint NOT NULL)`.compile(q)]);
});
beforeEach(async () => {
  await q.deleteFrom("item").execute();
  log.mockClear();
});
afterAll(async () => {
  expect(pool.waitingCount).toBe(0);
  await drop();
});

const ids = async (handle = q) =>
  (await handle.selectFrom("item").select("id").orderBy("id").execute()).map((r) => r.id);

describe("an open unit", () => {
  it("keeps every batch in it at once, each seeing the ones before", async () => {
    const unit = await open();
    await unit.db.batch([add(on(unit), "a")]);
    await unit.db.batch([
      on(unit)
        .insertInto("item")
        .values({ id: "b", n: sql`(SELECT n + 1 FROM item WHERE id = 'a')` }),
    ]);
    expect(await ids(on(unit))).toEqual(["a", "b"]);
    // Nobody else sees any of it yet.
    expect(await ids()).toEqual([]);
    await unit.keep();
    expect(await q.selectFrom("item").selectAll().orderBy("id").execute()).toEqual([
      { id: "a", n: 1 },
      { id: "b", n: 2 },
    ]);
  });

  it("is the same database to what is kept per database, and has no read-only handle", async () => {
    const unit = await open();
    expect(databaseOf(unit.db)).toBe(databaseOf(db));
    expect(databaseOf(unit.db.query)).toBe(databaseOf(db));
    expect(unit.db.readOnly).toBeUndefined();
    await unit.undo("done");
  });

  it("undoes everything when told to, and refuses what comes after", async () => {
    const unit = await open();
    await unit.db.batch([add(on(unit), "a")]);
    await unit.undo("the pack gave up");
    await unit.undo("twice is fine");
    expect(await ids()).toEqual([]);
    await expect(unit.db.batch([add(on(unit), "b")])).rejects.toThrow(UnitEndedError);
    await expect(ids(on(unit))).rejects.toThrow(/the pack gave up/);
    await expect(unit.keep()).rejects.toThrow(UnitEndedError);
    expect(await ids()).toEqual([]);
  });

  it("is undone by a statement that fails, though the caller goes on and asks to keep it", async () => {
    const unit = await open();
    await unit.db.batch([add(on(unit), "a")]);
    await expect(unit.db.batch([add(on(unit), "a")])).rejects.toMatchObject({
      failure: { kind: "unique" },
    });
    // The lock is free at once, not when the caller is done.
    await add(q, "other").execute();
    await expect(unit.db.batch([add(on(unit), "b")])).rejects.toThrow(UnitEndedError);
    await expect(unit.keep()).rejects.toMatchObject({ failure: { kind: "unique" } });
    expect(unit.failure).toBeTruthy();
    expect(await ids()).toEqual(["other"]);
  });

  it("holds the client's lock: another write waits, and comes after", async () => {
    const unit = await open();
    await unit.db.batch([add(on(unit), "a")]);
    let done = false;
    const other = q
      .updateTable("item")
      .set({ n: sql`n + 1` })
      .where("id", "=", "a")
      .execute()
      .then(() => {
        done = true;
      });
    await pause(100);
    expect(done).toBe(false);
    await unit.keep();
    await other;
    expect(await q.selectFrom("item").select("n").executeTakeFirst()).toEqual({ n: 2 });
  });

  it("gives up waiting for the lock at its limit, holding nothing", async () => {
    const first = await open();
    await expect(open(100)).rejects.toThrow();
    await first.db.batch([add(on(first), "a")]);
    await first.keep();
    const next = await open();
    await next.undo("done");
    expect(await ids()).toEqual(["a"]);
  });

  it("is ended by the server when its code stops, and the lock comes free", async () => {
    const unit = await open(150);
    await unit.db.batch([add(on(unit), "a")]);
    // Waits for the lock until the server closes the unit that holds it.
    await add(q, "other").execute();
    await expect(unit.db.batch([add(on(unit), "b")])).rejects.toThrow();
    await expect(unit.keep()).rejects.toThrow();
    expect(await ids()).toEqual(["other"]);
    const next = await open();
    await next.keep();
  });

  it("is ended by a statement over its limit", async () => {
    const unit = await open(100);
    await expect(sql`SELECT pg_sleep(1)`.execute(on(unit))).rejects.toThrow();
    await expect(unit.keep()).rejects.toThrow();
    await add(q, "after").execute();
  });

  it("writes what is apart whether kept or not, and tells only of what was kept", async () => {
    const told: string[] = [];
    const undone = await open();
    await undone.db.batch([add(on(undone), "a")]);
    undone.db.unit?.apart([add(q, "refusal")]);
    undone.db.unit?.kept(() => told.push("undone"));
    await undone.undo("no");
    expect(await ids()).toEqual(["refusal"]);
    // By a call that was still running at the end.
    undone.db.unit?.apart([add(q, "late")]);
    await vi.waitFor(async () => expect(await ids()).toEqual(["late", "refusal"]));

    const unit = await open();
    unit.db.unit?.apart([add(q, "read")]);
    unit.db.unit?.kept(() => {
      throw new Error("a listener's fault");
    });
    unit.db.unit?.kept(() => told.push("kept"));
    expect(told).toEqual([]);
    await unit.keep();
    expect(told).toEqual(["kept"]);
    expect(await ids()).toEqual(["late", "read", "refusal"]);
    expect(log).toHaveBeenCalledOnce();
  });

  it("sends a notice only once it is kept", async () => {
    const heard: string[] = [];
    const listener = await pool.connect();
    listener.on("notification", (n) => heard.push(n.payload ?? ""));
    await listener.query("LISTEN open_unit_test");
    try {
      const undone = await open();
      await undone.db.batch([sql`SELECT pg_notify('open_unit_test', 'undone')`.compile(q)]);
      await undone.undo("no");
      const unit = await open();
      await unit.db.batch([sql`SELECT pg_notify('open_unit_test', 'kept')`.compile(q)]);
      await unit.keep();
      await vi.waitFor(() => expect(heard).toEqual(["kept"]));
    } finally {
      await listener.query("UNLISTEN *");
      listener.release();
    }
  });

  it("runs calls made at once one after another", async () => {
    const unit = await open();
    await Promise.all(["a", "b", "c"].map((id) => unit.db.batch([add(on(unit), id)])));
    await unit.keep();
    expect(await ids()).toEqual(["a", "b", "c"]);
  });
});

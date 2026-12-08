// The error normal form on Postgres (stage 67 step 2): every failure a unit meets leaves the handle
// as a DatabaseError whose failure says its kind, its table, a unique index's columns (read once
// from the catalogue) and a trigger's rule code, so that nothing above the handle reads pg's message
// text. Against the real local Postgres, over the baseline and its hand-ported triggers.
import { CompiledQuery, type Kysely, sql } from "kysely";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DatabaseError, type DatabaseFailure } from "../src/database-error.ts";
import type { CrmDb } from "../src/handle.ts";
import {
  createPostgresCrmDb,
  createPostgresPool,
  type PostgresConnection,
} from "../src/postgres.ts";
import { freshSchema, testPool } from "../testing/postgres.ts";
import { baselineStatements } from "./baseline-files.ts";

const pool = testPool(2);
/** The pool, counting the connections taken: a unique index's columns are read once. */
let taken = 0;
const counting: PostgresConnection = {
  connect: () => {
    taken += 1;
    return pool.connect();
  },
};
let db: CrmDb;
let q: Kysely<Record<string, Record<string, unknown>>>;
let drop: () => Promise<void>;

beforeAll(async () => {
  const fresh = await freshSchema(pool, "errors");
  drop = fresh.drop;
  db = createPostgresCrmDb({ connection: counting, schema: fresh.schema });
  q = db.query as unknown as typeof q;
  const statements = [
    ...baselineStatements(),
    `CREATE TABLE errs_item (id text PRIMARY KEY, a text, b text, "order" text, n bigint NOT NULL)`,
    "CREATE UNIQUE INDEX errs_item_ab ON errs_item (a, b) WHERE a IS NOT NULL",
    `CREATE UNIQUE INDEX errs_item_order ON errs_item ("order")`,
    "CREATE TABLE errs_child (id text PRIMARY KEY, item text REFERENCES errs_item (id))",
    `CREATE FUNCTION errs_payload() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_capacity_refused %', jsonb_build_object('asked', 2, 'available', 1);
END
$$`,
    `CREATE TRIGGER errs_payload BEFORE INSERT ON errs_item FOR EACH ROW
      WHEN (NEW.id = 'payload') EXECUTE FUNCTION errs_payload()`,
    "INSERT INTO errs_item (id, a, b, \"order\", n) VALUES ('i1', 'x', 'y', 'first', 1)",
  ];
  // In parts: one transaction holding a lock on every table, index and view of the baseline at
  // once, beside the other files doing the same, runs out of Postgres's lock table
  // (max_locks_per_transaction, 64 on CI's service). baseline.test.ts applies it in one batch.
  for (let at = 0; at < statements.length; at += 100) {
    await db.batch(statements.slice(at, at + 100).map((statement) => CompiledQuery.raw(statement)));
  }
});

afterAll(async () => {
  await drop?.();
});

/** The failure the batch of `statements` threw; it must be a DatabaseError. */
const failureOf = async (...statements: (string | CompiledQuery)[]): Promise<DatabaseFailure> => {
  const error = await db
    .batch(statements.map((s) => (typeof s === "string" ? CompiledQuery.raw(s) : s)))
    .then(
      () => null,
      (thrown: unknown) => thrown,
    );
  expect(error).toBeInstanceOf(DatabaseError);
  return (error as DatabaseError).failure;
};

describe("a unique key", () => {
  it("names the table and the index's columns in their order, read once from the catalogue", async () => {
    taken = 0;
    expect(
      await failureOf("INSERT INTO errs_item (id, a, b, n) VALUES ('i2', 'x', 'y', 1)"),
    ).toMatchObject({
      kind: "unique",
      sqlState: "23505",
      table: "errs_item",
      columns: ["a", "b"],
      constraint: "errs_item_ab",
    });
    // The unit's connection, then the catalogue's.
    expect(taken).toBe(2);
    taken = 0;
    await failureOf("INSERT INTO errs_item (id, a, b, n) VALUES ('i3', 'x', 'y', 1)");
    expect(taken).toBe(1);
  });

  it("a primary key, a quoted column, and lower(name) (SQLite's COLLATE NOCASE) as the column", async () => {
    expect(await failureOf("INSERT INTO errs_item (id, n) VALUES ('i1', 1)")).toMatchObject({
      kind: "unique",
      table: "errs_item",
      columns: ["id"],
    });
    expect(
      await failureOf(`INSERT INTO errs_item (id, "order", n) VALUES ('i4', 'first', 1)`),
    ).toMatchObject({ kind: "unique", columns: ["order"] });
    const location = (id: string, name: string) =>
      sql`INSERT INTO core_location (id, name, timezone, created_at, updated_at)
        VALUES (${id}, ${name}, 'Australia/Sydney', now(), now())`.compile(q);
    await db.batch([location("l1", "North")]);
    expect(await failureOf(location("l2", "NORTH"))).toMatchObject({
      kind: "unique",
      table: "core_location",
      columns: ["name"],
    });
  });
});

describe("the other constraints", () => {
  it("a foreign key, with its table", async () => {
    expect(await failureOf("INSERT INTO errs_child VALUES ('c1', 'nope')")).toMatchObject({
      kind: "foreign_key",
      sqlState: "23503",
      table: "errs_child",
    });
  });

  it("a check by its name: the two SQLite names the code reads, and a column's own", async () => {
    const over = `INSERT INTO core_capacity (object_type, record_id, places, held, taken, updated_at)
      VALUES ('class', 'over', 1, 1, 1, now())`;
    // The capacity trigger refuses first, with its numbers, as on SQLite.
    expect(await failureOf(over)).toMatchObject({ kind: "rule", code: "core_capacity_refused" });
    // The CHECK behind it, reached only without the trigger, by its name.
    expect(await failureOf("ALTER TABLE core_capacity DISABLE TRIGGER USER", over)).toMatchObject({
      kind: "check",
      sqlState: "23514",
      table: "core_capacity",
      constraint: "core_capacity_within_places",
    });
    expect(
      await failureOf("INSERT INTO core_assignment_state (rule_id, next_index) VALUES ('r1', -1)"),
    ).toMatchObject({ kind: "check", constraint: "core_assignment_state_conflict" });
    // locationOpenGuard's refusal of a closed location (core's errors.ts reads this name).
    await db.batch([
      CompiledQuery.raw(`INSERT INTO core_location (id, name, timezone, state, created_at, updated_at)
        VALUES ('shut', 'Shut', 'Australia/Sydney', 'closed', now(), now())`),
    ]);
    expect(
      await failureOf(
        "UPDATE core_location SET state = 'closed_meanwhile' WHERE id = 'shut' AND state <> 'open'",
      ),
    ).toMatchObject({
      kind: "check",
      table: "core_location",
      constraint: "core_location_state_check",
    });
  });

  it("a not-null column, with its table", async () => {
    expect(await failureOf("INSERT INTO errs_item (id) VALUES ('i5')")).toMatchObject({
      kind: "not_null",
      sqlState: "23502",
      table: "errs_item",
      column: "n",
    });
  });
});

const guard = (kind: string, record: string, expected: number) =>
  sql`INSERT INTO core_write_guard (kind, object_type, record_id, expected)
      VALUES (${kind}, 'class', ${record}, ${expected})`.compile(q);

describe("a rule code raised by a trigger", () => {
  it("is the whole message: the four ported triggers' codes", async () => {
    await db.batch([
      sql`INSERT INTO core_capacity (object_type, record_id, places, held, taken, updated_at)
        VALUES ('class', 'g1', 2, 1, 0, now())`.compile(q),
    ]);
    const codes: [CompiledQuery, string][] = [
      [guard("claimed", "g1", 5), "core_recurrence_stale"],
      [guard("series", "g1", 5), "core_recurrence_stale"],
      [guard("claimant", "g1", 5), "core_claim_live"],
      [guard("full", "g1", 0), "core_waitlist_not_full"],
      [guard("unmoved", "g1", 5), "core_moved_meanwhile"],
      [guard("held_cap", "g1", -1), "core_holds_capped"],
      [guard("agreements", "", 5), "core_agreements_changed"],
    ];
    for (const [statement, code] of codes) {
      expect(await failureOf(statement)).toEqual({
        kind: "rule",
        sqlState: "P0001",
        code,
        detail: "",
        message: code,
      });
    }
  });

  it("the staffed time claim and an ordinary rule", async () => {
    const claim = (record: string, starts: number, ends: number) =>
      sql`INSERT INTO core_staff_time (object_type, record_id, account_id, starts, ends)
        VALUES ('shift', ${record}, 'u1', ${starts}, ${ends})`.compile(q);
    await db.batch([claim("s1", 100, 200)]);
    expect(await failureOf(claim("s2", 150, 250))).toMatchObject({
      kind: "rule",
      code: "core_staff_double_booked",
    });
    expect(
      await failureOf(
        sql`UPDATE core_staff_time SET starts = 50 WHERE record_id = 's1'`.compile(q),
        claim("s3", 10, 60),
      ),
    ).toMatchObject({ kind: "rule", code: "core_staff_double_booked" });
    await db.batch([
      sql`INSERT INTO core_agreement_document (id, kind, draft_title, draft_updated_at,
          draft_updated_by, created_at, created_by)
        VALUES ('d1', 'terms', 'Terms', now(), 'u1', now(), 'u1')`.compile(q),
    ]);
    expect(
      await failureOf("UPDATE core_agreement_document SET draft_rev = 5 WHERE id = 'd1'"),
    ).toMatchObject({ kind: "rule", code: "core_agreement_draft_changed" });
  });

  it("keeps what follows the code as the detail (a JSON payload)", async () => {
    const failure = await failureOf("INSERT INTO errs_item (id, n) VALUES ('payload', 1)");
    expect(failure).toMatchObject({ kind: "rule", code: "core_capacity_refused" });
    expect(JSON.parse((failure as { detail: string }).detail)).toEqual({ asked: 2, available: 1 });
  });
});

describe("a batch that fails part-way", () => {
  it("is rolled back whole, and throws the failing statement's failure", async () => {
    const failure = await failureOf(
      "INSERT INTO errs_item (id, n) VALUES ('kept-out-1', 1)",
      "UPDATE errs_item SET n = 9 WHERE id = 'i1'",
      "INSERT INTO errs_item (id, a, b, n) VALUES ('kept-out-2', 'x', 'y', 1)",
      "INSERT INTO errs_item (id, n) VALUES ('kept-out-3', 1)",
    );
    expect(failure).toMatchObject({ kind: "unique", table: "errs_item", columns: ["a", "b"] });
    const { rows } = await sql<{ id: string; n: number }>`SELECT id, n FROM errs_item
      WHERE id LIKE 'kept-out-%' OR id = 'i1' ORDER BY id`.execute(q);
    expect(rows).toEqual([{ id: "i1", n: 1 }]);
  });

  it("a guard's rule in the middle keeps nothing before it", async () => {
    const failure = await failureOf(
      "INSERT INTO errs_item (id, n) VALUES ('kept-out-4', 1)",
      guard("claimed", "nowhere", 3),
      "INSERT INTO errs_item (id, n) VALUES ('kept-out-5', 1)",
    );
    expect(failure).toMatchObject({ kind: "rule", code: "core_recurrence_stale" });
    const { rows } = await sql`SELECT id FROM errs_item WHERE id LIKE 'kept-out-%'`.execute(q);
    expect(rows).toEqual([]);
  });
});

describe("a failure to run again, or of the connection", () => {
  it("a serialization failure and a deadlock are serialization", async () => {
    const raise = (state: string) =>
      `DO $$ BEGIN RAISE EXCEPTION 'raised' USING ERRCODE = '${state}'; END $$`;
    expect(await failureOf(raise("40001"))).toMatchObject({
      kind: "serialization",
      sqlState: "40001",
    });
    expect(await failureOf(raise("40P01"))).toMatchObject({
      kind: "serialization",
      sqlState: "40P01",
    });
  });

  it("a connection the server ends mid-unit, and one never made, are connection", async () => {
    // Its own connection, so the shared pool's are not ended.
    const own = createPostgresPool(pool.options.connectionString as string, { max: 1 });
    const ended = createPostgresCrmDb({ connection: own, schema: "cos_empty" });
    const error = await ended
      .batch([CompiledQuery.raw("SELECT pg_terminate_backend(pg_backend_pid())")])
      .catch((thrown: unknown) => thrown);
    expect(error).toBeInstanceOf(DatabaseError);
    expect((error as DatabaseError).failure.kind).toBe("connection");
    await own.end().catch(() => undefined);

    const nowhere = createPostgresPool("postgres://nobody:none@127.0.0.1:1/none", { max: 1 });
    const never = createPostgresCrmDb({ connection: nowhere, schema: "cos_empty" });
    const refused = await never.query
      .selectFrom("core_user")
      .selectAll()
      .execute()
      .catch((thrown: unknown) => thrown);
    expect(refused).toBeInstanceOf(DatabaseError);
    expect((refused as DatabaseError).failure.kind).toBe("connection");
    await nowhere.end().catch(() => undefined);
  });

  it("a read's own failure is decoded too", async () => {
    const error = await sql`SELECT 1 / 0 AS n`.execute(q).catch((thrown: unknown) => thrown);
    expect(error).toBeInstanceOf(DatabaseError);
    expect((error as DatabaseError).failure).toMatchObject({ kind: "unknown", sqlState: "22012" });
  });
});

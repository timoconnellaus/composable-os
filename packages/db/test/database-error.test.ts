// The error normal form on the D1 run (stage 67 step 2): SQLite's messages, as D1 gives them,
// decode to the same kinds, tables, columns and rule codes the Postgres handle gives
// (test-postgres/errors.test.ts). This half goes with D1 at the switch (step 14).
import { env } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";
import { DatabaseError, databaseFailure, ruleCode } from "../src/database-error.ts";

const db = (env as unknown as { DB: D1Database }).DB;

const failureOf = async (sql: string) => {
  try {
    await db.batch([db.prepare("PRAGMA foreign_keys = ON"), db.prepare(sql)]);
  } catch (error) {
    return databaseFailure(error);
  }
  throw new Error(`did not fail: ${sql}`);
};

beforeAll(async () => {
  await db.batch([
    db.prepare(
      `CREATE TABLE errs_item (
        id TEXT PRIMARY KEY,
        a TEXT, b TEXT,
        n INTEGER NOT NULL CONSTRAINT errs_n_positive CHECK (n >= 0),
        state TEXT CHECK (state IN ('open', 'closed')),
        email TEXT COLLATE NOCASE UNIQUE
      )`,
    ),
    db.prepare("CREATE UNIQUE INDEX errs_item_ab ON errs_item (a, b)"),
    db.prepare(
      "CREATE TABLE errs_child (id TEXT PRIMARY KEY, item TEXT REFERENCES errs_item (id))",
    ),
    db.prepare(
      "CREATE TRIGGER errs_refuse BEFORE INSERT ON errs_item WHEN NEW.id = 'refused' BEGIN SELECT RAISE(ABORT, 'core_errs_refused'); END",
    ),
    db.prepare(
      `CREATE TRIGGER errs_payload BEFORE INSERT ON errs_item WHEN NEW.id = 'payload'
       BEGIN SELECT RAISE(ABORT, 'core_capacity_refused ' || json_object('asked', 2, 'available', 1)); END`,
    ),
    db.prepare(
      "INSERT INTO errs_item (id, a, b, n, email) VALUES ('i1', 'x', 'y', 1, 'Ada@example.com')",
    ),
  ]);
});

describe("SQLite's messages in the normal form", () => {
  it("a unique key: the table and the columns in the index's order", async () => {
    expect(await failureOf("INSERT INTO errs_item (id, n) VALUES ('i1', 1)")).toMatchObject({
      kind: "unique",
      table: "errs_item",
      columns: ["id"],
    });
    expect(
      await failureOf("INSERT INTO errs_item (id, a, b, n) VALUES ('i2', 'x', 'y', 1)"),
    ).toMatchObject({ kind: "unique", table: "errs_item", columns: ["a", "b"] });
    expect(
      await failureOf("INSERT INTO errs_item (id, n, email) VALUES ('i3', 1, 'ada@EXAMPLE.com')"),
    ).toMatchObject({ kind: "unique", table: "errs_item", columns: ["email"] });
  });

  it("a foreign key, a check by name or by expression, a not-null column", async () => {
    expect(await failureOf("INSERT INTO errs_child VALUES ('c1', 'nope')")).toMatchObject({
      kind: "foreign_key",
    });
    expect(await failureOf("INSERT INTO errs_item (id, n) VALUES ('i4', -1)")).toMatchObject({
      kind: "check",
      constraint: "errs_n_positive",
    });
    expect(
      await failureOf("INSERT INTO errs_item (id, n, state) VALUES ('i5', 1, 'gone')"),
    ).toMatchObject({ kind: "check", constraint: "state IN ('open', 'closed')" });
    expect(await failureOf("INSERT INTO errs_item (id) VALUES ('i6')")).toMatchObject({
      kind: "not_null",
      table: "errs_item",
      column: "n",
    });
  });

  it("a trigger's rule code, and the payload after it", async () => {
    const refused = await failureOf("INSERT INTO errs_item (id, n) VALUES ('refused', 1)");
    expect(refused).toMatchObject({ kind: "rule", code: "core_errs_refused", detail: "" });
    expect(refused.message).not.toMatch(/^D1_ERROR/);
    const payload = await failureOf("INSERT INTO errs_item (id, n) VALUES ('payload', 1)");
    expect(payload).toMatchObject({ kind: "rule", code: "core_capacity_refused" });
    expect(JSON.parse((payload as { detail: string }).detail)).toEqual({ asked: 2, available: 1 });
  });

  it("anything else is unknown", async () => {
    expect(await failureOf("SELECT * FROM errs_nowhere")).toMatchObject({ kind: "unknown" });
  });
});

describe("databaseFailure", () => {
  it("gives a DatabaseError's own failure, and reads a bare rule code (a message carried on)", () => {
    const failure = { kind: "rule", code: "core_x", detail: "", message: "core_x" } as const;
    expect(databaseFailure(new DatabaseError(failure))).toBe(failure);
    expect(ruleCode(new Error("core_order_stale"))).toBe("core_order_stale");
    expect(ruleCode(new Error("D1_ERROR: core_order_stale"))).toBe("core_order_stale");
    expect(ruleCode(new Error("UNIQUE constraint failed: core_x.y"))).toBeUndefined();
  });

  it("decodes a pg error by its SQLSTATE, never its message", () => {
    const pg = (code: string, fields: Record<string, string> = {}) =>
      Object.assign(new Error("words that say nothing"), { code, severity: "ERROR", ...fields });
    expect(databaseFailure(pg("23505", { table: "t", constraint: "t_a_key" }))).toMatchObject({
      kind: "unique",
      table: "t",
      constraint: "t_a_key",
      sqlState: "23505",
    });
    expect(databaseFailure(pg("40001")).kind).toBe("serialization");
    expect(databaseFailure(pg("40P01")).kind).toBe("serialization");
    expect(databaseFailure(pg("08006")).kind).toBe("connection");
    expect(databaseFailure(pg("57P01")).kind).toBe("connection");
    expect(databaseFailure(pg("22012")).kind).toBe("unknown");
  });
});

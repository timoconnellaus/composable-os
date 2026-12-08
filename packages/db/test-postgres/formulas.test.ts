// Formulas on both databases (stage 67 step 7): every formula here is compiled for SQLite and for
// Postgres (packages/sdk/src/formula/compile.ts) and run over the same rows on D1 and on the local
// Postgres, and the two answers compared row by row. What differs by design is listed in
// POSTGRES_DIFFERENCES, and checked here as a difference.
import { env } from "cloudflare:workers";
import {
  compileFormula,
  type FormulaEnvironment,
  POSTGRES_DIFFERENCES,
} from "@composable-os/sdk/formula";
import type { Pool, PoolClient } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { freshSchema, testPool } from "../testing/postgres.ts";

const fields: FormulaEnvironment = {
  fields: {
    name: { type: "text", sql: "t.name" },
    a: { type: "number", sql: "t.a" },
    b: { type: "number", sql: "t.b" },
    ok: { type: "boolean", sql: "t.ok" },
    d: { type: "date", sql: "t.d" },
    at: { type: "datetime", sql: "t.starts_at" },
    half: { expression: "a / 2" },
  },
};

/** The rows, as each database stores them (SQLite: booleans 0/1, times ISO-8601 text). */
const ROWS: [
  number,
  string | null,
  number | null,
  number | null,
  boolean | null,
  string | null,
  string | null,
][] = [
  [1, "Alpha", 10, 3, true, "2026-01-31", "2026-01-31T10:30:00.000Z"],
  [2, " beta ", 7.5, -2, false, "2024-02-29", "2024-02-29T23:59:59.000Z"],
  [3, null, null, 4, null, null, null],
  [4, "Gamma", 0.1, 0.2, true, "2026-12-31", "2026-03-01T00:00:00.000Z"],
  [5, "", -17, 5, false, "2025-03-31", "2025-08-31T12:00:00.000Z"],
  [6, "Zed's", 1000000.5, 0, true, "2025-01-29", "2025-01-30T23:00:00.000Z"],
  [7, "x", 2.5, 2.5, false, "2000-03-01", "1999-12-31T23:59:59.999Z"],
];

const FORMULAS = [
  "a + b",
  "a - b * 2",
  "a / b",
  "a % b",
  "-a % b",
  "half + 1",
  "round(a / 3, 2)",
  "round(a)",
  "round(-a)",
  "floor(a / b)",
  "ceil(a / b)",
  "abs(a - 100)",
  "min(a, b)",
  "max(a, b, 5)",
  "name & ' ' & a",
  "a + b & ''",
  "name & ' ' & (a / 4)",
  "'x' & (a * 1.1)",
  "concat(name, '-', b)",
  "length(name)",
  "lower(name)",
  "upper(name)",
  "trim(name)",
  "isBlank(name)",
  "coalesce(name, 'none')",
  "coalesce(a, b, 0)",
  "if(ok, a, b)",
  "if(a > b, 'more', 'less')",
  "a > b",
  "a = b and ok",
  "not ok or a >= 10",
  "name = 'Alpha'",
  "name < 'beta'",
  "dateAdd(d, 1, 'month')",
  "dateAdd(d, -1, 'month')",
  "dateAdd(d, 10, 'day')",
  "dateAdd(d, -2, 'week')",
  "dateAdd(d, 1, 'year')",
  "dateAdd(d, a, 'day')",
  "dateAdd(at, 1, 'month')",
  "dateAdd(at, 3, 'day')",
  "dateAdd(at, -1, 'year')",
  "dateDiff(d, at, 'day')",
  "dateDiff(at, d, 'day')",
  "dateDiff(d, dateAdd(d, 45, 'day'), 'week')",
  "dateDiff(d, dateAdd(d, 45, 'day'), 'month')",
  "dateDiff(at, d, 'month')",
  "dateDiff(at, d, 'year')",
  "d < at",
  "d = dateAdd(d, 0, 'day')",
  "if(ok, d, null)",
  "coalesce(d, dateAdd(d, 1, 'day'))",
  "name & ' ' & d",
  "'at ' & at",
];

type Value = string | number | boolean | null;

/** A value as compared: booleans as booleans, numbers to 12 significant digits, times as instants. */
function normal(type: string, value: unknown): Value {
  if (value === null || value === undefined) return null;
  switch (type) {
    case "boolean":
      return value === true || value === 1 || value === "1" || value === "t";
    case "number":
      return Number(Number(value).toPrecision(12));
    case "date":
      return value instanceof Date ? value.toISOString().slice(0, 10) : String(value).slice(0, 10);
    case "datetime": {
      if (value instanceof Date) return value.toISOString();
      const raw = String(value);
      // SQLite's date branch of a date-and-time (a listed difference) is the day's text.
      const text = raw.length === 10 ? `${raw}T00:00:00` : raw.replace(" ", "T");
      const zoned = /[zZ]|[+-]\d\d(:?\d\d)?$/.test(text.slice(10)) ? text : `${text}Z`;
      return new Date(zoned).toISOString();
    }
    default:
      return String(value);
  }
}

let pool: Pool;
let client: PoolClient;
let drop: () => Promise<void>;

beforeAll(async () => {
  pool = testPool(1);
  const made = await freshSchema(pool, "formulas");
  drop = made.drop;
  client = await pool.connect();
  await client.query(`SET search_path TO "${made.schema}"`);
  await client.query(
    'CREATE TABLE f (id integer PRIMARY KEY, name text COLLATE "C", a double precision, b double precision, ok boolean, d date, starts_at timestamptz)',
  );
  for (const row of ROWS) {
    await client.query("INSERT INTO f VALUES ($1, $2, $3, $4, $5, $6, $7)", row);
  }
  await env.DB.prepare("DROP TABLE IF EXISTS f").run();
  await env.DB.prepare(
    "CREATE TABLE f (id INTEGER PRIMARY KEY, name TEXT, a REAL, b REAL, ok INTEGER, d TEXT, starts_at TEXT)",
  ).run();
  await env.DB.batch(
    ROWS.map(([id, name, a, b, ok, d, at]) =>
      env.DB.prepare("INSERT INTO f VALUES (?, ?, ?, ?, ?, ?, ?)").bind(
        id,
        name,
        a,
        b,
        ok === null ? null : ok ? 1 : 0,
        d,
        at,
      ),
    ),
  );
});

afterAll(async () => {
  client?.release();
  await drop?.();
  await pool?.end();
});

async function both(expression: string) {
  const lite = compileFormula(expression, fields);
  const pg = compileFormula(expression, fields, undefined, { dialect: "postgres" });
  expect(pg.type).toBe(lite.type);
  const sqlite = await env.DB.prepare(`SELECT id, ${lite.sql} AS v FROM f t ORDER BY id`).all<{
    id: number;
    v: unknown;
  }>();
  const postgres = await client.query<{ id: number; v: unknown }>(
    `SELECT id, ${pg.sql} AS v FROM f t ORDER BY id`,
  );
  return {
    sqlite: sqlite.results.map((r) => normal(lite.type, r.v)),
    postgres: postgres.rows.map((r) => normal(pg.type, r.v)),
  };
}

describe("a formula gives the same answers on SQLite and on Postgres", () => {
  it.each(FORMULAS)("%s", async (expression) => {
    const { sqlite, postgres } = await both(expression);
    // The message shows both lists whole.
    expect(postgres, JSON.stringify({ sqlite, postgres })).toEqual(sqlite);
  });

  it("a number 15 digits do not hold is written shortest on Postgres, with 17 digits on SQLite (a listed difference)", async () => {
    expect(POSTGRES_DIFFERENCES[2]).toMatch(/17 digits/);
    const { sqlite, postgres } = await both("(b + 0.7) & ''");
    expect(sqlite[3]).toBe("0.89999999999999991");
    expect(postgres[3]).toBe("0.8999999999999999");
    expect(Number(postgres[3])).toBe(Number(sqlite[3]));
    // Every other row (15 digits enough, or a whole number) agrees.
    expect(postgres.filter((_, i) => i !== 3)).toEqual(sqlite.filter((_, i) => i !== 3));
  });

  it("a date branch beside a date-and-time is that day's midnight UTC on Postgres (a listed difference)", async () => {
    expect(POSTGRES_DIFFERENCES[0]).toMatch(/midnight UTC/);
    const { sqlite, postgres } = await both("if(ok, d, at)");
    // Row 1 takes the date: SQLite gives its text, Postgres the instant at its midnight UTC, the
    // same instant once read.
    expect(postgres[0]).toBe("2026-01-31T00:00:00.000Z");
    expect(sqlite[0]).toBe(postgres[0]);
    // A row that takes the date-and-time agrees.
    expect(postgres[1]).toEqual(sqlite[1]);
  });
});

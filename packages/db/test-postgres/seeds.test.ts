// The baseline's seed rows (packages/db/postgres/seeds.sql, made by the generator's seeds.ts): after
// the whole baseline is applied (tables, seeds, views, triggers), every table a freshly migrated
// SQLite database holds rows in holds the same rows on Postgres, compared in one normal form by
// the type map: a flag as a boolean, JSON as its value, an instant as its ISO string, and a value
// the migration took from the clock, or made at random, as what it is rather than what it was.
// The SQLite side is D1's, migrated here by the runner (migrate.ts) from the migration files.
import { env } from "cloudflare:workers";
import { CompiledQuery } from "kysely";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { CrmDb } from "../src/handle.ts";
import { applyMigrations } from "../src/migrate.ts";
import { createPostgresCrmDb } from "../src/postgres.ts";
import { freshSchema, testPool } from "../testing/postgres.ts";
import { baselineStatements, read } from "../testing/postgres-baseline.ts";

/** Tables with rows on SQLite that the seeds leave out, as seeds.ts's NOT_SEEDED says. */
const NOT_SEEDED = new Set(["sqlite_sequence", "core_meta"]);
/** SQLite's full-text tables and their shadow tables (search.sql replaces them). */
const FULL_TEXT = /^(core_search|core_published_text_fts)(_\w+)?$/;
/** A value made at random per database, by "table.column" and its row's key. */
const RANDOM = new Map([["core_settings.value", "text_number_salt"]]);

const types = new Map<string, string>(
  read("types.tsv")
    .split("\n")
    .filter((line) => line && !line.startsWith("#") && !line.startsWith("table\t"))
    .map((line) => {
      const [table = "", column = "", , type = ""] = line.split("\t");
      return [`${table}.${column}`, type];
    }),
);

const pool = testPool(2);
let db: CrmDb;
let drop: () => Promise<void>;
const started = Date.now() - 1000;

beforeAll(async () => {
  const fresh = await freshSchema(pool, "seeds");
  drop = fresh.drop;
  db = createPostgresCrmDb({ connection: pool, schema: fresh.schema });
  await db.batch(baselineStatements().map((statement) => CompiledQuery.raw(statement)));
  await applyMigrations(env.DB, env.TEST_MIGRATIONS);
});

afterAll(async () => {
  await drop?.();
});

const pgRows = async (query: string): Promise<Record<string, unknown>[]> =>
  (await db.query.executeQuery<Record<string, unknown>>(CompiledQuery.raw(query))).rows;

const sqliteRows = async (query: string): Promise<Record<string, unknown>[]> =>
  (await env.DB.prepare(query).all<Record<string, unknown>>()).results;

const recent = (value: unknown): boolean =>
  typeof value === "string" &&
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/.test(value) &&
  Date.parse(value) >= started &&
  Date.parse(value) <= Date.now() + 1000;

/** JSON with its keys sorted, an instant made just now as "<now>". */
function canonical(value: unknown): unknown {
  if (recent(value)) return "<now>";
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value)
        .sort(([a], [b]) => (a < b ? -1 : 1))
        .map(([k, v]) => [k, canonical(v)]),
    );
  return value;
}

/** One value in the normal form, from either side, by the column's mapped type. */
function normal(table: string, column: string, value: unknown, sqlite: boolean): unknown {
  if (value === null || value === undefined) return null;
  const type = types.get(`${table}.${column}`);
  switch (type) {
    case "boolean":
      return sqlite ? value === 1 : value;
    case "bigint":
    case "bigint identity":
    case "double precision":
      return Number(value);
    case "jsonb":
      return canonical(sqlite ? JSON.parse(String(value)) : value);
    case "timestamptz":
      return recent(value) ? "<now>" : new Date(String(value)).toISOString();
    default:
      return value;
  }
}

/** A table's rows in the normal form, sorted. */
function normalRows(table: string, rows: Record<string, unknown>[], sqlite: boolean): string[] {
  return rows
    .map((row) => {
      const out: Record<string, unknown> = {};
      for (const [column, value] of Object.entries(row)) {
        const random = RANDOM.get(`${table}.${column}`);
        out[column] =
          random && Object.values(row).includes(random)
            ? "<random>"
            : normal(table, column, value, sqlite);
      }
      return JSON.stringify(out);
    })
    .sort();
}

describe("the seed rows", () => {
  it("are on Postgres for every table SQLite's migrations leave rows in, and in no other", async () => {
    const names = await sqliteRows(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE '\\_cf\\_%' ESCAPE '\\' AND name <> 'd1_migrations' AND name <> 'core_migrations' ORDER BY name",
    );
    const sqliteSeeded: string[] = [];
    for (const { name } of names as { name: string }[]) {
      if (NOT_SEEDED.has(name) || FULL_TEXT.test(name)) continue;
      const [row] = await sqliteRows(`SELECT count(*) AS n FROM "${name}"`);
      if (Number(row?.n) > 0) sqliteSeeded.push(name);
    }
    const tables = await pgRows(
      "SELECT table_name AS name FROM information_schema.tables WHERE table_schema = current_schema() AND table_type = 'BASE TABLE' ORDER BY 1",
    );
    const pgSeeded: string[] = [];
    for (const { name } of tables as { name: string }[]) {
      const [row] = await pgRows(`SELECT count(*) AS n FROM "${name}"`);
      if (Number(row?.n) > 0) pgSeeded.push(name);
    }
    expect(sqliteSeeded.length).toBeGreaterThan(5);
    expect(pgSeeded).toEqual(sqliteSeeded);
  });

  it("hold the same rows as SQLite, in normal form", async () => {
    const seeded = [...read("seeds.sql").matchAll(/^INSERT INTO (\w+)/gm)].map(
      (m) => m[1] as string,
    );
    expect(seeded).toContain("core_agreement_rev");
    expect(seeded).toContain("core_document_counter");
    for (const table of seeded) {
      const want = normalRows(table, await sqliteRows(`SELECT * FROM "${table}"`), true);
      const got = normalRows(table, await pgRows(`SELECT * FROM "${table}"`), false);
      expect({ table, rows: got }).toEqual({ table, rows: want });
    }
  });

  it("give a random value per database: 32 hex digits for the texts' number salt", async () => {
    const [row] = await pgRows("SELECT value FROM core_settings WHERE key = 'text_number_salt'");
    expect(row?.value).toMatch(/^[0-9a-f]{32}$/);
  });

  it("leave an identity column's sequence after the seeded ids", async () => {
    const [row] = await pgRows(
      "SELECT nextval(pg_get_serial_sequence('core_agreement_rev', 'id')) AS n",
    );
    expect(Number(row?.n)).toBe(2);
  });

  it("are refused by no trigger: the triggers that refuse such inserts apply after them", async () => {
    // core_agreement_rev's row is one the ported triggers refuse to insert a second of.
    const [row] = await pgRows("SELECT rev FROM core_agreement_rev WHERE id = 1");
    expect(Number(row?.rev)).toBe(0);
  });
});

// The schema's catalogue on Postgres (catalogue.ts): what it answers, and that it answers by
// index from the schema's namespace, never by a scan of the catalogue tables every schema shares.
// A fleet's database holds hundreds of client schemas; a scan of pg_class or pg_constraint grew
// with every one of them (CI: 0.23 s, then 21 s as test schemas piled up).
import { type Kysely, sql } from "kysely";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type CatalogueKind, catalogue, tableColumns } from "../src/catalogue.ts";
import type { CrmDb } from "../src/handle.ts";
import { createPostgresCrmDb } from "../src/postgres.ts";
import { meterPostgres } from "../testing/database-meter.ts";
import { freshSchema, testPool } from "../testing/postgres.ts";

const pool = testPool(2);
let schema: string;
let db: CrmDb;
let drop: () => Promise<void>;

beforeAll(async () => {
  ({ schema, drop } = await freshSchema(pool, "catalogue"));
  db = createPostgresCrmDb({ connection: pool, schema });
  const q = db.query as unknown as Kysely<unknown>;
  await db.batch(
    [
      sql`CREATE TABLE person (id text PRIMARY KEY, email text UNIQUE, name text NOT NULL)`,
      sql`CREATE INDEX person_name_idx ON person (lower(name))`,
      sql`CREATE TABLE note (id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, person_id text REFERENCES person (id), body text)`,
      sql`CREATE INDEX note_person_idx ON note (person_id)`,
      sql`CREATE VIEW rec_person AS SELECT id, name FROM person`,
      sql`CREATE SEQUENCE loose_seq`,
    ].map((statement) => statement.compile(q)),
  );
});

afterAll(async () => {
  await drop();
});

/** The form catalogue.ts had: every relation of the database, filtered by the schema's name. */
const SCANNED = `
  SELECT c.relname AS name, c.relkind AS kind, coalesce(t.relname, c.relname) AS "table",
    CASE c.relkind
      WHEN 'v' THEN pg_catalog.pg_get_viewdef(c.oid, true)
      WHEN 'i' THEN CASE WHEN EXISTS (
        SELECT 1 FROM pg_catalog.pg_constraint k WHERE k.conindid = c.oid
      ) THEN NULL ELSE pg_catalog.pg_get_indexdef(c.oid) END
    END AS sql
  FROM pg_catalog.pg_class c
  JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
  LEFT JOIN pg_catalog.pg_index i ON i.indexrelid = c.oid
  LEFT JOIN pg_catalog.pg_class t ON t.oid = i.indrelid
  WHERE n.nspname = current_schema() AND c.relkind IN ('r', 'v', 'i')
  ORDER BY c.relname`;

/**
 * The plan's scans of whole shared catalogue tables, with sequential scans turned off: a sequential
 * scan, or an index scan with no condition (every entry of the index, so every schema's).
 */
async function seqScansOf(text: string, params: readonly unknown[]): Promise<string[]> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(`SET LOCAL search_path = "${schema}"`);
    // Off, the planner still takes a sequential scan where no index can answer the statement.
    await client.query("SET LOCAL enable_seqscan = off");
    const { rows } = await client.query(`EXPLAIN (FORMAT JSON) ${text}`, [...params]);
    await client.query("ROLLBACK");
    const found: string[] = [];
    const walk = (node: Record<string, unknown>) => {
      const type = node["Node Type"];
      const whole =
        type === "Seq Scan" ||
        ((type === "Index Scan" || type === "Index Only Scan") && !node["Index Cond"]);
      if (whole) found.push(String(node["Relation Name"]));
      for (const child of (node.Plans as Record<string, unknown>[] | undefined) ?? []) walk(child);
    };
    walk(
      (rows[0] as { "QUERY PLAN": { Plan: Record<string, unknown> }[] })["QUERY PLAN"][0]?.Plan ??
        {},
    );
    return found.filter((name) => name.startsWith("pg_"));
  } finally {
    client.release();
  }
}

describe("catalogue on Postgres", () => {
  it("names the schema's tables, views and indexes, as the scan of every schema did", async () => {
    const entries = await catalogue(db);
    const { rows } = await sql<{ name: string; kind: string; table: string; sql: string | null }>`
      ${sql.raw(SCANNED)}`.execute(db.query);
    expect(entries).toEqual(
      rows.map((row) => ({
        name: row.name,
        type: row.kind === "r" ? "table" : row.kind === "v" ? "view" : "index",
        table: row.table,
        sql: row.kind === "r" ? null : row.sql,
      })),
    );
    expect(entries.map((e) => [e.name, e.type, e.table])).toEqual([
      ["note", "table", "note"],
      ["note_person_idx", "index", "note"],
      ["note_pkey", "index", "note"],
      ["person", "table", "person"],
      ["person_email_key", "index", "person"],
      ["person_name_idx", "index", "person"],
      ["person_pkey", "index", "person"],
      ["rec_person", "view", "rec_person"],
    ]);
    // A key's or a unique's index has no definition of its own; a plain index has.
    expect(entries.find((e) => e.name === "person_pkey")?.sql).toBeNull();
    expect(entries.find((e) => e.name === "person_name_idx")?.sql).toMatch(/lower\(name\)/);
    for (const kinds of [["table"], ["view"], ["index"], ["table", "index"]] as CatalogueKind[][]) {
      expect(await catalogue(db, kinds)).toEqual(entries.filter((e) => kinds.includes(e.type)));
    }
    expect(await tableColumns(db, "note")).toEqual(["id", "person_id", "body"]);
    expect(await tableColumns(db, "missing")).toEqual([]);
  });

  it("reads the shared catalogue tables by index only, never a scan of every schema's rows", async () => {
    const meter = meterPostgres(pool, (connection) => createPostgresCrmDb({ connection, schema }));
    await catalogue(meter.db);
    await tableColumns(meter.db, "person");
    expect(meter.log).toHaveLength(2);
    for (const statement of meter.log) {
      expect(await seqScansOf(statement.sql, statement.params), statement.sql).toEqual([]);
    }
    // The old form could not be answered without one: the check sees a scan where there is one.
    expect(await seqScansOf(SCANNED, [])).toContain("pg_class");
  });
});

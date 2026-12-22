// The Postgres baseline (stage 67 step 3): the generated tables (packages/db/postgres/baseline.sql),
// the hand-ported views (views.sql) and triggers (triggers/*.sql) apply to a fresh schema in one
// batch, and the migrations after it (postgres/migrations/) after it; every table and column of the
// reviewed type map (types.tsv) is there with its mapped type
// and nothing else is, and the first ported triggers raise the SQLite rule codes, or store nothing
// where SQLite said RAISE(IGNORE). The rest of the triggers' tests are in triggers.test.ts.
import { CompiledQuery, type Kysely, sql } from "kysely";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { CrmDb } from "../src/handle.ts";
import { createPostgresCrmDb } from "../src/postgres.ts";
import { freshSchema, testPool } from "../testing/postgres.ts";
import { baselineStatements, migrationFiles, read } from "../testing/postgres-baseline.ts";

/** The map's Postgres types as information_schema names them. */
const DATA_TYPE: Record<string, string> = {
  boolean: "boolean",
  bigint: "bigint",
  "bigint identity": "bigint",
  "double precision": "double precision",
  text: "text",
  jsonb: "jsonb",
  json: "json",
  timestamptz: "timestamp with time zone",
  date: "date",
  time: "time without time zone",
  bytea: "bytea",
  tsvector: "tsvector",
  // pgvector's type (migration 1760).
  vector: "USER-DEFINED",
};

interface MapRow {
  table: string;
  column: string;
  type: string;
}

let map: MapRow[] = [
  ...read("types.tsv")
    .split("\n")
    .filter((line) => line && !line.startsWith("#") && !line.startsWith("table\t"))
    .map((line) => {
      const [table = "", column = "", , type = ""] = line.split("\t");
      return { table, column, type };
    }),
  // The columns search.sql adds by hand (step 6): no SQLite column is behind them.
  ...[...read("search.sql").matchAll(/^ALTER TABLE (\w+) ADD COLUMN (\w+) tsvector/gm)].map(
    ([, table = "", column = ""]) => ({ table, column, type: "tsvector" }),
  ),
];

const pool = testPool(2);
let db: CrmDb;
// The baseline's tables are not the SQLite types' (schema.ts) yet: the tests use raw SQL.
let q: Kysely<Record<string, Record<string, unknown>>>;
let drop: () => Promise<void>;

beforeAll(async () => {
  const fresh = await freshSchema(pool, "baseline");
  drop = fresh.drop;
  db = createPostgresCrmDb({ connection: pool, schema: fresh.schema });
  q = db.query as unknown as typeof q;
  await db.batch(baselineStatements().map((statement) => CompiledQuery.raw(statement)));
  // The migrations after the baseline, whose tables the type map holds too (stage 68 step 5 on).
  for (const migration of migrationFiles()) {
    await db.batch(migration.queries.map((statement) => CompiledQuery.raw(statement)));
  }
  // core_vectors is made only where the server has pgvector (migration 1760).
  const { rows } = await sql<{
    ok: boolean;
  }>`SELECT to_regtype('vector') IS NOT NULL AS ok`.execute(q);
  if (!rows[0]?.ok) map = map.filter((row) => row.table !== "core_vectors");
});

afterAll(async () => {
  await drop?.();
});

const raises = async (statements: CompiledQuery[], code: string) => {
  await expect(db.batch(statements)).rejects.toThrow(new RegExp(`\\b${code}\\b`));
};

describe("the generated tables", () => {
  it("has every column of the type map with its mapped type, and no other", async () => {
    expect(map.length).toBeGreaterThan(2500);
    const { rows } = await sql<{
      table_name: string;
      column_name: string;
      data_type: string;
      collation_name: string | null;
      is_identity: string;
    }>`SELECT table_name, column_name, data_type, collation_name, is_identity
      FROM information_schema.columns c WHERE table_schema = current_schema()
        AND EXISTS (SELECT 1 FROM information_schema.tables t WHERE t.table_schema = c.table_schema
          AND t.table_name = c.table_name AND t.table_type = 'BASE TABLE')`.execute(q);
    const found = new Map(rows.map((r) => [`${r.table_name}.${r.column_name}`, r]));
    const wrong: string[] = [];
    for (const row of map) {
      const key = `${row.table}.${row.column}`;
      const column = found.get(key);
      found.delete(key);
      if (!column) {
        wrong.push(`${key}: missing`);
        continue;
      }
      const want = DATA_TYPE[row.type];
      if (column.data_type !== want) wrong.push(`${key}: ${column.data_type}, not ${want}`);
      if (row.type === "text" && column.collation_name !== "C") {
        wrong.push(`${key}: collation ${column.collation_name}, not C`);
      }
      if ((row.type === "bigint identity") !== (column.is_identity === "YES")) {
        wrong.push(`${key}: identity ${column.is_identity}`);
      }
    }
    expect(wrong).toEqual([]);
    expect([...found.keys()]).toEqual([]);
  });

  it("has every table of the map", async () => {
    const { rows } = await sql<{ n: number }>`SELECT count(*) AS n FROM information_schema.tables
      WHERE table_schema = current_schema() AND table_type = 'BASE TABLE'`.execute(q);
    expect(rows[0]?.n).toBe(new Set(map.map((r) => r.table)).size);
  });
});

describe("the hand-ported triggers", () => {
  it("core_write_guard stores nothing when what was read is still there, and raises the codes when it moved", async () => {
    await db.batch([
      sql`INSERT INTO core_capacity (object_type, record_id, places, held, taken, updated_at)
        VALUES ('class', 'c1', 2, 1, 1, now())`.compile(q),
      sql`INSERT INTO core_write_guard (kind, object_type, record_id, expected) VALUES
        ('claimed', 'class', 'c1', 2), ('full', 'class', 'c1', 0), ('agreements', '', '', 0)`.compile(
        q,
      ),
    ]);
    const { rows } = await sql<{ n: number }>`SELECT count(*) AS n FROM core_write_guard`.execute(
      q,
    );
    expect(rows[0]?.n).toBe(0);
    const guard = (kind: string, expected: number) =>
      sql`INSERT INTO core_write_guard (kind, object_type, record_id, expected)
        VALUES (${kind}, 'class', 'c1', ${expected})`.compile(q);
    await raises([guard("claimed", 1)], "core_recurrence_stale");
    await raises([guard("series", 1)], "core_recurrence_stale");
    await raises([guard("claimant", 1)], "core_claim_live");
    await raises([guard("unmoved", 3)], "core_moved_meanwhile");
    await db.batch([sql`UPDATE core_capacity SET taken = 0 WHERE record_id = 'c1'`.compile(q)]);
    await raises([guard("full", 0)], "core_waitlist_not_full");
  });

  it("a guard that raises rolls back the batch's earlier statements", async () => {
    await raises(
      [
        sql`INSERT INTO core_staff_time (object_type, record_id, account_id, starts, ends)
          VALUES ('shift', 'kept-out', 'u9', 1, 2)`.compile(q),
        sql`INSERT INTO core_write_guard (kind, object_type, record_id, expected)
          VALUES ('claimed', 'class', 'none', 5)`.compile(q),
      ],
      "core_recurrence_stale",
    );
    const { rows } = await sql<{ n: number }>`SELECT count(*) AS n FROM core_staff_time
      WHERE record_id = 'kept-out'`.execute(q);
    expect(rows[0]?.n).toBe(0);
  });

  it("the staffed time claim refuses one person on two overlapping records", async () => {
    const claim = (record: string, starts: number, ends: number) =>
      sql`INSERT INTO core_staff_time (object_type, record_id, account_id, starts, ends)
        VALUES ('shift', ${record}, 'u1', ${starts}, ${ends})`.compile(q);
    await db.batch([claim("s1", 100, 200), claim("s2", 200, 300)]);
    await raises([claim("s3", 150, 250)], "core_staff_double_booked");
    await raises(
      [sql`UPDATE core_staff_time SET ends = 250 WHERE record_id = 's1'`.compile(q)],
      "core_staff_double_booked",
    );
    // Moving a claim within its own time is not a clash with itself.
    await db.batch([
      sql`UPDATE core_staff_time SET starts = 120 WHERE record_id = 's1'`.compile(q),
    ]);
  });

  it("an ordinary rule raises its code only when its WHEN holds", async () => {
    await db.batch([
      sql`INSERT INTO core_agreement_document (id, kind, draft_title, draft_updated_at,
          draft_updated_by, created_at, created_by)
        VALUES ('d1', 'terms', 'Terms', now(), 'u1', now(), 'u1')`.compile(q),
      sql`UPDATE core_agreement_document SET draft_rev = 1 WHERE id = 'd1'`.compile(q),
    ]);
    await raises(
      [sql`UPDATE core_agreement_document SET draft_rev = 3 WHERE id = 'd1'`.compile(q)],
      "core_agreement_draft_changed",
    );
    // A change to the draft that moves its revision one step is allowed.
    await db.batch([
      sql`UPDATE core_agreement_document SET draft_title = 'T', draft_rev = draft_rev + 1
        WHERE id = 'd1'`.compile(q),
    ]);
  });
});

// The baseline's seed rows (stage 67 step 3, its last part): the rows a freshly migrated, empty
// SQLite database holds, which the SQLite migrations INSERT (the agreements' revision row, the
// document counters' series, the starter journeys, the note kinds, the default settings …),
// written in the type map's Postgres types to packages/db/postgres/seeds.sql. The file applies
// after baseline.sql and before views.sql and the triggers, so no ported trigger
// refuses a seed (packages/db/postgres/README.md). Called by generate.ts, which --check covers.
//
// Every row is copied as SQLite holds it, but for what cannot be: a value the migration made from
// the clock, and a value no two databases share. The generator migrates SQLite twice to find
// them. An instant made at migration time (later than the run's start) becomes now(), in an
// instant column or as an instant held in JSON. Every other value that differs between the two
// databases must have a decision in DECISIONS, or the run fails; so must an instant made at
// migration time anywhere else.
import type { DatabaseSync } from "node:sqlite";
import type { PgType } from "./infer.ts";
import type { TableDef } from "./sql.ts";
import { ident } from "./translate.ts";

/** Tables with rows on SQLite that are not seeded, and why. */
export const NOT_SEEDED: Record<string, string> = {
  sqlite_sequence: "SQLite's own AUTOINCREMENT counters; an identity column keeps its own sequence",
  core_meta:
    "its one row is schema_version, which the migration runner writes after applying (migrate.ts); a fresh SQLite database holds the last-applied file's number, not the version",
};

/** A value a person decided, as a Postgres expression, by "table.column" and the row's key. */
interface Decision {
  table: string;
  column: string;
  /** The row's primary key values, joined by a tab. */
  key: string;
  sql: string;
  why: string;
}

export const DECISIONS: Decision[] = [
  {
    table: "core_settings",
    column: "value",
    key: "text_number_salt",
    // 0911 writes json_quote(lower(hex(randomblob(16)))): 32 random hex digits per database.
    // Postgres has no randomblob without pgcrypto; gen_random_uuid() is built in (13+) and
    // cryptographically random, and two of them hashed give 32 hex digits of the same shape.
    sql: "to_jsonb(left(encode(sha256(convert_to(gen_random_uuid()::text || gen_random_uuid()::text, 'UTF8')), 'hex'), 32))",
    why: "random per database (0911's randomblob)",
  },
];

/** An instant as the migrations write it (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')), in Postgres. */
const NOW_TEXT = "to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD\"T\"HH24:MI:SS.MS\"Z\"')";

const ISO_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;

type Row = Record<string, unknown>;

/** The primary key's columns, or none (rowid order). */
function keyColumns(table: TableDef): string[] {
  const primary = table.constraints.find((c) => c.kind === "primary");
  if (primary) return primary.columns;
  return table.columns.filter((c) => c.primaryKey).map((c) => c.name);
}

function rowsOf(db: DatabaseSync, table: TableDef): Row[] {
  const key = keyColumns(table);
  const order = key.length ? key.map((c) => `"${c}"`).join(", ") : "rowid";
  return db.prepare(`SELECT * FROM "${table.name}" ORDER BY ${order}`).all() as Row[];
}

function quote(text: string): string {
  if (text.includes("$$"))
    throw new Error(
      `seeds: a value holds $$, which the file's splitter reads: ${text.slice(0, 80)}`,
    );
  if (!/[\n\r]/.test(text)) return `'${text.replace(/'/g, "''")}'`;
  // One line per row: a line break is written as an escape string's \n.
  return `E'${text.replace(/\\/g, "\\\\").replace(/'/g, "\\'").replace(/\n/g, "\\n").replace(/\r/g, "\\r")}'`;
}

export interface SeedsInput {
  /** Two SQLite databases migrated one after the other, the first from `started` on. */
  first: DatabaseSync;
  second: DatabaseSync;
  started: Date;
  tables: TableDef[];
  typeOf: (table: string, column: string) => PgType;
}

export interface Seeds {
  sql: string;
  /** Table, rows, for the report. */
  counts: [string, number][];
  problems: string[];
}

export function seedsSql(input: SeedsInput): Seeds {
  const { first, second, started, tables, typeOf } = input;
  const problems: string[] = [];
  const counts: [string, number][] = [];
  const blocks: string[] = [];
  const madeNow = (value: unknown) =>
    typeof value === "string" && ISO_INSTANT.test(value) && Date.parse(value) >= started.getTime();
  const decisions = new Map(DECISIONS.map((d) => [`${d.table}.${d.column}\t${d.key}`, d]));
  const used = new Set<Decision>();
  for (const table of tables) {
    if (table.name in NOT_SEEDED) continue;
    const rows = rowsOf(first, table);
    if (!rows.length) continue;
    const others = rowsOf(second, table);
    const key = keyColumns(table);
    const columns = table.columns.map((c) => c.name);
    if (others.length !== rows.length) {
      problems.push(
        `${table.name}: ${rows.length} rows in one migrated database, ${others.length} in another`,
      );
      continue;
    }
    const lines = rows.map((row, n) => {
      const rowKey = key.map((c) => String(row[c])).join("\t");
      const values = columns.map((column) => {
        const value = row[column];
        const type = typeOf(table.name, column);
        const where = `${table.name}.${column} (${key.length ? rowKey : `row ${n + 1}`})`;
        const decision = decisions.get(`${table.name}.${column}\t${rowKey}`);
        if (decision) {
          used.add(decision);
          return decision.sql;
        }
        const same = JSON.stringify(value) === JSON.stringify(others[n]?.[column]);
        if (value === null) {
          if (!same) problems.push(`${where}: NULL in one database only`);
          return "NULL";
        }
        if (type === "timestamptz" && madeNow(value)) return "now()";
        if (type === "jsonb" && typeof value === "string" && madeNow(JSON.parse(value)))
          return `to_jsonb(${NOW_TEXT})`;
        if (madeNow(value))
          problems.push(`${where}: an instant made by the migration, in a ${type} column`);
        else if (!same)
          problems.push(
            `${where}: differs between two migrated databases; give it a decision in seeds.ts`,
          );
        switch (type) {
          case "boolean":
            if (value !== 0 && value !== 1)
              problems.push(`${where}: ${String(value)} is not 0 or 1`);
            return value === 1 ? "true" : "false";
          case "bigint":
          case "bigint identity":
          case "double precision":
            if (typeof value !== "number")
              problems.push(`${where}: ${String(value)} is not a number`);
            return String(value);
          case "jsonb":
            // Compact, on one line: jsonb keeps the value, not the spacing.
            return quote(JSON.stringify(JSON.parse(String(value))));
          case "json":
            // As the migration wrote it: json keeps the text.
            return quote(String(value));
          case "bytea":
            problems.push(`${where}: a blob, which seeds.ts has no rule for`);
            return "NULL";
          default:
            if (typeof value !== "string") problems.push(`${where}: ${String(value)} is not text`);
            return quote(String(value));
        }
      });
      return `  (${values.join(", ")})`;
    });
    counts.push([table.name, rows.length]);
    const block = [
      `-- ${table.name}: ${rows.length} row${rows.length === 1 ? "" : "s"}`,
      `INSERT INTO ${ident(table.name)} (${columns.map(ident).join(", ")}) VALUES`,
      `${lines.join(",\n")};`,
    ];
    // An identity column's sequence starts after the seeded ids.
    for (const column of columns.filter((c) => typeOf(table.name, c) === "bigint identity")) {
      block.push(
        `SELECT setval(pg_get_serial_sequence('${table.name}', '${column}'), (SELECT max(${ident(column)}) FROM ${ident(table.name)}));`,
      );
    }
    blocks.push(block.join("\n"));
  }
  for (const decision of DECISIONS)
    if (!used.has(decision))
      problems.push(
        `seeds.ts: the decision for ${decision.table}.${decision.column} (${decision.key}) matches no row`,
      );
  return { sql: blocks.join("\n\n"), counts, problems };
}

// The schema's own catalogue (stage 67 step 5): the tables, views and indexes of the database a
// handle reaches, in place of SQLite's `sqlite_master`. On Postgres it is the client's schema only
// (`current_schema()`, the first on the unit's path), never another client's or the catalogue's.
// The one place core reads what the schema holds; at the switch the SQLite form goes.
import { type Kysely, sql } from "kysely";
import type { CrmDb } from "./handle.ts";
import { onPostgres } from "./overlap.ts";

// biome-ignore lint/suspicious/noExplicitAny: any Kysely, of core's tables or of none.
type AnyKysely = Kysely<any>;

export type CatalogueKind = "table" | "view" | "index";

/** One object of the schema, as `sqlite_master` names it. */
export interface CatalogueEntry {
  name: string;
  type: CatalogueKind;
  /** The table an index is on; a table's or a view's own name. */
  table: string;
  /**
   * Its definition: a view's query, an index's `CREATE INDEX`. Null for an index the database
   * made for a key or a unique constraint (SQLite's `sqlite_autoindex_*`, a Postgres
   * constraint's index), and for a table.
   */
  sql: string | null;
}

/**
 * The tables, views and indexes of the schema, of the kinds asked (all by default), by name. A
 * Postgres view's definition is `pg_get_viewdef`'s, not the text it was made with.
 */
export async function catalogue(
  db: CrmDb | AnyKysely,
  kinds: readonly CatalogueKind[] = ["table", "view", "index"],
): Promise<CatalogueEntry[]> {
  const kysely = "batch" in db ? db.query : db;
  if (kinds.length === 0) return [];
  if (onPostgres(kysely)) {
    const relkinds = kinds.map((kind) => (kind === "table" ? "r" : kind === "view" ? "v" : "i"));
    const { rows } = await sql<{ name: string; kind: string; table: string; sql: string | null }>`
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
      WHERE n.nspname = current_schema() AND c.relkind::text IN (${sql.join(relkinds)})
      ORDER BY c.relname
    `.execute(kysely);
    return rows.map((row) => ({
      name: row.name,
      type: row.kind === "r" ? "table" : row.kind === "v" ? "view" : "index",
      table: row.table,
      sql: row.kind === "r" ? null : row.sql,
    }));
  }
  const { rows } = await sql<{
    name: string;
    type: CatalogueKind;
    tbl_name: string;
    sql: string | null;
  }>`
    SELECT name, type, tbl_name, sql FROM sqlite_master
    WHERE type IN (${sql.join(kinds)}) AND substr(name, 1, 7) <> 'sqlite_'
      AND substr(name, 1, 4) <> '_cf_'
  `.execute(kysely);
  // Ordered here, not by SQLite: a sort there reads sqlite_master's rows a second time (D1's
  // rows_read, which the cost tests hold to one scan).
  return rows
    .map((row) => ({
      name: row.name,
      type: row.type,
      table: row.tbl_name,
      sql: row.type === "table" ? null : row.sql,
    }))
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}

/** The columns of `table` in the schema, in their order; none when there is no such table. */
export async function tableColumns(db: CrmDb | AnyKysely, table: string): Promise<string[]> {
  const kysely = "batch" in db ? db.query : db;
  if (onPostgres(kysely)) {
    const { rows } = await sql<{ name: string }>`
      SELECT a.attname AS name
      FROM pg_catalog.pg_attribute a
      JOIN pg_catalog.pg_class c ON c.oid = a.attrelid
      JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = current_schema() AND c.relname = ${table}
        AND a.attnum > 0 AND NOT a.attisdropped
      ORDER BY a.attnum
    `.execute(kysely);
    return rows.map((row) => row.name);
  }
  const { rows } = await sql<{
    name: string;
  }>`SELECT name FROM pragma_table_info(${table})`.execute(kysely);
  return rows.map((row) => row.name);
}

// The schema's own catalogue (stage 67 step 5): the tables, views and indexes of the database a
// handle reaches, in place of SQLite's `sqlite_master`. On Postgres it is the client's schema only
// (`current_schema()`, the first on the unit's path), never another client's or the catalogue's.
// The one place core reads what the schema holds; at the switch the SQLite form goes.
//
// On Postgres every read goes by index from the schema's namespace oid, never by a scan of
// `pg_class` or `pg_constraint`, which hold every schema's objects: a fleet's database holds
// hundreds of client schemas of about 1,000 relations each, and a scan's cost grew with all of them
// (CI measured 0.23 s, then 21 s as the test schemas piled up). `pg_class` has no index on its
// namespace, so a schema's tables and views are found through `pg_depend` (each records its
// namespace, indexed by the referenced object), an index through its table (`pg_index.indrelid`),
// and a constraint's index through its table (`pg_constraint.conrelid`). Measured on the local
// container (48 schemas, 60,000 relations): 140 ms to 65 ms for a schema of 1,056 relations, and
// no sequential scan left in the plan (the rest is `pg_get_viewdef` and `pg_get_indexdef`).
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
    // The schema's tables and views by its namespace oid through pg_depend; its indexes through
    // their tables (the top of this file says why).
    const { rows } = await sql<{ name: string; kind: string; table: string; sql: string | null }>`
      WITH ns AS (SELECT to_regnamespace(current_schema())::oid AS oid),
      rel AS (
        SELECT c.oid, c.relname, c.relkind
        FROM ns
        JOIN pg_catalog.pg_depend d
          ON d.refclassid = 'pg_catalog.pg_namespace'::regclass AND d.refobjid = ns.oid
          AND d.refobjsubid = 0 AND d.classid = 'pg_catalog.pg_class'::regclass
        JOIN pg_catalog.pg_class c ON c.oid = d.objid AND c.relnamespace = ns.oid
        WHERE c.relkind IN ('r', 'v')
      )
      SELECT r.relname AS name, r.relkind AS kind, r.relname AS "table",
        CASE r.relkind WHEN 'v' THEN pg_catalog.pg_get_viewdef(r.oid, true) END AS sql
      FROM rel r
      WHERE r.relkind::text IN (${sql.join(relkinds)})
      UNION ALL
      SELECT x.relname, x.relkind, t.relname,
        CASE WHEN EXISTS (
          SELECT 1 FROM pg_catalog.pg_constraint k WHERE k.conrelid = t.oid AND k.conindid = x.oid
        ) THEN NULL ELSE pg_catalog.pg_get_indexdef(x.oid) END
      FROM rel t
      JOIN pg_catalog.pg_index i ON i.indrelid = t.oid
      JOIN pg_catalog.pg_class x ON x.oid = i.indexrelid
      WHERE t.relkind = 'r' AND 'i' IN (${sql.join(relkinds)})
      ORDER BY 1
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
      WHERE c.relnamespace = to_regnamespace(current_schema())::oid AND c.relname = ${table}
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

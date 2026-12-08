// SQLite's REPLACE statement shapes, which a guard's test runs against its table, and the shapes
// that stand for them on Postgres (stage 67 step 9), so the case runs on both. Postgres has no
// INSERT OR REPLACE or UPDATE OR REPLACE. SQLite's REPLACE deletes the row in the way, past the
// update triggers, and inserts another; Postgres's nearest is an upsert, whose conflict on the key
// is an update of every column the guards see. UPDATE OR REPLACE is a plain UPDATE there. At the
// switch (step 14) the SQLite arms go.
import { tableColumns } from "@composable-os/db";
import { dialect } from "./database.ts";
import { db } from "./helpers.ts";

/**
 * `INSERT OR REPLACE INTO <table> (<columns>) <source>` on D1; on Postgres the upsert of every
 * column on `key` (the key itself when it is every column). `source` is `VALUES (…)` or a
 * `SELECT`.
 */
export function insertOrReplace(
  table: string,
  columns: readonly string[],
  key: readonly string[],
  source: string,
): string {
  if (dialect === "d1") return `INSERT OR REPLACE INTO ${table} (${columns.join(", ")}) ${source}`;
  const rest = columns.filter((c) => !key.includes(c));
  const set = (rest.length ? rest : key).map((c) => `${c} = excluded.${c}`).join(", ");
  return `INSERT INTO ${table} (${columns.join(", ")}) ${source} ON CONFLICT (${key.join(", ")}) DO UPDATE SET ${set}`;
}

/** `UPDATE OR REPLACE <rest>` on D1; on Postgres `UPDATE <rest>`. */
export function updateOrReplace(rest: string): string {
  return dialect === "d1" ? `UPDATE OR REPLACE ${rest}` : `UPDATE ${rest}`;
}

/**
 * A row replaced by itself: `INSERT OR REPLACE INTO <table> SELECT * FROM <table> WHERE <where>` on
 * D1; on Postgres the upsert of its every column on `key`.
 */
export async function replaceItself(
  table: string,
  key: readonly string[],
  where: string,
): Promise<string> {
  if (dialect === "d1")
    return `INSERT OR REPLACE INTO ${table} SELECT * FROM ${table} WHERE ${where}`;
  const columns = await tableColumns(db, table);
  const source = `SELECT ${columns.join(", ")} FROM ${table} WHERE ${where}`;
  return insertOrReplace(table, columns, key, source);
}

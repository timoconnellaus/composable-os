// The upserts a guard's test runs against its table (stage 67 step 9): a conflict on the key is an
// update of every column the guards see, which is what a replace of a row comes to on Postgres.
import { tableColumns } from "@composable-os/db";
import { db } from "./helpers.ts";

/**
 * `INSERT INTO <table> (<columns>) <source>`, upserting every column on `key` (the key itself when
 * it is every column). `source` is `VALUES (…)` or a `SELECT`.
 */
export function upsertSql(
  table: string,
  columns: readonly string[],
  key: readonly string[],
  source: string,
): string {
  const rest = columns.filter((c) => !key.includes(c));
  const set = (rest.length ? rest : key).map((c) => `${c} = excluded.${c}`).join(", ");
  return `INSERT INTO ${table} (${columns.join(", ")}) ${source} ON CONFLICT (${key.join(", ")}) DO UPDATE SET ${set}`;
}

/** A row upserted over itself: every column of the rows `where` picks, on `key`. */
export async function upsertItself(
  table: string,
  key: readonly string[],
  where: string,
): Promise<string> {
  const columns = await tableColumns(db, table);
  const source = `SELECT ${columns.join(", ")} FROM ${table} WHERE ${where}`;
  return upsertSql(table, columns, key, source);
}

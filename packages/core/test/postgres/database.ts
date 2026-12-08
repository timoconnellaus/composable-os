// test/database.ts for the Postgres run (stage 67 step 4, vitest.postgres.config.ts): the same
// exports over the test file's schema on the Postgres handle. `rawSql` takes the SQL a test wrote
// for D1, with `?` and `?NNN` placeholders, and numbers them `$1…` for Postgres; the SQL itself is
// not translated (stage 67 step 5 and the baseline make it run).
import { numberPlaceholders } from "@composable-os/db";
import { CompiledQuery } from "kysely";
import type { RawSql, RawStatement } from "../raw-sql.ts";
import { db } from "./schema.ts";

export type { RawSql, RawStatement } from "../raw-sql.ts";
/** `sql` with SQLite's `?` and `?NNN` placeholders written as Postgres's `$N`. */
export { db, numberPlaceholders };

function compile({ sql, params }: RawStatement): CompiledQuery {
  return CompiledQuery.raw(numberPlaceholders(sql), [...params]);
}

export const rawSql: RawSql = {
  statement: (sql, ...params) => ({ sql, params }),
  async run(sql: string | RawStatement, ...params: unknown[]) {
    const statement = typeof sql === "string" ? { sql, params } : sql;
    const result = await db.query.executeQuery(compile(statement));
    return { changes: Number(result.numAffectedRows ?? 0n) };
  },
  async first<T>(sql: string, ...params: unknown[]) {
    const { rows } = await db.query.executeQuery<T>(compile({ sql, params }));
    return rows[0] ?? null;
  },
  async all<T>(sql: string, ...params: unknown[]) {
    const { rows } = await db.query.executeQuery<T>(compile({ sql, params }));
    return [...rows];
  },
  async batch(statements) {
    if (statements.length === 0) return;
    await db.batch(statements.map(compile));
  },
};

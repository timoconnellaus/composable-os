// An app's test/database.ts for its Postgres run (stage 67 step 10, as packages/core's
// test/postgres/database.ts): the same exports over the test file's schema, which is `env.DB` in that
// run (postgres-env-db.ts). `rawSql` takes the SQL a test wrote for D1, with `?` and `?NNN`
// placeholders, and numbers them `$1…`; the SQL itself is not translated.
import { CompiledQuery } from "kysely";
import { numberPlaceholders } from "../src/overlap.ts";
import { createPostgresCrmDb } from "../src/postgres.ts";
import { type DatabaseMeter, meterPostgres } from "./database-meter.ts";
import { connection, db, schema } from "./postgres-schema.ts";
import type { RawSql, RawStatement } from "./raw-sql.ts";

export type { DatabaseMeter } from "./database-meter.ts";
export type { RawSql, RawStatement } from "./raw-sql.ts";
export { db };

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

/** A handle over the file's schema that counts statements and round trips (database-meter.ts). */
export function meterDatabase(): DatabaseMeter {
  return meterPostgres(connection, (metered) =>
    createPostgresCrmDb({ connection: metered, schema }),
  );
}

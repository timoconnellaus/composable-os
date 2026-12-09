// An app's test/database.ts for its Postgres run (stage 67 step 10, as packages/core's
// test/postgres/database.ts): the same exports over the test file's schema, which is `env.DB` in that
// run (postgres-env-db.ts). `rawSql` takes the SQL a test wrote for D1, with `?` and `?NNN`
// placeholders, and numbers them `$1…`; the SQL itself is not translated.
import { CompiledQuery } from "kysely";
import { createPostgresCrmDb } from "../src/postgres.ts";
import { numberPlaceholders } from "../src/postgres-forms.ts";
import { type DatabaseMeter, meterPostgres } from "./database-meter.ts";
import { connection, db, fileMeter, schema } from "./postgres-schema.ts";
import type { RawSql, RawStatement } from "./raw-sql.ts";

export type { DatabaseMeter, MeteredStatement } from "./database-meter.ts";
export type { RawSql, RawStatement } from "./raw-sql.ts";
export { db };

/** Which run this is. */
export const dialect = "postgres" as "d1" | "postgres";

/**
 * The statements `call` runs through the file's handle (`env.DB` and every handle made from it),
 * with the values bound to each, as the D1 run's lists what `env.DB` prepares meanwhile.
 */
export async function statementsDuring(
  call: () => Promise<unknown>,
): Promise<{ sql: string; params: readonly unknown[] }[]> {
  fileMeter.reset();
  await call();
  return fileMeter.log.map(({ sql, params }) => ({ sql, params }));
}

/**
 * A handle over the file's schema that counts the statements and round trips a call costs
 * (database-meter.ts), as the D1 run's over `env.DB`.
 */
export function meterDatabase(): DatabaseMeter {
  return meterPostgres(connection, (metered) =>
    createPostgresCrmDb({ connection: metered, schema }),
  );
}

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

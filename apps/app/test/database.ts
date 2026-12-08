// The test run's database (stage 67 step 10, as packages/core/test/database.ts): the handle the
// code under test is given, and `rawSql`, raw SQL for a test's fixtures and checks. This file is
// the D1 run's (vitest.config.ts): both are over `env.DB`. The Postgres run
// (vitest.postgres.config.ts) swaps it for @composable-os/db/testing/postgres-database, which has the
// same exports over the test file's schema, and puts that schema's handle where `env.DB` was.
// scripts/postgres-fixtures-codemod.mjs moves tests written with `env.DB.prepare(…)` onto `rawSql`.
import { env } from "cloudflare:workers";
import { createCrmDb } from "@composable-os/db";
import { type DatabaseMeter, meterD1 } from "@composable-os/db/testing/database-meter";
import type { RawSql, RawStatement } from "@composable-os/db/testing/raw-sql";

export type { DatabaseMeter } from "@composable-os/db/testing/database-meter";
export type { RawSql, RawStatement } from "@composable-os/db/testing/raw-sql";

/** The handle the code under test is given. */
export const db = createCrmDb(env.DB);

function prepare({ sql, params }: RawStatement): D1PreparedStatement {
  const statement = env.DB.prepare(sql);
  return params.length > 0 ? statement.bind(...params) : statement;
}

/** Raw SQL against cos-app's test database, with `?` placeholders. */
export const rawSql: RawSql = {
  statement: (sql, ...params) => ({ sql, params }),
  async run(sql: string | RawStatement, ...params: unknown[]) {
    const statement = typeof sql === "string" ? { sql, params } : sql;
    const { meta } = await prepare(statement).run();
    return { changes: meta.changes };
  },
  first<T>(sql: string, ...params: unknown[]) {
    return prepare({ sql, params }).first<T>();
  },
  async all<T>(sql: string, ...params: unknown[]) {
    const { results } = await prepare({ sql, params }).all<T>();
    return results;
  },
  async batch(statements) {
    if (statements.length === 0) return;
    await env.DB.batch(statements.map(prepare));
  },
};

/** A handle over `env.DB` that counts statements and round trips (the Postgres run's: its schema). */
export function meterDatabase(): DatabaseMeter {
  return meterD1(env.DB, createCrmDb);
}

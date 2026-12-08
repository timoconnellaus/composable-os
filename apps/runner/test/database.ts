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

export type { DatabaseMeter, MeteredStatement } from "@composable-os/db/testing/database-meter";
export type { RawSql, RawStatement } from "@composable-os/db/testing/raw-sql";

/** Which run this is. */
export const dialect = "d1" as "d1" | "postgres";

/** The handle the code under test is given. */
export const db = createCrmDb(env.DB);

/**
 * The statements `call` prepares through `env.DB` (every handle over it), with the values bound
 * to each; the Postgres run's (postgres-database.ts) counts its handle's the same.
 */
export async function statementsDuring(
  call: () => Promise<unknown>,
): Promise<{ sql: string; params: readonly unknown[] }[]> {
  const d1 = env.DB;
  const prepare = d1.prepare;
  const log: { sql: string; params: readonly unknown[] }[] = [];
  d1.prepare = (sql: string) => {
    const entry: { sql: string; params: readonly unknown[] } = { sql, params: [] };
    log.push(entry);
    const statement = prepare.call(d1, sql);
    const bind = statement.bind;
    statement.bind = (...values: unknown[]) => {
      entry.params = values;
      return bind.apply(statement, values);
    };
    return statement;
  };
  try {
    await call();
    return log;
  } finally {
    d1.prepare = prepare;
  }
}

/** A handle over `env.DB` that counts the statements and round trips a call costs. */
export function meterDatabase(): DatabaseMeter {
  return meterD1(env.DB, createCrmDb);
}

function prepare({ sql, params }: RawStatement): D1PreparedStatement {
  const statement = env.DB.prepare(sql);
  return params.length > 0 ? statement.bind(...params) : statement;
}

/** Raw SQL against cos-runner's test database, with `?` placeholders. */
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

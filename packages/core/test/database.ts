// The test run's database (stage 67 step 4): the handle the code under test is given, and `rawSql`,
// raw SQL for a test's fixtures and checks. This file is the D1 run's (vitest.config.ts): both are
// over `env.DB`. The Postgres run (vitest.postgres.config.ts) swaps it for test/postgres/database.ts,
// which has the same exports over the test file's schema. A test reaches the database only through
// here, so it runs on whichever handle the run has. scripts/postgres-fixtures-codemod.mjs moves
// tests written with `env.DB.prepare(…)` onto `rawSql`.
import { env } from "cloudflare:workers";
import { createCrmDb } from "@composable-os/db";
import type { RawSql, RawStatement } from "./raw-sql.ts";

export type { RawSql, RawStatement } from "./raw-sql.ts";

/** The handle the code under test is given. */
export const db = createCrmDb(env.DB);

function prepare({ sql, params }: RawStatement): D1PreparedStatement {
  const statement = env.DB.prepare(sql);
  return params.length > 0 ? statement.bind(...params) : statement;
}

/** Raw SQL against the test run's database, with `?` placeholders. */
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

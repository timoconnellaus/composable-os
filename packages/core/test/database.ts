// The test run's database (stage 67 step 4): the handle the code under test is given, and `rawSql`,
// raw SQL for a test's fixtures and checks. This file is the D1 run's (vitest.config.ts): both are
// over `env.DB`. The Postgres run (vitest.postgres.config.ts) swaps it for test/postgres/database.ts,
// which has the same exports over the test file's schema. A test reaches the database only through
// here, so it runs on whichever handle the run has. scripts/postgres-fixtures-codemod.mjs moves
// tests written with `env.DB.prepare(…)` onto `rawSql`.
//
// Also, the same on both runs (stage 67 step 5): `meterDatabase()`, a handle that counts the
// statements and round trips a call costs (./database-meter.ts), and `secondDatabase(name)`, a
// second client's database (./second-database.ts).
import { env } from "cloudflare:workers";
import { applyMigrations, createCrmDb, databaseOf, type Migration } from "@composable-os/db";
import { fillCopy } from "@composable-os/db/client-draft";
import { emptyDatabase } from "@composable-os/db/sql-export";
import { type DatabaseMeter, meterD1 } from "./database-meter.ts";
import type { RawSql, RawStatement } from "./raw-sql.ts";
import type {
  SecondDatabase,
  SecondDatabaseName,
  SecondDatabaseOptions,
} from "./second-database.ts";

export type { DatabaseMeter, MeteredStatement } from "./database-meter.ts";
export type { RawSql, RawStatement } from "./raw-sql.ts";
export type { SecondDatabase, SecondDatabaseName } from "./second-database.ts";

/** Which run this is: `"d1"` here, `"postgres"` in test/postgres/database.ts. */
export const dialect = "d1" as "d1" | "postgres";

/** The handle the code under test is given. */
export const db = createCrmDb(env.DB);

/** Raw SQL against a D1 database, with `?` placeholders. */
function rawSqlOver(binding: D1Database): RawSql {
  function prepare({ sql, params }: RawStatement): D1PreparedStatement {
    const statement = binding.prepare(sql);
    return params.length > 0 ? statement.bind(...params) : statement;
  }
  return {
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
      await binding.batch(statements.map(prepare));
    },
  };
}

/** Raw SQL against the test run's database, with `?` placeholders. */
export const rawSql: RawSql = rawSqlOver(env.DB);

/**
 * A handle over the run's database that counts what each call costs: statements and round trips,
 * the same numbers on both runs (./database-meter.ts says how a test asserts them).
 */
export function meterDatabase(): DatabaseMeter {
  return meterD1(env.DB, createCrmDb);
}

const bindings = env as unknown as {
  DB_OTHER_CLIENT: D1Database;
  DRAFT_COPY: D1Database;
  TEST_MIGRATIONS: Migration[];
};
const BINDING: Record<SecondDatabaseName, keyof typeof bindings> = {
  "other-client": "DB_OTHER_CLIENT",
  "draft-copy": "DRAFT_COPY",
};
const seconds = new Map<SecondDatabaseName, SecondDatabase>();

/**
 * A second client's database: here a second D1 database of the test Worker, migrated by `ready()`
 * (on Postgres a second schema). One per name and test file.
 */
export function secondDatabase(
  name: SecondDatabaseName,
  options: SecondDatabaseOptions = {},
): SecondDatabase {
  const known = seconds.get(name);
  if (known) return known;
  const binding = bindings[BINDING[name]] as D1Database;
  const handle = createCrmDb(binding);
  let made: Promise<void> | undefined;
  const second: SecondDatabase = {
    db: handle,
    rawSql: rawSqlOver(binding),
    database: databaseOf(handle),
    name: BINDING[name],
    ready() {
      made ??= options.empty
        ? Promise.resolve()
        : applyMigrations(binding, bindings.TEST_MIGRATIONS).then(() => undefined);
      return made;
    },
    async copyOfRun() {
      const filled = await fillCopy(env.DB, binding, { hold: "unheld" });
      return { filledAt: filled.filledAt, method: filled.method };
    },
    throwAway: () => emptyDatabase(binding),
  };
  seconds.set(name, second);
  return second;
}

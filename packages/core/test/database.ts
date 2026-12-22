// The test run's database (stage 67): the handle the code under test is given, the file's schema
// on Postgres (test/postgres/schema.ts), and `rawSql`, raw SQL for a test's fixtures and checks.
// A test reaches the database only through here. `rawSql` takes `?` and `?NNN` placeholders and
// numbers them `$1…`.
//
// Also: `meterDatabase()`, a handle that counts the statements and round trips a call costs
// (./database-meter.ts), and `secondDatabase(name)`, a second client's database
// (./second-database.ts), a second schema beside the file's own.

import { CORE_SCHEMA_VERSION, type CrmDb, databaseOf, numberPlaceholders } from "@composable-os/db";
import { createPostgresCrmDb, createPostgresPool } from "@composable-os/db/postgres";
import { copySchema, dropSchemaCopy } from "@composable-os/db/postgres-draft";
import { env } from "@composable-os/db/testing/env";
import { buildSchema, createEmptySchema } from "@composable-os/db/testing/postgres-baseline";
import { CompiledQuery } from "kysely";
import { type DatabaseMeter, meterPostgres } from "./database-meter.ts";
import { db, pool, schema } from "./postgres/schema.ts";
import type { RawSql, RawStatement } from "./raw-sql.ts";
import type {
  SecondDatabase,
  SecondDatabaseName,
  SecondDatabaseOptions,
} from "./second-database.ts";

export type { DatabaseMeter, MeteredStatement } from "./database-meter.ts";
export type { RawSql, RawStatement } from "./raw-sql.ts";
export type { SecondDatabase, SecondDatabaseName } from "./second-database.ts";
/** `sql` with SQLite's `?` and `?NNN` placeholders written as Postgres's `$N`. */
export { db, numberPlaceholders };

function compile({ sql, params }: RawStatement): CompiledQuery {
  return CompiledQuery.raw(numberPlaceholders(sql), [...params]);
}

/** Raw SQL against a schema's handle, with `?` placeholders. */
function rawSqlOver(handle: CrmDb): RawSql {
  return {
    statement: (sql, ...params) => ({ sql, params }),
    async run(sql: string | RawStatement, ...params: unknown[]) {
      const statement = typeof sql === "string" ? { sql, params } : sql;
      const result = await handle.query.executeQuery(compile(statement));
      return { changes: Number(result.numAffectedRows ?? 0n) };
    },
    async first<T>(sql: string, ...params: unknown[]) {
      const { rows } = await handle.query.executeQuery<T>(compile({ sql, params }));
      return rows[0] ?? null;
    },
    async all<T>(sql: string, ...params: unknown[]) {
      const { rows } = await handle.query.executeQuery<T>(compile({ sql, params }));
      return [...rows];
    },
    async batch(statements) {
      if (statements.length === 0) return;
      await handle.batch(statements.map(compile));
    },
  };
}

export const rawSql: RawSql = rawSqlOver(db);

/** A handle over the file's schema that counts statements and round trips (../database-meter.ts). */
export function meterDatabase(): DatabaseMeter {
  return meterPostgres(pool, (connection) => createPostgresCrmDb({ connection, schema }));
}

/**
 * A handle over the file's schema whose sessions start with `settings` as their defaults (the
 * connection's `options`), on a pool of its own: how a test meets a server whose defaults are not
 * this one's. `close()` ends its connections.
 */
export function databaseWithSettings(settings: Record<string, string>): {
  db: CrmDb;
  close(): Promise<void>;
} {
  const url = new URL(env.HYPERDRIVE.connectionString);
  const options = Object.entries(settings).map(([name, value]) => `-c ${name}=${value}`);
  url.searchParams.set("options", options.join(" "));
  const own = createPostgresPool(url.toString(), { max: 2 });
  return {
    db: createPostgresCrmDb({ connection: own, schema }),
    close: () => own.end(),
  };
}

const SUFFIX: Record<SecondDatabaseName, string> = {
  "other-client": "other",
  "draft-copy": "copy",
};
const seconds = new Map<SecondDatabaseName, SecondDatabase>();

/**
 * A second client's database: here a second schema beside the file's own, built from the whole
 * baseline by `ready()` (a few seconds) and dropped with the file's database. One per name and test
 * file.
 */
export function secondDatabase(
  name: SecondDatabaseName,
  options: SecondDatabaseOptions = {},
): SecondDatabase {
  const known = seconds.get(name);
  if (known) return known;
  const second = `${schema}_${SUFFIX[name]}`;
  const handle = createPostgresCrmDb({ connection: pool, schema: second });
  let made: Promise<void> | undefined;
  const value: SecondDatabase = {
    db: handle,
    rawSql: rawSqlOver(handle),
    database: databaseOf(handle),
    name: second,
    ready() {
      made ??= (async () => {
        const url = env.HYPERDRIVE.connectionString;
        if (options.empty) await createEmptySchema(url, second);
        else await buildSchema(url, second, { schemaVersion: CORE_SCHEMA_VERSION });
      })();
      return made;
    },
    async copyOfRun() {
      const copied = await copySchema(pool, schema, second);
      return { filledAt: copied.filledAt, method: "copy" };
    },
    throwAway: () => dropSchemaCopy(pool, second),
  };
  seconds.set(name, value);
  return value;
}

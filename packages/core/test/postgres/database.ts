// test/database.ts for the Postgres run (stage 67 step 4, vitest.postgres.config.ts): the same
// exports over the test file's schema on the Postgres handle. `rawSql` takes the SQL a test wrote
// for D1, with `?` and `?NNN` placeholders, and numbers them `$1…` for Postgres; the SQL itself is
// not translated (stage 67 step 5 and the baseline make it run). `meterDatabase` and
// `secondDatabase` (stage 67 step 5) are the D1 run's, over the pool and a second schema.
import { env } from "cloudflare:workers";
import { CORE_SCHEMA_VERSION, type CrmDb, databaseOf, numberPlaceholders } from "@composable-os/db";
import { createPostgresCrmDb } from "@composable-os/db/postgres";
import { copySchema, dropSchemaCopy } from "@composable-os/db/postgres-draft";
import { buildSchema, createEmptySchema } from "@composable-os/db/testing/postgres-baseline";
import { CompiledQuery } from "kysely";
import { type DatabaseMeter, meterPostgres } from "../database-meter.ts";
import type { RawSql, RawStatement } from "../raw-sql.ts";
import type {
  SecondDatabase,
  SecondDatabaseName,
  SecondDatabaseOptions,
} from "../second-database.ts";
import { alsoDrop, db, pool, schema } from "./schema.ts";

export type { DatabaseMeter, MeteredStatement } from "../database-meter.ts";
export type { RawSql, RawStatement } from "../raw-sql.ts";
export type { SecondDatabase, SecondDatabaseName } from "../second-database.ts";
/** `sql` with SQLite's `?` and `?NNN` placeholders written as Postgres's `$N`. */
export { db, numberPlaceholders };

/** Which run this is. */
export const dialect = "postgres" as "d1" | "postgres";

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

const SUFFIX: Record<SecondDatabaseName, string> = {
  "other-client": "other",
  "draft-copy": "copy",
};
const seconds = new Map<SecondDatabaseName, SecondDatabase>();

/**
 * A second client's database: here a second schema beside the file's own, built from the whole
 * baseline by `ready()` (about as long as the file's own, a few seconds) and dropped with it. One
 * per name and test file.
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
        alsoDrop(second);
        const url = env.HYPERDRIVE.connectionString;
        if (options.empty) await createEmptySchema(url, second);
        else await buildSchema(url, second, { schemaVersion: CORE_SCHEMA_VERSION });
      })();
      return made;
    },
    async copyOfRun() {
      alsoDrop(second);
      const copied = await copySchema(pool, schema, second);
      return { filledAt: copied.filledAt, method: "copy" };
    },
    throwAway: () => dropSchemaCopy(pool, second),
  };
  seconds.set(name, value);
  return value;
}

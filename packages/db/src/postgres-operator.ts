// The operator's side of a fleet (stage 67 step 11, ADR 1101; stage 66's commands): a client's
// schema version and migrations, and a client's removal, all or nothing with its registry rows.
// The registry's writers take the registry as `registryStatements` (registry-statements.ts).
// Export and import are `postgres-transfer.ts`; the builder's preview copy is `postgres-draft.ts`.
// - **Migrations after the baseline** (`migrateClientSchema`): a client's pending files in **one
//   batch** holding its lock, the DDL inside the transaction, so a failure anywhere leaves the schema
//   exactly as it was (stage 67 "One runner"; `cos fleet upgrade`: "a failed client is left as it
//   was"). Which files are pending is read from `core_migrations` by name, never by number: the
//   number blocks of docs/parallel-work.md land out of order, and a block below the baseline's
//   number is still after it. A schema made from the baseline records the baseline's own name
//   (`baselineMigrationName`), and its version is the highest number recorded (ADR 0002's
//   amendment).
//
// Exported as `@composable-os/db/postgres-operator`, never from `@composable-os/db`: no Worker of
// the host imports it (the operator's Worker and `cos` only).
import { CompiledQuery } from "kysely";
import type { CrmDb } from "./handle.ts";
import type { MigrationLevel } from "./migrate.ts";
import {
  migrationNumber,
  POSTGRES_MIGRATIONS_TABLE_SQL,
  type PostgresMigration,
} from "./postgres-migrations.ts";

export {
  baselineMigrationName,
  migrationNumber,
  POSTGRES_MIGRATIONS_TABLE_SQL,
  type PostgresMigration,
} from "./postgres-migrations.ts";

import type { PostgresConnection } from "./postgres.ts";
import { clientSchemaName, registryDb } from "./postgres-fleet.ts";
import { dropQueryReaderStatements } from "./query-sql.ts";
import { type ClientId, validateClientId } from "./registry.ts";

const raw = (text: string, parameters: readonly unknown[] = []) =>
  CompiledQuery.raw(text, [...parameters]);

export {
  type RegistryStatement,
  type RegistryStatements,
  registryStatements,
  type StatementResult,
} from "./registry-statements.ts";

// --- A client's schema version and migrations ---------------------------------------------------

const MIGRATION_NAME = /^\d{4}_[\w.-]+$/;

/** What `migrateClientSchema` did: every pending file or none. */
export interface PostgresMigrationReport {
  applied: string[];
  /** The file whose statement failed: none of the pending files is applied, the schema as it was. */
  failed: { name: string | null; error: string } | null;
  level: MigrationLevel;
}

async function appliedNames(db: CrmDb): Promise<string[] | null> {
  const made = await db.query.executeQuery<{ made: boolean }>(
    raw("SELECT to_regclass('core_meta') IS NOT NULL AS made"),
  );
  if (made.rows[0]?.made !== true) return null;
  const table = await db.query.executeQuery<{ made: boolean }>(
    raw("SELECT to_regclass('core_migrations') IS NOT NULL AS made"),
  );
  if (table.rows[0]?.made !== true) return [];
  const result = await db.query.executeQuery<{ name: string }>(
    raw("SELECT name FROM core_migrations ORDER BY id"),
  );
  return result.rows.map((row) => row.name);
}

/**
 * A client's schema's level, as `getMigrationLevel` reads it: the last file recorded, how many,
 * `core_meta.schema_version`, and whether that is the version `expected` (the code's: on a fleet on
 * Postgres the baseline's version and its files after it).
 */
export async function postgresLevel(db: CrmDb, expected: number): Promise<MigrationLevel> {
  const names = await appliedNames(db);
  let schemaVersion: number | null = null;
  if (names !== null) {
    const result = await db.query.executeQuery<{ value: string }>(
      raw("SELECT value FROM core_meta WHERE key = 'schema_version'"),
    );
    const value = result.rows[0]?.value;
    schemaVersion = value === undefined ? null : Number(value);
  }
  return {
    latest: names?.at(-1) ?? null,
    applied: names?.length ?? 0,
    schemaVersion,
    expectedSchemaVersion: expected,
    upToDate: schemaVersion === expected,
  };
}

/** The version the code expects of a client's schema: the highest of the baseline and its files. */
export function expectedVersion(baselineVersion: number, migrations: readonly PostgresMigration[]) {
  return Math.max(baselineVersion, ...migrations.map((m) => migrationNumber(m.name)));
}

/**
 * Applies every file of `migrations` the client's schema has not recorded, in name order, in one
 * batch holding the client's lock: all of them or, on a failure, none, the schema left as it was.
 * Records each in `core_migrations` and the highest number recorded in `core_meta.schema_version`.
 * A schema that is not there is refused (`cos client add` makes it: `createClientSchema`).
 */
export async function migrateClientSchema(
  db: CrmDb,
  migrations: readonly PostgresMigration[],
  options: { expected: number },
): Promise<PostgresMigrationReport> {
  for (const migration of migrations) {
    if (!MIGRATION_NAME.test(migration.name)) {
      throw new RangeError(`not a migration's name: ${JSON.stringify(migration.name)}`);
    }
  }
  const recorded = await appliedNames(db);
  if (recorded === null) throw new Error("the client has no schema: add it first");
  const done = new Set(recorded);
  const pending = [...migrations]
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
    .filter((migration) => !done.has(migration.name));
  if (pending.length === 0) {
    return { applied: [], failed: null, level: await postgresLevel(db, options.expected) };
  }
  const version = Math.max(
    ...[...recorded, ...pending.map((m) => m.name)]
      .filter((n) => /^\d/.test(n))
      .map(migrationNumber),
  );
  // Which statement belongs to which file, so a failure can name its file.
  const owners: (string | null)[] = [null];
  const statements = [raw(POSTGRES_MIGRATIONS_TABLE_SQL)];
  for (const migration of pending) {
    for (const query of migration.queries) {
      statements.push(raw(query));
      owners.push(migration.name);
    }
    statements.push(raw("INSERT INTO core_migrations (name) VALUES ($1)", [migration.name]));
    owners.push(migration.name);
  }
  statements.push(
    raw(
      "INSERT INTO core_meta (key, value) VALUES ('schema_version', $1) ON CONFLICT (key) DO UPDATE SET value = excluded.value",
      [String(version)],
    ),
  );
  owners.push(null);
  try {
    await db.batch(statements);
  } catch (error) {
    return {
      applied: [],
      failed: { name: failedFile(error, statements, owners), error: messageOf(error) },
      level: await postgresLevel(db, options.expected),
    };
  }
  return {
    applied: pending.map((m) => m.name),
    failed: null,
    level: await postgresLevel(db, options.expected),
  };
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** The file whose statement failed, when the error names the statement (the handle keeps it). */
function failedFile(
  error: unknown,
  statements: readonly CompiledQuery[],
  owners: readonly (string | null)[],
): string | null {
  const statement = (error as { statement?: unknown } | null)?.statement;
  if (typeof statement !== "string") return null;
  const index = statements.findIndex((s) => s.sql === statement);
  return index < 0 ? null : (owners[index] ?? null);
}

// --- A client's removal ---------------------------------------------------------------------------

/**
 * Removes a client from a fleet on Postgres, all or nothing, in one transaction: its schema dropped
 * (holding the client's lock as well as the registry's, so no write of the client is half-done) and
 * its registry rows deleted (secrets, settings, hostnames, sender domains by cascade, then its row,
 * whose trigger keeps the id in `registry_removed_clients` for good). `cos client remove` calls it
 * after the export is kept. Returns whether the client was in the registry.
 */
export async function removePostgresClient(
  connection: PostgresConnection,
  id: ClientId | string,
  options: { registrySchema?: string; prefix?: string } = {},
): Promise<boolean> {
  const client = validateClientId(id);
  const schema = clientSchemaName(client, options.prefix);
  const registry = registryDb(connection, options.registrySchema);
  const there = await registry.query.executeQuery<{ id: string }>(
    raw("SELECT id FROM registry_clients WHERE id = $1", [client]),
  );
  const reader = dropQueryReaderStatements(schema);
  await registry.batch([
    raw("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [schema]),
    raw(reader.before),
    raw(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`),
    raw(reader.after),
    ...[
      "DELETE FROM registry_secrets WHERE client = $1",
      "DELETE FROM registry_settings WHERE client = $1",
      "DELETE FROM registry_hostnames WHERE client = $1",
      "DELETE FROM registry_clients WHERE id = $1",
    ].map((sql) => raw(sql, [client])),
  ]);
  return there.rows.length > 0;
}

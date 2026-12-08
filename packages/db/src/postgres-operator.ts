// The operator's side of a fleet on Postgres (stage 67 step 11, ADR 1101; stage 66's commands): the
// registry's writers over the registry's schema, a client's schema version and migrations, and a
// client's removal, all or nothing with its registry rows. Beside the D1 path (the REST API's
// registry, ClientDb) and chosen by the same configuration (`COS_REGISTRY = "postgres"`) until the
// switch (step 14). Export and import are `postgres-transfer.ts`; the builder's preview copy is
// `postgres-draft.ts`.
//
// - **The registry's writers are the D1 path's** (`registry-writes.ts`, `registry-senders.ts`,
//   `registry-sealing.ts`), whose SQL is written to read the same on both databases (a flag is
//   compared and set as `TRUE` or `FALSE`; the operator's state read whether it comes back as text
//   or parsed). `registryAsD1` gives them the registry's schema behind the small part of the
//   `D1Database` interface they call: a statement's `?` are numbered by the handle, a batch is one
//   transaction holding the registry's lock, as D1's batch is one transaction. It goes at the switch,
//   with D1, when the writers take a `CrmDb`.
// - **Migrations after the baseline** (`migrateClientSchema`): a client's pending files in **one
//   batch** holding its lock, the DDL inside the transaction, so a failure anywhere leaves the schema
//   exactly as it was (stage 67 "One runner"; `cos fleet upgrade`: "a failed client is left as it
//   was"). Which files are pending is read from `core_migrations` by name, never by number: the
//   number blocks of docs/parallel-work.md land out of order, and a block below the baseline's
//   number is still after it. A schema made from the baseline records the baseline's own name
//   (`baselineMigrationName`), and its version is the highest number recorded (ADR 0002's
//   amendment), as on D1.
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

// --- The registry behind the writers' D1 interface ---------------------------------------------

interface D1Like {
  results: unknown[];
  success: true;
  meta: {
    changes: number;
    last_row_id: number;
    duration: number;
    rows_read: number;
    rows_written: number;
  };
}

/** A statement of `registryAsD1`: D1's prepared statement over the registry's handle. */
class RegistryStatement {
  readonly #db: CrmDb;
  readonly sql: string;
  readonly values: readonly unknown[];

  constructor(db: CrmDb, sql: string, values: readonly unknown[] = []) {
    this.#db = db;
    this.sql = sql;
    this.values = values;
  }

  bind(...values: unknown[]): RegistryStatement {
    return new RegistryStatement(this.#db, this.sql, values);
  }

  compiled(): CompiledQuery {
    return raw(this.sql, this.values.map(parameterOf));
  }

  async all<T = Record<string, unknown>>(): Promise<D1Like & { results: T[] }> {
    const result = await this.#db.query.executeQuery<T>(this.compiled());
    return {
      results: result.rows,
      success: true,
      meta: {
        changes: Number(result.numAffectedRows ?? 0),
        last_row_id: 0,
        duration: 0,
        rows_read: 0,
        rows_written: 0,
      },
    };
  }

  run<T = Record<string, unknown>>(): Promise<D1Like & { results: T[] }> {
    return this.all<T>();
  }

  async first<T = Record<string, unknown>>(column?: string): Promise<T | null> {
    const { results } = await this.all<Record<string, unknown>>();
    const row = results[0];
    if (!row) return null;
    return (column === undefined ? row : (row[column] ?? null)) as T | null;
  }

  async raw<T = unknown[]>(): Promise<T[]> {
    const { results } = await this.all<Record<string, unknown>>();
    return results.map((row) => Object.values(row as object) as T);
  }
}

/** Bytes go to pg as a Buffer-like view; everything else as it is (the handle's conversions). */
function parameterOf(value: unknown): unknown {
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  return value;
}

/**
 * The registry's schema as the part of a `D1Database` the registry's writers and readers call
 * (`prepare`, `bind`, `first`, `all`, `run`, `raw`, `batch`): what `cos` and the operator's Worker
 * hand them on a fleet on Postgres. A batch is one transaction holding the registry's lock.
 */
export function registryAsD1(registry: CrmDb): D1Database {
  const database = {
    prepare: (sql: string) => new RegistryStatement(registry, sql),
    async batch(statements: RegistryStatement[]) {
      await registry.batch(statements.map((statement) => statement.compiled()));
      return statements.map(() => ({
        results: [],
        success: true,
        meta: { changes: 0, last_row_id: 0, duration: 0, rows_read: 0, rows_written: 0 },
      }));
    },
    exec() {
      throw new Error("exec is not offered by the registry on Postgres");
    },
    dump() {
      throw new Error("dump is not offered by the registry on Postgres");
    },
    withSession() {
      throw new Error("sessions are not offered by the registry on Postgres");
    },
  };
  // The writers are typed against Cloudflare's D1Database; this object has the part they call,
  // with D1's shapes, and refuses the rest (exec, dump, sessions), which none of them calls.
  return database as unknown as D1Database;
}

// --- A client's schema version and migrations ---------------------------------------------------

const MIGRATION_NAME = /^\d{4}_[\w.-]+$/;

/** What `migrateClientSchema` did: as D1's `MigrationReport`, every pending file or none. */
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
 * A client's schema's level, as D1's `getMigrationLevel` reads it: the last file recorded, how many,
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

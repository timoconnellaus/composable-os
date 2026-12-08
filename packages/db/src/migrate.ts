// The core migration runner. It reads and writes the same bookkeeping table as
// `wrangler d1 migrations apply` (configured as `migrations_table: "core_migrations"` in each
// Worker's wrangler.jsonc), so migrations applied by either are seen by both.

import { CompiledQuery } from "kysely";
import { catalogue } from "./catalogue.ts";
import { CORE_SCHEMA_VERSION, POSTGRES_SCHEMA_VERSION } from "./generated/schema-version.ts";
import type { CrmDb } from "./handle.ts";
import { onPostgres } from "./overlap.ts";

/** One migration file: its file name and its SQL split into statements. */
export interface Migration {
  name: string;
  queries: string[];
}

export const MIGRATIONS_TABLE = "core_migrations";

/**
 * The core schema version this code expects: the highest core migration number. It is derived
 * from the migration files by `scripts/schema-version.mjs` (into the gitignored
 * `src/generated/schema-version.ts`), so adding a migration is only adding its file.
 *
 * Parallel stages take disjoint number ranges, so migrations can be applied out of numeric order
 * (a database that has 0221 later gets 0205). Each migration still writes its own number to
 * `core_meta.schema_version`, which would leave the last one applied there. So the schema version
 * is defined as the **highest migration number recorded** in the migrations table:
 * applyMigrations writes that to core_meta after applying, and getMigrationLevel reads it the same
 * way, which also covers `wrangler d1 migrations apply` (it runs only the files).
 */
export { CORE_SCHEMA_VERSION, POSTGRES_SCHEMA_VERSION };

/**
 * The schema version this code expects of a database (stage 67, until the switch): on Postgres the
 * baseline's version or a later Postgres migration's (`POSTGRES_SCHEMA_VERSION`), which the
 * SQLite files' `CORE_SCHEMA_VERSION` passes as soon as `main` adds a migration; on D1 that one.
 */
export function expectedSchemaVersion(database: "d1" | "postgres"): number {
  return database === "postgres" ? POSTGRES_SCHEMA_VERSION : CORE_SCHEMA_VERSION;
}

const createMigrationsTable = (table: string) => `CREATE TABLE IF NOT EXISTS ${table} (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT UNIQUE,
  applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL
)`;

export interface ApplyMigrationsOptions {
  /**
   * The bookkeeping table. The host's migrations use `core_migrations`; the registry's own
   * (stage 66, `registry-migrations/`) use `registry_migrations` in the registry's database.
   */
  table?: typeof MIGRATIONS_TABLE | "registry_migrations";
}

/** Applies every migration not yet recorded, in order. Returns the names it applied. */
export async function applyMigrations(
  db: D1Database,
  migrations: Migration[],
  options: ApplyMigrationsOptions = {},
): Promise<string[]> {
  const table = options.table ?? MIGRATIONS_TABLE;
  await db.prepare(createMigrationsTable(table)).run();
  const { results } = await db.prepare(`SELECT name FROM ${table}`).all<{
    name: string;
  }>();
  const applied = new Set(results.map((row) => row.name));
  const pending = [...migrations]
    .sort((a, b) => a.name.localeCompare(b.name))
    .filter((migration) => !applied.has(migration.name));

  for (const migration of pending) {
    // One batch per migration: D1 runs a batch as a single transaction, so a failing statement
    // leaves neither the migration's changes nor its bookkeeping row behind.
    await db.batch([
      ...migration.queries.map((query) => db.prepare(query)),
      db.prepare(`INSERT INTO ${table} (name) VALUES (?)`).bind(migration.name),
    ]);
  }
  // The core schema version is the host's migrations' only (the registry has no core_meta).
  if (table === MIGRATIONS_TABLE) {
    await syncSchemaVersion(db, [...applied, ...pending.map((m) => m.name)]);
  }
  return pending.map((migration) => migration.name);
}

/** The number a core migration file starts with (`0221_support.sql` → 221), or null. */
export function migrationNumber(name: string): number | null {
  const match = /^(\d+)_/.exec(name);
  return match ? Number.parseInt(match[1] as string, 10) : null;
}

/** The highest migration number among `names`, or null when none is numbered. */
export function highestMigration(names: Iterable<string>): number | null {
  let highest: number | null = null;
  for (const name of names) {
    const n = migrationNumber(name);
    if (n !== null && (highest === null || n > highest)) highest = n;
  }
  return highest;
}

/**
 * Sets `core_meta.schema_version` to the highest recorded migration number (see
 * CORE_SCHEMA_VERSION). Does nothing before core_meta exists, or when it is already right.
 */
async function syncSchemaVersion(db: D1Database, names: Iterable<string>): Promise<void> {
  const highest = highestMigration(names);
  if (highest === null) return;
  const meta = await db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'core_meta'")
    .first<{ name: string }>();
  if (!meta) return;
  await db
    .prepare("UPDATE core_meta SET value = ? WHERE key = 'schema_version' AND value != ?")
    .bind(String(highest), String(highest))
    .run();
}

export interface MigrationLevel {
  /** File name of the last applied migration, or null on an empty database. */
  latest: string | null;
  /** How many migrations have been applied. */
  applied: number;
  /** `core_meta.schema_version`, or null if the meta table does not exist yet. */
  schemaVersion: number | null;
  /** The version this code expects (`expectedSchemaVersion`: on Postgres the baseline's). */
  expectedSchemaVersion: number;
  /** True when the database is at exactly the version this code expects. */
  upToDate: boolean;
}

/** What `getMigrationLevel` reads, on D1's binding or through a handle. */
interface LevelSource {
  tables(): Promise<Set<string>>;
  migrations(): Promise<string[]>;
  schemaVersion(): Promise<string | null>;
}

function d1LevelSource(db: D1Database): LevelSource {
  return {
    tables: async () => {
      const tables = await db
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name IN (?, 'core_meta')")
        .bind(MIGRATIONS_TABLE)
        .all<{ name: string }>();
      return new Set(tables.results.map((row) => row.name));
    },
    migrations: async () => {
      const { results } = await db
        .prepare(`SELECT name FROM ${MIGRATIONS_TABLE} ORDER BY id`)
        .all<{ name: string }>();
      return results.map((row) => row.name);
    },
    schemaVersion: async () => {
      const row = await db
        .prepare("SELECT value FROM core_meta WHERE key = 'schema_version'")
        .first<{ value: string }>();
      return row ? row.value : null;
    },
  };
}

/**
 * Through a handle: a client's schema on a fleet on Postgres (stage 67 step 10), whose `DB` is a
 * CrmDb. Its schema is made from the baseline, so it has no `core_migrations` (none applied).
 */
function handleLevelSource(db: CrmDb): LevelSource {
  return {
    tables: async () => {
      const names = (await catalogue(db, ["table"])).map((entry) => entry.name);
      return new Set(names.filter((name) => name === MIGRATIONS_TABLE || name === "core_meta"));
    },
    migrations: async () => {
      const { rows } = await db.query.executeQuery<{ name: string }>(
        CompiledQuery.raw(`SELECT name FROM ${MIGRATIONS_TABLE} ORDER BY id`),
      );
      return rows.map((row) => row.name);
    },
    schemaVersion: async () => {
      const row = await db.query
        .selectFrom("core_meta")
        .select("value")
        .where("key", "=", "schema_version")
        .executeTakeFirst();
      return row ? String(row.value) : null;
    },
  };
}

/**
 * Reports which core migrations a database has, for `/api/health` and upgrade checks: a D1
 * binding, or a handle (a client's `DB` on a fleet on Postgres).
 */
export async function getMigrationLevel(db: D1Database | CrmDb): Promise<MigrationLevel> {
  const d1 = typeof (db as Partial<D1Database>).prepare === "function";
  const source = d1 ? d1LevelSource(db as D1Database) : handleLevelSource(db as CrmDb);
  const expected = expectedSchemaVersion(!d1 && onPostgres(db as CrmDb) ? "postgres" : "d1");
  const names = await source.tables();

  let latest: string | null = null;
  let applied = 0;
  let highest: number | null = null;
  if (names.has(MIGRATIONS_TABLE)) {
    const results = await source.migrations();
    applied = results.length;
    latest = results[results.length - 1] ?? null;
    highest = highestMigration(results);
  }

  let schemaVersion: number | null = null;
  if (names.has("core_meta")) {
    const value = await source.schemaVersion();
    schemaVersion = value !== null ? Number(value) : null;
    // The version is the highest migration recorded, whatever order they were applied in (a
    // lower-numbered migration applied last wrote its own, lower number to core_meta).
    if (schemaVersion !== null && highest !== null && highest > schemaVersion) {
      schemaVersion = highest;
    }
  }

  return {
    latest,
    applied,
    schemaVersion,
    expectedSchemaVersion: expected,
    upToDate: schemaVersion === expected,
  };
}

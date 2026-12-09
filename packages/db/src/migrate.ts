// The core migration runner and a database's level, on Postgres (stage 67 "One runner"). A
// client's schema is made from the baseline (`postgres/baseline.sql` and its parts, which records
// `<version>_baseline.sql` in `core_migrations`); the files after it are
// `postgres/migrations/NNNN_name.sql`, each applied as one batch, one transaction.

import { CompiledQuery } from "kysely";
import { catalogue } from "./catalogue.ts";
import { CORE_SCHEMA_VERSION } from "./generated/schema-version.ts";
import type { CrmDb } from "./handle.ts";
import { POSTGRES_MIGRATIONS_TABLE_SQL } from "./postgres-migrations.ts";

/** One migration file: its file name and its SQL split into statements. */
export interface Migration {
  name: string;
  queries: readonly string[];
}

export const MIGRATIONS_TABLE = "core_migrations";

/**
 * The core schema version this code expects: the baseline's, or the highest number of a migration
 * after it. It is derived from the files by `scripts/schema-version.mjs` (into the gitignored
 * `src/generated/schema-version.ts`), so adding a migration is only adding its file.
 *
 * Parallel stages take disjoint number ranges, so migrations can be applied out of numeric order.
 * The schema version is the **highest migration number recorded** in the migrations table:
 * applyMigrations writes that to core_meta after applying, and getMigrationLevel reads it the same
 * way.
 */
export { CORE_SCHEMA_VERSION };

/** The schema version this code expects of a client's schema. */
export function expectedSchemaVersion(): number {
  return CORE_SCHEMA_VERSION;
}

const raw = (sql: string, parameters: readonly unknown[] = []) =>
  CompiledQuery.raw(sql, [...parameters]);

/**
 * Applies every migration not yet recorded, in name order, one batch (one transaction) per file:
 * a failing statement leaves neither the file's changes nor its bookkeeping row behind. Records
 * the highest number recorded in `core_meta.schema_version`. Returns the names it applied.
 */
export async function applyMigrations(
  db: CrmDb,
  migrations: readonly Migration[],
): Promise<string[]> {
  await db.batch([raw(POSTGRES_MIGRATIONS_TABLE_SQL)]);
  const { rows } = await db.query.executeQuery<{ name: string }>(
    raw(`SELECT name FROM ${MIGRATIONS_TABLE}`),
  );
  const applied = new Set(rows.map((row) => row.name));
  const pending = [...migrations]
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
    .filter((migration) => !applied.has(migration.name));
  for (const migration of pending) {
    await db.batch([
      ...migration.queries.map((query) => raw(query)),
      raw(`INSERT INTO ${MIGRATIONS_TABLE} (name) VALUES ($1)`, [migration.name]),
    ]);
  }
  const highest = highestMigration([...applied, ...pending.map((m) => m.name)]);
  if (highest !== null && (await hasTable(db, "core_meta"))) {
    await db.batch([
      raw(
        "INSERT INTO core_meta (key, value) VALUES ('schema_version', $1) ON CONFLICT (key) DO UPDATE SET value = excluded.value",
        [String(highest)],
      ),
    ]);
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

export interface MigrationLevel {
  /** File name of the last applied migration, or null on an empty database. */
  latest: string | null;
  /** How many migrations have been applied. */
  applied: number;
  /** `core_meta.schema_version`, or null if the meta table does not exist yet. */
  schemaVersion: number | null;
  /** The version this code expects (`expectedSchemaVersion`). */
  expectedSchemaVersion: number;
  /** True when the database is at exactly the version this code expects. */
  upToDate: boolean;
}

async function hasTable(db: CrmDb, name: string): Promise<boolean> {
  return (await catalogue(db, ["table"])).some((entry) => entry.name === name);
}

/** Reports which core migrations a client's schema has, for `/api/health` and upgrade checks. */
export async function getMigrationLevel(db: CrmDb): Promise<MigrationLevel> {
  const expected = expectedSchemaVersion();
  const tables = new Set((await catalogue(db, ["table"])).map((entry) => entry.name));

  let latest: string | null = null;
  let applied = 0;
  let highest: number | null = null;
  if (tables.has(MIGRATIONS_TABLE)) {
    const { rows } = await db.query.executeQuery<{ name: string }>(
      raw(`SELECT name FROM ${MIGRATIONS_TABLE} ORDER BY id`),
    );
    const names = rows.map((row) => row.name);
    applied = names.length;
    latest = names[names.length - 1] ?? null;
    highest = highestMigration(names);
  }

  let schemaVersion: number | null = null;
  if (tables.has("core_meta")) {
    const row = await db.query
      .selectFrom("core_meta")
      .select("value")
      .where("key", "=", "schema_version")
      .executeTakeFirst();
    schemaVersion = row ? Number(row.value) : null;
    // The version is the highest migration recorded, whatever order they were applied in.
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

// The Postgres baseline's files (packages/db/postgres), read at build time, and the statements that
// build a fresh schema from them in order: the generated tables, the generated seed rows, search,
// the views, then each area's triggers (README.md beside them; `baselineFrom` in
// src/postgres-files.ts holds the order). Used by this package's Postgres tests and, through
// `buildSchema`, by every suite that gives a test file a schema of its own (core's Postgres run,
// stage 67 step 5).
import pg from "pg";
import { assertSchemaName, EXTENSIONS_SCHEMA } from "../src/postgres.ts";
import {
  baselineFrom,
  type PostgresBaseline,
  splitPostgresStatements,
} from "../src/postgres-files.ts";
import {
  baselineMigrationName,
  POSTGRES_MIGRATIONS_TABLE_SQL,
} from "../src/postgres-migrations.ts";
import { dropQueryReaderStatements, queryReaderStatements } from "../src/query-sql.ts";

export const files = import.meta.glob<string>("../postgres/**/*.{sql,tsv}", {
  query: "?raw",
  import: "default",
  eager: true,
});

/** A file of packages/db/postgres by its path there. */
export const read = (name: string): string => {
  const text = files[`../postgres/${name}`];
  if (text === undefined) throw new Error(`packages/db/postgres/${name} is missing`);
  return text;
};

/** The trigger files, in name order. */
export const triggerFiles = Object.keys(files)
  .filter((path) => path.startsWith("../postgres/triggers/"))
  .map((path) => path.slice("../postgres/".length))
  .sort();

/** The client baseline's files by their name in packages/db/postgres (the registry's left out). */
const byName = Object.fromEntries(
  Object.entries(files)
    .map(([path, text]) => [path.slice("../postgres/".length), text] as const)
    .filter(([name]) => name !== "registry.sql"),
);

let built: PostgresBaseline | undefined;

/** The baseline a client's schema is made from, and the schema version it equals (read once). */
export const baseline = (): PostgresBaseline => {
  built ??= baselineFrom(byName);
  return built;
};

/** Every statement of the baseline, in the order it applies. */
export const baselineStatements = (): string[] => [...baseline().statements];

/** A migration after the baseline: its file name and its statements. */
export interface MigrationFile {
  name: string;
  statements: string[];
}

/**
 * The migrations after the baseline (`postgres/migrations/NNNN_name.sql`), in name order, as
 * `applyMigrations` applies them: what a test's schema has on top of the baseline, as a client's
 * schema has once the release's migrations are applied.
 */
export const migrationFiles = (): MigrationFile[] =>
  Object.keys(files)
    .filter((path) => path.startsWith("../postgres/migrations/") && path.endsWith(".sql"))
    .sort()
    .map((path) => ({
      name: path.slice("../postgres/migrations/".length),
      statements: splitPostgresStatements(files[path] as string),
    }));

/**
 * How many of the baseline's statements one transaction of `buildSchema` applies. A transaction
 * holds a lock on every object it makes until it commits, and the whole baseline in one makes
 * about 13,000 (2,400 for its first 300 statements): more than Postgres's shared lock table
 * (max_locks_per_transaction 64 × max_connections 100 = 6,400 slots on the local container and CI's
 * service), so two files building at once failed with 53200. Forty statements hold a few hundred.
 */
export const STATEMENTS_PER_TRANSACTION = 40;

/**
 * Makes `schema` (it must not exist) and builds the whole baseline in it: tables, seed rows,
 * search, views and triggers, `core_migrations` with the baseline recorded, then every migration
 * after it (`migrationFiles`), each recorded, and `core_meta`'s schema version as the migration
 * runner leaves it.
 *
 * For tests: a schema only its own test file uses, so the build needs neither the client's lock nor
 * one transaction (a failed build leaves a half-built schema, which the file's `dropSchema` drops).
 * It runs over one plain connection of its own, not the handle's pipelined pool, in the simple
 * protocol: each transaction of STATEMENTS_PER_TRANSACTION statements is one message and one round
 * trip, about 40 for the whole baseline.
 */
export async function buildSchema(
  connectionString: string,
  schema: string,
  options: {
    schemaVersion?: number;
    /**
     * Whether the schema gets its query reader (default true). A template database's schema has
     * none: a reader is a role of the server's, named from the database, so each copy is given its
     * own (file-database.ts).
     */
    reader?: boolean;
  } = {},
): Promise<void> {
  const name = assertSchemaName(schema);
  const client = new pg.Client({ connectionString });
  // A connection closed under the build emits "error" as well as failing the query.
  client.on("error", () => {});
  await client.connect();
  try {
    await client.query(`CREATE SCHEMA "${name}"`);
    // `core_migrations` with the baseline's own name, as createClientSchema records it (what
    // core's update operations read: the files after it are pending by name).
    const all = [
      ...baselineStatements(),
      POSTGRES_MIGRATIONS_TABLE_SQL,
      `INSERT INTO core_migrations (name) VALUES ('${baselineMigrationName(baseline().version)}')`,
      ...migrationFiles().flatMap((migration) => [
        ...migration.statements,
        `INSERT INTO core_migrations (name) VALUES ('${migration.name.replaceAll("'", "''")}')`,
      ]),
    ];
    if (options.schemaVersion !== undefined) {
      all.push(
        `INSERT INTO core_meta (key, value) VALUES ('schema_version', '${Math.trunc(options.schemaVersion)}')`,
      );
    }
    const path = `SET LOCAL search_path TO "${name}", ${EXTENSIONS_SCHEMA}`;
    for (let i = 0; i < all.length; i += STATEMENTS_PER_TRANSACTION) {
      const chunk = all.slice(i, i + STATEMENTS_PER_TRANSACTION);
      await client.query(["BEGIN", path, ...chunk, "COMMIT"].join(";\n"));
    }
    // Its query reader, as createClientSchema gives a client's (query SQL runs as it, step 8).
    if (options.reader !== false) await addQueryReader(client, name);
  } finally {
    await client.end().catch(() => {});
  }
}

/**
 * Gives `schema` its query reader over `client`, as createClientSchema does (`queryReaderStatements`):
 * one transaction.
 */
export async function addQueryReader(client: pg.Client, schema: string): Promise<void> {
  const name = assertSchemaName(schema);
  const path = `SET LOCAL search_path TO "${name}", ${EXTENSIONS_SCHEMA}`;
  await client.query(["BEGIN", path, ...queryReaderStatements(name), "COMMIT"].join(";\n"));
}

/**
 * Makes `schema` (it must not exist) with no tables: what a test copies a database into (the
 * builder's preview copy, stage 67 step 5's `secondDatabase("draft-copy", { empty: true })`).
 * `dropBuiltSchema` drops it.
 */
export async function createEmptySchema(connectionString: string, schema: string): Promise<void> {
  const name = assertSchemaName(schema);
  const client = new pg.Client({ connectionString });
  client.on("error", () => {});
  await client.connect();
  try {
    await client.query(`CREATE SCHEMA "${name}"`);
  } finally {
    await client.end().catch(() => {});
  }
}

/** How many tables one transaction of `dropBuiltSchema` drops (each with its indexes and triggers). */
export const TABLES_PER_DROP = 20;

/**
 * Drops a schema `buildSchema` made, tables first in transactions of TABLES_PER_DROP, then the rest (functions, types):
 * `DROP SCHEMA … CASCADE` of the whole baseline in one transaction locks every object of it and ran
 * Postgres out of its lock table (53200, "out of shared memory") with files dropping side by side.
 */
export async function dropBuiltSchema(connectionString: string, schema: string): Promise<void> {
  const name = assertSchemaName(schema);
  const client = new pg.Client({ connectionString });
  client.on("error", () => {});
  await client.connect();
  try {
    for (;;) {
      const { rows } = await client.query<{ table: string }>(
        `SELECT c.relname AS "table" FROM pg_catalog.pg_class c
         JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
         WHERE n.nspname = $1 AND c.relkind IN ('r', 'p') LIMIT ${TABLES_PER_DROP}`,
        [name],
      );
      if (rows.length === 0) break;
      const list = rows.map((row) => `"${name}"."${row.table.replaceAll('"', '""')}"`).join(", ");
      // CASCADE takes the views over these tables with them; the schema's drop takes the rest.
      await client.query(`DROP TABLE IF EXISTS ${list} CASCADE`);
    }
    // The schema's query reader goes with it (a role is the cluster's, not the schema's).
    const reader = dropQueryReaderStatements(name);
    await client.query(
      [
        "BEGIN",
        reader.before,
        `DROP SCHEMA IF EXISTS "${name}" CASCADE`,
        reader.after,
        "COMMIT",
      ].join(";\n"),
    );
  } finally {
    await client.end().catch(() => {});
  }
}

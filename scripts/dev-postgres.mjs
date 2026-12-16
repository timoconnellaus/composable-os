#!/usr/bin/env node
// Local development's and the e2e suite's Postgres (stage 67; apps/app/dev-database.ts). Makes sure the shared local container
// runs (scripts/postgres.mjs: started, never stopped or removed, as ~15 sessions share it), makes
// the database ready for the handle (prepareDatabase's work), and builds a checkout's schema from
// the baseline (packages/db/postgres, in baselineFrom's order) when it is not there.
//
//   node scripts/dev-postgres.mjs            the dev schema, built if absent (dev-setup.mjs runs it)
//   node scripts/dev-postgres.mjs --fresh    the dev schema dropped and built again
//   node scripts/dev-postgres.mjs --name     print the dev schema's name and nothing else
//   node scripts/dev-postgres.mjs --sql <statements> --schema <name>
//                                            run statements in a schema, as one transaction (the
//                                            e2e specs' own rows, e2e/local-database.ts)
//
// COS_POSTGRES_URL names another server (CI's service container), and then no container starts.
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { devPostgresUrl, devSchemaName } from "../apps/app/dev-database.ts";
import {
  baselineFrom,
  migrationStatements,
  migrationsFrom,
  schemaVersionOf,
} from "../packages/db/src/postgres-files.ts";
import {
  baselineMigrationName,
  POSTGRES_MIGRATIONS_TABLE_SQL,
} from "../packages/db/src/postgres-migrations.ts";
import { QUERY_FUNCTION, queryReaderStatements } from "../packages/db/src/query-reader.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

// As packages/db/src/postgres.ts names them (it cannot be loaded by Node's type stripping).
const EXTENSIONS_SCHEMA = "extensions";
const EMPTY_SCHEMA = "cos_empty";
const SCHEMA_NAME = /^[a-z_][a-z0-9_]{0,62}$/;

/** As packages/db/testing/postgres-baseline.ts builds a test file's schema: 40 statements a transaction. */
export const STATEMENTS_PER_TRANSACTION = 40;
/** As its dropBuiltSchema drops one: 20 tables a transaction (the lock table is shared). */
export const TABLES_PER_DROP = 20;

/** The client baseline's files by their name in packages/db/postgres (the registry's left out). */
export function baselineFiles(dir = join(root, "packages/db/postgres")) {
  const files = {};
  for (const name of ["baseline.sql", "seeds.sql", "search.sql", "views.sql"]) {
    files[name] = readFileSync(join(dir, name), "utf8");
  }
  for (const name of readdirSync(join(dir, "triggers"))) {
    if (name.endsWith(".sql"))
      files[`triggers/${name}`] = readFileSync(join(dir, "triggers", name), "utf8");
  }
  // The migrations after the baseline (migrationsFrom reads them; baselineFrom leaves them out).
  let migrations = [];
  try {
    migrations = readdirSync(join(dir, "migrations"));
  } catch {
    // None yet.
  }
  for (const name of migrations) {
    if (name.endsWith(".sql"))
      files[`migrations/${name}`] = readFileSync(join(dir, "migrations", name), "utf8");
  }
  return files;
}

/**
 * What a schema made from the baseline records of it, as createClientSchema (a fleet's client) and
 * the deploy engine (one client) record it: the `core_migrations` table with the baseline as
 * `<version>_baseline.sql` (so step 11's migrateClientSchema applies only the files after it).
 * Idempotent, for a schema built before it was recorded.
 */
export function baselineRecord(baseline) {
  return [
    POSTGRES_MIGRATIONS_TABLE_SQL,
    `INSERT INTO core_migrations (name) VALUES ('${baselineMigrationName(Math.trunc(baseline.version))}') ON CONFLICT (name) DO NOTHING`,
  ];
}

/**
 * The transactions that build `schema` from `baseline`, each one simple-protocol message:
 * the statements in order, the baseline's `core_migrations` row (`baselineRecord`), the
 * migrations after it with their rows (`migrationStatements`), the schema's
 * query reader (what dashboards and the assistant's SQL run as, as a client's schema has it), and last
 * the baseline's schema version in core_meta, as a fleet client's schema has it
 * (createClientSchema), which is also what says the build finished.
 */
export function buildTransactions(schema, baseline, migrations = []) {
  if (!SCHEMA_NAME.test(schema) || schema.startsWith("pg_")) {
    throw new Error(`not a schema name: ${JSON.stringify(schema)}`);
  }
  const all = [
    ...baseline.statements,
    ...baselineRecord(baseline),
    // The migrations after the baseline, each recorded as the runner records it.
    ...migrationStatements(migrations),
    ...queryReaderStatements(schema),
    `INSERT INTO core_meta (key, value) VALUES ('schema_version', '${Math.trunc(schemaVersionOf(baseline, migrations))}')`,
  ];
  const path = `SET LOCAL search_path TO "${schema}", ${EXTENSIONS_SCHEMA}`;
  const out = [`CREATE SCHEMA "${schema}"`];
  for (let i = 0; i < all.length; i += STATEMENTS_PER_TRANSACTION) {
    out.push(
      ["BEGIN", path, ...all.slice(i, i + STATEMENTS_PER_TRANSACTION), "COMMIT"].join(";\n"),
    );
  }
  return out;
}

/** The shared local container started (or kept running), unless COS_POSTGRES_URL names another. */
export function ensureContainer(env = process.env) {
  if (env.COS_POSTGRES_URL) return;
  const run = spawnSync(process.execPath, [join(root, "scripts/postgres.mjs")], {
    stdio: "inherit",
  });
  if (run.status !== 0)
    throw new Error("could not start the local Postgres (scripts/postgres.mjs)");
}

const pg = () => createRequire(join(root, "packages/db/package.json"))("pg");

async function dropSchema(client, schema) {
  for (;;) {
    const { rows } = await client.query(
      `SELECT c.relname AS "table" FROM pg_catalog.pg_class c
       JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname = $1 AND c.relkind IN ('r', 'p') LIMIT ${TABLES_PER_DROP}`,
      [schema],
    );
    if (rows.length === 0) break;
    const list = rows.map((row) => `"${schema}"."${row.table.replaceAll('"', '""')}"`).join(", ");
    await client.query(`DROP TABLE IF EXISTS ${list} CASCADE`);
  }
  await client.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
}

/** Whether `schema` has its query reader's function (queryReaderStatements made it). */
async function hasQueryReader(client, schema) {
  const { rows } = await client.query(
    `SELECT 1 FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = $1 AND p.proname = $2`,
    [schema, QUERY_FUNCTION],
  );
  return rows.length > 0;
}

/** The schema's recorded baseline version, or null when it is absent or its build did not finish. */
async function builtVersion(client, schema) {
  const { rows } = await client.query(
    "SELECT 1 FROM information_schema.tables WHERE table_schema = $1 AND table_name = 'core_meta'",
    [schema],
  );
  if (rows.length === 0) return null;
  const meta = await client.query(
    `SELECT value FROM "${schema}".core_meta WHERE key = 'schema_version'`,
  );
  return meta.rows[0] ? Number(meta.rows[0].value) : null;
}

/**
 * Makes the database ready and `schema` built from the baseline: kept when it is there and
 * finished, built when absent, dropped and built again when half-built or `fresh`. One
 * checkout at a time per schema (an advisory lock), so two dev servers starting at once build once.
 */
export async function prepareDevPostgres({ url, schema, fresh = false, log = console.log }) {
  const files = baselineFiles();
  const baseline = baselineFrom(files);
  const migrations = migrationsFrom(files);
  const expected = schemaVersionOf(baseline, migrations);
  const transactions = buildTransactions(schema, baseline, migrations);
  const client = new (pg().Client)({ connectionString: url });
  client.on("error", () => {});
  await client.connect();
  try {
    // prepareDatabase (packages/db/src/postgres.ts): idempotent, and what every Postgres test run's
    // global setup already does to this server. The role's default path is the empty schema for
    // new sessions; the handle sets its own path in every unit, so nothing here relies on it.
    await client.query(`CREATE SCHEMA IF NOT EXISTS ${EXTENSIONS_SCHEMA}`);
    await client.query(`CREATE SCHEMA IF NOT EXISTS ${EMPTY_SCHEMA}`);
    await client.query(`ALTER ROLE CURRENT_USER SET search_path TO ${EMPTY_SCHEMA}`);
    await client.query("SELECT pg_advisory_lock(67012, hashtext($1))", [schema]);
    try {
      const version = fresh ? null : await builtVersion(client, schema);
      if (version !== null) {
        if (version < baseline.version) {
          log(
            `${schema} was built from baseline ${version}; the baseline is now ${baseline.version}. ` +
              "Rebuild it (its data goes) with: node scripts/dev-postgres.mjs --fresh",
          );
        } else {
          // A schema built before the baseline's row was recorded, or before it was given its query
          // reader, gets them now; and the migrations after the baseline it has not recorded, in one
          // transaction, as the runner applies them (migrateClientSchema).
          const path = `SET LOCAL search_path TO "${schema}", ${EXTENSIONS_SCHEMA}`;
          const reader = (await hasQueryReader(client, schema))
            ? []
            : queryReaderStatements(schema);
          await client.query(
            ["BEGIN", path, ...baselineRecord(baseline), ...reader, "COMMIT"].join(";\n"),
          );
          const { rows } = await client.query(`SELECT name FROM "${schema}".core_migrations`);
          const done = new Set(rows.map((row) => row.name));
          const pending = migrations.filter((m) => !done.has(m.name));
          if (pending.length) {
            await client.query(
              [
                "BEGIN",
                path,
                ...migrationStatements(pending),
                `INSERT INTO core_meta (key, value) VALUES ('schema_version', '${Math.trunc(expected)}') ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
                "COMMIT",
              ].join(";\n"),
            );
            log(`${schema}: applied ${pending.map((m) => m.name).join(", ")}`);
          }
          log(`${schema} is ready (schema version ${pending.length ? expected : version})`);
        }
        return { schema, built: false };
      }
      await dropSchema(client, schema);
      const started = Date.now();
      for (const sql of transactions) await client.query(sql);
      log(
        `built ${schema} from baseline ${baseline.version} and its migrations (schema version ${expected}) in ${Date.now() - started} ms`,
      );
      return { schema, built: true };
    } finally {
      await client.query("SELECT pg_advisory_unlock(67012, hashtext($1))", [schema]);
    }
  } finally {
    await client.end().catch(() => {});
  }
}

/**
 * Runs `sql` (one or more statements) in `schema`, in one transaction: what an e2e spec writes
 * straight into the dev server's database (e2e/local-database.ts).
 */
export async function runSql({ url, schema, sql }) {
  if (!SCHEMA_NAME.test(schema) || schema.startsWith("pg_")) {
    throw new Error(`not a schema name: ${JSON.stringify(schema)}`);
  }
  const client = new (pg().Client)({ connectionString: url });
  client.on("error", () => {});
  await client.connect();
  try {
    const path = `SET LOCAL search_path TO "${schema}", ${EXTENSIONS_SCHEMA}`;
    await client.query(["BEGIN", path, sql, "COMMIT"].join(";\n"));
  } finally {
    await client.end().catch(() => {});
  }
}

async function main() {
  const args = process.argv.slice(2);
  const sqlAt = args.indexOf("--sql");
  if (sqlAt >= 0) {
    const schema = args[args.indexOf("--schema") + 1];
    if (!args.includes("--schema") || !schema) throw new Error("--sql needs --schema <name>");
    await runSql({ url: devPostgresUrl(process.env), schema, sql: args[sqlAt + 1] ?? "" });
    return;
  }
  const schema = devSchemaName(root, "dev");
  if (args.includes("--name")) {
    console.log(schema);
    return;
  }
  ensureContainer();
  await prepareDevPostgres({
    url: devPostgresUrl(process.env),
    schema,
    fresh: args.includes("--fresh"),
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();

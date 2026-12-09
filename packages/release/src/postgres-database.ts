// A deployment's own records on Postgres (stage 67 step 12): the `DeploymentDatabase` the deploy
// engine is given for a deployment whose state has `postgres`. It connects with the connection
// string itself (`cos` holds it for the run, never writes it anywhere), so it is loaded only by
// Node (`cos`) and never from `@composable-os/release`'s index.
//
// - **One client:** its schema (`host`) is made from the release's Postgres baseline in one
//   batch, as step 11's `createClientSchema` makes a fleet client's (the same statements,
//   `core_migrations` table, `<version>_baseline.sql` record and query reader; not that function itself, whose
//   names are `c_<client id>` and refuse `host`, a reserved id); the
//   state, the update runs and the kill switch are its `core_install`, `core_update_runs` and
//   `core_settings`, where the host reads them.
// - **A fleet:** `prepareFleetDatabase` (the registry schema); the clients' schemas are the
//   operator's (step 11). The state is in a schema of the deployment's own (`deployment`).
// - **Migrations after the baseline** are the release's `postgres/migrations/*.sql`, applied by
//   step 11's `migrateClientSchema`: all pending ones in one batch, or none.

import {
  createPostgresCrmDb,
  createPostgresPool,
  type PostgresConnection,
  prepareDatabase,
} from "@composable-os/db/postgres";
import { baselineFrom, splitPostgresStatements } from "@composable-os/db/postgres-files";
import { prepareFleetDatabase } from "@composable-os/db/postgres-fleet";
import {
  baselineMigrationName,
  expectedVersion,
  migrateClientSchema,
  POSTGRES_MIGRATIONS_TABLE_SQL,
  type PostgresMigration,
} from "@composable-os/db/postgres-operator";
import { queryReaderStatements } from "@composable-os/db/query-reader";
import { CompiledQuery } from "kysely";
import { APP_BUILD_COLUMNS, type AppBuildRecord, type AppBuildStore } from "./app-builds.ts";
import type { ReleaseBundle } from "./bundle.ts";
import type { DeploymentDatabase } from "./database.ts";
import type { DeploymentState } from "./deploy.ts";
import type { RunRecord } from "./operator.ts";
import { DEPLOYMENT_SCHEMA, SINGLE_CLIENT_SCHEMA } from "./postgres.ts";
import type { InstalledExtension } from "./preflight.ts";
import { KILL_SWITCH_SETTING, type KillSwitchStore } from "./update.ts";

const raw = (text: string, parameters: readonly unknown[] = []) =>
  CompiledQuery.raw(text, [...parameters]);

const INSTALL_TABLE = `CREATE TABLE IF NOT EXISTS core_install (
  key text COLLATE "C" PRIMARY KEY,
  value jsonb NOT NULL,
  updated_at timestamptz NOT NULL
)`;

/** The release's Postgres migrations after the baseline, in order by name. */
export function postgresMigrations(bundle: ReleaseBundle): { name: string; sql: string }[] {
  return [...bundle.postgresFiles]
    .filter(([name]) => /^migrations\/[\w.-]+\.sql$/.test(name))
    .map(([name, sql]) => ({ name: name.slice("migrations/".length), sql }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

function baselineOf(bundle: ReleaseBundle) {
  const files = Object.fromEntries(bundle.postgresFiles);
  if (!files["baseline.sql"]) {
    throw new Error(
      `${bundle.manifest.productLabel} ${bundle.manifest.version} carries no Postgres baseline: it cannot be installed on Postgres`,
    );
  }
  return baselineFrom(files);
}

type CrmDb = ReturnType<typeof createPostgresCrmDb>;

async function schemaExists(db: CrmDb, schema: string): Promise<boolean> {
  const result = await db.query.executeQuery<{ made: boolean }>(
    raw("SELECT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = $1) AS made", [schema]),
  );
  return result.rows[0]?.made === true;
}

export interface PostgresDeploymentOptions {
  /** A fleet (the registry and a schema per client), or one client in `schema`. */
  fleet: boolean;
  /** One client's schema (default `host`); tests give their own. */
  schema?: string;
  /** A fleet's registry and deployment schemas (tests give their own). */
  registrySchema?: string;
  deploymentSchema?: string;
}

/** The deployment database over a connection (a pool, or a test's). */
export function postgresDeployment(
  connection: PostgresConnection,
  options: PostgresDeploymentOptions,
  close: () => Promise<void> = async () => {},
): DeploymentDatabase {
  const schema = options.fleet
    ? (options.deploymentSchema ?? DEPLOYMENT_SCHEMA)
    : (options.schema ?? SINGLE_CLIENT_SCHEMA);
  // The schema the deployment's own tables are in: the client's (one) or the deployment's (fleet).
  const db = createPostgresCrmDb({ connection, schema });
  const single = () => {
    if (options.fleet) throw new Error("a fleet's clients are the operator's (cos fleet upgrade)");
  };
  const applied = async (): Promise<string[]> => {
    if (!(await schemaExists(db, schema))) return [];
    const result = await db.query.executeQuery<{ name: string }>(
      raw("SELECT name FROM core_migrations ORDER BY name"),
    );
    return result.rows.map((r) => r.name);
  };
  return {
    kind: "postgres",
    async prepare(bundle, log = () => {}) {
      if (options.fleet) {
        const registry = bundle.postgresFiles.get("registry.sql");
        if (!registry) {
          throw new Error(
            `${bundle.manifest.productLabel} ${bundle.manifest.version} carries no registry.sql: it cannot be a fleet on Postgres`,
          );
        }
        const made = await prepareFleetDatabase(connection, registry, {
          ...(options.registrySchema ? { registrySchema: options.registrySchema } : {}),
        });
        log(
          `  Postgres: the database is ready; the registry ${made.registry === "made" ? "made" : "exists"}`,
        );
        await db.batch([raw(`CREATE SCHEMA IF NOT EXISTS "${schema}"`), raw(INSTALL_TABLE)]);
        return;
      }
      await prepareDatabase(connection);
      if (await schemaExists(db, schema)) {
        log(`  Postgres: the database is ready; schema ${schema} exists`);
        return;
      }
      const baseline = baselineOf(bundle);
      await db.batch([
        raw(`CREATE SCHEMA "${schema}"`),
        ...baseline.statements.map((statement) => raw(statement)),
        raw("INSERT INTO core_meta (key, value) VALUES ('schema_version', $1)", [
          String(baseline.version),
        ]),
        raw(POSTGRES_MIGRATIONS_TABLE_SQL),
        raw("INSERT INTO core_migrations (name) VALUES ($1)", [
          baselineMigrationName(baseline.version),
        ]),
        // Its query reader (stage 67 step 8), which dashboards and the assistant's SQL run as.
        ...queryReaderStatements(schema).map((statement) => raw(statement)),
      ]);
      log(
        `  Postgres: the database is ready; schema ${schema} made from the baseline (schema version ${baseline.version})`,
      );
    },
    async migrate(bundle, log = () => {}) {
      if (options.fleet) return [];
      // Step 11's runner, as a fleet's client is migrated: every file not recorded, by name, in
      // one batch holding the schema's lock, `core_meta.schema_version` the highest recorded.
      const migrations: PostgresMigration[] = postgresMigrations(bundle).map((m) => ({
        name: m.name,
        queries: splitPostgresStatements(m.sql),
      }));
      const report = await migrateClientSchema(db, migrations, {
        expected: expectedVersion(baselineOf(bundle).version, migrations),
      });
      if (report.failed) {
        throw new Error(
          `migration ${report.failed.name ?? "?"} failed (${report.failed.error}): none was applied, the schema is as it was`,
        );
      }
      for (const name of report.applied) log(`  migration ${name}`);
      return report.applied;
    },
    appliedMigrations: applied,
    async readState() {
      if (!(await schemaExists(db, schema))) return null;
      const result = await db.query.executeQuery<{ value: DeploymentState }>(
        raw("SELECT value FROM core_install WHERE key = 'deployment'"),
      );
      return result.rows[0]?.value ?? null;
    },
    async writeState(state) {
      await db.batch([
        raw(
          "INSERT INTO core_install (key, value, updated_at) VALUES ('deployment', $1::jsonb, now()) ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
          [JSON.stringify(state)],
        ),
      ]);
    },
    killSwitch(): KillSwitchStore {
      single();
      return {
        async read() {
          const result = await db.query.executeQuery<{ value: unknown }>(
            raw("SELECT value FROM core_settings WHERE key = $1", [KILL_SWITCH_SETTING]),
          );
          return result.rows[0]?.value === true;
        },
        async write(on) {
          await db.batch([
            raw(
              "INSERT INTO core_settings (key, value, updated_at) VALUES ($1, $2::jsonb, now()) ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
              [KILL_SWITCH_SETTING, JSON.stringify(on)],
            ),
          ]);
        },
      };
    },
    async installedExtensions(): Promise<InstalledExtension[]> {
      if (options.fleet || !(await schemaExists(db, schema))) return [];
      const result = await db.query.executeQuery<{
        id: string;
        source: InstalledExtension["source"];
        status: InstalledExtension["status"];
        contract: string | null;
      }>(
        raw(
          "SELECT id, source, status, manifest->>'contractVersion' AS contract FROM core_extensions",
        ),
      );
      return result.rows.map((row) => ({
        id: row.id,
        source: row.source,
        status: row.status,
        contractVersion: Number(row.contract ?? 0),
      }));
    },
    appBuilds(): AppBuildStore {
      single();
      return {
        async read(environment, limit) {
          const table = await db.query.executeQuery(
            raw(
              "SELECT 1 FROM pg_catalog.pg_tables WHERE schemaname = $1 AND tablename = 'core_app_build'",
              [schema],
            ),
          );
          if (!table.rows.length) return null;
          const result = await db.query.executeQuery<AppBuildRecord>(
            raw(
              `SELECT ${APP_BUILD_COLUMNS.join(", ")} FROM core_app_build WHERE environment = $1 ORDER BY build_number DESC, platform LIMIT $2`,
              [environment, limit],
            ),
          );
          return result.rows;
        },
        async insert(record) {
          await db.batch([
            raw(
              `INSERT INTO core_app_build (${APP_BUILD_COLUMNS.join(", ")}) VALUES (${APP_BUILD_COLUMNS.map((_, i) => `$${i + 1}`).join(", ")})`,
              APP_BUILD_COLUMNS.map((c) => record[c]),
            ),
          ]);
        },
      };
    },
    async saveRun(run: RunRecord) {
      single();
      const columns = Object.keys(run) as (keyof RunRecord)[];
      const values = columns.map((c) =>
        c === "preflight" && run.preflight !== null ? run.preflight : run[c],
      );
      await db.batch([
        raw(
          `INSERT INTO core_update_runs (${columns.join(", ")}) VALUES (${columns
            .map((c, i) => (c === "preflight" ? `$${i + 1}::jsonb` : `$${i + 1}`))
            .join(", ")}) ON CONFLICT (id) DO UPDATE SET ${columns
            .filter((c) => c !== "id")
            .map((c) => `${c} = excluded.${c}`)
            .join(", ")}`,
          values,
        ),
      ]);
    },
    async runs(limit = 10) {
      if (options.fleet || !(await schemaExists(db, schema))) return [];
      const result = await db.query.executeQuery<RunRecord & { preflight: unknown }>(
        raw("SELECT * FROM core_update_runs ORDER BY started_at DESC LIMIT $1", [
          Math.max(1, Math.min(100, limit)),
        ]),
      );
      return result.rows.map((row) => ({
        ...row,
        preflight:
          row.preflight === null || typeof row.preflight === "string"
            ? (row.preflight as string | null)
            : JSON.stringify(row.preflight),
      }));
    },
    close,
  };
}

/**
 * The deployment database of a connection string, for `cos`: a small pool of its own, ended by
 * `close`. A connection's error is reported without the string (pg's messages name the host at
 * most).
 */
export function openPostgresDeployment(
  connectionString: string,
  options: PostgresDeploymentOptions,
): DeploymentDatabase {
  const pool = createPostgresPool(connectionString, { max: 2 });
  return postgresDeployment(pool, options, async () => {
    await pool.end();
  });
}

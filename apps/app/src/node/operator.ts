// The operator process (stage 70 step 4, ADR 0618 on AWS): the host image run once by `cos` through
// SSM (`docker run --rm … <image> operator <command>`), the only process that writes the registry
// and makes or changes a client's schema. It replaces the operator's Worker: what it does is the
// same code (`@composable-os/db`'s operator, postgres-fleet and postgres-operator), over a pool of
// the fleet's Postgres instead of Hyperdrive, with the Postgres files of the image's own release
// (packages/db/postgres, copied into the image) instead of files bundled as text.
//
//   prepare      the fleet's database made if it is not there, its extensions schema, the
//                registry's schema (idempotent)
//   preflight    for each client of this environment: the migrations its schema has that this
//                release does not know (the database is newer), and its active runtime extensions
//                on a contract this release does not run (`--supported 1,2`)
//   migrate      `prepare`, then each client of this environment: its schema made from the baseline
//                when it has none, then every file after the baseline it has not recorded, in one
//                transaction under its lock (a failure leaves that client's schema as it was and the
//                others go on); its version recorded in the registry
//   clients      the clients of this environment, by id and status
//   op           one operator action as the operator's Worker took it (`{ "action": … }` on stdin),
//                for the client commands over SSM (stage 70 step 5)
//
// Each prints one line `COS-RESULT <json>` on stdout, which `cos` reads back from the command's
// output; everything else it prints is for the person. It exits 1 when what it was asked failed
// (a client's migration among them), 2 when it was asked wrongly.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { createPostgresPool } from "@composable-os/db/postgres";
import { baselineFrom, splitPostgresStatements } from "@composable-os/db/postgres-files";
import {
  clientDatabase,
  clientSchemaName,
  createClientSchema,
  hyperdriveConnection,
  pooledDatabase,
  prepareFleetDatabase,
  registryDb,
} from "@composable-os/db/postgres-fleet";
import {
  expectedVersion,
  migrateClientSchema,
  type PostgresMigration,
  postgresLevel,
  registryStatements,
} from "@composable-os/db/postgres-operator";
import { listClients, recordSchemaVersion } from "@composable-os/db/registry-writes";

/** The line `cos` reads an operator command's answer from. */
export const RESULT_PREFIX = "COS-RESULT ";

export const OPERATOR_COMMANDS = ["prepare", "preflight", "migrate", "clients", "op"] as const;
export type OperatorCommand = (typeof OPERATOR_COMMANDS)[number];

export interface OperatorSettings {
  /** The fleet's database, as the administrative role (DATABASE_URL). */
  databaseUrl: string;
  /** `live` or `staging` (COS_HOST_ENVIRONMENT): only this environment's clients are touched. */
  environment: string;
  /** Where the image keeps packages/db/postgres (COS_POSTGRES_DIR). */
  postgresDir: string;
}

/** The Postgres files of the release, by their path under packages/db/postgres. */
export function readPostgresDir(dir: string): Record<string, string> {
  const out: Record<string, string> = {};
  const walk = (at: string) => {
    for (const name of readdirSync(at).sort()) {
      const path = join(at, name);
      if (statSync(path).isDirectory()) walk(path);
      else if (name.endsWith(".sql"))
        out[relative(dir, path).split(sep).join("/")] = readFileSync(path, "utf8");
    }
  };
  walk(dir);
  return out;
}

/** The migrations after the baseline, in name order, each split into its statements. */
export function releaseMigrations(files: Readonly<Record<string, string>>): PostgresMigration[] {
  return Object.keys(files)
    .filter((name) => /^migrations\/\d{4}_[\w.-]+\.sql$/.test(name))
    .sort()
    .map((name) => ({
      name: name.slice("migrations/".length),
      queries: splitPostgresStatements(files[name] as string),
    }));
}

/** The database's name in a connection string, and the same string naming `postgres` instead. */
function maintenanceUrl(databaseUrl: string): { database: string; url: string } {
  const url = new URL(databaseUrl);
  const database = decodeURIComponent(url.pathname.replace(/^\//, ""));
  if (!/^[a-z][a-z0-9_]{0,62}$/.test(database)) {
    throw new OperatorUsage(
      `DATABASE_URL names no database cos can make (${JSON.stringify(database)})`,
    );
  }
  url.pathname = "/postgres";
  return { database, url: url.toString() };
}

export class OperatorUsage extends Error {}

/** Makes the fleet's database if the server has none of that name. */
async function ensureDatabase(databaseUrl: string): Promise<"made" | "there"> {
  const { database, url } = maintenanceUrl(databaseUrl);
  const pool = createPostgresPool(url, { max: 1 });
  try {
    const found = await pool.query("SELECT 1 FROM pg_database WHERE datname = $1", [database]);
    if (found.rowCount) return "there";
    try {
      await pool.query(`CREATE DATABASE "${database}"`);
    } catch (error) {
      // Two operators at once: the other made it.
      if ((error as { code?: string }).code !== "42P04") throw error;
      return "there";
    }
    return "made";
  } finally {
    await pool.end();
  }
}

interface ClientOutcome {
  client: string;
  made: boolean;
  applied: string[];
  failed: { name: string | null; error: string } | null;
  schemaVersion: number | null;
}

/**
 * Runs one operator command and returns its answer and whether it succeeded. `input` is what was
 * given on stdin (the `op` command's action).
 */
export async function runOperator(
  settings: OperatorSettings,
  command: string,
  args: readonly string[],
  input: string,
): Promise<{ ok: boolean; result: unknown }> {
  if (!(OPERATOR_COMMANDS as readonly string[]).includes(command)) {
    throw new OperatorUsage(`operator commands: ${OPERATOR_COMMANDS.join(", ")} (got ${command})`);
  }
  if (settings.environment !== "live" && settings.environment !== "staging") {
    throw new OperatorUsage("COS_HOST_ENVIRONMENT must be live or staging");
  }
  const files = readPostgresDir(settings.postgresDir);
  const registrySql = files["registry.sql"];
  if (!registrySql) throw new OperatorUsage(`${settings.postgresDir} holds no registry.sql`);
  const database =
    command === "prepare" || command === "migrate"
      ? await ensureDatabase(settings.databaseUrl)
      : null;
  const { binding, pool, close } = pooledDatabase(settings.databaseUrl, { max: 2 });
  const connection = hyperdriveConnection(binding);
  try {
    if (command === "op") return await operatorAction(settings, binding, files, input);
    const prepared =
      command === "prepare" || command === "migrate"
        ? await prepareFleetDatabase(connection, registrySql)
        : null;
    if (command === "prepare") {
      return { ok: true, result: { database, registry: prepared?.registry } };
    }
    const registry = registryStatements(registryDb(connection));
    const clients = (await listClients(registry)).filter(
      (c) => c.environment === settings.environment,
    );
    if (command === "clients") {
      return {
        ok: true,
        result: { clients: clients.map((c) => ({ id: c.id, status: c.status })) },
      };
    }
    const migrations = releaseMigrations(files);
    const baseline = baselineFrom(files);
    const expected = expectedVersion(baseline.version, migrations);
    if (command === "preflight") {
      const supported = supportedContracts(args);
      const known = new Set(migrations.map((m) => m.name));
      const out = [];
      for (const client of clients) {
        const db = clientDatabase(connection, client.id);
        const level = await postgresLevel(db, expected);
        const applied = await appliedMigrations(pool, client.id);
        const unknown = applied.filter(
          (n) => /^\d{4}_/.test(n) && !known.has(n) && !/_baseline\.sql$/.test(n),
        );
        const extensions =
          level.schemaVersion === null ? [] : await runtimeExtensions(pool, client.id);
        out.push({
          client: client.id,
          schema: level.schemaVersion !== null,
          unknownMigrations: unknown,
          pending: migrations.map((m) => m.name).filter((n) => !applied.includes(n)),
          incompatible: extensions
            .filter((e) => supported !== null && !supported.includes(e.contractVersion))
            .map((e) => ({ id: e.id, contractVersion: e.contractVersion, status: e.status })),
        });
      }
      return { ok: true, result: { clients: out } };
    }
    // migrate: every client, each all or nothing; one failing does not stop the others.
    const outcomes: ClientOutcome[] = [];
    for (const client of clients) {
      const db = clientDatabase(connection, client.id);
      let made = false;
      try {
        const level = await postgresLevel(db, baseline.version);
        if (level.schemaVersion === null) {
          await createClientSchema(connection, client.id, baseline);
          made = true;
        }
        const report = await migrateClientSchema(db, migrations, { expected });
        const schemaVersion = report.failed ? null : report.level.schemaVersion;
        if (!report.failed) await recordSchemaVersion(registry, client.id, schemaVersion);
        outcomes.push({
          client: client.id,
          made,
          applied: report.applied,
          failed: report.failed,
          schemaVersion,
        });
      } catch (error) {
        outcomes.push({
          client: client.id,
          made,
          applied: [],
          failed: { name: null, error: (error as Error).message },
          schemaVersion: null,
        });
      }
    }
    for (const o of outcomes) {
      const what = o.failed
        ? `FAILED at ${o.failed.name ?? "its schema"}: ${o.failed.error} (its schema left as it was)`
        : `${o.made ? "schema made; " : ""}${o.applied.length ? `applied ${o.applied.join(", ")}` : "nothing to apply"}`;
      console.log(`  ${o.client}: ${what}`);
    }
    return {
      ok: outcomes.every((o) => !o.failed),
      result: { database, registry: prepared?.registry, expected, clients: outcomes },
    };
  } finally {
    await close();
  }
}

function supportedContracts(args: readonly string[]): number[] | null {
  const at = args.indexOf("--supported");
  if (at < 0) return null;
  const list = (args[at + 1] ?? "").split(",").map(Number);
  if (!list.length || list.some((n) => !Number.isInteger(n) || n < 1)) {
    throw new OperatorUsage("--supported takes the contract numbers the release runs, 1,2");
  }
  return list;
}

/** Reads of a client's schema, by its qualified name, over the operator's own pool. */
type Reader = { query<R>(text: string, values?: unknown[]): Promise<{ rows: R[] }> };

async function appliedMigrations(pool: Reader, client: string): Promise<string[]> {
  const schema = clientSchemaName(client);
  const table = await pool.query<{ made: boolean }>("SELECT to_regclass($1) IS NOT NULL AS made", [
    `"${schema}".core_migrations`,
  ]);
  if (table.rows[0]?.made !== true) return [];
  const rows = await pool.query<{ name: string }>(
    `SELECT name FROM "${schema}".core_migrations ORDER BY id`,
  );
  return rows.rows.map((r) => r.name);
}

async function runtimeExtensions(
  pool: Reader,
  client: string,
): Promise<{ id: string; status: string; contractVersion: number }[]> {
  const rows = await pool.query<{ id: string; status: string; contract: unknown }>(
    `SELECT id, status, (manifest::jsonb ->> 'contractVersion')::bigint AS contract FROM "${clientSchemaName(client)}".core_extensions WHERE source = 'runtime' AND status = 'active'`,
  );
  return rows.rows.map((row) => ({
    id: row.id,
    status: row.status,
    contractVersion: Number(row.contract ?? 0),
  }));
}

/** `op`: one action through the operator's own handler, as the operator's Worker answered it. */
async function operatorAction(
  settings: OperatorSettings,
  binding: { connectionString: string },
  files: Readonly<Record<string, string>>,
  input: string,
): Promise<{ ok: boolean; result: unknown }> {
  const { operatorFetch } = await import("@composable-os/db/operator");
  let body: unknown;
  try {
    body = JSON.parse(input);
  } catch {
    throw new OperatorUsage("op takes one JSON action on stdin");
  }
  // A token of this process's own: the handler's check is for a caller over the network, and
  // here the caller is the process itself.
  const token = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64url");
  const env = {
    COS_REGISTRY: "postgres",
    HYPERDRIVE: binding,
    COS_HOST_ENVIRONMENT: settings.environment,
    COS_OPERATOR_TOKEN: token,
    // Files and exports are the client commands' (step 5), with the fleet's bucket.
    BLOBS: unavailableBucket,
    EXPORTS: unavailableBucket,
  };
  const response = await operatorFetch(
    new Request("http://operator/op", {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
    env as unknown as Parameters<typeof operatorFetch>[1],
    { postgres: { baseline: baselineFrom(files), registrySql: files["registry.sql"] as string } },
  );
  const result = (await response.json()) as unknown;
  return { ok: response.ok, result };
}

/** The buckets the `op` actions on files need: stage 70 step 5 gives them the fleet's bucket. */
const unavailableBucket = new Proxy(
  {},
  {
    get() {
      throw new Error(
        "files and exports go through the client commands over SSM (stage 70 step 5)",
      );
    },
  },
);

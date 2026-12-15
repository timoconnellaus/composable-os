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
//                for the client commands over SSM (stage 70 step 5); `"migrations": "release"`
//                names this release's own migrations, which `cos` never sends (they are too big
//                for a command's text)
//   registry     the client commands' registry statements over SSM (stage 70 step 5): one
//                statement, or several as one transaction (`{ statements, batch }` on stdin,
//                operator-wire.ts); only this process writes the registry
//   release      what this release's Postgres files are: its migrations' names, the breaking ones
//                (BREAKING_MARK) and the baseline's version
//   serve        (cos.mjs) the same commands as requests on a Unix socket, for one client command
//                of `cos`'s many calls: started by the first call, gone after a quiet minute
//
// Each prints one line `COS-RESULT <json>` on stdout, which `cos` reads back from the command's
// output; everything else it prints is for the person. It exits 1 when what it was asked failed
// (a client's migration among them), 2 when it was asked wrongly.
import { readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { join, relative, sep } from "node:path";
import type { Bucket } from "@composable-os/db/bucket";
import {
  fromWire,
  RELEASE_MIGRATIONS,
  type RegistryAnswer,
  type RegistryRequest,
  toWire,
} from "@composable-os/db/operator-wire";
import { createPostgresPool } from "@composable-os/db/postgres";
import {
  baselineFrom,
  isBreakingMigration,
  splitPostgresStatements,
} from "@composable-os/db/postgres-files";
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
import type { S3BucketSettings } from "@composable-os/db/s3-bucket";

/** The line `cos` reads an operator command's answer from. */
export const RESULT_PREFIX = "COS-RESULT ";

export const OPERATOR_COMMANDS = [
  "prepare",
  "preflight",
  "migrate",
  "clients",
  "op",
  "registry",
  "release",
] as const;
export type OperatorCommand = (typeof OPERATOR_COMMANDS)[number];

export interface OperatorSettings {
  /** The fleet's database, as the administrative role (DATABASE_URL). */
  databaseUrl: string;
  /** `live` or `staging` (COS_HOST_ENVIRONMENT): only this environment's clients are touched. */
  environment: string;
  /** Where the image keeps packages/db/postgres (COS_POSTGRES_DIR). */
  postgresDir: string;
  /**
   * The fleet's bucket (COS_BUCKET and the rest, as the host reads them): a client's files, and
   * under `exports/` its exports (`cos client export`, and `remove`'s export kept 90 days). Absent:
   * the `op` actions on files and exports are refused.
   */
  bucket?: S3BucketSettings | null;
}

/** Where a fleet's exports are in its bucket (the module's lifecycle rule keeps them 90 days). */
export const EXPORTS_PREFIX = "exports/";

/** A bucket seen under a key prefix: keys in and out are without it. */
export function prefixedBucket(bucket: Bucket, prefix: string): Bucket {
  return {
    head: (key) => bucket.head(`${prefix}${key}`).then((o) => o && { ...o, key }),
    get: (key) => bucket.get(`${prefix}${key}`).then((o) => o && Object.assign(o, { key })),
    put: (key, value, options) =>
      bucket.put(`${prefix}${key}`, value, options).then((o) => o && { ...o, key }),
    delete: (keys) =>
      bucket.delete((Array.isArray(keys) ? keys : [keys]).map((k) => `${prefix}${k}`)),
    async list(options = {}) {
      const listed = await bucket.list({ ...options, prefix: `${prefix}${options.prefix ?? ""}` });
      return {
        ...listed,
        objects: listed.objects.map((o) => ({ ...o, key: o.key.slice(prefix.length) })),
      };
    },
  };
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

/** The names of the release's breaking migrations (BREAKING_MARK), in name order. */
export function breakingMigrations(files: Readonly<Record<string, string>>): string[] {
  return Object.keys(files)
    .filter((name) => /^migrations\/\d{4}_[\w.-]+\.sql$/.test(name))
    .filter((name) => isBreakingMigration(files[name] as string))
    .sort()
    .map((name) => name.slice("migrations/".length));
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
  if (command === "release") {
    return {
      ok: true,
      result: {
        migrations: releaseMigrations(files).map((m) => m.name),
        breaking: breakingMigrations(files),
        baseline: baselineFrom(files).version,
      },
    };
  }
  const database =
    command === "prepare" || command === "migrate"
      ? await ensureDatabase(settings.databaseUrl)
      : null;
  const { binding, pool, close } = pooledDatabase(settings.databaseUrl, { max: 2 });
  const connection = hyperdriveConnection(binding);
  try {
    if (command === "op") return await operatorAction(settings, binding, files, input);
    if (command === "registry") return await registryCommand(connection, input);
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
      const breaking = new Set(breakingMigrations(files));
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
          breaking: migrations
            .map((m) => m.name)
            .filter((n) => !applied.includes(n) && breaking.has(n)),
          incompatible: extensions
            .filter((e) => supported !== null && !supported.includes(e.contractVersion))
            .map((e) => ({ id: e.id, contractVersion: e.contractVersion, status: e.status })),
        });
      }
      return { ok: true, result: { clients: out, breaking: [...breaking] } };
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
  // `cos` names this release's own migrations rather than sending every file's text.
  if (
    body &&
    typeof body === "object" &&
    (body as { migrations?: unknown }).migrations === RELEASE_MIGRATIONS
  ) {
    body = { ...(body as object), migrations: releaseMigrations(files) };
  }
  // A token of this process's own: the handler's check is for a caller over the network, and
  // here the caller is the process itself.
  const token = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64url");
  const env = {
    COS_REGISTRY: "postgres",
    HYPERDRIVE: binding,
    COS_HOST_ENVIRONMENT: settings.environment,
    COS_OPERATOR_TOKEN: token,
    // Files and exports: the fleet's bucket, exports under their prefix.
    ...(await fleetBuckets(settings)),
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

/** No bucket named (a test, a box before COS_BUCKET): the `op` actions on files refused. */
const unavailableBucket = new Proxy(
  {},
  {
    get() {
      throw new Error("this operator has no bucket (COS_BUCKET is not set)");
    },
  },
);

async function fleetBuckets(
  settings: OperatorSettings,
): Promise<{ BLOBS: Bucket; EXPORTS: Bucket }> {
  if (!settings.bucket) {
    return { BLOBS: unavailableBucket as Bucket, EXPORTS: unavailableBucket as Bucket };
  }
  const { s3Bucket } = await import("@composable-os/db/s3-bucket");
  const blobs = s3Bucket(settings.bucket);
  return { BLOBS: blobs, EXPORTS: prefixedBucket(blobs, EXPORTS_PREFIX) };
}

/**
 * `registry`: the client commands' statements on the registry (stage 70 step 5), run by this
 * process, the only one that writes it. One statement answers its rows; several are one
 * transaction holding the registry's lock (`registryStatements`' batch), all or none.
 */
async function registryCommand(
  connection: Parameters<typeof registryDb>[0],
  input: string,
): Promise<{ ok: boolean; result: unknown }> {
  let request: RegistryRequest;
  try {
    request = fromWire(JSON.parse(input)) as RegistryRequest;
  } catch {
    throw new OperatorUsage("registry takes { statements, batch } on stdin");
  }
  const statements = Array.isArray(request?.statements) ? request.statements : [];
  if (
    !statements.length ||
    statements.some((s) => typeof s?.sql !== "string" || !Array.isArray(s.values))
  ) {
    throw new OperatorUsage("registry takes { statements: [{ sql, values }], batch }");
  }
  const registry = registryStatements(registryDb(connection));
  const prepared = statements.map((s) => registry.prepare(s.sql).bind(...s.values));
  if (request.batch) {
    await registry.batch(prepared);
    const answers: RegistryAnswer[] = prepared.map(() => ({ results: [], changes: 0 }));
    return { ok: true, result: { answers } };
  }
  if (prepared.length !== 1) throw new OperatorUsage("one statement, or a batch");
  const ran = await (prepared[0] as (typeof prepared)[number]).all();
  const answers: RegistryAnswer[] = [
    { results: toWire(ran.results) as unknown[], changes: ran.meta.changes },
  ];
  return { ok: true, result: { answers } };
}

/** How long `serve` waits for another request before it ends (a client command's calls are close). */
export const SERVE_IDLE_MS = 60_000;

/**
 * `serve`: the operator's commands as requests on a Unix socket (`POST /` of `{ command, args,
 * input }`, answered `{ ok, result }` or `{ ok: false, error }`), one at a time, for the many calls
 * of one client command: each is then one SSM command and no process start. It ends after
 * `idleMs` with no request, or on SIGTERM. Only root on the box reaches the socket (its directory
 * is the containers' user's, mode 0700).
 */
export function serveOperator(
  settings: OperatorSettings,
  socket: string,
  idleMs = SERVE_IDLE_MS,
): Promise<void> {
  rmSync(socket, { force: true });
  let queue: Promise<unknown> = Promise.resolve();
  let timer: ReturnType<typeof setTimeout> | null = null;
  return new Promise((resolve, reject) => {
    const server = createServer((request, response) => {
      const chunks: Buffer[] = [];
      request.on("data", (c: Buffer) => chunks.push(c));
      request.on("end", () => {
        queue = queue.then(async () => {
          let answer: { ok: boolean; result?: unknown; error?: string; usage?: boolean };
          try {
            const call = JSON.parse(Buffer.concat(chunks).toString("utf8")) as {
              command?: unknown;
              args?: unknown;
              input?: unknown;
            };
            const args = Array.isArray(call.args) ? call.args.map(String) : [];
            answer = await runOperator(
              settings,
              String(call.command ?? ""),
              args,
              typeof call.input === "string" ? call.input : "",
            );
          } catch (error) {
            answer = {
              ok: false,
              error: (error as Error).message,
              usage: error instanceof OperatorUsage,
            };
          }
          response.writeHead(200, { "content-type": "application/json" });
          response.end(JSON.stringify(answer));
          idle();
        });
      });
    });
    const stop = () => {
      server.close(() => {
        rmSync(socket, { force: true });
        resolve();
      });
    };
    const idle = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(stop, idleMs);
    };
    process.once("SIGTERM", stop);
    server.on("error", reject);
    server.listen(socket, () => {
      console.log(`cos operator: serving on ${socket}`);
      idle();
    });
  });
}

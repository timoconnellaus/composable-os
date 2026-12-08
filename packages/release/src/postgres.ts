// A deployment on Postgres (stage 67 step 12, ADR 1101): what the deploy engine adds to a
// deployment whose state has `postgres`, and to no other. Until the switch (step 14) a deployment
// is on D1 or on Postgres, never both: on Postgres no D1 database is made or bound.
//
// - **The connection string is a secret input, never kept.** The installer gives it (`cos` reads
//   it from COS_DATABASE_URL or asks for it hidden, never from a flag); the engine sends its
//   parts to Hyperdrive, which keeps the password and never answers it back. The deployment state
//   records the configuration's id and name and where the Workers are placed: no host, user or
//   password. `describeOrigin` is the only text made from it, and it names no secret.
// - **Hyperdrive, made or adopted by name** (the deployment's database name), its origin set
//   again on every install and upgrade, so a changed password is taken up.
// - **The database is made ready before any Worker takes traffic** (docs/research/
//   postgres-through-hyperdrive.md, 3): the caller's `DeploymentDatabase.prepare`, then the
//   migrations, then the Workers.
// - **Placement beside the database** (the same note, 4): every Worker that binds HYPERDRIVE is
//   placed in the database's cloud region when its host names one (Neon, RDS), else probed from
//   its host.
// - **Bindings:** HYPERDRIVE on the app and the runner (and on a fleet the operator's Worker and
//   cos-front), with `COS_DATABASE`/`COS_SCHEMA` for one client or `COS_REGISTRY` for a fleet; no
//   D1 binding at all.
import type { CloudflareClient, HyperdriveOrigin } from "./cloudflare.ts";
import type { ManifestBinding, ReleaseManifest, WorkerEntry } from "./manifest.ts";

/** The binding every Worker that reaches the database has. */
export const HYPERDRIVE_BINDING = "HYPERDRIVE";
/** `"postgres"` on a single-client deployment on Postgres (packages/db's client environment). */
export const DATABASE_VAR = "COS_DATABASE";
/** The one client's schema on a single-client deployment on Postgres. */
export const SCHEMA_VAR = "COS_SCHEMA";
/** `"postgres"` on a fleet on Postgres (packages/db's `registryKind`). */
export const REGISTRY_VAR = "COS_REGISTRY";
export const POSTGRES = "postgres";
/** The schema a single-client deployment's records are in (one schema, as a fleet's client). */
export const SINGLE_CLIENT_SCHEMA = "host";
/** Where a fleet's own deployment state is kept: a schema of its own, no client's. */
export const DEPLOYMENT_SCHEMA = "deployment";
/** The environment variable `cos` reads the connection string from. */
export const DATABASE_URL_ENV = "COS_DATABASE_URL";

/** Where the Workers that reach the database run (Cloudflare's `placement`). */
export type WorkerPlacement = { region: string } | { host: string } | { mode: "smart" };

/** What a deployment on Postgres chose, kept in its state. No part of the connection string. */
export interface PostgresState {
  /** The Hyperdrive configuration the Workers bind (made or adopted by name). */
  hyperdrive: { id: string; name: string };
  /** A single-client deployment's schema (`host`); absent on a fleet (a schema per client). */
  schema?: string;
  /** Where the Workers that bind HYPERDRIVE are placed; absent: Cloudflare's default. */
  placement?: WorkerPlacement;
}

/** Refused before anything is made: a connection string `cos` cannot use, said without it. */
export class ConnectionStringError extends Error {}

/**
 * The parts of a Postgres connection string, for Hyperdrive. The message of every refusal names
 * the part that is wrong and never the string. Query parameters (`sslmode`, …) are dropped:
 * Hyperdrive always reaches the origin over TLS.
 */
export function parseConnectionString(text: string): HyperdriveOrigin {
  let url: URL;
  try {
    url = new URL(text.trim());
  } catch {
    throw new ConnectionStringError(
      "The Postgres connection string is not a URL (postgres://user:password@host:port/database)",
    );
  }
  const scheme = url.protocol.replace(/:$/, "");
  if (scheme !== "postgres" && scheme !== "postgresql") {
    throw new ConnectionStringError("The Postgres connection string must start postgres://");
  }
  const user = decodeURIComponent(url.username);
  const password = decodeURIComponent(url.password);
  const database = decodeURIComponent(url.pathname.replace(/^\//, ""));
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (!host) throw new ConnectionStringError("The Postgres connection string names no host");
  if (!user) throw new ConnectionStringError("The Postgres connection string names no user");
  if (!password) {
    throw new ConnectionStringError("The Postgres connection string has no password");
  }
  // The redactor ignores short values (a short one would blank out common words), so a password
  // that short could be printed; Neon's and RDS's are far longer.
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new ConnectionStringError(
      `The Postgres connection string's password is shorter than ${MIN_PASSWORD_LENGTH} characters: use a longer one (cos would not be able to keep it out of its output)`,
    );
  }
  if (!database || database.includes("/")) {
    throw new ConnectionStringError("The Postgres connection string names no database");
  }
  const port = url.port ? Number(url.port) : 5432;
  return { scheme, host, port, database, user, password };
}

/** The shortest password accepted: the redactor ignores shorter values. */
export const MIN_PASSWORD_LENGTH = 8;

/** The secret parts of a connection string, for a redactor: the whole string and the password. */
export function connectionStringSecrets(text: string): string[] {
  const out = [text, text.trim()];
  try {
    const url = new URL(text.trim());
    if (url.password) out.push(url.password, decodeURIComponent(url.password));
  } catch {
    // Not a URL: the whole string is all there is to hide.
  }
  return [...new Set(out.filter((s) => s.length >= 4))];
}

/** A Postgres origin said without a secret: the database's name and its provider's region. */
export function describeOrigin(origin: Pick<HyperdriveOrigin, "host" | "database">): string {
  const region = regionOf(origin.host);
  return `database ${origin.database}${region ? ` in ${region}` : ""}`;
}

/**
 * The cloud region a database's host names, as Cloudflare's placement takes it
 * (`aws:ap-southeast-2`): Neon (`ep-….ap-southeast-2.aws.neon.tech`) and RDS
 * (`….ap-southeast-2.rds.amazonaws.com`). Null for any other host.
 */
export function regionOf(host: string): string | null {
  const h = host.toLowerCase();
  const neon = /\.([a-z]{2}-[a-z]+-\d)\.(aws|azure)\.neon\.tech$/.exec(h);
  if (neon) return `${neon[2]}:${neon[1]}`;
  const rds = /\.([a-z]{2}-[a-z]+-\d)\.rds\.amazonaws\.com$/.exec(h);
  if (rds) return `aws:${rds[1]}`;
  return null;
}

/**
 * Where the Workers that reach the database run: its cloud region when the host names one, else
 * placed by probing the host itself. A local or private host (no dot, localhost, an address in a
 * private range) gets no placement.
 */
export function placementFor(
  origin: Pick<HyperdriveOrigin, "host" | "port">,
): WorkerPlacement | undefined {
  const region = regionOf(origin.host);
  if (region) return { region };
  const h = origin.host.toLowerCase();
  const local =
    !h.includes(".") ||
    h === "localhost" ||
    /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(h);
  return local ? undefined : { host: `${origin.host}:${origin.port}` };
}

/**
 * Finds the deployment's Hyperdrive configuration by name and points it at `origin`, or makes
 * it. Logs the name and whether it was made, never the origin.
 */
export async function provisionHyperdrive(
  api: CloudflareClient,
  accountId: string,
  name: string,
  origin: HyperdriveOrigin,
  log: (line: string) => void = () => {},
): Promise<{ id: string; name: string; made: boolean }> {
  const existing = (await api.listHyperdrive(accountId)).find((h) => h.name === name);
  if (existing) {
    await api.updateHyperdrive(accountId, existing.id, name, origin);
    log(`  Hyperdrive ${name}: exists, pointed at the ${describeOrigin(origin)}`);
    return { id: existing.id, name, made: false };
  }
  const made = await api.createHyperdrive(accountId, name, origin);
  log(`  Hyperdrive ${name}: created, for the ${describeOrigin(origin)}`);
  return { id: made.id, name, made: true };
}

/** The Workers of a deployment on Postgres that reach the database through HYPERDRIVE. */
export function reachesDatabase(
  worker: Pick<WorkerEntry, "role" | "package">,
  fleet: boolean,
): boolean {
  if (worker.role === "app" || worker.role === "runner") return true;
  // On a fleet: the operator's Worker (the registry and clients' schemas) and cos-front (the
  // registry, to look a hostname up).
  return fleet && (worker.package === "apps/operator" || worker.package === "apps/front");
}

/**
 * A Worker's bindings on a deployment on Postgres: every D1 binding (`DB`, `DRAFT_DB`, a fleet's
 * `REGISTRY`) dropped, and on a Worker that reaches the database the HYPERDRIVE binding and the
 * var that says where the records are. Bindings of a deployment on D1 are returned unchanged.
 */
export function postgresBindings(
  worker: WorkerEntry,
  bindings: ManifestBinding[],
  postgres: PostgresState | undefined,
  fleet: boolean,
): ManifestBinding[] {
  if (!postgres) return bindings;
  const own = new Set([HYPERDRIVE_BINDING, DATABASE_VAR, SCHEMA_VAR, REGISTRY_VAR]);
  const out = bindings.filter((b) => b.type !== "d1" && !own.has(b.name));
  if (!reachesDatabase(worker, fleet)) return out;
  out.push({ type: "hyperdrive", name: HYPERDRIVE_BINDING, id: postgres.hyperdrive.id });
  if (fleet) {
    out.push({ type: "plain_text", name: REGISTRY_VAR, text: POSTGRES });
  } else {
    out.push(
      { type: "plain_text", name: DATABASE_VAR, text: POSTGRES },
      { type: "plain_text", name: SCHEMA_VAR, text: postgres.schema ?? SINGLE_CLIENT_SCHEMA },
    );
  }
  return out;
}

/** The placement a Worker is uploaded with on a deployment on Postgres, if any. */
export function workerPlacement(
  worker: WorkerEntry,
  postgres: PostgresState | undefined,
  fleet: boolean,
): WorkerPlacement | undefined {
  if (!postgres?.placement || !reachesDatabase(worker, fleet)) return undefined;
  return postgres.placement;
}

/**
 * The Hyperdrive configuration's name: the deployment's database name (what its D1 database is
 * named on D1), so a deployment is found by the same name on either.
 */
export function hyperdriveName(
  manifest: ReleaseManifest,
  names: Record<string, string> | undefined,
): string {
  const bound = manifest.workers
    .flatMap((w) => w.bindings ?? [])
    .find((b) => b.type === "d1" && b.name === "DB") as { database_id?: string } | undefined;
  const d1 =
    manifest.resources.find((r) => r.type === "d1" && r.placeholder === bound?.database_id) ??
    manifest.resources.find((r) => r.type === "d1");
  if (!d1) throw new Error("the release names no database");
  return names?.[d1.name] ?? d1.name;
}

/** Whether a release can be installed on Postgres: it carries the Postgres baseline. */
export function hasPostgresFiles(manifest: ReleaseManifest): boolean {
  return Boolean(manifest.postgres?.some((f) => f.name === "baseline.sql"));
}

// The self-updater's runtime in the app (ADR 0054, ADR 0164): the UpdaterRuntime port update.*
// operations call. It reads public GitHub Releases (no telemetry, ADR 0166) and, with the scoped
// token stored as the COS_UPDATE_TOKEN secret, drives the Cloudflare API with the same code as
// `cos upgrade` (@composable-os/release). Downloads are verified (SHA256SUMS + build attestation) before
// anything is deployed, so a tampered bundle is refused here exactly as in the CLI.
import type { UpdaterRuntime } from "@composable-os/core";
import type { CrmDb } from "@composable-os/db";
import { hyperdriveConnection } from "@composable-os/db/postgres-fleet";
import { host as activeHost } from "@composable-os/hosts/active";
import type { HostDefinition } from "@composable-os/product";
import {
  appliedMigrationsOfRun,
  BACKUP_NEEDED,
  CloudflareClient,
  type DeploymentDatabase,
  type DeploymentState,
  d1ApiMigrations,
  databaseIdOf,
  fetchReleaseManifest,
  fetchVerifiedRelease,
  type GitHubOptions,
  getRelease,
  isVersion,
  listReleases,
  type ReleaseBundle,
  runRollback,
  runUpdate,
  SINGLE_CLIENT_SCHEMA,
} from "@composable-os/release";
import { postgresDeployment } from "@composable-os/release/postgres-database";
import { runner } from "./runner.ts";

export interface UpdaterEnv {
  DB: D1Database | CrmDb;
  RUNNER?: Fetcher;
  COS_RELEASE_VERSION?: string;
  COS_RELEASE_REPO?: string;
  COS_ACCOUNT_ID?: string;
  /** Optional scoped Cloudflare API token (a secret). Without it, updates use the CLI. */
  COS_UPDATE_TOKEN?: string;
  /** On Postgres (stage 67): the database, through Hyperdrive, and the client's schema. */
  HYPERDRIVE?: Hyperdrive;
  COS_SCHEMA?: string;
}

/**
 * What `apply` and `rollback` are given beyond core's `UpdaterRuntime`, on Postgres (stage 67
 * step 12): the admin's confirmation that the provider's backup was taken before an update, and
 * that the database was restored from it before rolling back an update that applied migrations.
 * Absent (as `update.apply` and `update.rollback` pass them today), an update on Postgres is
 * refused before anything changes, as `cos upgrade` refuses without `--backup-taken`.
 */
export interface PostgresConfirmations {
  backupTaken?: boolean;
  databaseRestored?: boolean;
}

export interface UpdaterDeps {
  /** fetch for GitHub (tests: a fake GitHub). */
  githubFetch?: typeof fetch;
  githubApi?: string;
  /** fetch and base for the Cloudflare API (tests: a fake Cloudflare). */
  cloudflareFetch?: typeof fetch;
  cloudflareApi?: string;
  /** Post-switch smoke check; default checks the runner, the schema and /api/health. */
  smoke?: (hostname: string, version: string) => Promise<void>;
  /** The product this deployment is of; the build's own by default (tests: a fixture product). */
  product?: Pick<HostDefinition, "id" | "updateRepository" | "names">;
  /** On Postgres: the deployment's database (tests: `memoryDeployment`); HYPERDRIVE's by default. */
  database?: (state: DeploymentState) => DeploymentDatabase;
}

/**
 * A single client's deployment database on Postgres, through the app's HYPERDRIVE binding: the
 * same `DeploymentDatabase` `cos upgrade` opens with the connection string (its schema's
 * `core_install`, `core_update_runs` and `core_settings`; migrations by `migrateClientSchema`).
 */
function hyperdriveDeployment(env: UpdaterEnv, state: DeploymentState): DeploymentDatabase {
  if (!env.HYPERDRIVE) {
    throw new Error("this deployment is on Postgres and the app has no HYPERDRIVE binding");
  }
  if (state.fleet) throw new Error("a fleet is updated with cos fleet upgrade");
  return postgresDeployment(hyperdriveConnection(env.HYPERDRIVE), {
    fleet: false,
    schema: state.postgres?.schema ?? env.COS_SCHEMA ?? SINGLE_CLIENT_SCHEMA,
  });
}

/** On Postgres no D1 migration runs: the deployment database migrates (`runUpdate`). */
const NO_D1_MIGRATIONS = {
  async applied(): Promise<string[]> {
    return [];
  },
  async apply(): Promise<void> {
    throw new Error("a deployment on Postgres has no D1 database to migrate");
  },
};

/**
 * The default smoke check, from inside the Worker being replaced: the runner answers over its
 * service binding (which reaches the newly deployed runner), and the public /api/health of the
 * new app Worker reports the target version. A Worker cannot always fetch its own workers.dev
 * hostname, so an unreachable health URL is tolerated when the runner check passed.
 */
async function defaultSmoke(env: UpdaterEnv, hostname: string, version: string) {
  if (env.RUNNER) await runner({ RUNNER: env.RUNNER }).ping();
  let lastError = "";
  for (let attempt = 0; attempt < 10; attempt++) {
    try {
      const response = await fetch(`https://${hostname}/api/health`, {
        headers: { "cache-control": "no-cache" },
      });
      if (!response.headers.get("content-type")?.includes("json")) return;
      const body = (await response.json()) as { status?: string; version?: string };
      if (body.version === version && body.status === "ok") return;
      lastError = `health reports ${body.status} at ${body.version}`;
    } catch {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 3000));
  }
  throw new Error(`smoke check failed: ${lastError}`);
}

/** A run's preflight JSON with the migrations the update applied added (`appliedMigrationsOfRun`). */
function withApplied(preflight: string | null, applied: readonly string[] = []): string {
  let parsed: Record<string, unknown> = {};
  try {
    const value: unknown = preflight ? JSON.parse(preflight) : {};
    if (value && typeof value === "object") parsed = value as Record<string, unknown>;
  } catch {
    // A preflight that is not JSON is replaced by the record of what was applied.
  }
  return JSON.stringify({ ...parsed, applied: [...applied] });
}

export function updaterRuntimeFor(env: UpdaterEnv, deps: UpdaterDeps = {}): UpdaterRuntime {
  const host = deps.product ?? activeHost;
  const repository = env.COS_RELEASE_REPO || host.updateRepository;
  const currentVersion =
    env.COS_RELEASE_VERSION && isVersion(env.COS_RELEASE_VERSION) ? env.COS_RELEASE_VERSION : null;
  const github: GitHubOptions = {
    repository,
    product: host.id,
    ...(deps.githubApi ? { apiBase: deps.githubApi } : {}),
    ...(deps.githubFetch ? { fetch: deps.githubFetch } : {}),
  };
  const token = env.COS_UPDATE_TOKEN;
  const accountId = env.COS_ACCOUNT_ID;
  const canUpdate = Boolean(token && accountId && currentVersion);
  const api = () => {
    if (!token || !accountId) throw new Error("no update token is stored");
    return new CloudflareClient({
      token,
      ...(deps.cloudflareApi ? { apiBase: deps.cloudflareApi } : {}),
      ...(deps.cloudflareFetch ? { fetch: deps.cloudflareFetch } : {}),
    });
  };
  const verified = (version: string) => fetchVerifiedRelease(version, github);
  const smoke =
    deps.smoke ?? ((hostname: string, version: string) => defaultSmoke(env, hostname, version));
  const databaseOf =
    deps.database ?? ((state: DeploymentState) => hyperdriveDeployment(env, state));

  return {
    currentVersion,
    repository,
    canUpdate,
    listReleases: (channel) => listReleases(channel, github),
    async manifest(version) {
      try {
        return await fetchReleaseManifest(await getRelease(version, github), github);
      } catch {
        return null;
      }
    },
    async secretsSet(state: DeploymentState) {
      if (!canUpdate) return undefined;
      const client = api();
      const scripts = new Set((await client.listScripts(state.accountId)).map((s) => s.id));
      const out: Record<string, string[]> = {};
      for (const name of [host.names.app, host.names.runner, ...state.gatekeepers]) {
        const deployed = state.workerNames[name] ?? name;
        if (scripts.has(deployed)) out[name] = await client.listSecrets(state.accountId, deployed);
      }
      return out;
    },
    async apply({
      version,
      state,
      run,
      record,
      automations,
      backupTaken,
    }: Parameters<UpdaterRuntime["apply"]>[0] & PostgresConfirmations) {
      const postgres = Boolean(state.postgres);
      if (postgres && backupTaken !== true) {
        // Refused before anything is fetched or changed, as `cos upgrade` refuses.
        await record({
          ...run,
          status: "failed",
          step: "backup",
          error: BACKUP_NEEDED,
          finished_at: new Date().toISOString(),
        });
        return {
          status: "failed",
          from: run.from_version ?? state.version,
          to: version,
          bookmark: null,
          migrations: [],
          error: BACKUP_NEEDED,
        };
      }
      const client = api();
      // Refuses a bundle whose digest, SHA256SUMS or attestation does not check out.
      let target: Awaited<ReturnType<typeof verified>>;
      try {
        target = await verified(version);
      } catch (error) {
        const message = `Release ${version} failed verification: ${(error as Error).message}`;
        await record({
          ...run,
          status: "failed",
          step: "verify",
          error: message,
          finished_at: new Date().toISOString(),
        });
        return {
          status: "failed",
          from: run.from_version ?? state.version,
          to: version,
          bookmark: null,
          migrations: [],
          error: message,
        };
      }
      const database = postgres ? databaseOf(state) : null;
      const databaseId = database ? "" : databaseIdOf(target.bundle.manifest, state.resources);
      let previous: ReleaseBundle | null = null;
      const current = run;
      return runUpdate({
        api: client,
        state: { ...state, version: run.from_version ?? state.version },
        databaseId,
        target: target.bundle,
        targetDigest: target.digest,
        previous: async () => {
          if (!run.from_version) return null;
          previous ??= (await verified(run.from_version)).bundle;
          return previous;
        },
        migrations: database
          ? NO_D1_MIGRATIONS
          : d1ApiMigrations(client, state.accountId, databaseId),
        // On Postgres: the database, and the admin's confirmation of the provider's backup.
        ...(database ? { database, backupTaken: true } : {}),
        automations,
        smoke,
        onStep: async (step, outcome) => {
          current.step = step;
          current.bookmark = outcome?.bookmark ?? current.bookmark;
          current.bundle_digest = target.digest;
          if (step === "done") {
            current.status = outcome?.status ?? "failed";
            current.error = outcome?.rollbackError
              ? `${outcome.error}; rollback failed: ${outcome.rollbackError}`
              : (outcome?.error ?? null);
            current.finished_at = new Date().toISOString();
            // On Postgres a rollback needs to know whether this update changed the schema (as
            // `cos upgrade` records it: `appliedMigrationsOfRun`).
            if (database) current.preflight = withApplied(current.preflight, outcome?.migrations);
          }
          await record({ ...current });
        },
      });
    },
    async rollback({
      run,
      state,
      automations,
      databaseRestored,
    }: Parameters<UpdaterRuntime["rollback"]>[0] & PostgresConfirmations) {
      if (!run.from_version) throw new Error("the run has no previous version");
      const client = api();
      // On Postgres a rollback restores no data: after an update that applied migrations it needs
      // the admin's word that the database was restored from the backup (`runRollback` refuses).
      const database = state.postgres ? databaseOf(state) : null;
      const previous = await verified(run.from_version);
      await runRollback({
        api: client,
        state,
        databaseId: database ? "" : databaseIdOf(previous.bundle.manifest, state.resources),
        previous: previous.bundle,
        previousDigest: previous.digest,
        bookmark: run.bookmark,
        ...(database
          ? {
              database,
              databaseRestored: databaseRestored === true,
              updateMigrations: appliedMigrationsOfRun(run),
            }
          : {}),
        automations,
      });
    },
  };
}

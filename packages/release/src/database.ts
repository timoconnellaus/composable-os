// Where a deployment's own records are (stage 67 step 12): its state, its migrations, its update
// runs and the automations kill switch. On D1 they are read and written over the REST API (as
// before); on Postgres through the database itself (`@composable-os/release/postgres-database`,
// which only Node and a Worker with a Postgres connection load). The deploy engine is given one
// and never names the kind but to choose what an upgrade's rollback means.
import type { ReleaseBundle } from "./bundle.ts";
import type { CloudflareClient } from "./cloudflare.ts";
import {
  applyBundleMigrations,
  type DeploymentState,
  d1ApiMigrations,
  type Log,
  readDeploymentState,
  writeDeploymentState,
} from "./deploy.ts";
import {
  appliedMigrationsViaApi,
  installedExtensionsViaApi,
  type RunRecord,
  runsViaApi,
  saveRunViaApi,
} from "./operator.ts";
import type { InstalledExtension } from "./preflight.ts";
import { apiKillSwitchStore, type KillSwitchStore } from "./update.ts";

export interface DeploymentDatabase {
  readonly kind: "d1" | "postgres";
  /**
   * Makes the database ready before any Worker takes traffic: on Postgres the extensions schema,
   * the role's empty default path, the registry (a fleet) or the client's schema from the
   * baseline (one client). Idempotent; nothing to do on D1 (provisioning made the database).
   */
  prepare(bundle: ReleaseBundle, log?: Log): Promise<void>;
  /**
   * Applies the bundle's pending migrations and returns their names. On Postgres every pending
   * migration runs in one transaction: a failure leaves the schema as it was.
   */
  migrate(bundle: ReleaseBundle, log?: Log): Promise<string[]>;
  appliedMigrations(): Promise<string[]>;
  readState(): Promise<DeploymentState | null>;
  writeState(state: DeploymentState): Promise<void>;
  /** The automations kill switch of a single-client deployment. */
  killSwitch(): KillSwitchStore;
  installedExtensions(): Promise<InstalledExtension[]>;
  saveRun(run: RunRecord): Promise<void>;
  runs(limit?: number): Promise<RunRecord[]>;
  /** Ends what the handle holds (a pool); nothing on D1. */
  close(): Promise<void>;
}

/** A deployment's records in its D1 database, over the REST API (the path before stage 67). */
export function d1Deployment(
  api: CloudflareClient,
  accountId: string,
  databaseId: string,
): DeploymentDatabase & { databaseId: string } {
  return {
    kind: "d1",
    databaseId,
    async prepare() {},
    migrate: (bundle, log) =>
      applyBundleMigrations(bundle, d1ApiMigrations(api, accountId, databaseId), log),
    appliedMigrations: () => appliedMigrationsViaApi(api, accountId, databaseId),
    readState: () => readDeploymentState(api, accountId, databaseId),
    writeState: (state) => writeDeploymentState(api, databaseId, state),
    killSwitch: () => apiKillSwitchStore(api, accountId, databaseId),
    installedExtensions: () => installedExtensionsViaApi(api, accountId, databaseId),
    saveRun: (run) => saveRunViaApi(api, accountId, databaseId, run),
    runs: (limit) => runsViaApi(api, accountId, databaseId, limit),
    async close() {},
  };
}

// Where a deployment's own records are (stage 67 step 12): its state, its migrations, its update
// runs and the automations kill switch, read and written through the database itself
// (`@composable-os/release/postgres-database`, which only Node and a Worker with a Postgres
// connection load).
import type { AppBuildStore } from "./app-builds.ts";
import type { ReleaseBundle } from "./bundle.ts";
import type { DeploymentState, Log } from "./deploy.ts";
import type { RunRecord } from "./operator.ts";
import type { InstalledExtension } from "./preflight.ts";
import type { KillSwitchStore } from "./update.ts";

export interface DeploymentDatabase {
  readonly kind: "postgres";
  /**
   * Makes the database ready before any Worker takes traffic: the extensions schema, the role's
   * empty default path, the registry (a fleet) or the client's schema from the baseline (one
   * client). Idempotent.
   */
  prepare(bundle: ReleaseBundle, log?: Log): Promise<void>;
  /**
   * Applies the bundle's pending migrations and returns their names. Every pending migration runs
   * in one transaction: a failure leaves the schema as it was.
   */
  migrate(bundle: ReleaseBundle, log?: Log): Promise<string[]>;
  appliedMigrations(): Promise<string[]>;
  readState(): Promise<DeploymentState | null>;
  writeState(state: DeploymentState): Promise<void>;
  /** The automations kill switch of a single-client deployment. */
  killSwitch(): KillSwitchStore;
  installedExtensions(): Promise<InstalledExtension[]>;
  /** The mobile app's recorded builds (`core_app_build`) of a single-client deployment. */
  appBuilds(): AppBuildStore;
  saveRun(run: RunRecord): Promise<void>;
  runs(limit?: number): Promise<RunRecord[]>;
  /** Ends what the handle holds (a pool). */
  close(): Promise<void>;
}

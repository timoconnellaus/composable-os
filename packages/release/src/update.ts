// The upgrade and rollback procedures (ADR 0054, ADR 0164), shared by the self-updater and
// `cos upgrade` so both do exactly the same thing:
//
//   1. pause automations          (AutomationControl: the automations kill switch)
//   2. take a D1 Time Travel bookmark
//   3. apply core migrations
//   4. create resources the new release adds (and the AI Gateway, ADR 0180), then switch all
//      Workers together
//   5. smoke check the new version
//   6. resume automations
//
// A failure in 3 restores the bookmark (no Worker has changed yet). A failure in 4 or 5
// redeploys the previous release's bundle and restores the bookmark. Automations are resumed
// whatever happens.
//
// Restoring the bookmark rewinds the whole database, including any record of this update kept
// there, so callers re-record the run in `onStep("restored")`.
//
// On Postgres (stage 67 step 12) there is no bookmark: before an upgrade the operator takes the
// provider's backup (a Neon branch or snapshot), and the update refuses to start unless the caller
// says one was taken (`backupTaken`). Every pending migration runs in one transaction, so a
// failure in 3 leaves the schema as it was; a failure in 4 or 5 redeploys the previous release's
// Workers and leaves the schema migrated (the new release's migrations stay: undoing them is a
// restore of that backup, by the operator).
import type { ReleaseBundle } from "./bundle.ts";
import type { CloudflareClient } from "./cloudflare.ts";
import type { DeploymentDatabase } from "./database.ts";
import {
  applyBundleMigrations,
  assertSameProduct,
  type DeploymentState,
  deployWorkers,
  type Log,
  type MigrationRunner,
  writeDeploymentState,
} from "./deploy.ts";
import {
  mergeSecrets,
  provisionAiGateway,
  retireGatewayToken,
  suppliedGatewayToken,
} from "./gateway.ts";
import { provisionDeployment } from "./provision.ts";

/** Pauses and resumes automations around an update. */
export interface AutomationControl {
  pause(): Promise<void>;
  resume(): Promise<void>;
}

export const noAutomationControl: AutomationControl = {
  async pause() {},
  async resume() {},
};

/** Stage 5's admin kill switch (core_settings, JSON boolean, migration 0130). */
export const KILL_SWITCH_SETTING = "automations_kill_switch";

/** Where the kill switch is read and written: D1 directly (the app) or over the REST API (CLI). */
export interface KillSwitchStore {
  /** The current value; false when unset. */
  read(): Promise<boolean>;
  write(on: boolean): Promise<void>;
}

/**
 * Pauses automations with Stage 5's kill switch, reversibly: pause turns it on and remembers
 * whether it was already on; resume turns it off only if pause turned it on. So a switch an
 * admin had flipped before the update stays on afterwards. Resume runs after the smoke check,
 * and after a rollback too (a Time Travel restore brings back the "on" taken after pause, which
 * resume then turns off).
 */
export function killSwitchControl(store: KillSwitchStore): AutomationControl {
  let turnedOn = false;
  return {
    async pause() {
      if (await store.read()) return;
      await store.write(true);
      turnedOn = true;
    },
    async resume() {
      if (!turnedOn) return;
      await store.write(false);
      turnedOn = false;
    },
  };
}

/** The kill switch over the D1 REST API, for `cos upgrade` and `cos rollback`. */
export function apiKillSwitchStore(
  api: CloudflareClient,
  accountId: string,
  databaseId: string,
): KillSwitchStore {
  return {
    async read() {
      try {
        const [first] = await api.queryD1<{ value: string }>(
          accountId,
          databaseId,
          "SELECT value FROM core_settings WHERE key = ?",
          [KILL_SWITCH_SETTING],
        );
        const row = first?.results[0];
        return row ? JSON.parse(row.value) === true : false;
      } catch {
        // No core_settings yet (a database older than any automation): nothing runs to pause.
        return true;
      }
    },
    async write(on) {
      const now = new Date().toISOString();
      await api.queryD1(
        accountId,
        databaseId,
        "INSERT INTO core_settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
        [KILL_SWITCH_SETTING, JSON.stringify(on), now],
      );
    },
  };
}

export type UpdateStep =
  | "pause"
  | "bookmark"
  | "migrate"
  | "switch"
  | "smoke"
  | "resume"
  | "rollback"
  | "restored"
  | "done";

export interface UpdateOutcome {
  status: "succeeded" | "rolled_back" | "failed";
  from: string;
  to: string;
  bookmark: string | null;
  migrations: string[];
  error?: string;
  /** Set when even the rollback failed: the deployment needs an operator. */
  rollbackError?: string;
  /**
   * On Postgres, after a rollback: what became of the database (its migrations rolled back with
   * their transaction, or applied and kept until the operator restores the backup).
   */
  databaseNote?: string;
}

/** Refused before anything changes: an upgrade on Postgres needs the provider's backup first. */
export const BACKUP_NEEDED =
  "Take a backup of the database with its provider first (a Neon branch or snapshot, an RDS snapshot), then confirm it was taken: an upgrade on Postgres has no bookmark to restore.";

export interface UpdateInput {
  api: CloudflareClient;
  state: DeploymentState;
  databaseId: string;
  target: ReleaseBundle;
  targetDigest?: string;
  /** The installed release's bundle, for rolling back after a failed switch. */
  previous: () => Promise<ReleaseBundle | null>;
  migrations: MigrationRunner;
  /**
   * Where the deployment's records are, on Postgres (required there): its migrations and state.
   * On D1 the bookmark, `migrations` and the REST API are used, as before.
   */
  database?: DeploymentDatabase;
  /** On Postgres: the caller confirms the provider's backup was taken before this update. */
  backupTaken?: boolean;
  automations?: AutomationControl;
  /** Throws when the new version is not healthy. */
  smoke: (hostname: string, version: string) => Promise<void>;
  /** Called as each step starts (and with "restored" after a restore). */
  onStep?: (step: UpdateStep, outcome?: Partial<UpdateOutcome>) => Promise<void> | void;
  secrets?: Record<string, Record<string, string>>;
  log?: Log;
}

export async function runUpdate(input: UpdateInput): Promise<UpdateOutcome> {
  const log = input.log ?? (() => {});
  const automations = input.automations ?? noAutomationControl;
  const { api, databaseId, target } = input;
  const state = input.state;
  assertSameProduct(state, target.manifest.product);
  const postgres = Boolean(state.postgres);
  if (postgres) {
    if (input.database?.kind !== "postgres") {
      throw new Error("this deployment is on Postgres: its connection string is needed");
    }
    if (input.backupTaken !== true) throw new Error(BACKUP_NEEDED);
  }
  const outcome: UpdateOutcome = {
    status: "failed",
    from: state.version,
    to: target.manifest.version,
    bookmark: null,
    migrations: [],
  };
  const step = async (name: UpdateStep) => {
    log(`${name}…`);
    await input.onStep?.(name, outcome);
  };

  let phase: "before" | "migrated" | "switched" = "before";
  try {
    await step("pause");
    await automations.pause();

    if (input.database && postgres) {
      // Ready (idempotent) and migrated in one transaction: nothing to bookmark.
      await step("migrate");
      await input.database.prepare(target, log);
      outcome.migrations = await input.database.migrate(target, log);
    } else {
      await step("bookmark");
      outcome.bookmark = await api.d1Bookmark(state.accountId, databaseId);

      await step("migrate");
      outcome.migrations = await applyBundleMigrations(target, input.migrations, log);
    }
    phase = "migrated";

    await step("switch");
    // Resources the new release adds (a queue, an index, a database) are created before its
    // Workers bind them, as an install makes them and named as the deployment's others are; only
    // what the state does not record is looked for, so nothing that exists is sent a hint (ADR
    // 0580), moved or made again.
    const provisioned = await provisionDeployment(api, target.manifest, state, {
      log,
      only: "missing",
    });
    const resources = provisioned.resources;
    // AI Gateway (with AI on): created or checked, so an upgrade adds what an install would.
    const gateway = await provisionAiGateway({
      api,
      manifest: target.manifest,
      state: { ...state, resources },
      ...suppliedGatewayToken(input.secrets),
      log,
    });
    const switched: DeploymentState = {
      ...state,
      resources,
      ...(provisioned.resourceNames ? { resourceNames: provisioned.resourceNames } : {}),
      vars: gateway.vars,
      ...gateway.state,
    };
    await deployWorkers({
      api,
      bundle: target,
      state: switched,
      secrets: mergeSecrets(input.secrets ?? {}, gateway.secrets),
      log,
    });
    phase = "switched";

    await step("smoke");
    await input.smoke(state.hostname, target.manifest.version);

    const next: DeploymentState = {
      ...switched,
      product: target.manifest.product,
      version: target.manifest.version,
      ...(input.targetDigest ? { bundleDigest: input.targetDigest } : {}),
      updatedAt: new Date().toISOString(),
    };
    if (input.database && postgres) await input.database.writeState(next);
    else await writeDeploymentState(api, databaseId, next);
    outcome.status = "succeeded";
    // A gateway token this update replaced (ADR 0330) is deleted only now that the new one is live.
    await retireGatewayToken(api, state.accountId, gateway.retiredTokenId, log);
  } catch (error) {
    outcome.error = (error as Error).message;
    log(`update failed: ${outcome.error}`);
    if (postgres) {
      // No bookmark: the previous Workers again; the database as the failure left it.
      await step("rollback");
      try {
        if (phase === "switched" || phase === "migrated") {
          const previous = await input.previous();
          if (previous) {
            await deployWorkers({ api, bundle: previous, state, secrets: {}, log });
          } else if (phase === "switched") {
            throw new Error("the previous release's bundle is not available to redeploy");
          }
        }
        outcome.status = "rolled_back";
        outcome.databaseNote =
          phase === "before"
            ? "The database is as it was: the migrations rolled back with their transaction."
            : outcome.migrations.length
              ? `The database keeps this update's migrations (${outcome.migrations.join(", ")}); to undo them, restore the backup taken before the update.`
              : "The database is as it was: the update applied no migration.";
      } catch (rollbackError) {
        outcome.rollbackError = (rollbackError as Error).message;
        log(`rollback failed: ${outcome.rollbackError}`);
      }
    } else if (outcome.bookmark) {
      await step("rollback");
      try {
        if (phase === "switched" || phase === "migrated") {
          const previous = await input.previous();
          if (previous) {
            await deployWorkers({ api, bundle: previous, state, secrets: {}, log });
          } else if (phase === "switched") {
            throw new Error("the previous release's bundle is not available to redeploy");
          }
        }
        await api.d1Restore(state.accountId, databaseId, outcome.bookmark);
        outcome.status = "rolled_back";
        await input.onStep?.("restored", outcome);
      } catch (rollbackError) {
        outcome.rollbackError = (rollbackError as Error).message;
        log(`rollback failed: ${outcome.rollbackError}`);
      }
    }
  } finally {
    try {
      await step("resume");
      await automations.resume();
    } catch (error) {
      log(`could not resume automations: ${(error as Error).message}`);
    }
  }
  await input.onStep?.("done", outcome);
  return outcome;
}

/** Admin rollback: redeploy the previous release and restore the bookmark taken before the update. */
export async function runRollback(input: {
  api: CloudflareClient;
  state: DeploymentState;
  databaseId: string;
  previous: ReleaseBundle;
  previousDigest?: string;
  bookmark: string | null;
  /** On Postgres (required there): where the state is written. */
  database?: DeploymentDatabase;
  /**
   * On Postgres, when the update being rolled back applied migrations: the operator confirms the
   * database was restored from the backup taken before it (the previous release's Workers would
   * otherwise run on a schema newer than theirs).
   */
  databaseRestored?: boolean;
  /** The migrations the update being rolled back applied (its run's record), if known. */
  updateMigrations?: string[];
  automations?: AutomationControl;
  log?: Log;
}): Promise<{ version: string; restoredBookmark: string | null }> {
  assertSameProduct(input.state, input.previous.manifest.product);
  const postgres = Boolean(input.state.postgres);
  if (postgres) {
    if (input.database?.kind !== "postgres") {
      throw new Error("this deployment is on Postgres: its connection string is needed");
    }
    if (input.updateMigrations?.length && input.databaseRestored !== true) {
      throw new Error(
        `The update applied migrations (${input.updateMigrations.join(", ")}). Restore the database from the backup taken before it with its provider, then confirm it was restored: a rollback on Postgres redeploys the previous release and restores no data.`,
      );
    }
  }
  const automations = input.automations ?? noAutomationControl;
  const log = input.log ?? (() => {});
  await automations.pause();
  try {
    log(`redeploying ${input.previous.manifest.version}…`);
    await deployWorkers({
      api: input.api,
      bundle: input.previous,
      state: input.state,
      secrets: {},
      log,
    });
    const rolledBack: DeploymentState = {
      ...input.state,
      version: input.previous.manifest.version,
      ...(input.previousDigest ? { bundleDigest: input.previousDigest } : {}),
      updatedAt: new Date().toISOString(),
    };
    if (postgres && input.database) {
      await input.database.writeState(rolledBack);
    } else {
      if (input.bookmark) {
        log("restoring the database bookmark…");
        await input.api.d1Restore(input.state.accountId, input.databaseId, input.bookmark);
      }
      await writeDeploymentState(input.api, input.databaseId, rolledBack);
    }
  } finally {
    await automations.resume();
  }
  return {
    version: input.previous.manifest.version,
    restoredBookmark: postgres ? null : input.bookmark,
  };
}

/**
 * Default smoke check: /api/health answers ok, at the expected version, schema up to date.
 *
 * `settle`: how many good answers in a row it takes (default 1). A Worker's workers.dev address,
 * just turned on, is not served everywhere at once: for a while some requests get Cloudflare's own
 * "Page not found" while others reach the Worker. An install waits until it is answered steadily,
 * so the address it prints works when it says Done (and the install test's first sign-in, which
 * met that 404 on its first real run, beta.23).
 */
export async function healthSmoke(
  hostname: string,
  version: string,
  options: {
    fetch?: typeof fetch;
    attempts?: number;
    delayMs?: number;
    origin?: string;
    settle?: number;
  } = {},
): Promise<void> {
  const doFetch = options.fetch ?? fetch;
  const settle = Math.max(1, options.settle ?? 1);
  const attempts = Math.max(options.attempts ?? 20, settle);
  let last = "no response";
  let inARow = 0;
  for (let i = 0; i < attempts; i++) {
    let good = false;
    try {
      const response = await doFetch(`${options.origin ?? `https://${hostname}`}/api/health`, {
        headers: { "cache-control": "no-cache" },
      });
      if (!response.ok) {
        last = `HTTP ${response.status}`;
      } else {
        const body = (await response.json()) as {
          status?: string;
          version?: string;
          migrations?: { upToDate?: boolean };
        };
        good =
          body.status === "ok" && body.version === version && body.migrations?.upToDate !== false;
        if (!good) last = `status ${body.status}, version ${body.version}`;
      }
    } catch (error) {
      last = (error as Error).message;
    }
    inARow = good ? inARow + 1 : 0;
    if (inARow >= settle) return;
    if (i < attempts - 1 && options.delayMs !== 0) {
      await new Promise((r) => setTimeout(r, options.delayMs ?? 3000));
    }
  }
  throw new Error(`smoke check failed for ${hostname}: ${last}`);
}

// The upgrade and rollback procedures (ADR 0054, ADR 0164), shared by the self-updater and
// `cos upgrade` so both do exactly the same thing:
//
//   1. pause automations          (AutomationControl: the automations kill switch)
//   2. apply core migrations      (the deployment's database: every pending one in one transaction)
//   3. create resources the new release adds (and the AI Gateway, ADR 0180), then switch all
//      Workers together
//   4. smoke check the new version
//   5. resume automations
//
// Before an upgrade the operator takes the provider's backup (a Neon branch or snapshot), and the
// update refuses to start unless the caller says one was taken (`backupTaken`, stage 67 step 12).
// A failure in 2 leaves the schema as it was; a failure in 3 or 4 redeploys the previous release's
// Workers and leaves the schema migrated (the new release's migrations stay: undoing them is a
// restore of that backup, by the operator). Automations are resumed whatever happens.
import type { ReleaseBundle } from "./bundle.ts";
import type { CloudflareClient } from "./cloudflare.ts";
import type { DeploymentDatabase } from "./database.ts";
import { assertSameProduct, type DeploymentState, deployWorkers, type Log } from "./deploy.ts";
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

/** Where the kill switch is read and written: the deployment's database. */
export interface KillSwitchStore {
  /** The current value; false when unset. */
  read(): Promise<boolean>;
  write(on: boolean): Promise<void>;
}

/**
 * Pauses automations with Stage 5's kill switch, reversibly: pause turns it on and remembers
 * whether it was already on; resume turns it off only if pause turned it on. So a switch an
 * admin had flipped before the update stays on afterwards. Resume runs after the smoke check,
 * and after a rollback too.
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

export type UpdateStep = "pause" | "migrate" | "switch" | "smoke" | "resume" | "rollback" | "done";

export interface UpdateOutcome {
  status: "succeeded" | "rolled_back" | "failed";
  from: string;
  to: string;
  migrations: string[];
  error?: string;
  /** Set when even the rollback failed: the deployment needs an operator. */
  rollbackError?: string;
  /**
   * After a rollback: what became of the database (its migrations rolled back with their
   * transaction, or applied and kept until the operator restores the backup).
   */
  databaseNote?: string;
}

/** Refused before anything changes: an upgrade needs the provider's backup first. */
export const BACKUP_NEEDED =
  "Take a backup of the database with its provider first (a Neon branch or snapshot, an RDS snapshot), then confirm it was taken: an upgrade has no bookmark to restore.";

export interface UpdateInput {
  api: CloudflareClient;
  state: DeploymentState;
  target: ReleaseBundle;
  targetDigest?: string;
  /** The installed release's bundle, for rolling back after a failed switch. */
  previous: () => Promise<ReleaseBundle | null>;
  /** Where the deployment's records are: its migrations and state. */
  database: DeploymentDatabase;
  /** The caller confirms the provider's backup was taken before this update. */
  backupTaken?: boolean;
  automations?: AutomationControl;
  /** Throws when the new version is not healthy. */
  smoke: (hostname: string, version: string) => Promise<void>;
  /** Called as each step starts. */
  onStep?: (step: UpdateStep, outcome?: Partial<UpdateOutcome>) => Promise<void> | void;
  secrets?: Record<string, Record<string, string>>;
  log?: Log;
}

export async function runUpdate(input: UpdateInput): Promise<UpdateOutcome> {
  const log = input.log ?? (() => {});
  const automations = input.automations ?? noAutomationControl;
  const { api, target, database } = input;
  const state = input.state;
  assertSameProduct(state, target.manifest.product);
  if (input.backupTaken !== true) throw new Error(BACKUP_NEEDED);
  const outcome: UpdateOutcome = {
    status: "failed",
    from: state.version,
    to: target.manifest.version,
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

    // Ready (idempotent) and migrated in one transaction.
    await step("migrate");
    await database.prepare(target, log);
    outcome.migrations = await database.migrate(target, log);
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
    await database.writeState(next);
    outcome.status = "succeeded";
    // A gateway token this update replaced (ADR 0330) is deleted only now that the new one is live.
    await retireGatewayToken(api, state.accountId, gateway.retiredTokenId, log);
  } catch (error) {
    outcome.error = (error as Error).message;
    log(`update failed: ${outcome.error}`);
    // The previous Workers again; the database as the failure left it.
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

/** Admin rollback: redeploy the previous release; the database is restored by the operator. */
export async function runRollback(input: {
  api: CloudflareClient;
  state: DeploymentState;
  previous: ReleaseBundle;
  previousDigest?: string;
  /** Where the state is written. */
  database: DeploymentDatabase;
  /**
   * When the update being rolled back applied migrations: the operator confirms the
   * database was restored from the backup taken before it (the previous release's Workers would
   * otherwise run on a schema newer than theirs).
   */
  databaseRestored?: boolean;
  /** The migrations the update being rolled back applied (its run's record), if known. */
  updateMigrations?: string[];
  automations?: AutomationControl;
  log?: Log;
}): Promise<{ version: string }> {
  assertSameProduct(input.state, input.previous.manifest.product);
  if (input.updateMigrations?.length && input.databaseRestored !== true) {
    throw new Error(
      `The update applied migrations (${input.updateMigrations.join(", ")}). Restore the database from the backup taken before it with its provider, then confirm it was restored: a rollback redeploys the previous release and restores no data.`,
    );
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
    await input.database.writeState(rolledBack);
  } finally {
    await automations.resume();
  }
  return { version: input.previous.manifest.version };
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

// An update of a host of many clients (stage 66 step 7, ADR 0618): the deploy engine's update with
// the database steps done for every client. `cos fleet upgrade`.
//
//   check    every client's own extensions against the new release's contracts, and its product
//            and additions against the release's products and packs (stage 81 step 4); one that
//            would stop working stops the update here, with nothing changed (decision 7)
//   backup   the operator confirms the provider's backup of the database was taken (no bookmark is
//            kept per client, stage 67 step 11)
//   pause    every active client (the host answers "being updated", messages are parked)
//   migrate  for each client, its migrations in one transaction, its schema version recorded. One
//            that fails is left as it was, paused and reported, and the others go on
//   upload   the Workers, once
//   smoke    the new version answers at the host's own health address (the callback hostname,
//            answered before any client is decided, so it works while every client is paused); on
//            failure the previous Workers are uploaded again, and the clients' schemas stay
//            migrated (the way back is the backup)
//   resume   the clients the update paused (a client the operator had paused stays paused)
//
// Crash and re-run: every step is recorded in `registry_operations`. A re-run of `cos fleet
// upgrade` finds the unfinished update and finishes or undoes it before anything else: before the
// upload (pausing, migrating) it resumes the clients it paused; during the upload (it may have half
// happened) it uploads the previous Workers and then does the same; after the upload it runs the
// smoke check and goes on from there; while resuming it resumes the rest. Then it says so, and the
// operator runs the update again.
import type { Migration, MigrationLevel } from "@composable-os/db";
import type { ClientId } from "@composable-os/db/registry";
import {
  beginOperation,
  finishOperation,
  listClients,
  readClientSettings,
  recordSchemaVersion,
  saveOperation,
  setClientStatus,
  unfinishedOperation,
} from "@composable-os/db/registry-writes";
import {
  type FleetContext,
  FleetError,
  type ReleaseCarries,
  releaseCarriesProblems,
  schemaVersionOf,
} from "./clients.ts";

export interface FleetUpdateInput {
  from: string;
  to: string;
  /** The new release's core migrations. */
  migrations: Migration[];
  /** The extension contracts the new release runs. */
  supportedContracts: number[];
  /**
   * What the new release carries of products and packs (its client kit's `products.json` and
   * `packs.json`; stage 81 step 4), or null for a release older than products: every client's
   * product and additions must be in it.
   */
  carries?: ReleaseCarries | null;
  /**
   * The operator says the provider's backup of the database was taken (a Neon branch or snapshot),
   * since no bookmark is kept per client (stage 67 step 11). Refused without.
   */
  backupTaken?: boolean;
  /** Uploads the new release's Workers (the deploy engine, with the fleet's keys). */
  upload(): Promise<void>;
  /** Uploads the installed release's Workers again. */
  uploadPrevious(): Promise<void>;
  /** Throws when the new version does not answer healthy at `hostname`. */
  smoke(hostname: string): Promise<void>;
  /** Records the deployment at `version` (its state). */
  recordVersion(version: string): Promise<void>;
}

type Phase = "pausing" | "migrating" | "uploading" | "uploaded" | "resuming";

interface UpdateState {
  from: string;
  to: string;
  phase: Phase;
  /** The clients this update paused, which it resumes. */
  paused: string[];
  /** Each client's schema version before, and after once migrated. */
  clients: Record<string, { before: number | null; after?: number }>;
}

/** What a run of the update ended as. */
export type FleetUpdateOutcome = "succeeded" | "rolled-back" | "undone" | "blocked" | "nothing";

/**
 * What undoing an update means for the clients' schemas: nothing is restored per client (no
 * bookmark is kept); the way back is the provider's backup taken before the update.
 */
const SCHEMAS_STAY =
  "the clients' schemas stay migrated: restore the database from the backup taken before this update if the old release cannot run on them";

async function resumePaused(ctx: FleetContext, state: UpdateState): Promise<void> {
  for (const id of state.paused) {
    await setClientStatus(ctx.registry, id as ClientId, "active", ["paused"]);
  }
}

async function smokeAndFinish(
  ctx: FleetContext,
  input: FleetUpdateInput,
  op: { id: string },
  state: UpdateState,
): Promise<FleetUpdateOutcome> {
  // The host's own health on its callback hostname, answered before any client is decided: every
  // client is paused now, and a client's address would answer "being updated" (review of #526, M1).
  try {
    await input.smoke(ctx.fleet.callbackHostname);
  } catch (error) {
    ctx.io.err(`  smoke check failed: ${(error as Error).message}`);
    await input.uploadPrevious();
    await resumePaused(ctx, state);
    await finishOperation(ctx.registry, op.id, "undone", state);
    ctx.io.err(`Rolled back: ${state.from}'s Workers again; ${SCHEMAS_STAY}.`);
    return "rolled-back";
  }
  await input.recordVersion(state.to);
  state.phase = "resuming";
  await saveOperation(ctx.registry, op.id, state);
  await resumePaused(ctx, state);
  await finishOperation(ctx.registry, op.id, "succeeded", state);
  ctx.io.out(
    `\nUpdated ${state.from} → ${state.to}: ${Object.keys(state.clients).length} clients migrated, the Workers uploaded once.`,
  );
  return "succeeded";
}

/** Finishes or undoes an update a crash left part-way. */
async function recover(
  ctx: FleetContext,
  input: FleetUpdateInput,
  op: { id: string; state: UpdateState; startedAt: string },
): Promise<FleetUpdateOutcome> {
  const state = op.state;
  ctx.io.out(
    `An update ${state.from} → ${state.to} started ${op.startedAt} did not finish (${state.phase}).`,
  );
  if (state.phase === "uploaded") return smokeAndFinish(ctx, input, op, state);
  if (state.phase === "resuming") {
    await resumePaused(ctx, state);
    await finishOperation(ctx.registry, op.id, "succeeded", state);
    ctx.io.out("Finished it: the clients it paused are served again.");
    return "succeeded";
  }
  if (state.phase === "uploading") await input.uploadPrevious();
  await resumePaused(ctx, state);
  await finishOperation(ctx.registry, op.id, "undone", state);
  ctx.io.out(
    `Undid it: the paused clients served again${state.phase === "uploading" ? `, ${state.from}'s Workers uploaded again` : ""}; ${SCHEMAS_STAY}. Run the update again.`,
  );
  return "undone";
}

/** `cos fleet upgrade`: see the top of this file. */
export async function fleetUpdate(
  ctx: FleetContext,
  input: FleetUpdateInput,
): Promise<FleetUpdateOutcome> {
  if (!ctx.dryRun) await ctx.operator.claim?.();
  const unfinished = await unfinishedOperation<UpdateState>(ctx.registry, "update", null);
  if (unfinished) {
    if (ctx.dryRun) {
      ctx.io.out(
        `An update did not finish (${unfinished.state.phase}); a run without --dry-run finishes or undoes it.`,
      );
      return "nothing";
    }
    return recover(ctx, input, unfinished);
  }
  const clients = (await listClients(ctx.registry)).filter(
    (c) => c.environment === ctx.fleet.environment,
  );
  // The new release's checks on every client's own extensions (decision 7).
  const blockers: string[] = [];
  // And on what each client runs (stage 81 step 4): its product and additions, from the registry.
  for (const client of clients) {
    const settings = await readClientSettings(ctx.registry, client.id);
    for (const problem of releaseCarriesProblems(settings, input.carries ?? null, input.to)) {
      blockers.push(`${client.id}: ${problem}`);
    }
  }
  for (const client of clients) {
    if (client.schemaVersion === null) continue;
    const { results } = await ctx.operator.op<{
      results: { id: string; source: string; status: string; contract: number | null }[];
    }>("query", {
      client: client.id,
      sql: "SELECT id, source, status, (manifest::jsonb ->> 'contractVersion')::bigint AS contract FROM core_extensions",
    });
    for (const ext of results) {
      if (ext.source !== "runtime" || ext.status !== "active") continue;
      if (!input.supportedContracts.includes(Number(ext.contract ?? 0))) {
        blockers.push(
          `${client.id}: extension ${ext.id} is on contract ${ext.contract}; ${input.to} runs ${input.supportedContracts.join(" and ")}`,
        );
      }
    }
  }
  if (blockers.length) {
    for (const b of blockers) ctx.io.err(`  blocked: ${b}`);
    ctx.io.err(
      "The update stops here: nothing was changed. Fix those extensions, then run it again.",
    );
    return "blocked";
  }
  const target = schemaVersionOf(input.migrations);
  if (ctx.dryRun) {
    ctx.io.out(
      `Would update ${input.from} → ${input.to} (schema ${target}): pause ${clients.filter((c) => c.status === "active").length} active clients, migrate ${clients.length}, upload the Workers once, smoke check, resume. Nothing was changed (--dry-run).`,
    );
    return "nothing";
  }
  if (!ctx.yes) {
    if (!ctx.io.interactive) throw new FleetError("An update pauses every client: pass --yes");
    const answer = await ctx.io.ask(
      `Update ${input.from} → ${input.to} for ${clients.length} clients (each paused while it runs)? (yes/no)`,
      { default: "no" },
    );
    if (answer.toLowerCase() !== "yes") return "nothing";
  }
  if (!input.backupTaken) {
    throw new FleetError(
      "A fleet keeps no bookmark per client: take the provider's backup of the database (a Neon branch or snapshot) first, then run the update again with --backup-taken",
    );
  }
  const op = await beginOperation<UpdateState>(ctx.registry, "update", null, {
    from: input.from,
    to: input.to,
    phase: "pausing",
    paused: [],
    clients: {},
  });
  const state = op.state;
  for (const client of clients) {
    if (client.status !== "active") continue;
    if (await setClientStatus(ctx.registry, client.id, "paused", ["active"])) {
      state.paused.push(client.id);
      await saveOperation(ctx.registry, op.id, state);
    }
  }
  ctx.io.out(`  paused ${state.paused.length} clients`);
  state.phase = "migrating";
  await saveOperation(ctx.registry, op.id, state);
  const leftBehind: string[] = [];
  for (const client of clients) {
    // Each client in one transaction (stage 67 step 11): a failed client is left as it was,
    // paused and reported, and the others go on.
    const report = await ctx.operator.op<{
      applied: string[];
      failed: { name: string | null; error: string } | null;
      level: MigrationLevel;
    }>("migrate", { client: client.id, migrations: input.migrations });
    if (report.failed) {
      ctx.io.err(
        `  ${client.id}: migration ${report.failed.name ?? "?"} failed (${report.failed.error}); its schema is as it was and it stays paused`,
      );
      leftBehind.push(client.id);
      state.paused = state.paused.filter((id) => id !== client.id);
      await saveOperation(ctx.registry, op.id, state);
      continue;
    }
    const after = report.level.schemaVersion ?? target;
    state.clients[client.id] = { before: client.schemaVersion, after };
    await recordSchemaVersion(ctx.registry, client.id, after);
    await saveOperation(ctx.registry, op.id, state);
    ctx.io.out(`  ${client.id}: ${report.applied.length} migrations, schema ${after}`);
  }
  if (leftBehind.length) {
    ctx.io.err(`  left as they were, paused: ${leftBehind.join(", ")}`);
  }
  state.phase = "uploading";
  await saveOperation(ctx.registry, op.id, state);
  try {
    await input.upload();
  } catch (error) {
    ctx.io.err(`  upload failed: ${(error as Error).message}`);
    await input.uploadPrevious();
    await resumePaused(ctx, state);
    await finishOperation(ctx.registry, op.id, "undone", state);
    ctx.io.err(`Rolled back: ${input.from}'s Workers again; ${SCHEMAS_STAY}.`);
    return "rolled-back";
  }
  state.phase = "uploaded";
  await saveOperation(ctx.registry, op.id, state);
  return smokeAndFinish(ctx, input, op, state);
}

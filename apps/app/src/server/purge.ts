// The scheduled Trash purge (cron trigger in wrangler.jsonc). Framework-free so it is tested
// directly in workerd; src/server.ts calls it from the Worker's `scheduled` handler. It runs
// trash.purge through the operations pipeline as an automation (SYSTEM_USER, origin `system`),
// so every round is gated by the approval policy and floor, and audited.

import {
  clearStaleGraceSeals,
  compactPendingActions,
  drainAllBlobDeletions,
  errorForLog,
  expirePendingActions,
  finishOutsideRemoval,
  jobsEventSink,
  measureStorage,
  notifyOverdueEraseRequests,
  parseFloor,
  purgeAgentJobs,
  purgeCacheReview,
  purgeDoorEvents,
  purgeIdempotencyKeys,
  purgeIntegrationEvents,
  purgeMemberFiles,
  purgeNotificationDeliveries,
  purgeNotifications,
  purgeRecordFiles,
  purgeRoutineMail,
  purgeRunHistory,
  purgeWrongGuesses,
  remindDoorCodes,
  runAgreementRetention,
  runAuditPurge,
  runHealthRetention,
  runOrderNotices,
  runTrashPurge,
  sweepOAuthStore,
  sweepScreenVersions,
} from "@composable-os/core";
import type { CrmDb } from "@composable-os/db";
import type { Bucket } from "@composable-os/db/bucket";
import { jobScopeOf } from "@composable-os/db/job-scopes";
import { blobStoreFor, integrationRuntimeFor } from "./integrations.ts";
import type { RunnerBinding } from "./runner.ts";

export interface PurgeEnv {
  DB: CrmDb;
  APPROVAL_FLOOR?: string;
  /** cos-runner: expired outbound items are dropped on their gatekeepers. */
  RUNNER?: RunnerBinding;
  /** Expired approvals wake the automation runs waiting on them (ADR 0130). */
  /** The files binding: screen version files the sweep finds no row for are deleted from it. */
  BLOBS?: Bucket;
}

export async function runScheduledPurge(env: PurgeEnv, clock?: () => Date) {
  const result = await runTrashPurge(env.DB, {
    floor: parseFloor(env.APPROVAL_FLOOR),
    ...(clock ? { clock } : {}),
  });
  console.log(
    `trash purge: ${result.purged} record(s) in ${result.rounds} round(s)${result.more ? ", more due" : ""}`,
  );
  return result;
}

/**
 * The daily cron: the Trash purge, expiring pending approvals, then storage retention (ADR 0090):
 * the audit retention purge, run history, compacting old pending actions, and measuring the
 * database for the storage gauge; then overdue erase requests (stage 22). Each step is chunked and bounded; what is left is picked up
 * the next day. A failing step is logged and does not stop the others.
 */
export async function runScheduledMaintenance(env: PurgeEnv, clock?: () => Date) {
  const purge = await runScheduledPurge(env, clock);
  const db = env.DB;
  const now = (clock?.() ?? new Date()).toISOString();
  const expired = await expirePendingActions(
    db,
    now,
    integrationRuntimeFor(env),
    jobsEventSink(jobScopeOf(env)),
  );
  if (expired) console.log(`approvals: ${expired} pending action(s) expired`);

  const step = async <T>(name: string, run: () => Promise<T>): Promise<T | null> => {
    try {
      return await run();
    } catch (error) {
      console.error(`maintenance: ${name} failed`, error);
      return null;
    }
  };
  const audit = await step("audit purge", () =>
    runAuditPurge(db, { floor: parseFloor(env.APPROVAL_FLOOR), ...(clock ? { clock } : {}) }),
  );
  if (audit?.rounds) {
    console.log(
      `audit retention: ${audit.auditRows} audit row(s), ${audit.changeRows} change row(s), ` +
        `${audit.readCountRows} read count row(s)${audit.more ? ", more due" : ""}`,
    );
  }
  const runs = await step("run history", () => purgeRunHistory(db.query, now));
  if (runs?.deleted) console.log(`run history: ${runs.deleted} run(s) purged`);
  const agents = await step("finished agents", () => purgeAgentJobs(db.query, now));
  // The routine email log, after its retention setting (ADR 0590, default 12 months).
  const routine = await step("routine email log", () => purgeRoutineMail(db.query, now));
  if (routine?.deleted) console.log(`routine email: ${routine.deleted} log row(s) purged`);
  if (agents?.deleted) console.log(`agents: ${agents.deleted} finished job(s) purged`);
  const compacted = await step("pending action compaction", () =>
    compactPendingActions(db.query, now),
  );
  if (compacted?.compacted) console.log(`approvals: ${compacted.compacted} action(s) compacted`);
  const storage = await step("storage measurement", () => measureStorage(db, now));
  // Inbound events are kept 90 days (stage 5 consumes them well within that).
  const events = await step("integration events", () =>
    purgeIntegrationEvents(db, { now: clock?.() ?? new Date() }),
  );
  // Notifications are kept 90 days (ADR 0132).
  const notifications = await step("notifications", () => purgeNotifications(db.query, now));
  if (notifications?.deleted) console.log(`notifications: ${notifications.deleted} purged`);
  // Their delivery ledger goes with them (ADR 0172).
  await step("notification deliveries", () => purgeNotificationDeliveries(db.query, now));
  // Prompt cache review data is kept 180 days (ADR 0341).
  const cacheReview = await step("cache review data", () => purgeCacheReview(db.query, now));
  if (cacheReview?.deleted) console.log(`cache review: ${cacheReview.deleted} row(s) purged`);
  // The HTTP surface's idempotency keys are kept 24 hours (stage 23, ADR 0416).
  const idempotencyKeys = await step("idempotency keys", () =>
    purgeIdempotencyKeys(db, clock?.() ?? new Date()),
  );
  if (idempotencyKeys?.deleted) console.log(`idempotency keys: ${idempotencyKeys.deleted} purged`);
  // The MCP OAuth store's expired keys (core_oauth_kv, stage 68 step 4): read as absent already.
  const oauth = await step("MCP OAuth store", () =>
    sweepOAuthStore(db, (clock?.() ?? new Date()).getTime()),
  );
  if (oauth) console.log(`MCP OAuth store: ${oauth} expired key(s) swept`);
  // A note's uploads never attached to it within the day (stage 56 step 3, ADR 0834): deleted,
  // their files queued for the 10-minute cron's drain.
  const files = await step("unattached files", () =>
    purgeRecordFiles(db.query, clock?.() ?? new Date()),
  );
  if (files?.deleted) console.log(`files: ${files.deleted} unattached upload(s) purged`);
  // Members' photos nothing took within the day, and those of records a day in the Trash (stage
  // 150, ADR 2100): the same.
  const photos = await step("customers' photos", () =>
    purgeMemberFiles(db.query, clock?.() ?? new Date()),
  );
  if (photos?.deleted) console.log(`customers' photos: ${photos.deleted} purged`);
  // Wrong guesses per client address are counted per hour, and kept no longer (ADR 0940).
  // What happened at the door, and telling admins a door code is due a change (ADR 2292).
  await step("door log", () => purgeDoorEvents(db.query, now));
  await step("door code reminders", () => remindDoorCodes(db.query, now));
  await step("wrong guesses", () => purgeWrongGuesses(db, clock?.() ?? new Date()));
  // A refresh's sealed answer a device never came back for, past its window (ADR 0419, amended
  // 2026-11-27): useless by then, and kept no longer.
  const seals = await step("refresh grace seals", () =>
    clearStaleGraceSeals(db, clock?.() ?? new Date()),
  );
  if (seals) console.log(`device sessions: ${seals} stale refresh answer(s) cleared`);
  // A removal of the booking system's copy left unfinished (stage 65, ADR 0926): finished here,
  // within one call's bounds; what is left waits for the next day.
  const outside = await step("booking system removal", () => finishOutsideRemoval(db, now));
  if (outside?.rows) {
    console.log(
      `booking system: ${outside.rows} row(s) of a removed list deleted${outside.remaining ? ", more due" : ""}`,
    );
  }
  // Screen versions (stage 75 step 3, ADR 0961): uploads never sealed, sealed versions past the
  // retention rule (all but the ten newest, unless held), and the files no version names.
  const screens = await step("screen versions", () =>
    sweepScreenVersions(db, clock?.() ?? new Date(), blobStoreFor(env)),
  );
  if (screens && (screens.openRemoved || screens.sealedRemoved || screens.filesQueued)) {
    console.log(
      `screen versions: ${screens.openRemoved} unsealed and ${screens.sealedRemoved} old version(s) removed, ${screens.filesQueued} file(s) queued for deletion`,
    );
  }
  // Erase requests past their due date: admins are told once a day until staff close them.
  const eraseRequests = await step("overdue erase requests", () =>
    notifyOverdueEraseRequests(db, clock?.() ?? new Date()),
  );
  // Orders (stage 25, ADR 0429): late payments undecided and balances past due, told daily.
  const orders = await step("order notices", () => runOrderNotices(db, now));
  // Acceptances kept after an erase, past their retention period (stage 44, ADR 0646): deleted,
  // a bounded number per round; nothing runs and nothing is audited when none is due.
  const agreements = await step("kept agreements", () =>
    runAgreementRetention(db, {
      floor: parseFloor(env.APPROVAL_FLOOR),
      ...(clock ? { clock } : {}),
    }),
  );
  // Health answers and letters kept after an erase, past their own date (stage 177, ADR 2374).
  const health = await step("kept health answers", () =>
    runHealthRetention(db, {
      floor: parseFloor(env.APPROVAL_FLOOR),
      ...(clock ? { clock } : {}),
    }),
  );
  if (health?.purged) console.log(`health answers: ${health.purged} kept check(s) purged`);
  if (agreements?.purged) console.log(`agreements: ${agreements.purged} kept acceptance(s) purged`);
  return {
    purge,
    expired,
    audit,
    runs,
    compacted,
    storage,
    events,
    notifications,
    cacheReview,
    eraseRequests,
    orders,
    agreements,
    idempotencyKeys,
    outside,
    screens,
    files,
  };
}

/**
 * The 10-minute cron's blob step (ADR 0320): deletes the files (synced email bodies) that
 * erases, the Trash purge and sync queued in core_blob_deletion, retrying what the post-commit
 * drain missed. Never throws.
 */
export async function runBlobDeletionCron(env: { DB: CrmDb; BLOBS?: Bucket }) {
  const blobs = blobStoreFor(env);
  if (!blobs) return null;
  try {
    const result = await drainAllBlobDeletions(env.DB.query, blobs, 20);
    if (result.deleted || result.failed) {
      console.log(`blob deletions: ${result.deleted} deleted, ${result.failed} failed`);
    }
    return result;
  } catch (error) {
    console.error("blob deletion drain failed", errorForLog(error));
    return null;
  }
}

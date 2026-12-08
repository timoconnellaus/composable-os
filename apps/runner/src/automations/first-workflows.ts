// The first install or upgrade that gives a host its Workflows (COS-18, after PR #550).
//
// Until #550 a Worker's Workflows were never created (uploading the Worker does not create them),
// so every event batch that matched an enabled automation threw at `createBatch`, was retried and
// dead-lettered with its search embeddings and notification routes, and left its runs `queued`
// with no Workflow instance behind them; runs over the runs-per-minute rail piled up as deferred.
//
// The deploy writes WORKFLOWS_CREATED_SETTING (the time) just before it first creates a host's
// Workflows (`packages/release/src/deploy.ts`, the Workflows step). The next minute tick, before
// the deferred drain, expires every run still `queued` from before then, deferred or not, so none
// fires late; triggers one full search re-index (the published-text index through
// `runReindexDue`, and every record's embedding through the embedding backfill, whose drain
// re-embeds only text that moved on); and removes the setting in the same batch, so it happens
// once. A run queued after the Workflows exist is never touched.
import { EMBEDDING_BACKFILL_SETTING, PUBLISHED_TEXT_SETTING } from "@composable-os/core";
import { createCrmDb } from "@composable-os/db";

/** core_settings key the deploy writes (the same string in `packages/release/src/deploy.ts`). */
export const WORKFLOWS_CREATED_SETTING = "automation_workflows_created_at";
/** The status reason of a run expired because the host had no Workflows when it was queued. */
export const NO_WORKFLOWS_REASON = "host had no Workflows";

/**
 * Expires the runs queued before the host had Workflows and starts the one re-index, when the
 * deploy has just created them. A quiet minute is one read by key. Null when there was nothing to
 * do.
 */
export async function expireRunsBeforeWorkflows(
  env: { DB: D1Database },
  at: Date,
): Promise<{ expired: number } | null> {
  const crm = createCrmDb(env.DB);
  const db = crm.query;
  const marker = await db
    .selectFrom("core_settings")
    .select("value")
    .where("key", "=", WORKFLOWS_CREATED_SETTING)
    .executeTakeFirst();
  if (!marker) return null;
  // A JSON string (core_settings holds JSON): the time just before the first was created.
  const cutoff = JSON.parse(marker.value) as string;
  const now = at.toISOString();
  const before = await db
    .selectFrom("core_automation_runs")
    .select((eb) => eb.fn.countAll<number>().as("n"))
    .where("status", "=", "queued")
    .where("started_at", "<", cutoff)
    .executeTakeFirst();
  const backfill = JSON.stringify({ after: 0, done: false, full: true });
  await crm.batch([
    db
      .updateTable("core_automation_runs")
      .set({
        status: "expired",
        status_reason: NO_WORKFLOWS_REASON,
        finished_at: now,
        updated_at: now,
      })
      .where("status", "=", "queued")
      .where("started_at", "<", cutoff),
    // The published-text index is made again from nothing by the minute cron's `runReindexDue`.
    db.deleteFrom("core_settings").where("key", "=", PUBLISHED_TEXT_SETTING),
    // Every record's embedding is queued again by the app's embedding catch-up.
    db
      .insertInto("core_settings")
      .values({
        key: EMBEDDING_BACKFILL_SETTING,
        value: backfill,
        updated_at: now,
        updated_by: null,
      })
      .onConflict((oc) => oc.column("key").doUpdateSet({ value: backfill, updated_at: now })),
    // Only the marker this tick read: a deploy that wrote a later one since is handled next tick.
    db
      .deleteFrom("core_settings")
      .where("key", "=", WORKFLOWS_CREATED_SETTING)
      .where("value", "=", marker.value),
  ]);
  const expired = Number(before?.n ?? 0);
  console.log(
    `first upgrade with Workflows: expired ${expired} runs queued before ${cutoff}; search re-index started`,
  );
  return { expired };
}

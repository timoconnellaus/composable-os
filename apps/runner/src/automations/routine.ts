// A routine's run (ADR 0343). A routine has no extension code, so its Workflow does two things:
//
//   checks ─► plain gates, then Jev gates, before any model call
//   deliver ─► one `routine-delivery` job in the client's queue, for the person's assistant thread
//
// The job holds ids only: nothing about a person sits in the queue. Until stage 72 brings the
// assistant to the Node host no process handles the kind, so deliveries wait as jobs (stage 68
// step 8). The checks stay in the run's `report`, where the why panel and an erase find them.
import {
  judgeUsageStatement,
  loadTriggerRecord,
  parseDefinition,
  ROUTINE_EXTENSION,
  type RoutineDeliveryMessage,
  type RoutineRunReport,
  runRoutineChecks,
} from "@composable-os/core";
import { enqueue, ROUTINE_DELIVERY_RULES } from "@composable-os/core/queue";
import { jobScopeOf } from "@composable-os/db/job-scopes";
import { runnerJudge } from "../extensions/ai.ts";
import type { AutomationRunParams } from "./dispatch.ts";
import { PermanentStepError, type RunEnv } from "./run.ts";

export type RoutineRunEnv = RunEnv;

export const isRoutineRun = (params: AutomationRunParams) =>
  params.extensionId === ROUTINE_EXTENSION;

export interface RoutineChecked {
  deliver: boolean;
  /** Why it stopped, for run history. */
  reason?: string;
}

/** Step `checks`: is it still wanted, and do its gates pass? Stores what it found on the run. */
export async function checkRoutineRun(
  env: RoutineRunEnv,
  params: AutomationRunParams,
  judge = runnerJudge(env),
): Promise<RoutineChecked> {
  const crm = env.DB;
  const row = await crm.query
    .selectFrom("core_routine as r")
    .innerJoin("core_user as u", "u.id", "r.owner_user_id")
    .select(["r.definition", "r.owner_user_id", "r.paused_until", "u.deactivated_at"])
    .where("r.automation_id", "=", params.automationId)
    .executeTakeFirst();
  if (!row) return { deliver: false, reason: "It no longer exists" };
  if (row.deactivated_at) return { deliver: false, reason: "Its owner's account is deactivated" };
  const now = new Date().toISOString();
  if (row.paused_until && row.paused_until > now) return { deliver: false, reason: "Snoozed" };
  const definition = parseDefinition(row.definition);
  if (!definition) throw new PermanentStepError("bad_definition", "It cannot be read any more");
  const record = params.record
    ? await loadTriggerRecord(crm.query, params.record.object, params.record.id)
    : null;
  const result = await runRoutineChecks({
    db: crm.query,
    judge,
    ownerId: row.owner_user_id,
    definition,
    record,
    now,
  });
  const report: RoutineRunReport = {
    routine: { checks: result.checks, ...(result.reason ? { reason: result.reason } : {}) },
  };
  await crm.batch([
    crm.query
      .updateTable("core_automation_runs")
      .set({ report: JSON.stringify(report), updated_at: now })
      .where("id", "=", params.runId),
    ...(result.judge.calls
      ? [judgeUsageStatement(crm.query, "routine.gate", result.judge, now)]
      : []),
  ]);
  return { deliver: result.pass, ...(result.reason ? { reason: result.reason } : {}) };
}

/** Step `deliver`: a `routine-delivery` job. A repeat is harmless: delivery is per run. */
export async function queueRoutineDelivery(
  env: RoutineRunEnv,
  params: AutomationRunParams,
): Promise<void> {
  const row = await env.DB.query
    .selectFrom("core_routine")
    .select(["id", "owner_user_id"])
    .where("automation_id", "=", params.automationId)
    .executeTakeFirst();
  if (!row) return;
  const message: RoutineDeliveryMessage = {
    v: 1,
    routineId: row.id,
    runId: params.runId,
    userId: row.owner_user_id,
  };
  await enqueue(env.DB, [{ kind: ROUTINE_DELIVERY_RULES.name, payload: message }], {
    clientId: jobScopeOf(env),
  });
}

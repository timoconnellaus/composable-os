// Agents as operations reach them (ADR 0344; stage 72 step 4): `AgentJobHost` over the queue and the
// rows of the client's schema, in place of the AgentJob Durable Objects. Nothing here runs the
// agent: `begin` and `stop` set the job's one-off wake-up (kind `agent-slice`, keyed by the job),
// which the worker process runs a slice at a time (job.ts). `wait` reads the job's row until it
// has finished; `scrub` redacts what its rows still hold. It imports only core and the database,
// so operations.ts can build it without loading the agent's code.
import type { JobMessage } from "@composable-os/agent-core";
import {
  type AgentJobHost,
  type ConversationScrub,
  isFinishedState,
  scrubMessage,
  scrubPattern,
  scrubText,
} from "@composable-os/core";
import { setWakeUp } from "@composable-os/core/queue";
import { type CrmDb, jsonColumn } from "@composable-os/db";
import { AGENT_SLICE } from "./job-kind.ts";

export { AGENT_SLICE };

/** Why a slice was woken: to work, or to remind the person of changes still waiting. */
export type SliceReason = "work" | "remind";

export interface SlicePayload {
  jobId: string;
  reason: SliceReason;
}

/** The wake-up's key: one waiting slice per job, and one waiting reminder. */
export function sliceKey(jobId: string, reason: SliceReason): string {
  return reason === "remind" ? `${jobId}:remind` : jobId;
}

/** Wakes the job's slice at `at` (now when left out), replacing a waiting one. */
export async function wakeSlice(
  db: CrmDb,
  scope: string,
  jobId: string,
  options: { reason?: SliceReason; at?: Date } = {},
): Promise<void> {
  const reason = options.reason ?? "work";
  const payload: SlicePayload = { jobId, reason };
  await setWakeUp(
    db,
    {
      kind: AGENT_SLICE.name,
      key: sliceKey(jobId, reason),
      at: (options.at ?? new Date()).toISOString(),
      payload,
    },
    { clientId: scope },
  );
}

/** How often `wait` reads the job's row. */
const WAIT_POLL_MS = 200;

/** The agents of the client whose schema `db` is, woken in its job scope `scope`. */
export function agentJobHost(db: CrmDb, scope: string): AgentJobHost {
  return {
    async begin(jobId) {
      await wakeSlice(db, scope, jobId);
    },
    async stop(jobId) {
      // `agent.stop` has said so in the row: a running slice sees it within a second and stops
      // after its step; otherwise this slice finds it stopped and finishes it.
      await wakeSlice(db, scope, jobId);
    },
    async wait(jobId, ms) {
      const until = Date.now() + ms;
      await db.query
        .updateTable("core_agent_job_work")
        .set({ awaited_until: new Date(until).toISOString() })
        .where("job_id", "=", jobId)
        .execute();
      for (;;) {
        const row = await db.query
          .selectFrom("core_agent_job")
          .select("state")
          .where("id", "=", jobId)
          .executeTakeFirst();
        if (!row || isFinishedState(row.state)) return true;
        if (Date.now() + WAIT_POLL_MS > until) return false;
        await new Promise((resolve) => setTimeout(resolve, WAIT_POLL_MS));
      }
    },
    async scrub(jobId, scrub) {
      await scrubAgentWork(db, jobId, scrub);
    },
  };
}

/** Redacts an erased subject from a job's working rows: its brief and its messages. */
export async function scrubAgentWork(
  db: CrmDb,
  jobId: string,
  scrub: ConversationScrub,
): Promise<void> {
  const pattern = scrubPattern(scrub);
  if (!pattern) return;
  const work = await db.query
    .selectFrom("core_agent_job_work")
    .select("spec")
    .where("job_id", "=", jobId)
    .executeTakeFirst();
  if (work) {
    const spec = jsonColumn<{
      title: string;
      brief: string;
      records: { object: string; id: string }[];
    }>(work.spec);
    await db.query
      .updateTable("core_agent_job_work")
      .set({
        spec: JSON.stringify({
          ...spec,
          title: scrubText(spec.title, pattern),
          brief: scrubText(spec.brief, pattern),
          records: spec.records.filter((r) => !scrub.terms.includes(r.id)),
        }),
      })
      .where("job_id", "=", jobId)
      .execute();
  }
  const rows = await db.query
    .selectFrom("core_agent_job_message")
    .select(["seq", "message"])
    .where("job_id", "=", jobId)
    .execute();
  for (const row of rows) {
    const message = jsonColumn<JobMessage>(row.message);
    const after = JSON.stringify(scrubMessage(message, pattern));
    const before = JSON.stringify(message);
    if (after === before) continue;
    await db.query
      .updateTable("core_agent_job_message")
      .set({ message: after })
      .where("job_id", "=", jobId)
      .where("seq", "=", Number(row.seq))
      .execute();
  }
}

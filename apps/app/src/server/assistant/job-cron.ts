// The agents' sweep (ADR 0344), on the 10-minute schedule: starts what is queued (a routine in the
// runner can queue a job but does not start it), and nudges a running job gone quiet (its next
// slice is woken; a slice still working keeps the job, job.ts).
import { sweepAgentJobs } from "@composable-os/core";
import { agentJobsFor, type OperationsEnv } from "../operations.ts";

export async function runAgentJobCron(env: unknown): Promise<void> {
  const appEnv = env as OperationsEnv;
  await sweepAgentJobs(appEnv.DB, agentJobsFor(appEnv));
}

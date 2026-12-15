// The queue kind of an agent's slices (stage 72 step 4): its name and rules alone, so the worker
// process can list it without loading the agent's code (job.ts runs it, job-host.ts wakes it).
import type { JobRules } from "@composable-os/core/queue";

/** An agent's slices on the queue: a few at once, a failed hand-over retried after 30 seconds. */
export const AGENT_SLICE = {
  name: "agent-slice",
  batchSize: 8,
  retries: 3,
  retryDelayMs: 30_000,
} as const satisfies JobRules;

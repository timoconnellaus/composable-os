// The queue kinds of the assistant's background work: an agent's slices (stage 72 step 4; job.ts
// runs them, job-host.ts wakes them) and compaction's idle wake-up (stage 72 step 3, thread.ts),
// their names and rules alone, so the worker process can list them without loading their code.
import type { JobRules } from "@composable-os/core/queue";

/** An agent's slices on the queue: a few at once, a failed hand-over retried after 30 seconds. */
export const AGENT_SLICE = {
  name: "agent-slice",
  batchSize: 8,
  retries: 3,
  retryDelayMs: 30_000,
} as const satisfies JobRules;

/** Compaction's idle wake-up (ADR 0341), keyed by the person: asks the thread's planner again. */
export const ASSISTANT_IDLE = {
  name: "assistant-idle",
  batchSize: 8,
  retries: 2,
  retryDelayMs: 60_000,
} as const satisfies JobRules;

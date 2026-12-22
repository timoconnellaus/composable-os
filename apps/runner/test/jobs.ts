// Driving the queue of our own and the workflow engine in the runner's tests (stage 68 step 8), in
// place of the Workflows introspector and the queues' message batches: `drainJobs` runs what is due
// in a schema with the runner's kinds, as the worker does, until nothing is due now; and
// `runWorkflows` runs the instances made inside it to their end, with sleeps and retry delays
// taken out (Workflows' `disableSleeps` and `disableRetryDelays`), a wait for an event left as it is.

import { type RunDueResult, runDue } from "@composable-os/core/queue";
import {
  DEFAULT_STEP_RETRIES,
  type StepConfig,
  type WorkflowStep,
} from "@composable-os/core/workflows";
import { env } from "@composable-os/db/testing/env";
import { vi } from "vitest";
import { configureAutomationEngines, runnerJobKinds } from "../src/automations/engine.ts";
import { db } from "./helpers.ts";

/** Runs the due jobs of `target`'s schema (the test's own by default) until none is due now. */
export async function drainJobs(
  target: Env = env,
  options: { rounds?: number } = {},
): Promise<RunDueResult[]> {
  const results: RunDueResult[] = [];
  for (let round = 0; round < (options.rounds ?? 100); round++) {
    const result = await runDue({ db: target.DB, kinds: runnerJobKinds(target) });
    results.push(result);
    if (result.ran === 0 && !result.more) break;
  }
  return results;
}

/** A step to fail on purpose: its first `times` attempts throw (Workflows' `mockStepError`). */
export interface FailStep {
  name: string;
  times: number;
  error?: Error;
}

/** What a test changes of the steps: a step failed on purpose, waits that time out at once. */
export interface FastOptions {
  fail?: FailStep;
  /** Waits for an event that time out at once (Workflows' `forceEventTimeout`). */
  timeOut?: readonly string[];
}

/** `step` with sleeps and retry delays taken out, `fail`'s attempts thrown and `timeOut`'s waits ended. */
export function fastSteps(
  step: WorkflowStep,
  fail?: FailStep & { failed: number },
  timeOut: readonly string[] = [],
): WorkflowStep {
  const quick = (config: StepConfig): StepConfig => ({
    ...config,
    retries: { ...(config.retries ?? DEFAULT_STEP_RETRIES), delay: 0 },
  });
  return {
    do: (<T>(name: string, a: StepConfig | (() => Promise<T>), b?: () => Promise<T>) => {
      const config = typeof a === "function" ? {} : a;
      const fn = (typeof a === "function" ? a : b) as () => Promise<T>;
      const run =
        fail && name === fail.name
          ? async () => {
              if (fail.failed < fail.times) {
                fail.failed += 1;
                throw fail.error ?? new Error("transient");
              }
              return fn();
            }
          : fn;
      return step.do(name, quick(config), run);
    }) as WorkflowStep["do"],
    sleep: (name) => step.sleep(name, 0),
    waitForEvent: (name, options) =>
      step.waitForEvent(name, timeOut.includes(name) ? { ...options, timeout: 0 } : options),
  };
}

/** The engines with fast steps until disposed; `drain` runs the due jobs (the introspector's stand-in). */
export interface FastEngines {
  drain(target?: Env): Promise<void>;
  [Symbol.asyncDispose](): Promise<void>;
}

/** Makes the engines run with fast steps until disposed (for a test that drives them itself). */
export function fastEngines(options: FastOptions = {}): FastEngines {
  const failing = options.fail ? { ...options.fail, failed: 0 } : undefined;
  configureAutomationEngines({ step: (step) => fastSteps(step, failing, options.timeOut) });
  return {
    async drain(target: Env = env) {
      await drainJobs(target);
    },
    async [Symbol.asyncDispose]() {
      configureAutomationEngines();
    },
  };
}

/**
 * Runs `fn`, then every job it left (the automation events it enqueued, the instances it made) to
 * the end, with fast steps, and checks every instance made in the meantime ended as `status`.
 */
export async function runWorkflows<T>(
  fn: () => Promise<T>,
  options: FastOptions & { status?: "complete" | "errored" } = {},
): Promise<T> {
  const instances = () =>
    db.query.selectFrom("core_workflow_instances").select(["id", "status", "error"]).execute();
  const before = new Set((await instances()).map((instance) => instance.id));
  await using _fast = fastEngines(options);
  const result = await fn();
  await drainJobs();
  const made = (await instances()).filter((instance) => !before.has(instance.id));
  const wanted = options.status ?? "complete";
  const other = made.filter((instance) => instance.status !== wanted);
  if (other.length) {
    throw new Error(`instances not ${wanted}: ${JSON.stringify(other)}`);
  }
  return result;
}

/** The status of a run's workflow instance, by its run id. */
export async function instanceOfRun(runId: string) {
  return db.query
    .selectFrom("core_automation_runs as r")
    .innerJoin("core_workflow_instances as i", "i.id", "r.workflow_id")
    .select(["i.id", "i.status", "i.error"])
    .where("r.id", "=", runId)
    .executeTakeFirst();
}

/**
 * `vi.waitFor` with the due jobs run before each look: what the queue's consumer and the Workflows
 * runtime did in the background while a test polled, done in the test's own turn.
 */
export function waitWithJobs<T>(
  check: () => T | Promise<T>,
  options?: Parameters<typeof vi.waitFor>[1],
): Promise<T> {
  return vi.waitFor(async () => {
    await drainJobs();
    return check();
  }, options);
}

/**
 * `vi.waitFor` with the due jobs run before each look (stage 73 step 4): a provider's verified
 * event reaches the host through its `connection-event` job, which the worker runs; here the
 * test does, as often as it looks.
 */
export function waitDelivered<T>(
  check: () => T | Promise<T>,
  options?: Parameters<typeof vi.waitFor>[1],
): Promise<T> {
  return vi.waitFor(async () => {
    await drainJobs();
    return check();
  }, options);
}

// The workflow port (stage 68 step 6): the subset of Cloudflare Workflows the code uses, so
// `AutomationWorkflow`'s body keeps its shape when step 8 moves it onto the engine. A workflow is a
// `run(event, step)` that is replayed from the top; each named step's outcome is stored and
// returned on replay. Outside it: `create` and `createBatch` with caller-chosen ids (an existing id
// is ignored), `get(id)` with `status`, `sendEvent` and `terminate`.
import type { Compilable, CompiledQuery } from "kysely";

/** A length of time: milliseconds, or "N unit" ("30 seconds", "1 hour", "2 days"). */
export type Duration = number | string;

/** A step's retry policy and time limit; Cloudflare's defaults where left out. */
export interface StepConfig {
  retries?: {
    /** Retries after the first attempt. */
    limit: number;
    delay: Duration;
    backoff?: "constant" | "linear" | "exponential";
  };
  /** How long one attempt may take before it counts as failed. */
  timeout?: Duration;
}

/** What `run` is handed. */
export interface WorkflowEvent<P = unknown> {
  payload: P;
  timestamp: Date;
  instanceId: string;
}

/** An event a wait took. */
export interface ReceivedEvent<T = unknown> {
  type: string;
  payload: T;
  timestamp: Date;
}

/** What a workflow's `run` calls; each name is a step whose outcome is kept. */
export interface WorkflowStep {
  do<T>(name: string, fn: () => Promise<T>): Promise<T>;
  do<T>(name: string, config: StepConfig, fn: () => Promise<T>): Promise<T>;
  sleep(name: string, duration: Duration): Promise<void>;
  /** The first event of `type` not taken by another wait; throws a WorkflowTimeoutError after `timeout`. */
  waitForEvent<T = unknown>(
    name: string,
    options: { type: string; timeout?: Duration },
  ): Promise<ReceivedEvent<T>>;
}

/** A workflow: its name (what an instance is created as) and its body. */
export interface WorkflowDefinition<P = unknown> {
  name: string;
  run(event: WorkflowEvent<P>, step: WorkflowStep): Promise<unknown>;
}

export type InstanceStatusName =
  | "queued"
  | "running"
  | "waiting"
  | "complete"
  | "errored"
  | "terminated";

export interface InstanceStatus {
  status: InstanceStatusName;
  /** What `run` returned, once complete. */
  output?: unknown;
  /** Why it errored. */
  error?: string;
}

export interface WorkflowInstance {
  readonly id: string;
  status(): Promise<InstanceStatus>;
  /** Kept for the instance's first wait of `type` that has not taken one. */
  sendEvent(event: { type: string; payload?: unknown }): Promise<void>;
  /** Ends it: no further step runs. */
  terminate(): Promise<void>;
}

export interface CreateOptions<P = unknown> {
  /** Its id; a new one when left out. An id that exists is ignored. */
  id?: string;
  params?: P;
}

/** One workflow's binding, as the automation Workflow's binding in the Worker's env was. */
export interface Workflow<P = unknown> {
  create(options?: CreateOptions<P>): Promise<WorkflowInstance>;
  createBatch(list: readonly CreateOptions<P>[]): Promise<WorkflowInstance[]>;
  /** The statements that create `list` in the caller's own batch, committed with the change. */
  createBatchStatements(list: readonly CreateOptions<P>[]): (Compilable | CompiledQuery)[];
  /** The instance; throws when there is none. */
  get(id: string): Promise<WorkflowInstance>;
}

/** Thrown by a step: not retried, and thrown into `run` at once. */
export class NonRetryableError extends Error {
  override name = "NonRetryableError";
}

/** Thrown by `waitForEvent` when its timeout passes with no event. */
export class WorkflowTimeoutError extends Error {
  override name = "WorkflowTimeoutError";
}

const UNITS: Record<string, number> = {
  millisecond: 1,
  second: 1_000,
  minute: 60_000,
  hour: 60 * 60_000,
  day: 24 * 60 * 60_000,
  week: 7 * 24 * 60 * 60_000,
};

/** A duration in milliseconds; throws on one it cannot read. */
export function durationMs(duration: Duration): number {
  if (typeof duration === "number") {
    if (!Number.isFinite(duration) || duration < 0) throw new Error(`Bad duration: ${duration}`);
    return duration;
  }
  const match = /^\s*(\d+(?:\.\d+)?)\s*([a-z]+?)s?\s*$/i.exec(duration);
  const unit = match ? UNITS[(match[2] as string).toLowerCase()] : undefined;
  if (!match || unit === undefined) throw new Error(`Bad duration: ${duration}`);
  return Number(match[1]) * unit;
}

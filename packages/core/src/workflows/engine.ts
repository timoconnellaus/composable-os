// The workflow engine of our own (stage 68 step 6, ADR 1310 decision 14): Cloudflare's step model
// over three tables in the client's schema (migration 1757), driven by the queue's jobs.
//
// - **An instance** is a row: its workflow, params, status, output or error. **A step** is a row per
//   instance and name: its result or its error, its attempts and when it wakes. **An event** is a
//   row per `sendEvent`, kept until a wait of its type takes it, so one sent before its wait is
//   kept for it.
// - **A slice** is a job of kind `workflow-slice`. It takes the instance's lease (one statement: the
//   lease and its expiry, if free or lapsed), replays `run` from the top returning stored results,
//   and runs each step that has no result yet, until `run` returns or a step has to wait: a sleep,
//   a wait for an event, a retry's delay, or the slice's time spent. Then it sets the instance's
//   wake-up (a one-off wake-up of the queue, keyed by the instance) for when it can go on, and
//   gives the lease back.
// - **One slice at a time per instance, across processes.** A slice that finds the lease held
//   leaves: `sendEvent` marks the instance `pending`, and the holder, giving the lease back, sees it
//   and enqueues the next slice; a wake-up at the lease's expiry covers a holder that died.
// - **A step runs once:** its outcome is stored before the slice goes on, and a replay returns it.
//   A step cut off by a process that died has no outcome, so it runs again once the lease lapses
//   (the lease covers the step's timeout), as a Cloudflare step does after an isolate restart.
// - **Retries** follow the step's policy (Cloudflare's defaults where it gives none). A
//   NonRetryableError, or the last retry's error, is stored and thrown into `run`, which may catch
//   it; an error `run` lets out ends the instance as errored.
// - **`createBatchStatements`** creates instances in the caller's own batch, with their first
//   slices: an instance exists if and only if the change committed, and an id that exists is
//   ignored (nothing is enqueued for it).
//
// The engine reads its clock for every time it stores, so a test moves time without waiting. A
// failure of the engine's own statements is not the run's: the slice's job is retried by the
// queue's rules and the instance is left as it was.
//
// Not yet wired (stage 68 step 8 puts AutomationWorkflow on it and runs the slices in the worker).
import type { CrmDb } from "@composable-os/db";
import { notifyStatement } from "@composable-os/db/notices";
import { type Compilable, type CompiledQuery, sql } from "kysely";
import { newId } from "../ids.ts";
import {
  cancelWakeUpStatement,
  DEFAULT_CLAIM_MS,
  enqueueStatements,
  JOBS_CHANNEL,
  type JobKind,
  type JobRules,
  wakeUpStatements,
} from "../queue/index.ts";
import {
  type CreateOptions,
  durationMs,
  type InstanceStatus,
  type InstanceStatusName,
  NonRetryableError,
  type ReceivedEvent,
  type StepConfig,
  type Workflow,
  type WorkflowDefinition,
  type WorkflowInstance,
  type WorkflowStep,
  WorkflowTimeoutError,
} from "./port.ts";

/** A slice of a workflow instance: a job in the client's queue. */
export const WORKFLOW_SLICE_RULES = {
  name: "workflow-slice",
  batchSize: 10,
  retries: 5,
  retryDelayMs: 10_000,
} as const satisfies JobRules;

/** A step's retries when it names none (Cloudflare's defaults). */
export const DEFAULT_STEP_RETRIES = {
  limit: 5,
  delay: 10_000,
  backoff: "exponential",
} as const satisfies NonNullable<StepConfig["retries"]>;
/** How long one attempt of a step may take when it names no timeout (Cloudflare's default). */
export const DEFAULT_STEP_TIMEOUT_MS = 10 * 60_000;
/** How long a wait for an event lasts when it names no timeout (Cloudflare's default). */
export const DEFAULT_WAIT_TIMEOUT_MS = 24 * 60 * 60_000;
/** How long a slice runs steps before it hands over to the next one. */
export const DEFAULT_SLICE_MS = 30_000;
/** A step's lease is its timeout and this much more. */
const LEASE_MARGIN_MS = 60_000;
/** Finished instances (and their steps and events) are kept this long, then swept. */
export const FINISHED_KEEP_MS = 30 * 24 * 60 * 60_000;
/** An error kept for an instance or a step is cut to this many characters. */
const ERROR_MAX = 1_000;

const ACTIVE = ["queued", "running", "waiting"] as const;
const TIMER = (instanceId: string) => instanceId;
const LEASE_CHECK = (instanceId: string) => `lease:${instanceId}`;

export interface WorkflowEngineOptions {
  /** The client's schema. */
  db: CrmDb;
  /** The client, named in the notice a commit that enqueues a slice sends. */
  clientId: string;
  /** The workflows this process runs. */
  workflows: readonly WorkflowDefinition<never>[];
  /** The clock (tests). */
  now?: () => Date;
  /** A slice's lease before its first step (default the queue's claim). */
  leaseMs?: number;
  /** How long a slice runs steps before it hands over (default DEFAULT_SLICE_MS). */
  sliceMs?: number;
}

export interface WorkflowEngine {
  /** A workflow's binding; throws for one this engine was not given. */
  workflow<P = unknown>(name: string): Workflow<P>;
  /** The job kind that runs slices, for `runDue`. */
  readonly kind: JobKind<never>;
  /** Runs one slice of an instance now (what the kind's handler does for each job). */
  runSlice(instanceId: string): Promise<void>;
}

interface StepRow {
  state: "waiting" | "done" | "failed";
  result: unknown;
  error: StoredError | null;
  attempts: number;
  wakeAt: number | null;
}

interface StoredError {
  name: string;
  message: string;
}

/** Why a replay stopped before `run` returned. */
class Halt {
  constructor(
    readonly reason:
      | { kind: "wait"; at: number }
      | { kind: "lost" }
      | { kind: "crash"; error: unknown },
  ) {}
}

const iso = (ms: number) => new Date(ms).toISOString();
const msOf = (value: unknown): number =>
  value instanceof Date ? value.getTime() : Date.parse(String(value));
const json = (value: unknown) => JSON.stringify(value === undefined ? null : value);
const errorText = (error: unknown) =>
  (error instanceof Error ? error.message : String(error)).slice(0, ERROR_MAX);

/** The error a failed step stored, as `run` is handed it on every replay. */
function revive(stored: StoredError): Error {
  const error =
    stored.name === "NonRetryableError"
      ? new NonRetryableError(stored.message)
      : stored.name === "WorkflowTimeoutError"
        ? new WorkflowTimeoutError(stored.message)
        : new Error(stored.message);
  if (error.name !== stored.name) error.name = stored.name;
  return error;
}

function backoffMs(retries: NonNullable<StepConfig["retries"]>, attempt: number): number {
  const base = durationMs(retries.delay);
  switch (retries.backoff ?? "constant") {
    case "linear":
      return base * attempt;
    case "exponential":
      return base * 2 ** (attempt - 1);
    default:
      return base;
  }
}

function withTimeout<T>(promise: Promise<T>, ms: number, name: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`Step ${name} timed out after ${ms} ms`)), ms);
    (timer as { unref?: () => void }).unref?.();
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

export function createWorkflowEngine(options: WorkflowEngineOptions): WorkflowEngine {
  const { db, clientId } = options;
  const clock = options.now ?? (() => new Date());
  const leaseMs = options.leaseMs ?? DEFAULT_CLAIM_MS;
  const sliceMs = options.sliceMs ?? DEFAULT_SLICE_MS;
  const definitions = new Map(options.workflows.map((def) => [def.name, def]));

  const poke = (instanceId: string, now: Date) =>
    enqueueStatements(db, [{ kind: WORKFLOW_SLICE_RULES.name, payload: { instanceId } }], {
      clientId,
      now,
    });
  const wakeAt = (key: string, instanceId: string, at: number, now: Date) =>
    wakeUpStatements(
      db,
      { kind: WORKFLOW_SLICE_RULES.name, key, at: iso(at), payload: { instanceId } },
      { clientId, now },
    );
  const cancelWakes = (instanceId: string) => [
    cancelWakeUpStatement(db, WORKFLOW_SLICE_RULES.name, TIMER(instanceId)),
    cancelWakeUpStatement(db, WORKFLOW_SLICE_RULES.name, LEASE_CHECK(instanceId)),
  ];

  function createStatements(
    workflow: string,
    list: readonly CreateOptions[],
  ): { ids: string[]; statements: (Compilable | CompiledQuery)[] } {
    const seen = new Set<string>();
    const rows: { id: string; params: string; jobId: string }[] = [];
    for (const item of list) {
      const id = item.id ?? newId("workflowInstance");
      if (seen.has(id)) continue;
      seen.add(id);
      rows.push({ id, params: json(item.params ?? {}), jobId: newId("queueJob") });
    }
    if (rows.length === 0) return { ids: [], statements: [] };
    const now = clock();
    const at = now.toISOString();
    const payloads = rows.map((row) => json({ instanceId: row.id }));
    // One statement: the instances that did not exist, and a first slice for each of them only.
    const insert = sql`WITH created AS (
        INSERT INTO core_workflow_instances (id, workflow, params, status, pending, created_at, updated_at)
        VALUES ${sql.join(
          rows.map(
            (row) =>
              sql`(${row.id}, ${workflow}, ${row.params}::jsonb, 'queued', false, ${at}::timestamptz, ${at}::timestamptz)`,
          ),
        )}
        ON CONFLICT (id) DO NOTHING
        RETURNING id)
      INSERT INTO core_jobs (id, kind, key, payload, due_at, attempts, state, created_at)
      SELECT v.job_id, ${WORKFLOW_SLICE_RULES.name}, NULL, v.payload::jsonb, ${at}::timestamptz, 0,
        'waiting', ${at}::timestamptz
      FROM created JOIN (VALUES ${sql.join(
        rows.map((row, i) => sql`(${row.id}, ${row.jobId}, ${payloads[i]})`),
      )}) AS v (instance_id, job_id, payload) ON v.instance_id = created.id`.compile(db.query);
    // The queue's notice, so the worker wakes when the batch commits.
    return {
      ids: rows.map((row) => row.id),
      statements: [insert, notifyStatement(JOBS_CHANNEL, clientId)],
    };
  }

  function instance(workflow: string, id: string): WorkflowInstance {
    return {
      id,
      async status(): Promise<InstanceStatus> {
        const row = await db.query
          .selectFrom("core_workflow_instances")
          .select(["status", "output", "error"])
          .where("id", "=", id)
          .where("workflow", "=", workflow)
          .executeTakeFirst();
        if (!row) throw new Error(`Workflow instance ${id} not found`);
        const status: InstanceStatus = { status: row.status as InstanceStatusName };
        if (row.status === "complete") status.output = row.output ?? null;
        if (row.error !== null) status.error = row.error;
        return status;
      },
      async sendEvent(event) {
        const now = clock();
        await db.batch([
          db.query.insertInto("core_workflow_events").values({
            id: newId("workflowEvent", now.getTime()),
            instance_id: id,
            type: event.type,
            payload: json(event.payload),
            received_at: now.toISOString(),
          }),
          db.query
            .updateTable("core_workflow_instances")
            .set({ pending: true })
            .where("id", "=", id)
            .where("status", "in", ACTIVE),
          ...poke(id, now),
        ]);
      },
      async terminate() {
        const at = clock().toISOString();
        await db.batch([
          db.query
            .updateTable("core_workflow_instances")
            .set({
              status: "terminated",
              lease: null,
              lease_expires_at: null,
              pending: false,
              updated_at: at,
              finished_at: at,
            })
            .where("id", "=", id)
            .where("status", "in", ACTIVE),
          ...cancelWakes(id),
        ]);
      },
    };
  }

  function binding<P>(name: string): Workflow<P> {
    if (!definitions.has(name)) throw new Error(`This engine has no workflow named ${name}`);
    const createBatch = async (list: readonly CreateOptions<P>[]) => {
      const { ids, statements } = createStatements(name, list);
      if (statements.length) await db.batch(statements);
      return ids.map((id) => instance(name, id));
    };
    return {
      async create(item = {}) {
        const [made] = await createBatch([item]);
        return made as WorkflowInstance;
      },
      createBatch,
      createBatchStatements(list) {
        return createStatements(name, list).statements;
      },
      async get(id) {
        const row = await db.query
          .selectFrom("core_workflow_instances")
          .select("id")
          .where("id", "=", id)
          .where("workflow", "=", name)
          .executeTakeFirst();
        if (!row) throw new Error(`Workflow instance ${id} not found`);
        return instance(name, id);
      },
    };
  }

  async function runSlice(instanceId: string): Promise<void> {
    const started = Date.now();
    const token = newId("queueJob");
    const t0 = clock();
    const { rows: taken } = await sql<{
      workflow: string;
      params: unknown;
      created_at: unknown;
    }>`UPDATE core_workflow_instances
      SET lease = ${token}, lease_expires_at = ${iso(t0.getTime() + leaseMs)}::timestamptz,
        pending = false, updated_at = ${t0.toISOString()}::timestamptz,
        status = CASE WHEN status = 'queued' THEN 'running' ELSE status END
      WHERE id = ${instanceId} AND status IN ('queued', 'running', 'waiting')
        AND (lease IS NULL OR lease_expires_at <= ${t0.toISOString()}::timestamptz)
      RETURNING workflow, params, created_at`.execute(db.query);
    const held = taken[0];
    if (!held) {
      // Finished, gone, or another slice holds it: that holder goes on, and if it died, a
      // wake-up at its lease's expiry takes the instance over.
      const row = await db.query
        .selectFrom("core_workflow_instances")
        .select(["status", "lease_expires_at"])
        .where("id", "=", instanceId)
        .executeTakeFirst();
      if (row && (ACTIVE as readonly string[]).includes(row.status) && row.lease_expires_at) {
        await db.batch(wakeAt(LEASE_CHECK(instanceId), instanceId, msOf(row.lease_expires_at), t0));
      }
      return;
    }

    const steps = new Map<string, StepRow>();
    for (const row of await db.query
      .selectFrom("core_workflow_steps")
      .select(["name", "state", "result", "error", "attempts", "wake_at"])
      .where("instance_id", "=", instanceId)
      .execute()) {
      steps.set(row.name, {
        state: row.state,
        result: row.result ?? null,
        error: (row.error as StoredError | null) ?? null,
        attempts: Number(row.attempts),
        wakeAt: row.wake_at === null ? null : msOf(row.wake_at),
      });
    }

    let halted: Halt | null = null;
    const halt = (reason: Halt["reason"]): never => {
      halted ??= new Halt(reason);
      throw halted;
    };
    /** The engine's own statements: a failure of theirs is the slice's, not the run's. */
    const own = async <T>(work: () => Promise<T>): Promise<T> => {
      try {
        return await work();
      } catch (error) {
        return halt({ kind: "crash", error });
      }
    };
    const store = (name: string, row: StepRow) =>
      own(async () => {
        await db.query
          .insertInto("core_workflow_steps")
          .values({
            instance_id: instanceId,
            name,
            state: row.state,
            result: row.state === "done" ? json(row.result) : null,
            error: row.error ? json(row.error) : null,
            attempts: row.attempts,
            wake_at: row.wakeAt === null ? null : iso(row.wakeAt),
            updated_at: clock().toISOString(),
          })
          .onConflict((conflict) =>
            conflict.columns(["instance_id", "name"]).doUpdateSet((eb) => ({
              state: eb.ref("excluded.state"),
              result: eb.ref("excluded.result"),
              error: eb.ref("excluded.error"),
              attempts: eb.ref("excluded.attempts"),
              wake_at: eb.ref("excluded.wake_at"),
              updated_at: eb.ref("excluded.updated_at"),
            })),
          )
          .execute();
        steps.set(name, row);
      });
    /** Keeps the lease for a step of `timeoutMs`; a lease lost (terminated, or lapsed) stops. */
    const renew = async (timeoutMs: number) => {
      const now = clock().getTime();
      const kept = await own(() =>
        db.query
          .updateTable("core_workflow_instances")
          .set({ lease_expires_at: iso(now + timeoutMs + LEASE_MARGIN_MS) })
          .where("id", "=", instanceId)
          .where("lease", "=", token)
          .where("status", "in", ACTIVE)
          .executeTakeFirst(),
      );
      if (Number(kept.numUpdatedRows) === 0) halt({ kind: "lost" });
    };
    const guard = () => {
      if (halted) throw halted;
    };

    const step: WorkflowStep = {
      async do<T>(
        name: string,
        configOrFn: StepConfig | (() => Promise<T>),
        maybeFn?: () => Promise<T>,
      ): Promise<T> {
        guard();
        const [config, fn] =
          typeof configOrFn === "function"
            ? [{} as StepConfig, configOrFn]
            : [configOrFn, maybeFn as () => Promise<T>];
        const row = steps.get(name);
        if (row?.state === "done") return row.result as T;
        if (row?.state === "failed") throw revive(row.error as StoredError);
        const now = clock().getTime();
        if (row?.wakeAt != null && row.wakeAt > now) halt({ kind: "wait", at: row.wakeAt });
        if (Date.now() - started >= sliceMs) halt({ kind: "wait", at: now });
        const timeoutMs = durationMs(config.timeout ?? DEFAULT_STEP_TIMEOUT_MS);
        await renew(timeoutMs);
        const attempt = (row?.attempts ?? 0) + 1;
        let value: T;
        try {
          value = await withTimeout(fn(), timeoutMs, name);
        } catch (error) {
          const retries = config.retries ?? DEFAULT_STEP_RETRIES;
          const stored = {
            name: error instanceof Error ? error.name : "Error",
            message: errorText(error),
          };
          if (error instanceof NonRetryableError || attempt > retries.limit) {
            await store(name, {
              state: "failed",
              result: null,
              error: stored,
              attempts: attempt,
              wakeAt: null,
            });
            throw revive(stored);
          }
          const wake = clock().getTime() + backoffMs(retries, attempt);
          await store(name, {
            state: "waiting",
            result: null,
            error: stored,
            attempts: attempt,
            wakeAt: wake,
          });
          return halt({ kind: "wait", at: wake });
        }
        // What a replay returns: the value as stored.
        const result = JSON.parse(json(value)) as T;
        await store(name, { state: "done", result, error: null, attempts: attempt, wakeAt: null });
        return result;
      },

      async sleep(name, duration) {
        guard();
        const row = steps.get(name);
        if (row?.state === "done") return;
        const now = clock().getTime();
        const wake = row?.wakeAt ?? now + durationMs(duration);
        if (wake <= now) {
          await store(name, {
            state: "done",
            result: null,
            error: null,
            attempts: 1,
            wakeAt: null,
          });
          return;
        }
        if (!row) {
          await store(name, {
            state: "waiting",
            result: null,
            error: null,
            attempts: 0,
            wakeAt: wake,
          });
        }
        halt({ kind: "wait", at: wake });
      },

      async waitForEvent<T>(name: string, wait: { type: string; timeout?: string | number }) {
        guard();
        const row = steps.get(name);
        if (row?.state === "done") {
          const got = row.result as { type: string; payload: T; timestamp: string };
          return { type: got.type, payload: got.payload, timestamp: new Date(got.timestamp) };
        }
        if (row?.state === "failed") throw revive(row.error as StoredError);
        const now = clock();
        let wake = row?.wakeAt ?? null;
        if (wake === null) {
          wake = now.getTime() + durationMs(wait.timeout ?? DEFAULT_WAIT_TIMEOUT_MS);
          await store(name, {
            state: "waiting",
            result: null,
            error: null,
            attempts: 0,
            wakeAt: wake,
          });
        }
        // One statement: the first event of the type no wait took, taken, and the step done.
        const { rows } = await own(() =>
          sql<{ result: { type: string; payload: T; timestamp: string } }>`WITH taken AS (
              UPDATE core_workflow_events SET taken_by = ${name}
              WHERE id = (
                SELECT id FROM core_workflow_events
                WHERE instance_id = ${instanceId} AND type = ${wait.type} AND taken_by IS NULL
                ORDER BY received_at, id LIMIT 1 FOR UPDATE SKIP LOCKED)
              RETURNING type, payload, received_at)
            UPDATE core_workflow_steps AS s
            SET state = 'done', wake_at = NULL, attempts = 1,
              updated_at = ${now.toISOString()}::timestamptz,
              result = jsonb_build_object('type', taken.type, 'payload', taken.payload,
                'timestamp', to_char(taken.received_at AT TIME ZONE 'UTC',
                  'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))
            FROM taken
            WHERE s.instance_id = ${instanceId} AND s.name = ${name}
            RETURNING s.result`.execute(db.query),
        );
        const got = rows[0]?.result;
        if (got) {
          steps.set(name, { state: "done", result: got, error: null, attempts: 1, wakeAt: null });
          return { type: got.type, payload: got.payload, timestamp: new Date(got.timestamp) };
        }
        if (wake <= now.getTime()) {
          const stored = {
            name: "WorkflowTimeoutError",
            message: `No ${wait.type} event within the wait ${name}`,
          };
          await store(name, {
            state: "failed",
            result: null,
            error: stored,
            attempts: 0,
            wakeAt: null,
          });
          throw revive(stored);
        }
        return halt({ kind: "wait", at: wake }) as ReceivedEvent<T>;
      },
    } as WorkflowStep;

    const definition = definitions.get(held.workflow);
    let outcome: { output: unknown } | { error: unknown };
    if (!definition) {
      outcome = { error: new Error(`This process has no workflow named ${held.workflow}`) };
    } else {
      try {
        const output = await definition.run(
          {
            payload: held.params as never,
            timestamp: new Date(msOf(held.created_at)),
            instanceId,
          },
          step,
        );
        outcome = { output };
      } catch (error) {
        outcome = { error };
      }
    }

    const stopped = halted as Halt | null;
    if (stopped?.reason.kind === "lost") return;
    if (stopped?.reason.kind === "crash") {
      // Give the lease back so the job's retry can take it, and let the queue retry the slice.
      await db.query
        .updateTable("core_workflow_instances")
        .set({ lease: null, lease_expires_at: null })
        .where("id", "=", instanceId)
        .where("lease", "=", token)
        .execute()
        .catch(() => {});
      throw stopped.reason.error;
    }
    const now = clock();
    if (stopped?.reason.kind === "wait") {
      const at = stopped.reason.at;
      // While the lease is held, the wake-up is set (only a holder sets it, so the latest replay's
      // stands); then the lease is given back, and anything that arrived meanwhile gets a slice.
      await db.batch(
        at > now.getTime() ? wakeAt(TIMER(instanceId), instanceId, at, now) : poke(instanceId, now),
      );
      const { rows } = await sql<{ pending: boolean }>`UPDATE core_workflow_instances
        SET lease = NULL, lease_expires_at = NULL, updated_at = ${now.toISOString()}::timestamptz,
          status = ${at > now.getTime() ? "waiting" : "running"}
        WHERE id = ${instanceId} AND lease = ${token} AND status IN ('queued', 'running', 'waiting')
        RETURNING pending`.execute(db.query);
      if (rows[0]?.pending && at > now.getTime()) await db.batch(poke(instanceId, now));
      return;
    }
    const finish =
      "output" in outcome
        ? { status: "complete" as const, output: json(outcome.output), error: null }
        : { status: "errored" as const, output: null, error: errorText(outcome.error) };
    if ("error" in outcome) {
      console.error(`workflows: instance ${instanceId} errored`, finish.error);
    }
    await db.batch([
      db.query
        .updateTable("core_workflow_instances")
        .set({
          ...finish,
          lease: null,
          lease_expires_at: null,
          pending: false,
          updated_at: now.toISOString(),
          finished_at: now.toISOString(),
        })
        .where("id", "=", instanceId)
        .where("lease", "=", token)
        .where("status", "in", ACTIVE),
      ...cancelWakes(instanceId),
    ]);
  }

  const kind: JobKind<{ instanceId: string }> = {
    ...WORKFLOW_SLICE_RULES,
    async handle(batch) {
      // Slices of different instances run side by side; two of one instance meet at its lease.
      await Promise.all(
        batch.jobs.map(async (job) => {
          try {
            await runSlice(job.payload.instanceId);
            job.ack();
          } catch (error) {
            job.retry({ error });
          }
        }),
      );
    },
  };

  return {
    workflow: binding,
    kind: kind as JobKind<never>,
    runSlice,
  };
}

/** Drops instances finished more than `keepMs` ago, with their steps and events. */
export async function sweepWorkflows(
  db: CrmDb,
  now: Date = new Date(),
  keepMs: number = FINISHED_KEEP_MS,
): Promise<void> {
  await db.batch([
    db.query
      .deleteFrom("core_workflow_instances")
      .where("finished_at", "<", iso(now.getTime() - keepMs)),
  ]);
}

// The queue of our own (stage 68 step 5, ADR 1310 decision 14): jobs are rows in the client's
// schema (`core_jobs`, migration 1755), written through the client's CrmDb like any record.
//
// - **A job** has a kind, a payload, when it is due, its attempts, a claim with an expiry and a
//   state: waiting, done or dead. A kind declares how many are handed over at once, how many times
//   a job is retried and how long after a failure, so the two Cloudflare queues keep their rules.
// - **Enqueueing is part of the change's own batch** (`enqueueStatements`): a job exists if and
//   only if the change committed, and the batch's NOTIFY wakes the worker when it commits.
// - **`runDue`** claims what is due for each kind this process handles (one short statement that
//   sets the claim and its expiry), hands each kind its share with `ack` and `retry` on each job and
//   on the whole, and records the outcome. Claims and outcomes are writes through the client's
//   handle, so they take the client's lock for one statement; nothing holds it while a job runs.
//   A claim whose expiry passes (a process that died, or was stopped) is claimed again, so a job
//   runs at least once and a consumer tolerates a repeat.
// - **A job that fails its retries is dead**: kept with its last error, counted and listed for the
//   operator (`jobCounts`, `deadJobs`), dropped after 30 days (`sweepJobs`), and claimed by nobody.
// - **A kind with no handler in the process is not claimed**: its jobs wait for a process that has
//   one (the worker handles every kind; the app's are its `appJobKinds`).
// - **A one-off wake-up** is a job with a key: set (a second set with the same kind and key
//   replaces the waiting one), cancelled, and run at or after its time.
//
// Not yet wired (stage 68 step 8 wires it: automation events, the worker, NOTIFY and the tick).
import type { CrmDb } from "@composable-os/db";
import { notifyStatement } from "@composable-os/db/notify";
import { type Compilable, type CompiledQuery, sql } from "kysely";
import { newId } from "../ids.ts";
import { maskForLog } from "../log.ts";

/** The channel a commit that enqueued jobs notifies, with the client's id as the payload. */
export const JOBS_CHANNEL = "cos_jobs";

/** How long a claim lasts before another process may claim the job again. */
export const DEFAULT_CLAIM_MS = 5 * 60_000;
/** Done jobs are kept this long (to read what ran), then swept. */
export const DONE_KEEP_MS = 24 * 60 * 60_000;
/** Dead jobs are kept this long for the operator, then swept. */
export const DEAD_KEEP_MS = 30 * 24 * 60 * 60_000;
/** A schedule's firings are kept this long: long enough that no tick repeats a minute. */
export const FIRINGS_KEEP_MS = 24 * 60 * 60_000;
/** The last error is kept to this many characters. */
const ERROR_MAX = 1_000;

/** A kind's rules: how many at once, how many retries after the first attempt, and the delay. */
export interface JobRules {
  name: string;
  /** How many due jobs of the kind are handed over at once. */
  batchSize: number;
  /** Retries after the first attempt; a job that fails the last is dead. */
  retries: number;
  /** How long after a failure the job is due again (a `retry` may say otherwise). */
  retryDelayMs: number;
}

/** Automation events: today's `cos-automation-events` (100 a batch, 5 retries). */
export const AUTOMATION_EVENT_RULES = {
  name: "automation-event",
  batchSize: 100,
  retries: 5,
  retryDelayMs: 10_000,
} as const satisfies JobRules;

/** Routine delivery: what `cos-routine-delivery` was (10 a batch, 3 retries); the app's worker runs it. */
export const ROUTINE_DELIVERY_RULES = {
  name: "routine-delivery",
  batchSize: 10,
  retries: 3,
  retryDelayMs: 30_000,
} as const satisfies JobRules;

/** What a job is handed over as: its payload, and `ack` and `retry`, as a queue's message. */
export interface Job<P = unknown> {
  readonly id: string;
  readonly kind: string;
  /** A one-off wake-up's key, or null. */
  readonly key: string | null;
  readonly payload: P;
  /** This attempt's number: 1 the first time. */
  readonly attempts: number;
  /** Done: the job does not run again. */
  ack(): void;
  /** Failed: due again after the kind's delay (or `delayMs`), or dead past its retries. */
  retry(options?: { delayMs?: number; error?: unknown }): void;
}

/** A kind's share of the due jobs, as a queue's batch. */
export interface JobBatch<P = unknown> {
  readonly kind: string;
  readonly jobs: readonly Job<P>[];
  ackAll(): void;
  retryAll(options?: { delayMs?: number; error?: unknown }): void;
}

/**
 * A kind this process handles. A job its handler neither acked nor retried is acked when the
 * handler returns, and retried when it throws, as a queue consumer's messages are.
 */
export interface JobKind<P = unknown> extends JobRules {
  handle(batch: JobBatch<P>): Promise<void>;
}

/** A job to enqueue. */
export interface NewJob {
  kind: string;
  payload: unknown;
  /** When it is due (ISO); now when left out. */
  dueAt?: string;
  /** Its id; a new one when left out. */
  id?: string;
}

const iso = (ms: number) => new Date(ms).toISOString();

/**
 * The statements that enqueue `jobs` in the caller's own batch, committed with the change, and the
 * notice that wakes the worker for `clientId` when the batch commits.
 */
export function enqueueStatements(
  db: CrmDb,
  jobs: readonly NewJob[],
  options: { clientId: string; now?: Date },
): (Compilable | CompiledQuery)[] {
  if (jobs.length === 0) return [];
  const now = (options.now ?? new Date()).toISOString();
  return [
    db.query.insertInto("core_jobs").values(
      jobs.map((job) => ({
        id: job.id ?? newId("queueJob"),
        kind: job.kind,
        key: null,
        payload: JSON.stringify(job.payload ?? null),
        due_at: job.dueAt ?? now,
        attempts: 0,
        state: "waiting" as const,
        created_at: now,
      })),
    ),
    notifyStatement(JOBS_CHANNEL, options.clientId),
  ];
}

/** Enqueues `jobs` on their own (a batch of their own), and notifies. */
export async function enqueue(
  db: CrmDb,
  jobs: readonly NewJob[],
  options: { clientId: string; now?: Date },
): Promise<void> {
  await db.batch(enqueueStatements(db, jobs, options));
}

/** A one-off wake-up: call `kind`'s handler for this client at `at`, with a small payload. */
export interface WakeUp {
  kind: string;
  /** A second set with the same kind and key replaces the waiting one. */
  key: string;
  /** When (ISO). It fires at least once, at or after it. */
  at: string;
  payload?: unknown;
}

/**
 * The statements that set a one-off wake-up, for the caller's batch: a new waiting job, or the
 * waiting one with the same kind and key replaced (its time, its payload, its attempts; a claim on
 * it is dropped, so a run of the old one in flight does not settle the new one).
 */
export function wakeUpStatements(
  db: CrmDb,
  wakeUp: WakeUp,
  options: { clientId: string; now?: Date },
): (Compilable | CompiledQuery)[] {
  const now = (options.now ?? new Date()).toISOString();
  const payload = JSON.stringify(wakeUp.payload ?? null);
  return [
    sql`INSERT INTO core_jobs (id, kind, key, payload, due_at, attempts, state, created_at)
      VALUES (${newId("queueJob")}, ${wakeUp.kind}, ${wakeUp.key}, ${payload}::jsonb,
        ${wakeUp.at}::timestamptz, 0, 'waiting', ${now}::timestamptz)
      ON CONFLICT (kind, key) WHERE key IS NOT NULL AND state = 'waiting'
      DO UPDATE SET payload = excluded.payload, due_at = excluded.due_at, attempts = 0,
        claim = NULL, claim_expires_at = NULL, last_error = NULL`.compile(db.query),
    notifyStatement(JOBS_CHANNEL, options.clientId),
  ];
}

/** Sets a one-off wake-up on its own. */
export async function setWakeUp(
  db: CrmDb,
  wakeUp: WakeUp,
  options: { clientId: string; now?: Date },
): Promise<void> {
  await db.batch(wakeUpStatements(db, wakeUp, options));
}

/** Cancels a waiting one-off wake-up; one already running is not stopped. */
export function cancelWakeUpStatement(db: CrmDb, kind: string, key: string): Compilable {
  return db.query
    .deleteFrom("core_jobs")
    .where("kind", "=", kind)
    .where("key", "=", key)
    .where("state", "=", "waiting");
}

/** Cancels a waiting one-off wake-up on its own. */
export async function cancelWakeUp(db: CrmDb, kind: string, key: string): Promise<void> {
  await db.batch([cancelWakeUpStatement(db, kind, key)]);
}

/** How long one `runDue` may go on. */
export interface RunBudget {
  /** Stop starting batches after this long. */
  ms?: number;
  /** Stop after this many batches. */
  batches?: number;
}

export interface RunDueOptions {
  db: CrmDb;
  /** The kinds this process handles; jobs of any other kind are not claimed. */
  kinds: readonly JobKind<never>[];
  budget?: RunBudget;
  /** How long a claim lasts (default DEFAULT_CLAIM_MS). */
  claimMs?: number;
  /** The clock (tests). */
  now?: () => Date;
}

export interface RunDueResult {
  /** Batches handed over. */
  batches: number;
  /** Jobs handed over. */
  ran: number;
  acked: number;
  /** Retried and due again. */
  retried: number;
  /** Past their retries: dead. */
  dead: number;
  /** The budget ran out with work possibly left: run again. */
  more: boolean;
  /** When the earliest waiting job of a handled kind is due (ISO), or null when none waits. */
  nextDueAt: string | null;
}

interface ClaimedRow {
  id: string;
  kind: string;
  key: string | null;
  payload: unknown;
  attempts: number | string;
}

type Outcome = { acked: true } | { acked: false; delayMs?: number; error?: unknown };

const messageOf = (error: unknown) =>
  maskForLog(error instanceof Error ? error.message : String(error ?? "retried")).slice(
    0,
    ERROR_MAX,
  );

/** Claims up to `rules.batchSize` due jobs of the kind, for `claimMs`, in one statement. */
async function claim(
  db: CrmDb,
  rules: JobRules,
  token: string,
  now: Date,
  claimMs: number,
): Promise<ClaimedRow[]> {
  const at = now.toISOString();
  const { rows } = await sql<ClaimedRow>`UPDATE core_jobs
    SET claim = ${token}, claim_expires_at = ${iso(now.getTime() + claimMs)}::timestamptz,
      attempts = attempts + 1
    WHERE id IN (
      SELECT id FROM core_jobs
      WHERE state = 'waiting' AND kind = ${rules.name} AND due_at <= ${at}::timestamptz
        AND (claim_expires_at IS NULL OR claim_expires_at <= ${at}::timestamptz)
      ORDER BY due_at, id
      LIMIT ${rules.batchSize}
      FOR UPDATE SKIP LOCKED)
    RETURNING id, kind, key, payload, attempts`.execute(db.query);
  return rows;
}

/** Records each claimed job's outcome, in one batch; a job whose claim was dropped is left be. */
async function settle(
  db: CrmDb,
  rules: JobRules,
  token: string,
  jobs: readonly { row: ClaimedRow; outcome: Outcome }[],
  now: Date,
): Promise<{ acked: number; retried: number; dead: number }> {
  const at = now.toISOString();
  const counts = { acked: 0, retried: 0, dead: 0 };
  const statements: Compilable[] = [];
  const acked = jobs.filter((job) => job.outcome.acked).map((job) => job.row.id);
  if (acked.length) {
    counts.acked = acked.length;
    statements.push(
      db.query
        .updateTable("core_jobs")
        .set({ state: "done", finished_at: at, claim: null, claim_expires_at: null })
        .where("id", "in", acked)
        .where("claim", "=", token),
    );
  }
  for (const { row, outcome } of jobs) {
    if (outcome.acked) continue;
    const error = messageOf(outcome.error);
    if (Number(row.attempts) > rules.retries) {
      counts.dead += 1;
      statements.push(
        db.query
          .updateTable("core_jobs")
          .set({
            state: "dead",
            finished_at: at,
            last_error: error,
            claim: null,
            claim_expires_at: null,
          })
          .where("id", "=", row.id)
          .where("claim", "=", token),
      );
      console.error(
        `queue: job ${row.id} (${row.kind}) is dead after ${row.attempts} attempts`,
        error,
      );
    } else {
      counts.retried += 1;
      statements.push(
        db.query
          .updateTable("core_jobs")
          .set({
            due_at: iso(now.getTime() + (outcome.delayMs ?? rules.retryDelayMs)),
            last_error: error,
            claim: null,
            claim_expires_at: null,
          })
          .where("id", "=", row.id)
          .where("claim", "=", token),
      );
    }
  }
  if (statements.length) await db.batch(statements);
  return counts;
}

/** Hands `rows` to `kind`'s handler as one batch and returns each job's outcome. */
async function handOver(
  kind: JobKind<never>,
  rows: readonly ClaimedRow[],
): Promise<{ row: ClaimedRow; outcome: Outcome }[]> {
  const outcomes = new Map<string, Outcome>();
  const decide = (id: string, outcome: Outcome) => {
    if (!outcomes.has(id)) outcomes.set(id, outcome);
  };
  const jobs: Job[] = rows.map((row) => ({
    id: row.id,
    kind: row.kind,
    key: row.key,
    // jsonb, parsed by the handle.
    payload: row.payload,
    attempts: Number(row.attempts),
    ack: () => decide(row.id, { acked: true }),
    retry: (options = {}) => decide(row.id, { acked: false, ...options }),
  }));
  const batch: JobBatch = {
    kind: kind.name,
    jobs,
    ackAll: () => {
      for (const job of jobs) job.ack();
    },
    retryAll: (options) => {
      for (const job of jobs) job.retry(options);
    },
  };
  try {
    await kind.handle(batch as JobBatch<never>);
    batch.ackAll();
  } catch (error) {
    batch.retryAll({ error });
  }
  return rows.map((row) => ({ row, outcome: outcomes.get(row.id) as Outcome }));
}

/**
 * Runs what is due in one client's schema: claims each handled kind's share in turn, hands it over,
 * records the outcome, until nothing is due or the budget is spent.
 */
export async function runDue(options: RunDueOptions): Promise<RunDueResult> {
  const { db, kinds } = options;
  const clock = options.now ?? (() => new Date());
  const claimMs = options.claimMs ?? DEFAULT_CLAIM_MS;
  const started = Date.now();
  const result: RunDueResult = {
    batches: 0,
    ran: 0,
    acked: 0,
    retried: 0,
    dead: 0,
    more: false,
    nextDueAt: null,
  };
  const spent = () =>
    (options.budget?.batches !== undefined && result.batches >= options.budget.batches) ||
    (options.budget?.ms !== undefined && Date.now() - started >= options.budget.ms);
  const token = newId("queueJob");
  outer: for (;;) {
    let claimedAny = false;
    for (const kind of kinds) {
      if (spent()) {
        result.more = true;
        break outer;
      }
      const rows = await claim(db, kind, token, clock(), claimMs);
      if (rows.length === 0) continue;
      claimedAny = true;
      result.batches += 1;
      result.ran += rows.length;
      const outcomes = await handOver(kind, rows);
      const counts = await settle(db, kind, token, outcomes, clock());
      result.acked += counts.acked;
      result.retried += counts.retried;
      result.dead += counts.dead;
    }
    if (!claimedAny) break;
  }
  result.nextDueAt = await nextDue(
    db,
    kinds.map((kind) => kind.name),
  );
  return result;
}

/** When the earliest waiting job of `kinds` can next be claimed (ISO), or null. */
export async function nextDue(db: CrmDb, kinds: readonly string[]): Promise<string | null> {
  if (kinds.length === 0) return null;
  const row = await db.query
    .selectFrom("core_jobs")
    .select(
      sql<string | null>`min(greatest(due_at, coalesce(claim_expires_at, due_at)))`.as("next"),
    )
    .where("state", "=", "waiting")
    .where("kind", "in", [...kinds])
    .executeTakeFirst();
  const next = row?.next ?? null;
  return next === null ? null : new Date(next).toISOString();
}

/** Waiting and dead jobs, by kind: what the operator is shown. */
export async function jobCounts(
  db: CrmDb,
): Promise<{ kind: string; waiting: number; dead: number }[]> {
  const rows = await db.query
    .selectFrom("core_jobs")
    .select([
      "kind",
      sql<number>`count(*) FILTER (WHERE state = 'waiting')`.as("waiting"),
      sql<number>`count(*) FILTER (WHERE state = 'dead')`.as("dead"),
    ])
    .where("state", "in", ["waiting", "dead"])
    .groupBy("kind")
    .orderBy("kind")
    .execute();
  return rows.map((row) => ({
    kind: row.kind,
    waiting: Number(row.waiting),
    dead: Number(row.dead),
  }));
}

/** A dead job, as the operator is shown it. */
export interface DeadJob {
  id: string;
  kind: string;
  attempts: number;
  lastError: string | null;
  createdAt: string;
  diedAt: string;
}

/** The dead jobs, the latest first. */
export async function deadJobs(db: CrmDb, options: { limit?: number } = {}): Promise<DeadJob[]> {
  const rows = await db.query
    .selectFrom("core_jobs")
    .select(["id", "kind", "attempts", "last_error", "created_at", "finished_at"])
    .where("state", "=", "dead")
    .orderBy("finished_at", "desc")
    .orderBy("id", "desc")
    .limit(options.limit ?? 100)
    .execute();
  return rows.map((row) => ({
    id: row.id,
    kind: row.kind,
    attempts: Number(row.attempts),
    lastError: row.last_error,
    createdAt: row.created_at,
    diedAt: row.finished_at as string,
  }));
}

/** Drops done jobs after DONE_KEEP_MS, dead ones after DEAD_KEEP_MS and old firings. */
export async function sweepJobs(db: CrmDb, now: Date = new Date()): Promise<void> {
  const before = (ms: number) => iso(now.getTime() - ms);
  await db.batch([
    db.query
      .deleteFrom("core_jobs")
      .where("state", "=", "done")
      .where("finished_at", "<", before(DONE_KEEP_MS)),
    db.query
      .deleteFrom("core_jobs")
      .where("state", "=", "dead")
      .where("finished_at", "<", before(DEAD_KEEP_MS)),
    db.query.deleteFrom("core_schedule_firings").where("minute", "<", before(FIRINGS_KEEP_MS)),
  ]);
}

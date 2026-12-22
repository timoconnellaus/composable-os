// The `worker` role's background work (stage 68 step 8, ADR 1310 decision 14): what the Workers'
// queues, Workflows and cron triggers did, over the queue of our own in each client's schema.
//
// - **The schedule list** (`HOST_SCHEDULES`): the runner's minute tick, the app's ten-minute steps
//   and the daily maintenance, at the times their cron triggers had. Each minute, for each client
//   served, the schedules due are fired once: a firing row keyed by schedule and minute is inserted
//   before the handler runs, so a repeated tick or a second `worker` does not run it twice.
// - **Jobs** (automation events, workflow slices, agents' slices, routine deliveries, the
//   assistant's idle wake-ups) are run by `runDue` in the scope's schema, one run at a time per
//   scope (the waker), handed to the runner's kinds and the app's (`appJobKinds`: an agent's slice,
//   stage 72 step 4, which starts the slice and lets go of the queue at once; a routine's message
//   into its owner's thread and compaction's idle wake-up, stage 72 step 3).
// - **What wakes them**: the notice a commit that enqueued jobs sends (`cos_jobs`, the scope as its
//   payload) on the process's one listening connection; a timer for work due within the minute;
//   and the minute tick, which visits every client served, so a notice missed while the worker was
//   down costs at most a minute. After the listening connection was cut, every served scope is
//   woken (catch-up).
// - **A paused, moving or behind client** is not served: the tick leaves it out and a notice for it
//   runs nothing, so its work waits in its schema and runs at the first tick after it is served.
//   One client's failing jobs or schedules delay no other's.
//
// What it reaches (the scopes, the queue, the listening connection) comes in `deps` with the real
// ones by default, so test-node/worker.test.ts drives it without a database.
//
// `stop()` (SIGTERM) takes no more work: the clock and the listener stop, the runs in flight finish
// (a job cut off is claimed again once its claim lapses) and the connection closes.
import {
  createWaker,
  JOBS_CHANNEL,
  type JobKind,
  minuteTick,
  ROUTINE_DELIVERY_RULES,
  type RunDueResult,
  runDue,
  type Schedule,
  type ServedClient,
  type Waker,
} from "@composable-os/core/queue";
import { type ServedScope, scopeEnvironment, servedScopes } from "@composable-os/db/job-scopes";
import { createNotices, type Notices } from "@composable-os/db/notices";
import { AGENT_SLICE, ASSISTANT_IDLE } from "../server/assistant/job-kind.ts";
import { EMBEDDING_CRON, MAINTENANCE_CRON } from "../server/cron-names.ts";
import { runInClientEnv } from "../server/request-env.ts";

/** The app's cron work, loaded when a schedule first fires (it is the whole app). */
const runAppCron = async (env: Env, cron: string): Promise<void> =>
  (await import("../server/entry.ts")).runAppCron(env, cron);

/** What the worker needs of the runner, in process. */
export interface WorkerRunner {
  /** The runner's job kinds in one scope's environment. */
  runnerJobKinds(env: never): JobKind<never>[];
  /** The runner's minute schedule for one client. */
  minuteTick(env: never, at: Date): Promise<unknown>;
}

/** The app's own job kinds in one scope's environment, their code loaded when one first runs. */
export function appJobKinds(env: Env): JobKind<never>[] {
  return [
    {
      ...AGENT_SLICE,
      handle: async (batch) =>
        (await import("../server/assistant/job.ts"))
          .agentSliceKind(env as never)
          .handle(batch as never),
    },
    {
      ...ROUTINE_DELIVERY_RULES,
      handle: async (batch) =>
        (await import("../server/assistant/routines.ts"))
          .routineDeliveryKind(env as never)
          .handle(batch as never),
    },
    {
      ...ASSISTANT_IDLE,
      handle: async (batch) =>
        (await import("../server/assistant/thread.ts"))
          .assistantIdleKind(env as never)
          .handle(batch as never),
    },
  ];
}

/** How long one scope's run of due jobs goes on before it lets the others have a turn. */
export const RUN_BUDGET_MS = 30_000;
/** Clients whose minute runs at once. */
export const TICK_CONCURRENCY = 4;

/** The schedule list: today's three cron triggers, one entry each (UTC). */
export function hostSchedules(runner: WorkerRunner): Schedule<Env>[] {
  return [
    {
      name: "runner-minute",
      cron: "* * * * *",
      handler: async (env, minute) => {
        await runner.minuteTick(env as never, minute);
      },
    },
    {
      name: "app-ten-minutes",
      cron: EMBEDDING_CRON,
      handler: (env) => runAppCron(env, EMBEDDING_CRON),
    },
    {
      name: "app-maintenance",
      cron: MAINTENANCE_CRON,
      handler: (env) => runAppCron(env, MAINTENANCE_CRON),
    },
  ];
}

/** Calls `run` at the start of each minute, from the next one, until stopped. */
export function minuteClock(options: {
  run: (minute: Date) => Promise<unknown>;
  now?: () => number;
  log?: (message: string, error: unknown) => void;
}): { start(): void; stop(): void } {
  const now = options.now ?? Date.now;
  const log = options.log ?? ((message, error) => console.error(`cos-host: ${message}:`, error));
  let timer: ReturnType<typeof setTimeout> | null = null;
  let stopped = true;
  const next = () => {
    if (stopped) return;
    timer = setTimeout(
      () => {
        const minute = new Date(Math.floor(now() / 60_000) * 60_000);
        options.run(minute).catch((error: unknown) => log("the minute tick failed", error));
        next();
      },
      60_000 - (now() % 60_000),
    );
    // The clock alone does not keep the process up.
    (timer as { unref?: () => void }).unref?.();
  };
  return {
    start() {
      if (!stopped) return;
      stopped = false;
      next();
    },
    stop() {
      stopped = true;
      if (timer) clearTimeout(timer);
      timer = null;
    },
  };
}

export interface BackgroundWorker {
  /** Fires the minute's schedules and runs every served client's jobs now (tests, the fake cron). */
  tick(at?: Date): Promise<void>;
  /** Runs a scope's due jobs now, or once more after the run in flight. */
  wake(scope: string): void;
  /** Resolves when no run is in flight or queued (tests). */
  idle(): Promise<void>;
  /** Stops taking work and waits for the runs in flight. */
  stop(): Promise<void>;
}

/** What the worker reaches; the real ones unless a test gives its own. */
export interface WorkerDeps {
  servedScopes(env: Env): Promise<ServedScope<Env>[]>;
  scopeEnvironment(env: Env, scope: string): Promise<Env | null>;
  createNotices: typeof createNotices;
  runDue: typeof runDue;
  minuteTick: typeof minuteTick;
}

const REAL_DEPS: WorkerDeps = {
  servedScopes,
  scopeEnvironment,
  createNotices,
  runDue,
  minuteTick,
};

export interface WorkerOptions {
  /** The deployment's environment. */
  env: Env;
  runner: WorkerRunner;
  /** The app's own kinds in a scope (`appJobKinds`); none when left out (tests). */
  appJobKinds?: (env: Env) => JobKind<never>[];
  /** The fleet database (the pool's connection string), for the listening connection. */
  connectionString: string;
  /**
   * The process's listening connection, shared with its live sockets (stage 74): the worker
   * listens on it and leaves it open when it stops. Absent, the worker opens its own and closes it.
   */
  notices?: Notices;
  /** Holds each piece of work so shutdown waits for it. */
  hold<T>(work: () => Promise<T>): Promise<T>;
  /** Leaves the clock off (tests drive `tick`). */
  clock?: boolean;
  log?: (message: string, error?: unknown) => void;
  /** Tests: what the worker reaches. */
  deps?: Partial<WorkerDeps>;
}

const NOTHING_RAN: RunDueResult = {
  batches: 0,
  ran: 0,
  acked: 0,
  retried: 0,
  dead: 0,
  more: false,
  nextDueAt: null,
};

/** Starts the worker's background work in this process. */
export async function startWorker(options: WorkerOptions): Promise<BackgroundWorker> {
  const { env, runner } = options;
  const deps: WorkerDeps = { ...REAL_DEPS, ...options.deps };
  const log =
    options.log ?? ((message, error) => console.error(`cos-worker: ${message}`, error ?? ""));
  const schedules = hostSchedules(runner);
  let stopped = false;

  const runScope = (scope: string): Promise<RunDueResult> =>
    options.hold(async () => {
      const scoped = await deps.scopeEnvironment(env, scope);
      if (!scoped) return NOTHING_RAN;
      return runInClientEnv(scoped, () =>
        deps.runDue({
          db: scoped.DB,
          kinds: [
            ...runner.runnerJobKinds(scoped as never),
            ...(options.appJobKinds?.(scoped) ?? []),
          ],
          budget: { ms: RUN_BUDGET_MS },
        }),
      );
    });
  const waker: Waker = createWaker({
    run: runScope,
    onError: (scope, error) => log(`the jobs of ${scope} failed`, error),
  });

  const tick = async (at: Date = new Date()) => {
    if (stopped) return;
    const served: ServedScope<Env>[] = await deps.servedScopes(env);
    const clients: ServedClient<Env>[] = served.map(({ scope, env: scoped }) => ({
      id: scope,
      db: scoped.DB,
      context: scoped,
    }));
    await deps.minuteTick<Env>({
      clients,
      schedules: schedules.map((schedule) => ({
        ...schedule,
        handler: (scoped, minute) => runInClientEnv(scoped, () => schedule.handler(scoped, minute)),
      })),
      at,
      concurrency: TICK_CONCURRENCY,
      runJobs: async (client) => {
        waker.wake(client.id);
        return undefined;
      },
    });
  };

  const notices: Notices =
    options.notices ??
    deps.createNotices({
      connectionString: options.connectionString,
      onError: (error) => log("the listening connection", error),
    });
  // Every served scope runs its due jobs: at start (work that waited while no worker ran), and
  // after the listening connection was cut (notices sent while it was down are lost).
  const catchUp = async () => {
    for (const { scope } of await deps.servedScopes(env)) waker.wake(scope);
  };
  const unlisten = await notices.listen(JOBS_CHANNEL, (scope) => waker.wake(scope), { catchUp });
  await options.hold(catchUp).catch((error: unknown) => log("the first catch-up failed", error));

  const clock = minuteClock({ run: (minute) => options.hold(() => tick(minute)) });
  if (options.clock !== false) clock.start();

  return {
    tick,
    wake: (scope) => waker.wake(scope),
    idle: () => waker.idle(),
    async stop() {
      if (stopped) return;
      stopped = true;
      clock.stop();
      await unlisten().catch(() => {});
      await waker.stop();
      if (!options.notices) await notices.close().catch(() => {});
    },
  };
}

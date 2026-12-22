// The `worker` role's background work (src/node/worker.ts, stage 68 step 8), in Node with what it
// reaches stood in: the served scopes, the queue's `runDue` and `minuteTick`, and the listening
// connection. What they do against Postgres (a job exists only if its change committed, each
// schedule fires once per client and minute with two workers, a paused client's jobs wait) is
// packages/core's test/queue.test.ts; here, that the worker wires them: a notice runs its scope's
// jobs in that scope with the runner's kinds, a scope not served runs nothing, the start and a
// reconnect catch every served scope up, the tick hands every served client to `minuteTick` and
// wakes its jobs, and `stop` takes no more work.
import {
  checkSchedules,
  JOBS_CHANNEL,
  type JobKind,
  type RunDueOptions,
  type RunDueResult,
  type Schedule,
  type TickOptions,
} from "@composable-os/core/queue";
import type { ServedScope } from "@composable-os/db/job-scopes";
import type { Notices } from "@composable-os/db/notices";
import { describe, expect, it } from "vitest";
import {
  type BackgroundWorker,
  hostSchedules,
  startWorker,
  type WorkerDeps,
  type WorkerRunner,
} from "../src/node/worker.ts";
import { EMBEDDING_CRON, MAINTENANCE_CRON } from "../src/server/cron-names.ts";

const NOTHING: RunDueResult = {
  batches: 0,
  ran: 0,
  acked: 0,
  retried: 0,
  dead: 0,
  more: false,
  nextDueAt: null,
};

/** A scope's environment as the worker is handed it: its database names the scope. */
const envOf = (scope: string) => ({ DB: { scope } }) as unknown as Env;
const scopeOf = (env: unknown) => (env as { DB: { scope: string } }).DB.scope;

/** A world of two served clients and a paused one, and what the worker did in it. */
function world() {
  const served = ["gym-a", "gym-b"];
  const ran: { scope: string; kinds: string[] }[] = [];
  const ticks: TickOptions<Env>[] = [];
  const listening = {
    handler: null as ((payload: string) => unknown) | null,
    catchUp: null as (() => unknown) | null,
  };
  const state = { unlistened: false, closed: false };
  const notices: Notices = {
    async listen(channel, handler, options) {
      expect(channel).toBe(JOBS_CHANNEL);
      listening.handler = handler;
      listening.catchUp = options?.catchUp ?? null;
      return async () => {
        state.unlistened = true;
        listening.handler = null;
      };
    },
    async notify() {},
    pid: () => 1,
    async close() {
      state.closed = true;
    },
  };
  const deps: Partial<WorkerDeps> = {
    async servedScopes() {
      return served.map((scope): ServedScope<Env> => ({ scope, env: envOf(scope) }));
    },
    async scopeEnvironment(_env, scope) {
      return served.includes(scope) ? envOf(scope) : null;
    },
    createNotices: () => notices,
    async runDue(options: RunDueOptions) {
      ran.push({
        scope: (options.db as unknown as { scope: string }).scope,
        kinds: options.kinds.map((kind) => kind.name),
      });
      return NOTHING;
    },
    async minuteTick<C>(options: TickOptions<C>) {
      ticks.push(options as unknown as TickOptions<Env>);
      for (const client of options.clients) await options.runJobs?.(client);
      return [];
    },
  };
  const kindIn = (env: unknown): JobKind<never> => ({
    name: `events-of-${scopeOf(env)}`,
    batchSize: 10,
    retries: 1,
    retryDelayMs: 1000,
    async handle() {},
  });
  const minutes: { scope: string; at: Date }[] = [];
  /** What the worker logged: a test ends with nothing. */
  const logged: string[] = [];
  const runner: WorkerRunner = {
    runnerJobKinds: (env) => [kindIn(env)],
    async minuteTick(env, at) {
      minutes.push({ scope: scopeOf(env), at });
    },
  };
  const start = (): Promise<BackgroundWorker> =>
    startWorker({
      env: envOf("host"),
      runner,
      connectionString: "postgres://unused",
      hold: (work) => work(),
      clock: false,
      log: (message, error) => logged.push(`${message}: ${String(error)}`),
      deps,
    });
  return { start, ran, ticks, listening, state, minutes, runner, logged };
}

describe("the worker", () => {
  it("catches every served scope up at start, and again when the listening connection is back", async () => {
    const w = world();
    const worker = await w.start();
    await worker.idle();
    expect(w.ran.map((r) => r.scope).sort()).toEqual(["gym-a", "gym-b"]);
    w.ran.length = 0;
    await w.listening.catchUp?.();
    await worker.idle();
    expect(w.ran.map((r) => r.scope).sort()).toEqual(["gym-a", "gym-b"]);
    await worker.stop();
    expect(w.logged).toEqual([]);
  });

  it("runs a scope's jobs when its notice comes, with the runner's kinds in that scope; a scope not served runs nothing", async () => {
    const w = world();
    const worker = await w.start();
    await worker.idle();
    w.ran.length = 0;
    await w.listening.handler?.("gym-b");
    await worker.idle();
    expect(w.ran).toEqual([{ scope: "gym-b", kinds: ["events-of-gym-b"] }]);
    w.ran.length = 0;
    await w.listening.handler?.("gym-paused");
    await worker.idle();
    expect(w.ran).toEqual([]);
    await worker.stop();
    expect(w.logged).toEqual([]);
  });

  it("hands every served client and the schedule list to the minute's tick, and wakes each one's jobs", async () => {
    const w = world();
    const worker = await w.start();
    await worker.idle();
    w.ran.length = 0;
    const at = new Date("2026-12-15T03:17:00.000Z");
    await worker.tick(at);
    await worker.idle();
    expect(w.ticks).toHaveLength(1);
    const [tick] = w.ticks as [TickOptions<Env>];
    expect(tick.at).toEqual(at);
    expect(tick.clients.map((c) => c.id)).toEqual(["gym-a", "gym-b"]);
    expect(tick.schedules.map((s) => s.name)).toEqual([
      "runner-minute",
      "app-ten-minutes",
      "app-maintenance",
    ]);
    expect(w.ran.map((r) => r.scope).sort()).toEqual(["gym-a", "gym-b"]);
    // A schedule's handler runs the runner's minute in the client's environment.
    const [minute] = tick.schedules as [Schedule<Env>];
    await minute.handler(envOf("gym-a"), at);
    expect(w.minutes).toEqual([{ scope: "gym-a", at }]);
    await worker.stop();
    expect(w.logged).toEqual([]);
  });

  it("takes no more work once stopped: no tick, no notice, the connection closed", async () => {
    const w = world();
    const worker = await w.start();
    await worker.idle();
    await worker.stop();
    expect(w.state).toEqual({ unlistened: true, closed: true });
    expect(w.listening.handler).toBeNull();
    await worker.tick(new Date());
    expect(w.ticks).toEqual([]);
  });
});

describe("the schedule list", () => {
  it("is the three cron triggers the Workers had, each a valid schedule", () => {
    const list = hostSchedules(world().runner);
    expect(list.map((s) => [s.name, s.cron])).toEqual([
      ["runner-minute", "* * * * *"],
      ["app-ten-minutes", EMBEDDING_CRON],
      ["app-maintenance", MAINTENANCE_CRON],
    ]);
    expect(() => checkSchedules(list as Schedule<never>[])).not.toThrow();
  });
});

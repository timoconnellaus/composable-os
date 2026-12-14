// The queue of our own (stage 68 step 5, src/queue): jobs, claims, retries, dead jobs, one-off
// wake-ups, the schedule list and its firings, and the tick over many clients, in Node against
// Postgres. The module is not wired yet (step 8), so this is the part of criteria 4 to 8 and 13 a
// module can show: a job exists if and only if its change committed and the commit's notice names
// the client; a dead job is shown and runs nowhere; each schedule fires once per client and minute
// with two workers; a wake-up fires once, is replaced by key and can be cancelled; a paused client's
// jobs wait; one client's failures delay no other; a job cut off runs again once.
//
// Each test uses kinds and schedules of its own, since the file's tables are shared by its tests.
import type { CrmDb } from "@composable-os/db";
import { createNotices } from "@composable-os/db/notices";
import { env } from "@composable-os/db/testing/env";
import { CompiledQuery } from "kysely";
import { beforeAll, describe, expect, it } from "vitest";
import {
  AUTOMATION_EVENT_RULES,
  cancelWakeUp,
  checkSchedules,
  createWaker,
  deadJobs,
  enqueue,
  enqueueStatements,
  fireSchedules,
  JOBS_CHANNEL,
  type JobBatch,
  type JobKind,
  jobCounts,
  minuteTick,
  ROUTINE_DELIVERY_RULES,
  type RunDueResult,
  runDue,
  type Schedule,
  setWakeUp,
  sweepJobs,
} from "../src/queue/index.ts";
import { db, rawSql, secondDatabase } from "./database.ts";
import { unique } from "./helpers.ts";

const other = secondDatabase("other-client");

beforeAll(async () => {
  await other.ready();
});

const T0 = new Date("2026-12-14T10:00:00.000Z");
const at = (ms: number) => new Date(T0.getTime() + ms);

/** A kind of its own for one test: it records each payload it is handed. */
function kind(
  rules: Partial<Omit<JobKind, "handle">> = {},
  handle: (batch: JobBatch<unknown>) => Promise<void> = async () => {},
): JobKind<never> & { seen: unknown[]; batches: number[] } {
  const seen: unknown[] = [];
  const batches: number[] = [];
  return {
    name: unique("kind"),
    batchSize: 10,
    retries: 2,
    retryDelayMs: 10_000,
    ...rules,
    seen,
    batches,
    async handle(batch) {
      batches.push(batch.jobs.length);
      for (const job of batch.jobs) seen.push(job.payload);
      await handle(batch as JobBatch<unknown>);
    },
  };
}

const jobsOf = (raw: typeof rawSql, kindName: string) =>
  raw.all<{ state: string; attempts: number; payload: unknown; due_at: string }>(
    "SELECT state, attempts, payload, due_at FROM core_jobs WHERE kind = ? ORDER BY created_at, id",
    kindName,
  );

describe("jobs", () => {
  it("are enqueued in the change's own batch: they exist if and only if it committed", async () => {
    const k = kind();
    const key = unique("setting");
    await db.batch([
      CompiledQuery.raw(
        "INSERT INTO core_settings (key, value, updated_at) VALUES ($1, '1', now())",
        [key],
      ),
      ...enqueueStatements(db, [{ kind: k.name, payload: { n: 1 } }], { clientId: "client-a" }),
    ]);
    await expect(
      db.batch([
        ...enqueueStatements(db, [{ kind: k.name, payload: { n: 2 } }], { clientId: "client-a" }),
        CompiledQuery.raw(
          "INSERT INTO core_settings (key, value, updated_at) VALUES ($1, '1', now())",
          [key],
        ),
      ]),
    ).rejects.toThrow();
    expect((await jobsOf(rawSql, k.name)).map((job) => job.payload)).toEqual([{ n: 1 }]);
  });

  it("send the worker the client's id when the batch commits", async () => {
    const notices = createNotices({ connectionString: env.HYPERDRIVE.connectionString });
    try {
      const heard: string[] = [];
      let got!: () => void;
      const one = new Promise<void>((resolve) => {
        got = resolve;
      });
      await notices.listen(JOBS_CHANNEL, (payload) => {
        heard.push(payload);
        got();
      });
      await enqueue(db, [{ kind: kind().name, payload: {} }], { clientId: "client-heard" });
      await one;
      expect(heard).toEqual(["client-heard"]);
    } finally {
      await notices.close();
    }
  });

  it("run once, in batches of the kind's size, and are done", async () => {
    const k = kind({ batchSize: 2 });
    await enqueue(
      db,
      [1, 2, 3, 4, 5].map((n) => ({ kind: k.name, payload: n })),
      { clientId: "a", now: T0 },
    );
    const result = await runDue({ db, kinds: [k], now: () => at(1_000) });
    expect(result).toMatchObject({ batches: 3, ran: 5, acked: 5, more: false, nextDueAt: null });
    expect(k.batches).toEqual([2, 2, 1]);
    // Ids made in one millisecond need not sort in the order they were made.
    expect([...k.seen].sort()).toEqual([1, 2, 3, 4, 5]);
    expect((await runDue({ db, kinds: [k], now: () => at(2_000) })).ran).toBe(0);
    expect((await jobsOf(rawSql, k.name)).map((job) => job.state)).toEqual(Array(5).fill("done"));
  });

  it("are not run before they are due, and say when the next is", async () => {
    const k = kind();
    await enqueue(db, [{ kind: k.name, payload: "later", dueAt: at(30_000).toISOString() }], {
      clientId: "a",
      now: T0,
    });
    const early = await runDue({ db, kinds: [k], now: () => at(10_000) });
    expect(early.ran).toBe(0);
    expect(early.nextDueAt).toBe(at(30_000).toISOString());
    expect((await runDue({ db, kinds: [k], now: () => at(30_000) })).ran).toBe(1);
  });

  it("a failure is retried after the kind's delay, then the job is dead, shown and run nowhere", async () => {
    const k = kind({ retries: 2, retryDelayMs: 10_000 }, async () => {
      throw new Error("the provider said no");
    });
    await enqueue(db, [{ kind: k.name, payload: "x" }], { clientId: "a", now: T0 });

    const first = await runDue({ db, kinds: [k], now: () => at(0) });
    expect(first).toMatchObject({ ran: 1, retried: 1, dead: 0 });
    expect(first.nextDueAt).toBe(at(10_000).toISOString());
    // Not before its delay.
    expect((await runDue({ db, kinds: [k], now: () => at(5_000) })).ran).toBe(0);
    expect(await runDue({ db, kinds: [k], now: () => at(10_000) })).toMatchObject({
      retried: 1,
    });
    // The third attempt is the last of two retries: dead.
    expect(await runDue({ db, kinds: [k], now: () => at(20_000) })).toMatchObject({
      ran: 1,
      dead: 1,
      nextDueAt: null,
    });
    expect(k.seen).toEqual(["x", "x", "x"]);

    const counts = await jobCounts(db);
    expect(counts.find((count) => count.kind === k.name)).toEqual({
      kind: k.name,
      waiting: 0,
      dead: 1,
    });
    const dead = (await deadJobs(db)).find((job) => job.kind === k.name);
    expect(dead).toMatchObject({ attempts: 3, lastError: "the provider said no" });

    // Run nowhere: not by a later run, a day later.
    expect((await runDue({ db, kinds: [k], now: () => at(86_400_000) })).ran).toBe(0);
    expect(k.seen).toHaveLength(3);
  });

  it("each job is acked or retried on its own, with its own delay", async () => {
    const k = kind({}, async (batch) => {
      for (const job of batch.jobs) {
        if (job.payload === "fail") job.retry({ delayMs: 2_000, error: "later" });
        else job.ack();
      }
    });
    await enqueue(
      db,
      ["ok", "fail", "ok"].map((payload) => ({ kind: k.name, payload })),
      { clientId: "a", now: T0 },
    );
    const result = await runDue({ db, kinds: [k], now: () => at(0) });
    expect(result).toMatchObject({ acked: 2, retried: 1, nextDueAt: at(2_000).toISOString() });
  });

  it("of a kind with no handler in the process are not claimed: they wait", async () => {
    const handled = kind();
    const routine = { ...ROUTINE_DELIVERY_RULES, name: unique("routine") };
    await enqueue(db, [{ kind: routine.name, payload: "for stage 72" }], {
      clientId: "a",
      now: T0,
    });
    expect((await runDue({ db, kinds: [handled], now: () => at(1_000) })).ran).toBe(0);
    expect(await jobsOf(rawSql, routine.name)).toMatchObject([{ state: "waiting", attempts: 0 }]);
  });

  it("keep today's queues' rules", () => {
    expect(AUTOMATION_EVENT_RULES).toMatchObject({ batchSize: 100, retries: 5 });
    expect(ROUTINE_DELIVERY_RULES).toMatchObject({ batchSize: 10, retries: 3 });
  });

  it("stop at the budget and say there is more", async () => {
    const k = kind({ batchSize: 1 });
    await enqueue(
      db,
      [1, 2, 3].map((n) => ({ kind: k.name, payload: n })),
      { clientId: "a", now: T0 },
    );
    const result = await runDue({ db, kinds: [k], budget: { batches: 2 }, now: () => at(0) });
    expect(result).toMatchObject({ batches: 2, ran: 2, more: true });
    expect((await runDue({ db, kinds: [k], now: () => at(0) })).ran).toBe(1);
  });

  it("with two workers at once, each job runs once", async () => {
    // Each batch takes a moment, so the two workers' batches overlap.
    const k = kind({ batchSize: 3 }, () => new Promise((resolve) => setTimeout(resolve, 20)));
    await enqueue(
      db,
      Array.from({ length: 40 }, (_, n) => ({ kind: k.name, payload: n })),
      { clientId: "a", now: T0 },
    );
    const [one, two] = await Promise.all([
      runDue({ db, kinds: [k], now: () => at(0) }),
      runDue({ db, kinds: [k], now: () => at(0) }),
    ]);
    expect(one.ran + two.ran).toBe(40);
    expect([...k.seen].sort((a, b) => Number(a) - Number(b))).toEqual(
      Array.from({ length: 40 }, (_, n) => n),
    );
  });

  it("a job cut off (its claim lapsed) is claimed again and runs again once", async () => {
    let release!: () => void;
    const hung = new Promise<void>((resolve) => {
      release = resolve;
    });
    let calls = 0;
    const k = kind({}, async () => {
      calls += 1;
      // The first run never ends in time: the process was stopped under it.
      if (calls === 1) await hung;
    });
    await enqueue(db, [{ kind: k.name, payload: "cut" }], { clientId: "a", now: T0 });
    const cut = runDue({ db, kinds: [k], claimMs: 30_000, now: () => at(0) });
    while (calls === 0) await new Promise((resolve) => setTimeout(resolve, 5));
    // Claimed and not lapsed: nobody else takes it.
    expect((await runDue({ db, kinds: [k], now: () => at(10_000) })).ran).toBe(0);
    // Lapsed: claimed again, and run.
    expect(await runDue({ db, kinds: [k], now: () => at(30_000) })).toMatchObject({
      ran: 1,
      acked: 1,
    });
    // The cut run ending late settles nothing: the job is another claim's.
    release();
    await cut;
    expect(await jobsOf(rawSql, k.name)).toMatchObject([{ state: "done", attempts: 2 }]);
    expect((await runDue({ db, kinds: [k], now: () => at(120_000) })).ran).toBe(0);
    expect(calls).toBe(2);
  });

  it("are swept: done after a day, dead after 30 days", async () => {
    const ok = kind();
    const bad = kind({ retries: 0 }, async () => {
      throw new Error("no");
    });
    await enqueue(db, [{ kind: ok.name, payload: 1 }], { clientId: "a", now: T0 });
    await enqueue(db, [{ kind: bad.name, payload: 1 }], { clientId: "a", now: T0 });
    await runDue({ db, kinds: [ok, bad], now: () => at(0) });
    await sweepJobs(db, at(2 * 86_400_000));
    expect(await jobsOf(rawSql, ok.name)).toEqual([]);
    expect(await jobsOf(rawSql, bad.name)).toHaveLength(1);
    await sweepJobs(db, at(31 * 86_400_000));
    expect(await jobsOf(rawSql, bad.name)).toEqual([]);
  });
});

describe("one-off wake-ups", () => {
  it("fire once, at their time", async () => {
    const k = kind();
    await setWakeUp(
      db,
      { kind: k.name, key: "idle", at: at(30_000).toISOString() },
      {
        clientId: "a",
        now: T0,
      },
    );
    expect((await runDue({ db, kinds: [k], now: () => at(29_999) })).ran).toBe(0);
    expect((await runDue({ db, kinds: [k], now: () => at(30_000) })).ran).toBe(1);
    expect((await runDue({ db, kinds: [k], now: () => at(90_000) })).ran).toBe(0);
  });

  it("a second set with the same key replaces the first", async () => {
    const k = kind();
    const options = { clientId: "a", now: T0 };
    await setWakeUp(
      db,
      { kind: k.name, key: "k", at: at(10_000).toISOString(), payload: "a" },
      options,
    );
    await setWakeUp(
      db,
      { kind: k.name, key: "k", at: at(20_000).toISOString(), payload: "b" },
      options,
    );
    expect(await jobsOf(rawSql, k.name)).toHaveLength(1);
    expect((await runDue({ db, kinds: [k], now: () => at(15_000) })).ran).toBe(0);
    expect((await runDue({ db, kinds: [k], now: () => at(20_000) })).ran).toBe(1);
    expect(k.seen).toEqual(["b"]);
    // Once it has fired, the key can be set again.
    await setWakeUp(
      db,
      { kind: k.name, key: "k", at: at(40_000).toISOString(), payload: "c" },
      options,
    );
    expect((await runDue({ db, kinds: [k], now: () => at(40_000) })).ran).toBe(1);
    expect(k.seen).toEqual(["b", "c"]);
  });

  it("set again while the first runs: the new one is not settled by the old run", async () => {
    let release!: () => void;
    const hung = new Promise<void>((resolve) => {
      release = resolve;
    });
    const k = kind({}, async (batch) => {
      if (batch.jobs[0]?.payload === "old") await hung;
    });
    const options = { clientId: "a", now: T0 };
    await setWakeUp(
      db,
      { kind: k.name, key: "k", at: at(0).toISOString(), payload: "old" },
      options,
    );
    const running = runDue({ db, kinds: [k], now: () => at(0) });
    while (k.seen.length === 0) await new Promise((resolve) => setTimeout(resolve, 5));
    await setWakeUp(
      db,
      { kind: k.name, key: "k", at: at(60_000).toISOString(), payload: "new" },
      options,
    );
    release();
    await running;
    expect(await jobsOf(rawSql, k.name)).toMatchObject([{ state: "waiting", payload: "new" }]);
    expect((await runDue({ db, kinds: [k], now: () => at(60_000) })).ran).toBe(1);
    expect(k.seen).toEqual(["old", "new"]);
  });

  it("a cancelled one does not fire", async () => {
    const k = kind();
    await setWakeUp(
      db,
      { kind: k.name, key: "k", at: at(5_000).toISOString() },
      {
        clientId: "a",
        now: T0,
      },
    );
    await cancelWakeUp(db, k.name, "k");
    expect((await runDue({ db, kinds: [k], now: () => at(60_000) })).ran).toBe(0);
    expect(await jobsOf(rawSql, k.name)).toEqual([]);
  });
});

describe("schedules", () => {
  const counting = (cron: string) => {
    const runs: { client: string; minute: string }[] = [];
    const schedule: Schedule<{ client: string }> = {
      name: unique("schedule"),
      cron,
      async handler(context, minute) {
        runs.push({ client: context.client, minute: minute.toISOString() });
      },
    };
    return { schedule, runs };
  };

  it("fire when their expression matches the minute (UTC), from anywhere in it", async () => {
    const { schedule, runs } = counting("*/10 * * * *");
    expect(
      (await fireSchedules(db, [schedule], new Date("2026-12-14T03:11:00Z"), { client: "a" }))
        .fired,
    ).toEqual([]);
    const fired = await fireSchedules(db, [schedule], new Date("2026-12-14T03:20:42Z"), {
      client: "a",
    });
    expect(fired.fired).toEqual([schedule.name]);
    expect(runs).toEqual([{ client: "a", minute: "2026-12-14T03:20:00.000Z" }]);
  });

  it("with two workers, each schedule fires once per client and minute", async () => {
    const { schedule, runs } = counting("* * * * *");
    const minute = new Date("2026-12-14T04:00:05Z");
    const fire = (target: CrmDb, client: string) =>
      fireSchedules(target, [schedule], minute, { client });
    // Two workers, each ticking both clients, at the same moment; and a repeated tick.
    const results = await Promise.all([
      fire(db, "a"),
      fire(db, "a"),
      fire(other.db, "b"),
      fire(other.db, "b"),
    ]);
    await fire(db, "a");
    expect(runs.map((run) => run.client).sort()).toEqual(["a", "b"]);
    expect(results.flatMap((result) => result.skipped)).toHaveLength(2);
    // The next minute fires again.
    await fire(db, "a").then(() =>
      fireSchedules(db, [schedule], new Date("2026-12-14T04:01:00Z"), { client: "a" }),
    );
    expect(runs.filter((run) => run.client === "a")).toHaveLength(2);
  });

  it("one that throws does not stop the others", async () => {
    const good = counting("* * * * *");
    const bad: Schedule<{ client: string }> = {
      name: unique("bad"),
      cron: "* * * * *",
      async handler() {
        throw new Error("broken");
      },
    };
    const result = await fireSchedules(db, [bad, good.schedule], new Date("2026-12-14T05:00:00Z"), {
      client: "a",
    });
    expect(result.failed.map((failure) => failure.name)).toEqual([bad.name]);
    expect(good.runs).toHaveLength(1);
  });

  it("a list with two of one name, or an expression that does not parse, is refused", () => {
    const run = async () => {};
    expect(() =>
      checkSchedules([
        { name: "x", cron: "* * * * *", handler: run },
        { name: "x", cron: "0 * * * *", handler: run },
      ]),
    ).toThrow(/two schedules/);
    expect(() => checkSchedules([{ name: "y", cron: "not cron", handler: run }])).toThrow();
  });
});

describe("the minute tick over many clients", () => {
  it("a paused client's jobs wait in its schema and run once it is served again", async () => {
    const k = kind();
    await enqueue(other.db, [{ kind: k.name, payload: "theirs" }], { clientId: "b" });
    const a = { id: "a", db, context: {} };
    const b = { id: "b", db: other.db, context: {} };
    // b is paused: the registry leaves it out of the clients served.
    await minuteTick({ clients: [a], schedules: [], kinds: [k], at: new Date() });
    expect(k.seen).toEqual([]);
    expect(await jobsOf(other.rawSql, k.name)).toMatchObject([{ state: "waiting" }]);
    // Resumed.
    await minuteTick({ clients: [a, b], schedules: [], kinds: [k], at: new Date() });
    await minuteTick({ clients: [a, b], schedules: [], kinds: [k], at: new Date() });
    expect(k.seen).toEqual(["theirs"]);
  });

  it("one client's failing jobs and a client that fails delay no other client's", async () => {
    const k = kind({}, async (batch) => {
      for (const job of batch.jobs) {
        if (job.payload === "a's") job.retry({ error: "a's job fails" });
      }
    });
    await enqueue(db, [{ kind: k.name, payload: "a's" }], { clientId: "a" });
    await enqueue(other.db, [{ kind: k.name, payload: "b's" }], { clientId: "b" });
    const broken: CrmDb = {
      ...db,
      batch: async () => {
        throw new Error("this client's database is down");
      },
      query: new Proxy(db.query, {
        get() {
          throw new Error("this client's database is down");
        },
      }),
    };
    const ticks = await minuteTick({
      clients: [
        { id: "a", db, context: {} },
        { id: "down", db: broken, context: {} },
        { id: "b", db: other.db, context: {} },
      ],
      schedules: [],
      kinds: [k],
      at: new Date(),
      concurrency: 1,
    });
    expect(ticks.find((tick) => tick.id === "down")?.error).toBeInstanceOf(Error);
    expect(ticks.find((tick) => tick.id === "a")?.jobs).toMatchObject({ retried: 1 });
    expect(ticks.find((tick) => tick.id === "b")?.jobs).toMatchObject({ acked: 1 });
    expect(await jobsOf(other.rawSql, k.name)).toMatchObject([{ state: "done" }]);
  });

  it("holds each client's work in its own schema only", async () => {
    const k = kind();
    await enqueue(db, [{ kind: k.name, payload: "a" }], { clientId: "a" });
    await enqueue(other.db, [{ kind: k.name, payload: "b" }], { clientId: "b" });
    expect((await jobsOf(rawSql, k.name)).map((job) => job.payload)).toEqual(["a"]);
    expect((await jobsOf(other.rawSql, k.name)).map((job) => job.payload)).toEqual(["b"]);
  });
});

describe("the waker", () => {
  const result = (over: Partial<RunDueResult> = {}): RunDueResult => ({
    batches: 0,
    ran: 0,
    acked: 0,
    retried: 0,
    dead: 0,
    more: false,
    nextDueAt: null,
    ...over,
  });

  it("runs one client at a time, and once more for a wake during a run", async () => {
    const runs: string[] = [];
    let release!: () => void;
    let gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const waker = createWaker({
      async run(client) {
        runs.push(client);
        await gate;
        return result();
      },
    });
    waker.wake("a");
    waker.wake("a");
    waker.wake("a");
    waker.wake("b");
    expect(runs).toEqual(["a", "b"]);
    const first = release;
    gate = Promise.resolve();
    first();
    await waker.idle();
    expect(runs).toEqual(["a", "b", "a"]);
    await waker.stop();
  });

  it("runs again while work is left, and sets a timer for work due within the minute", async () => {
    let n = 0;
    const times: number[] = [];
    const waker = createWaker({
      async run() {
        n += 1;
        times.push(Date.now());
        if (n === 1) return result({ more: true });
        if (n === 2) return result({ nextDueAt: new Date(Date.now() + 50).toISOString() });
        if (n === 3) return result({ nextDueAt: new Date(Date.now() + 120_000).toISOString() });
        return result();
      },
    });
    waker.wake("a");
    await waker.idle();
    expect(n).toBe(2);
    await new Promise((resolve) => setTimeout(resolve, 120));
    await waker.idle();
    // The timer ran it a third time; work two minutes off waits for the tick.
    expect(n).toBe(3);
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(n).toBe(3);
    await waker.stop();
  });

  it("stop takes no more work and waits for the runs in flight", async () => {
    let finished = false;
    const waker = createWaker({
      async run() {
        await new Promise((resolve) => setTimeout(resolve, 30));
        finished = true;
        return result({ nextDueAt: new Date(Date.now() + 10).toISOString() });
      },
    });
    waker.wake("a");
    await waker.stop();
    expect(finished).toBe(true);
    let ran = false;
    const after = createWaker({
      async run() {
        ran = true;
        return result();
      },
    });
    await after.stop();
    after.wake("a");
    expect(ran).toBe(false);
  });
});

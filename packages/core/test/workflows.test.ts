// The workflow engine of our own (stage 68 step 6, src/workflows), in Node against Postgres: the
// suite the spec names (a step runs once, a retry, a sleep that outlives a restart, an event before
// and after the wait, a timeout, a duplicate id, terminate), and what it rests on: an instance
// created in the change's own batch exists if and only if the change committed, two processes
// never run one instance at once, and a slice cut off runs again. The engine is not wired yet
// (step 8 puts AutomationWorkflow on it), so this is the part of criteria 5 and 13 a module can
// show: a `worker` "killed" here is an engine dropped mid-run, and one "restarted" is a new engine
// over the same schema.
//
// Each test uses workflows of its own, since the file's tables are shared by its tests. The clock
// is the test's: the engine and the queue read it, so a sleep or a timeout passes without waiting.
import { CompiledQuery } from "kysely";
import { describe, expect, it } from "vitest";
import { runDue } from "../src/queue/index.ts";
import {
  createWorkflowEngine,
  NonRetryableError,
  sweepWorkflows,
  type WorkflowDefinition,
  type WorkflowEngine,
  type WorkflowStep,
} from "../src/workflows/index.ts";
import { db, rawSql } from "./database.ts";
import { unique } from "./helpers.ts";

const CLIENT = "client-wf";

/** A clock the test moves. */
function clock(start = "2026-12-15T10:00:00.000Z") {
  let ms = Date.parse(start);
  return {
    now: () => new Date(ms),
    advance(by: number) {
      ms += by;
    },
  };
}

type Clock = ReturnType<typeof clock>;

/** A workflow of its own for one test. */
function workflow<P = unknown>(
  run: (event: { payload: P; instanceId: string }, step: WorkflowStep) => Promise<unknown>,
): WorkflowDefinition<P> {
  return { name: unique("wf"), run };
}

/** An engine over the file's schema (a "process"), on the test's clock. */
function engine(defs: WorkflowDefinition<never>[], time: Clock, options = {}): WorkflowEngine {
  return createWorkflowEngine({
    db,
    clientId: CLIENT,
    workflows: defs,
    now: time.now,
    ...options,
  });
}

/** Runs what is due for the engine's slices until nothing is. */
async function drain(e: WorkflowEngine, time: Clock) {
  return runDue({ db, kinds: [e.kind], now: time.now });
}

const statusOf = async (e: WorkflowEngine, name: string, id: string) =>
  (await e.workflow(name).get(id)).status();

describe("the workflow engine", () => {
  it("runs a step once, stores its result and returns it on replay", async () => {
    const time = clock();
    let calls = 0;
    const def = workflow<{ n: number }>(async (event, step) => {
      const a = await step.do("a", async () => {
        calls += 1;
        return { got: event.payload.n };
      });
      await step.sleep("pause", 1_000);
      const b = await step.do("b", async () => a.got + 1);
      return { a, b };
    });
    const e = engine([def], time);
    const instance = await e.workflow(def.name).create({ id: unique("run"), params: { n: 41 } });
    expect(await instance.status()).toEqual({ status: "queued" });
    await drain(e, time);
    expect((await instance.status()).status).toBe("waiting");
    time.advance(1_000);
    await drain(e, time);
    expect(await instance.status()).toEqual({
      status: "complete",
      output: { a: { got: 41 }, b: 42 },
    });
    expect(calls).toBe(1);
  });

  it("retries a failed step by its policy, then throws its error into run", async () => {
    const time = clock();
    let tries = 0;
    const def = workflow(async (_event, step) => {
      const flaky = await step.do(
        "flaky",
        { retries: { limit: 2, delay: "10 seconds", backoff: "exponential" } },
        async () => {
          tries += 1;
          if (tries < 3) throw new Error(`try ${tries} failed`);
          return "ok";
        },
      );
      try {
        await step.do("never", { retries: { limit: 1, delay: 1_000 } }, async () => {
          throw new Error("always");
        });
      } catch (error) {
        return { flaky, caught: (error as Error).message };
      }
      return { flaky };
    });
    const e = engine([def], time);
    const instance = await e.workflow(def.name).create({ id: unique("run") });
    await drain(e, time);
    expect(tries).toBe(1);
    time.advance(9_999);
    await drain(e, time);
    expect(tries).toBe(1);
    time.advance(1);
    await drain(e, time);
    expect(tries).toBe(2);
    // Exponential: the second retry waits twice as long.
    time.advance(10_000);
    await drain(e, time);
    expect(tries).toBe(2);
    time.advance(10_000);
    await drain(e, time);
    expect(tries).toBe(3);
    time.advance(1_000);
    await drain(e, time);
    expect(await instance.status()).toEqual({
      status: "complete",
      output: { flaky: "ok", caught: "always" },
    });
  });

  it("does not retry a NonRetryableError, and a run that throws is errored", async () => {
    const time = clock();
    let tries = 0;
    const def = workflow(async (_event, step) => {
      await step.do("refused", async () => {
        tries += 1;
        throw new NonRetryableError("bad input");
      });
    });
    const e = engine([def], time);
    const instance = await e.workflow(def.name).create({ id: unique("run") });
    await drain(e, time);
    expect(tries).toBe(1);
    expect(await instance.status()).toEqual({ status: "errored", error: "bad input" });
  });

  it("keeps a sleep that outlives a restart, and runs each step once", async () => {
    const time = clock();
    const ran: string[] = [];
    const run = async (_event: unknown, step: WorkflowStep) => {
      await step.do("before", async () => ran.push("before"));
      await step.sleep("nap", "1 hour");
      await step.do("after", async () => ran.push("after"));
      return "woke";
    };
    const name = unique("wf");
    const first = engine([{ name, run }], time);
    const id = unique("run");
    await first.workflow(name).create({ id });
    await drain(first, time);
    expect(ran).toEqual(["before"]);
    // The worker is killed while the run sleeps, and a new one starts an hour on.
    time.advance(60 * 60_000);
    const second = engine([{ name, run }], time);
    await drain(second, time);
    expect(ran).toEqual(["before", "after"]);
    expect(await statusOf(second, name, id)).toEqual({ status: "complete", output: "woke" });
  });

  it("gives a wait an event sent after it started waiting", async () => {
    const time = clock();
    const def = workflow(async (_event, step) => {
      const got = await step.waitForEvent<{ decision: string }>("decision", {
        type: "approval",
        timeout: "1 day",
      });
      return { decision: got.payload.decision, type: got.type };
    });
    const e = engine([def], time);
    const instance = await e.workflow(def.name).create({ id: unique("run") });
    await drain(e, time);
    expect((await instance.status()).status).toBe("waiting");
    await instance.sendEvent({ type: "other", payload: { decision: "no" } });
    await drain(e, time);
    expect((await instance.status()).status).toBe("waiting");
    await instance.sendEvent({ type: "approval", payload: { decision: "approved" } });
    await drain(e, time);
    expect(await instance.status()).toEqual({
      status: "complete",
      output: { decision: "approved", type: "approval" },
    });
  });

  it("keeps an event sent before its wait for it, and gives each wait its own", async () => {
    const time = clock();
    const def = workflow(async (_event, step) => {
      await step.sleep("first", 5_000);
      const one = await step.waitForEvent<number>("one", { type: "tick" });
      const two = await step.waitForEvent<number>("two", { type: "tick" });
      return [one.payload, two.payload];
    });
    const e = engine([def], time);
    const instance = await e.workflow(def.name).create({ id: unique("run") });
    await drain(e, time);
    await instance.sendEvent({ type: "tick", payload: 1 });
    time.advance(1);
    await instance.sendEvent({ type: "tick", payload: 2 });
    await drain(e, time);
    expect((await instance.status()).status).toBe("waiting");
    time.advance(5_000);
    await drain(e, time);
    expect(await instance.status()).toEqual({ status: "complete", output: [1, 2] });
  });

  it("times a wait out: waitForEvent throws, and the run goes on if it catches", async () => {
    const time = clock();
    const def = workflow(async (_event, step) => {
      try {
        await step.waitForEvent("late", { type: "never", timeout: "30 minutes" });
        return "got it";
      } catch (error) {
        return await step.do("timed-out", async () => (error as Error).name);
      }
    });
    const e = engine([def], time);
    const instance = await e.workflow(def.name).create({ id: unique("run") });
    await drain(e, time);
    time.advance(30 * 60_000 - 1);
    await drain(e, time);
    expect((await instance.status()).status).toBe("waiting");
    time.advance(1);
    await drain(e, time);
    // An event after the timeout is too late for it.
    await instance.sendEvent({ type: "never" });
    await drain(e, time);
    expect(await instance.status()).toEqual({
      status: "complete",
      output: "WorkflowTimeoutError",
    });
  });

  it("ignores a duplicate id: the first instance's params and run stand", async () => {
    const time = clock();
    const seen: unknown[] = [];
    const def = workflow<{ n: number }>(async (event, step) => {
      await step.do("record", async () => seen.push(event.payload.n));
      return event.payload.n;
    });
    const e = engine([def], time);
    const id = unique("run");
    await e.workflow(def.name).create({ id, params: { n: 1 } });
    await e.workflow(def.name).createBatch([
      { id, params: { n: 2 } },
      { id: `${id}-b`, params: { n: 3 } },
    ]);
    await drain(e, time);
    await e.workflow(def.name).create({ id, params: { n: 4 } });
    await drain(e, time);
    expect(seen.sort()).toEqual([1, 3]);
    expect(await statusOf(e, def.name, id)).toEqual({ status: "complete", output: 1 });
    const jobs = await rawSql.all<{ n: number }>(
      "SELECT count(*)::int AS n FROM core_jobs WHERE payload->>'instanceId' = ?",
      id,
    );
    // One slice for the one create that made it; the duplicates enqueued nothing.
    expect(jobs[0]?.n).toBe(1);
  });

  it("creates instances in the change's own batch: they exist if and only if it committed", async () => {
    const time = clock();
    const def = workflow(async () => "ran");
    const e = engine([def], time);
    const key = unique("setting");
    const kept = unique("run");
    const lost = unique("run");
    const setting = CompiledQuery.raw(
      "INSERT INTO core_settings (key, value, updated_at) VALUES ($1, '1', now())",
      [key],
    );
    await db.batch([setting, ...e.workflow(def.name).createBatchStatements([{ id: kept }])]);
    await expect(
      db.batch([...e.workflow(def.name).createBatchStatements([{ id: lost }]), setting]),
    ).rejects.toThrow();
    await drain(e, time);
    expect(await statusOf(e, def.name, kept)).toEqual({ status: "complete", output: "ran" });
    await expect(e.workflow(def.name).get(lost)).rejects.toThrow(/not found/);
  });

  it("terminates an instance: it runs no further step, and its wake-up is dropped", async () => {
    const time = clock();
    const ran: string[] = [];
    const def = workflow(async (_event, step) => {
      await step.do("one", async () => ran.push("one"));
      await step.sleep("wait", 60_000);
      await step.do("two", async () => ran.push("two"));
    });
    const e = engine([def], time);
    const instance = await e.workflow(def.name).create({ id: unique("run") });
    await drain(e, time);
    await instance.terminate();
    const waiting = await rawSql.all(
      "SELECT id FROM core_jobs WHERE state = 'waiting' AND payload->>'instanceId' = ?",
      instance.id,
    );
    expect(waiting).toEqual([]);
    // A slice that comes anyway (an event's) runs nothing of it.
    time.advance(60_000);
    await instance.sendEvent({ type: "late" });
    await drain(e, time);
    expect(ran).toEqual(["one"]);
    expect((await instance.status()).status).toBe("terminated");
  });

  it("runs one slice of an instance at a time across processes, and the other's comes after", async () => {
    const time = clock();
    const name = unique("wf");
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    let inside = 0;
    let most = 0;
    const ran: string[] = [];
    const run = async (_event: unknown, step: WorkflowStep) => {
      await step.do("slow", async () => {
        inside += 1;
        most = Math.max(most, inside);
        await gate;
        ran.push("slow");
        inside -= 1;
      });
      const got = await step.waitForEvent<string>("go", { type: "go" });
      await step.do("after", async () => ran.push(`after ${got.payload}`));
    };
    const a = engine([{ name, run }], time);
    const b = engine([{ name, run }], time);
    const instance = await a.workflow(name).create({ id: unique("run") });
    // Process a holds the instance in its slow step; b is woken by an event meanwhile.
    const first = drain(a, time);
    while (ran.length === 0 && inside === 0) await new Promise((r) => setTimeout(r, 5));
    await b
      .workflow(name)
      .get(instance.id)
      .then((i) => i.sendEvent({ type: "go", payload: "x" }));
    await drain(b, time);
    expect(ran).toEqual([]);
    release();
    await first;
    // The event arrived while a held the instance: a's slice takes it at its wait and goes on,
    // and b's slice, which found the lease held, ran nothing.
    await drain(b, time);
    expect(most).toBe(1);
    expect(ran).toEqual(["slow", "after x"]);
    expect((await instance.status()).status).toBe("complete");
  });

  it("runs a slice cut off by a dead process again once its lease and claim lapse", async () => {
    const time = clock();
    const name = unique("wf");
    const ran: string[] = [];
    let hang = true;
    const run = async (_event: unknown, step: WorkflowStep) => {
      await step.do("one", async () => {
        ran.push("one");
        // The first process dies here: its slice never returns.
        if (hang) await new Promise(() => {});
      });
      return "done";
    };
    const dying = engine([{ name, run }], time);
    const id = unique("run");
    await dying.workflow(name).create({ id });
    void drain(dying, time);
    while (ran.length === 0) await new Promise((r) => setTimeout(r, 5));
    hang = false;
    const restarted = engine([{ name, run }], time);
    await drain(restarted, time);
    expect(ran).toEqual(["one"]);
    time.advance(11 * 60_000);
    await drain(restarted, time);
    expect(ran).toEqual(["one", "one"]);
    expect(await statusOf(restarted, name, id)).toEqual({ status: "complete", output: "done" });
  });

  it("sweeps finished instances, with their steps and events, after 30 days", async () => {
    const time = clock();
    const def = workflow(async (_event, step) => {
      await step.do("one", async () => 1);
      return "done";
    });
    const e = engine([def], time);
    const done = await e.workflow(def.name).create({ id: unique("run") });
    await done.sendEvent({ type: "late" });
    await drain(e, time);
    const left = await e.workflow(def.name).create({ id: unique("run") });
    const count = (table: string, id: string) =>
      rawSql.all<{ n: number }>(
        `SELECT count(*)::int AS n FROM ${table} WHERE ${table === "core_workflow_instances" ? "id" : "instance_id"} = ?`,
        id,
      );
    time.advance(30 * 24 * 60 * 60_000 - 1);
    await sweepWorkflows(db, time.now());
    expect((await count("core_workflow_instances", done.id))[0]?.n).toBe(1);
    time.advance(1);
    await sweepWorkflows(db, new Date(time.now().getTime() + 1));
    for (const table of [
      "core_workflow_instances",
      "core_workflow_steps",
      "core_workflow_events",
    ]) {
      expect((await count(table, done.id))[0]?.n).toBe(0);
    }
    expect((await count("core_workflow_instances", left.id))[0]?.n).toBe(1);
  });

  it("refuses an instance of a workflow it does not know, and an unknown id", async () => {
    const time = clock();
    const e = engine([], time);
    expect(() => e.workflow("nope")).toThrow(/no workflow/);
    const def = workflow(async () => null);
    const known = engine([def], time);
    await expect(known.workflow(def.name).get(unique("missing"))).rejects.toThrow(/not found/);
  });
});

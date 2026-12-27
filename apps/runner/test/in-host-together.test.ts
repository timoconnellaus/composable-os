// Several saves as one unit, in the real host (ADR 2601): `ctx.together` of a pack running in the
// host process. The Deals pack's module is replaced by one that does as its input says, and its
// installed manifest says the tool may write; the principal, the permissions and every check on
// each save are the real ones. No product, trade or gym is in it: any pack saves together this way.
import {
  type ActingUser,
  createTestSimulation,
  installShippedExtensions,
  invokeByName,
  newId,
} from "@composable-os/core";
import { openUnit } from "@composable-os/db/open-unit";
import { env } from "@composable-os/db/testing/env";
import {
  defineExtension,
  defineTool,
  type ExtensionContext,
  type OpsModule,
  z,
} from "@composable-os/sdk";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { RunHost, type RunState } from "../src/executor/host.ts";
import { inHostWorker } from "../src/executor/in-host.ts";
import { IN_HOST_MODULES } from "../src/generated/in-host.ts";
import { extensionHost } from "../src/runner.ts";
import { rawSql } from "./database.ts";
import { auditFor, call, context, createAdmin, extensionRow } from "./helpers.ts";

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const seen: Record<string, unknown> = {};
const task = (ops: OpsModule, title: string) => ops.call<{ id: string }>("task.create", { title });
const caught = (what: Promise<unknown>) => what.catch((error: unknown) => error);

const does: Record<string, (ctx: ExtensionContext) => Promise<unknown>> = {
  both: (ctx) =>
    ctx.together(async (ops) => {
      const one = await task(ops, "both 1");
      await ops.call("task.update", { id: one.id, notes: "read back in the unit" });
      seen.read = await ops.call("task.get", { id: one.id });
      await task(ops, "both 2");
      seen.returned = one.id;
      return one.id;
    }),
  async value(ctx) {
    seen.value = await ctx.together(async (ops) => ({ made: (await task(ops, "value")).id }));
  },
  throws: (ctx) =>
    ctx.together(async (ops) => {
      await task(ops, "throws");
      throw new Error("the pack changed its mind");
    }),
  swallowed: (ctx) =>
    ctx.together(async (ops) => {
      await task(ops, "swallowed 1");
      seen.first = await caught(ops.call("task.create", { title: "x", assigneeId: "nobody" }));
      seen.second = await caught(task(ops, "swallowed 2"));
    }),
  notFound: (ctx) =>
    ctx.together(async (ops) => {
      seen.missing = await caught(ops.call("task.get", { id: newId("task") }));
      await task(ops, "notFound");
    }),
  forbidden: (ctx) =>
    ctx.together(async (ops) => {
      await task(ops, "forbidden");
      seen.forbidden = await caught(
        ops.call("activity.log", {
          type: "note",
          body: "Not granted",
          links: [{ object: "task", id: newId("task") }],
        }),
      );
    }),
  notListed: (ctx) =>
    ctx.together(async (ops) => {
      await task(ops, "notListed");
      await ops.call("query.sql", { sql: "SELECT 1 AS one" });
    }),
  approval: (ctx) =>
    ctx.together(async (ops) => {
      const { id } = await task(ops, "approval 1");
      seen.approval = await caught(ops.call("task.update", { id, title: "approval 2" }));
    }),
  many: (ctx) =>
    ctx.together(async (ops) => {
      for (let n = 0; n < 25; n++) await caught(task(ops, `many ${n}`));
    }),
  hang: (ctx) =>
    ctx.together(async (ops) => {
      await task(ops, "hang");
      await new Promise(() => undefined);
    }),
  floats: (ctx) =>
    ctx.together(async (ops) => {
      void task(ops, "floats 1");
      void task(ops, "floats 2");
    }),
  async kept(ctx) {
    let kept: OpsModule | undefined;
    await ctx.together(async (ops) => {
      kept = ops;
      await task(ops, "kept");
    });
    seen.after = await caught(task(kept as OpsModule, "kept too long"));
  },
  outside: (ctx) =>
    ctx.together(async (ops) => {
      await task(ops, "outside");
      seen.outside = await caught(task(ctx.ops, "on its own"));
      ctx.log.info("the log still works");
      seen.nested = await caught(ctx.together(async (inner) => task(inner, "nested")));
    }),
  async twice(ctx) {
    await caught(does.throws?.(ctx) as Promise<unknown>);
    await ctx.together(async (ops) => task(ops, "twice"));
  },
};

const extension = defineExtension({
  id: "deals",
  version: "0.0.0",
  contractVersion: 1,
  tools: {
    stageMetrics: defineTool({
      description: "Saves together as its input says, for the in-host tests.",
      risk: "write",
      input: z.object({ pipelineId: z.string() }),
      output: z.object({
        pipelineId: z.string(),
        stages: z.array(z.never()),
        velocity: z.object({ won: z.number(), avgDaysToWin: z.null(), wonValue: z.number() }),
      }),
      async handler({ pipelineId }, ctx) {
        await does[pipelineId]?.(ctx);
        return { pipelineId, stages: [], velocity: { won: 0, avgDaysToWin: null, wonValue: 0 } };
      },
    }),
  },
});

let admin: ActingUser;
const on = { ...env, COS_IN_HOST_PACKS: "deals" } as unknown as Env;
const run = (what: string, runner: Env = on, toolTimeoutMs = 8_000) =>
  invokeByName(
    "x.deals.stageMetrics",
    { pipelineId: what },
    context(admin, { extensionHost: extensionHost(runner, { toolTimeoutMs }) }),
  );

const modules = IN_HOST_MODULES as Record<string, () => Promise<{ default: unknown }>>;
const real = modules.deals as () => Promise<{ default: unknown }>;
afterAll(() => {
  modules.deals = real;
});

/** The tool's declared risk, as the installed manifest has it. */
async function declareRisk(risk: "read" | "write") {
  const { manifest } = await extensionRow("deals");
  const changed = (typeof manifest === "string" ? JSON.parse(manifest) : manifest) as {
    tools: { stageMetrics: { risk: string } };
  };
  changed.tools.stageMetrics.risk = risk;
  await rawSql.run(
    "UPDATE core_extensions SET manifest = ? WHERE id = 'deals'",
    JSON.stringify(changed),
  );
}

beforeAll(async () => {
  modules.deals = async () => ({ default: extension });
  admin = await createAdmin();
  await installShippedExtensions({ db: env.DB, host: extensionHost(env) });
  await declareRisk("write");
});
beforeEach(async () => {
  for (const key of Object.keys(seen)) delete seen[key];
  await rawSql.run("UPDATE core_extensions SET failure_count = 0, status = 'active'");
});

const titles = async (start: string) =>
  (
    await rawSql.all<{ title: string }>(
      "SELECT title FROM core_task WHERE title LIKE ? ORDER BY title",
      `${start}%`,
    )
  ).map((row) => row.title);
/** The last run's calls, as the run history has them. */
async function history() {
  const [row] = await rawSql.all<{ operations: string }>(
    "SELECT operations FROM core_extension_runs WHERE extension_id = 'deals' ORDER BY started_at DESC, id DESC LIMIT 1",
  );
  const operations = row?.operations as unknown;
  const list = (typeof operations === "string" ? JSON.parse(operations) : operations) as {
    operation: string;
    ok: boolean;
    code?: string;
  }[];
  return list.map(({ operation, ok, code }) => [operation, ok ? "ok" : code]);
}
const audited = async (operation: string) =>
  (await auditFor(operation, "extension:deals")).map((row) => row.outcome);

describe("ctx.together of a pack in the host", () => {
  it("keeps every save, each read in it seeing the ones before, and one audit row for each", async () => {
    const before = await audited("task.create");
    await run("both");
    expect(await titles("both")).toEqual(["both 1", "both 2"]);
    expect(seen.read).toMatchObject({ id: seen.returned, notes: "read back in the unit" });
    expect((await audited("task.create")).slice(before.length)).toEqual(["ok", "ok"]);
    expect(await history()).toEqual([
      ["task.create", "ok"],
      ["task.update", "ok"],
      ["task.get", "ok"],
      ["task.create", "ok"],
    ]);
    await run("value");
    expect(seen.value).toEqual({ made: expect.any(String) });
  });

  it("keeps nothing when the pack's code throws, and gives the pack its own error", async () => {
    const before = await audited("task.create");
    await expect(run("throws")).rejects.toThrow("the pack changed its mind");
    expect(await titles("throws")).toEqual([]);
    expect(await audited("task.create")).toEqual(before);
    expect(await history()).toEqual([["task.create", "undone"]]);
  });

  it("keeps nothing once a save in it failed, though the pack caught the failure", async () => {
    await expect(run("swallowed")).rejects.toThrow();
    expect(await titles("swallowed")).toEqual([]);
    expect(seen.first).toBeInstanceOf(Error);
    expect(String(seen.second)).toMatch(/A save in this unit failed/);
    expect((await history()).map(([, outcome]) => outcome)).toEqual([
      "undone",
      (seen.first as { code: string }).code,
      "forbidden",
    ]);
  });

  it("keeps the rest when a read found nothing", async () => {
    await run("notFound");
    expect(seen.missing).toMatchObject({ code: "not_found" });
    expect(await titles("notFound")).toEqual(["notFound"]);
  });

  it("holds each save to the pack's permissions, and keeps the refusal's audit row", async () => {
    const before = await audited("activity.log");
    await expect(run("forbidden")).rejects.toThrow(/permissions/);
    expect(await titles("forbidden")).toEqual([]);
    expect((await audited("activity.log")).slice(before.length)).toEqual(["forbidden"]);
  });

  it("refuses an operation that is not on the list, and keeps nothing", async () => {
    const before = await audited("query.sql");
    await expect(run("notListed")).rejects.toThrow(/query.sql cannot be saved together/);
    expect(await titles("notListed")).toEqual([]);
    expect((await audited("query.sql")).slice(before.length)).toEqual(["forbidden"]);
  });

  it("keeps nothing, and queues nothing, when a save would wait for approval", async () => {
    const waiting = () => rawSql.all("SELECT id FROM core_pending_action");
    const before = await waiting();
    const floor = JSON.stringify({ extension: { write: "review" } });
    await expect(run("approval", { ...on, APPROVAL_FLOOR: floor } as Env)).rejects.toThrow(
      /would wait for approval/,
    );
    expect(await titles("approval")).toEqual([]);
    expect(await waiting()).toEqual(before);
    expect((await audited("task.create")).at(-1)).toBe("denied");
  });

  it("holds a unit to its number of calls", async () => {
    await expect(run("many")).rejects.toThrow(/At most 20 calls/);
    expect(await titles("many")).toEqual([]);
  });

  it("ends a unit that hangs, frees the client's other saves and keeps nothing", async () => {
    const hanging = caught(run("hang", on, 600));
    await vi.waitFor(async () => {
      const held = await rawSql.all(
        "SELECT pid FROM pg_locks WHERE locktype = 'advisory' AND granted",
      );
      expect(held.length).toBeGreaterThan(0);
    });
    await pause(50);
    await call(admin, "task.create", { title: "waited for the hang" });
    expect(String(await hanging)).toMatch(/took longer than it may|Timed out/);
    expect(await titles("hang")).toEqual([]);
    expect(await titles("waited for the hang")).toHaveLength(1);
    await run("both");
  });

  it("waits for a call the pack did not, and refuses one made after the end", async () => {
    await run("floats");
    expect(await titles("floats")).toEqual(["floats 1", "floats 2"]);
    await run("kept");
    expect(String(seen.after)).toMatch(/This unit has ended/);
    expect(await titles("kept")).toEqual(["kept"]);
  });

  it("refuses the run's other calls while it is open, and a unit within it", async () => {
    await run("outside");
    expect(String(seen.outside)).toMatch(/while a unit is open/);
    expect(String(seen.nested)).toMatch(/already open/);
    expect(await titles("outside")).toEqual(["outside"]);
    expect(await titles("on its own")).toEqual([]);
    expect(await titles("nested")).toEqual([]);
  });

  it("can be tried again after one that was undone", async () => {
    await run("twice");
    expect(await titles("throws")).toEqual([]);
    expect(await titles("twice")).toEqual(["twice"]);
  });

  it("is for a tool that may write", async () => {
    await declareRisk("read");
    try {
      await expect(run("throws")).rejects.toThrow(/may write can save together/);
      expect(await titles("throws")).toEqual([]);
    } finally {
      await declareRisk("write");
    }
  });

  it("tells others only of what was kept", async () => {
    // Events leave as jobs in the client's own queue.
    const jobs = async () => (await rawSql.all("SELECT id FROM core_jobs")).length;
    const start = await jobs();
    await caught(run("throws"));
    expect(await jobs()).toBe(start);
    await run("both");
    expect(await jobs()).toBeGreaterThan(start);
  });

  it("leaves no way to it from the host calls a sandbox can make", async () => {
    const { commit_oid: commit } = await extensionRow("deals");
    const worker = await inHostWorker(on, { id: "deals", source: "shipped", commit }, ["ops"]);
    expect(worker).toBeTruthy();
    const { HOST_METHODS } = await import("../src/executor/worker-code.ts");
    expect(HOST_METHODS.ops).not.toContain("together");
  });

  it("counts the wait for the client's lock in the run's time", async () => {
    const holder = await openUnit(env.DB, 5_000, () => undefined);
    const asked = Date.now();
    const work = vi.fn(async () => true);
    const reply = new RunHost(on, runState({ deadline: asked + 500 })).together(async (one) => {
      await one("task.create", { title: "lock first" });
      await new Promise(() => undefined);
      return work();
    });
    await pause(350);
    await holder.undo("let the other go");
    expect(await reply).toMatchObject({ ok: false, error: { code: "timeout" } });
    // Well under a second time over what was left when it asked.
    expect(Date.now() - asked).toBeLessThan(800);
    expect(work).not.toHaveBeenCalled();
    expect(await titles("lock first")).toEqual([]);
  });

  it("is refused by the host itself for a run it did not start in its own process", async () => {
    const work = vi.fn(async () => true);
    const reply = await new RunHost(on, runState({ inHost: undefined })).together(work);
    expect(reply).toMatchObject({ ok: false, error: { code: "forbidden" } });
    expect(work).not.toHaveBeenCalled();
  });
});

const runState = (over: Partial<RunState>): RunState => ({
  runId: "xrn_together",
  extensionId: "deals",
  inHost: true,
  modules: new Set(["ops"]),
  user: admin,
  permissions: { read: [], write: ["task"], operations: ["query.sql"], modules: ["ops"] },
  deadline: Date.now() + 8_000,
  logs: [],
  operations: [],
  ...over,
});

describe("a unit in an automation's test run", () => {
  const test = async (runner: Env, work: Parameters<RunHost["together"]>[0]) => {
    const simulate = createTestSimulation();
    const state = runState({
      automation: {
        automationId: "deals.test",
        runId: "test",
        depth: 1,
        chain: [],
        rootEventId: "test",
        simulate,
      },
    });
    const reply = await new RunHost(runner, state).together(work);
    return { reply, simulate, calls: state.operations.map((o) => [o.operation, o.code ?? "ok"]) };
  };
  const create = ["task.create", { title: "only a test" }] as const;

  it("shows what would be saved, and saves nothing", async () => {
    const { reply, simulate, calls } = await test(on, async (one) => {
      await one(...create);
      return true;
    });
    expect(reply).toMatchObject({ ok: true });
    expect(simulate.writes).toHaveLength(1);
    expect(simulate.overlay.records()).toHaveLength(1);
    expect(calls).toEqual([["task.create", "ok"]]);
    expect(await titles("only a test")).toEqual([]);
  });

  it("refuses what the real run refuses, and shows no save that it would undo", async () => {
    const { reply, simulate, calls } = await test(on, async (one) => {
      await one(...create);
      await one("query.sql", { sql: "SELECT 1 AS one" });
      return true;
    });
    expect(reply).toMatchObject({ ok: false, error: { details: { rule: "not_in_a_unit" } } });
    expect(simulate.writes).toEqual([]);
    expect(simulate.overlay.records()).toEqual([]);
    expect(calls).toEqual([
      ["task.create", "undone"],
      ["query.sql", "forbidden"],
    ]);
  });

  it("fails where a call would wait for approval, as the real run does", async () => {
    const floor = JSON.stringify({ automation: { write: "review" } });
    const { reply, simulate, calls } = await test(
      { ...on, APPROVAL_FLOOR: floor } as Env,
      async (one) => {
        await one(...create);
        return true;
      },
    );
    expect(reply).toMatchObject({
      ok: false,
      error: { code: "denied", details: { rule: "unit_needs_approval" } },
    });
    expect(simulate.writes).toEqual([]);
    expect(simulate.gates).toEqual([]);
    expect(calls).toEqual([["task.create", "denied"]]);
  });
});

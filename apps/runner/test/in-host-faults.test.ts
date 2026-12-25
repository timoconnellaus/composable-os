// A pack in the host process whose code goes wrong (ADR 2600): what the sandbox's own process
// gave, given here. The Deals pack's module is replaced by one that misbehaves as its input says;
// the installed manifest, the principal and the permissions are the real pack's.
import { type ActingUser, installShippedExtensions, invokeByName } from "@composable-os/core";
import { env } from "@composable-os/db/testing/env";
import { defineExtension, defineTool, type ExtensionContext, z } from "@composable-os/sdk";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { inHostWorker } from "../src/executor/in-host.ts";
import { IN_HOST_MODULES } from "../src/generated/in-host.ts";
import { extensionHost } from "../src/runner.ts";
import { auditFor, context, createAdmin, extensionRow } from "./helpers.ts";

const seen = { late: null as unknown, reply: null as unknown, details: null as unknown };

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const does: Record<string, (ctx: ExtensionContext) => Promise<unknown>> = {
  hang: () => new Promise(() => undefined),
  async late(ctx) {
    await pause(400);
    seen.late = await ctx.ops.call("query.sql", { sql: "SELECT 1 AS one" }).catch((e) => e);
  },
  async float() {
    void Promise.reject(new Error("nobody waited"));
    await pause(20);
  },
  undeclared: (ctx) => ctx.storage.get("x"),
  forbidden: (ctx) => ctx.ops.call("view.list", { object: "person" }),
  throws: () => {
    throw new Error("a fault in the pack");
  },
  details: () => {
    throw Object.assign(new Error("no"), { code: "conflict", details: seen.details });
  },
  async changes(ctx) {
    const input = { sql: "SELECT 1 AS one" };
    const call = ctx.ops.call<{ rows: { one: number }[] }>("query.sql", input);
    input.sql = "SELECT 2 AS one";
    seen.reply = (await call).rows;
  },
};
const extension = defineExtension({
  id: "deals",
  version: "0.0.0",
  contractVersion: 1,
  tools: {
    stageMetrics: defineTool({
      description: "Misbehaves as its input says, for the in-host tests.",
      risk: "read",
      input: z.object({ pipelineId: z.string() }),
      output: z.object({
        pipelineId: z.string(),
        stages: z.array(z.never()),
        velocity: z.object({
          won: z.number(),
          avgDaysToWin: z.null(),
          wonValue: z.number(),
        }),
      }),
      async handler({ pipelineId }, ctx) {
        await does[pipelineId]?.(ctx);
        return {
          pipelineId,
          stages: [],
          velocity: { won: 0, avgDaysToWin: null, wonValue: 0 },
        };
      },
    }),
  },
});

let admin: ActingUser;
const on = { ...env, COS_IN_HOST_PACKS: "deals" } as unknown as Env;
const run = (what: string) =>
  invokeByName(
    "x.deals.stageMetrics",
    { pipelineId: what },
    context(admin, { extensionHost: extensionHost(on, { toolTimeoutMs: 250 }) }),
  );
const failures = async () => (await extensionRow("deals")).failure_count;

// The setup file has loaded the runner by now, so the module's own entry is replaced.
const modules = IN_HOST_MODULES as Record<string, () => Promise<{ default: unknown }>>;
const real = modules.deals as () => Promise<{ default: unknown }>;
afterAll(() => {
  modules.deals = real;
});

beforeAll(async () => {
  modules.deals = async () => ({ default: extension });
  admin = await createAdmin();
  await installShippedExtensions({ db: env.DB, host: extensionHost(env) });
});

describe("a pack in the host whose code goes wrong", () => {
  it("fails with its own error, which counts, and a run that works clears the count", async () => {
    await expect(run("throws")).rejects.toThrow(/a fault in the pack/);
    expect(await failures()).toBe(1);
    await run("nothing");
    expect(await failures()).toBe(0);
  });

  it("is ended at its time limit, and what it does after is refused", async () => {
    await expect(run("hang")).rejects.toThrow(/Timed out after 250 ms/);
    await expect(run("late")).rejects.toThrow(/Timed out after 250 ms/);
    expect(await failures()).toBe(2);
    await vi.waitFor(() => expect(seen.late).toBeInstanceOf(Error), 2_000);
    expect(String(seen.late)).toMatch(/This run has ended/);
    await run("nothing");
  });

  it("answers with a copy, within the size a call may be", async () => {
    const { commit_oid: commit } = await extensionRow("deals");
    const worker = await inHostWorker(on, { id: "deals", source: "shipped", commit }, []);
    const entry = worker?.getEntrypoint() as unknown as {
      runTool(request: object, host: object): Promise<{ error?: { details?: unknown } }>;
    };
    const ask = () =>
      entry.runTool({ tool: "stageMetrics", input: { pipelineId: "details" }, version: "1" }, {});
    const kept = { rule: "one" };
    seen.details = kept;
    const { error } = await ask();
    expect(error?.details).toEqual({ rule: "one" });
    kept.rule = "two";
    expect(error?.details).toEqual({ rule: "one" });
    seen.details = { text: "x".repeat(9 * 1024 * 1024) };
    await expect(ask()).rejects.toThrow("The answer is too large");
  });

  it("cannot use a host module it did not declare", async () => {
    await expect(run("undeclared")).rejects.toThrow(/"storage" is not declared/);
    await run("nothing");
  });

  it("is held to its own permissions, as extension:deals, and the refusal is audited", async () => {
    await expect(run("forbidden")).rejects.toThrow(
      /not in permissions.operations of extension deals/,
    );
    const audit = await auditFor("view.list", "extension:deals");
    expect(audit.at(-1)).toMatchObject({ actor: "extension", outcome: "forbidden" });
  });

  it("does not end the process with a failure nobody waited for", async () => {
    // Vitest listens too, and would fail the run for it: the host's own listener is what is tried.
    const said = vi.spyOn(console, "error").mockImplementation(() => undefined);
    await run("nothing");
    const others = process.listeners("unhandledRejection");
    const mine = others.at(-1) as (reason: unknown, promise: Promise<unknown>) => void;
    process.removeAllListeners("unhandledRejection");
    process.on("unhandledRejection", mine);
    try {
      await run("float");
      expect(said.mock.calls.flat().join(" ")).toMatch(
        /the pack deals left a failure.*nobody waited/,
      );
      // Another part of the host's own is not the pack's: with nobody else listening it is thrown.
      expect(() => mine(new Error("the host's"), Promise.resolve())).toThrow("the host's");
    } finally {
      process.removeAllListeners("unhandledRejection");
      for (const listener of others) process.on("unhandledRejection", listener);
      said.mockRestore();
    }
  });

  it("shares no object with the host: a call carries what it held when it was made", async () => {
    await run("changes");
    expect(seen.reply).toEqual([{ one: 1 }]);
  });
});

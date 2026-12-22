// ADR 1332 (stage 105 step 2): two things a tool declares that the host holds. `testOnly`: refused
// on a live host, before the tool runs, whoever calls. `waits`: a read the host runs again until
// its answer has something or the time is up, the waiting between short runs, never in the
// sandbox. And who at the account asked reaches the run (`caller.actor`), to record, not decide.
import {
  defineExtension,
  defineTool,
  type ToolManifest,
  toManifest,
  validateManifest,
  z,
} from "@composable-os/sdk";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { isEmptyAnswer, toolOperation } from "../src/extensions/tools.ts";
import {
  type ActingUser,
  type ExtensionHost,
  invokeOperation,
  setDeployedTestEnvironment,
} from "../src/index.ts";
import { rawSql } from "./database.ts";
import { extId } from "./extension-helpers.ts";
import { context, createUser } from "./helpers.ts";

const PACK = extId("tw");

const pack = defineExtension({
  id: PACK,
  version: "1.0.0",
  contractVersion: 1,
  permissions: { modules: ["ops"] },
  objects: {},
  tools: {
    note: defineTool({
      description: "Fixture: a write that runs only on a test environment.",
      input: z.object({}),
      output: z.object({}),
      testOnly: true,
      handler: () => ({}),
    }),
    wait: defineTool({
      description: "Fixture: a read the host waits on until its items are not empty.",
      input: z.object({ waitSeconds: z.number().optional() }),
      output: z.object({ items: z.array(z.string()) }),
      risk: "read",
      testOnly: true,
      waits: { until: "items", maxSeconds: 3, everySeconds: 0.25 },
      handler: () => ({ items: [] }),
    }),
  },
});
const MANIFEST = toManifest(pack);
const tools = MANIFEST.tools as unknown as { note: ToolManifest; wait: ToolManifest };

/** A host whose runs answer `answers` in turn (the last again), counting them and their callers. */
function host(answers: unknown[]) {
  const runs: { caller: unknown; at: number }[] = [];
  const extensionHost = {
    async runTool(input: { caller: unknown }) {
      runs.push({ caller: input.caller, at: Date.now() });
      const value = answers[Math.min(runs.length - 1, answers.length - 1)];
      return { ok: true, value, runId: "run_fixture" };
    },
  } as unknown as ExtensionHost;
  return { runs, extensionHost };
}

let admin: ActingUser;

beforeAll(async () => {
  admin = await createUser("admin");
  const at = new Date().toISOString();
  await rawSql.run(
    "INSERT INTO core_extensions (id, source, status, version, commit_oid, manifest, user_id, installed_at, updated_at) VALUES (?, 'shipped', 'active', '1.0.0', 'c1', ?, ?, ?, ?) ON CONFLICT DO NOTHING",
    PACK,
    JSON.stringify(MANIFEST),
    admin.id,
    at,
    at,
  );
});

afterEach(() => setDeployedTestEnvironment(null));

describe("testOnly (ADR 1332)", () => {
  it("refuses the call on a live host before the tool runs, and runs it on a test environment", async () => {
    const op = toolOperation(MANIFEST, "note", tools.note, "shipped");
    const live = host([{}]);
    await expect(
      invokeOperation(op, {}, context(admin, { extensionHost: live.extensionHost })),
    ).rejects.toMatchObject({ details: { rule: "test_environment_only" } });
    expect(live.runs).toHaveLength(0);

    setDeployedTestEnvironment({ COS_TEST_ENVIRONMENT: "true" });
    const test = host([{}]);
    await invokeOperation(op, {}, context(admin, { extensionHost: test.extensionHost }));
    expect(test.runs).toHaveLength(1);
    // Who at the account asked reaches the run, for the tool to record.
    expect(test.runs[0]?.caller).toMatchObject({ actor: "human", userId: admin.id });
  });
});

describe("waits (ADR 1332)", () => {
  it("runs the read again until its answer has something", async () => {
    setDeployedTestEnvironment({ COS_TEST_ENVIRONMENT: "true" });
    const op = toolOperation(MANIFEST, "wait", tools.wait, "shipped");
    const h = host([{ items: [] }, { items: [] }, { items: ["c1"] }]);
    const started = Date.now();
    const out = await invokeOperation(op, {}, context(admin, { extensionHost: h.extensionHost }));
    expect(out).toEqual({ items: ["c1"] });
    expect(h.runs).toHaveLength(3);
    // Every quarter of a second, not at once and not at the end.
    expect(Date.now() - started).toBeGreaterThanOrEqual(400);
    expect(Date.now() - started).toBeLessThan(2_000);
  });

  it("answers the empty answer once the time is up, at most the declared longest", async () => {
    setDeployedTestEnvironment({ COS_TEST_ENVIRONMENT: "true" });
    const op = toolOperation(MANIFEST, "wait", tools.wait, "shipped");
    const short = host([{ items: [] }]);
    let started = Date.now();
    expect(
      await invokeOperation(
        op,
        { waitSeconds: 0.5 },
        context(admin, { extensionHost: short.extensionHost }),
      ),
    ).toEqual({ items: [] });
    expect(Date.now() - started).toBeGreaterThanOrEqual(450);
    expect(Date.now() - started).toBeLessThan(1_500);

    // Zero answers at once; more than the longest is the longest (3 seconds here).
    const once = host([{ items: [] }]);
    await invokeOperation(
      op,
      { waitSeconds: 0 },
      context(admin, { extensionHost: once.extensionHost }),
    );
    expect(once.runs).toHaveLength(1);
    const capped = host([{ items: [] }]);
    started = Date.now();
    await invokeOperation(
      op,
      { waitSeconds: 600 },
      context(admin, { extensionHost: capped.extensionHost }),
    );
    expect(Date.now() - started).toBeGreaterThanOrEqual(2_900);
    expect(Date.now() - started).toBeLessThan(4_500);
  }, 10_000);

  it("is a read's, its until a key of the answer, and takes waitSeconds", () => {
    expect(validateManifest(MANIFEST).issues).toEqual([]);
    const issues = (change: (t: Record<string, unknown>) => void) => {
      const copy = structuredClone(MANIFEST);
      change(copy.tools.wait as unknown as Record<string, unknown>);
      return validateManifest(copy).issues.map((i) => i.path);
    };
    expect(issues((t) => Object.assign(t, { risk: "write" }))).toContain("tools.wait.waits");
    expect(
      issues((t) => Object.assign(t, { waits: { until: "nope", maxSeconds: 3, everySeconds: 1 } })),
    ).toContain("tools.wait.waits.until");
    expect(
      issues((t) => Object.assign(t, { inputSchema: { type: "object", properties: {} } })),
    ).toContain("tools.wait.waits");
    expect(
      issues((t) =>
        Object.assign(t, { waits: { until: "items", maxSeconds: 90, everySeconds: 1 } }),
      ),
    ).not.toEqual([]);
  });

  it("an empty answer: the key missing, null, false or an empty list", () => {
    expect(isEmptyAnswer({ items: [] }, "items")).toBe(true);
    expect(isEmptyAnswer({}, "items")).toBe(true);
    expect(isEmptyAnswer({ items: null }, "items")).toBe(true);
    expect(isEmptyAnswer({ items: false }, "items")).toBe(true);
    expect(isEmptyAnswer({ items: ["a"] }, "items")).toBe(false);
    expect(isEmptyAnswer({ items: true }, "items")).toBe(false);
  });
});

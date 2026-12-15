// The sandbox's conformance suite (stage 69 step 2, "The same contract inside"): small extensions
// and scripts, each run through the Sandbox port with the runner's real entries (worker-code.ts,
// code-mode.ts, the checker), and what each did, in a form that does not depend on the runtime's
// wording. It was run on Worker Loader while it still existed and its results recorded in
// expected.json; the local sandbox (sandbox-conformance.test.ts) and the deployed function (step 7)
// must give the same, but for what the amendment of 2026-12-15 changed on purpose (AMENDED).
import type { Sandbox, SandboxWorker } from "@composable-os/db/sandbox";
import { typecheck } from "../executor/build-cache.ts";
import { extensionWorkerCode, moduleSet } from "../executor/worker-code.ts";
import { buildExtension } from "../extensions/build.ts";
import { buildScript, codeWorkerCode } from "../extensions/code-mode.ts";
import { loadSucrase } from "../sucrase.ts";
import recorded from "./expected.json" with { type: "json" };

/**
 * A run's host as the sandbox sees it: answers `ops` with what it was asked, records the rest. (On
 * Worker Loader, when the results were recorded, it was an RpcTarget, as RunHost is, so that
 * Worker Loader passed it by reference.)
 */
export class FakeHost {
  readonly calls: unknown[] = [];
  async call(module: string, method: string, args: unknown[]): Promise<unknown> {
    this.calls.push([module, method, args]);
    if (module === "ops") return { ok: true, value: { asked: args } };
    if (module === "log") return null;
    throw new Error(`Host module "${module}" is not declared`);
  }
}

function source(body: string, modules: string[] = ["ops"], head = ""): Record<string, string> {
  return {
    "index.ts": `import { defineExtension, defineTool, z } from "@composable-os/sdk";
${head}
export default defineExtension({
  id: "conformance",
  version: "1.0.0",
  contractVersion: 1,
  permissions: { modules: ${JSON.stringify(modules)} },
  tools: { ${body} },
});
`,
  };
}

function tool(name: string, handler: string): string {
  return `${name}: defineTool({ description: "A conformance case of the sandbox's contract.", input: z.object({}).passthrough(), output: z.unknown(), handler: ${handler} }),`;
}

async function built(files: Record<string, string>, modules: string[]) {
  const result = buildExtension(files, (await loadSucrase()).transform);
  if (!result.ok) throw new Error(`does not build: ${JSON.stringify(result.issues)}`);
  return extensionWorkerCode(result.modules, moduleSet(modules));
}

/** What a call did: its result without the runtime's wording, or that it threw or never answered. */
export type Observed =
  | { outcome: "value"; value: unknown }
  | { outcome: "threw" }
  | { outcome: "no answer" };

const NO_ANSWER_MS = 20_000;

async function observe(call: () => Promise<unknown>): Promise<Observed> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<Observed>((resolve) => {
    timer = setTimeout(() => resolve({ outcome: "no answer" }), NO_ANSWER_MS);
  });
  try {
    return await Promise.race([
      call().then((value): Observed => ({ outcome: "value", value: plain(value) })),
      late,
    ]);
  } catch {
    return { outcome: "threw" };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** A RunResponse's failure keeps its code, not its message (each runtime words its own). */
function plain(value: unknown): unknown {
  const response = value as { ok?: unknown; error?: { code?: unknown } } | null;
  if (response && response.ok === false && response.error) {
    return { ok: false, error: { code: response.error.code } };
  }
  return JSON.parse(JSON.stringify(value ?? null));
}

type Entrypoint = Record<string, (...args: unknown[]) => Promise<unknown>>;
const entry = (worker: SandboxWorker, cpuMs?: number) =>
  worker.getEntrypoint(undefined, cpuMs ? { limits: { cpuMs } } : undefined) as Entrypoint;

const toolRequest = (name: string) => ({
  runId: "run-1",
  tool: name,
  input: {},
  version: "1.0.0",
  deadline: Date.now() + 30_000,
});

/** Each case: its name and how to run it on `sandbox` (keys made unique by `tag`). */
export const CASES: Record<string, (sandbox: Sandbox, tag: string) => Promise<Observed>> = {
  "a manifest": async (sandbox, tag) => {
    const code = await built(source(tool("one", "async () => 1")), []);
    return observe(
      () =>
        entry(sandbox.get(`manifest-${tag}`, () => code)).evaluateManifest?.() ?? Promise.resolve(),
    );
  },
  "a host call": async (sandbox, tag) => {
    const code = await built(
      source(tool("ask", `async (_input, ctx) => ctx.ops.call("record.get", { id: "r1" })`)),
      ["ops"],
    );
    const host = new FakeHost();
    const observed = await observe(
      () =>
        entry(sandbox.get(`host-${tag}`, () => code)).runTool?.(toolRequest("ask"), host) ??
        Promise.resolve(),
    );
    return {
      ...observed,
      ...(observed.outcome === "value"
        ? { value: { result: observed.value, calls: host.calls } }
        : {}),
    } as Observed;
  },
  "an undeclared module": async (sandbox, tag) => {
    const code = await built(
      source(tool("store", `async (_input, ctx) => (ctx as any).storage.get("x")`)),
      ["ops"],
    );
    return observe(
      () =>
        entry(sandbox.get(`undeclared-${tag}`, () => code)).runTool?.(
          toolRequest("store"),
          new FakeHost(),
        ) ?? Promise.resolve(),
    );
  },
  "a network attempt": async (sandbox, tag) => {
    const code = await built(
      source(
        tool(
          "reach",
          `async () => { try { await fetch("https://example.com/"); return "fetched"; } catch { return "refused"; } }`,
        ),
      ),
      [],
    );
    return observe(
      () =>
        entry(sandbox.get(`network-${tag}`, () => code)).runTool?.(
          toolRequest("reach"),
          new FakeHost(),
        ) ?? Promise.resolve(),
    );
  },
  "a loop past its limit": async (sandbox, tag) => {
    const code = await built(source(tool("spin", "async () => { for (;;) {} }")), []);
    return observe(
      () =>
        entry(
          sandbox.get(`spin-${tag}`, () => code),
          500,
        ).runTool?.(toolRequest("spin"), new FakeHost()) ?? Promise.resolve(),
    );
  },
  "a module that throws as it loads": async (sandbox, tag) => {
    const code = await built(
      source(tool("one", "async () => 1"), [], `throw new Error("boom");`),
      [],
    );
    return observe(
      () =>
        entry(sandbox.get(`load-${tag}`, () => code)).runTool?.(
          toolRequest("one"),
          new FakeHost(),
        ) ?? Promise.resolve(),
    );
  },
  "a tool that throws": async (sandbox, tag) => {
    const code = await built(source(tool("fail", `async () => { throw new Error("no"); }`)), []);
    return observe(
      () =>
        entry(sandbox.get(`throws-${tag}`, () => code)).runTool?.(
          toolRequest("fail"),
          new FakeHost(),
        ) ?? Promise.resolve(),
    );
  },
  "a large result": async (sandbox, tag) => {
    const code = await built(source(tool("big", `async () => "x".repeat(1_000_000)`)), []);
    const observed = await observe(
      () =>
        entry(sandbox.get(`big-${tag}`, () => code)).runTool?.(
          toolRequest("big"),
          new FakeHost(),
        ) ?? Promise.resolve(),
    );
    if (observed.outcome !== "value") return observed;
    const value = observed.value as { ok: boolean; value?: string };
    return { outcome: "value", value: { ok: value.ok, length: value.value?.length ?? null } };
  },
  "module state": async (sandbox, tag) => {
    const code = await built(
      source(tool("count", "async () => { calls += 1; return calls; }"), [], "let calls = 0;"),
      [],
    );
    const once = () =>
      entry(sandbox.get(`state-${tag}`, () => code)).runTool?.(
        toolRequest("count"),
        new FakeHost(),
      ) ?? Promise.resolve();
    const first = await observe(once);
    const second = await observe(once);
    return { outcome: "value", value: [first, second] };
  },
  "a Code Mode script": async (sandbox) => {
    const script = await buildScript(`import { ops } from "codemode:ops";
console.log("asking");
export default async () => ({ answer: await ops.call("record.get", { id: "r1" }), at: typeof Date.now() });`);
    if (!script.ok) throw new Error(script.message);
    const host = new FakeHost();
    const observed = await observe(
      () => entry(sandbox.load(codeWorkerCode(script.script))).run?.(host) ?? Promise.resolve(),
    );
    return {
      ...observed,
      ...(observed.outcome === "value"
        ? { value: { result: observed.value, calls: host.calls } }
        : {}),
    } as Observed;
  },
  "the type checker": async (sandbox) =>
    observe(() =>
      typecheck(sandbox, {
        "index.ts": `import { defineExtension } from "@composable-os/sdk";
const n: number = "not a number";
export default defineExtension({ id: "typed", version: "1.0.0", contractVersion: 1 });
`,
      }),
    ),
};

/**
 * What the amendment of 2026-12-15 changed on purpose: each run of a client's code starts in a
 * process of its own, so module state does not carry over to the next run, as it did in a warm
 * Worker Loader isolate.
 */
export const AMENDED: Record<string, Observed> = {
  "module state": {
    outcome: "value",
    value: [
      { outcome: "value", value: { ok: true, value: 1 } },
      { outcome: "value", value: { ok: true, value: 1 } },
    ],
  },
};

/**
 * Cases the local Workers runtime could not run when the results were recorded: Miniflare does not
 * enforce Worker Loader's CPU limit, so a loop never ends and holds the whole runtime. Its
 * expected result is Worker Loader's behaviour as deployed (the call throws past `cpuMs`), which
 * the executor's own timeout test held on Cloudflare before stage 68.
 */
export const NOT_RECORDABLE_ON_WORKERD = ["a loop past its limit"];

/** Runs every case on `sandbox` but those in `skip`, each under keys of its own. */
export async function runConformance(
  sandbox: Sandbox,
  tag: string,
  skip: readonly string[] = [],
): Promise<Record<string, Observed>> {
  const results: Record<string, Observed> = {};
  for (const [name, run] of Object.entries(CASES)) {
    if (!skip.includes(name)) results[name] = await run(sandbox, tag);
  }
  return results;
}

/** What every case must give: the results recorded on Worker Loader, as amended. */
export const EXPECTED: Record<string, Observed> = {
  ...(recorded.results as Record<string, Observed>),
  ...AMENDED,
};

/** JSON with its keys in order, so two equal values are one text. */
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(",")}}`;
  }
  return JSON.stringify(value ?? null);
}

/** One case's outcome against what was recorded. */
export interface ConformanceItem {
  name: string;
  ok: boolean;
  detail: string;
}

/**
 * Runs every case on `sandbox` (a client's deployed function) and says per case whether it gave
 * the recorded result; a case that throws in the suite itself fails, saying so.
 */
export async function conformanceItems(sandbox: Sandbox, tag: string): Promise<ConformanceItem[]> {
  const items: ConformanceItem[] = [];
  for (const [name, run] of Object.entries(CASES)) {
    let observed: Observed;
    try {
      observed = await run(sandbox, tag);
    } catch (error) {
      items.push({
        name,
        ok: false,
        detail: `the case could not run: ${error instanceof Error ? error.message : String(error)}`,
      });
      continue;
    }
    const want = canonical(EXPECTED[name]);
    const got = canonical(observed);
    items.push({
      name,
      ok: want === got,
      detail:
        want === got ? "as recorded" : `gave ${got.slice(0, 400)}; recorded ${want.slice(0, 400)}`,
    });
  }
  return items;
}

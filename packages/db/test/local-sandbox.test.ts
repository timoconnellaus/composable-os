// The local sandbox (stage 68 step 10): the Sandbox port as child processes. Code by key is kept
// warm and its module state with it; throwaway code is not; the run's host is called back; there
// is no network; a call past its limit ends its process; code that fails to load fails the call.
import { afterAll, describe, expect, it } from "vitest";
import { localSandbox } from "../src/local-sandbox.ts";

const sandbox = localSandbox({ idleMs: 60_000 });
afterAll(() => sandbox.close());

/** An entry in the Workers' shape, as the runner's code builders write them. */
function code(body: string) {
  return {
    compatibilityDate: "2026-10-01",
    mainModule: "entry.js",
    modules: {
      "entry.js": `import { WorkerEntrypoint } from "cloudflare:workers";
import { helper } from "./lib/helper.js";
let calls = 0;
export default class extends WorkerEntrypoint {
${body}
}`,
      "lib/helper.js": "export const helper = (x) => x * 2;",
    },
  };
}

class Host {
  readonly seen: unknown[] = [];
  async call(module: string, method: string, args: unknown[]) {
    this.seen.push([module, method, args]);
    return { ok: true, value: `${module}.${method}` };
  }
}

type Entry = Record<string, (...args: unknown[]) => Promise<unknown>>;

describe("the local sandbox", () => {
  it("runs code by key, keeps it warm, and gives its module state to the next call", async () => {
    let built = 0;
    const make = () => {
      built += 1;
      return code("  async count() { calls += 1; return { calls, doubled: helper(calls) }; }");
    };
    const first = sandbox.get("count", make).getEntrypoint() as Entry;
    expect(await first.count?.()).toEqual({ calls: 1, doubled: 2 });
    const again = sandbox.get("count", make).getEntrypoint() as Entry;
    expect(await again.count?.()).toEqual({ calls: 2, doubled: 4 });
    expect(built).toBe(1);
    // Another key is other code, with state of its own.
    const other = sandbox.get("count-2", make).getEntrypoint() as Entry;
    expect(await other.count?.()).toEqual({ calls: 1, doubled: 2 });
  });

  it("calls the run's host back, and passes data as data", async () => {
    const host = new Host();
    const worker = sandbox.get("host", () =>
      code(`  async run(request, host) {
    const reply = await host.call("ops", "call", [request.tool, { at: new Date(0) }]);
    return { reply, tool: request.tool };
  }`),
    );
    const entry = worker.getEntrypoint() as Entry;
    expect(await entry.run?.({ tool: "x.list" }, host)).toEqual({
      reply: { ok: true, value: "ops.call" },
      tool: "x.list",
    });
    expect(host.seen).toEqual([["ops", "call", ["x.list", { at: new Date(0) }]]]);
  });

  it("runs throwaway code once, with nothing kept", async () => {
    const script = code("  async count() { calls += 1; return calls; }");
    expect(await (sandbox.load(script).getEntrypoint() as Entry).count?.()).toBe(1);
    expect(await (sandbox.load(script).getEntrypoint() as Entry).count?.()).toBe(1);
  });

  it("has no network", async () => {
    const entry = sandbox
      .get("fetch", () =>
        code(`  async fetchIt() {
    try { await fetch("https://example.com"); return "fetched"; } catch (e) { return e.message; }
  }`),
      )
      .getEntrypoint() as Entry;
    expect(await entry.fetchIt?.()).toMatch(/no network/);
  });

  it("ends a call that outlives its limit, and the key starts again", async () => {
    const make = () =>
      code(`  async spin() { for (;;) {} }
  async ok() { return "ok"; }`);
    const entry = sandbox.get("spin", make).getEntrypoint(undefined, {
      limits: { cpuMs: 200 },
    }) as Entry;
    await expect(entry.spin?.()).rejects.toThrow(/ran past 200 ms/);
    const fresh = sandbox.get("spin", make).getEntrypoint() as Entry;
    expect(await fresh.ok?.()).toBe("ok");
  });

  it("fails the call when the code cannot be made or loaded", async () => {
    const unbuilt = sandbox
      .get("unbuilt", () => {
        throw new Error("The extension does not build");
      })
      .getEntrypoint() as Entry;
    await expect(unbuilt.run?.()).rejects.toThrow(/does not build/);
    const broken = sandbox
      .get("broken", () => ({
        compatibilityDate: "2026-10-01",
        mainModule: "entry.js",
        modules: { "entry.js": "export default (" },
      }))
      .getEntrypoint() as Entry;
    await expect(broken.run?.()).rejects.toThrow();
  });
});

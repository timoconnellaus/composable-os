// The local sandbox (stage 68 step 10, rebuilt on the function's entry by stage 69): the Sandbox
// port as the deployed function behaves, in child processes. Code by key is fetched once and kept;
// each run starts in a new process; the run's host is called back through the door; there is no
// network; a call past its limit is stopped; code that fails to load fails the call; each client
// has environments of its own.
import { afterAll, describe, expect, it } from "vitest";
import { localSandbox } from "../src/host/local-sandbox.ts";
import { code, type Entry, Host } from "./code.ts";

const sandbox = localSandbox({ idleMs: 60_000 });
afterAll(() => sandbox.close());

describe("the local sandbox", () => {
  it("runs code by key, asks for it once, and starts every run afresh", async () => {
    let built = 0;
    const make = () => {
      built += 1;
      return code("  async count() { calls += 1; return { calls, doubled: helper(calls) }; }");
    };
    const reports: { cold: boolean }[] = [];
    const first = sandbox.get("count", make).getEntrypoint(undefined, {
      report: (r) => reports.push(r),
    }) as Entry;
    expect(await first.count?.()).toEqual({ calls: 1, doubled: 2 });
    const again = sandbox.get("count", make).getEntrypoint(undefined, {
      report: (r) => reports.push(r),
    }) as Entry;
    // A new process: the module state is not the last run's (amendment of 2026-12-15).
    expect(await again.count?.()).toEqual({ calls: 1, doubled: 2 });
    expect(built).toBe(1);
    expect(reports.map((r) => r.cold)).toEqual([true, false]);
  });

  it("calls the run's host back through the door, data as JSON", async () => {
    const host = new Host();
    const worker = sandbox.get("host", () =>
      code(`  async run(request, host) {
    const reply = await host.call("ops", "call", [request.tool, { at: new Date(0) }]);
    let closed;
    try { closed = await host.close(); } catch (e) { closed = e.message; }
    return { reply, tool: request.tool, closed };
  }`),
    );
    const entry = worker.getEntrypoint() as Entry;
    expect(await entry.run?.({ tool: "x.list" }, host)).toEqual({
      reply: { ok: true, value: "ops.call" },
      tool: "x.list",
      // Only `call` crosses the door.
      closed: "The run's host has no close",
    });
    expect(host.seen).toEqual([["ops", "call", ["x.list", { at: new Date(0).toISOString() }]]]);
  });

  it("runs throwaway code once, with nothing kept", async () => {
    const script = code("  async count() { calls += 1; return calls; }");
    expect(await (sandbox.load(script).getEntrypoint() as Entry).count?.()).toBe(1);
    expect(await (sandbox.load(script).getEntrypoint() as Entry).count?.()).toBe(1);
  });

  it("has no network, no process and no built-in modules", async () => {
    const entry = sandbox
      .get("narrow", () =>
        code(`  async probe() {
    const out = {};
    try { await fetch("https://example.com"); out.fetch = "fetched"; } catch (e) { out.fetch = e.message; }
    out.process = typeof process;
    try { await import("node:fs"); out.fs = "imported"; } catch (e) { out.fs = e.message; }
    return out;
  }`),
      )
      .getEntrypoint() as Entry;
    expect(await entry.probe?.()).toEqual({
      fetch: "This code has no network access (ADR 0025)",
      process: "undefined",
      fs: '"node:fs" is not available to extension code',
    });
  });

  it("stops a call that outlives its limit, and the key runs again", async () => {
    const make = () =>
      code(`  async spin() { for (;;) {} }
  async ok() { return "ok"; }`);
    const entry = sandbox.get("spin", make).getEntrypoint(undefined, {
      limits: { cpuMs: 200 },
    }) as Entry;
    await expect(entry.spin?.()).rejects.toThrow(/passed its limit of 200 ms/);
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

  it("keeps the platform's own code loaded between calls", async () => {
    const make = () => code("  async count() { calls += 1; return calls; }");
    const ours = () => sandbox.get("ours", make).getEntrypoint(undefined, { ours: true }) as Entry;
    expect(await ours().count?.()).toBe(1);
    expect(await ours().count?.()).toBe(2);
  });
});

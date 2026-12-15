// Two runs in a row on one warm environment of a client's function (the amendment of 2026-12-15):
// the second, another user's, sees nothing the first set: not its globals, not its module state,
// not a file (the code has no filesystem to write one with), not its timers. And two clients never
// share an environment (stage 69 decision 13; criterion 6, locally).
import { afterAll, describe, expect, it } from "vitest";
import { localSandbox } from "../src/host/local-sandbox.ts";
import { code, type Entry, Host } from "./code.ts";

const sandbox = localSandbox({ idleMs: 60_000 });
afterAll(() => sandbox.close());

const PROBE = code(
  `  async leave(request, host) {
    calls += 1;
    globalThis.leftBy = request.user;
    let file = "written";
    try { const fs = await import("node:fs"); fs.writeFileSync("/tmp/cos-left", request.user); }
    catch (e) { file = e.message; }
    setInterval(() => { globalThis.ticks = (globalThis.ticks ?? 0) + 1; }, 1);
    await host.call("ops", "call", ["mark", { user: request.user }]);
    return { calls, file };
  }
  async look() {
    let file = null;
    try { const fs = await import("node:fs"); file = fs.readFileSync("/tmp/cos-left", "utf8"); }
    catch (e) { file = "unreadable"; }
    return { calls, leftBy: globalThis.leftBy ?? null, ticks: globalThis.ticks ?? null, file };
  }`,
);

describe("each run starts clean", () => {
  it("two users of one client: the second run sees nothing of the first", async () => {
    const client = sandbox.forClient?.("gym-a");
    if (!client) throw new Error("no forClient");
    const worker = () => client.get("probe", () => PROBE).getEntrypoint() as Entry;
    const host = new Host();
    expect(await worker().leave?.({ user: "user-1" }, host)).toEqual({
      calls: 1,
      file: '"node:fs" is not available to extension code',
    });
    expect(await worker().look?.()).toEqual({
      calls: 0,
      leftBy: null,
      ticks: null,
      file: "unreadable",
    });
    expect(host.seen).toEqual([["ops", "call", ["mark", { user: "user-1" }]]]);
  });

  it("two clients never share an environment", async () => {
    const a = sandbox.forClient?.("gym-a");
    const b = sandbox.forClient?.("gym-b");
    if (!a || !b) throw new Error("no forClient");
    const ours = (s: typeof a) =>
      s
        .get("pid", () => code("  async pid() { calls += 1; return calls; }"))
        .getEntrypoint(undefined, { ours: true }) as Entry;
    // The platform's own code keeps its state per environment: one count per client.
    expect(await ours(a).pid?.()).toBe(1);
    expect(await ours(a).pid?.()).toBe(2);
    expect(await ours(b).pid?.()).toBe(1);
  });
});

// The host's rate limits counted in the process (stage 68 step 9): one counter per limit, key and
// window, each limit in the process that takes its calls, and a bounded map. In Node.
import { describe, expect, it } from "vitest";
import { processRateLimits, RATE_LIMITS } from "../src/rate-limits.ts";

describe("the rate limits, counted in the process", () => {
  it("declares each limit once, with today's numbers", () => {
    const names = RATE_LIMITS.map((l) => l.name);
    expect(new Set(names).size).toBe(names.length);
    expect(RATE_LIMITS.find((l) => l.name === "CODE_MODE_RATE_LIMIT")).toMatchObject({
      limit: 10,
      period: 60,
      counted: "web",
    });
    expect(RATE_LIMITS.find((l) => l.name === "PUBLIC_CODE_SURGE_RATE_LIMIT")).toMatchObject({
      limit: 30,
      period: 10,
    });
    expect(RATE_LIMITS.find((l) => l.name === "AUTOMATION_RATE_LIMIT")?.counted).toBe("worker");
  });

  it("binds in each process only the limits it counts", () => {
    const web = processRateLimits({ processes: ["web"] }).bindings;
    const worker = processRateLimits({ processes: ["worker"] }).bindings;
    expect(web.MCP_RATE_LIMIT).toBeDefined();
    expect(web.AUTOMATION_RATE_LIMIT).toBeUndefined();
    expect(Object.keys(worker)).toEqual(["AUTOMATION_RATE_LIMIT"]);
    const all = processRateLimits({ processes: ["web", "worker"] }).bindings;
    expect(Object.keys(all)).toHaveLength(RATE_LIMITS.length);
  });

  it("allows a key its limit per window, then refuses it until the window ends", async () => {
    let now = 1_000_000;
    const limits = processRateLimits({ processes: ["web"], now: () => now });
    const codeMode = limits.bindings.CODE_MODE_RATE_LIMIT;
    if (!codeMode) throw new Error("no CODE_MODE_RATE_LIMIT");
    const results = [];
    for (let i = 0; i < 11; i++) results.push((await codeMode.limit({ key: "u1" })).success);
    expect(results.filter(Boolean)).toHaveLength(10);
    expect(results.at(-1)).toBe(false);
    // Another key, and the same key under another limit, count apart.
    expect((await codeMode.limit({ key: "u2" })).success).toBe(true);
    expect((await limits.bindings.MCP_RATE_LIMIT?.limit({ key: "u1" }))?.success).toBe(true);
    now += 60_000;
    expect((await codeMode.limit({ key: "u1" })).success).toBe(true);
  });

  it("sweeps ended windows, and past its bound drops the oldest window first", async () => {
    let now = 0;
    const limits = processRateLimits({ processes: ["web"], maxKeys: 3, now: () => now });
    const caller = limits.bindings.PUBLIC_CALLER_RATE_LIMIT;
    if (!caller) throw new Error("no PUBLIC_CALLER_RATE_LIMIT");
    for (let i = 0; i < 10; i++) await caller.limit({ key: "a" });
    expect((await caller.limit({ key: "a" })).success).toBe(false);
    await caller.limit({ key: "b" });
    await caller.limit({ key: "c" });
    expect(limits.size()).toBe(3);
    // A fourth key drops `a`'s window, the oldest: `a` is forgotten, as a flood may make it.
    await caller.limit({ key: "d" });
    expect(limits.size()).toBe(3);
    expect((await caller.limit({ key: "a" })).success).toBe(true);
    now += 60_000;
    limits.sweep();
    expect(limits.size()).toBe(0);
  });
});

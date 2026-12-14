// The `worker` role's clock until stage 68 step 8 (stage 68 step 7): the Workers' three cron
// triggers fired at the minutes they match, in UTC.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSchedule, cronsDue } from "../src/node/crons.ts";

describe("the crons due at a minute", () => {
  it("are the minute tick always, the ten-minute one on the tens and maintenance at 03:17 UTC", () => {
    expect(cronsDue(new Date("2026-12-15T10:01:00Z"))).toEqual(["* * * * *"]);
    expect(cronsDue(new Date("2026-12-15T10:20:00Z"))).toEqual(["* * * * *", "*/10 * * * *"]);
    expect(cronsDue(new Date("2026-12-15T03:17:00Z"))).toEqual(["* * * * *", "17 3 * * *"]);
  });
});

describe("the clock", () => {
  beforeEach(() => vi.useFakeTimers({ now: new Date("2026-12-15T10:09:30Z") }));
  afterEach(() => vi.useRealTimers());

  it("fires at the start of each minute until stopped, and one failing run stops nothing", async () => {
    const fired: string[] = [];
    const schedule = createSchedule({
      run: async (cron, at) => {
        fired.push(`${at.toISOString().slice(11, 16)}|${cron}`);
        if (cron === "*/10 * * * *") throw new Error("failed");
      },
      log: () => {},
    });
    schedule.start();
    await vi.advanceTimersByTimeAsync(29_000);
    expect(fired).toEqual([]);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(fired).toEqual(["10:10|* * * * *", "10:10|*/10 * * * *"]);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(fired.at(-1)).toBe("10:11|* * * * *");
    schedule.stop();
    await vi.advanceTimersByTimeAsync(180_000);
    expect(fired).toHaveLength(3);
  });
});

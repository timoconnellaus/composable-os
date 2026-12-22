// Bugs found by the December 2026 review of this pack, each with the test that failed first.
import { createTestHost } from "@composable-os/sdk/testing";
import { describe, expect, it } from "vitest";
import {
  AWAKE_MS,
  asleepAt,
  computeTimer,
  hostClock,
  inQuietHours,
  setTimer,
  TIMER_DEFAULTS,
  timerPause,
  timerStart,
} from "../client/index.ts";
import signage from "../index.ts";

describe("a key wakes a screen in its quiet hours, whatever the TV's clock says", () => {
  const idle = { from: "21:00", until: "06:00" };
  // 10 PM in Sydney, by the host.
  const hostNow = Date.parse("2026-12-09T11:00:00.000Z");

  it("a TV whose clock is 15 minutes slow wakes on a press", () => {
    const tvNow = hostNow - 15 * 60_000;
    const quiet = inQuietHours(idle, hostNow, "Australia/Sydney");
    expect(quiet).toBe(true);
    // The key was pressed a second ago, by the TV's clock.
    const lastKeyAt = tvNow - 1_000;
    expect(asleepAt(quiet, lastKeyAt, tvNow)).toBe(false);
    // What the page did before: the press against the host's time, so it never woke.
    expect(hostNow - lastKeyAt > AWAKE_MS).toBe(true);
  });

  it("a TV whose clock is 15 minutes fast still sleeps ten minutes after the last press", () => {
    const tvNow = hostNow + 15 * 60_000;
    const lastKeyAt = tvNow - AWAKE_MS - 1_000;
    expect(asleepAt(true, lastKeyAt, tvNow)).toBe(true);
    expect(hostNow - lastKeyAt > AWAKE_MS).toBe(false);
  });

  it("outside its quiet hours it is never asleep", () => {
    expect(asleepAt(false, 0, hostNow)).toBe(false);
  });
});

describe("a timer run from the staff screen is timed by the host, as a screen's is", () => {
  const iso = (ms: number) => new Date(ms).toISOString();
  const hostNow = Date.parse("2026-12-09T09:00:00.000Z");
  const set = setTimer({ ...TIMER_DEFAULTS, mode: "countdown", countdownSeconds: 60 });

  it("started from a computer 30 seconds fast, it starts at its 3-2-1 on the screen", () => {
    const computer = hostNow + 30_000;
    // The computer's own clock, as the staff screen stamped it before: half a minute in already.
    expect(computeTimer(timerStart(set, iso(computer)), hostNow).status).toBe("leadin");
    expect(computeTimer(timerStart(set, iso(computer)), hostNow + 30_000).status).toBe("leadin");
    // The host's time, from its last answer two seconds ago.
    const clock = hostClock(iso(hostNow - 2_000), computer - 2_000);
    const started = timerStart(set, iso(clock(computer)));
    expect(started.startedAt).toBe(iso(hostNow));
    const view = computeTimer(started, hostNow + 1_000);
    expect(view.status).toBe("leadin");
    expect(view.displaySeconds).toBe(2);
  });

  it("paused from a computer 30 seconds slow, it stops where the screen had it", () => {
    const started = timerStart(set, iso(hostNow));
    const at = hostNow + 20_000; // 17 seconds into the minute, after the 3-2-1
    const computer = at - 30_000;
    // By the computer's own clock the pause falls before the start: the screen jumps back.
    expect(computeTimer(timerPause(started, iso(computer)), at).displaySeconds).not.toBe(43);
    const clock = hostClock(iso(at - 5_000), computer - 5_000);
    const paused = timerPause(started, iso(clock(computer)));
    expect(paused.pausedAt).toBe(iso(at));
    expect(computeTimer(paused, at + 60_000)).toMatchObject({
      status: "paused",
      displaySeconds: 43,
    });
  });

  it("a host that gives no time leaves the computer's clock as it is", () => {
    expect(hostClock(undefined, 5)(1_000)).toBe(1_000);
    expect(hostClock("not a time", 5)(1_000)).toBe(1_000);
  });
});

describe("a slide's days are days it can show on", () => {
  const slide = { title: "Open day", html: "<h1>Open day</h1>", enabled: true };
  const refusal = (run: Promise<unknown>) =>
    run.then(
      () => null,
      (error: { message?: string; details?: { rule?: string } }) => error,
    );

  it("refuses a day that is not on the calendar", async () => {
    const h = createTestHost(signage);
    expect(await refusal(h.runTool("slideCreate", { ...slide, startsOn: "2026-13-45" }))).not.toBe(
      null,
    );
    expect(await refusal(h.runTool("slideCreate", { ...slide, endsOn: "2027-02-30" }))).not.toBe(
      null,
    );
    expect(await refusal(h.runTool("slideCreate", { ...slide, endsOn: "2028-02-29" }))).toBe(null);
  });

  it("refuses a last day before the first, when added and when changed", async () => {
    const h = createTestHost(signage);
    const backwards = await refusal(
      h.runTool("slideCreate", { ...slide, startsOn: "2026-12-24", endsOn: "2026-12-20" }),
    );
    expect(backwards?.message).toContain("last day is before its first day");
    const made = await h.runTool<{ id: string }>("slideCreate", {
      ...slide,
      startsOn: "2026-12-24",
      endsOn: "2026-12-26",
    });
    // Only the last day is given: it is held against the first day the slide has.
    expect(await refusal(h.runTool("slideUpdate", { id: made.id, endsOn: "2026-12-23" }))).not.toBe(
      null,
    );
    expect(await refusal(h.runTool("slideUpdate", { id: made.id, endsOn: "2026-12-24" }))).toBe(
      null,
    );
    // Taking the last day off leaves nothing to compare.
    expect(
      await refusal(
        h.runTool("slideUpdate", { id: made.id, startsOn: "2027-01-05", endsOn: null }),
      ),
    ).toBe(null);
  });
});

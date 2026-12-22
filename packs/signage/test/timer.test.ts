// The timer as a coach meets it (stage 83 step 5): each kind counted from its arguments against
// the clock, pauses, what a finished timer does, the bounds a length is kept in, and the words on
// the clock. Pure functions of (arguments, now): no host, no DOM.
import { createTestHost } from "@composable-os/sdk/testing";
import { describe, expect, it } from "vitest";
import {
  computeTimer,
  configOf,
  DONE_SHOWS_MS,
  durationStep,
  elapsedMs,
  finishedAt,
  formatDuration,
  formatShort,
  QUICK_TIMERS,
  quickConfig,
  setTimer,
  setupRowValue,
  setupSummary,
  stepSetup,
  TIMER_DEFAULTS,
  TIMER_LIMITS,
  type TimerArgs,
  type TimerConfig,
  timerBusy,
  timerOnShow,
  timerPause,
  timerReset,
  timerResume,
  timerStart,
  timerStop,
  timerTitle,
  timerToggle,
  totalMs,
} from "../client/index.ts";
import signage from "../index.ts";

const T0 = Date.parse("2026-12-09T09:00:00.000Z");
const at = (seconds: number) => T0 + seconds * 1000;
const iso = (seconds: number) => new Date(at(seconds)).toISOString();
const config = (over: Partial<TimerConfig>): TimerConfig => ({ ...TIMER_DEFAULTS, ...over });
/** A timer started at T0. */
const started = (over: Partial<TimerConfig>): TimerArgs =>
  timerStart(setTimer(config(over)), iso(0));

describe("a countdown", () => {
  const args = started({ mode: "countdown", countdownSeconds: 60, leadInSeconds: 3 });

  it("counts 3-2-1, then down from its length to nothing", () => {
    expect(computeTimer(args, at(0))).toMatchObject({ status: "leadin", displaySeconds: 3 });
    expect(computeTimer(args, at(2.5))).toMatchObject({ status: "leadin", displaySeconds: 1 });
    expect(computeTimer(args, at(3))).toMatchObject({
      status: "running",
      phase: "count",
      displaySeconds: 60,
      remainingSeconds: 60,
      progress: 0,
      round: 0,
      rounds: 0,
    });
    // A second shows until it has wholly gone: 29.5 left reads 30.
    expect(computeTimer(args, at(33.5))).toMatchObject({
      displaySeconds: 30,
      remainingSeconds: 30,
    });
    expect(computeTimer(args, at(62.999))).toMatchObject({ status: "running", displaySeconds: 1 });
    expect(computeTimer(args, at(63))).toMatchObject({
      status: "finished",
      phase: "done",
      displaySeconds: 0,
      remainingSeconds: 0,
      progress: 1,
      next: null,
    });
  });

  it("starts at once with no 3-2-1", () => {
    const now = started({ mode: "countdown", countdownSeconds: 30, leadInSeconds: 0 });
    expect(computeTimer(now, at(0))).toMatchObject({ status: "running", displaySeconds: 30 });
    expect(computeTimer(now, at(30)).status).toBe("finished");
  });

  it("waits, showing its length, until it is started", () => {
    const set = setTimer(config({ mode: "countdown", countdownSeconds: 300 }));
    expect(computeTimer(set, at(9999))).toMatchObject({
      status: "ready",
      displaySeconds: 300,
      progress: 0,
    });
    expect(elapsedMs(set, at(9999))).toBe(0);
  });
});

describe("a stopwatch", () => {
  it("counts up to its cap and stops there, showing the cap", () => {
    const args = started({ mode: "stopwatch", capSeconds: 600, leadInSeconds: 0 });
    expect(computeTimer(args, at(10.4))).toMatchObject({
      status: "running",
      displaySeconds: 10,
      remainingSeconds: 590,
      next: { phase: "done" },
    });
    expect(computeTimer(args, at(600))).toMatchObject({ status: "finished", displaySeconds: 600 });
    expect(computeTimer(args, at(5000))).toMatchObject({ status: "finished", displaySeconds: 600 });
  });

  it("with no cap never finishes, so it is never shown as done", () => {
    const args = started({ mode: "stopwatch", capSeconds: 0, leadInSeconds: 0 });
    const day = 24 * 3600;
    expect(computeTimer(args, at(day))).toMatchObject({
      status: "running",
      displaySeconds: day,
      remainingSeconds: null,
      next: null,
    });
    expect(totalMs(configOf(args))).toBe(Number.POSITIVE_INFINITY);
    expect(finishedAt(args, at(day))).toBeNull();
    expect(timerBusy(args, at(day))).toBe(true);
  });
});

describe("work and rest rounds", () => {
  it("has no rest after the last round", () => {
    const args = started({ workSeconds: 20, restSeconds: 10, rounds: 2, leadInSeconds: 0 });
    expect(totalMs(configOf(args))).toBe(50_000);
    expect(computeTimer(args, at(19.5))).toMatchObject({
      phase: "work",
      round: 1,
      rounds: 2,
      displaySeconds: 1,
      next: { phase: "rest", seconds: 10, round: 1 },
    });
    expect(computeTimer(args, at(25))).toMatchObject({
      phase: "rest",
      round: 1,
      displaySeconds: 5,
      progress: 0.5,
      next: { phase: "work", seconds: 20, round: 2 },
    });
    expect(computeTimer(args, at(30))).toMatchObject({
      phase: "work",
      round: 2,
      displaySeconds: 20,
      next: { phase: "done", round: 2 },
    });
    expect(computeTimer(args, at(49.9))).toMatchObject({ status: "running", phase: "work" });
    expect(computeTimer(args, at(50))).toMatchObject({ status: "finished", round: 2, rounds: 2 });
  });

  it("with no rest goes round to round (every minute on the minute)", () => {
    const args = started({ workSeconds: 60, restSeconds: 0, rounds: 3, leadInSeconds: 0 });
    expect(computeTimer(args, at(59.5))).toMatchObject({
      phase: "work",
      round: 1,
      next: { phase: "work", seconds: 60, round: 2 },
    });
    expect(computeTimer(args, at(60))).toMatchObject({
      phase: "work",
      round: 2,
      displaySeconds: 60,
    });
    expect(computeTimer(args, at(179))).toMatchObject({ round: 3, next: { phase: "done" } });
    expect(computeTimer(args, at(180)).status).toBe("finished");
  });

  it("gives every phase its own number, so each one beeps once", () => {
    const args = started({ workSeconds: 20, restSeconds: 10, rounds: 3, leadInSeconds: 3 });
    const seen: number[] = [];
    for (let s = 0; s <= 90; s += 0.5) {
      const index = computeTimer(args, at(s)).phaseIndex;
      if (seen.at(-1) !== index) seen.push(index);
    }
    // 3-2-1, work, rest, work, rest, work, done.
    expect(seen).toEqual([-1, 0, 1, 2, 3, 4, 9999]);
  });

  it("names the first round before it starts", () => {
    const set = setTimer(config({ workSeconds: 40, restSeconds: 20, rounds: 8 }));
    expect(computeTimer(set, at(0))).toMatchObject({
      status: "ready",
      phase: "work",
      round: 1,
      rounds: 8,
      displaySeconds: 40,
      next: { phase: "rest", seconds: 20, round: 1 },
    });
  });
});

describe("pausing", () => {
  const args = started({ mode: "countdown", countdownSeconds: 60, leadInSeconds: 3 });

  it("holds the clock where it was, however long it waits", () => {
    const paused = timerPause(args, iso(13));
    for (const later of [13, 14, 600, 86_400]) {
      expect(computeTimer(paused, at(later)), String(later)).toMatchObject({
        status: "paused",
        displaySeconds: 50,
      });
    }
    expect(timerBusy(paused, at(86_400))).toBe(true);
  });

  it("adds each pause up, and finishes that much later", () => {
    const once = timerResume(timerPause(args, iso(13)), iso(23));
    expect(once).toMatchObject({ pausedMs: 10_000 });
    expect(once.pausedAt).toBeUndefined();
    const twice = timerResume(timerPause(once, iso(33)), iso(63));
    expect(twice.pausedMs).toBe(40_000);
    // 3 of lead-in and 60 of clock, with 40 paused: done 103 seconds after it started.
    expect(computeTimer(twice, at(102.9)).status).toBe("running");
    expect(computeTimer(twice, at(103)).status).toBe("finished");
    expect(finishedAt(twice, at(200))).toBe(at(103));
  });

  it("can pause the 3-2-1", () => {
    const paused = timerPause(args, iso(1));
    expect(computeTimer(paused, at(500))).toMatchObject({
      status: "paused",
      phase: "leadin",
      displaySeconds: 2,
    });
    const going = timerResume(paused, iso(500));
    expect(computeTimer(going, at(502)).status).toBe("running");
  });

  it("leaves a timer that is not running as it is", () => {
    const set = setTimer(config({ mode: "countdown" }));
    expect(timerPause(set, iso(5))).toBe(set);
    expect(timerResume(set, iso(5))).toBe(set);
    expect(timerResume(args, iso(5))).toBe(args);
    const paused = timerPause(args, iso(13));
    expect(timerPause(paused, iso(20))).toBe(paused);
    // Finished: nothing to pause.
    expect(timerPause(args, iso(500))).toBe(args);
  });
});

describe("OK on the clock", () => {
  const args = started({ mode: "countdown", countdownSeconds: 60, leadInSeconds: 3 });

  it("pauses a running timer, carries on a paused one, and starts a set one", () => {
    const paused = timerToggle(args, iso(10));
    expect(paused.pausedAt).toBe(iso(10));
    const going = timerToggle(paused, iso(15));
    expect(going.pausedAt).toBeUndefined();
    expect(going.pausedMs).toBe(5000);
    const set = setTimer(config({ mode: "countdown", countdownSeconds: 60 }));
    expect(timerToggle(set, iso(0)).startedAt).toBe(iso(0));
  });

  it("starts a finished timer again from the beginning, forgetting its pauses", () => {
    const paused = timerResume(timerPause(args, iso(10)), iso(20));
    const again = timerToggle(paused, iso(500));
    expect(again).toEqual({
      mode: "countdown",
      countdownSeconds: 60,
      leadInSeconds: 3,
      startedAt: iso(500),
    });
    expect(computeTimer(again, at(503))).toMatchObject({ status: "running", displaySeconds: 60 });
  });
});

describe("reset and stop", () => {
  const args = timerPause(
    started({ workSeconds: 30, restSeconds: 30, rounds: 10, label: "Circuit" }),
    iso(40),
  );

  it("reset goes back to the start on its clock, with its lengths and name", () => {
    expect(timerReset(args)).toEqual({
      mode: "intervals",
      label: "Circuit",
      leadInSeconds: 3,
      workSeconds: 30,
      restSeconds: 30,
      rounds: 10,
    });
  });

  it("stop goes back to its settings", () => {
    expect(timerStop(args)).toEqual({ ...timerReset(args), setup: true });
    expect(computeTimer(timerStop(args), at(999)).status).toBe("ready");
  });

  it("a set timer carries only what its kind uses", () => {
    expect(setTimer(config({ mode: "countdown", countdownSeconds: 90 }))).toEqual({
      mode: "countdown",
      leadInSeconds: 3,
      countdownSeconds: 90,
    });
    expect(setTimer(config({ mode: "stopwatch", capSeconds: 600 }))).toEqual({
      mode: "stopwatch",
      leadInSeconds: 3,
      capSeconds: 600,
    });
  });
});

describe("a finished timer", () => {
  const args = started({ mode: "countdown", countdownSeconds: 60, leadInSeconds: 3 });

  it("stays up as done for ten minutes, then is put away", () => {
    expect(finishedAt(args, at(62))).toBeNull();
    expect(finishedAt(args, at(63))).toBe(at(63));
    expect(timerBusy(args, at(63))).toBe(false);
    expect(timerOnShow(args, at(63))).toBe(true);
    expect(timerOnShow(args, at(63) + DONE_SHOWS_MS - 1)).toBe(true);
    expect(timerOnShow(args, at(63) + DONE_SHOWS_MS)).toBe(false);
  });

  it("is not on show when there is none, or one only set", () => {
    expect(timerOnShow(null, at(0))).toBe(false);
    expect(timerOnShow(setTimer(TIMER_DEFAULTS), at(0))).toBe(false);
    expect(timerOnShow(setTimer(TIMER_DEFAULTS, true), at(0))).toBe(false);
  });
});

describe("a timer's lengths", () => {
  it("are kept in bounds, whatever arguments arrive", () => {
    expect(
      configOf({
        mode: "intervals",
        countdownSeconds: 99_999,
        workSeconds: 1,
        restSeconds: -5,
        rounds: 0,
        leadInSeconds: 60,
        capSeconds: 1e9,
      }),
    ).toEqual({
      mode: "intervals",
      label: "",
      countdownSeconds: TIMER_LIMITS.countdownSeconds.max,
      workSeconds: TIMER_LIMITS.workSeconds.min,
      restSeconds: 0,
      rounds: 1,
      leadInSeconds: 10,
      capSeconds: TIMER_LIMITS.capSeconds.max,
    });
  });

  it("fall back to a timer's defaults for what is missing or not a number", () => {
    expect(configOf({})).toEqual(TIMER_DEFAULTS);
    expect(
      configOf({ workSeconds: Number.NaN, rounds: "8" as never, restSeconds: null as never }),
    ).toEqual(TIMER_DEFAULTS);
    expect(configOf({ workSeconds: 40.6 }).workSeconds).toBe(41);
  });

  it("never step out of bounds from the remote", () => {
    const low = config({ mode: "countdown", countdownSeconds: 5, workSeconds: 5, restSeconds: 0 });
    expect(stepSetup(low, "countdownSeconds", -1).countdownSeconds).toBe(5);
    expect(stepSetup(low, "workSeconds", -1).workSeconds).toBe(5);
    expect(stepSetup(low, "restSeconds", -1).restSeconds).toBe(0);
    expect(stepSetup(config({ rounds: 1 }), "rounds", -1).rounds).toBe(1);
    expect(stepSetup(config({ capSeconds: 0 }), "capSeconds", -1).capSeconds).toBe(0);
    const high = config({ countdownSeconds: 5940, workSeconds: 1800, restSeconds: 1800 });
    expect(stepSetup(high, "countdownSeconds", 1, true).countdownSeconds).toBe(5940);
    expect(stepSetup(high, "workSeconds", 1).workSeconds).toBe(1800);
    expect(stepSetup(high, "restSeconds", 1).restSeconds).toBe(1800);
    expect(stepSetup(config({ rounds: 99 }), "rounds", 1).rounds).toBe(99);
    expect(stepSetup(config({ capSeconds: 5940 }), "capSeconds", 1).capSeconds).toBe(5940);
  });

  it("step finer when short and coarser when long, landing on round numbers", () => {
    expect(durationStep(40, 1)).toBe(5);
    expect(durationStep(60, 1)).toBe(15);
    expect(durationStep(60, -1)).toBe(5);
    expect(durationStep(300, 1)).toBe(30);
    expect(durationStep(300, -1)).toBe(15);
    expect(durationStep(600, 1)).toBe(60);
    expect(durationStep(600, -1)).toBe(30);
    // From a length off the grid, the next step lands on it.
    const odd = config({ mode: "countdown", countdownSeconds: 62 });
    expect(stepSetup(odd, "countdownSeconds", 1).countdownSeconds).toBe(75);
    expect(stepSetup(odd, "countdownSeconds", -1).countdownSeconds).toBe(60);
    // Up and back down returns to where it was.
    const five = config({ mode: "countdown", countdownSeconds: 300 });
    const up = stepSetup(five, "countdownSeconds", 1);
    expect(up.countdownSeconds).toBe(330);
    expect(stepSetup(up, "countdownSeconds", -1).countdownSeconds).toBe(300);
  });

  it("drop a timer's name once its settings are changed by hand", () => {
    const tabata = quickConfig(0);
    expect(tabata.label).toBe("Tabata");
    expect(stepSetup(tabata, "rounds", 1)).toMatchObject({ label: "", rounds: 9 });
    expect(stepSetup(tabata, "mode", 1)).toMatchObject({ label: "", mode: "countdown" });
    // The sound is the screen's, not the timer's.
    expect(stepSetup(tabata, "sound", 1)).toBe(tabata);
  });
});

describe("the quick timers", () => {
  it("each start as the timer their name says", () => {
    const totals = QUICK_TIMERS.map((_q, i) => totalMs(quickConfig(i)) / 1000);
    // Tabata 20/10 × 8, 40/20 × 8, EMOM 10 min, Rest 1:00, Rest 2:00, Countdown 5:00, Stopwatch.
    expect(totals).toEqual([230, 460, 600, 60, 120, 300, Number.POSITIVE_INFINITY]);
    expect(QUICK_TIMERS.map((_q, i) => timerTitle(quickConfig(i)))).toEqual([
      "Tabata",
      "40 / 20 × 8",
      "EMOM",
      "Rest",
      "Rest",
      "Countdown",
      "Stopwatch",
    ]);
  });

  it("keep to the list when asked for one that is not there", () => {
    expect(quickConfig(-3)).toEqual(quickConfig(0));
    expect(quickConfig(99)).toEqual(quickConfig(QUICK_TIMERS.length - 1));
    expect(quickConfig(Number.NaN)).toEqual(quickConfig(0));
  });
});

describe("the words on the clock", () => {
  it("writes a length as a clock does", () => {
    expect(formatDuration(245)).toBe("4:05");
    expect(formatDuration(40)).toBe("0:40");
    expect(formatDuration(0)).toBe("0:00");
    expect(formatDuration(3723)).toBe("1:02:03");
    expect(formatDuration(5940)).toBe("1:39:00");
    expect(formatDuration(59.9)).toBe("0:59");
    expect(formatDuration(-5)).toBe("0:00");
  });

  it("writes a short length for a label", () => {
    expect(formatShort(40)).toBe("40s");
    expect(formatShort(60)).toBe("1 min");
    expect(formatShort(600)).toBe("10 min");
    expect(formatShort(90)).toBe("1:30");
  });

  it("names a timer by its label, else by its rounds, else by its kind", () => {
    expect(timerTitle(config({ label: "Warm-up" }))).toBe("Warm-up");
    expect(timerTitle(config({ workSeconds: 40, restSeconds: 20, rounds: 8 }))).toBe("40 / 20 × 8");
    expect(timerTitle(config({ workSeconds: 60, restSeconds: 0, rounds: 10 }))).toBe("1:00 × 10");
    expect(timerTitle(config({ workSeconds: 90, restSeconds: 30, rounds: 4 }))).toBe("90 / 30 × 4");
    expect(timerTitle(config({ workSeconds: 120, restSeconds: 60, rounds: 5 }))).toBe(
      "2:00 / 1:00 × 5",
    );
    expect(timerTitle(config({ mode: "countdown" }))).toBe("Countdown");
    expect(timerTitle(config({ mode: "stopwatch" }))).toBe("Stopwatch");
  });

  it("sums a timer up before it starts", () => {
    expect(setupSummary(config({ workSeconds: 60, restSeconds: 0, rounds: 10 }))).toEqual({
      label: "Total",
      value: "10:00",
      line: "10 rounds: 1 min work, no rest",
    });
    expect(setupSummary(config({ workSeconds: 20, restSeconds: 10, rounds: 8 }))).toEqual({
      label: "Total",
      value: "3:50",
      line: "8 rounds: 20s work, 10s rest",
    });
    expect(setupSummary(config({ mode: "countdown", countdownSeconds: 720 }))).toEqual({
      label: "Total",
      value: "12:00",
      line: "Counts down from 12:00",
    });
    expect(setupSummary(config({ mode: "stopwatch", capSeconds: 900 }))).toMatchObject({
      label: "Counts up",
      value: "15:00",
      line: "Stops at 15:00",
    });
    expect(setupSummary(config({ mode: "stopwatch", capSeconds: 0 })).label).toBe("Counts up");
  });

  it("shows each setting's value, None for no rest or cap, and Custom off a preset", () => {
    const c = config({ workSeconds: 40, restSeconds: 0, rounds: 7, capSeconds: 0 });
    expect(setupRowValue("mode", c, false)).toBe("Intervals");
    expect(setupRowValue("preset", c, false)).toBe("Custom");
    expect(setupRowValue("workSeconds", c, false)).toBe("0:40");
    expect(setupRowValue("restSeconds", c, false)).toBe("None");
    expect(setupRowValue("capSeconds", c, false)).toBe("None");
    expect(setupRowValue("rounds", c, false)).toBe("7");
    expect(setupRowValue("sound", c, false)).toBe("On");
    expect(setupRowValue("sound", c, true)).toBe("Off");
    expect(
      setupRowValue("preset", config({ workSeconds: 20, restSeconds: 10, rounds: 8 }), false),
    ).toBe("Tabata");
  });
});

describe("the timer and the message a screen is given", () => {
  const screen = { caller: { kind: "device", deviceId: "dev_1", name: "Front TV" } as never };
  const h = createTestHost(signage);
  const refused = (tool: string, input: unknown) =>
    expect(h.runTool(tool, input, screen), JSON.stringify(input)).rejects.toMatchObject({
      code: "invalid_input",
    });

  it("refuses a timer with a length out of bounds or a start that is not an instant", async () => {
    await refused("timerView", { mode: "countdown", countdownSeconds: 4 });
    await refused("timerView", { mode: "countdown", countdownSeconds: 5941 });
    await refused("timerView", { mode: "intervals", workSeconds: 1801 });
    await refused("timerView", { mode: "intervals", rounds: 100 });
    await refused("timerView", { mode: "intervals", rounds: 2.5 });
    await refused("timerView", { mode: "intervals", leadInSeconds: 11 });
    await refused("timerView", { mode: "laps" });
    await refused("timerView", {});
    await refused("timerView", { mode: "countdown", startedAt: "2026-12-09T20:00:00+11:00" });
    await refused("timerView", { mode: "countdown", startedAt: "today" });
    await refused("timerView", { mode: "countdown", pausedMs: -1 });
    await refused("timerView", { mode: "countdown", label: "x".repeat(41) });
  });

  it("takes every timer the screen itself can make", async () => {
    for (let i = 0; i < QUICK_TIMERS.length; i++) {
      const set = setTimer(quickConfig(i));
      const going = timerStart(set, iso(0));
      const paused = timerPause(going, iso(5));
      const again = timerResume(paused, iso(9));
      for (const args of [set, timerStop(set), going, paused, again]) {
        expect(await h.runTool("timerView", args, screen), QUICK_TIMERS[i]?.name).toEqual(args);
      }
    }
  });

  it("trims a message, and refuses one too long for the wall", async () => {
    expect(
      await h.runTool(
        "messageView",
        { headline: "  Showers closed  ", sub: " Back at 3 " },
        screen,
      ),
    ).toEqual({ headline: "Showers closed", sub: "Back at 3" });
    expect(await h.runTool("messageView", {}, screen)).toEqual({ headline: null, sub: null });
    await refused("messageView", { headline: "x".repeat(81) });
    await refused("messageView", { headline: "ok", sub: "x".repeat(161) });
    await refused("messageView", { headline: "   " });
  });
});

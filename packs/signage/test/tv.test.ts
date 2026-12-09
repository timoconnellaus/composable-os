// The TV's remote (stage 83 step 5): the first gym's TV's keys, ported. Pure: no host, no DOM.
import { describe, expect, it } from "vitest";
import {
  beepFor,
  computeTimer,
  presetIndex,
  QUICK_TIMERS,
  setTimer,
  setupRows,
  setupSummary,
  stepSetup,
  TIMER_DEFAULTS,
  TIMER_PRESETS,
  TIMER_VIEW,
  type TimerArgs,
  TV_UI,
  type TvState,
  type TvStep,
  timerMenuRows,
  timerOnShow,
  timerStart,
  timerTitle,
  tvKey,
} from "../client/index.ts";

const T0 = Date.parse("2026-12-09T09:00:00.000Z");
const iso = (ms: number) => new Date(ms).toISOString();
const ctx = (at = T0, extra: Record<string, unknown> = {}) => ({
  now: at,
  nowIso: iso(at),
  ...extra,
});

const TILES = [
  TIMER_VIEW,
  "bookings.classes",
  "programs.class",
  "signage.message",
  "signage.slides",
];
function tv(over: Partial<TvState> = {}): TvState {
  return {
    showing: { view: "signage.home", args: {} },
    over: null,
    ui: { ...TV_UI },
    muted: false,
    tiles: TILES,
    timer: {},
    ...over,
  };
}
/** The state after a step, as the TV's page applies one. */
function apply(s: TvState, step: TvStep | null): TvState {
  if (!step) return s;
  return {
    ...s,
    ...(step.showing ? { showing: step.showing } : {}),
    ...(step.over !== undefined ? { over: step.over } : {}),
    ...(step.muted !== undefined ? { muted: step.muted } : {}),
    ui: { ...s.ui, ...step.ui },
  };
}
const running = (config: Partial<TimerArgs>, at = T0): TimerArgs =>
  timerStart(setTimer({ ...TIMER_DEFAULTS, ...config } as never), iso(at));

describe("the timer's settings, as the gym's TV had them", () => {
  it("names its presets and timers as the gym's did", () => {
    expect(TIMER_PRESETS.intervals.map((p) => p.name)).toEqual([
      "Tabata",
      "40 / 20",
      "30 / 30",
      "45 / 15",
      "EMOM 10",
    ]);
    expect(TIMER_PRESETS.countdown.map((p) => p.name)).toEqual([
      "1 min",
      "3 min",
      "5 min",
      "10 min",
      "12 min",
      "20 min",
    ]);
    expect(TIMER_PRESETS.stopwatch.map((p) => p.name)).toEqual([
      "No cap",
      "10 min cap",
      "15 min cap",
      "20 min cap",
    ]);
    expect(QUICK_TIMERS.map((q) => q.name)).toEqual([
      "Tabata 20/10 × 8",
      "40/20 × 8",
      "EMOM 10 min",
      "Rest 1:00",
      "Rest 2:00",
      "Countdown 5:00",
      "Stopwatch",
    ]);
    expect(timerTitle({ ...TIMER_DEFAULTS })).toBe("40 / 20 × 8");
    expect(timerTitle({ ...TIMER_DEFAULTS, workSeconds: 90, restSeconds: 120, rounds: 3 })).toBe(
      "90 / 2:00 × 3",
    );
    expect(timerTitle({ ...TIMER_DEFAULTS, workSeconds: 60, restSeconds: 0, rounds: 10 })).toBe(
      "1:00 × 10",
    );
  });

  it("steps its rows with left and right, the way the setup screen did", () => {
    const c = { ...TIMER_DEFAULTS };
    expect(setupRows(c.mode)).toEqual([
      "mode",
      "preset",
      "workSeconds",
      "restSeconds",
      "rounds",
      "sound",
    ]);
    expect(presetIndex(c)).toBe(1);
    expect(presetIndex(stepSetup(c, "preset", 1))).toBe(2);
    expect(presetIndex(stepSetup(c, "preset", -1))).toBe(0);
    expect(stepSetup(c, "mode", 1).mode).toBe("countdown");
    expect(stepSetup(c, "workSeconds", 1).workSeconds).toBe(45);
    expect(stepSetup({ ...c, workSeconds: 90 }, "workSeconds", 1).workSeconds).toBe(105);
    expect(stepSetup({ ...c, workSeconds: 90 }, "workSeconds", 1, true).workSeconds).toBe(120);
    expect(stepSetup(c, "rounds", -1).rounds).toBe(7);
    expect(setupSummary(c)).toEqual({
      label: "Total",
      value: "7:40",
      line: "8 rounds: 40s work, 20s rest",
    });
    expect(setupSummary({ ...c, mode: "stopwatch" }).value).toBe("0:00 ▲");
  });
});

describe("the remote", () => {
  it("chooses a home tile with left and right, and Back on home does nothing", () => {
    let s = tv();
    s = apply(s, tvKey(s, "right", ctx()));
    s = apply(s, tvKey(s, "right", ctx()));
    expect(s.ui.homeIndex).toBe(2);
    expect(tvKey(s, "ok", ctx())).toEqual({ open: "programs.class" });
    expect(tvKey(s, "back", ctx())).toBeNull();
    s = apply(s, tvKey(s, "left", ctx()));
    s = apply(s, tvKey(s, "left", ctx()));
    s = apply(s, tvKey(s, "left", ctx()));
    expect(s.ui.homeIndex).toBe(0);
  });

  it("opens the timer's setup with the settings it last had, and starts it with OK", () => {
    let s = tv({ timer: { mode: "countdown", countdownSeconds: 600 } });
    s = apply(s, tvKey(s, "ok", ctx()));
    expect(s.showing).toEqual({
      view: TIMER_VIEW,
      args: { mode: "countdown", countdownSeconds: 600, leadInSeconds: 3, setup: true },
    });
    s = apply(s, tvKey(s, "down", ctx()));
    s = apply(s, tvKey(s, "right", ctx()));
    expect(s.showing?.args).toMatchObject({ countdownSeconds: 720, setup: true });
    s = apply(s, tvKey(s, "ok", ctx()));
    expect(s.showing?.args).toEqual({
      mode: "countdown",
      countdownSeconds: 720,
      leadInSeconds: 3,
      startedAt: iso(T0),
    });
  });

  it("opens the running timer from home, never a fresh setup over it", () => {
    const s = tv({
      over: { view: TIMER_VIEW, args: running({ mode: "countdown", countdownSeconds: 60 }) },
    });
    const step = tvKey(s, "ok", ctx(T0 + 5_000));
    expect(step?.over).toBeNull();
    expect(step?.showing?.args).toMatchObject({ startedAt: iso(T0) });
  });

  it("pauses with OK, and asks before a reset or a stop with Keep going chosen", () => {
    let s = tv({ showing: { view: TIMER_VIEW, args: running({}) } });
    const later = T0 + 10_000;
    s = apply(s, tvKey(s, "ok", ctx(later)));
    expect(computeTimer(s.showing?.args ?? {}, later + 5_000).status).toBe("paused");
    s = apply(s, tvKey(s, "down", ctx(later)));
    expect(s.ui.confirm).toEqual({ kind: "resetTimer", choice: 0 });
    // OK on Keep going closes it and keeps the run.
    const kept = apply(s, tvKey(s, "ok", ctx(later)));
    expect(kept.ui.confirm).toBeNull();
    expect(kept.showing?.args.startedAt).toBe(iso(T0));
    // Back asks to stop; choosing Stop goes to the setup.
    s = apply(kept, tvKey(kept, "back", ctx(later)));
    expect(s.ui.confirm?.kind).toBe("stopTimer");
    s = apply(s, tvKey(s, "right", ctx(later)));
    s = apply(s, tvKey(s, "ok", ctx(later)));
    expect(s.showing?.args).toMatchObject({ setup: true });
    expect(s.showing?.args.startedAt).toBeUndefined();
  });

  it("runs a quick timer over a class's program, and asks before replacing a running one", () => {
    let s = tv({ showing: { view: "programs.class", args: { classTypeId: "ct_1", page: 2 } } });
    // The view used left and right itself; OK it left opens the timer menu.
    expect(tvKey(s, "right", ctx(T0, { usedByView: true, strip: true }))).toBeNull();
    s = apply(s, tvKey(s, "ok", ctx(T0, { strip: true })));
    expect(s.ui.timerMenu).toBe(0);
    const rows = timerMenuRows(s, T0, iso(T0));
    expect(rows.map((r) => r.label)).toEqual([
      "Start 40 / 20 × 8",
      ...QUICK_TIMERS.map((q) => q.name),
    ]);
    s = apply(s, tvKey(s, "down", ctx()));
    s = apply(s, tvKey(s, "ok", ctx()));
    expect(s.showing).toEqual({ view: "programs.class", args: { classTypeId: "ct_1", page: 2 } });
    expect(s.over?.args).toMatchObject({
      mode: "intervals",
      label: "Tabata",
      workSeconds: 20,
      startedAt: iso(T0),
    });
    expect(s.ui.timerMenu).toBeNull();
    // Running: the menu leads with pause and reset; a quick timer asks first.
    s = apply(s, tvKey(s, "ok", ctx(T0 + 1000, { strip: true })));
    expect(
      timerMenuRows(s, T0 + 1000, iso(T0 + 1000))
        .slice(0, 2)
        .map((r) => r.label),
    ).toEqual(["Pause timer", "Reset timer"]);
    s = apply(s, { ui: { timerMenu: 5 } });
    s = apply(s, tvKey(s, "ok", ctx(T0 + 1000)));
    expect(s.ui.confirm).toEqual({ kind: "replaceTimer", choice: 0, quick: 3 });
    s = apply(s, tvKey(s, "left", ctx(T0 + 1000)));
    s = apply(s, tvKey(s, "ok", ctx(T0 + 1000)));
    expect(s.over?.args).toMatchObject({ mode: "countdown", label: "Rest", countdownSeconds: 60 });
  });

  it("puts a finished timer's done away with OK, and shows it ten minutes at most", () => {
    const args = running({ mode: "countdown", countdownSeconds: 60, leadInSeconds: 0 });
    const s = tv({
      showing: { view: "programs.class", args: {} },
      over: { view: TIMER_VIEW, args },
    });
    const done = T0 + 61_000;
    expect(timerOnShow(args, done)).toBe(true);
    expect(tvKey(s, "ok", ctx(done, { strip: true }))).toEqual({ over: null });
    expect(timerOnShow(args, T0 + 60_000 + 10 * 60_000 + 1)).toBe(false);
  });

  it("toggles the sound with up on the clock and m anywhere, saying so", () => {
    const s = tv({ showing: { view: TIMER_VIEW, args: running({}) } });
    expect(tvKey(s, "up", ctx())).toEqual({ muted: true, toast: "Sound off" });
    expect(tvKey({ ...s, muted: true }, "mute", ctx())).toEqual({
      muted: false,
      toast: "Sound on",
    });
  });

  it("goes home with Back from a message, the slides or another pack's view", () => {
    for (const view of ["signage.message", "signage.slides", "bookings.classes"]) {
      expect(tvKey(tv({ showing: { view, args: {} } }), "back", ctx())).toEqual({ home: true });
    }
    expect(tvKey(tv({ showing: { view: "signage.slides", args: {} } }), "right", ctx())).toEqual({
      slide: 1,
    });
  });
});

describe("the beeps", () => {
  const mark = (phaseIndex: number, remaining: number | null, startedAt: string | null = "a") => ({
    startedAt,
    phaseIndex,
    remaining,
  });
  it("ticks the last three seconds, beeps each phase, and never twice", () => {
    expect(beepFor(mark(0, 4), mark(0, 3), { phase: "work", status: "running" }, 9_000)).toBe(
      "tick",
    );
    expect(beepFor(mark(0, 3), mark(0, 3), { phase: "work", status: "running" }, 9_000)).toBeNull();
    expect(beepFor(mark(0, 1), mark(1, 20), { phase: "rest", status: "running" }, 9_000)).toBe(
      "rest",
    );
    expect(beepFor(mark(1, 1), mark(2, 40), { phase: "work", status: "running" }, 9_000)).toBe(
      "go",
    );
    expect(beepFor(mark(15, 1), mark(9999, 0), { phase: "done", status: "finished" }, 9_000)).toBe(
      "done",
    );
    // A run found already going (a reload) is quiet; one just started beeps.
    expect(
      beepFor(mark(0, 3, null), mark(0, 30, "b"), { phase: "work", status: "running" }, 60_000),
    ).toBeNull();
    expect(
      beepFor(mark(0, 3, null), mark(-1, 3, "b"), { phase: "leadin", status: "leadin" }, 200),
    ).toBe("tick");
  });
});

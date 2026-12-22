// The TV's remote, the parts a coach leans on mid-class (stage 83 step 5): the "are you sure?"
// dialog that keeps a running timer safe, the timer menu over another view, the setup's rows, and
// what each of Signage's own views does with a key. Pure: no host, no DOM.
import { describe, expect, it } from "vitest";
import {
  beepFor,
  computeTimer,
  confirmWords,
  HOME_VIEW,
  IDLE_VIEW,
  MESSAGE_VIEW,
  overShows,
  type RemoteAction,
  remoteKeyOf,
  SLIDES_VIEW,
  setTimer,
  setupRows,
  TIMER_DEFAULTS,
  TIMER_VIEW,
  type TimerArgs,
  TV_UI,
  type TvState,
  type TvStep,
  timerMenuRows,
  timerOf,
  timerPause,
  timerStart,
  tvKey,
} from "../client/index.ts";

const T0 = Date.parse("2026-12-09T09:00:00.000Z");
const at = (seconds: number) => T0 + seconds * 1000;
const iso = (seconds: number) => new Date(at(seconds)).toISOString();
const ctx = (seconds = 0, extra: Record<string, unknown> = {}) => ({
  now: at(seconds),
  nowIso: iso(seconds),
  ...extra,
});
const PROGRAM = "programs.class";
const TILES = [TIMER_VIEW, PROGRAM, MESSAGE_VIEW, SLIDES_VIEW];

function tv(over: Partial<TvState> = {}): TvState {
  return {
    showing: { view: HOME_VIEW, args: {} },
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
/** Press keys in turn, each at its second. */
function press(s: TvState, keys: [RemoteAction, number][], extra: Record<string, unknown> = {}) {
  return keys.reduce(
    (state, [key, second]) => apply(state, tvKey(state, key, ctx(second, extra))),
    s,
  );
}
/** The defaults' 40 / 20 × 8 with a 3-2-1, started at T0. */
const going = (): TimerArgs => timerStart(setTimer(TIMER_DEFAULTS), iso(0));
const slot = (args: TimerArgs) => ({ view: TIMER_VIEW, args: { ...args } });
const statusOf = (s: TvState, second: number) => {
  const timer = timerOf(s);
  return timer ? computeTimer(timer.args, at(second)).status : null;
};

describe("the dialog that asks before a running timer is lost", () => {
  const onClock = () => tv({ showing: slot(going()) });

  it("Back on a running clock asks, and Back again carries on as if nothing was pressed", () => {
    const asked = press(onClock(), [["back", 10]]);
    expect(asked.ui.confirm).toEqual({ kind: "stopTimer", choice: 0 });
    expect(asked.showing).toEqual(onClock().showing);
    const back = press(asked, [["back", 12]]);
    expect(back.ui.confirm).toBeNull();
    expect(back.showing).toEqual(onClock().showing);
    expect(statusOf(back, 12)).toBe("running");
  });

  it("OK without moving keeps the timer going", () => {
    const kept = press(onClock(), [
      ["back", 10],
      ["ok", 11],
    ]);
    expect(kept.ui.confirm).toBeNull();
    expect(kept.showing).toEqual(onClock().showing);
  });

  it("left or right moves between the two answers, and up and down do nothing", () => {
    const asked = press(onClock(), [["back", 10]]);
    expect(press(asked, [["right", 11]]).ui.confirm?.choice).toBe(1);
    expect(press(asked, [["left", 11]]).ui.confirm?.choice).toBe(1);
    expect(
      press(asked, [
        ["right", 11],
        ["right", 12],
      ]).ui.confirm?.choice,
    ).toBe(0);
    expect(tvKey(asked, "up", ctx(11))).toBeNull();
    expect(tvKey(asked, "down", ctx(11))).toBeNull();
  });

  it("choosing Stop goes back to the timer's settings, with the lengths it had", () => {
    const stopped = press(onClock(), [
      ["back", 10],
      ["right", 11],
      ["ok", 12],
    ]);
    expect(stopped.ui.confirm).toBeNull();
    expect(stopped.ui.setupRow).toBe(0);
    expect(stopped.showing).toEqual(slot(setTimer(TIMER_DEFAULTS, true)));
  });

  it("choosing Reset puts the clock back to its start, ready to go again", () => {
    const reset = press(onClock(), [
      ["down", 10],
      ["right", 11],
      ["ok", 12],
    ]);
    expect(reset.showing).toEqual(slot(setTimer(TIMER_DEFAULTS)));
    expect(statusOf(reset, 12)).toBe("ready");
  });

  it("asks for a paused timer too, and not for one that is set or finished", () => {
    const paused = tv({ showing: slot(timerPause(going(), iso(10))) });
    expect(press(paused, [["back", 500]]).ui.confirm).toEqual({ kind: "stopTimer", choice: 0 });
    // Finished long ago: Back goes straight to its settings.
    const done = press(onClock(), [["back", 5000]]);
    expect(done.ui.confirm).toBeNull();
    expect(done.showing?.args.setup).toBe(true);
    // Set and waiting: down has nothing to reset.
    const set = tv({ showing: slot(setTimer(TIMER_DEFAULTS)) });
    expect(tvKey(set, "down", ctx(5))).toBeNull();
    expect(press(set, [["back", 5]]).showing?.args.setup).toBe(true);
  });

  it("says which timer, and where it has got to", () => {
    const asked = press(onClock(), [["back", 8]]);
    // 3 of lead-in, then 5 of a 40-second round.
    expect(confirmWords(asked, at(8))).toEqual({
      title: "Stop the timer?",
      sub: "40 / 20 × 8 is at 0:35.",
      yes: "Stop",
    });
    expect(confirmWords(press(onClock(), [["down", 1]]), at(1))).toEqual({
      title: "Reset the timer?",
      sub: "40 / 20 × 8 is about to start.",
      yes: "Reset",
    });
    const paused = tv({ showing: slot(timerPause(going(), iso(8))) });
    expect(confirmWords(press(paused, [["back", 90]]), at(90))?.sub).toBe(
      "40 / 20 × 8 is paused at 0:35.",
    );
    expect(confirmWords(onClock(), at(8))).toBeNull();
  });
});

describe("the timer menu, over a class's program", () => {
  const program = (over: Partial<TvState> = {}) =>
    tv({ showing: { view: PROGRAM, args: { classId: "c1" } }, ...over });
  const strip = { strip: true };

  it("opens with OK, moves with up and down without running off either end, and shuts with Back", () => {
    const open = press(program(), [["ok", 0]], strip);
    expect(open.ui.timerMenu).toBe(0);
    expect(press(open, [["up", 1]], strip).ui.timerMenu).toBe(0);
    const rows = timerMenuRows(open, at(1), iso(1));
    const end = press(
      open,
      Array.from({ length: 20 }, () => ["down", 1] as [RemoteAction, number]),
      strip,
    );
    expect(end.ui.timerMenu).toBe(rows.length - 1);
    const shut = press(end, [["back", 2]], strip);
    expect(shut.ui.timerMenu).toBeNull();
    // The program never left the screen.
    expect(shut.showing).toEqual(program().showing);
    expect(shut.over).toBeNull();
  });

  it("with no timer going, offers the last one it had first, then the quick timers", () => {
    const s = program({ timer: { mode: "countdown", countdownSeconds: 120, label: "Rest" } });
    const labels = timerMenuRows(s, at(0), iso(0)).map((r) => r.label);
    expect(labels[0]).toBe("Start Rest");
    expect(labels.slice(1, 3)).toEqual(["Tabata 20/10 × 8", "40/20 × 8"]);
    const started = press(
      s,
      [
        ["ok", 0],
        ["ok", 1],
      ],
      strip,
    );
    expect(started.ui.timerMenu).toBeNull();
    expect(started.showing?.view).toBe(PROGRAM);
    expect(started.over).toMatchObject({
      view: TIMER_VIEW,
      args: { mode: "countdown", countdownSeconds: 120, startedAt: iso(1) },
    });
  });

  it("with one going, pauses and carries it on from the menu, the program still up", () => {
    const s = program({ over: slot(going()) });
    expect(
      timerMenuRows(s, at(10), iso(10))
        .map((r) => r.label)
        .slice(0, 2),
    ).toEqual(["Pause timer", "Reset timer"]);
    const paused = press(
      s,
      [
        ["ok", 9],
        ["ok", 10],
      ],
      strip,
    );
    expect(paused.ui.timerMenu).toBeNull();
    expect(statusOf(paused, 60)).toBe("paused");
    expect(timerMenuRows(paused, at(60), iso(60))[0]?.label).toBe("Resume timer");
    const resumed = press(
      paused,
      [
        ["ok", 60],
        ["ok", 61],
      ],
      strip,
    );
    expect(statusOf(resumed, 62)).toBe("running");
    expect(resumed.showing?.view).toBe(PROGRAM);
    // It lost no time to the pause: 10 seconds run before, 1 after.
    expect(computeTimer(resumed.over?.args ?? {}, at(62)).displaySeconds).toBe(32);
  });

  it("asks before a reset, then puts the timer away and leaves the program", () => {
    const s = program({ over: slot(going()) });
    const asked = press(
      s,
      [
        ["ok", 9],
        ["down", 9],
        ["ok", 10],
      ],
      strip,
    );
    expect(asked.ui).toMatchObject({ timerMenu: null, confirm: { kind: "resetTimer", choice: 0 } });
    expect(asked.over).toEqual(s.over);
    const gone = press(
      asked,
      [
        ["right", 11],
        ["ok", 12],
      ],
      strip,
    );
    expect(gone.over).toBeNull();
    expect(gone.showing?.view).toBe(PROGRAM);
  });

  it("says what a quick timer would replace, and replaces it only on a yes", () => {
    const s = program({ over: slot(going()) });
    // Rows: Pause, Reset, then the quick timers; the fourth quick one is Rest 1:00.
    const asked = press(
      s,
      [
        ["ok", 9],
        ["down", 9],
        ["down", 9],
        ["down", 9],
        ["down", 9],
        ["down", 9],
        ["ok", 10],
      ],
      strip,
    );
    expect(asked.ui.confirm).toEqual({ kind: "replaceTimer", choice: 0, quick: 3 });
    expect(confirmWords(asked, at(10))).toEqual({
      title: "Replace the timer?",
      sub: "40 / 20 × 8 is at 0:33. Start Rest 1:00 instead?",
      yes: "Replace",
    });
    expect(press(asked, [["ok", 11]], strip).over).toEqual(s.over);
    const replaced = press(
      asked,
      [
        ["left", 11],
        ["ok", 12],
      ],
      strip,
    );
    expect(replaced.over).toMatchObject({
      args: { mode: "countdown", countdownSeconds: 60, label: "Rest", startedAt: iso(12) },
    });
    expect(replaced.showing?.view).toBe(PROGRAM);
  });

  it("is the view's own to use first: a key the view used is left alone", () => {
    expect(tvKey(program(), "ok", ctx(0, { strip: true, usedByView: true }))).toBeNull();
    expect(tvKey(program(), "back", ctx(0, { usedByView: true }))).toBeNull();
    // A view with no room for the strip has no menu: OK is not the TV's.
    expect(tvKey(program(), "ok", ctx(0))).toBeNull();
    expect(tvKey(program(), "left", ctx(0, strip))).toBeNull();
  });

  it("shows the timer over the view while it runs and for ten minutes after, as a chip", () => {
    const s = program({
      over: slot(
        timerStart(
          setTimer({ ...TIMER_DEFAULTS, mode: "countdown", countdownSeconds: 60 }),
          iso(0),
        ),
      ),
    });
    expect(overShows(s, at(30))).toBe(true);
    expect(overShows(s, at(63 + 599))).toBe(true);
    expect(overShows(s, at(63 + 600))).toBe(false);
    expect(overShows(program(), at(0))).toBe(false);
    expect(timerOf(s)?.where).toBe("over");
    expect(timerOf(program())).toBeNull();
  });
});

describe("the timer's setup", () => {
  const setup = (over: Partial<TvState> = {}) =>
    tv({ showing: slot(setTimer(TIMER_DEFAULTS, true)), ...over });

  it("moves down its rows and stops at each end", () => {
    const rows = setupRows("intervals");
    expect(rows).toEqual(["mode", "preset", "workSeconds", "restSeconds", "rounds", "sound"]);
    expect(press(setup(), [["up", 0]]).ui.setupRow).toBe(0);
    const end = press(
      setup(),
      Array.from({ length: 9 }, () => ["down", 0] as [RemoteAction, number]),
    );
    expect(end.ui.setupRow).toBe(rows.length - 1);
  });

  it("changes the row it is on and stays on the setup, not started", () => {
    const more = press(setup(), [
      ["down", 0],
      ["down", 0],
      ["right", 0],
    ]);
    expect(more.showing?.args).toMatchObject({
      setup: true,
      workSeconds: 45,
      restSeconds: 20,
      rounds: 8,
    });
    expect(more.showing?.args.startedAt).toBeUndefined();
    const held = tvKey(
      press(setup(), [
        ["down", 0],
        ["down", 0],
      ]),
      "right",
      ctx(0, { repeat: true }),
    );
    expect(held?.showing?.args.workSeconds).toBe(50);
  });

  it("shows the rows of the kind it is changed to", () => {
    const countdown = press(setup(), [["right", 0]]);
    expect(countdown.showing?.args).toEqual({
      mode: "countdown",
      leadInSeconds: 3,
      setup: true,
      countdownSeconds: 300,
    });
    const stopwatch = press(countdown, [["right", 0]]);
    expect(stopwatch.showing?.args).toMatchObject({ mode: "stopwatch", capSeconds: 0 });
    expect(press(stopwatch, [["right", 0]]).showing?.args.mode).toBe("intervals");
    expect(press(setup(), [["left", 0]]).showing?.args.mode).toBe("stopwatch");
  });

  it("OK starts the timer as set, from any row but Sound", () => {
    const started = press(setup(), [
      ["down", 0],
      ["ok", 7],
    ]);
    expect(started.showing?.args).toEqual({
      mode: "intervals",
      leadInSeconds: 3,
      workSeconds: 40,
      restSeconds: 20,
      rounds: 8,
      startedAt: iso(7),
    });
    expect(statusOf(started, 7)).toBe("leadin");
  });

  it("on Sound, OK, left and right each turn the sound off or on, and start nothing", () => {
    const onSound = press(
      setup(),
      Array.from({ length: 9 }, () => ["down", 0] as [RemoteAction, number]),
    );
    for (const key of ["ok", "left", "right"] as const) {
      const off = press(onSound, [[key, 1]]);
      expect(off.muted, key).toBe(true);
      expect(off.showing, key).toEqual(onSound.showing);
      expect(press(off, [[key, 2]]).muted, key).toBe(false);
    }
  });

  it("Back leaves for home without asking: nothing is running", () => {
    expect(tvKey(setup(), "back", ctx(0))).toEqual({ home: true });
  });
});

describe("Signage's other views", () => {
  it("the slides and the quiet page: left and right step a slide, OK and Back go home", () => {
    for (const view of [SLIDES_VIEW, IDLE_VIEW]) {
      const s = tv({ showing: { view, args: {} } });
      expect(tvKey(s, "left", ctx()), view).toEqual({ slide: -1 });
      expect(tvKey(s, "right", ctx()), view).toEqual({ slide: 1 });
      expect(tvKey(s, "ok", ctx()), view).toEqual({ home: true });
      expect(tvKey(s, "back", ctx()), view).toEqual({ home: true });
      expect(tvKey(s, "up", ctx()), view).toBeNull();
    }
  });

  it("a message stays up until Back: no other key moves it", () => {
    const s = tv({ showing: { view: MESSAGE_VIEW, args: { headline: "Showers closed" } } });
    for (const key of ["up", "down", "left", "right", "ok"] as const) {
      expect(tvKey(s, key, ctx()), key).toBeNull();
    }
    expect(tvKey(s, "back", ctx())).toEqual({ home: true });
  });

  it("home: OK opens the tile in focus, and a screen with nothing to show answers no key", () => {
    expect(tvKey(tv({ ui: { ...TV_UI, homeIndex: 2 } }), "ok", ctx())).toEqual({
      open: MESSAGE_VIEW,
    });
    // A focus left past the end (a view was taken away) lands on the last tile.
    expect(tvKey(tv({ ui: { ...TV_UI, homeIndex: 99 } }), "ok", ctx())).toEqual({
      open: SLIDES_VIEW,
    });
    const empty = tv({ tiles: [] });
    for (const key of ["left", "right", "ok", "back"] as const) {
      expect(tvKey(empty, key, ctx()), key).toBeNull();
    }
    // A screen that shows nothing yet is on its home.
    expect(tvKey(tv({ showing: null }), "right", ctx())).toEqual({ ui: { homeIndex: 1 } });
  });

  it("the sound can be turned off or on wherever the screen is, even under the dialog", () => {
    const asked = press(tv({ showing: slot(going()) }), [["back", 5]]);
    expect(tvKey(asked, "mute", ctx(6))).toEqual({ muted: true, toast: "Sound off" });
    expect(
      tvKey(tv({ muted: true, showing: { view: SLIDES_VIEW, args: {} } }), "mute", ctx()),
    ).toEqual({
      muted: false,
      toast: "Sound on",
    });
  });
});

describe("a keyboard standing in for the remote", () => {
  it("reads the keys a TV sends, and leaves the rest of the keyboard alone", () => {
    expect(
      ["Select", "NumpadEnter", "GoBack", "BrowserBack", "Backspace"].map(remoteKeyOf),
    ).toEqual(["ok", "ok", "back", "back", "back"]);
    expect(["MediaPlayPause", "MediaPlay", "MediaPause", " "].map(remoteKeyOf)).toEqual([
      "play",
      "play",
      "play",
      "play",
    ]);
    expect(["m", "M"].map(remoteKeyOf)).toEqual(["mute", "mute"]);
    for (const key of ["a", "Tab", "F5", "Shift", "1", "", "enter"]) {
      expect(remoteKeyOf(key), key).toBeNull();
    }
  });
});

describe("the beeps, at the edges", () => {
  const mark = (startedAt: string | null, phaseIndex: number, remaining: number | null) => ({
    startedAt,
    phaseIndex,
    remaining,
  });
  const work = { phase: "work", status: "running" };

  it("a TV that has just loaded says nothing for a timer it finds running", () => {
    expect(beepFor(null, mark(iso(0), 0, 2), work, 30_000)).toBeNull();
    expect(beepFor(mark(null, 0, null), mark(iso(0), 0, 2), work, 30_000)).toBeNull();
  });

  it("a timer just started beeps once: a tick into its 3-2-1, or go with none", () => {
    const set = mark(null, 0, 40);
    expect(beepFor(set, mark(iso(0), -1, 3), { phase: "leadin", status: "leadin" }, 200)).toBe(
      "tick",
    );
    expect(beepFor(set, mark(iso(0), 0, 40), work, 200)).toBe("go");
  });

  it("a paused timer is silent, and so is one with no timer at all", () => {
    const paused = { phase: "work", status: "paused" };
    expect(beepFor(mark(iso(0), 0, 3), mark(iso(0), 0, 2), paused, 9000)).toBeNull();
    expect(beepFor(mark(iso(0), 0, 3), mark(null, 0, null), work, 0)).toBeNull();
  });

  it("ticks 3, 2, 1 and not 4 or 0, and sounds the end of the whole timer as done", () => {
    const tick = (from: number, to: number) =>
      beepFor(mark(iso(0), 0, from), mark(iso(0), 0, to), work, 30_000);
    expect(
      [
        [5, 4],
        [4, 3],
        [3, 2],
        [2, 1],
        [1, 0],
        [2, 2],
      ].map(([a, b]) => tick(a as number, b as number)),
    ).toEqual([null, "tick", "tick", "tick", null, null]);
    expect(
      beepFor(
        mark(iso(0), 14, 1),
        mark(iso(0), 9999, 0),
        { phase: "done", status: "finished" },
        500_000,
      ),
    ).toBe("done");
    expect(
      beepFor(
        mark(iso(0), 0, 1),
        mark(iso(0), 1, 20),
        { phase: "rest", status: "running" },
        43_000,
      ),
    ).toBe("rest");
    expect(beepFor(mark(iso(0), 1, 1), mark(iso(0), 2, 40), work, 63_000)).toBe("go");
  });
});

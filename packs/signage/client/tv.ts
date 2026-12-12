// What the TV's remote does (stage 83 step 5): the first gym's TV's keys, ported to views and their
// arguments. Pure: the TV's page holds the state, calls `tvKey` with each key, and carries out the
// step it answers (puts a view on the screen, runs a timer over it, moves the focus, says a word).
//
// The gym's TV kept one state (its screen, the timer, the focus); a screen on the platform shows a
// view with its arguments, and may run the timer over it (core's `over`, migration 1880). So:
//   - the screen's view and its arguments are what the gym called its screen and its program page;
//   - the timer is the timer view's arguments, where it shows: the screen's view (the Timer screen)
//     or running over another (the strip over a class's program, the chip over the rest);
//   - the focus (the home tile, the setup row, the timer menu, the "are you sure?" dialog) and the
//     sound are the TV's own, as the gym's were never anyone else's to change.
// A timer that is running or paused is never stopped, reset or replaced without asking first, and
// "Keep going" is the answer already chosen.
import {
  computeTimer,
  configOf,
  QUICK_TIMERS,
  quickConfig,
  setTimer,
  setupRows,
  stepSetup,
  type TimerArgs,
  timerBusy,
  timerOnShow,
  timerReset,
  timerStart,
  timerStop,
  timerTitle,
  timerToggle,
} from "./timer.ts";

export const HOME_VIEW = "signage.home";
export const TIMER_VIEW = "signage.timer";
export const MESSAGE_VIEW = "signage.message";
export const SLIDES_VIEW = "signage.slides";
export const IDLE_VIEW = "signage.idle";

export interface Slot {
  view: string;
  args: Record<string, unknown>;
}

export type ConfirmKind = "stopTimer" | "resetTimer" | "replaceTimer";
export interface Confirm {
  kind: ConfirmKind;
  /** 0 is "Keep going", chosen to begin with; 1 goes ahead. */
  choice: 0 | 1;
  /** The quick timer a replace would start. */
  quick?: number;
}

/** The TV's own focus: never anyone else's to change. */
export interface TvUi {
  homeIndex: number;
  setupRow: number;
  confirm: Confirm | null;
  /** The timer menu's row, open over a view with a strip (a class's program); null shut. */
  timerMenu: number | null;
}

export const TV_UI: TvUi = { homeIndex: 0, setupRow: 0, confirm: null, timerMenu: null };

export interface TvState {
  showing: Slot | null;
  over: Slot | null;
  ui: TvUi;
  muted: boolean;
  /** The home's tiles, in order: the views it opens. */
  tiles: readonly string[];
  /** The timer's settings as it last had them: its setup opens with them. */
  timer: Partial<TimerArgs>;
}

/** What a key does: each part only when there is one. */
export interface TvStep {
  showing?: Slot;
  over?: Slot | null;
  ui?: Partial<TvUi>;
  muted?: boolean;
  toast?: string;
  /** Open this tile's view with the arguments it opens with (the page knows them). */
  open?: string;
  /** Go home (the page knows the screen's home view, or the menu). */
  home?: true;
  /** Step the slides back or on. */
  slide?: -1 | 1;
}

export type RemoteAction = "up" | "down" | "left" | "right" | "ok" | "back" | "mute";

/** Where the timer is: the screen's view, or running over it; null when there is none. */
export function timerOf(s: Pick<TvState, "showing" | "over">): {
  where: "showing" | "over";
  args: Partial<TimerArgs>;
} | null {
  if (s.showing?.view === TIMER_VIEW) return { where: "showing", args: s.showing.args };
  if (s.over?.view === TIMER_VIEW) return { where: "over", args: s.over.args };
  return null;
}

const timerSlot = (args: TimerArgs): Slot => ({ view: TIMER_VIEW, args: { ...args } });

/** The timer put back where it is, changed. */
function timerAt(where: "showing" | "over", args: TimerArgs): TvStep {
  return where === "showing" ? { showing: timerSlot(args) } : { over: timerSlot(args) };
}

/** Whether the timer over the view shows as the chip (not the strip a view keeps room for). */
export function overShows(s: Pick<TvState, "showing" | "over">, now: number): boolean {
  return s.over?.view === TIMER_VIEW && timerOnShow(s.over.args, now);
}

/** OK on the home's Timer tile: the timer on show if there is one, never a fresh setup over it. */
export function homeTimer(s: TvState, now: number): TvStep {
  if (s.over?.view === TIMER_VIEW && timerOnShow(s.over.args, now)) {
    return { showing: timerSlot(s.over.args as TimerArgs), over: null, ui: { setupRow: 0 } };
  }
  return { showing: timerSlot(setTimer(configOf(s.timer), true)) };
}

export type TimerAction = { do: "reset" } | { do: "stop" } | { do: "quick"; index: number };

/** The step for a timer action: the action itself when nothing is lost, otherwise the dialog. */
export function guardTimer(s: TvState, action: TimerAction, now: number, nowIso: string): TvStep {
  const timer = timerOf(s);
  if (!timer || !timerBusy(timer.args, now)) return doTimer(s, action, nowIso);
  const confirm: Confirm =
    action.do === "quick"
      ? { kind: "replaceTimer", choice: 0, quick: action.index }
      : { kind: action.do === "reset" ? "resetTimer" : "stopTimer", choice: 0 };
  return { ui: { confirm, timerMenu: null } };
}

function doTimer(s: TvState, action: TimerAction, nowIso: string): TvStep {
  const timer = timerOf(s);
  const close = { confirm: null, timerMenu: null };
  if (action.do === "quick") {
    // Over the view it is on (a class's program): the program stays up.
    const started = timerStart(setTimer(quickConfig(action.index)), nowIso);
    return timer?.where === "showing"
      ? { showing: timerSlot(started), ui: close }
      : { over: timerSlot(started), ui: close };
  }
  if (!timer) return { ui: close };
  if (action.do === "reset") {
    // Over another view, a timer reset is put away; on its own screen it waits to go again.
    return timer.where === "over"
      ? { over: null, ui: close }
      : { ...timerAt("showing", timerReset(timer.args)), ui: close };
  }
  // Stop: to its setup, on the Timer screen.
  return {
    showing: timerSlot(timerStop(timer.args)),
    ...(timer.where === "over" ? { over: null } : {}),
    ui: { ...close, setupRow: 0 },
  };
}

/** OK in the dialog: "Keep going" just closes it; the other choice goes ahead. */
export function confirmStep(s: TvState, nowIso: string): TvStep {
  const c = s.ui.confirm;
  if (!c || c.choice !== 1) return { ui: { confirm: null } };
  const action: TimerAction =
    c.kind === "resetTimer"
      ? { do: "reset" }
      : c.kind === "replaceTimer"
        ? { do: "quick", index: c.quick ?? 0 }
        : { do: "stop" };
  return doTimer(s, action, nowIso);
}

export interface MenuRow {
  label: string;
  step: TvStep;
  /** A line above it: the quick timers start under the running timer's own rows. */
  sep?: boolean;
}

/** OK on a class's program: with a timer going, pause or resume and reset; then the quick timers. */
export function timerMenuRows(s: TvState, now: number, nowIso: string): MenuRow[] {
  const timer = timerOf(s);
  const rows: MenuRow[] = [];
  const shut = { timerMenu: null };
  if (timer && timerBusy(timer.args, now)) {
    const paused = computeTimer(timer.args, now).status === "paused";
    rows.push({
      label: paused ? "Resume timer" : "Pause timer",
      step: { ...timerAt(timer.where, timerToggle(timer.args as TimerArgs, nowIso)), ui: shut },
    });
    rows.push({ label: "Reset timer", step: guardTimer(s, { do: "reset" }, now, nowIso) });
  } else {
    const config = configOf(s.timer);
    rows.push({
      label: `Start ${timerTitle(config)}`,
      step: { over: timerSlot(timerStart(setTimer(config), nowIso)), ui: shut },
    });
  }
  QUICK_TIMERS.forEach((q, i) => {
    rows.push({
      label: q.name,
      step: guardTimer(s, { do: "quick", index: i }, now, nowIso),
      sep: i === 0,
    });
  });
  return rows;
}

/** The dialog's words: what is being asked, about which timer, where it is. */
export function confirmWords(
  s: TvState,
  now: number,
): { title: string; sub: string; yes: string } | null {
  const c = s.ui.confirm;
  const timer = timerOf(s);
  if (!c || !timer) return null;
  const title = timerTitle(configOf(timer.args));
  const v = computeTimer(timer.args, now);
  const clock = formatAt(v.displaySeconds);
  const at =
    v.phase === "leadin"
      ? "about to start"
      : `${v.status === "paused" ? "paused " : ""}at ${clock}`;
  if (c.kind === "resetTimer")
    return { title: "Reset the timer?", sub: `${title} is ${at}.`, yes: "Reset" };
  if (c.kind === "replaceTimer") {
    const quick = QUICK_TIMERS[c.quick ?? 0]?.name ?? "";
    return {
      title: "Replace the timer?",
      sub: `${title} is ${at}. Start ${quick} instead?`,
      yes: "Replace",
    };
  }
  return { title: "Stop the timer?", sub: `${title} is ${at}.`, yes: "Stop" };
}

const formatAt = (seconds: number) => {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
};

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

/** Sound on or off, said for a moment. */
function toggleSound(s: TvState): TvStep {
  return { muted: !s.muted, toast: s.muted ? "Sound on" : "Sound off" };
}

export interface KeyContext {
  now: number;
  nowIso: string;
  /** Held down (an arrow repeating): a length steps twice as far. */
  repeat?: boolean;
  /** Another pack's view is showing, and used the key itself. */
  usedByView?: boolean;
  /** The view showing keeps room for the timer's strip (a class's program): OK opens the menu. */
  strip?: boolean;
}

/**
 * What a key does. Signage's own views are answered here; another pack's view is offered the key
 * first (`usedByView`), and what it leaves is the TV's: Back goes home, and OK on a view with a
 * strip dismisses a finished timer or opens the timer menu.
 */
export function tvKey(s: TvState, key: RemoteAction, ctx: KeyContext): TvStep | null {
  if (key === "mute") return toggleSound(s);
  const { now, nowIso } = ctx;

  // The "are you sure?" dialog, over whatever is showing.
  const conf = s.ui.confirm;
  if (conf) {
    if (key === "left" || key === "right")
      return { ui: { confirm: { ...conf, choice: conf.choice ? 0 : 1 } } };
    if (key === "back") return { ui: { confirm: null } };
    if (key === "ok") return confirmStep(s, nowIso);
    return null;
  }

  // The timer menu, over a view with a strip.
  if (s.ui.timerMenu !== null) {
    const rows = timerMenuRows(s, now, nowIso);
    const at = clamp(s.ui.timerMenu, 0, rows.length - 1);
    if (key === "back") return { ui: { timerMenu: null } };
    if (key === "up" || key === "down")
      return { ui: { timerMenu: clamp(at + (key === "up" ? -1 : 1), 0, rows.length - 1) } };
    if (key === "ok") return rows[at]?.step ?? null;
    return null;
  }

  const view = s.showing?.view ?? HOME_VIEW;
  switch (view) {
    case HOME_VIEW: {
      const n = s.tiles.length;
      if (!n) return null;
      if (key === "left" || key === "right") {
        return { ui: { homeIndex: clamp(s.ui.homeIndex + (key === "left" ? -1 : 1), 0, n - 1) } };
      }
      if (key === "ok") {
        const tile = s.tiles[clamp(s.ui.homeIndex, 0, n - 1)];
        if (tile === TIMER_VIEW) return homeTimer(s, now);
        return tile ? { open: tile } : null;
      }
      return null; // Back on home does nothing.
    }
    case TIMER_VIEW:
      return s.showing?.args.setup === true ? setupKey(s, key, ctx) : runKey(s, key, ctx);
    case MESSAGE_VIEW:
      // The message is whatever staff sent: arrows do nothing.
      return key === "back" ? { home: true } : null;
    case SLIDES_VIEW:
    case IDLE_VIEW:
      if (key === "back" || key === "ok") return { home: true };
      if (key === "left" || key === "right") return { slide: key === "left" ? -1 : 1 };
      return null;
    default: {
      if (ctx.usedByView) return null;
      if (key === "back") return { home: true };
      if (key === "ok" && ctx.strip) {
        // A finished timer's "done" is put away with OK; otherwise OK opens the timer menu.
        const timer = timerOf(s);
        if (
          timer?.where === "over" &&
          computeTimer(timer.args, now).status === "finished" &&
          timerOnShow(timer.args, now)
        ) {
          return { over: null };
        }
        return { ui: { timerMenu: 0 } };
      }
      return null;
    }
  }
}

function setupKey(s: TvState, key: RemoteAction, ctx: KeyContext): TvStep | null {
  const args = s.showing?.args ?? {};
  const config = configOf(args);
  const rows = setupRows(config.mode);
  const row = clamp(s.ui.setupRow, 0, rows.length - 1);
  const id = rows[row];
  if (key === "back") return { home: true };
  if (key === "ok") {
    if (id === "sound") return { muted: !s.muted };
    return { showing: timerSlot(timerStart(args, ctx.nowIso)) };
  }
  if (key === "up" || key === "down") {
    return { ui: { setupRow: clamp(row + (key === "up" ? -1 : 1), 0, rows.length - 1) } };
  }
  if (key !== "left" && key !== "right") return null;
  if (id === "sound") return { muted: !s.muted };
  if (!id) return null;
  const next = stepSetup(config, id, key === "right" ? 1 : -1, ctx.repeat === true);
  return { showing: timerSlot(setTimer(next, true)) };
}

function runKey(s: TvState, key: RemoteAction, ctx: KeyContext): TvStep | null {
  const args = (s.showing?.args ?? {}) as TimerArgs;
  const status = computeTimer(args, ctx.now).status;
  // Start and pause as such (never "toggle" blind), so a key sent twice can't flip it back.
  if (key === "ok") return { showing: timerSlot(timerToggle(args, ctx.nowIso)) };
  if (key === "up") return toggleSound(s);
  // Reset and Back would end the run: both ask first while it is running or paused.
  if (key === "down")
    return status === "ready" ? null : guardTimer(s, { do: "reset" }, ctx.now, ctx.nowIso);
  if (key === "back") return guardTimer(s, { do: "stop" }, ctx.now, ctx.nowIso);
  return null;
}

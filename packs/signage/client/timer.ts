// A screen's timer as data (stage 83 step 5): the view's arguments are the timer (its kind, its
// lengths, and when it started and paused), and the screen counts from them against its clock. So
// a timer survives a reload, two screens given the same arguments agree, and starting, pausing and
// stopping are each one change of arguments (`screen.select` from the remote, `screen.show` from
// the staff admin). Pure functions of (arguments, now); ported from the first gym's TV, general.
import type { TimerArgs } from "../tools.ts";

export type { TimerArgs };
export type TimerMode = TimerArgs["mode"];

/** A timer's settings with every length filled in. */
export interface TimerConfig {
  mode: TimerMode;
  label: string;
  countdownSeconds: number;
  capSeconds: number;
  workSeconds: number;
  restSeconds: number;
  rounds: number;
  leadInSeconds: number;
}

export const TIMER_LIMITS = {
  countdownSeconds: { min: 5, max: 99 * 60 },
  capSeconds: { min: 0, max: 99 * 60 },
  workSeconds: { min: 5, max: 30 * 60 },
  restSeconds: { min: 0, max: 30 * 60 },
  rounds: { min: 1, max: 99 },
  leadInSeconds: { min: 0, max: 10 },
} as const;

export const TIMER_DEFAULTS: TimerConfig = {
  mode: "intervals",
  label: "",
  countdownSeconds: 300,
  capSeconds: 0,
  workSeconds: 40,
  restSeconds: 20,
  rounds: 8,
  leadInSeconds: 3,
};

export const MODE_NAMES: Record<TimerMode, string> = {
  countdown: "Countdown",
  stopwatch: "Stopwatch",
  intervals: "Intervals",
};

/** Common timers for each kind, as the remote steps through them. */
export const TIMER_PRESETS: Record<TimerMode, { name: string; config: Partial<TimerConfig> }[]> = {
  countdown: [
    { name: "1 min", config: { countdownSeconds: 60 } },
    { name: "3 min", config: { countdownSeconds: 180 } },
    { name: "5 min", config: { countdownSeconds: 300 } },
    { name: "10 min", config: { countdownSeconds: 600 } },
    { name: "20 min", config: { countdownSeconds: 1200 } },
  ],
  stopwatch: [
    { name: "No cap", config: { capSeconds: 0 } },
    { name: "10 min cap", config: { capSeconds: 600 } },
    { name: "20 min cap", config: { capSeconds: 1200 } },
  ],
  intervals: [
    { name: "20 / 10 × 8", config: { workSeconds: 20, restSeconds: 10, rounds: 8 } },
    { name: "40 / 20 × 8", config: { workSeconds: 40, restSeconds: 20, rounds: 8 } },
    { name: "30 / 30 × 10", config: { workSeconds: 30, restSeconds: 30, rounds: 10 } },
    { name: "Every minute × 10", config: { workSeconds: 60, restSeconds: 0, rounds: 10 } },
  ],
};

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

/** A timer's settings from its arguments, every length filled in and kept in bounds. */
export function configOf(args: Partial<TimerArgs>): TimerConfig {
  const pick = (key: keyof typeof TIMER_LIMITS) => {
    const v = args[key];
    const { min, max } = TIMER_LIMITS[key];
    return typeof v === "number" && Number.isFinite(v)
      ? clamp(Math.round(v), min, max)
      : TIMER_DEFAULTS[key];
  };
  return {
    mode: args.mode ?? TIMER_DEFAULTS.mode,
    label: args.label ?? "",
    countdownSeconds: pick("countdownSeconds"),
    capSeconds: pick("capSeconds"),
    workSeconds: pick("workSeconds"),
    restSeconds: pick("restSeconds"),
    rounds: pick("rounds"),
    leadInSeconds: pick("leadInSeconds"),
  };
}

/** The arguments for a set timer (not started): only what its kind uses. */
export function setTimer(config: TimerConfig): TimerArgs {
  const base: TimerArgs = { mode: config.mode, leadInSeconds: config.leadInSeconds };
  if (config.label) base.label = config.label;
  if (config.mode === "countdown") return { ...base, countdownSeconds: config.countdownSeconds };
  if (config.mode === "stopwatch") return { ...base, capSeconds: config.capSeconds };
  return {
    ...base,
    workSeconds: config.workSeconds,
    restSeconds: config.restSeconds,
    rounds: config.rounds,
  };
}

/** Total clock length in milliseconds (no lead-in); Infinity for a stopwatch with no cap. */
export function totalMs(c: TimerConfig): number {
  if (c.mode === "countdown") return c.countdownSeconds * 1000;
  if (c.mode === "stopwatch")
    return c.capSeconds > 0 ? c.capSeconds * 1000 : Number.POSITIVE_INFINITY;
  // The last round has no rest after it.
  return (c.rounds * c.workSeconds + (c.rounds - 1) * c.restSeconds) * 1000;
}

export type TimerStatus = "ready" | "leadin" | "running" | "paused" | "finished";
export type TimerPhase = "leadin" | "work" | "rest" | "count" | "done";

export interface TimerView {
  status: TimerStatus;
  phase: TimerPhase;
  /** The number to show, in whole seconds. */
  displaySeconds: number;
  /** 0 to 1 through the phase (a stopwatch with no cap: through each minute). */
  progress: number;
  /** 1-based round and the rounds (intervals only; 0 otherwise). */
  round: number;
  rounds: number;
  /** What comes after this phase. */
  next: null | { phase: "work" | "rest" | "done"; seconds: number; round: number };
}

const ms = (iso: string | undefined) => (iso ? Date.parse(iso) : Number.NaN);

/** Milliseconds run (lead-in included) at `now`. */
export function elapsedMs(args: Partial<TimerArgs>, now: number): number {
  const started = ms(args.startedAt);
  if (!Number.isFinite(started)) return 0;
  const paused = ms(args.pausedAt);
  const end = Number.isFinite(paused) ? paused : now;
  return Math.max(0, end - started - (args.pausedMs ?? 0));
}

function nextAfter(c: TimerConfig, r: number, phase: "work" | "rest"): TimerView["next"] {
  if (phase === "work") {
    if (r >= c.rounds - 1) return { phase: "done", seconds: 0, round: r + 1 };
    if (c.restSeconds > 0) return { phase: "rest", seconds: c.restSeconds, round: r + 1 };
  }
  return { phase: "work", seconds: c.workSeconds, round: r + 2 };
}

/** What the timer shows at `now` (milliseconds). */
export function computeTimer(args: Partial<TimerArgs>, now: number): TimerView {
  const c = configOf(args);
  const total = totalMs(c);
  const leadIn = c.leadInSeconds * 1000;
  const rounds = c.mode === "intervals" ? c.rounds : 0;
  const started = Number.isFinite(ms(args.startedAt));
  const paused = started && Number.isFinite(ms(args.pausedAt));
  const e = elapsedMs(args, now);
  if (!started) {
    if (c.mode === "intervals") {
      return {
        status: "ready",
        phase: "work",
        displaySeconds: c.workSeconds,
        progress: 0,
        round: 1,
        rounds,
        next: nextAfter(c, 0, "work"),
      };
    }
    return {
      status: "ready",
      phase: "count",
      displaySeconds: c.mode === "countdown" ? c.countdownSeconds : 0,
      progress: 0,
      round: 0,
      rounds,
      next: null,
    };
  }
  if (e < leadIn) {
    return {
      status: paused ? "paused" : "leadin",
      phase: "leadin",
      displaySeconds: Math.ceil((leadIn - e) / 1000),
      progress: e / leadIn,
      round: c.mode === "intervals" ? 1 : 0,
      rounds,
      next: c.mode === "intervals" ? { phase: "work", seconds: c.workSeconds, round: 1 } : null,
    };
  }
  const t = e - leadIn;
  const status: TimerStatus = paused ? "paused" : "running";
  if (t >= total) {
    return {
      status: "finished",
      phase: "done",
      displaySeconds: c.mode === "countdown" ? 0 : Math.round(total / 1000),
      progress: 1,
      round: rounds,
      rounds,
      next: null,
    };
  }
  if (c.mode === "countdown") {
    return {
      status,
      phase: "count",
      displaySeconds: Math.ceil((total - t) / 1000),
      progress: t / total,
      round: 0,
      rounds,
      next: { phase: "done", seconds: 0, round: 0 },
    };
  }
  if (c.mode === "stopwatch") {
    const capped = Number.isFinite(total);
    return {
      status,
      phase: "count",
      displaySeconds: Math.floor(t / 1000),
      progress: capped ? t / total : (t % 60_000) / 60_000,
      round: 0,
      rounds,
      next: capped ? { phase: "done", seconds: 0, round: 0 } : null,
    };
  }
  const work = c.workSeconds * 1000;
  const length = work + c.restSeconds * 1000;
  const r = Math.min(Math.floor(t / length), c.rounds - 1);
  const within = t - r * length;
  const isWork = within < work;
  const phaseMs = isWork ? work : c.restSeconds * 1000;
  const phaseElapsed = isWork ? within : within - work;
  return {
    status,
    phase: isWork ? "work" : "rest",
    displaySeconds: Math.ceil((phaseMs - phaseElapsed) / 1000),
    progress: phaseElapsed / phaseMs,
    round: r + 1,
    rounds,
    next: nextAfter(c, r, isWork ? "work" : "rest"),
  };
}

/** A length of time as a clock shows one: "4:05", "0:40", "1:02:03" (not a time of day). */
export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

/** A short length for a label: "40s", "1 min", "1:30". */
export function formatShort(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  if (seconds % 60 === 0) return `${seconds / 60} min`;
  return formatDuration(seconds);
}

/** The name on the running clock: its label, else its kind ("40 / 20 × 8" for rounds). */
export function timerTitle(config: TimerConfig): string {
  if (config.label) return config.label;
  if (config.mode === "intervals") {
    const rest = config.restSeconds ? ` / ${formatShort(config.restSeconds)}` : "";
    return `${formatShort(config.workSeconds)}${rest} × ${config.rounds}`;
  }
  return MODE_NAMES[config.mode];
}

/** Started at `nowIso` (a finished or set timer starts again from the beginning). */
export function timerStart(args: Partial<TimerArgs>, nowIso: string): TimerArgs {
  return { ...setTimer(configOf(args)), startedAt: nowIso };
}

/** Paused at `nowIso` (a timer not running is left as it is). */
export function timerPause(args: TimerArgs, nowIso: string): TimerArgs {
  const status = computeTimer(args, Date.parse(nowIso)).status;
  if (status !== "running" && status !== "leadin") return args;
  return { ...args, pausedAt: nowIso };
}

/** Running again from where it was paused. */
export function timerResume(args: TimerArgs, nowIso: string): TimerArgs {
  if (!args.startedAt || !args.pausedAt) return args;
  const { pausedAt, ...rest } = args;
  return {
    ...rest,
    pausedMs: (args.pausedMs ?? 0) + Math.max(0, Date.parse(nowIso) - Date.parse(pausedAt)),
  };
}

/** Stopped: set again, as it was before it started. */
export function timerStop(args: Partial<TimerArgs>): TimerArgs {
  return setTimer(configOf(args));
}

/**
 * OK on a running clock: pause it while it runs, carry on when paused, and start it when it is
 * set or finished.
 */
export function timerToggle(args: TimerArgs, nowIso: string): TimerArgs {
  const status = computeTimer(args, Date.parse(nowIso)).status;
  if (status === "running" || status === "leadin") return timerPause(args, nowIso);
  if (status === "paused") return timerResume(args, nowIso);
  return timerStart(args, nowIso);
}

/** The step the remote's left and right change a length by, by its size. */
export function durationStep(seconds: number, dir: 1 | -1): number {
  const v = dir > 0 ? seconds : seconds - 1;
  if (v < 60) return 5;
  if (v < 300) return 15;
  if (v < 600) return 30;
  return 60;
}

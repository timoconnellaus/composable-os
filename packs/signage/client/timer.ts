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

/** Common timers for each kind, as the setup's Preset row steps through them. */
export const TIMER_PRESETS: Record<TimerMode, { name: string; config: Partial<TimerConfig> }[]> = {
  countdown: [
    { name: "1 min", config: { countdownSeconds: 60 } },
    { name: "3 min", config: { countdownSeconds: 180 } },
    { name: "5 min", config: { countdownSeconds: 300 } },
    { name: "10 min", config: { countdownSeconds: 600 } },
    { name: "12 min", config: { countdownSeconds: 720 } },
    { name: "20 min", config: { countdownSeconds: 1200 } },
  ],
  stopwatch: [
    { name: "No cap", config: { capSeconds: 0 } },
    { name: "10 min cap", config: { capSeconds: 600 } },
    { name: "15 min cap", config: { capSeconds: 900 } },
    { name: "20 min cap", config: { capSeconds: 1200 } },
  ],
  intervals: [
    { name: "Tabata", config: { workSeconds: 20, restSeconds: 10, rounds: 8 } },
    { name: "40 / 20", config: { workSeconds: 40, restSeconds: 20, rounds: 8 } },
    { name: "30 / 30", config: { workSeconds: 30, restSeconds: 30, rounds: 10 } },
    { name: "45 / 15", config: { workSeconds: 45, restSeconds: 15, rounds: 12 } },
    { name: "EMOM 10", config: { workSeconds: 60, restSeconds: 0, rounds: 10 } },
  ],
};

/** The lengths each kind's presets set. */
const PRESET_KEYS: Record<TimerMode, (keyof TimerConfig)[]> = {
  countdown: ["countdownSeconds"],
  stopwatch: ["capSeconds"],
  intervals: ["workSeconds", "restSeconds", "rounds"],
};

/** The preset a timer's settings match in its kind, or -1 (its own). */
export function presetIndex(config: TimerConfig): number {
  const keys = PRESET_KEYS[config.mode];
  return TIMER_PRESETS[config.mode].findIndex((p) => keys.every((k) => p.config[k] === config[k]));
}

/** The timers a coach starts over a class's program from the remote's menu, without leaving it. */
export const QUICK_TIMERS: { name: string; config: Partial<TimerConfig> }[] = [
  {
    name: "Tabata 20/10 × 8",
    config: { mode: "intervals", workSeconds: 20, restSeconds: 10, rounds: 8, label: "Tabata" },
  },
  { name: "40/20 × 8", config: { mode: "intervals", workSeconds: 40, restSeconds: 20, rounds: 8 } },
  {
    name: "EMOM 10 min",
    config: { mode: "intervals", workSeconds: 60, restSeconds: 0, rounds: 10, label: "EMOM" },
  },
  { name: "Rest 1:00", config: { mode: "countdown", countdownSeconds: 60, label: "Rest" } },
  { name: "Rest 2:00", config: { mode: "countdown", countdownSeconds: 120, label: "Rest" } },
  { name: "Countdown 5:00", config: { mode: "countdown", countdownSeconds: 300 } },
  { name: "Stopwatch", config: { mode: "stopwatch", capSeconds: 0 } },
];

/** A quick timer's settings, the rest as a timer's defaults (its own label or none). */
export function quickConfig(index: number): TimerConfig {
  const quick = QUICK_TIMERS[clamp(Math.round(index) || 0, 0, QUICK_TIMERS.length - 1)];
  return { ...TIMER_DEFAULTS, ...quick?.config };
}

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

/** The arguments for a set timer (not started): only what its kind uses; on its setup, or its clock. */
export function setTimer(config: TimerConfig, setup = false): TimerArgs {
  const base: TimerArgs = { mode: config.mode, leadInSeconds: config.leadInSeconds };
  if (setup) base.setup = true;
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
  /** Changes with every phase (lead-in -1, then 0, 1, 2 …; done 9999): a new phase beeps. */
  phaseIndex: number;
  /** Seconds left in the phase, rounded up (the last three tick); null counting up with no end. */
  remainingSeconds: number | null;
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
        phaseIndex: 0,
        remainingSeconds: c.workSeconds,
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
      phaseIndex: 0,
      remainingSeconds: c.mode === "countdown" ? c.countdownSeconds : null,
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
      phaseIndex: -1,
      remainingSeconds: Math.ceil((leadIn - e) / 1000),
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
      phaseIndex: 9999,
      remainingSeconds: 0,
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
      phaseIndex: 0,
      remainingSeconds: Math.ceil((total - t) / 1000),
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
      phaseIndex: 0,
      remainingSeconds: capped ? Math.ceil((total - t) / 1000) : null,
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
    phaseIndex: r * 2 + (isWork ? 0 : 1),
    remainingSeconds: Math.ceil((phaseMs - phaseElapsed) / 1000),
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

/** Seconds in a timer's name: "40", "90", "2:00". */
const secs = (n: number) => (n >= 120 || (n >= 60 && n % 60 === 0) ? formatDuration(n) : String(n));

/** The name on the running clock: its label, else rounds by their lengths ("40 / 20 × 8"). */
export function timerTitle(config: TimerConfig): string {
  if (config.label) return config.label;
  if (config.mode === "intervals") {
    const rest = config.restSeconds ? ` / ${secs(config.restSeconds)}` : "";
    return `${secs(config.workSeconds)}${rest} × ${config.rounds}`;
  }
  return MODE_NAMES[config.mode];
}

/** How long a finished timer stays up as done, unless dismissed or replaced. */
export const DONE_SHOWS_MS = 10 * 60_000;

/** Running, in its 3-2-1, or paused: there is something to lose. */
export function timerBusy(args: Partial<TimerArgs>, now: number): boolean {
  const status = computeTimer(args, now).status;
  return status === "running" || status === "leadin" || status === "paused";
}

/** When it finished (milliseconds), or null (not finished, or a stopwatch with no cap). */
export function finishedAt(args: Partial<TimerArgs>, now: number): number | null {
  const started = ms(args.startedAt);
  if (!Number.isFinite(started) || computeTimer(args, now).status !== "finished") return null;
  const c = configOf(args);
  return started + (args.pausedMs ?? 0) + c.leadInSeconds * 1000 + totalMs(c);
}

/** A timer worth showing wherever the screen is: busy, or finished in the last ten minutes. */
export function timerOnShow(args: Partial<TimerArgs> | null, now: number): boolean {
  if (!args) return false;
  if (timerBusy(args, now)) return true;
  const done = finishedAt(args, now);
  return done !== null && now - done < DONE_SHOWS_MS;
}

/** The rows of the timer's setup, top to bottom: its kind, a preset, its lengths, and sound. */
export type SetupRow =
  | "mode"
  | "preset"
  | "countdownSeconds"
  | "capSeconds"
  | "workSeconds"
  | "restSeconds"
  | "rounds"
  | "sound";

export function setupRows(mode: TimerMode): SetupRow[] {
  const lengths: Record<TimerMode, SetupRow[]> = {
    countdown: ["countdownSeconds"],
    stopwatch: ["capSeconds"],
    intervals: ["workSeconds", "restSeconds", "rounds"],
  };
  return ["mode", "preset", ...lengths[mode], "sound"];
}

export const SETUP_ROW_LABEL: Record<SetupRow, string> = {
  mode: "Mode",
  preset: "Preset",
  countdownSeconds: "Time",
  capSeconds: "Time cap",
  workSeconds: "Work",
  restSeconds: "Rest",
  rounds: "Rounds",
  sound: "Sound",
};

/** A setup row's value as the screen shows it. */
export function setupRowValue(row: SetupRow, config: TimerConfig, muted: boolean): string {
  switch (row) {
    case "mode":
      return MODE_NAMES[config.mode];
    case "preset": {
      const i = presetIndex(config);
      return i >= 0 ? (TIMER_PRESETS[config.mode][i]?.name ?? "Custom") : "Custom";
    }
    case "countdownSeconds":
      return formatDuration(config.countdownSeconds);
    case "capSeconds":
      return config.capSeconds ? formatDuration(config.capSeconds) : "None";
    case "workSeconds":
      return formatDuration(config.workSeconds);
    case "restSeconds":
      return config.restSeconds ? formatDuration(config.restSeconds) : "None";
    case "rounds":
      return String(config.rounds);
    case "sound":
      return muted ? "Off" : "On";
  }
}

/** The setup's summary: its total (or that it counts up) and a line saying what it does. */
export function setupSummary(config: TimerConfig): { label: string; value: string; line: string } {
  const total = totalMs(config);
  const line =
    config.mode === "intervals"
      ? `${config.rounds} rounds: ${formatShort(config.workSeconds)} work${config.restSeconds ? `, ${formatShort(config.restSeconds)} rest` : ", no rest"}`
      : config.mode === "countdown"
        ? `Counts down from ${formatDuration(config.countdownSeconds)}`
        : config.capSeconds
          ? `Stops at ${formatDuration(config.capSeconds)}`
          : "No time cap. OK pauses.";
  return {
    label: config.mode === "stopwatch" ? "Counts up" : "Total",
    value: Number.isFinite(total) ? formatDuration(total / 1000) : "0:00 ▲",
    line,
  };
}

/** A setup row changed by the remote's left (-1) or right (1); held down, lengths step twice as far. */
export function stepSetup(
  config: TimerConfig,
  row: SetupRow,
  dir: 1 | -1,
  held = false,
): TimerConfig {
  const modes: TimerMode[] = ["countdown", "stopwatch", "intervals"];
  const length = (key: "countdownSeconds" | "workSeconds" | "restSeconds") => {
    const v = config[key];
    const step = durationStep(v, dir) * (held ? 2 : 1);
    const next = dir > 0 ? Math.floor(v / step) * step + step : Math.ceil(v / step) * step - step;
    return {
      ...config,
      label: "",
      [key]: clamp(next, TIMER_LIMITS[key].min, TIMER_LIMITS[key].max),
    };
  };
  switch (row) {
    case "mode":
      return {
        ...config,
        label: "",
        mode:
          modes[(modes.indexOf(config.mode) + dir + modes.length) % modes.length] ?? "intervals",
      };
    case "preset": {
      const list = TIMER_PRESETS[config.mode];
      const i = presetIndex(config);
      const j = i === -1 ? (dir > 0 ? 0 : list.length - 1) : (i + dir + list.length) % list.length;
      return { ...config, label: "", ...list[j]?.config };
    }
    case "countdownSeconds":
    case "workSeconds":
    case "restSeconds":
      return length(row);
    case "capSeconds":
      return {
        ...config,
        label: "",
        capSeconds: clamp(
          config.capSeconds + dir * 60,
          TIMER_LIMITS.capSeconds.min,
          TIMER_LIMITS.capSeconds.max,
        ),
      };
    case "rounds":
      return {
        ...config,
        label: "",
        rounds: clamp(config.rounds + dir, TIMER_LIMITS.rounds.min, TIMER_LIMITS.rounds.max),
      };
    case "sound":
      return config;
  }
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

/** Back to its start, on its clock, ready to go again. */
export function timerReset(args: Partial<TimerArgs>): TimerArgs {
  return setTimer(configOf(args));
}

/** Stopped: back on its setup, as it was before it started. */
export function timerStop(args: Partial<TimerArgs>): TimerArgs {
  return setTimer(configOf(args), true);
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

/**
 * The host's time on a staff computer: its own clock, set right by the time the host gave
 * (`hostNow`) when the computer's clock read `readAt`. A timer's start and pause are instants
 * every screen counts from against the host's time, so the staff screen stamps them with this,
 * never its own clock: a computer 30 seconds fast would start a timer 30 seconds in. Without a
 * host time (an older host), the computer's clock as it is.
 */
export function hostClock(
  hostNow: string | null | undefined,
  readAt: number,
): (localNow: number) => number {
  const host = hostNow ? Date.parse(hostNow) : Number.NaN;
  const offset = Number.isFinite(host) ? host - readAt : 0;
  return (localNow) => localNow + offset;
}

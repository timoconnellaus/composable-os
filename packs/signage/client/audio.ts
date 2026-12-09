// The timer's beeps (stage 83 step 5), as the first gym's TV made them: which beep a tick of the
// clock calls for, and each beep's tone. Pure; the TV's page plays them (signage-tv's beep.ts).

export type Beep = "tick" | "go" | "rest" | "done";

/** The last three seconds of a phase tick; work starts high, rest lower, the end three times. */
export const TONES: Record<Beep, { freq: number; dur: number; count: number; gap: number }> = {
  tick: { freq: 880, dur: 0.12, count: 1, gap: 0 },
  go: { freq: 1320, dur: 0.6, count: 1, gap: 0 },
  rest: { freq: 660, dur: 0.6, count: 1, gap: 0 },
  done: { freq: 1320, dur: 0.35, count: 3, gap: 0.15 },
};

/** What the timer last sounded at: a new tick compares with it, so nothing beeps twice. */
export interface SoundMark {
  startedAt: string | null;
  phaseIndex: number;
  remaining: number | null;
}

/**
 * The beep for this tick of a timer, given the last: the last three seconds of a phase tick, a new
 * phase beeps (work, rest, done), and a run that has only just started beeps (one found already
 * running, after a reload, does not). Pure.
 */
export function beepFor(
  prev: SoundMark | null,
  next: SoundMark,
  view: { phase: string; status: string },
  sinceStartMs: number,
): Beep | null {
  if (!prev || next.startedAt === null) return null;
  if (prev.startedAt !== next.startedAt) {
    if (sinceStartMs < 1500) return view.phase === "leadin" ? "tick" : "go";
    return null;
  }
  if (view.status === "paused") return null;
  if (next.phaseIndex !== prev.phaseIndex) {
    return view.phase === "done" ? "done" : view.phase === "rest" ? "rest" : "go";
  }
  if (
    next.remaining !== prev.remaining &&
    next.remaining !== null &&
    next.remaining >= 1 &&
    next.remaining <= 3
  ) {
    return "tick";
  }
  return null;
}

// Beeps for a screen's timer (stage 83 step 5), made with Web Audio: no sound files. Ported from the
// first gym's TV. Everything fails quietly: a browser that blocks sound until a key press, or has no
// Web Audio, runs the timer without it.

let context: AudioContext | null = null;

function audio(): AudioContext | null {
  try {
    if (!context) {
      // Older TV browsers have only the prefixed one.
      const AC =
        globalThis.AudioContext ??
        (globalThis as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      context = new AC();
    }
    if (context.state === "suspended") void context.resume().catch(() => undefined);
    return context;
  } catch {
    return null;
  }
}

/** Called on a key press: browsers allow sound only after one. */
export function unlockAudio(): void {
  audio();
}

export type Beep = "tick" | "go" | "rest" | "done";

/** The last three seconds of a phase tick; work starts high, rest lower, the end three times. */
export const TONES: Record<Beep, { freq: number; dur: number; count: number; gap: number }> = {
  tick: { freq: 880, dur: 0.12, count: 1, gap: 0 },
  go: { freq: 1320, dur: 0.6, count: 1, gap: 0 },
  rest: { freq: 660, dur: 0.6, count: 1, gap: 0 },
  done: { freq: 1320, dur: 0.35, count: 3, gap: 0.15 },
};

export function beep(kind: Beep): void {
  const c = audio();
  if (!c || c.state !== "running") return;
  try {
    const tone = TONES[kind];
    let at = c.currentTime + 0.01;
    for (let i = 0; i < tone.count; i++) {
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = "square";
      osc.frequency.value = tone.freq;
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(0.25, at + 0.01);
      gain.gain.setValueAtTime(0.25, at + tone.dur - 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + tone.dur);
      osc.connect(gain).connect(c.destination);
      osc.onended = () => {
        osc.disconnect();
        gain.disconnect();
      };
      osc.start(at);
      osc.stop(at + tone.dur + 0.02);
      at += tone.dur + tone.gap;
    }
  } catch {
    // No sound, the timer runs on.
  }
}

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

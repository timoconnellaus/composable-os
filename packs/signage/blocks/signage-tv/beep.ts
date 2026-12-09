// Beeps made with Web Audio (stage 83 step 5): no sound files, ported from the first gym's TV.
// Everything fails quietly: a browser that blocks sound until a key press, or has no Web Audio,
// runs the timer without it.
import { type Beep, TONES } from "@composable-os/pack-signage/client";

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

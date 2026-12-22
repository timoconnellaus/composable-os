// Which slide a screen shows, and whether it is in its quiet hours (stage 83 step 5). Pure functions
// of the list, the clock and the screen's settings, so the screen needs no command to move on.
import { clockIn } from "@composable-os/client";

export interface RotatingSlide {
  id: string;
  title: string;
  html: string;
  seconds: number | null;
  startsOn: string | null;
  endsOn: string | null;
}

/** The slides that show on `date` (a local `YYYY-MM-DD`): between their first and last days. */
export function slidesOn<T extends Pick<RotatingSlide, "startsOn" | "endsOn">>(
  slides: readonly T[],
  date: string,
): T[] {
  return slides.filter(
    (s) => (!s.startsOn || s.startsOn <= date) && (!s.endsOn || s.endsOn >= date),
  );
}

/**
 * The slide showing at `now` (milliseconds), turning from `since`: each for its own seconds, else
 * the screen's interval. Its index, and when the next one comes.
 */
export function slideAt(
  slides: readonly Pick<RotatingSlide, "seconds">[],
  intervalSeconds: number,
  since: number,
  now: number,
): { index: number; until: number } | null {
  if (!slides.length) return null;
  const lengths = slides.map((s) => Math.max(5, s.seconds ?? intervalSeconds) * 1000);
  const turn = lengths.reduce((a, b) => a + b, 0);
  const elapsed = Math.max(0, now - since);
  let at = elapsed % turn;
  const start = now - at;
  let passed = 0;
  for (let i = 0; i < lengths.length; i++) {
    const length = lengths[i] as number;
    if (at < length) return { index: i, until: start + passed + length };
    at -= length;
    passed += length;
  }
  return { index: 0, until: now + (lengths[0] as number) };
}

/**
 * Whether `now` is in a screen's quiet hours (local `HH:MM` in `zone`, from inclusive, until
 * exclusive; until earlier than from runs past midnight).
 */
export function inQuietHours(
  idle: { from: string; until: string } | null,
  now: number,
  zone: string,
): boolean {
  if (!idle) return false;
  const wall = clockIn(new Date(now), zone);
  if (!wall) return false;
  const t = `${String(wall.hour).padStart(2, "0")}:${String(wall.minute).padStart(2, "0")}`;
  return idle.from < idle.until
    ? t >= idle.from && t < idle.until
    : t >= idle.from || t < idle.until;
}

/** In quiet hours, a key press keeps the screen awake this long. */
export const AWAKE_MS = 10 * 60_000;

/**
 * Whether a screen in its quiet hours is asleep: no key for `AWAKE_MS`. `lastKeyAt` and `tvNow`
 * are both the TV's own clock (`Date.now()`), never the host's time: a TV's clock can be minutes
 * out, and a press measured against the host's time would never wake a TV whose clock runs slow.
 */
export function asleepAt(quiet: boolean, lastKeyAt: number, tvNow: number): boolean {
  return quiet && tvNow - lastKeyAt > AWAKE_MS;
}

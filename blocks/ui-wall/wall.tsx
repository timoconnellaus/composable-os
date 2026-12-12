// The parts of a wall screen (stage 83 step 5): what every view on a TV draws the same way, whichever
// pack's it is: the header with the time, the remote's keys at the foot, an empty state, the time
// ticking, and a view's keys handed to the page. Sized in rem: the screen's page sets the root size
// to a hundredth of its 16:9 frame's width, so a view looks the same on any TV. Colours are the
// page's variables (--wall-accent and the inks), restyled with the page. The time is written by the
// display helpers (`formatClock`) where it is used: this part only lays it out.
import { type ReactNode, useEffect, useRef, useState } from "react";

/**
 * The wall's colours and display face, set on the screen's page (restyle here): black, white inks
 * and one accent; and the five level colours a class's program marks its levels with (a colour-blind
 * safe set, each with the ink that reads on it; the number is always shown too).
 */
export const WALL_THEME =
  "bg-[var(--wall-bg)] text-[var(--wall-text)] [--wall-accent:#2f6bff] [--wall-bg:#000] [--wall-dim:#8a8a8a] [--wall-display:'Roboto_Condensed','sans-serif-condensed','Arial_Narrow',Impact,sans-serif] [--wall-ink-1:#0b0b0b] [--wall-ink-2:#171717] [--wall-line:#262626] [--wall-muted:#bdbdbd] [--wall-on-accent:#fff] [--wall-text:#fff] [--wall-level-1:#009E73] [--wall-level-1-ink:#000] [--wall-level-2:#56B4E9] [--wall-level-2-ink:#000] [--wall-level-3:#0072B2] [--wall-level-3-ink:#fff] [--wall-level-4:#E69F00] [--wall-level-4-ink:#000] [--wall-level-5:#D55E00] [--wall-level-5-ink:#000]";

/** The display face: condensed capitals, from what the TV has (no font is downloaded). */
export const WALL_DISPLAY =
  "[font-family:var(--wall-display)] uppercase tracking-[0.01em] leading-[0.9]";

/** The host's time now, read again every `everyMs` (a second by default). */
export function useWallNow(now: () => number, everyMs = 1000): number {
  const [at, setAt] = useState(() => now());
  const latest = useRef(now);
  latest.current = now;
  useEffect(() => {
    const timer = setInterval(() => setAt(latest.current()), everyMs);
    return () => clearInterval(timer);
  }, [everyMs]);
  return at;
}

/**
 * A view's keys: `handle` is offered each key the remote sends while the view is drawn, and says
 * whether it used it (the page does its own with the rest: Back goes home).
 */
export function useWallKeys<K extends string>(
  onKey: (handler: ((key: K) => boolean) | null) => void,
  handle: (key: K) => boolean,
): void {
  const latest = useRef(handle);
  latest.current = handle;
  useEffect(() => {
    onKey((key) => latest.current(key));
    return () => onKey(null);
  }, [onKey]);
}

/** A clock time split for a wall: "6:05" and a small "pm" of "6:05 pm" (a 24-hour time has none). */
export function wallClock(time: string): { digits: string; meridiem: string | null } {
  const m = /^(\d{1,2}[:.]\d{2})\s*([ap]\.?m\.?)?$/i.exec(time.trim());
  return m ? { digits: m[1] ?? time, meridiem: m[2] ?? null } : { digits: time, meridiem: null };
}

/** The time, large: `time` as the display helpers wrote it ("6:05 pm"). */
export function WallClock({ time, className = "" }: { time: string; className?: string }) {
  const { digits, meridiem } = wallClock(time);
  return (
    <p
      className={`${WALL_DISPLAY} flex items-baseline gap-[0.4rem] ${className}`}
      data-wall="clock"
    >
      <span className="text-[5rem] tabular-nums">{digits}</span>
      {meridiem ? <span className="text-[2rem] text-[var(--wall-muted)]">{meridiem}</span> : null}
    </p>
  );
}

/** A view's header: a small line over its title, and the time. */
export function WallHeader({
  kicker,
  title,
  time,
}: {
  kicker?: ReactNode;
  title: ReactNode;
  time: string;
}) {
  return (
    <header className="flex items-start justify-between gap-[3rem]">
      <div className="min-w-0">
        {kicker ? (
          <p className="text-[1.6rem] font-semibold uppercase tracking-[0.12em] text-[var(--wall-accent)]">
            {kicker}
          </p>
        ) : null}
        <h1 className={`${WALL_DISPLAY} truncate text-[6rem]`}>{title}</h1>
      </div>
      <WallClock time={time} className="shrink-0" />
    </header>
  );
}

export interface WallHint {
  /** The keys, as the remote marks them: "◀", "▶", "OK", "Back". */
  keys: readonly string[];
  label: string;
}

/** The remote's keys this view answers, at the foot of the screen. */
export function WallHints({ hints }: { hints: readonly WallHint[] }) {
  if (!hints.length) return null;
  return (
    <footer
      className="flex flex-wrap items-center gap-x-[3rem] gap-y-[1rem] text-[1.5rem] text-[var(--wall-dim)]"
      data-wall="hints"
    >
      {hints.map((hint) => (
        <span key={hint.label} className="flex items-center gap-[0.6rem]">
          {hint.keys.map((key) => (
            <kbd
              key={key}
              className="min-w-[2.6rem] rounded-[0.5rem] border border-[var(--wall-line)] bg-[var(--wall-ink-2)] px-[0.7rem] py-[0.2rem] text-center font-sans font-semibold text-[var(--wall-text)]"
            >
              {key}
            </kbd>
          ))}
          {hint.label}
        </span>
      ))}
    </footer>
  );
}

/** Nothing to show: a line, large, and one under it. */
export function WallEmpty({ title, sub }: { title: string; sub?: string }) {
  return (
    <div
      className="flex flex-1 flex-col items-center justify-center gap-[1.5rem] text-center"
      data-wall="empty"
    >
      <p className={`${WALL_DISPLAY} text-[5rem] text-[var(--wall-muted)]`}>{title}</p>
      {sub ? <p className="text-[2rem] text-[var(--wall-dim)]">{sub}</p> : null}
    </div>
  );
}

/** A view's page: the header, what it shows, and the keys, in the frame's safe area. */
export function WallPage({
  header,
  hints,
  children,
}: {
  header: ReactNode;
  hints?: readonly WallHint[];
  children: ReactNode;
}) {
  return (
    <div className="flex h-full w-full flex-col gap-[2.5rem] px-[5rem] py-[3.5rem]">
      {header}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">{children}</div>
      {hints ? <WallHints hints={hints} /> : null}
    </div>
  );
}

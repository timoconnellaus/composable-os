// On a phone, the weeks as one thin line that stays at the top once the phases have scrolled away.
import { cn } from "@composable-os/ui/lib/utils";
import { type RefObject, useEffect, useRef, useState } from "react";
import { striped, written } from "./phase-look.ts";
import type { PhaseLabel, PlacedWeek } from "./phases.ts";

export function WeekBar({
  strip,
  weeks,
  labels,
  shown,
  onShow,
}: {
  /** The phases, whose place it takes. */
  strip: RefObject<HTMLElement | null>;
  weeks: PlacedWeek[];
  labels: PhaseLabel[];
  shown: string;
  onShow: (week: string) => void;
}) {
  const [gone, setGone] = useState(false);
  const line = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!strip.current) return;
    const seen = new IntersectionObserver(([at]) => {
      // Above the page, and not only under what is below.
      setGone(!!at && !at.isIntersecting && at.boundingClientRect.top < (at.rootBounds?.top ?? 0));
    });
    seen.observe(strip.current);
    return () => seen.disconnect();
  }, [strip]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: when it appears, or another week is shown
  useEffect(() => {
    line.current && intoLine(line.current);
  }, [gone, shown]);
  return (
    <div className="sticky -top-4 z-30 hidden h-0 phone:block">
      {gone ? (
        <div
          ref={line}
          role="toolbar"
          aria-label="Weeks, in short"
          className="absolute -inset-x-4 top-0 flex overflow-x-auto border-b border-border bg-background px-3 shadow-xs"
        >
          {weeks.map((w, i) => (
            <button
              key={w.id}
              type="button"
              aria-label={`Go to week ${w.number}`}
              aria-current={w.id === shown}
              className={cn(
                "flex h-11 min-w-10 flex-1 shrink-0 items-center px-0.5 text-sm font-semibold tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
                i > 0 && weeks[i - 1]?.phase !== w.phase && "ml-2",
              )}
              onClick={() => onShow(w.id)}
            >
              <span
                className={cn(
                  "grid h-7 w-full place-items-center rounded-md border-2 border-transparent bg-origin-border",
                  w.id === shown && "border-foreground",
                )}
                style={(w.repeats ? striped : written)(
                  labels.find((l) => l.id === w.phase.label)?.colour,
                )}
              >
                {w.repeats ? (
                  <span className="rounded bg-background/80 px-1 leading-5 font-medium">
                    {w.number}
                  </span>
                ) : (
                  w.number
                )}
              </span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** Scrolls a line sideways to the week that is shown, and leaves the page where it is. */
export function intoLine(line: HTMLElement) {
  const at = line.querySelector('[aria-current="true"]')?.getBoundingClientRect();
  const box = line.getBoundingClientRect();
  if (!at) return;
  if (at.left < box.left) line.scrollLeft += at.left - box.left - 8;
  else if (at.right > box.right) line.scrollLeft += at.right - box.right + 8;
}

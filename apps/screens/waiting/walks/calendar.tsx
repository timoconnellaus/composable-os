// A timetable on a true hour scale (the click-through): a class's height is its length, classes at
// the same time sit side by side, and the empty time between them shows. The days stay at the top
// while the hours scroll under them, and a day says when it has classes out of sight. An empty half
// hour adds a class there. A class is dragged to another time or day; a finger uses its card.
import { cn } from "@composable-os/ui/lib/utils";
import { ArrowDownIcon, ArrowUpIcon } from "lucide-react";
import {
  type PointerEvent as Pointer,
  type ReactNode,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { clock, hourLine, hoursOf, LONG, laidOut, minutesOf, type Occurrence } from "./model.ts";

/** An hour's height, in pixels: three lines fit a class of 45 minutes, and four one of an hour. */
const HOUR = 64;
/** The space above the first hour's line. */
const TOP = 10;

export interface CalendarDay {
  name: string;
  i: number;
  date: string;
  times: Occurrence[];
}

export function Calendar({
  days,
  all,
  opensAt,
  block,
  keep,
  snug = false,
  onAdd,
  onDay,
  onDrag,
}: {
  days: CalendarDay[];
  /** Every class of the week, so a day alone keeps the week's hours. */
  all: Occurrence[];
  /** The start time it scrolls to first. */
  opensAt: string;
  block: (t: Occurrence, date: string, place: { height: number; narrow: boolean }) => ReactNode;
  /** Opens a day from its name; none when the day is alone. */
  onDay?: (date: string) => void;
  /** An empty half hour pressed, and where: what asks about it opens there. */
  onAdd: (day: number, starts: string, at: { x: number; y: number }) => void;
  /** A time to keep in sight: the class being added. */
  keep?: string;
  /** Beside a panel: a day with classes at the same time is wider, and an empty one narrower. */
  snug?: boolean;
  /** A class dropped on another time or day. */
  onDrag?: (t: Occurrence, on: string, date: string, starts: string) => void;
}) {
  const [from, to] = hoursOf(all);
  const hours = Array.from({ length: to - from }, (_, i) => from + i);
  const yOf = (minutes: number) => TOP + ((minutes - from * 60) / 60) * HOUR;
  const wide = (d: CalendarDay) =>
    !snug
      ? 1
      : d.times.length === 0
        ? 0.75
        : 1 + 0.25 * (Math.max(1, ...laidOut(d.times).map((x) => x.of)) - 1);
  const columns = {
    gridTemplateColumns: `${snug ? 2.75 : 3.5}rem ${days.map((d) => `minmax(0, ${wide(d)}fr)`).join(" ")}`,
  };
  const frame = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState({ top: 0, bottom: 10_000 });
  const look = () => {
    const el = frame.current;
    if (el) setSeen({ top: el.scrollTop, bottom: el.scrollTop + el.clientHeight });
  };
  const first = Math.max(0, yOf(minutesOf(opensAt)) - HOUR / 2);
  useLayoutEffect(() => {
    const el = frame.current;
    if (!el) return;
    el.scrollTop = first;
    const measure = () => setSeen({ top: el.scrollTop, bottom: el.scrollTop + el.clientHeight });
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, [first]);
  useLayoutEffect(() => {
    const box = frame.current;
    if (!keep || !box) return;
    const top = TOP + (minutesOf(keep) / 60 - from) * HOUR;
    if (top < box.scrollTop || top + HOUR > box.scrollTop + box.clientHeight - HOUR) {
      box.scrollTop = top - HOUR;
    }
  }, [keep, from]);
  const grid = useRef<HTMLDivElement>(null);
  const dropped = useRef(false);
  const [drag, setDrag] = useState<{ t: Occurrence; i: number; starts: string } | null>(null);
  const startDrag = (e: Pointer<HTMLElement>, t: Occurrence, on: string) => {
    dropped.current = false;
    if (!onDrag || e.button !== 0 || e.pointerType === "touch") return;
    const { clientX: x, clientY: y } = e;
    const scrolled = frame.current?.scrollTop ?? 0;
    let last: { t: Occurrence; i: number; starts: string } | null = null;
    const move = (m: PointerEvent) => {
      if (!last && Math.hypot(m.clientX - x, m.clientY - y) < 6) return;
      if (!grid.current) return;
      // The hours come first, then a column for each day.
      const i =
        [...grid.current.children]
          .slice(1)
          .filter((c) => c.getBoundingClientRect().left <= m.clientX).length - 1;
      const down = m.clientY - y + (frame.current?.scrollTop ?? 0) - scrolled;
      const at = Math.round((minutesOf(t.starts) + (down / HOUR) * 60) / 15) * 15;
      const minutes = Math.min(to * 60 - 15, Math.max(from * 60, at));
      const two = (n: number) => String(n).padStart(2, "0");
      last = {
        t,
        i: Math.min(days.length - 1, Math.max(0, i)),
        starts: `${two(Math.floor(minutes / 60))}:${two(minutes % 60)}`,
      };
      setDrag(last);
    };
    const up = () => {
      removeEventListener("pointermove", move);
      removeEventListener("pointerup", up);
      setDrag(null);
      if (!last) return;
      dropped.current = true;
      const date = days[last.i]?.date ?? on;
      if (date !== on || last.starts !== t.starts) onDrag(t, on, date, last.starts);
    };
    addEventListener("pointermove", move);
    addEventListener("pointerup", up);
  };
  const goTo = (y: number) => frame.current?.scrollTo({ top: Math.max(0, y), behavior: "smooth" });
  const edges = days.map((d) => {
    const spans = d.times.map((t) => {
      const top = yOf(minutesOf(t.starts));
      return { top, bottom: top + (Number(t.length) / 60) * HOUR };
    });
    return {
      above: spans.filter((s) => s.bottom <= seen.top + 12),
      below: spans.filter((s) => s.top >= seen.bottom - 12),
    };
  });
  const marks = (side: "above" | "below") => (
    <div
      className={cn(
        "pointer-events-none absolute inset-x-0 z-10 grid",
        side === "above" ? "top-1" : "bottom-1",
      )}
      style={columns}
    >
      <span />
      {days.map((d, i) => {
        const out = edges[i]?.[side] ?? [];
        const near = side === "above" ? out.at(-1) : out[0];
        return (
          <span key={d.name} className="flex justify-center">
            {near ? (
              <button
                type="button"
                aria-label={`${out.length} ${side === "above" ? "earlier" : "later"} on ${LONG[d.i]}`}
                className="pointer-events-auto flex cursor-pointer whitespace-nowrap items-center gap-1 rounded-full border bg-background px-2 py-0.5 text-xs font-medium shadow-sm outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
                onClick={() =>
                  goTo(
                    side === "above"
                      ? near.top - HOUR / 2
                      : near.bottom - (seen.bottom - seen.top) + HOUR / 2,
                  )
                }
              >
                {side === "above" ? (
                  <ArrowUpIcon className="size-3" />
                ) : (
                  <ArrowDownIcon className="size-3" />
                )}
                {out.length} {side === "above" ? "earlier" : "later"}
              </button>
            ) : null}
          </span>
        );
      })}
    </div>
  );
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {onDay ? (
        <div className="grid shrink-0 border-b" style={columns}>
          <span />
          {days.map((d) => (
            <button
              key={d.name}
              type="button"
              aria-label={`Open ${LONG[d.i]}`}
              className={cn(
                "cursor-pointer py-2 text-left text-sm font-medium hover:underline",
                snug ? "px-1" : "px-2",
              )}
              onClick={() => onDay(d.date)}
            >
              {d.name} {Number(d.date.slice(8))}
            </button>
          ))}
        </div>
      ) : null}
      <div className={cn("relative min-h-0 flex-1", !onDay && "border-t")}>
        {marks("above")}
        {marks("below")}
        <div
          ref={frame}
          className="h-full overflow-y-auto overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          onScroll={look}
        >
          <div
            ref={grid}
            className={cn("grid", drag && "cursor-grabbing select-none")}
            style={{ ...columns, paddingTop: TOP }}
          >
            <div className="relative" style={{ height: hours.length * HOUR }}>
              {hours.map((h, i) => (
                <span
                  key={h}
                  className={cn(
                    "absolute -translate-y-1/2 text-xs text-muted-foreground",
                    snug ? "right-1" : "right-2",
                  )}
                  style={{ top: i * HOUR }}
                >
                  {hourLine(h)}
                </span>
              ))}
            </div>
            {days.map((d, n) => (
              <div key={d.name} className="relative border-l">
                {hours
                  .flatMap((h) => [
                    `${String(h).padStart(2, "0")}:00`,
                    `${String(h).padStart(2, "0")}:30`,
                  ])
                  .map((at) => (
                    <button
                      key={at}
                      type="button"
                      tabIndex={-1}
                      aria-label={`Add a class on ${LONG[d.i]} at ${clock(at)}`}
                      className={cn(
                        "block w-full cursor-pointer overflow-hidden px-2 text-left whitespace-nowrap text-xs text-transparent hover:bg-muted hover:text-muted-foreground",
                        at.endsWith("00") && "border-t",
                      )}
                      style={{ height: HOUR / 2 }}
                      onClick={(e) => onAdd(d.i, at, { x: e.clientX, y: e.clientY })}
                    >
                      + {clock(at)}
                    </button>
                  ))}
                {laidOut(d.times).map(({ item, column, of }) => {
                  const height = (Math.max(20, Number(item.length) || 0) / 60) * HOUR - 2;
                  return (
                    <div
                      key={item.at}
                      className={cn(
                        "absolute pl-0.5 select-none",
                        snug ? "pr-0.5" : "pr-1",
                        drag?.t.at === item.at && "opacity-40",
                      )}
                      onPointerDown={(e) => startDrag(e, item, d.date)}
                      // The press that ends a drag doesn't open the class.
                      onClickCapture={(e) => {
                        if (dropped.current) e.stopPropagation();
                        dropped.current = false;
                      }}
                      style={{
                        top: yOf(minutesOf(item.starts)) - TOP + 1,
                        height,
                        left: `${(column / of) * 100}%`,
                        width: `${100 / of}%`,
                      }}
                    >
                      {block(item, d.date, { height, narrow: of > 1 && days.length > 1 })}
                    </div>
                  );
                })}
                {drag?.i === n ? (
                  <div
                    className="pointer-events-none absolute inset-x-0.5 z-20 rounded-sm border-2 border-foreground bg-background/90 px-1.5 text-xs font-semibold"
                    style={{
                      top: yOf(minutesOf(drag.starts)) - TOP + 1,
                      height: (Number(drag.t.length) / 60) * HOUR - 2,
                    }}
                  >
                    {clock(drag.starts)}
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

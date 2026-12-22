// A week on a true hour scale (stage 102; the owner's click-through of 2026-12-17 and 18): a
// class's height is its length, classes at the same time sit side by side, and the empty time
// between them shows. The days stay at the top while the hours scroll under them, and a day says
// when it has classes out of sight. A class is dragged to another time or day, or by its bottom
// edge to another length; what is dragged is the class itself, and Escape leaves it where it was.
// A finger holds a class down to pick it up. An empty half hour can be pressed where the page
// gives it something to do.
// A class is never narrower than it is read in: a day with classes side by side is wider, and where
// the week no longer fits (beside a panel on a laptop) it scrolls sideways under the hours.
// What a drop does (one class or every week, and who is told) is the page's, and the host's.
import { clockLine } from "@composable-os/pack-bookings/client";
import { ArrowDownIcon, ArrowUpIcon } from "lucide-react";
import {
  type PointerEvent as Pointer,
  type ReactNode,
  type TouchEvent as Touch,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { cn } from "../ui-utils/utils.ts";

/** What the calendar places: one class on one day. */
export interface HourItem {
  /** One of each. */
  at: string;
  /** When it starts in its own zone, "06:00". */
  starts: string;
  /** In minutes. */
  length: string;
}

type Occurrence = HourItem;

export const minutesOf = (t: string) => {
  const [h = 0, m = 0] = t.split(":").map(Number);
  return h * 60 + m;
};
const endsAt = (t: HourItem) => minutesOf(t.starts) + (Number(t.length) || 0);
const two = (n: number) => String(n).padStart(2, "0");
const clock = (t: string) => clockLine(t);
/** An hour as the side of the week says it: "6 am". */
const hourLine = (h: number) => clockLine(`${two(h % 24)}:00`).replace(":00", "");

/** The hours a timetable shows: 6 am to 8 pm, and any earlier or later class. */
export function hoursOf(times: readonly HourItem[]): [from: number, to: number] {
  return [
    Math.min(6, ...times.map((t) => Math.floor(minutesOf(t.starts) / 60))),
    Math.min(24, Math.max(20, ...times.map((t) => Math.ceil(endsAt(t) / 60)))),
  ];
}

/** A day's classes with the column each takes: those that overlap share the width. */
export function laidOut<T extends HourItem>(
  times: readonly T[],
): { item: T; column: number; of: number }[] {
  const out: { item: T; column: number; of: number }[] = [];
  let group: { item: T; column: number; of: number }[] = [];
  let until = -1;
  const close = () => {
    const of = Math.max(0, ...group.map((g) => g.column)) + 1;
    out.push(...group.map((g) => ({ ...g, of })));
    group = [];
  };
  for (const item of [...times].sort((a, b) => a.starts.localeCompare(b.starts))) {
    const start = minutesOf(item.starts);
    if (group.length && start >= until) close();
    const busy = group.filter((g) => endsAt(g.item) > start).map((g) => g.column);
    let column = 0;
    while (busy.includes(column)) column += 1;
    until = group.length ? Math.max(until, endsAt(item)) : endsAt(item);
    group.push({ item, column, of: 1 });
  }
  close();
  return out;
}

/** A drag: the pointer is followed from a press until it lifts, and Escape calls it off. */
function follow(on: { move: (e: PointerEvent) => void; up: () => void; off: () => void }) {
  const end = () => {
    removeEventListener("pointermove", on.move);
    removeEventListener("pointerup", up);
    removeEventListener("keydown", key, true);
  };
  const up = () => {
    end();
    on.up();
  };
  const key = (e: KeyboardEvent) => {
    if (e.key !== "Escape") return;
    // The drag takes this Escape: a panel open beside it stays open.
    e.preventDefault();
    e.stopPropagation();
    end();
    on.off();
  };
  addEventListener("pointermove", on.move);
  addEventListener("pointerup", up);
  addEventListener("keydown", key, true);
}

/** An hour's height, in pixels: three lines fit a class of 45 minutes, and four one of an hour. */
const HOUR = 64;
/** The space above the first hour's line. */
const TOP = 10;
/** The narrowest a class is read in, in pixels: its name on two lines, its count and its coach. */
export const LANE = 72;
/** The narrowest an empty day is, beside a panel: its name and date fit. */
const EMPTY = 56;

/** How many classes sit side by side on a day, at most. */
export const lanesOf = (times: readonly Occurrence[]) =>
  Math.max(1, ...laidOut(times).map((x) => x.of));

/**
 * The days' widths in a week: a share each, and the least each is. A day with classes side by side
 * takes more, so each class keeps its width; beside a panel an empty day gives up some of its own.
 */
export function dayWidths(days: { times: readonly Occurrence[] }[], snug: boolean) {
  if (days.length < 2) return days.map(() => ({ share: 1, least: 0 }));
  return days.map((d) => {
    const lanes = lanesOf(d.times);
    if (!d.times.length) return { share: snug ? 0.6 : 1, least: snug ? EMPTY : LANE };
    return { share: snug ? lanes : 1 + 0.25 * (lanes - 1), least: lanes * LANE };
  });
}

/** A class while it is dragged: the day it is over, and the time and length it would have. */
interface Dragged<T> {
  t: T;
  i: number;
  starts: string;
  length: string;
}

export interface CalendarDay<T extends HourItem = HourItem> {
  /** The day as its column says it: "Mon". */
  name: string;
  /** The day in full, for a screen reader: "Monday". */
  long: string;
  date: string;
  /** Today: its name is marked. */
  today?: boolean;
  times: T[];
  /** The gym is closed that day: why, or empty when no reason was given. */
  closed?: string;
}

export function HourCalendar<T extends HourItem>({
  days,
  all,
  opensAt,
  block,
  keep,
  current,
  empty,
  snug = false,
  onAdd,
  onDay,
  onClosed,
  onDrag,
  movable,
  className,
}: {
  days: CalendarDay<T>[];
  /** Every class of the week, so a day alone keeps the week's hours. */
  all: readonly T[];
  /** The start time it scrolls to first. */
  opensAt: string;
  block: (t: T, date: string, place: { height: number; narrow: boolean }) => ReactNode;
  /** Opens a day from its name; none when the day is alone. */
  onDay?: (date: string) => void;
  /** An empty half hour pressed, and where: what asks about it opens there. */
  onAdd?: (date: string, starts: string, at: { x: number; y: number }) => void;
  /** What a week with no classes at all says, over it; the week under it is still pressed. */
  empty?: ReactNode;
  /** A closed day pressed. */
  onClosed?: (date: string) => void;
  /** A time to keep in sight: the class being added. */
  keep?: string;
  /** What is open (a class, or one date of it): kept in sight where the week scrolls sideways. */
  current?: string;
  /** Beside a panel: an empty day is narrower, and so are the hours. */
  snug?: boolean;
  /** A class dropped on another time or day, or stretched to another length. */
  onDrag?: (t: T, on: string, date: string, starts: string, length: string) => void;
  /** Whether a class can be dragged: not one that has started or is off. Default every class. */
  movable?: (t: T) => boolean;
  className?: string;
}) {
  const [from, to] = hoursOf(all);
  const hours = Array.from({ length: to - from }, (_, i) => from + i);
  const yOf = (minutes: number) => TOP + ((minutes - from * 60) / 60) * HOUR;
  const side = snug ? 40 : 56;
  const widths = dayWidths(days, snug);
  const template = `${side}px ${widths.map((w) => `minmax(${w.least}px, ${w.share}fr)`).join(" ")}`;
  const columns = { gridTemplateColumns: template };
  const least = side + widths.reduce((sum, w) => sum + w.least, 0);
  const frame = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState({ top: 0, bottom: 10_000 });
  /** The hours in sight: the days' names stay over the top of what scrolls. */
  const look = () => {
    const el = frame.current;
    if (!el) return;
    const tall = el.clientHeight - (head.current?.offsetHeight ?? 0);
    setSeen((was) =>
      was.top === el.scrollTop && was.bottom === el.scrollTop + tall
        ? was
        : { top: el.scrollTop, bottom: el.scrollTop + tall },
    );
  };
  const first = Math.max(0, yOf(minutesOf(opensAt)) - HOUR / 2);
  // biome-ignore lint/correctness/useExhaustiveDependencies: measured again only when the first hour changes.
  useLayoutEffect(() => {
    const el = frame.current;
    if (!el) return;
    el.scrollTop = first;
    look();
    const watch = new ResizeObserver(look);
    watch.observe(el);
    return () => watch.disconnect();
  }, [first]);
  useLayoutEffect(() => {
    const box = frame.current;
    if (!keep || !box) return;
    const top = TOP + (minutesOf(keep) / 60 - from) * HOUR;
    const tall = box.clientHeight - (head.current?.offsetHeight ?? 0);
    if (top < box.scrollTop || top + HOUR > box.scrollTop + tall - HOUR) {
      box.scrollTop = top - HOUR;
    }
  }, [keep, from]);
  // Where the week scrolls sideways, what is open stays in sight beside the hours.
  // biome-ignore lint/correctness/useExhaustiveDependencies: again when the days' widths change.
  useLayoutEffect(() => {
    const box = frame.current;
    const open = box?.querySelector("[data-current]");
    if (!box || !open || box.scrollWidth <= box.clientWidth) return;
    const around = box.getBoundingClientRect();
    const at = open.getBoundingClientRect();
    if (at.left < around.left + side) box.scrollLeft -= around.left + side - at.left;
    else if (at.right > around.right) box.scrollLeft += at.right - around.right;
  }, [current, template]);
  const grid = useRef<HTMLDivElement>(null);
  const dropped = useRef(false);
  const [drag, setDrag] = useState<Dragged<T> | null>(null);
  /** A class follows the pointer: all of it to another time or day, or its bottom edge alone. */
  const startDrag = (e: Pointer<HTMLElement>, t: T, on: string, stretch = false) => {
    dropped.current = false;
    if (!onDrag || e.button !== 0 || e.pointerType === "touch") return;
    if (movable && !movable(t)) return;
    if (stretch) e.stopPropagation();
    const { clientX: x, clientY: y } = e;
    const scrolled = frame.current?.scrollTop ?? 0;
    const home = Math.max(
      0,
      days.findIndex((d) => d.date === on),
    );
    let last: Dragged<T> | null = null;
    follow({
      move: (m) => {
        if (!last && Math.hypot(m.clientX - x, m.clientY - y) < 6) return;
        if (!grid.current) return;
        const down = m.clientY - y + (frame.current?.scrollTop ?? 0) - scrolled;
        const by = (down / HOUR) * 60;
        if (stretch) {
          const length = Math.round((Number(t.length) + by) / 15) * 15;
          const most = to * 60 - minutesOf(t.starts);
          const kept = String(Math.min(most, Math.max(15, length)));
          last = { t, i: home, starts: t.starts, length: kept };
        } else {
          // The hours come first, then a column for each day.
          const i =
            [...grid.current.children]
              .slice(1)
              .filter((c) => c.getBoundingClientRect().left <= m.clientX).length - 1;
          const at = Math.round((minutesOf(t.starts) + by) / 15) * 15;
          const minutes = Math.min(to * 60 - 15, Math.max(from * 60, at));
          last = {
            t,
            i: Math.min(days.length - 1, Math.max(0, i)),
            starts: `${two(Math.floor(minutes / 60))}:${two(minutes % 60)}`,
            length: t.length,
          };
        }
        setDrag(last);
      },
      up: () => {
        setDrag(null);
        if (!last) return;
        dropped.current = true;
        const date = days[last.i]?.date ?? on;
        if (date !== on || last.starts !== t.starts || last.length !== t.length)
          onDrag(t, on, date, last.starts, last.length);
      },
      off: () => {
        setDrag(null);
        dropped.current = true;
      },
    });
  };
  /**
   * A finger held on a class picks it up, and it follows the finger to another time (and day,
   * where there is more than one). A finger that moves before then is scrolling.
   */
  const holding = useRef(false);
  const startHold = (e: Touch<HTMLElement>, t: T, on: string) => {
    const first = e.touches[0];
    if (!onDrag || e.touches.length !== 1 || !first) return;
    if (movable && !movable(t)) return;
    const { clientX: x, clientY: y } = first;
    const home = Math.max(
      0,
      days.findIndex((d) => d.date === on),
    );
    let last: Dragged<T> | null = null;
    const end = () => {
      clearTimeout(timer);
      holding.current = false;
      removeEventListener("touchmove", move);
      removeEventListener("touchend", up);
      removeEventListener("touchcancel", up);
      removeEventListener("contextmenu", menu);
    };
    // A finger held down picks the class up: no menu comes up over it.
    const menu = (m: Event) => m.preventDefault();
    const timer = setTimeout(() => {
      holding.current = true;
      last = { t, i: home, starts: t.starts, length: t.length };
      setDrag(last);
      navigator.vibrate?.(10);
    }, 400);
    const move = (m: TouchEvent) => {
      const at = m.touches[0];
      if (!at) return;
      if (!holding.current) {
        if (Math.hypot(at.clientX - x, at.clientY - y) > 8) end();
        return;
      }
      // The page stays still under a class that is held.
      m.preventDefault();
      if (!grid.current) return;
      const i =
        [...grid.current.children]
          .slice(1)
          .filter((c) => c.getBoundingClientRect().left <= at.clientX).length - 1;
      const to15 = Math.round((minutesOf(t.starts) + ((at.clientY - y) / HOUR) * 60) / 15) * 15;
      const minutes = Math.min(to * 60 - 15, Math.max(from * 60, to15));
      last = {
        t,
        i: Math.min(days.length - 1, Math.max(0, i)),
        starts: `${two(Math.floor(minutes / 60))}:${two(minutes % 60)}`,
        length: t.length,
      };
      setDrag(last);
    };
    const up = () => {
      const held = holding.current;
      end();
      setDrag(null);
      if (!held || !last) return;
      dropped.current = true;
      const date = days[last.i]?.date ?? on;
      if (date !== on || last.starts !== t.starts) onDrag(t, on, date, last.starts, last.length);
    };
    addEventListener("touchmove", move, { passive: false });
    addEventListener("touchend", up);
    addEventListener("touchcancel", up);
    addEventListener("contextmenu", menu);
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
  const marks = (where: "above" | "below") => (
    // No height of its own: it stays at the top or the foot of what is in sight.
    <div
      className={cn("pointer-events-none sticky z-10 h-0", where === "below" && "bottom-0")}
      style={where === "above" ? { top: head.current?.offsetHeight ?? 0 } : undefined}
    >
      <div
        className={cn("absolute inset-x-0 grid", where === "above" ? "top-1" : "bottom-1")}
        style={columns}
      >
        <span />
        {days.map((d, i) => {
          const out = edges[i]?.[where] ?? [];
          const near = where === "above" ? out.at(-1) : out[0];
          return (
            <span key={d.date} className="flex justify-center">
              {near ? (
                <button
                  type="button"
                  aria-label={`${out.length} ${where === "above" ? "earlier" : "later"} on ${d.long}`}
                  className="pointer-events-auto flex cursor-pointer whitespace-nowrap items-center gap-1 rounded-full border bg-background px-2 py-0.5 text-xs font-medium shadow-sm outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
                  onClick={() =>
                    goTo(
                      where === "above"
                        ? near.top - HOUR / 2
                        : near.bottom - (seen.bottom - seen.top) + HOUR / 2,
                    )
                  }
                >
                  {where === "above" ? (
                    <ArrowUpIcon className="size-3" />
                  ) : (
                    <ArrowDownIcon className="size-3" />
                  )}
                  {out.length} {where === "above" ? "earlier" : "later"}
                </button>
              ) : null}
            </span>
          );
        })}
      </div>
    </div>
  );
  return (
    <div className={cn("relative min-h-0 flex-1", className)}>
      {empty ? (
        <div className="pointer-events-none absolute inset-x-0 top-1/4 z-30 flex justify-center px-4">
          <div className="pointer-events-auto">{empty}</div>
        </div>
      ) : null}
      <div
        ref={frame}
        className="h-full overflow-auto overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        onScroll={look}
      >
        <div style={{ minWidth: least }}>
          <div ref={head} className="sticky top-0 z-20 grid border-b bg-background" style={columns}>
            <span className="sticky left-0 bg-background" />
            {days.map((d) => {
              const words = `${d.name} ${Number(d.date.slice(8))}`;
              const look = cn(
                "py-2 text-left text-sm font-medium whitespace-nowrap",
                snug ? "px-1" : "px-2",
                d.today && "text-primary",
              );
              return onDay ? (
                <button
                  key={d.date}
                  type="button"
                  aria-label={`Open ${d.long}`}
                  aria-current={d.today ? "date" : undefined}
                  className={cn(look, "cursor-pointer hover:underline")}
                  onClick={() => onDay(d.date)}
                >
                  {words}
                </button>
              ) : (
                <span key={d.date} aria-current={d.today ? "date" : undefined} className={look}>
                  {words}
                </span>
              );
            })}
          </div>
          {marks("above")}
          <div
            ref={grid}
            className={cn("grid", drag && "cursor-grabbing select-none")}
            style={{ ...columns, paddingTop: TOP }}
          >
            <div
              className="sticky left-0 z-10 bg-background"
              style={{ height: hours.length * HOUR }}
            >
              {hours.map((h, i) => (
                <span
                  key={h}
                  className={cn(
                    "absolute -translate-y-1/2 text-xs whitespace-nowrap text-muted-foreground",
                    snug ? "right-1" : "right-2",
                  )}
                  style={{ top: i * HOUR }}
                >
                  {hourLine(h)}
                </span>
              ))}
            </div>
            {days.map((d, n) => (
              <div key={d.date} className="relative border-l" data-day={d.date}>
                {hours
                  .flatMap((h) => [
                    `${String(h).padStart(2, "0")}:00`,
                    `${String(h).padStart(2, "0")}:30`,
                  ])
                  .map((at) =>
                    onAdd ? (
                      <button
                        key={at}
                        type="button"
                        tabIndex={-1}
                        aria-label={`Add a class on ${d.long} at ${clock(at)}`}
                        className={cn(
                          "block w-full cursor-pointer overflow-hidden px-2 text-left whitespace-nowrap text-xs text-transparent hover:bg-muted hover:text-muted-foreground",
                          at.endsWith("00") && "border-t",
                        )}
                        style={{ height: HOUR / 2 }}
                        onClick={(e) => onAdd(d.date, at, { x: e.clientX, y: e.clientY })}
                      >
                        + {clock(at)}
                      </button>
                    ) : (
                      <div
                        key={at}
                        className={cn(at.endsWith("00") && "border-t")}
                        style={{ height: HOUR / 2 }}
                      />
                    ),
                  )}
                {d.closed === undefined ? null : (
                  // A closed day takes no class: it says so wherever the hours are scrolled to.
                  <div className="absolute inset-0 z-10 bg-muted/70" data-closed={d.date}>
                    <button
                      type="button"
                      className={cn(
                        "sticky mx-1 mt-2 flex w-[calc(100%-0.5rem)] cursor-pointer flex-col rounded-sm border bg-background px-1.5 py-1 text-left text-xs outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring",
                        // Under the days' names.
                        "top-12",
                      )}
                      onClick={() => onClosed?.(d.date)}
                    >
                      <span className="font-semibold">Closed</span>
                      {d.closed ? (
                        <span className="wrap-break-word text-muted-foreground">{d.closed}</span>
                      ) : null}
                    </button>
                  </div>
                )}
                {laidOut(d.times).map(({ item, column, of }) => {
                  const height = (Math.max(20, Number(item.length) || 0) / 60) * HOUR - 2;
                  return (
                    <div
                      key={item.at}
                      className={cn(
                        "group/class absolute pl-0.5 transition-[top,height] duration-150 select-none [-webkit-touch-callout:none]",
                        snug ? "pr-0.5" : "pr-1",
                        drag?.t.at === item.at && "opacity-40",
                      )}
                      onPointerDown={(e) => startDrag(e, item, d.date)}
                      onTouchStart={(e) => startHold(e, item, d.date)}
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
                      {onDrag && (!movable || movable(item)) ? (
                        <span
                          aria-hidden
                          data-stretch={item.at}
                          className="absolute inset-x-1 bottom-0 flex h-2 cursor-ns-resize items-end justify-center max-md:hidden"
                          onPointerDown={(e) => startDrag(e, item, d.date, true)}
                        >
                          <span className="mb-0.5 h-0.5 w-5 rounded-full bg-foreground/50 opacity-0 group-hover/class:opacity-100" />
                        </span>
                      ) : null}
                    </div>
                  );
                })}
                {drag?.i === n ? (
                  // The class itself, where it would be.
                  <div
                    data-dragged
                    className="pointer-events-none absolute inset-x-0.5 z-20 rounded-sm shadow-lg ring-2 ring-foreground"
                    style={{
                      top: yOf(minutesOf(drag.starts)) - TOP + 1,
                      height: (Number(drag.length) / 60) * HOUR - 2,
                    }}
                  >
                    {block({ ...drag.t, starts: drag.starts, length: drag.length }, d.date, {
                      height: (Number(drag.length) / 60) * HOUR - 2,
                      narrow: false,
                    })}
                  </div>
                ) : null}
              </div>
            ))}
          </div>
          {marks("below")}
        </div>
      </div>
    </div>
  );
}

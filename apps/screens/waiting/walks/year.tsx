// The months ahead, above the week (the click-through): a row for each class and a column for each
// week, with what it trains as bars. Press a week's date and the calendar below goes to it; press an
// empty week and something new starts there; pull a bar's end to make it longer or shorter.
import { cn } from "@composable-os/ui/lib/utils";
import { type PointerEvent as Pointer, useRef, useState } from "react";
import { hexOf, inkOn } from "./looks.ts";
import {
  addDays,
  type Block,
  dateLine,
  endOf,
  type Gym,
  type GymClass,
  mondayOf,
  TODAY,
  toWrite,
  weeksBetween,
} from "./model.ts";

export function Year({
  gym,
  from,
  weeks,
  week,
  current,
  onWeek,
  onClass,
  onStart,
  onStretch,
  onLength,
}: {
  gym: Gym;
  /** The first Monday shown, how many weeks, and the week the calendar is on. */
  from: string;
  weeks: number;
  week: string;
  /** The stretch whose card is open. */
  current?: string;
  onWeek: (monday: string) => void;
  onClass: (cls: string) => void;
  onStart: (cls: string, monday: string) => void;
  onStretch: (cls: string, block: string, monday: string) => void;
  onLength: (cls: string, block: string, weeks: number) => void;
}) {
  const mondays = Array.from({ length: weeks }, (_, i) => addDays(from, 7 * i));
  const until = addDays(from, 7 * weeks);
  const at = (date: string) => Math.min(weeks, Math.max(0, weeksBetween(from, date)));
  const place = (a: string, b: string) => ({
    left: `calc(${(at(a) / weeks) * 100}% + 1px)`,
    width: `calc(${((at(b) - at(a)) / weeks) * 100}% - 2px)`,
  });
  const rows = useRef<HTMLDivElement>(null);
  const [pull, setPull] = useState<{ block: string; weeks: number } | null>(null);

  /** The end of a bar follows the pointer, a week at a time. */
  const startPull = (e: Pointer<HTMLElement>, c: GymClass, b: Block, end: string) => {
    e.preventDefault();
    e.stopPropagation();
    const line = e.currentTarget.closest("[data-line]");
    const wide = line?.getBoundingClientRect().width ?? 1;
    const had = weeksBetween(b.from, end);
    const x = e.clientX;
    const to = (now: number) => Math.max(1, had + Math.round(((now - x) / wide) * weeks));
    let last = had;
    const move = (m: PointerEvent) => {
      last = to(m.clientX);
      setPull({ block: b.id, weeks: last });
    };
    const up = () => {
      removeEventListener("pointermove", move);
      removeEventListener("pointerup", up);
      setPull(null);
      if (last !== had) onLength(c.id, b.id, last);
    };
    addEventListener("pointermove", move);
    addEventListener("pointerup", up);
  };

  const columns = { gridTemplateColumns: `repeat(${weeks}, minmax(0, 1fr))` };
  const row = "grid grid-cols-[9rem_minmax(0,1fr)] max-md:grid-cols-1";
  return (
    <div className="flex max-h-[42vh] shrink-0 flex-col border-b max-md:max-h-none max-md:border-b-0">
      <div className={cn(row, "shrink-0")}>
        <span className="max-md:hidden" />
        <div className="grid" style={columns}>
          {mondays.map((m, i) => {
            const month = i === 0 || Number(m.slice(8)) <= 7;
            const dense = weeks > 30;
            return (
              <button
                key={m}
                type="button"
                aria-label={`Week of ${dateLine(m)}`}
                aria-pressed={m === week}
                className="relative flex h-10 cursor-pointer flex-col justify-end outline-none focus-visible:ring-2 focus-visible:ring-ring"
                onClick={() => onWeek(m)}
              >
                {month ? (
                  <span className="absolute top-0 left-1 text-xs font-semibold whitespace-nowrap">
                    {new Date(`${m}T12:00:00Z`).toLocaleDateString("en-AU", {
                      month: "short",
                      timeZone: "UTC",
                    })}
                  </span>
                ) : null}
                <span
                  className={cn(
                    "mx-px rounded-sm py-0.5 text-center text-xs tabular-nums hover:bg-muted",
                    dense && "text-[0.625rem]",
                    m === week
                      ? "bg-foreground font-semibold text-background hover:bg-foreground"
                      : m === mondayOf(TODAY)
                        ? "font-bold"
                        : "text-muted-foreground",
                  )}
                >
                  {Number(m.slice(8))}
                </span>
              </button>
            );
          })}
        </div>
      </div>
      <div ref={rows} className="min-h-0 overflow-y-auto pb-2">
        {gym.classes.map((c) => {
          const hex = hexOf(c);
          const ends = c.blocks.map((_, i) => endOf(c.blocks, i));
          const gaps = ends.flatMap((end, i) => {
            const to = c.blocks[i + 1]?.from ?? until;
            return end && end < to && to > from && end < until ? [{ from: end, to }] : [];
          });
          return (
            <div key={c.id} className={cn(row, "max-md:pt-2")}>
              <button
                type="button"
                className="flex min-w-0 cursor-pointer items-center gap-2 pr-2 text-left text-sm font-medium outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                data-at={`class-${c.id}`}
                onClick={() => onClass(c.id)}
              >
                <span className="size-3 shrink-0 rounded-xs" style={{ backgroundColor: hex }} />
                <span className="truncate">{c.name || "New class"}</span>
              </button>
              <div className="relative h-9" data-line>
                <div className="absolute inset-0 grid" style={columns}>
                  {mondays.map((m) => (
                    <button
                      key={m}
                      type="button"
                      tabIndex={-1}
                      aria-label={`${c.name} from ${dateLine(m)}`}
                      className={cn(
                        "flex cursor-pointer items-center outline-none hover:bg-muted",
                        m === week && "bg-accent",
                      )}
                      onClick={() => onStart(c.id, m)}
                    >
                      {c.blocks.length ? null : (
                        <span
                          className="h-0.5 w-full opacity-40"
                          style={{ backgroundColor: hex }}
                        />
                      )}
                    </button>
                  ))}
                </div>
                {gaps.map((g) => (
                  <button
                    key={g.from}
                    type="button"
                    aria-label={`Nothing planned for ${c.name} from ${dateLine(g.from)}`}
                    className={cn(
                      "absolute top-1 h-7 cursor-pointer truncate rounded-sm border border-dashed bg-background px-2 text-left text-xs text-muted-foreground outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring",
                      // Only a gap that is nearly here is a worry.
                      weeksBetween(TODAY, g.from) < 4 &&
                        "border-destructive/60 font-medium text-destructive",
                    )}
                    style={place(g.from, g.to)}
                    onClick={() => onStart(c.id, g.from)}
                  >
                    Nothing planned
                  </button>
                ))}
                {c.blocks.map((b, i) => {
                  const pulled = pull?.block === b.id ? pull.weeks : null;
                  const end = pulled ? addDays(b.from, 7 * pulled) : (ends[i] ?? until);
                  if (b.from >= until || end <= from) return null;
                  const left = toWrite(c, b);
                  const span = pulled
                    ? `${pulled} weeks, to ${dateLine(addDays(end, -1))}`
                    : b.name || "Training";
                  return (
                    <div
                      key={b.id}
                      className={cn("absolute top-1 h-7", pulled && "z-10")}
                      style={place(b.from, end)}
                    >
                      <button
                        type="button"
                        data-at={`stretch-${b.id}`}
                        title={`${b.name || "Training"}, ${dateLine(b.from)}${ends[i] ? ` to ${dateLine(addDays(end, -1))}` : ", no end"}`}
                        className={cn(
                          "flex h-full w-full cursor-pointer items-center justify-between gap-2 overflow-hidden rounded-sm pr-3 pl-2 text-left text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring",
                          current === b.id && "ring-2 ring-foreground",
                        )}
                        style={{ backgroundColor: hex, color: inkOn(hex) }}
                        onClick={(e) => {
                          const line = e.currentTarget
                            .closest("[data-line]")
                            ?.getBoundingClientRect();
                          const n = line
                            ? Math.floor(((e.clientX - line.left) / line.width) * weeks)
                            : 0;
                          const pressed = addDays(from, 7 * n);
                          onStretch(c.id, b.id, e.clientX && pressed > b.from ? pressed : b.from);
                        }}
                      >
                        <span className="truncate font-semibold">{span}</span>
                        {left && !pulled && at(end) - at(b.from) > (weeks * 7) / 26 ? (
                          <span className="min-w-0 shrink-[4] truncate">{left}</span>
                        ) : null}
                      </button>
                      {end < until || pulled ? (
                        <span
                          aria-hidden
                          className="absolute inset-y-0 right-0 flex w-3 cursor-ew-resize touch-none items-center justify-center"
                          onPointerDown={(e) => startPull(e, c, b, end)}
                        >
                          <span
                            className="h-3.5 w-0.5 rounded-full opacity-70"
                            style={{ backgroundColor: inkOn(hex) }}
                          />
                        </span>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

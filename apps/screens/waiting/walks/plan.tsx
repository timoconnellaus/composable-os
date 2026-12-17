// The plan (the click-through): the weeks across, and down the side each stream with its classes.
// A class's bars are what it trains. Press a stream or a class and its sheet opens; press an empty
// week and something new starts there; pull a bar's end to make it longer or shorter.
import { Button } from "@composable-os/ui/components/button";
import { cn } from "@composable-os/ui/lib/utils";
import { PlusIcon } from "lucide-react";
import { type PointerEvent as Pointer, useState } from "react";
import { hexOf, inkOn } from "./looks.ts";
import {
  addDays,
  type Block,
  dateLine,
  endOf,
  type Gym,
  type GymClass,
  lookOf,
  mondayOf,
  stillOn,
  TODAY,
  timesIn,
  toWrite,
  weeksBetween,
  whenOf,
} from "./model.ts";
import { ClassIcon } from "./parts.tsx";

export function Plan({
  gym,
  from,
  weeks,
  current,
  onWeek,
  onStream,
  onClass,
  onAddStream,
  onAddClass,
  onStart,
  onLength,
  next = "",
}: {
  gym: Gym;
  /** The first Monday shown, and how many weeks. */
  from: string;
  weeks: number;
  /** The class or stream whose sheet is open. */
  current: string;
  onWeek: (monday: string) => void;
  onStream: (id: string) => void;
  onClass: (id: string, block?: string) => void;
  onAddStream: () => void;
  onAddClass: (stream: string) => void;
  onStart: (cls: string, monday: string) => void;
  onLength: (cls: string, block: string, weeks: number) => void;
  /** What an empty stretch adds, as its button. Without it, it says nothing is planned. */
  next?: string;
}) {
  const mondays = Array.from({ length: weeks }, (_, i) => addDays(from, 7 * i));
  const until = addDays(from, 7 * weeks);
  const at = (date: string) => Math.min(weeks, Math.max(0, weeksBetween(from, date)));
  const place = (a: string, b: string) => ({
    left: `calc(${(at(a) / weeks) * 100}% + 1px)`,
    width: `calc(${((at(b) - at(a)) / weeks) * 100}% - 2px)`,
  });
  const [pull, setPull] = useState<{ block: string; weeks: number } | null>(null);

  /** The end of a bar follows the pointer, a week at a time. */
  const startPull = (e: Pointer<HTMLElement>, c: GymClass, b: Block, end: string) => {
    e.preventDefault();
    e.stopPropagation();
    const line = e.currentTarget.closest("[data-line]");
    const wide = line?.getBoundingClientRect().width ?? 1;
    const had = weeksBetween(b.from, end);
    const x = e.clientX;
    let last = had;
    const move = (m: PointerEvent) => {
      last = Math.max(1, had + Math.round(((m.clientX - x) / wide) * weeks));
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
  const row = "grid grid-cols-[13rem_minmax(0,1fr)] max-md:grid-cols-1";
  const ring = "outline-none focus-visible:ring-2 focus-visible:ring-ring";

  const classRow = (c: GymClass) => {
    const hex = hexOf(lookOf(gym, c));
    const ends = c.blocks.map((_, i) => endOf(c.blocks, i));
    const gaps = ends.flatMap((end, i) => {
      const to = c.blocks[i + 1]?.from ?? until;
      return end && end < to && to > from && end < until ? [{ from: end, to }] : [];
    });
    const soon = gym.times.filter((t) => t.cls === c.id && (!t.until || t.until > TODAY));
    const now = timesIn(gym, c.id, from > TODAY ? from : TODAY);
    return (
      <div
        key={c.id}
        className={cn(row, "max-md:pt-2", current === c.id && "bg-accent max-md:bg-transparent")}
      >
        <button
          type="button"
          className={cn(
            "flex min-w-0 cursor-pointer flex-col justify-center pr-2 pl-8 text-left hover:bg-muted max-md:pl-0",
            ring,
          )}
          onClick={() => onClass(c.id)}
        >
          <span className="w-full truncate text-sm font-medium">{c.name || "New class"}</span>
          <span className="w-full truncate text-xs text-muted-foreground">
            {whenOf(now.length ? now : soon)}
          </span>
        </button>
        <div className="relative h-11" data-line>
          <div className="absolute inset-0 grid" style={columns}>
            {mondays.map((m) => (
              <button
                key={m}
                type="button"
                tabIndex={-1}
                aria-label={`${c.name} from ${dateLine(m)}`}
                className="group flex cursor-pointer items-center justify-center border-l border-border/50 text-muted-foreground outline-none hover:bg-muted"
                onClick={() => onStart(c.id, m)}
              >
                <PlusIcon className="size-3.5 opacity-0 group-hover:opacity-100" />
              </button>
            ))}
          </div>
          {gaps.map((g) => (
            <button
              key={g.from}
              type="button"
              aria-label={`${next || "Nothing planned"} for ${c.name} from ${dateLine(g.from)}`}
              className={cn(
                "absolute top-1.5 h-8 cursor-pointer truncate rounded-sm border border-dashed bg-background px-2 text-left text-xs text-muted-foreground hover:bg-muted",
                ring,
                // Only a gap that is nearly here is a worry.
                weeksBetween(TODAY, g.from) < 4 &&
                  "border-destructive/60 font-medium text-destructive",
              )}
              style={place(g.from, g.to)}
              onClick={() => onStart(c.id, g.from)}
            >
              {next ? (
                <span className="flex items-center gap-1 font-medium">
                  <PlusIcon className="size-4 shrink-0" />
                  <span className="truncate">{next}</span>
                </span>
              ) : (
                "Nothing planned"
              )}
            </button>
          ))}
          {c.blocks.map((b, i) => {
            const pulled = pull?.block === b.id ? pull.weeks : null;
            const end = pulled ? addDays(b.from, 7 * pulled) : (ends[i] ?? until);
            if (b.from >= until || end <= from) return null;
            const left = toWrite(c, b);
            return (
              <div
                key={b.id}
                className={cn("absolute top-1.5 h-8", pulled && "z-10")}
                style={place(b.from, end)}
              >
                <button
                  type="button"
                  data-block={b.id}
                  title={`${b.name || "Training"}, ${dateLine(b.from)}${ends[i] ? ` to ${dateLine(addDays(end, -1))}` : ", no end"}`}
                  className={cn(
                    "flex h-full w-full cursor-pointer items-center justify-between gap-2 overflow-hidden rounded-sm pr-3 pl-2 text-left text-xs",
                    ring,
                  )}
                  style={{ backgroundColor: hex, color: inkOn(hex) }}
                  onClick={() => onClass(c.id, b.id)}
                >
                  <span className="truncate font-semibold">
                    {pulled
                      ? `${pulled} weeks, to ${dateLine(addDays(end, -1))}`
                      : b.name || "Training"}
                  </span>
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
  };

  const classes = stillOn(gym, from < TODAY ? from : TODAY);
  const loose = classes.filter((c) => !gym.streams.some((s) => s.id === c.stream));
  return (
    <div className="min-h-0 flex-1 overflow-y-auto pb-8">
      <div className={cn(row, "sticky top-0 z-20 border-b bg-background")}>
        <span className="max-md:hidden" />
        <div className="grid" style={columns}>
          {mondays.map((m, i) => (
            <button
              key={m}
              type="button"
              aria-label={`Week of ${dateLine(m)}`}
              title="Open in the calendar"
              className={cn("relative flex h-11 cursor-pointer flex-col justify-end pb-1", ring)}
              onClick={() => onWeek(m)}
            >
              {i === 0 || Number(m.slice(8)) <= 7 ? (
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
                  weeks > 30 && "text-[0.625rem]",
                  m === mondayOf(TODAY)
                    ? "bg-foreground font-semibold text-background hover:bg-foreground"
                    : "text-muted-foreground",
                )}
              >
                {Number(m.slice(8))}
              </span>
            </button>
          ))}
        </div>
      </div>
      {gym.streams.map((s) => (
        <section key={s.id} aria-label={s.name} className="border-b pb-2">
          <div
            className={cn(
              "flex items-center justify-between gap-2 pt-2",
              current === s.id && "bg-accent",
            )}
          >
            <button
              type="button"
              className={cn(
                "flex min-w-0 cursor-pointer items-center gap-2 rounded-sm py-1 pr-2 text-left hover:underline",
                ring,
              )}
              onClick={() => onStream(s.id)}
            >
              <ClassIcon look={s} />
              <span className="truncate font-semibold">{s.name || "New stream"}</span>
            </button>
            <Button
              variant="ghost"
              size="sm"
              className="text-muted-foreground"
              aria-label={`Add a class to ${s.name}`}
              onClick={() => onAddClass(s.id)}
            >
              <PlusIcon />
              Add class
            </Button>
          </div>
          {classes.filter((c) => c.stream === s.id).map(classRow)}
        </section>
      ))}
      {loose.length ? (
        <section aria-label="No stream" className="border-b py-2">
          {loose.map(classRow)}
        </section>
      ) : null}
      <Button variant="outline" className="mt-3 h-9" onClick={onAddStream}>
        <PlusIcon />
        Add stream
      </Button>
    </div>
  );
}

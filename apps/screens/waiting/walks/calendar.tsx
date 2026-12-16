// A timetable on a true hour scale (the click-through): a class's height is its length, classes at
// the same time sit side by side, and the empty time between them shows. An empty half hour adds a
// class there.
import { cn } from "@composable-os/ui/lib/utils";
import type { ReactNode } from "react";
import { clock, hourLine, hoursOf, LONG, laidOut, minutesOf, type WeeklyTime } from "./model.ts";

/** An hour's height, in pixels: four lines fit a class of an hour. */
const HOUR = 84;

export interface CalendarDay {
  name: string;
  i: number;
  date: string;
  times: WeeklyTime[];
}

export function Calendar({
  days,
  all,
  block,
  onAdd,
  onDay,
}: {
  days: CalendarDay[];
  /** Every class of the week, so a day alone keeps the week's hours. */
  all: WeeklyTime[];
  /** A class drawn in its place; `narrow` when it shares its width. */
  block: (t: WeeklyTime, date: string, place: { height: number; narrow: boolean }) => ReactNode;
  /** Opens a day from its name; none when the day is alone. */
  onDay?: (date: string) => void;
  onAdd: (day: number, at: string) => void;
}) {
  const [from, to] = hoursOf(all);
  const hours = Array.from({ length: to - from }, (_, i) => from + i);
  const columns = { gridTemplateColumns: `3.5rem repeat(${days.length}, minmax(0, 1fr))` };
  return (
    <div>
      {onDay ? (
        <div className="sticky top-0 z-20 grid border-b bg-background" style={columns}>
          <span />
          {days.map((d) => (
            <button
              key={d.name}
              type="button"
              aria-label={`Open ${LONG[d.i]}`}
              className="cursor-pointer px-2 py-2 text-left text-sm font-medium hover:underline"
              onClick={() => onDay(d.date)}
            >
              {d.name} {Number(d.date.slice(8))}
            </button>
          ))}
        </div>
      ) : null}
      <div className="grid pt-2" style={columns}>
        <div className="relative" style={{ height: hours.length * HOUR }}>
          {hours.map((h, i) => (
            <span
              key={h}
              className="absolute right-2 -translate-y-1/2 text-xs text-muted-foreground"
              style={{ top: i * HOUR }}
            >
              {hourLine(h)}
            </span>
          ))}
        </div>
        {days.map((d) => (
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
                    "block w-full cursor-pointer px-2 text-left text-xs text-transparent hover:bg-muted hover:text-muted-foreground",
                    at.endsWith("00") && "border-t",
                  )}
                  style={{ height: HOUR / 2 }}
                  onClick={() => onAdd(d.i, at)}
                >
                  + {clock(at)}
                </button>
              ))}
            {laidOut(d.times).map(({ item, column, of }) => {
              const height = (Math.max(20, Number(item.length) || 0) / 60) * HOUR - 2;
              return (
                <div
                  key={item.id}
                  className="absolute pr-1 pl-0.5"
                  style={{
                    top: ((minutesOf(item.starts) - from * 60) / 60) * HOUR + 1,
                    height,
                    left: `${(column / of) * 100}%`,
                    width: `${100 / of}%`,
                  }}
                >
                  {block(item, d.date, { height, narrow: of > 1 && days.length > 1 })}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

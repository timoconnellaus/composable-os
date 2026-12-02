// The calendar of scheduled things (stage 86 step 2, U35: the calendar with its roll): a week of
// classes, appointments, shifts or an event's sessions, each a block at its time, opening on
// today. On a laptop it is seven columns against the hours of the day, today's marked and a line
// at now. On a phone it is a strip of the seven days and the chosen day's things as rows, because
// seven columns cannot be read at 390 wide (U10, U34.7). Pressing a block or a row opens it where
// the person is (its roll, in a sheet): the caller's `onOpen`.
//
// It lays out and nothing more. The caller says which day each thing is on and its minutes of
// that day (in the business's zone), draws a block's and a row's contents, and gives every word,
// date and clock time from its message file and the display helpers (U32).
import { Button } from "@composable-os/ui/components/button";
import { cn } from "@composable-os/ui/lib/utils";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import type * as React from "react";

/** One of the week's days, in the business's zone. */
export interface WeekCalendarDay {
  /** YYYY-MM-DD. */
  date: string;
  /** "Mon". */
  weekday: string;
  /** "2". */
  day: string;
  /** The day in full, for a screen reader: "Monday 2 December". */
  label: string;
  today?: boolean;
}

/** One scheduled thing: the day it is on and its minutes of that day. */
export interface WeekCalendarEvent {
  id: string;
  /** The day it starts on, YYYY-MM-DD, one of `days`. */
  date: string;
  /** Minutes from midnight it starts and ends at (an end past midnight is cut at it). */
  start: number;
  end: number;
}

export interface WeekCalendarProps<E extends WeekCalendarEvent> {
  /** The calendar's name for a screen reader: "Timetable". */
  label: string;
  /** The week in words: "1 – 7 December". */
  title: string;
  days: readonly WeekCalendarDay[];
  events: readonly E[];
  /** The day a phone shows. */
  selected: string;
  onSelectedChange: (date: string) => void;
  onPrev: () => void;
  onNext: () => void;
  onToday: () => void;
  /** "Previous week", "Next week", "Today". */
  prevLabel: string;
  nextLabel: string;
  todayLabel: string;
  /** An hour of the day as the gutter says it: `(minute) => "6 am"`. */
  hourLabel: (minute: number) => string;
  /** The minute of today it is now, for the line across today's column. */
  now?: number | null;
  /** A block's contents (its name, who takes it, where, how full). */
  renderEvent: (event: E) => React.ReactNode;
  /** A block's name for a screen reader: "HIIT, 5:30 pm, 12 of 16 booked". */
  eventLabel: (event: E) => string;
  /** A phone's row for it (a `WorkRow`). */
  renderRow: (event: E) => React.ReactNode;
  onOpen: (event: E) => void;
  /** Drawn quiet: over, or cancelled. */
  quiet?: (event: E) => boolean;
  /** A phone's words for a day with nothing on. */
  emptyDay: React.ReactNode;
  /** Drawn in place of the week when nothing is on in it (an empty state for this screen). */
  empty?: React.ReactNode;
  /** More controls at the end of the bar ("Add a class"). */
  actions?: React.ReactNode;
  className?: string;
}

/** The height of an hour, in pixels: a 45-minute class holds three lines. */
const HOUR = 80;
/** The least a block is drawn at, so a short thing can still be read and pressed. */
const MIN_BLOCK = 44;

interface Placed<E> {
  event: E;
  /** Its lane among the things it overlaps, and how many lanes they take. */
  lane: number;
  lanes: number;
}

/** A day's things side by side where they overlap, each group sharing the column's width. */
export function placeDay<E extends WeekCalendarEvent>(events: readonly E[]): Placed<E>[] {
  const sorted = [...events].sort((a, b) => a.start - b.start || a.end - b.end);
  const placed: Placed<E>[] = [];
  let group: { event: E; lane: number }[] = [];
  let groupEnd = -1;
  const flush = () => {
    const lanes = group.reduce((most, g) => Math.max(most, g.lane + 1), 0);
    for (const g of group) placed.push({ event: g.event, lane: g.lane, lanes });
    group = [];
  };
  for (const event of sorted) {
    if (group.length && event.start >= groupEnd) flush();
    const taken = new Set(group.filter((g) => g.event.end > event.start).map((g) => g.lane));
    let lane = 0;
    while (taken.has(lane)) lane += 1;
    group.push({ event, lane });
    groupEnd = Math.max(groupEnd, event.end, event.start + 1);
  }
  flush();
  return placed;
}

/** The hours the grid shows: from the earliest start to the latest end, six in the morning to eight at night at least. */
export function hoursOf(events: readonly WeekCalendarEvent[]): { from: number; to: number } {
  let from = 6 * 60;
  let to = 20 * 60;
  for (const event of events) {
    from = Math.min(from, Math.floor(event.start / 60) * 60);
    to = Math.max(to, Math.ceil(Math.min(event.end, 24 * 60) / 60) * 60);
  }
  return { from: Math.max(0, from), to: Math.min(24 * 60, to) };
}

export function WeekCalendar<E extends WeekCalendarEvent>({
  label,
  title,
  days,
  events,
  selected,
  onSelectedChange,
  onPrev,
  onNext,
  onToday,
  prevLabel,
  nextLabel,
  todayLabel,
  hourLabel,
  now = null,
  renderEvent,
  eventLabel,
  renderRow,
  onOpen,
  quiet,
  emptyDay,
  empty,
  actions,
  className,
}: WeekCalendarProps<E>) {
  const { from, to } = hoursOf(events);
  const hours: number[] = [];
  for (let minute = from; minute < to; minute += 60) hours.push(minute);
  const height = (hours.length * HOUR) / 16;
  const top = (minute: number) => ((minute - from) / 60) * HOUR;
  const byDay = new Map<string, E[]>();
  for (const event of events) {
    const list = byDay.get(event.date);
    if (list) list.push(event);
    else byDay.set(event.date, [event]);
  }
  const nothing = Boolean(empty) && events.length === 0;
  const chosen = days.find((d) => d.date === selected) ?? days[0];
  const chosenEvents = [...(chosen ? (byDay.get(chosen.date) ?? []) : [])].sort(
    (a, b) => a.start - b.start,
  );

  return (
    <section
      aria-label={label}
      data-slot="week-calendar"
      className={cn("grid min-w-0 gap-3", className)}
    >
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-auto text-lg font-semibold tracking-tight" aria-live="polite">
          {title}
        </h2>
        <div className="flex items-center gap-1">
          <Button variant="outline" size="sm" className="max-sm:h-11" onClick={onToday}>
            {todayLabel}
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            className="max-sm:size-11"
            aria-label={prevLabel}
            onClick={onPrev}
          >
            <ChevronLeftIcon />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            className="max-sm:size-11"
            aria-label={nextLabel}
            onClick={onNext}
          >
            <ChevronRightIcon />
          </Button>
        </div>
        {actions}
      </div>

      {nothing ? empty : null}

      {/* A phone: the seven days in a strip, then the chosen day's things as rows. */}
      <div
        className={cn("grid gap-2 sm:hidden", nothing && "hidden")}
        data-slot="week-calendar-phone"
      >
        <div className="grid grid-cols-7 gap-1">
          {days.map((day) => {
            const on = day.date === chosen?.date;
            const has = (byDay.get(day.date)?.length ?? 0) > 0;
            return (
              <button
                key={day.date}
                type="button"
                aria-label={day.label}
                aria-pressed={on}
                data-today={day.today || undefined}
                className={cn(
                  "flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-lg text-xs outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
                  on ? "bg-primary text-primary-foreground" : "hover:bg-accent",
                  !on && day.today && "font-semibold text-primary",
                  !on && !day.today && "text-muted-foreground",
                )}
                onClick={() => onSelectedChange(day.date)}
              >
                <span>{day.weekday}</span>
                <span className={cn("text-base tabular-nums", !on && "text-foreground")}>
                  {day.day}
                </span>
                <span
                  aria-hidden
                  className={cn(
                    "size-1 rounded-full",
                    has ? (on ? "bg-primary-foreground" : "bg-muted-foreground/60") : "",
                  )}
                />
              </button>
            );
          })}
        </div>
        {chosenEvents.length ? (
          <ul className="divide-y rounded-xl border" aria-label={chosen?.label}>
            {chosenEvents.map((event) => renderRow(event))}
          </ul>
        ) : (
          emptyDay
        )}
      </div>

      {/* A laptop: seven columns against the hours. */}
      <div
        className={cn(
          "hidden overflow-hidden rounded-xl border bg-card",
          nothing ? "" : "sm:block",
        )}
        data-slot="week-calendar-grid"
      >
        <div className="grid grid-cols-[3.5rem_repeat(7,minmax(0,1fr))] border-b">
          <span />
          {days.map((day) => (
            <div
              key={day.date}
              role="presentation"
              className="flex items-baseline justify-center gap-1.5 border-l px-1 py-2 text-xs text-muted-foreground"
            >
              <span>{day.weekday}</span>
              <span
                className={cn(
                  "inline-flex size-6 items-center justify-center rounded-full text-sm tabular-nums",
                  day.today
                    ? "bg-primary font-semibold text-primary-foreground"
                    : "text-foreground",
                )}
              >
                {day.day}
              </span>
            </div>
          ))}
        </div>
        <div
          className="grid grid-cols-[3.5rem_repeat(7,minmax(0,1fr))]"
          style={{ height: `${height}rem` }}
        >
          <div className="relative" aria-hidden>
            {hours.map((minute) => (
              <span
                key={minute}
                className="absolute right-2 -translate-y-1/2 text-[0.6875rem] text-muted-foreground tabular-nums first:translate-y-0.5"
                style={{ top: `${top(minute) / 16}rem` }}
              >
                {hourLabel(minute)}
              </span>
            ))}
          </div>
          {days.map((day) => (
            <ul
              key={day.date}
              aria-label={day.label}
              data-today={day.today || undefined}
              className={cn("relative border-l", day.today && "bg-primary/[0.03]")}
              style={{
                backgroundImage: "linear-gradient(to bottom, var(--border) 1px, transparent 1px)",
                backgroundSize: `100% ${HOUR / 16}rem`,
                backgroundPositionY: "-1px",
              }}
            >
              {placeDay(byDay.get(day.date) ?? []).map(({ event, lane, lanes }) => {
                const start = Math.max(event.start, from);
                const end = Math.min(Math.max(event.end, start + 1), to);
                const dim = quiet?.(event) ?? false;
                return (
                  <li
                    key={event.id}
                    className="absolute p-px"
                    style={{
                      top: `${top(start) / 16}rem`,
                      height: `${Math.max(top(end) - top(start), MIN_BLOCK) / 16}rem`,
                      left: `${(lane / lanes) * 100}%`,
                      width: `${100 / lanes}%`,
                    }}
                  >
                    <button
                      type="button"
                      aria-label={eventLabel(event)}
                      data-quiet={dim || undefined}
                      className={cn(
                        "flex size-full flex-col items-stretch overflow-hidden rounded-md border-l-2 px-1.5 py-1 text-left text-xs leading-4 outline-none transition-colors duration-100 focus-visible:ring-[3px] focus-visible:ring-ring/50",
                        dim
                          ? "border-border bg-muted/60 text-muted-foreground hover:bg-muted"
                          : "border-primary bg-primary/10 hover:bg-primary/15",
                      )}
                      onClick={() => onOpen(event)}
                    >
                      {renderEvent(event)}
                    </button>
                  </li>
                );
              })}
              {day.today && now !== null && now >= from && now <= to ? (
                <li
                  aria-hidden
                  className="pointer-events-none absolute inset-x-0 z-10 flex items-center"
                  style={{ top: `${top(now) / 16}rem` }}
                >
                  <span className="-ml-1 size-2 rounded-full bg-primary" />
                  <span className="h-px flex-1 bg-primary" />
                </li>
              ) : null}
            </ul>
          ))}
        </div>
      </div>
    </section>
  );
}

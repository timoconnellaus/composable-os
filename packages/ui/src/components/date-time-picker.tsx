"use client";

import {
  addDays,
  addMonths,
  dateIn,
  formatClockValue,
  formatDay,
  formatMonth,
  momentIn,
  parseClock,
  timeIn,
  todayIn,
  weekOf,
} from "@composable-os/client";
import { Button } from "@composable-os/ui/components/button";
import { Checkbox } from "@composable-os/ui/components/checkbox";
import { Input } from "@composable-os/ui/components/input";
import { Label } from "@composable-os/ui/components/label";
import { Popover, PopoverContent, PopoverTrigger } from "@composable-os/ui/components/popover";
import { cn } from "@composable-os/ui/lib/utils";
import { CalendarIcon, ChevronLeftIcon, ChevronRightIcon, ClockIcon } from "lucide-react";
import * as React from "react";

// Ours, not shadcn's: picking a day, a time, a moment or a span of either (UI rules U34.1 and
// U34.9). What is picked reads in words on the button ("Wed 2 Dec, 6:00 pm"), never as the
// browser's dd/mm/yyyy and --:-- boxes; a day is pressed on a month, a time pressed from a list or
// typed as people write one ("6pm"). Times are the business's (the page's zone, `setDisplayZone`)
// unless a `zone` is named, and no zone is ever shown.
//
//   DatePicker           a day                `2026-12-02`
//   TimePicker           a time of day        `18:00`
//   DateTimePicker       a moment             an ISO instant
//   DateRangePicker      a span of days       `{ from, to }`, either end open
//   DateTimeRangePicker  a start and an end   two ISO instants, or whole days ("All day")
//
// Each takes `name` (two for a span) for a form read with FormData: the value goes in a hidden
// field, as the host takes it. `pnpm lint` refuses an `<input>` of type date, time or
// datetime-local in a screen (`scripts/check-shared-parts.mjs`).

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

/** `2026-12-02` as "Wed 2 Dec"; with its year when that is not this one. */
function dayWords(date: string, today: string): string {
  return formatDay(date, { weekday: "short", year: date.slice(0, 4) !== today.slice(0, 4) });
}

const clamp = (date: string, min?: string, max?: string) =>
  min && date < min ? min : max && date > max ? max : date;

/** A value held by the caller (`value`) or, with none given, here (`defaultValue`). */
function useValue<T>(
  value: T | undefined,
  defaultValue: T,
  onValueChange: ((value: T) => void) | undefined,
): [T, (next: T) => void] {
  const [own, setOwn] = React.useState(defaultValue);
  const set = (next: T) => {
    if (value === undefined) setOwn(next);
    onValueChange?.(next);
  };
  return [value === undefined ? own : value, set];
}

// --- A month to press a day on -----------------------------------------------------------------

function Month({
  label,
  shown,
  onShownChange,
  selected,
  span,
  onPick,
  min,
  max,
  today,
}: {
  /** What the day is, for a screen reader: "Due date". */
  label: string;
  /** The day the month is opened on and the arrow keys move from. */
  shown: string;
  onShownChange: (date: string) => void;
  /** The day picked, if one is. */
  selected?: string | undefined;
  /** A span of days to mark, first and last picked. */
  span?: { from: string; to: string } | undefined;
  onPick: (date: string) => void;
  min?: string | undefined;
  max?: string | undefined;
  today: string;
}) {
  const grid = React.useRef<HTMLDivElement>(null);
  // Moved by the keyboard: focus follows to the day now shown, once it is drawn.
  const follow = React.useRef(false);
  React.useEffect(() => {
    if (!follow.current) return;
    follow.current = false;
    grid.current?.querySelector<HTMLElement>(`[data-day="${shown}"]`)?.focus();
  });

  const month = shown.slice(0, 7);
  const first = weekOf(`${month}-01`);
  const weeks = Array.from({ length: 6 }, (_, week) =>
    Array.from({ length: 7 }, (_, day) => addDays(first, week * 7 + day)),
  ).filter((week, i) => i < 4 || week.some((day) => day.startsWith(month)));

  const move = (to: string) => {
    follow.current = true;
    onShownChange(clamp(to, min, max));
  };
  /** Where a key moves to from the day shown, as a calendar's keys do; null for any other key. */
  const stepOf = (key: string): string | null => {
    switch (key) {
      case "ArrowLeft":
        return addDays(shown, -1);
      case "ArrowRight":
        return addDays(shown, 1);
      case "ArrowUp":
        return addDays(shown, -7);
      case "ArrowDown":
        return addDays(shown, 7);
      case "PageUp":
        return addMonths(shown, -1);
      case "PageDown":
        return addMonths(shown, 1);
      case "Home":
        return weekOf(shown);
      case "End":
        return addDays(weekOf(shown), 6);
      default:
        return null;
    }
  };
  const onKeyDown = (event: React.KeyboardEvent) => {
    const to = stepOf(event.key);
    if (!to) return;
    event.preventDefault();
    move(to);
  };

  return (
    <div data-slot="date-picker-month" className="grid gap-2">
      <div className="flex items-center justify-between gap-2">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="pointer-coarse:size-11"
          aria-label="Previous month"
          disabled={Boolean(min && `${month}-01` <= min)}
          onClick={() => onShownChange(clamp(addMonths(shown, -1), min, max))}
        >
          <ChevronLeftIcon aria-hidden />
        </Button>
        <span className="font-medium text-sm" aria-live="polite">
          {formatMonth(shown)}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="pointer-coarse:size-11"
          aria-label="Next month"
          disabled={Boolean(max && addMonths(`${month}-01`, 1) > max)}
          onClick={() => onShownChange(clamp(addMonths(shown, 1), min, max))}
        >
          <ChevronRightIcon aria-hidden />
        </Button>
      </div>
      {/* The days are buttons, each named in full ("Wednesday 2 December 2026") and moved
          between with the arrow keys; one is in the tab order, as in a calendar. */}
      {/* biome-ignore lint/a11y/useSemanticElements: a group of day buttons under one name; a fieldset would draw a border and a legend the field's label already gives */}
      <div
        ref={grid}
        role="group"
        aria-label={label}
        className="grid gap-0.5"
        onKeyDown={onKeyDown}
      >
        <div className="grid grid-cols-7 gap-0.5" aria-hidden>
          {WEEKDAYS.map((name) => (
            <span key={name} className="py-1 text-center text-muted-foreground text-xs">
              {name}
            </span>
          ))}
        </div>
        {weeks.map((week) => (
          <div key={week[0]} className="grid grid-cols-7 gap-0.5">
            {week.map((day) => {
              const picked =
                day === selected || (span ? day === span.from || day === span.to : false);
              const within = span?.from && span.to ? day > span.from && day < span.to : false;
              return (
                <Button
                  key={day}
                  type="button"
                  variant={picked ? "default" : "ghost"}
                  size="icon-sm"
                  data-day={day}
                  tabIndex={day === shown ? 0 : -1}
                  aria-label={formatDay(day, { weekday: "long", month: "long" })}
                  aria-pressed={picked || within}
                  aria-current={day === today ? "date" : undefined}
                  disabled={Boolean((min && day < min) || (max && day > max))}
                  className={cn(
                    "w-full font-normal pointer-coarse:h-11",
                    !day.startsWith(month) && "text-muted-foreground",
                    within && "rounded-none bg-accent",
                    day === today && !picked && "border border-input",
                  )}
                  onClick={() => onPick(day)}
                >
                  {Number(day.slice(8))}
                </Button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

// --- A time to press or type -------------------------------------------------------------------

/** Every `step` minutes of a day, as a form holds each (`06:15`). */
function timesOfDay(step: number): string[] {
  const every = Math.max(1, Math.round(step));
  return Array.from({ length: Math.ceil(1440 / every) }, (_, i) => {
    const minutes = i * every;
    return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
  });
}

function Times({
  label,
  value,
  onPick,
  step,
  autoFocus,
}: {
  label: string;
  value: string;
  onPick: (time: string) => void;
  step: number;
  autoFocus?: boolean;
}) {
  const [typed, setTyped] = React.useState("");
  const list = React.useRef<HTMLDivElement>(null);
  const read = typed.trim() ? parseClock(typed) : null;
  const marked = read ?? value;
  // The list opens on the time picked, or on the working day's start, never on midnight.
  React.useEffect(() => {
    const times = timesOfDay(step);
    const near = [...times].reverse().find((time) => time <= (marked || "09:00")) ?? times[0];
    list.current?.querySelector<HTMLElement>(`[data-time="${near}"]`)?.scrollIntoView?.({
      block: "center",
    });
  }, [marked, step]);

  return (
    <div data-slot="time-picker-times" className="grid w-full gap-2 sm:w-36">
      <Input
        value={typed}
        onChange={(event) => setTyped(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== "Enter") return;
          event.preventDefault();
          if (read) onPick(read);
        }}
        placeholder="6:00 pm"
        aria-label={`${label}: type a time`}
        aria-invalid={Boolean(typed.trim()) && !read}
        autoFocus={autoFocus}
        autoComplete="off"
      />
      <div
        ref={list}
        role="listbox"
        aria-label={label}
        className="grid max-h-56 gap-0.5 overflow-y-auto overscroll-contain"
      >
        {read && !timesOfDay(step).includes(read) ? (
          <Button
            type="button"
            role="option"
            aria-selected
            variant="default"
            size="sm"
            className="justify-start font-normal pointer-coarse:h-11"
            onClick={() => onPick(read)}
          >
            {formatClockValue(read)}
          </Button>
        ) : null}
        {timesOfDay(step).map((time) => (
          <Button
            key={time}
            type="button"
            role="option"
            aria-selected={time === marked}
            data-time={time}
            variant={time === marked ? "default" : "ghost"}
            size="sm"
            className="justify-start font-normal pointer-coarse:h-11"
            onClick={() => onPick(time)}
          >
            {formatClockValue(time)}
          </Button>
        ))}
      </div>
    </div>
  );
}

// --- The button that says what is picked -------------------------------------------------------

type Shared = {
  id?: string | undefined;
  /** What is being picked, for a screen reader, when no label names the button: "Due date". */
  "aria-label"?: string | undefined;
  "aria-describedby"?: string | undefined;
  disabled?: boolean | undefined;
  invalid?: boolean | undefined;
  className?: string | undefined;
};

function Trigger({
  icon: Icon,
  words,
  placeholder,
  slot,
  invalid,
  className,
  "aria-label": ariaLabel,
  ...props
}: Omit<React.ComponentProps<typeof Button>, "children"> &
  Shared & {
    icon: typeof CalendarIcon;
    /** What is picked, in words; empty for nothing yet. */
    words: string;
    placeholder: string;
    slot: string;
  }) {
  return (
    <Button
      type="button"
      variant="outline"
      data-slot={slot}
      aria-invalid={invalid || undefined}
      aria-label={ariaLabel ? `${ariaLabel}: ${words || placeholder}` : undefined}
      className={cn(
        "w-full justify-start font-normal",
        !words && "text-muted-foreground",
        className,
      )}
      {...props}
    >
      <Icon className="opacity-60" aria-hidden />
      <span className="truncate">{words || placeholder}</span>
    </Button>
  );
}

const Hidden = ({ name, value }: { name: string | undefined; value: string }) =>
  name ? <input type="hidden" name={name} value={value} /> : null;

function Foot({ children }: { children: React.ReactNode }) {
  return <div className="flex items-center justify-between gap-2 border-t pt-2">{children}</div>;
}

// --- A day --------------------------------------------------------------------------------------

function DatePicker({
  name,
  value,
  defaultValue = "",
  onValueChange,
  min,
  max,
  placeholder = "Pick a day",
  required = false,
  label,
  ...trigger
}: Shared & {
  name?: string | undefined;
  /** The day, `YYYY-MM-DD`; empty for none. Leave out, with `defaultValue`, in a form. */
  value?: string | undefined;
  defaultValue?: string | undefined;
  onValueChange?: ((date: string) => void) | undefined;
  /** The first and last day that may be picked. */
  min?: string | undefined;
  max?: string | undefined;
  placeholder?: string | undefined;
  /** A day must stay picked: no "Clear". */
  required?: boolean | undefined;
  /** What the day is, for the month's screen reader name: "Due date". */
  label?: string | undefined;
}) {
  const [date, setDate] = useValue(value, defaultValue, onValueChange);
  const [open, setOpen] = React.useState(false);
  const today = todayIn();
  const [shown, setShown] = React.useState(clamp(date || today, min, max));
  const pick = (next: string) => {
    setDate(next);
    setOpen(false);
  };
  return (
    <>
      <Popover
        open={open}
        onOpenChange={(next) => {
          if (next) setShown(clamp(date || today, min, max));
          setOpen(next);
        }}
      >
        <PopoverTrigger asChild>
          <Trigger
            icon={CalendarIcon}
            slot="date-picker"
            words={date ? dayWords(date, today) : ""}
            placeholder={placeholder}
            {...trigger}
          />
        </PopoverTrigger>
        <PopoverContent align="start" className="grid w-auto max-w-[calc(100vw-2rem)] gap-2 p-3">
          <Month
            label={label ?? trigger["aria-label"] ?? "Day"}
            shown={shown}
            onShownChange={setShown}
            selected={date}
            onPick={pick}
            min={min}
            max={max}
            today={today}
          />
          <Foot>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={Boolean((min && today < min) || (max && today > max))}
              onClick={() => pick(today)}
            >
              Today
            </Button>
            {required ? null : (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={!date}
                onClick={() => pick("")}
              >
                Clear
              </Button>
            )}
          </Foot>
        </PopoverContent>
      </Popover>
      <Hidden name={name} value={date} />
    </>
  );
}

// --- A time of day ------------------------------------------------------------------------------

function TimePicker({
  name,
  value,
  defaultValue = "",
  onValueChange,
  step = 15,
  placeholder = "Pick a time",
  required = false,
  label,
  ...trigger
}: Shared & {
  name?: string | undefined;
  /** The time, `HH:mm` on the 24-hour clock, as a form holds it; empty for none. */
  value?: string | undefined;
  defaultValue?: string | undefined;
  onValueChange?: ((time: string) => void) | undefined;
  /** The minutes between the times listed (15); any minute may still be typed. */
  step?: number | undefined;
  placeholder?: string | undefined;
  required?: boolean | undefined;
  label?: string | undefined;
}) {
  const [time, setTime] = useValue(value, defaultValue, onValueChange);
  const [open, setOpen] = React.useState(false);
  const pick = (next: string) => {
    setTime(next);
    setOpen(false);
  };
  return (
    <>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Trigger
            icon={ClockIcon}
            slot="time-picker"
            words={time ? formatClockValue(time.slice(0, 5)) : ""}
            placeholder={placeholder}
            {...trigger}
          />
        </PopoverTrigger>
        <PopoverContent align="start" className="grid w-auto max-w-[calc(100vw-2rem)] gap-2 p-3">
          <Times
            label={label ?? trigger["aria-label"] ?? "Time"}
            value={time.slice(0, 5)}
            onPick={pick}
            step={step}
            autoFocus
          />
          {required ? null : (
            <Foot>
              <span />
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={!time}
                onClick={() => pick("")}
              >
                Clear
              </Button>
            </Foot>
          )}
        </PopoverContent>
      </Popover>
      <Hidden name={name} value={time} />
    </>
  );
}

// --- A moment -----------------------------------------------------------------------------------

/** A moment as "Wed 2 Dec, 6:00 pm" in a zone (the page's when none). */
function momentWords(iso: string, zone: string | null | undefined, today: string): string {
  const date = dateIn(iso, zone);
  return date ? `${dayWords(date, today)}, ${formatClockValue(timeIn(iso, zone))}` : "";
}

function DateTimePicker({
  name,
  value,
  defaultValue = "",
  onValueChange,
  zone,
  min,
  max,
  step = 15,
  startTime = "09:00",
  placeholder = "Pick a day and time",
  required = false,
  label,
  ...trigger
}: Shared & {
  name?: string | undefined;
  /** The moment, as an ISO instant; empty for none. Leave out, with `defaultValue`, in a form. */
  value?: string | undefined;
  defaultValue?: string | undefined;
  onValueChange?: ((iso: string) => void) | undefined;
  /** The zone its day and time are read in, when not the business's: a record's own. */
  zone?: string | null | undefined;
  /** The first and last day that may be picked, `YYYY-MM-DD`. */
  min?: string | undefined;
  max?: string | undefined;
  step?: number | undefined;
  /** The time a day starts with when it is picked first (`09:00`). */
  startTime?: string | undefined;
  placeholder?: string | undefined;
  required?: boolean | undefined;
  label?: string | undefined;
}) {
  const [iso, setIso] = useValue(value, defaultValue, onValueChange);
  const [open, setOpen] = React.useState(false);
  const today = todayIn(zone);
  const date = iso ? dateIn(iso, zone) : "";
  const time = iso ? timeIn(iso, zone) : "";
  const [shown, setShown] = React.useState(clamp(date || today, min, max));
  const what = label ?? trigger["aria-label"] ?? "Day and time";
  return (
    <>
      <Popover
        open={open}
        onOpenChange={(next) => {
          if (next) setShown(clamp(date || today, min, max));
          setOpen(next);
        }}
      >
        <PopoverTrigger asChild>
          <Trigger
            icon={CalendarIcon}
            slot="date-time-picker"
            words={iso ? momentWords(iso, zone, today) : ""}
            placeholder={placeholder}
            {...trigger}
          />
        </PopoverTrigger>
        <PopoverContent align="start" className="grid w-auto max-w-[calc(100vw-2rem)] gap-2 p-3">
          <div className="flex flex-col gap-3 sm:flex-row">
            <Month
              label={`${what}: day`}
              shown={shown}
              onShownChange={setShown}
              selected={date}
              onPick={(day) => setIso(momentIn(day, time || startTime, zone))}
              min={min}
              max={max}
              today={today}
            />
            <Times
              label={`${what}: time`}
              value={time}
              onPick={(next) => {
                setIso(momentIn(date || clamp(today, min, max), next, zone));
                setOpen(false);
              }}
              step={step}
            />
          </div>
          <Foot>
            {required ? (
              <span />
            ) : (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={!iso}
                onClick={() => {
                  setIso("");
                  setOpen(false);
                }}
              >
                Clear
              </Button>
            )}
            <Button type="button" size="sm" onClick={() => setOpen(false)}>
              Done
            </Button>
          </Foot>
        </PopoverContent>
      </Popover>
      <Hidden name={name} value={iso} />
    </>
  );
}

// --- A span of days -----------------------------------------------------------------------------

interface DateRange {
  /** The first day, `YYYY-MM-DD`; empty for "any day up to `to`". */
  from: string;
  /** The last day; empty for "from `from` on". */
  to: string;
}

/** A span of days as "Wed 2 Dec – Fri 4 Dec", "From Wed 2 Dec" or "Until Fri 4 Dec". */
function rangeWords({ from, to }: DateRange, today: string): string {
  if (from && to)
    return from === to
      ? dayWords(from, today)
      : `${dayWords(from, today)} – ${dayWords(to, today)}`;
  if (from) return `From ${dayWords(from, today)}`;
  return to ? `Until ${dayWords(to, today)}` : "";
}

const NO_RANGE: DateRange = { from: "", to: "" };

function DateRangePicker({
  names,
  value,
  defaultValue = NO_RANGE,
  onValueChange,
  min,
  max,
  placeholder = "Pick the days",
  required = false,
  label,
  ...trigger
}: Shared & {
  /** The form fields the two days go in. */
  names?: { from: string; to: string } | undefined;
  value?: DateRange | undefined;
  defaultValue?: DateRange | undefined;
  onValueChange?: ((range: DateRange) => void) | undefined;
  min?: string | undefined;
  max?: string | undefined;
  placeholder?: string | undefined;
  required?: boolean | undefined;
  label?: string | undefined;
}) {
  const [range, setRange] = useValue(value, defaultValue, onValueChange);
  const [open, setOpen] = React.useState(false);
  // The first day pressed, waiting for the last: the span is given to the caller whole.
  const [first, setFirst] = React.useState("");
  const today = todayIn();
  const [shown, setShown] = React.useState(clamp(range.from || range.to || today, min, max));
  const pick = (day: string) => {
    if (!first) {
      setFirst(day);
      return;
    }
    setRange(day < first ? { from: day, to: first } : { from: first, to: day });
    setFirst("");
    setOpen(false);
  };
  return (
    <>
      <Popover
        open={open}
        onOpenChange={(next) => {
          if (next) setShown(clamp(range.from || range.to || today, min, max));
          setFirst("");
          setOpen(next);
        }}
      >
        <PopoverTrigger asChild>
          <Trigger
            icon={CalendarIcon}
            slot="date-range-picker"
            words={rangeWords(range, today)}
            placeholder={placeholder}
            {...trigger}
          />
        </PopoverTrigger>
        <PopoverContent align="start" className="grid w-auto max-w-[calc(100vw-2rem)] gap-2 p-3">
          <p className="text-muted-foreground text-xs" aria-live="polite">
            {first ? `From ${dayWords(first, today)}. Now the last day.` : "Press the first day."}
          </p>
          <Month
            label={label ?? trigger["aria-label"] ?? "Days"}
            shown={shown}
            onShownChange={setShown}
            span={first ? { from: first, to: "" } : range}
            onPick={pick}
            min={min}
            max={max}
            today={today}
          />
          {required ? null : (
            <Foot>
              <span />
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={!range.from && !range.to}
                onClick={() => {
                  setRange(NO_RANGE);
                  setFirst("");
                  setOpen(false);
                }}
              >
                Clear
              </Button>
            </Foot>
          )}
        </PopoverContent>
      </Popover>
      <Hidden name={names?.from} value={range.from} />
      <Hidden name={names?.to} value={range.to} />
    </>
  );
}

// --- A start and an end -------------------------------------------------------------------------

interface DateTimeRange {
  /** The start, as an ISO instant; empty for none. A whole day starts at its midnight. */
  startsAt: string;
  /** The end. A whole day ends at the next midnight. */
  endsAt: string;
}

const NO_SPAN: DateTimeRange = { startsAt: "", endsAt: "" };

/** Whether a start and an end are whole days in a zone: midnight to a later midnight. */
function wholeDays({ startsAt, endsAt }: DateTimeRange, zone: string | null | undefined): boolean {
  return (
    Boolean(startsAt && endsAt) &&
    timeIn(startsAt, zone) === "00:00" &&
    timeIn(endsAt, zone) === "00:00" &&
    endsAt > startsAt
  );
}

function DateTimeRangePicker({
  names,
  value,
  defaultValue = NO_SPAN,
  onValueChange,
  zone,
  min,
  max,
  step = 15,
  startTime = "09:00",
  allDay: offersAllDay = true,
  defaultAllDay = false,
  label = "When",
  id,
  disabled,
  invalid,
  className,
}: Omit<Shared, "aria-label" | "aria-describedby"> & {
  /** The form fields the two instants go in. */
  names?: { startsAt: string; endsAt: string } | undefined;
  value?: DateTimeRange | undefined;
  defaultValue?: DateTimeRange | undefined;
  /** `allDay` says whether whole days were picked: the instants are then midnights. */
  onValueChange?: ((range: DateTimeRange & { allDay: boolean }) => void) | undefined;
  zone?: string | null | undefined;
  min?: string | undefined;
  max?: string | undefined;
  step?: number | undefined;
  startTime?: string | undefined;
  /** Whether "All day" is offered (it is, unless this is false). */
  allDay?: boolean | undefined;
  /** Whether "All day" starts ticked while nothing is picked. */
  defaultAllDay?: boolean | undefined;
  /** What the span is, for a screen reader: "Away". */
  label?: string | undefined;
}) {
  const [held, setHeld] = React.useState(defaultValue);
  const range = value ?? held;
  const fromValue = wholeDays(range, zone);
  const [ticked, setTicked] = React.useState(defaultAllDay);
  const allDay = offersAllDay && (range.startsAt && range.endsAt ? fromValue : ticked);
  const own = React.useId();
  const group = id ?? own;

  // The four things shown, read from the two instants. A whole day's last day is the day before
  // the midnight it ends at.
  const startDate = range.startsAt ? dateIn(range.startsAt, zone) : "";
  const startClock = range.startsAt ? timeIn(range.startsAt, zone) : "";
  const endDate = range.endsAt
    ? allDay
      ? addDays(dateIn(range.endsAt, zone), -1)
      : dateIn(range.endsAt, zone)
    : "";
  const endClock = range.endsAt ? timeIn(range.endsAt, zone) : "";

  const give = (next: DateTimeRange, whole: boolean) => {
    if (value === undefined) setHeld(next);
    onValueChange?.({ ...next, allDay: whole });
  };
  /** The two instants for these days and times; the end is never before the start. */
  const made = (
    from: string,
    fromClock: string,
    to: string,
    toClock: string,
    whole: boolean,
  ): DateTimeRange => {
    if (!from) return NO_SPAN;
    if (whole) {
      const last = to && to >= from ? to : from;
      return {
        startsAt: momentIn(from, "00:00", zone),
        endsAt: momentIn(addDays(last, 1), "00:00", zone),
      };
    }
    const startsAt = momentIn(from, fromClock || startTime, zone);
    let endsAt = to && toClock ? momentIn(to, toClock, zone) : "";
    // An end at or before the start moves to an hour after it, as a calendar does.
    if (!endsAt || endsAt <= startsAt)
      endsAt = new Date(Date.parse(startsAt) + 60 * 60_000).toISOString();
    return { startsAt, endsAt };
  };
  /** Moving the start keeps the length: the end moves with it. */
  const moveStart = (from: string, fromClock: string) => {
    if (allDay) {
      const days =
        startDate && endDate
          ? Math.round((Date.parse(endDate) - Date.parse(startDate)) / 86_400_000)
          : 0;
      give(made(from, "", from ? addDays(from, days) : "", "", true), true);
      return;
    }
    const startsAt = from ? momentIn(from, fromClock || startTime, zone) : "";
    if (!startsAt) {
      give(NO_SPAN, false);
      return;
    }
    const length =
      range.startsAt && range.endsAt
        ? Date.parse(range.endsAt) - Date.parse(range.startsAt)
        : 60 * 60_000;
    give({ startsAt, endsAt: new Date(Date.parse(startsAt) + length).toISOString() }, false);
  };

  const what = label;
  return (
    // biome-ignore lint/a11y/useSemanticElements: a group of pickers that make one value; a fieldset would draw a border and a legend the field's own label already gives
    <div
      role="group"
      id={group}
      aria-label={what}
      data-slot="date-time-range-picker"
      className={cn("flex flex-wrap items-center gap-2", className)}
    >
      <DatePicker
        aria-label={`${what}: starts`}
        value={startDate}
        onValueChange={(day) => moveStart(day, startClock)}
        min={min}
        max={max}
        required
        disabled={disabled}
        invalid={invalid}
        className="w-auto"
      />
      {allDay ? null : (
        <TimePicker
          className="w-auto"
          aria-label={`${what}: start time`}
          value={startClock}
          onValueChange={(time) => moveStart(startDate || clamp(todayIn(zone), min, max), time)}
          step={step}
          required
          disabled={disabled}
          invalid={invalid}
        />
      )}
      <span className="text-muted-foreground text-sm">to</span>
      {allDay ? null : (
        <TimePicker
          className="w-auto"
          aria-label={`${what}: end time`}
          value={endClock}
          onValueChange={(time) =>
            give(made(startDate, startClock, endDate || startDate, time, false), false)
          }
          step={step}
          required
          disabled={disabled || !startDate}
          invalid={invalid}
        />
      )}
      <DatePicker
        className="w-auto"
        aria-label={`${what}: ends`}
        value={endDate}
        onValueChange={(day) =>
          give(made(startDate, startClock, day, endClock || startClock, allDay), allDay)
        }
        min={startDate || min}
        max={max}
        required
        disabled={disabled || !startDate}
        invalid={invalid}
      />
      {offersAllDay ? (
        <span className="flex items-center gap-2">
          <Checkbox
            id={`${group}-all-day`}
            checked={allDay}
            disabled={disabled}
            onCheckedChange={(checked) => {
              const whole = checked === true;
              setTicked(whole);
              if (!startDate) return;
              give(
                made(
                  startDate,
                  whole ? "" : startTime,
                  endDate || startDate,
                  whole ? "" : addHour(startTime),
                  whole,
                ),
                whole,
              );
            }}
          />
          <Label htmlFor={`${group}-all-day`} className="font-normal">
            All day
          </Label>
        </span>
      ) : null}
      <Hidden name={names?.startsAt} value={range.startsAt} />
      <Hidden name={names?.endsAt} value={range.endsAt} />
    </div>
  );
}

/** A clock time an hour on (`09:00` to `10:00`), never past the day's last minute. */
function addHour(time: string): string {
  const [h, m] = time.split(":").map(Number);
  const hour = Math.min((h ?? 0) + 1, 23);
  return `${String(hour).padStart(2, "0")}:${hour === 23 && (h ?? 0) === 23 ? "59" : String(m ?? 0).padStart(2, "0")}`;
}

export {
  DatePicker,
  type DateRange,
  DateRangePicker,
  DateTimePicker,
  type DateTimeRange,
  DateTimeRangePicker,
  rangeWords,
  TimePicker,
};

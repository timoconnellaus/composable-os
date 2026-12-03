"use client";

import {
  addDays,
  type DayOptions,
  formatDay,
  formatMonth,
  monthName,
  nameOfWeekday,
  todayIn,
} from "@composable-os/client";
import { Button } from "@composable-os/ui/components/button";
import { Input } from "@composable-os/ui/components/input";
import {
  Popover,
  PopoverAnchor,
  PopoverContent,
  PopoverTrigger,
} from "@composable-os/ui/components/popover";
import { cn } from "@composable-os/ui/lib/utils";
import { CalendarIcon, ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import * as React from "react";

// A date, typed or picked from a month grid of our own: the browser's own picker stays light in
// dark mode and differs on every phone. Not shadcn's. The value is a calendar date, `YYYY-MM-DD`
// (or "" for none), never shifted by a zone; the zone is only for which day is today.

/** The words the date input says, in English unless a screen passes its own. */
export type DateInputWords = {
  /** The calendar button's name, and the calendar's. */
  choose: string;
  previousMonth: string;
  nextMonth: string;
  /** What was typed is not a date. `example` is today, as the field writes a date. */
  notADate: (example: string) => string;
  /** Before `min` (written as the field writes a date). */
  tooEarly: (min: string) => string;
  /** After `max`. */
  tooLate: (max: string) => string;
};

const WORDS: DateInputWords = {
  choose: "Choose a date",
  previousMonth: "Previous month",
  nextMonth: "Next month",
  notADate: (example) => `Enter a date like ${example}.`,
  tooEarly: (min) => `Choose ${min} or later.`,
  tooLate: (max) => `Choose ${max} or earlier.`,
};

const CALENDAR_DATE = /^\d{4}-\d{2}-\d{2}$/;
const pad2 = (n: number) => String(n).padStart(2, "0");

function ymd(date: string): [number, number, number] {
  const [y, m, d] = date.split("-").map(Number);
  return [y ?? 1970, m ?? 1, d ?? 1];
}

const daysIn = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate();

/** A real calendar date from its parts, or null (31 February, month 13). */
function dateOf(year: number, month: number, day: number): string | null {
  if (year < 1000 || year > 9999 || month < 1 || month > 12 || day < 1) return null;
  if (day > daysIn(year, month)) return null;
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

const firstOf = (date: string) => `${date.slice(0, 7)}-01`;

/** The same day `months` later, on the month's last day when it has fewer days. */
function addMonths(date: string, months: number): string {
  const [y, m, d] = ymd(date);
  const index = y * 12 + (m - 1) + months;
  const year = Math.floor(index / 12);
  const month = (index % 12) + 1;
  return `${year}-${pad2(month)}-${pad2(Math.min(d, daysIn(year, month)))}`;
}

/** 0 is Sunday. */
const weekdayOf = (date: string) => {
  const [y, m, d] = ymd(date);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
};

const clamp = (date: string, min?: string, max?: string) =>
  min && date < min ? min : max && date > max ? max : date;

/**
 * What a person typed, as a calendar date: `2026-03-02`, `2/3/2026`, `2.3.26`, `2/3` (this year),
 * `2 Mar 2026`, `Monday 2 March`. Numbers are day before month unless `dayFirst` is false. ""
 * for nothing typed, null for what does not read as a date.
 */
export function parseTypedDate(
  text: string,
  { today, dayFirst = true, locale }: { today: string; dayFirst?: boolean; locale?: string },
): string | null {
  const typed = text.trim().toLowerCase();
  if (!typed) return "";
  const thisYear = ymd(today)[0];
  const year = (raw: string | undefined) => {
    if (raw === undefined) return thisYear;
    if (raw.length === 2) return 2000 + Number(raw);
    return raw.length === 4 ? Number(raw) : Number.NaN;
  };
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(typed);
  if (iso) return dateOf(Number(iso[1]), Number(iso[2]), Number(iso[3]));
  const numeric = /^(\d{1,2})[/.\-\s](\d{1,2})(?:[/.\-\s](\d{2}|\d{4}))?$/.exec(typed);
  if (numeric) {
    const [a, b] = [Number(numeric[1]), Number(numeric[2])];
    return dayFirst ? dateOf(year(numeric[3]), b, a) : dateOf(year(numeric[3]), a, b);
  }
  // Words: a day, a month by name (three letters are enough) and perhaps a year, in any order;
  // a weekday's name is passed over.
  const tokens = typed.split(/[\s,./-]+/).filter(Boolean);
  let month: number | undefined;
  const numbers: string[] = [];
  for (const token of tokens) {
    const word = token.replace(/(st|nd|rd|th)$/, "");
    if (/^\d+$/.test(word)) {
      numbers.push(word);
      continue;
    }
    if (word.length < 3) return null;
    // `mar`, `march` and `sept` are months; `ma` is too short to say which.
    const names = (all: string[]) =>
      all.some((name) => {
        const n = name.toLowerCase();
        return n.startsWith(word) || word.startsWith(n.slice(0, 3));
      });
    const found = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].find((m) =>
      names([monthName(m, { locale }), monthName(m)]),
    );
    if (found !== undefined) {
      if (month !== undefined) return null;
      month = found;
      continue;
    }
    const weekday = [0, 1, 2, 3, 4, 5, 6].some((d) =>
      names([nameOfWeekday(d, { locale }), nameOfWeekday(d)]),
    );
    if (!weekday) return null;
  }
  if (month === undefined || numbers.length < 1 || numbers.length > 2) return null;
  const [day, rawYear] = numbers[0]?.length === 4 ? [numbers[1], numbers[0]] : numbers;
  if (day === undefined || day.length > 2) return null;
  return dateOf(year(rawYear), month, Number(day));
}

type DateInputProps = Omit<
  React.ComponentProps<"input">,
  "value" | "defaultValue" | "onChange" | "type" | "min" | "max" | "size" | "children"
> & {
  /** The date, `YYYY-MM-DD`, or "" for none. */
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  /** The first and last days that may be chosen (`YYYY-MM-DD`); the rest are shown but can't be. */
  min?: string;
  max?: string;
  /** The zone whose today is marked (the business's); the device's when none. */
  timeZone?: string;
  /** The first column of the grid: 1 is Monday (the default), 0 Sunday. */
  weekStartsOn?: 0 | 1;
  /** Typed numbers are day before month (`2/3` is 2 March). */
  dayFirst?: boolean;
  /** How the field writes the date (`formatDay`'s options): `Mon 2 Mar 2026` by default. */
  format?: DayOptions;
  locale?: string;
  /** What is wrong with what was typed, when it is checked (on leaving the field), or null. */
  onProblem?: (problem: string | null) => void;
  words?: Partial<DateInputWords>;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
};

function DateInput({
  value,
  defaultValue,
  onValueChange,
  min,
  max,
  timeZone,
  weekStartsOn = 1,
  dayFirst = true,
  format,
  locale,
  onProblem,
  words,
  open,
  defaultOpen,
  onOpenChange,
  name,
  form,
  disabled,
  readOnly,
  className,
  onBlur,
  onKeyDown,
  onClick,
  ...props
}: DateInputProps) {
  const w = { ...WORDS, ...words };
  const today = todayIn(timeZone);
  const show = React.useCallback(
    (date: string) => formatDay(date, { weekday: "short", locale, ...format }),
    [format, locale],
  );

  const [own, setOwn] = React.useState(defaultValue ?? "");
  const current = value ?? own;
  const valid = CALENDAR_DATE.test(current) ? current : "";

  const [text, setText] = React.useState(() => (valid ? show(valid) : ""));
  const editing = React.useRef(false);
  React.useEffect(() => {
    if (!editing.current) setText(valid ? show(valid) : "");
  }, [valid, show]);

  const [problem, setProblem] = React.useState<string | null>(null);
  const report = (next: string | null) => {
    if (next === problem) return;
    setProblem(next);
    onProblem?.(next);
  };

  const start = () => clamp(valid || today, min, max);
  const [focusDay, setFocusDay] = React.useState(start);
  const [month, setMonth] = React.useState(() => firstOf(start()));

  const [ownOpen, setOwnOpen] = React.useState(defaultOpen ?? false);
  const isOpen = (open ?? ownOpen) && !disabled && !readOnly;
  const changeOpen = (next: boolean) => {
    if (next && !isOpen) {
      const day = start();
      setFocusDay(day);
      setMonth(firstOf(day));
    }
    setOwnOpen(next);
    onOpenChange?.(next);
  };

  const wrapper = React.useRef<HTMLDivElement>(null);
  const input = React.useRef<HTMLInputElement>(null);
  const grid = React.useRef<HTMLTableElement>(null);
  /** Where focus goes as the calendar opens: into the grid, or it stays in the field. */
  const focusGrid = React.useRef(true);
  const returnFocus = React.useRef(false);

  const commit = (next: string) => {
    if (next !== current) {
      setOwn(next);
      onValueChange?.(next);
    }
  };

  const check = (date: string) => {
    if (min && date < min) return w.tooEarly(show(min));
    if (max && date > max) return w.tooLate(show(max));
    return null;
  };

  /** Reads what was typed: the value it gives, and the problem with it. */
  const commitText = () => {
    editing.current = false;
    const parsed = parseTypedDate(text, { today, dayFirst, locale });
    if (parsed === null) {
      commit("");
      report(w.notADate(show(today)));
      return;
    }
    commit(parsed);
    setText(parsed ? show(parsed) : "");
    report(parsed ? check(parsed) : null);
  };

  const pick = (date: string) => {
    editing.current = false;
    commit(date);
    setText(show(date));
    report(null);
    returnFocus.current = true;
    changeOpen(false);
  };

  const inside = (target: EventTarget | null) =>
    target instanceof Node && !!wrapper.current?.contains(target);

  return (
    <Popover open={isOpen} onOpenChange={changeOpen}>
      <PopoverAnchor asChild>
        <div ref={wrapper} data-slot="date-input" className={cn("relative w-full", className)}>
          <Input
            ref={input}
            type="text"
            autoComplete="off"
            disabled={disabled}
            readOnly={readOnly}
            value={text}
            className={cn(!readOnly && "pr-10", "max-sm:h-11 pointer-coarse:h-11")}
            onChange={(event) => {
              editing.current = true;
              setText(event.target.value);
              const parsed = parseTypedDate(event.target.value, { today, dayFirst, locale });
              if (parsed) {
                setFocusDay(parsed);
                setMonth(firstOf(parsed));
              }
            }}
            onBlur={(event) => {
              onBlur?.(event);
              if (editing.current) commitText();
            }}
            onClick={(event) => {
              onClick?.(event);
              if (readOnly || disabled || isOpen) return;
              // A finger opens the grid with the focus in it, so the keyboard goes away.
              focusGrid.current = window.matchMedia?.("(pointer: coarse)").matches ?? false;
              changeOpen(true);
            }}
            onKeyDown={(event) => {
              onKeyDown?.(event);
              if (event.defaultPrevented || readOnly) return;
              if (event.key === "ArrowDown") {
                event.preventDefault();
                if (isOpen) grid.current?.querySelector<HTMLElement>("[tabindex='0']")?.focus();
                else {
                  focusGrid.current = true;
                  changeOpen(true);
                }
              } else if (event.key === "Enter" && editing.current) {
                event.preventDefault();
                commitText();
              }
            }}
            {...props}
            aria-invalid={props["aria-invalid"] || !!problem || undefined}
          />
          {readOnly ? null : (
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                disabled={disabled}
                aria-label={w.choose}
                className="absolute top-0 right-0 text-muted-foreground max-sm:size-11 pointer-coarse:size-11"
                onClick={(event) => {
                  focusGrid.current = true;
                  // Open already (from the field): the button takes the focus into the grid.
                  if (isOpen) {
                    event.preventDefault();
                    grid.current?.querySelector<HTMLElement>("[tabindex='0']")?.focus();
                  }
                }}
              >
                <CalendarIcon />
              </Button>
            </PopoverTrigger>
          )}
          {name ? <input type="hidden" name={name} form={form} value={valid} /> : null}
        </div>
      </PopoverAnchor>
      <PopoverContent
        align="start"
        collisionPadding={8}
        aria-label={w.choose}
        className="w-[min(21rem,calc(100vw-1rem))] p-2 sm:w-auto sm:p-3"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          if (focusGrid.current)
            grid.current?.querySelector<HTMLElement>("[tabindex='0']")?.focus();
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          if (returnFocus.current) input.current?.focus();
          returnFocus.current = false;
        }}
        onEscapeKeyDown={() => {
          returnFocus.current = true;
        }}
        onInteractOutside={(event) => {
          if (inside(event.target)) event.preventDefault();
        }}
        onFocusOutside={(event) => {
          if (inside(event.target)) event.preventDefault();
        }}
      >
        <MonthGrid
          gridRef={grid}
          month={month}
          setMonth={setMonth}
          focusDay={focusDay}
          setFocusDay={setFocusDay}
          selected={valid}
          today={today}
          min={min}
          max={max}
          weekStartsOn={weekStartsOn}
          locale={locale}
          words={w}
          onPick={pick}
        />
      </PopoverContent>
    </Popover>
  );
}

function MonthGrid({
  gridRef,
  month,
  setMonth,
  focusDay,
  setFocusDay,
  selected,
  today,
  min,
  max,
  weekStartsOn,
  locale,
  words,
  onPick,
}: {
  gridRef: React.RefObject<HTMLTableElement | null>;
  month: string;
  setMonth: (month: string) => void;
  focusDay: string;
  setFocusDay: (day: string) => void;
  selected: string;
  today: string;
  min?: string;
  max?: string;
  weekStartsOn: 0 | 1;
  locale?: string;
  words: DateInputWords;
  onPick: (date: string) => void;
}) {
  const headingId = React.useId();
  const moved = React.useRef(false);
  React.useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    gridRef.current?.querySelector<HTMLElement>(`[data-day="${focusDay}"]`)?.focus();
  }, [focusDay, gridRef]);

  const first = addDays(month, -((weekdayOf(month) - weekStartsOn + 7) % 7));
  const days = Array.from({ length: 42 }, (_, i) => addDays(first, i));
  const weeks = Array.from({ length: 6 }, (_, i) => days.slice(i * 7, i * 7 + 7));
  const columns = Array.from({ length: 7 }, (_, i) => (i + weekStartsOn) % 7);
  // The focused day is in the month shown; otherwise its first day (or the first that may be
  // chosen) takes the tab stop.
  const tabStop = focusDay.slice(0, 7) === month.slice(0, 7) ? focusDay : clamp(month, min, max);
  const outOfRange = (day: string) => (!!min && day < min) || (!!max && day > max);

  const move = (day: string) => {
    moved.current = true;
    setFocusDay(day);
    if (day.slice(0, 7) !== month.slice(0, 7)) setMonth(firstOf(day));
  };

  const shiftMonth = (by: number) => {
    const next = firstOf(addMonths(month, by));
    setMonth(next);
    setFocusDay(clamp(addMonths(focusDay, by), min, max));
  };

  const onKey = (event: React.KeyboardEvent, day: string) => {
    const back = (weekdayOf(day) - weekStartsOn + 7) % 7;
    const next = (() => {
      switch (event.key) {
        case "ArrowLeft":
          return addDays(day, -1);
        case "ArrowRight":
          return addDays(day, 1);
        case "ArrowUp":
          return addDays(day, -7);
        case "ArrowDown":
          return addDays(day, 7);
        case "Home":
          return addDays(day, -back);
        case "End":
          return addDays(day, 6 - back);
        case "PageUp":
          return addMonths(day, event.shiftKey ? -12 : -1);
        case "PageDown":
          return addMonths(day, event.shiftKey ? 12 : 1);
        default:
          return null;
      }
    })();
    if (!next) return;
    event.preventDefault();
    move(next);
  };

  const navClass = "max-sm:size-11 pointer-coarse:size-11";
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className={navClass}
          aria-label={words.previousMonth}
          disabled={!!min && month <= firstOf(min)}
          onClick={() => shiftMonth(-1)}
        >
          <ChevronLeftIcon />
        </Button>
        <div id={headingId} aria-live="polite" className="text-sm font-medium">
          {formatMonth(month, { locale })}
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className={navClass}
          aria-label={words.nextMonth}
          disabled={!!max && month >= firstOf(max)}
          onClick={() => shiftMonth(1)}
        >
          <ChevronRightIcon />
        </Button>
      </div>
      {/* The calendar of WAI-ARIA's date picker dialog: a grid whose days are its buttons. */}
      <table
        ref={gridRef}
        // biome-ignore lint/a11y/noNoninteractiveElementToInteractiveRole: WAI-ARIA's date picker grid, its cells' buttons take the focus.
        role="grid"
        aria-labelledby={headingId}
        className="w-full table-fixed border-separate border-spacing-0 sm:w-auto sm:table-auto sm:border-spacing-0.5"
      >
        <thead>
          <tr>
            {columns.map((weekday) => (
              <th
                key={weekday}
                scope="col"
                abbr={nameOfWeekday(weekday, { locale })}
                className="h-8 text-xs font-normal text-muted-foreground"
              >
                {nameOfWeekday(weekday, { length: "short", locale }).slice(0, 2)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week) => (
            <tr key={week[0]}>
              {week.map((day) => {
                const off = outOfRange(day);
                return (
                  // biome-ignore lint/a11y/useAriaPropsSupportedByRole: a cell of the grid above says it is the chosen day.
                  <td key={day} aria-selected={day === selected} className="p-0 text-center">
                    <Button
                      type="button"
                      variant="ghost"
                      data-day={day}
                      data-today={day === today || undefined}
                      data-selected={day === selected || undefined}
                      data-outside={day.slice(0, 7) !== month.slice(0, 7) || undefined}
                      tabIndex={day === tabStop ? 0 : -1}
                      aria-label={formatDay(day, { weekday: "long", month: "long", locale })}
                      aria-current={day === today ? "date" : undefined}
                      aria-disabled={off || undefined}
                      onClick={() => {
                        if (!off) onPick(day);
                      }}
                      onKeyDown={(event) => onKey(event, day)}
                      className={cn(
                        "h-11 w-full p-0 font-normal tabular-nums sm:size-9 pointer-coarse:size-11",
                        "data-[outside]:text-muted-foreground",
                        "data-[today]:bg-accent data-[today]:font-semibold data-[today]:text-accent-foreground",
                        "data-[selected]:bg-primary data-[selected]:text-primary-foreground data-[selected]:hover:bg-primary/90 data-[selected]:hover:text-primary-foreground",
                        "aria-disabled:cursor-not-allowed aria-disabled:text-muted-foreground aria-disabled:line-through aria-disabled:opacity-50 aria-disabled:hover:bg-transparent",
                      )}
                    >
                      {Number(day.slice(8))}
                    </Button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export { DateInput };

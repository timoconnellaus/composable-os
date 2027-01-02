// The week on an hour scale, for whoever sets classes up (stage 102): every class at its time and
// as tall as it is long, with its stream's colour. A class is dragged to another day or time, or
// by its bottom edge to another length; the page then asks once whether that is this week alone or
// every week from that date, and, when people are booked, says how many are moved or cancelled
// before anything changes. What moves, who is told and whether it may are the host's (classMove).
// One class moved alone can be put back with Undo for a short while. A closed day says so; on a
// phone the week is a strip of its days over one day's hours.
import { addDays, clockIn, formatDay } from "@composable-os/client";
import type { BookingsHooks, Clash } from "@composable-os/pack-bookings/client";
import { clockLine, streamHex, takenLabel, wantsALook } from "@composable-os/pack-bookings/client";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { TwoAtOnce } from "../bookings-parts/staff-lines.tsx";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "../ui-alert-dialog/alert-dialog.tsx";
import { Button } from "../ui-button/button.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { Pressable } from "../ui-pressable/pressable.tsx";
import { ToggleGroup, ToggleGroupItem } from "../ui-toggle-group/toggle-group.tsx";
import { cn } from "../ui-utils/utils.ts";
import { WEEK_DAYS } from "../ui-weekly-times/weekly-times.tsx";
import { touchedLine } from "./classes.tsx";
import type { Closed } from "./close-gym.tsx";
import { type CalendarDay, HourCalendar, type HourItem } from "./hour-calendar.tsx";

type Day = NonNullable<ReturnType<BookingsHooks["useDay"]>["data"]>;
type Klass = Day["classes"][number];

export type MoveHooks = Pick<BookingsHooks, "useMoveClass">;

/** A class on the week: where it sits, and the class the host gave. */
export interface WeekItem extends HourItem {
  klass: Klass;
}

const two = (n: number) => String(n).padStart(2, "0");
const nameOf = (klass: Klass) => klass.title ?? klass.classType?.name ?? "Class";

/** A class as the calendar places it: its start in its own zone and its minutes. */
export function weekItem(klass: Klass): (WeekItem & { date: string }) | null {
  const at = clockIn(klass.startsAt, klass.timeZone);
  if (!at || !klass.startsAt) return null;
  const minutes = klass.endsAt
    ? Math.round((Date.parse(klass.endsAt) - Date.parse(klass.startsAt)) / 60_000)
    : 60;
  return {
    at: klass.id,
    starts: `${two(at.hour)}:${two(at.minute)}`,
    length: String(Math.max(5, minutes)),
    date: at.date,
    klass,
  };
}

/** The week's days, Monday first, each with its classes on their own zone's day. */
export function weekDays(
  monday: string,
  classes: readonly Klass[],
  today: string,
  closed: Readonly<Record<string, Closed>> = {},
): CalendarDay<WeekItem>[] {
  const items = classes.flatMap((klass) => weekItem(klass) ?? []);
  return WEEK_DAYS.map((day, i) => {
    const date = addDays(monday, i);
    return {
      name: day.short,
      long: day.label,
      date,
      today: date === today,
      times: items.filter((item) => item.date === date),
      ...(closed[date] ? { closed: closed[date].reason ?? "" } : {}),
    };
  });
}

/** Whether a class can still be moved: scheduled, and not started. */
export const movable = (klass: Klass, now: number): boolean =>
  klass.state === "scheduled" && Boolean(klass.startsAt) && Date.parse(klass.startsAt ?? "") > now;

/** Where a class would be: "Wed 4 Mar, 10:00 am, 60 min". */
const placeLine = (date: string, starts: string, length: string) =>
  `${formatDay(date, { weekday: "short", year: false })}, ${clockLine(starts)}, ${length} min`;

interface Dropped {
  klass: Klass;
  /** The day it was on, and the day, start and minutes it was dropped at. */
  on: string;
  date: string;
  starts: string;
  length: string;
}

type Asked = {
  every: boolean;
  classes: number;
  moved: { classes: number; bookings: number };
  cancelled: { classes: number; bookings: number };
  /** Who the move would put in two classes at once: said before a class is moved alone. */
  clashes: readonly Clash[];
};

/** One class's block on the week. */
function ClassBlock({
  klass,
  starts,
  height,
  narrow,
  ended,
  current,
  onOpen,
}: {
  klass: Klass;
  starts: string;
  height: number;
  narrow: boolean;
  ended: boolean;
  current: boolean;
  onOpen?: (classId: string, chip: HTMLElement) => void;
}) {
  const off = klass.state === "cancelled";
  const name = nameOf(klass);
  return (
    <Pressable
      className={cn(
        "relative flex size-full cursor-pointer flex-col overflow-hidden rounded-sm border bg-card px-1.5 py-1 text-xs hover:bg-muted",
        klass.stream && "pl-2",
        (off || ended) && "text-muted-foreground",
        current && "ring-2 ring-ring",
      )}
      press={{
        "aria-label": [`Open ${name}`, wantsALook(klass) ? takenLabel(klass) : ""]
          .filter(Boolean)
          .join(", "),
        "data-class": klass.id,
        ...(current ? { "data-current": "" } : {}),
        onClick: (event) => onOpen?.(klass.id, event.currentTarget),
      }}
    >
      {/* Its stream's colour down its left edge; a class in no stream is plain. */}
      {klass.stream ? (
        <span
          aria-hidden
          className="absolute inset-y-0 left-0 w-[3px]"
          style={{ backgroundColor: streamHex(klass.stream.colour) }}
        />
      ) : null}
      <span
        className={cn(
          "font-medium break-words",
          height < 76 ? "line-clamp-1" : "line-clamp-2",
          off && "line-through",
        )}
      >
        {name}
      </span>
      {height >= 40 && (height >= 56 || !wantsALook(klass)) ? (
        <span className="text-muted-foreground">
          {narrow ? clockLine(starts).replace(" ", "") : clockLine(starts)}
        </span>
      ) : null}
      {/* One to look at says so even where only one line fits: its time is where it stands. */}
      {height >= 56 || (height >= 40 && wantsALook(klass)) ? (
        <span
          className={
            wantsALook(klass) ? "font-medium text-warning-foreground" : "text-muted-foreground"
          }
        >
          {off ? "Cancelled" : takenLabel(klass)}
        </span>
      ) : null}
    </Pressable>
  );
}

/** The week as a strip of its days, on a phone: a dot where a day has classes, red when closed. */
export function WeekStrip({
  days,
  chosen,
  onChoose,
  onPrevious,
  onNext,
}: {
  days: readonly CalendarDay<WeekItem>[];
  chosen: string;
  onChoose: (date: string) => void;
  onPrevious: () => void;
  onNext: () => void;
}) {
  return (
    <div className="flex items-center" data-slot="week-strip">
      <Button
        variant="ghost"
        size="icon"
        className="min-h-11 shrink-0"
        aria-label="Previous week"
        onClick={onPrevious}
      >
        <ChevronLeftIcon aria-hidden />
      </Button>
      <ToggleGroup
        type="single"
        aria-label="Day"
        className="grid min-w-0 flex-1 grid-cols-7"
        value={chosen}
        onValueChange={(next: string) => {
          if (next) onChoose(next);
        }}
      >
        {days.map((d) => {
          const dot = d.closed !== undefined ? "closed" : d.times.length ? "on" : "none";
          return (
            <ToggleGroupItem
              key={d.date}
              value={d.date}
              aria-label={`${d.long} ${formatDay(d.date, { year: false })}`}
              className="flex h-auto min-h-14 min-w-0 flex-col items-center justify-center gap-0.5 rounded-md px-0 text-xs font-normal text-muted-foreground data-[state=on]:bg-foreground data-[state=on]:text-background"
            >
              <span>{d.name}</span>
              <span
                className={cn(
                  "text-sm font-semibold tabular-nums",
                  d.date !== chosen && "text-foreground",
                  d.today && d.date !== chosen && "underline underline-offset-4",
                )}
              >
                {Number(d.date.slice(8))}
              </span>
              <span
                aria-hidden
                data-dot={dot}
                className={cn(
                  "size-1 rounded-full",
                  dot === "closed"
                    ? "bg-destructive"
                    : dot === "on"
                      ? "bg-current"
                      : "bg-transparent",
                )}
              />
            </ToggleGroupItem>
          );
        })}
      </ToggleGroup>
      <Button
        variant="ghost"
        size="icon"
        className="min-h-11 shrink-0"
        aria-label="Next week"
        onClick={onNext}
      >
        <ChevronRightIcon aria-hidden />
      </Button>
    </div>
  );
}

/** A class as it was before it was moved, alone or every week: where Undo puts it back. */
interface Moved {
  classId: string;
  name: string;
  date: string;
  time: string;
  length: number;
  /** Its weekly class moved with it, and goes back with it. */
  every: boolean;
}

export function WeekCalendar({
  bookings,
  monday,
  today,
  classes,
  snug,
  current,
  onOpen,
  onChanged,
  empty,
  className,
  closed,
  onClosed,
  onAdd,
  day,
}: {
  bookings: Partial<MoveHooks>;
  monday: string;
  today: string;
  classes: readonly Klass[];
  /** A panel is open beside the week. */
  snug?: boolean;
  /** The class that is open. */
  current?: string | null;
  onOpen?: (classId: string, chip: HTMLElement) => void;
  /** A class moved: the week is read again. */
  onChanged?: () => void;
  empty?: ReactNode;
  className?: string;
  /** The days the gym is closed, by date. */
  closed?: Readonly<Record<string, Closed>>;
  /** A closed day pressed. */
  onClosed?: (date: string) => void;
  /** An empty time pressed: a class is added there. */
  onAdd?: (date: string, starts: string, at: { x: number; y: number }) => void;
  /** One day alone, on the week's hours: a phone. */
  day?: string;
}) {
  const move = bookings.useMoveClass?.();
  const [undo, setUndo] = useState<Moved | null>(null);
  useEffect(() => {
    if (!undo) return undefined;
    const done = setTimeout(() => setUndo(null), 8000);
    return () => clearTimeout(done);
  }, [undo]);
  const [dropped, setDropped] = useState<Dropped | null>(null);
  const [asked, setAsked] = useState<Asked | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  // Who the last move put in two classes at once, until staff have read it.
  const [twice, setTwice] = useState<readonly Clash[]>([]);
  const now = Date.now();
  const week = weekDays(monday, classes, today, closed);
  const all = week.flatMap((d) => d.times);
  const days = day ? week.filter((d) => d.date === day) : week;
  const close = () => {
    setDropped(null);
    setAsked(null);
    setProblem(null);
  };
  const send = async (every: boolean, confirm?: number) => {
    if (!dropped || !move) return;
    setProblem(null);
    try {
      const out = await move.mutateAsync({
        classId: dropped.klass.id,
        date: dropped.date,
        time: dropped.starts,
        length: Number(dropped.length),
        every,
        ...(confirm ? { confirm } : {}),
      });
      if (out.result === "confirm") {
        setAsked({
          every,
          classes: out.classes,
          moved: out.moved,
          cancelled: out.cancelled,
          clashes: out.clashes ?? [],
        });
        return;
      }
      setMessage(`${nameOf(dropped.klass)} moved`);
      setTwice(out.clashes);
      // It goes back where it was, alone or every week, unless a class was cancelled by the move:
      // that one would stay cancelled.
      const was = out.cancelled.classes ? null : weekItem(dropped.klass);
      setUndo(
        was
          ? {
              classId: dropped.klass.id,
              name: nameOf(dropped.klass),
              date: was.date,
              time: was.starts,
              length: Number(was.length),
              every,
            }
          : null,
      );
      close();
      onChanged?.();
    } catch (error) {
      setAsked(null);
      setProblem(
        error instanceof Error && error.message
          ? error.message
          : "The class was not moved. Try again.",
      );
    }
  };
  const back = async () => {
    if (!undo || !move) return;
    const input = {
      classId: undo.classId,
      date: undo.date,
      time: undo.time,
      length: undo.length,
      every: undo.every,
    };
    setUndo(null);
    setTwice([]);
    try {
      // The people booked were asked about once already: it goes back with them.
      const out = await move.mutateAsync(input);
      if (out.result === "confirm") await move.mutateAsync({ ...input, confirm: out.classes });
      setMessage(`${undo.name} put back`);
    } catch {
      setMessage(`${undo.name} was not put back`);
    }
    onChanged?.();
  };
  const name = dropped ? nameOf(dropped.klass) : "";
  // This week's class by its day; another week's by its date, so it is never taken for this one.
  const thisWeek = monday <= today && today < addDays(monday, 7);
  const only = dropped
    ? thisWeek
      ? "Only this week"
      : `Only ${formatDay(dropped.date, { weekday: "short", year: false })}`
    : "";
  const weekday = dropped
    ? (WEEK_DAYS[(new Date(`${dropped.date}T00:00:00Z`).getUTCDay() + 6) % 7]?.label ?? "")
    : "";
  const every = dropped ? `Every ${weekday} from ${formatDay(dropped.date, { year: false })}` : "";
  return (
    <>
      <TwoAtOnce clashes={twice} onClose={() => setTwice([])} />
      <HourCalendar<WeekItem>
        days={days}
        all={all}
        opensAt={all.map((item) => item.starts).sort()[0] ?? "06:00"}
        snug={Boolean(snug)}
        {...(current ? { current } : {})}
        {...(empty ? { empty } : {})}
        {...(className ? { className } : {})}
        movable={(item) => movable(item.klass, now)}
        {...(onClosed ? { onClosed } : {})}
        {...(onAdd ? { onAdd } : {})}
        {...(move
          ? {
              onDrag: (item, on, date, starts, length) =>
                setDropped({ klass: item.klass, on, date, starts, length }),
            }
          : {})}
        block={(item, _date, place) => (
          <ClassBlock
            klass={item.klass}
            starts={item.starts}
            height={place.height}
            narrow={place.narrow}
            ended={item.klass.endsAt ? Date.parse(item.klass.endsAt) < now : false}
            current={current === item.klass.id}
            {...(onOpen ? { onOpen } : {})}
          />
        )}
      />
      {dropped ? (
        <AlertDialog open onOpenChange={(open) => (open ? undefined : close())}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{`Move ${name}?`}</AlertDialogTitle>
              <AlertDialogDescription>
                {asked
                  ? touchedLine(asked.moved, asked.cancelled)
                  : placeLine(dropped.date, dropped.starts, dropped.length)}
              </AlertDialogDescription>
              {problem ? <FieldError>{problem}</FieldError> : null}
            </AlertDialogHeader>
            {asked ? <TwoAtOnce clashes={asked.clashes} /> : null}
            <AlertDialogFooter>
              <AlertDialogCancel>Keep as it is</AlertDialogCancel>
              {asked ? (
                <Button
                  disabled={move?.isPending}
                  onClick={() => void send(asked.every, asked.classes)}
                >
                  Move class
                </Button>
              ) : (
                <>
                  <Button
                    variant={dropped.klass.weekly ? "outline" : "default"}
                    disabled={move?.isPending}
                    onClick={() => void send(false)}
                  >
                    {dropped.klass.weekly ? only : "Move class"}
                  </Button>
                  {dropped.klass.weekly ? (
                    <Button disabled={move?.isPending} onClick={() => void send(true)}>
                      {every}
                    </Button>
                  ) : null}
                </>
              )}
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      ) : null}
      {undo ? (
        <div
          role="status"
          data-slot="undo"
          className="fixed right-6 bottom-6 z-30 flex items-center gap-6 rounded-lg border border-border bg-background px-5 py-3 shadow-lg max-md:inset-x-4 max-md:right-4"
        >
          <span className="text-sm font-medium text-foreground">{`${undo.name} moved`}</span>
          <Button variant="link" className="h-auto p-0 max-md:min-h-11" onClick={() => void back()}>
            Undo
          </Button>
        </div>
      ) : message ? (
        <p role="status" className="sr-only">
          {message}
        </p>
      ) : null}
    </>
  );
}

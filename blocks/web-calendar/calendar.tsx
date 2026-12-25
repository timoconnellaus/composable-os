// The customer's calendar (stage 142, ADR 2020), for the web: everything booked for them and the
// children they act for, whichever pack it is: a month to press a day of, and the list under it by
// day. The same list and month as the phone's Calendar tab (native-calendar), from the same shared
// logic. Each entry downloads as a file a calendar app opens, and leads to the section of the page
// where its pack changes it. It names no pack, and whose entries these are is the host's
// (me.calendar).
import {
  CALENDAR_SAYS,
  CALENDAR_WEEKDAYS,
  type CalendarAnswer,
  type CalendarCell,
  type CalendarEntry,
  type CalendarHooks,
  calendarDays,
  calendarRange,
  childrenKey,
  entryDetail,
  entryFile,
  entryState,
  entryTitle,
  keptWords,
  monthAfter,
  monthCells,
  monthStart,
  monthTitle,
  nothingOn,
  todayIn,
} from "@composable-os/client";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { cn } from "../ui-utils/utils.ts";

export function YourCalendar({
  calendar,
  sectionHref,
  book,
}: {
  calendar: Pick<CalendarHooks, "useCalendar">;
  /** Where a pack's section is on the page (`bookings.mine`), or nothing when it is not drawn. */
  sectionHref?: (section: string) => string | undefined;
  /** The way to book, offered where nothing is: "Book a class". */
  book?: { label: string; href: string };
}) {
  // The answer before this one: its zone and its children stay while another month is on its way.
  const last = useRef<CalendarAnswer | null>(null);
  const today = todayIn(last.current?.timeZone);
  const [asked, setAsked] = useState<string | null>(null);
  const [day, setDay] = useState<string | null>(null);
  const month = asked ?? monthStart(today);
  const read = calendar.useCalendar(calendarRange(month, today));
  if (read.data) last.current = read.data;
  const step = (by: number) => {
    setAsked(monthAfter(month, by));
    setDay(null);
  };

  const entries = read.data?.entries ?? [];
  const days = calendarDays(entries, { month, today, day });
  const names = childrenKey((read.data ?? last.current)?.children ?? []);
  // A day or a month gone by has nothing left to book.
  const mayBook = (day ?? calendarRange(month, today).until) >= today;

  return (
    <div className="grid gap-4">
      {read.data?.keptAt ? (
        <p className="bg-muted rounded-md p-3 text-sm" role="status">
          {keptWords(read.data.keptAt)}
        </p>
      ) : null}
      <div className="grid max-w-md gap-1 rounded-md border p-2">
        <div className="flex items-center gap-1 pl-2">
          <h3 className="flex-1 font-medium" aria-live="polite">
            {monthTitle(month, today)}
          </h3>
          <Button
            type="button"
            variant="ghost"
            size="icon-touch"
            aria-label={CALENDAR_SAYS.previous}
            onClick={() => step(-1)}
          >
            <ChevronLeft aria-hidden />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-touch"
            aria-label={CALENDAR_SAYS.next}
            onClick={() => step(1)}
          >
            <ChevronRight aria-hidden />
          </Button>
        </div>
        <div
          className="text-muted-foreground -mx-1 grid grid-cols-7 text-center text-xs"
          aria-hidden
        >
          {CALENDAR_WEEKDAYS.map((weekday) => (
            <span key={weekday.name}>{weekday.letter}</span>
          ))}
        </div>
        {/* The grid runs to the card's edges, so a day is 44 wide on the narrowest phone. */}
        <div className="-mx-2 grid grid-cols-7">
          {monthCells(entries, { month, today, day })
            .flat()
            .map((cell, i) =>
              cell ? (
                <DayButton
                  key={cell.key}
                  cell={cell}
                  onPress={() => setDay(cell.key === day ? null : cell.key)}
                />
              ) : (
                // biome-ignore lint/suspicious/noArrayIndexKey: an empty place has no date.
                <span key={`empty-${i}`} />
              ),
            )}
        </div>
        {names ? (
          <p className="text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 px-2 py-1 text-sm">
            <span className="flex items-center gap-1.5">
              <span className="bg-primary-ink size-2 rounded-full" aria-hidden />
              {CALENDAR_SAYS.you}
            </span>
            <span className="flex min-w-0 items-center gap-1.5">
              <span className="bg-kind-violet size-2 shrink-0 rounded-full" aria-hidden />
              {names}
            </span>
          </p>
        ) : null}
      </div>
      {!read.data ? (
        read.error ? (
          <div className="grid justify-items-start gap-2">
            <FieldError>{CALENDAR_SAYS.failed}</FieldError>
            {read.refetch ? (
              <Button type="button" variant="outline" size="touch" onClick={() => read.refetch?.()}>
                {CALENDAR_SAYS.again}
              </Button>
            ) : null}
          </div>
        ) : (
          <p aria-busy="true">{CALENDAR_SAYS.loading}</p>
        )
      ) : days.length ? (
        days.map((group) => (
          <section key={group.day} className="grid gap-2" aria-labelledby={`day-${group.day}`}>
            <h3 id={`day-${group.day}`} className="font-medium">
              {group.title}
            </h3>
            <ul className="grid gap-2">
              {group.entries.map((entry) => (
                <EntryRow
                  key={`${entry.kind}:${entry.id}`}
                  entry={entry}
                  href={entry.section ? sectionHref?.(entry.section) : undefined}
                />
              ))}
            </ul>
          </section>
        ))
      ) : (
        <p className="text-muted-foreground">
          {nothingOn({ month, today, day })}
          {book && mayBook ? (
            <>
              {". "}
              <a className="text-primary-ink underline" href={book.href}>
                {book.label}
              </a>
            </>
          ) : null}
        </p>
      )}
      {read.data?.more ? <p className="text-muted-foreground">{CALENDAR_SAYS.more}</p> : null}
    </div>
  );
}

function DayButton({ cell, onPress }: { cell: CalendarCell; onPress: () => void }) {
  return (
    <button
      type="button"
      aria-label={cell.said}
      aria-pressed={cell.picked}
      onClick={onPress}
      className={cn(
        "hover:bg-accent focus-visible:border-ring focus-visible:ring-ring/50 flex h-11 flex-col items-center justify-center gap-0.5 rounded-md border-2 border-transparent text-sm tabular-nums outline-none focus-visible:ring-[3px]",
        cell.past && "text-muted-foreground",
        cell.today && "border-muted-foreground font-semibold",
        cell.picked &&
          "border-primary bg-primary text-primary-foreground hover:bg-primary/90 font-semibold",
      )}
    >
      {cell.number}
      <span className="flex h-1.5 gap-0.5" aria-hidden>
        {cell.mine ? (
          <span
            className={cn(
              "size-1.5 rounded-full",
              cell.picked ? "bg-primary-foreground" : "bg-primary-ink",
            )}
          />
        ) : null}
        {cell.child ? (
          <span
            className={cn(
              "size-1.5 rounded-full",
              cell.picked ? "bg-primary-foreground" : "bg-kind-violet",
            )}
          />
        ) : null}
      </span>
    </button>
  );
}

function EntryRow({ entry, href }: { entry: CalendarEntry; href: string | undefined }) {
  const state = entryState(entry);
  const toCome =
    (entry.state === "booked" || entry.state === "waiting") &&
    Date.parse(entry.endsAt) > Date.now();
  return (
    <li
      className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3"
      data-entry={entry.id}
      data-state={entry.state}
    >
      <div className="grid min-w-0 gap-0.5">
        <strong className="font-medium">{entryTitle(entry)}</strong>
        <span className="text-muted-foreground text-sm">
          {[entryDetail(entry), entry.who].filter(Boolean).join(" · ")}
        </span>
        {entry.person.self ? null : (
          <span className="flex items-center gap-1.5 text-sm font-medium">
            <span className="bg-kind-violet size-1.5 rounded-full" aria-hidden />
            {entry.person.name}
          </span>
        )}
        {state ? <span className="text-sm">{state}</span> : null}
      </div>
      {toCome ? (
        <div className="flex flex-wrap gap-2">
          {href ? (
            <Button asChild variant="outline" size="touch">
              <a href={href} aria-label={`Change ${entry.title}, ${entryTitle(entry)}`}>
                Change
              </a>
            </Button>
          ) : null}
          <Button
            type="button"
            variant="outline"
            size="touch"
            aria-label={`Add ${entry.title} to your calendar`}
            onClick={() => download(entry)}
          >
            Add to calendar
          </Button>
        </div>
      ) : null}
    </li>
  );
}

/** Saves one entry as a calendar file, which the reader's own calendar app opens. */
function download(entry: CalendarEntry) {
  const url = URL.createObjectURL(new Blob([entryFile(entry)], { type: "text/calendar" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "booking.ics";
  link.click();
  // After the browser has started on it.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

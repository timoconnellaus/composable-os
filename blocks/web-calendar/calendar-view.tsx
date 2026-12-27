// The website's calendar as it is drawn (calendar.tsx holds its data): the month, then the list under
// it by day. Drawn to match the phone's Calendar tab, in the site's own colours
// (.kim/mockups/gym/one-calendar/).
import {
  CALENDAR_SAYS,
  CALENDAR_WEEKDAYS,
  type CalendarCell,
  type CalendarEntry,
  type CalendarRead,
  calendarDays,
  childrenKey,
  entryDetail,
  entryFile,
  entryState,
  entryTitle,
  keptWords,
  monthCells,
  monthTitle,
  nothingOn,
} from "@composable-os/client";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "../ui-button/button.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { Toggle } from "../ui-toggle/toggle.tsx";
import { cn } from "../ui-utils/utils.ts";

export interface CalendarViewProps {
  /** The first day of the month shown (`2026-03-01`), today, and the day pressed. */
  month: string;
  today: string;
  day: string | null;
  /** The time now: what is over can no longer be changed. */
  now: number;
  read: { data?: CalendarRead; error: unknown; refetch?: () => unknown };
  /** The children they act for, while another month is on its way. */
  family: { id: string; name: string }[];
  /** Another month: one on, or one back. */
  onStep: (by: number) => void;
  onDay: (day: string | null) => void;
  /** Where a pack's section is on the page (`bookings.mine`), or nothing when it is not drawn. */
  sectionHref?: ((section: string) => string | undefined) | undefined;
  /** The way to book, offered where nothing is: "Book a class". */
  book?: { label: string; href: string } | undefined;
}

export function CalendarView({
  month,
  today,
  day,
  now,
  read,
  family,
  onStep,
  onDay,
  sectionHref,
  book,
}: CalendarViewProps) {
  const entries = read.data?.entries ?? [];
  const days = calendarDays(entries, { month, today, day });
  const names = childrenKey(read.data?.children ?? family);
  // A day or a month gone by has nothing left to book.
  const mayBook = day ? day >= today : month.slice(0, 7) >= today.slice(0, 7);

  return (
    <div className="grid gap-4">
      {read.data?.keptAt ? (
        <p className="bg-muted rounded-md p-3 text-sm" role="status">
          {keptWords(read.data.keptAt)}
        </p>
      ) : null}
      <div className="grid max-w-md gap-1 sm:rounded-md sm:border sm:p-2">
        <div className="flex items-center gap-1 sm:pl-2">
          <h3 className="flex-1 font-medium" aria-live="polite">
            {monthTitle(month, today)}
          </h3>
          <Button
            type="button"
            variant="ghost"
            size="icon-touch"
            aria-label={CALENDAR_SAYS.previous}
            onClick={() => onStep(-1)}
          >
            <ChevronLeft aria-hidden />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-touch"
            aria-label={CALENDAR_SAYS.next}
            onClick={() => onStep(1)}
          >
            <ChevronRight aria-hidden />
          </Button>
        </div>
        <div
          className="text-muted-foreground -mx-2 grid grid-cols-7 text-center text-xs"
          aria-hidden
        >
          {CALENDAR_WEEKDAYS.map((weekday) => (
            <span key={weekday.name}>{weekday.letter}</span>
          ))}
        </div>
        {/* Past the page's own edge on a narrow phone, so a day is still 44 wide. */}
        <div className="-mx-2 grid grid-cols-7">
          {monthCells(entries, { month, today, day })
            .flat()
            .map((cell, i) =>
              cell ? (
                <DayButton
                  key={cell.key}
                  cell={cell}
                  onPress={() => onDay(cell.key === day ? null : cell.key)}
                />
              ) : (
                // biome-ignore lint/suspicious/noArrayIndexKey: an empty place has no date.
                <span key={`empty-${i}`} />
              ),
            )}
        </div>
        {names ? (
          <p className="text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 py-1 text-sm sm:px-2">
            <span className="flex items-center gap-1.5">
              <span className="bg-primary-ink size-2 rounded-full" aria-hidden />
              {CALENDAR_SAYS.you}
            </span>
            <span className="flex min-w-0 items-center gap-1.5">
              <span
                className="bg-[var(--kind-violet,#7c3aed)] size-2 shrink-0 rounded-full"
                aria-hidden
              />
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
          <PageSkeleton inPage shape="list" label="your calendar" />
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
                  now={now}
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
    <Toggle
      size="touch"
      aria-label={cell.said}
      pressed={cell.picked}
      onPressedChange={onPress}
      className={cn(
        "min-w-0 flex-col gap-0.5 border-2 border-transparent px-0 font-normal tabular-nums",
        cell.past && "text-muted-foreground",
        cell.today && "border-muted-foreground font-semibold",
        cell.picked &&
          "border-primary font-semibold data-[state=on]:bg-primary data-[state=on]:text-primary-foreground",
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
              cell.picked ? "bg-primary-foreground" : "bg-[var(--kind-violet,#7c3aed)]",
            )}
          />
        ) : null}
      </span>
    </Toggle>
  );
}

function EntryRow({
  entry,
  now,
  href,
}: {
  entry: CalendarEntry;
  now: number;
  href: string | undefined;
}) {
  const state = entryState(entry);
  const toCome =
    (entry.state === "booked" || entry.state === "waiting") && Date.parse(entry.endsAt) > now;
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
            <span className="bg-[var(--kind-violet,#7c3aed)] size-1.5 rounded-full" aria-hidden />
            {entry.person.name}
          </span>
        )}
        {state ? <span className="text-sm">{state}</span> : null}
      </div>
      {toCome && (href || entry.state === "booked") ? (
        <div className="flex flex-wrap gap-2">
          {href ? (
            <Button asChild variant="outline" size="touch">
              <a href={href} aria-label={`Change ${entry.title}, ${entryTitle(entry)}`}>
                Change
              </a>
            </Button>
          ) : null}
          {entry.state === "booked" ? (
            <Button
              type="button"
              variant="outline"
              size="touch"
              aria-label={`Add ${entry.title} to your calendar`}
              onClick={() => download(entry)}
            >
              Add to calendar
            </Button>
          ) : null}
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

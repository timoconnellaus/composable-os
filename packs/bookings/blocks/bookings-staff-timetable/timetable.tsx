// The timetable, for staff (stage 86 step 2, U35: the calendar with its roll): a week of classes
// opening on today, each class a block at its time showing who takes it, where, and how many are
// booked against its places ("12 / 16"). Pressing a class opens its roll in a sheet beside the
// week (U30). On a phone the week is a strip of days and the chosen day's classes as rows.
//
// A class's times are read in its own zone (ADR 0460); which classes exist, their places and
// counts are the host's day view, asked for the seven days shown.
import {
  addDays,
  dateIn,
  formatClockRange,
  formatDay,
  formatDayRange,
  formatMinuteOfDay,
  minuteOfDayIn,
  todayIn,
  viewerTimeZone,
  weekdayName,
  weekOf,
} from "@composable-os/client";
import type { BookingsHooks, StaffClass } from "@composable-os/pack-bookings/client";
import { classPhase } from "@composable-os/pack-bookings/client";
import { useMemo, useState } from "react";
import type { BookInHooks } from "../bookings-class-list/book-in.tsx";
import {
  ClassRow,
  countLabelOf,
  countOf,
  isCancelled,
  startOf,
  titleOf,
  whereOf,
} from "../bookings-class-list/class-row.tsx";
import { type RollHooks, RollSheet } from "../bookings-class-list/roll.tsx";
import { type Glossary, useNow, useWords } from "../bookings-class-list/words.ts";
import { Button } from "../ui-button/button.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { Skeleton } from "../ui-skeleton/skeleton.tsx";
import { WeekCalendar, type WeekCalendarEvent } from "../ui-week-calendar/week-calendar.tsx";
import { WorkFlag } from "../ui-work-row/work-row.tsx";

export type TimetableHooks = RollHooks & Pick<BookingsHooks, "useDay"> & Partial<BookInHooks>;

interface ClassEvent extends WeekCalendarEvent {
  klass: StaffClass;
}

export function StaffTimetable({
  bookings,
  glossary,
}: {
  bookings: TimetableHooks;
  glossary?: Glossary;
}) {
  const t = useWords(glossary);
  const zone = viewerTimeZone();
  const today = todayIn(zone);
  const now = useNow();
  // Opens on today: this week, and on a phone today's own day.
  const [from, setFrom] = useState(() => weekOf(today));
  const [selected, setSelected] = useState(today);
  const [opened, setOpened] = useState<string | null>(null);
  const week = bookings.useDay({ date: from, timeZone: zone, days: 7 });

  const days = useMemo(
    () =>
      Array.from({ length: 7 }, (_, index) => {
        const date = addDays(from, index);
        return {
          date,
          weekday: weekdayName(date),
          day: String(Number(date.slice(8))),
          label: formatDay(date, { weekday: "long", month: "long", year: false }),
          today: date === today,
        };
      }),
    [from, today],
  );
  const events = useMemo<ClassEvent[]>(
    () =>
      (week.data?.classes ?? []).flatMap((klass) => {
        const start = minuteOfDayIn(klass.startsAt, klass.timeZone ?? zone);
        if (start === null) return [];
        const end = minuteOfDayIn(klass.endsAt, klass.timeZone ?? zone);
        return [
          {
            id: klass.id,
            date: dateIn(klass.startsAt, klass.timeZone ?? zone),
            start,
            // A class with no end is drawn an hour long; one past midnight is cut at it.
            end: end === null ? start + 60 : end <= start ? 24 * 60 : end,
            klass,
          },
        ];
      }),
    [week.data, zone],
  );
  const open = opened ? week.data?.classes.find((klass) => klass.id === opened) : undefined;

  const move = (weeks: number) => {
    const next = addDays(from, weeks * 7);
    setFrom(next);
    // A phone keeps the same weekday in the week it moves to.
    setSelected(addDays(selected, weeks * 7));
  };

  return (
    <>
      {week.error ? (
        <div className="mb-3 grid justify-items-start gap-2">
          <FieldError>{t("timetable.error")}</FieldError>
          <Button variant="outline" size="sm" onClick={() => void week.refetch?.()}>
            {t("common.retry")}
          </Button>
        </div>
      ) : null}
      <div aria-busy={week.isPending || undefined} data-testid="staff-timetable">
        <WeekCalendar
          label={t("timetable.label")}
          title={formatDayRange(from, addDays(from, 6))}
          days={days}
          events={events}
          selected={selected}
          onSelectedChange={setSelected}
          onPrev={() => move(-1)}
          onNext={() => move(1)}
          onToday={() => {
            setFrom(weekOf(today));
            setSelected(today);
          }}
          prevLabel={t("timetable.prev")}
          nextLabel={t("timetable.next")}
          todayLabel={t("timetable.today")}
          hourLabel={(minute) => formatMinuteOfDay(minute).replace(":00", "")}
          now={minuteOfDayIn(new Date(now), zone)}
          quiet={(event) => isCancelled(event.klass) || classPhase(event.klass, now) === "earlier"}
          eventLabel={({ klass }) =>
            [
              titleOf(t, klass),
              formatClockRange(klass.startsAt, klass.endsAt, klass.timeZone),
              whereOf(klass),
              isCancelled(klass) ? t("class.cancelled") : countLabelOf(t, klass),
            ]
              .filter(Boolean)
              .join(", ")
          }
          renderEvent={({ klass }) => (
            <>
              {/* Three lines, never squashed: a 45-minute class holds all three. */}
              <span className="shrink-0 truncate font-medium">{titleOf(t, klass)}</span>
              <span className="shrink-0 truncate tabular-nums">
                <span className="text-muted-foreground">{startOf(klass)}</span>
                {" · "}
                {isCancelled(klass) ? (
                  t("class.cancelled")
                ) : (
                  <>
                    {countOf(t, klass)}
                    {klass.waiting > 0 ? (
                      <>
                        {" · "}
                        <WorkFlag>{t("class.waiting", { count: klass.waiting })}</WorkFlag>
                      </>
                    ) : null}
                  </>
                )}
              </span>
              <span className="shrink-0 truncate text-muted-foreground">
                {[klass.coach, klass.room].filter(Boolean).join(" · ")}
              </span>
            </>
          )}
          renderRow={({ klass }) => (
            <ClassRow
              key={klass.id}
              t={t}
              klass={klass}
              quiet={classPhase(klass, now) === "earlier"}
              onOpen={() => setOpened(klass.id)}
            />
          )}
          onOpen={(event) => setOpened(event.id)}
          emptyDay={
            week.isPending ? (
              <Skeleton className="h-24" />
            ) : (
              <p className="rounded-xl border px-4 py-6 text-center text-sm text-muted-foreground">
                {t("timetable.emptyDay")}
              </p>
            )
          }
          empty={
            week.isPending ? (
              <Skeleton className="h-64" />
            ) : week.error ? null : (
              <EmptyState
                title={t("timetable.empty.title")}
                description={t("timetable.empty.help")}
              />
            )
          }
        />
      </div>
      {open ? (
        <RollSheet
          bookings={bookings}
          klass={open}
          onClose={() => {
            setOpened(null);
            void week.refetch?.();
          }}
          t={t}
          glossary={glossary}
        />
      ) : null}
    </>
  );
}

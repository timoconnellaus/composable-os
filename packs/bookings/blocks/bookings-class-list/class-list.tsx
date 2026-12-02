// Today's classes, for a coach and the front desk (stage 86 step 2; a day's-work screen, D1 to
// D5): how many are on and how many are still to come, then the classes in the order a person
// needs them: on now, next, and earlier today. Each row is two lines (its time and name; who
// takes it and where) with how full it is at the end, and opens its roll in a sheet beside the
// list (U30). On a class's own page the screen is that class's roll.
//
// `UpNext` is the same list cut for the top of Today: a coach's own classes and shifts, the one
// on now and the next ones first; an owner, who coaches none, sees the gym's.
//
// Which classes a person may open, when a roll opens and what a tick does are the host's.
import { formatClock, todayIn, viewerTimeZone } from "@composable-os/client";
import type { BookingsHooks, DayView, StaffClass } from "@composable-os/pack-bookings/client";
import { groupClasses } from "@composable-os/pack-bookings/client";
import { useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { Card } from "../ui-card/card.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { Skeleton } from "../ui-skeleton/skeleton.tsx";
import { WorkGroup, WorkList, WorkRow, WorkSummary } from "../ui-work-row/work-row.tsx";
import type { BookInHooks } from "./book-in.tsx";
import { ClassRow } from "./class-row.tsx";
import { Roll, type RollHooks, RollSheet } from "./roll.tsx";
import { type Glossary, useNow, useWords, type Words } from "./words.ts";

export type ClassListHooks = RollHooks & Pick<BookingsHooks, "useDay"> & Partial<BookInHooks>;

type Shift = DayView["shifts"][number];
type Entry = { key: string; startsAt: string | null; endsAt: string | null } & (
  | { klass: StaffClass; shift?: undefined }
  | { shift: Shift; klass?: undefined }
);

const byStart = (a: Entry, b: Entry) => (a.startsAt ?? "").localeCompare(b.startsAt ?? "");

/**
 * The screen (stage 47): on a class's page, that class's roll; opened from the menu, today's
 * classes in this browser's zone. The admin passes it the pack's hooks and the product's glossary.
 */
export function TodayClassList({
  bookings,
  classId,
  glossary,
}: {
  bookings: ClassListHooks;
  classId?: string;
  glossary?: Glossary;
}) {
  const t = useWords(glossary);
  if (classId) {
    return (
      <Card className="gap-0 py-2">
        <Roll bookings={bookings} classId={classId} t={t} heading />
      </Card>
    );
  }
  return <TodayClasses bookings={bookings} t={t} glossary={glossary} />;
}

/** Today's day view, and the class whose roll is open. */
function useToday(bookings: Pick<BookingsHooks, "useDay">) {
  const timeZone = viewerTimeZone();
  const day = bookings.useDay({ date: todayIn(timeZone), timeZone });
  const [opened, setOpened] = useState<string | null>(null);
  const open = opened ? day.data?.classes.find((klass) => klass.id === opened) : undefined;
  return {
    day,
    open,
    setOpened,
    // The counts on the list are read again once a roll closes (someone was booked in).
    close: () => {
      setOpened(null);
      void day.refetch?.();
    },
  };
}

function Rows({
  t,
  entries,
  quiet = false,
  onOpen,
}: {
  t: Words;
  entries: readonly Entry[];
  quiet?: boolean;
  onOpen: (classId: string) => void;
}) {
  return (
    <WorkList>
      {entries.map((entry) =>
        entry.klass ? (
          <ClassRow
            key={entry.key}
            t={t}
            klass={entry.klass}
            quiet={quiet}
            onOpen={() => onOpen(entry.klass.id)}
          />
        ) : (
          <WorkRow
            key={entry.key}
            data-shift={entry.shift.id}
            leading={
              <span className="w-[4.25rem] text-sm text-muted-foreground tabular-nums">
                {formatClock(entry.shift.startsAt, entry.shift.timeZone)}
              </span>
            }
            title={entry.shift.title}
            detail={[
              entry.shift.endsAt
                ? t("list.until", { time: formatClock(entry.shift.endsAt, entry.shift.timeZone) })
                : null,
              entry.shift.place,
            ]
              .filter(Boolean)
              .join(" · ")}
            quiet={quiet}
          />
        ),
      )}
    </WorkList>
  );
}

function TodayClasses({
  bookings,
  t,
  glossary,
}: {
  bookings: ClassListHooks;
  t: Words;
  glossary?: Glossary | undefined;
}) {
  const { day, open, setOpened, close } = useToday(bookings);
  const now = useNow();
  if (day.isPending) return <Skeleton className="h-48" aria-busy="true" />;
  if (day.error || !day.data) {
    return (
      <div className="grid justify-items-start gap-2">
        <FieldError>{t("list.error")}</FieldError>
        <Button variant="outline" size="sm" onClick={() => void day.refetch?.()}>
          {t("common.retry")}
        </Button>
      </div>
    );
  }
  const entries: Entry[] = day.data.classes.map((klass) => ({
    key: klass.id,
    startsAt: klass.startsAt,
    endsAt: klass.endsAt,
    klass,
  }));
  if (!entries.length) {
    return <EmptyState title={t("list.empty.title")} description={t("list.empty.help")} />;
  }
  const groups = groupClasses(entries, now);
  const running = (list: Entry[]) => list.filter((e) => e.klass?.state !== "cancelled").length;
  return (
    <>
      <Card className="gap-0 py-0" data-testid="today-classes">
        <WorkSummary
          title={t("list.summary", { count: running(entries) })}
          detail={t("list.left", { count: running(groups.now) + running(groups.next) })}
          className="border-b"
        />
        {groups.now.length > 0 && (
          <WorkGroup title={t("list.now")} count={groups.now.length}>
            <Rows t={t} entries={groups.now} onOpen={setOpened} />
          </WorkGroup>
        )}
        {groups.next.length > 0 && (
          <WorkGroup title={t("list.next")} count={groups.next.length}>
            <Rows t={t} entries={groups.next} onOpen={setOpened} />
          </WorkGroup>
        )}
        {groups.earlier.length > 0 && (
          <WorkGroup title={t("list.earlier")} count={groups.earlier.length} quiet>
            <Rows t={t} entries={groups.earlier} quiet onOpen={setOpened} />
          </WorkGroup>
        )}
      </Card>
      {open ? (
        <RollSheet bookings={bookings} klass={open} onClose={close} t={t} glossary={glossary} />
      ) : null}
    </>
  );
}

/** How many of what is still to come the top of Today shows before "N more today". */
const NEXT_SHOWN = 2;

/**
 * The top of Today (stage 86 step 2): what this person is on now and next. A coach's own classes
 * and shifts; for someone who coaches none today (an owner), the gym's classes. Nothing left
 * today: nothing is drawn, and Today goes straight to what waits.
 */
export function UpNext({ bookings, glossary }: { bookings: ClassListHooks; glossary?: Glossary }) {
  const t = useWords(glossary);
  const { day, open, setOpened, close } = useToday(bookings);
  const now = useNow();
  const [all, setAll] = useState(false);
  if (day.isPending) return <Skeleton className="h-24" aria-busy="true" />;
  // Today still stands without it: what waits is below.
  if (day.error || !day.data) return null;
  const classes = day.data.classes.filter((klass) => klass.state !== "cancelled");
  const own = classes.filter((klass) => klass.mine);
  const entries: Entry[] = [
    ...(own.length ? own : classes).map((klass) => ({
      key: klass.id,
      startsAt: klass.startsAt,
      endsAt: klass.endsAt,
      klass,
    })),
    ...day.data.shifts.map((shift) => ({
      key: `shift:${shift.id}`,
      startsAt: shift.startsAt,
      endsAt: shift.endsAt,
      shift,
    })),
  ].sort(byStart);
  const groups = groupClasses(entries, now);
  if (!groups.now.length && !groups.next.length) return null;
  const next = all ? groups.next : groups.next.slice(0, NEXT_SHOWN);
  const more = groups.next.length - next.length;
  return (
    <section aria-labelledby="up-next-title" className="grid gap-3" data-testid="up-next">
      <h2 id="up-next-title" className="text-lg font-semibold">
        {groups.now.length ? t("list.onNow") : t("list.upNext")}
      </h2>
      <Card className="gap-0 py-0">
        {groups.now.length > 0 && <Rows t={t} entries={groups.now} onOpen={setOpened} />}
        {groups.now.length > 0 && next.length > 0 && (
          <WorkGroup title={t("list.next")} className="border-t">
            <Rows t={t} entries={next} onOpen={setOpened} />
          </WorkGroup>
        )}
        {groups.now.length === 0 && <Rows t={t} entries={next} onOpen={setOpened} />}
        {more > 0 || all ? (
          <div className="border-t px-2 py-1">
            <Button
              variant="ghost"
              size="sm"
              className="text-muted-foreground max-sm:h-11"
              aria-expanded={all}
              onClick={() => setAll((on) => !on)}
            >
              {all ? t("list.less") : t("list.more", { count: more })}
            </Button>
          </div>
        ) : null}
      </Card>
      {open ? (
        <RollSheet bookings={bookings} klass={open} onClose={close} t={t} glossary={glossary} />
      ) : null}
    </section>
  );
}

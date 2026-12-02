// A class's roll (stage 86 step 2, U35: the calendar with its roll): who is coming, checked in
// with one tap and taken back with the same tap (U20), then the waitlist in the order they joined.
// "Everyone's here" checks the rest in at once, held five seconds with Undo. Once the class has
// started, a name still not here can be marked as not come.
//
// When the roll opens, whether a name can be marked, and who marked it first when two coaches
// tick at once are the host's; this shows its answers, and a refusal on the row it is about.
// Nothing here shows what anyone paid with. "Health note" marks a yes on someone's current health
// form (stage 44, decision 18): the host gives the mark only, never the form.
import { formatClock, formatClockRange, formatDay } from "@composable-os/client";
import type {
  BookingsHooks,
  MarkResult,
  RosterBooking,
  StaffClass,
} from "@composable-os/pack-bookings/client";
import { rollOf } from "@composable-os/pack-bookings/client";
import { useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { ItemSheet } from "../ui-item-sheet/item-sheet.tsx";
import { RowAction } from "../ui-row-action/row-action.tsx";
import { Skeleton } from "../ui-skeleton/skeleton.tsx";
import { Tick } from "../ui-tick/tick.tsx";
import { WorkFlag, WorkGroup, WorkList, WorkRow, WorkSummary } from "../ui-work-row/work-row.tsx";
import { BookIn, type BookInHooks } from "./book-in.tsx";
import { titleOf, whereOf } from "./class-row.tsx";
import type { Glossary, Words } from "./words.ts";
import { useNow } from "./words.ts";

export type RollHooks = Pick<
  BookingsHooks,
  "useRoster" | "useMarkAttended" | "useUndoAttended" | "useMarkNoShow" | "useMarkAll"
>;

type Mark = "attended" | "booked" | "no_show";

/** A class's day and times, in its own zone: "Mon 2 Mar, 5:30 pm–6:15 pm". */
export function whenOf(klass: StaffClass): string {
  if (!klass.startsAt) return "";
  const day = formatDay(klass.startsAt, { zone: klass.timeZone, weekday: "short", year: false });
  return `${day}, ${formatClockRange(klass.startsAt, klass.endsAt, klass.timeZone)}`;
}

/** What a refusal says, from the message file, by the host's reason. */
function refusalWords(
  t: Words,
  out: Extract<MarkResult, { result: "refused" }>,
  klass: StaffClass,
  to: Mark,
): string {
  if (out.reason === "not_started") {
    return to === "no_show" || !out.opensAt
      ? t("roll.refused.notStartedNoShow")
      : t("roll.refused.notStarted", { time: formatClock(out.opensAt, klass.timeZone) });
  }
  if (out.reason === "not_today") return t("roll.refused.notToday");
  return t("roll.refused.changed");
}

export function Roll({
  bookings,
  classId,
  t,
  heading = false,
  onBookIn,
}: {
  bookings: RollHooks;
  classId: string;
  t: Words;
  /** Draw the class's name and time over the roll (on a class's page; a sheet has its own). */
  heading?: boolean;
  /** Opens booking someone into this class, where the screen offers it. */
  onBookIn?: () => void;
}) {
  const list = bookings.useRoster({ classId });
  const tick = bookings.useMarkAttended();
  const untick = bookings.useUndoAttended();
  const noShow = bookings.useMarkNoShow();
  const all = bookings.useMarkAll();
  const now = useNow();
  // What a tap asked for, shown at once while the host answers.
  const [asked, setAsked] = useState<Record<string, Mark>>({});
  const [refused, setRefused] = useState<Record<string, string>>({});

  if (list.isPending) {
    return (
      <div className="grid gap-2 p-4" aria-busy="true">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-12" />
        <Skeleton className="h-12" />
        <Skeleton className="h-12" />
      </div>
    );
  }
  if (list.error || !list.data) {
    return (
      <div className="grid justify-items-start gap-2 p-4">
        <FieldError>{t("roll.error")}</FieldError>
        <Button variant="outline" size="sm" onClick={() => void list.refetch?.()}>
          {t("common.retry")}
        </Button>
      </div>
    );
  }

  const { class: klass } = list.data;
  const stateOf = (b: RosterBooking) => asked[b.id] ?? b.state;
  const shown = list.data.bookings.map((b) => ({ ...b, state: stateOf(b) }));
  const { coming, waiting, here } = rollOf(shown);
  const started = klass.startsAt ? now >= Date.parse(klass.startsAt) : false;
  const stillBooked = coming.filter((b) => b.state === "booked").length;

  async function mark(booking: RosterBooking, to: Mark) {
    setRefused(({ [booking.id]: _gone, ...rest }) => rest);
    setAsked((a) => ({ ...a, [booking.id]: to }));
    try {
      const call = to === "attended" ? tick : to === "booked" ? untick : noShow;
      const out = await call.mutateAsync({ bookingId: booking.id });
      if (out.result === "refused") {
        setRefused((r) => ({ ...r, [booking.id]: refusalWords(t, out, klass, to) }));
      } else if (out.result === "already" && out.markedBy && out.state !== to) {
        setRefused((r) => ({
          ...r,
          [booking.id]: t("roll.already", { name: out.markedBy ?? "" }),
        }));
      }
    } catch {
      setRefused((r) => ({ ...r, [booking.id]: t("common.failed") }));
    }
    await list.refetch?.();
    setAsked(({ [booking.id]: _done, ...rest }) => rest);
  }

  async function markAll() {
    const out = await all.mutateAsync({ classId });
    await list.refetch?.();
    if (out.result === "refused") throw new Error(refusalWords(t, out, klass, "attended"));
  }

  return (
    <section className="grid" aria-label={t("roll.label")} data-testid="roll">
      {heading ? (
        <div className="grid gap-0.5 px-4 pt-2">
          <h2 className="text-lg font-semibold tracking-tight">{titleOf(t, klass)}</h2>
          <p className="text-sm text-muted-foreground">
            {[whenOf(klass), whereOf(klass)].filter(Boolean).join(" · ")}
          </p>
        </div>
      ) : null}
      {coming.length === 0 && waiting.length === 0 ? (
        <EmptyState
          className="m-4"
          title={t("roll.empty.title")}
          description={t("roll.empty.help")}
          action={
            onBookIn ? (
              <Button className="max-sm:h-11" onClick={onBookIn}>
                {t("roll.bookIn")}
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          <WorkSummary
            title={t("roll.here", { here, booked: coming.length })}
            detail={
              waiting.length ? (
                <WorkFlag>{t("class.waiting", { count: waiting.length })}</WorkFlag>
              ) : undefined
            }
            action={
              stillBooked > 1 ? (
                <RowAction
                  id={`all:${classId}`}
                  label={t("roll.allHere")}
                  onAct={markAll}
                  undo={{ kind: "hold" }}
                  done={t("roll.allHere.done")}
                  undone={t("roll.allHere.undone")}
                  undoLabel={t("common.undo")}
                  pending={(seconds) => t("roll.allHere.pending", { seconds })}
                  refusal={(error) =>
                    error instanceof Error && error.message ? error.message : t("common.failed")
                  }
                />
              ) : undefined
            }
          />
          <WorkList aria-label={t("roll.coming")} className="border-t">
            {coming.map((booking) => {
              const name = booking.person?.name ?? t("roll.noName");
              const here = booking.state === "attended";
              const gone = booking.state === "no_show";
              const busy = booking.id in asked;
              const why = refused[booking.id];
              return (
                <WorkRow
                  key={booking.id}
                  data-booking={booking.id}
                  data-state={booking.state ?? undefined}
                  control={
                    <Tick
                      checked={here}
                      busy={busy}
                      label={here ? t("roll.checkedIn", { name }) : t("roll.checkIn", { name })}
                      onCheckedChange={(on) => void mark(booking, on ? "attended" : "booked")}
                    />
                  }
                  title={name}
                  detail={
                    why || gone || booking.healthNote ? (
                      <>
                        {booking.healthNote ? (
                          <WorkFlag data-testid="health-note">{t("roll.healthNote")}</WorkFlag>
                        ) : null}
                        {booking.healthNote && (gone || why) ? " · " : ""}
                        {gone ? t("roll.noShow") : null}
                        {gone && why ? " · " : ""}
                        {why ? <span data-refused>{why}</span> : null}
                      </>
                    ) : undefined
                  }
                  wrap
                  quiet={gone}
                  action={
                    started && booking.state === "booked" && !busy ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-muted-foreground max-sm:h-11"
                        aria-label={t("roll.noShow.mark", { name })}
                        onClick={() => void mark(booking, "no_show")}
                      >
                        {t("roll.noShow")}
                      </Button>
                    ) : undefined
                  }
                />
              );
            })}
          </WorkList>
          {waiting.length > 0 ? (
            <WorkGroup title={t("roll.waitlist")} count={waiting.length} quiet className="border-t">
              <WorkList aria-label={t("roll.waitlist")}>
                {waiting.map((booking, index) => (
                  <WorkRow
                    key={booking.id}
                    data-booking={booking.id}
                    data-state="waiting"
                    leading={
                      <span className="w-9 text-center text-sm text-muted-foreground tabular-nums">
                        {index + 1}
                      </span>
                    }
                    title={booking.person?.name ?? t("roll.noName")}
                    detail={t("roll.place", { position: index + 1 })}
                  />
                ))}
              </WorkList>
            </WorkGroup>
          ) : null}
        </>
      )}
    </section>
  );
}

/**
 * A class's roll in a sheet, beside the list or the timetable it was opened from (U30): the
 * class's name and time at the top, the roll, and "Book someone in" at the foot, which turns the
 * sheet to booking into this class and back.
 */
export function RollSheet({
  bookings,
  klass,
  onClose,
  t,
  glossary,
}: {
  bookings: RollHooks & Partial<BookInHooks>;
  /** The class as the list it was opened from showed it. */
  klass: StaffClass;
  onClose: () => void;
  t: Words;
  glossary?: Glossary | undefined;
}) {
  const [booking, setBooking] = useState(false);
  const canBook =
    klass.state === "scheduled" &&
    Boolean(bookings.useFindPeople && bookings.useBookFor && bookings.useHolds && bookings.useDay);
  return (
    <ItemSheet
      open
      onOpenChange={(open) => !open && onClose()}
      title={titleOf(t, klass)}
      description={[whenOf(klass), whereOf(klass)].filter(Boolean).join(" · ")}
      closeLabel={t("common.close")}
      footer={
        booking ? (
          <Button
            variant="outline"
            className="w-full max-sm:h-11"
            onClick={() => setBooking(false)}
          >
            {t("common.back")}
          </Button>
        ) : canBook ? (
          <Button variant="outline" className="w-full max-sm:h-11" onClick={() => setBooking(true)}>
            {t("roll.bookIn")}
          </Button>
        ) : null
      }
    >
      {booking && canBook ? (
        <BookIn
          bookings={bookings as RollHooks & BookInHooks}
          t={t}
          glossary={glossary}
          into={klass}
          onBooked={() => setBooking(false)}
        />
      ) : (
        <div className="-mx-4 -my-4">
          <Roll
            bookings={bookings}
            classId={klass.id}
            t={t}
            {...(canBook ? { onBookIn: () => setBooking(true) } : {})}
          />
        </div>
      )}
    </ItemSheet>
  );
}

// A class every week, and changing a booking to another time, on the website's My bookings (stage
// 166): what they have booked every week, with a week to skip and a way to stop; and what a booking's
// "Change booking" opens, "Every Tuesday" and the other times of the same class. The owner's drawing is
// of the phone (.kim/mockups/gym/classes/, "class-rep", "rep-one" and "change"): this says the same with
// the website's parts. What is booked, may repeat and has a place is the host's answer.
import {
  type BookingsHooks,
  booksOn,
  dayAndClock,
  dayAndTime,
  everyDay,
  type MyBooking,
  placesLabel,
  useBookingChange,
  useWeeklyBooking,
  type WeeklyBooking,
  type WeeklySteps,
  weekDay,
  weekdayName,
} from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { useId, useState } from "react";
import { StopQuestion } from "../bookings-parts/stop-question.tsx";
import { Button } from "../ui-button/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "../ui-dialog/dialog.tsx";
import { Field, FieldError, FieldLabel } from "../ui-field/field.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { QueueGroup, RowAction, WorkRow } from "../ui-queue/queue.tsx";
import { Switch } from "../ui-switch/switch.tsx";

export type WeeklyHooks = Pick<
  BookingsHooks,
  | "useRepeats"
  | "useRepeatFor"
  | "useRepeatSet"
  | "useRepeatSkip"
  | "useRepeatStop"
  | "useRepeatFollow"
  | "useChangeOptions"
  | "useChange"
>;

/** What the next week of one is up to: "Booked Tue 2 Feb", "Tue 9 Feb books on Tue 2 Feb". */
function nextLine(repeat: WeeklyBooking): string {
  if (repeat.state === "asking") {
    return repeat.newTime
      ? t("gym.repeat.ask.moved", {
          className: repeat.title ?? "Class",
          when: dayAndClock(repeat.newTime),
        })
      : t("gym.repeat.ask.over", {
          className: repeat.title ?? "Class",
          day: weekdayName(repeat.weekday),
        });
  }
  return repeat.weeks
    .slice(0, 3)
    .map((week) => {
      const day = weekDay(week.date);
      if (week.state === "opens") return `${day}: ${booksOn(week, repeat.timeZone)}`;
      const words = {
        booked: t("gym.repeat.week.booked"),
        waiting: t("gym.repeat.week.waiting"),
        skipped: t("gym.repeat.week.skipped"),
        not_booked: t("gym.repeat.notBooked"),
      }[week.state];
      return `${day}: ${words}`;
    })
    .join(" · ");
}

/** "Every week": each class they have every week. Nothing is drawn when there is none. */
export function WeeklyBookings({
  bookings,
  personId,
  say,
  stale,
}: {
  bookings: WeeklyHooks;
  personId: string | undefined;
  /** What was done, in words, for the page to say. */
  say: (message: string) => void;
  stale: () => void;
}) {
  const read = bookings.useRepeats(personId ? { personId } : {});
  const steps = useWeeklyBooking({ useState }, bookings, {
    said: (message) => say(message),
    stale: () => {
      void read.refetch?.();
      stale();
    },
  });
  const all = read.data?.repeats ?? [];
  if (!all.length) return null;
  return (
    <div className="grid gap-2 md:px-40 max-md:px-4">
      {steps.problem ? <FieldError>{steps.problem}</FieldError> : null}
      <QueueGroup
        className="self-stretch"
        tone="plain"
        hasNote={false}
        label={t("gym.repeat.everyWeek")}
        count={all.length}
        rows={all.map((repeat, i) => {
          const next = repeat.weeks.find((w) => w.state !== "skipped" && w.state !== "not_booked");
          const asking = repeat.state === "asking";
          const name = repeat.title ?? "Class";
          const press = (label: string, onClick: () => void) => (
            <RowAction
              key={label}
              className="max-md:self-stretch"
              touch={false}
              state="ready"
              label={label}
              buttonPress={{
                onClick,
                disabled: steps.busy,
                className: "max-md:h-11 max-md:w-full",
                "aria-label": `${label}, ${name}`,
              }}
            />
          );
          return (
            <WorkRow
              key={repeat.id}
              className="self-stretch"
              state="default"
              divider={i > 0}
              title={[dayAndClock(repeat), name].join(" · ")}
              line={nextLine(repeat)}
              hasAction
              hasAttention={false}
              hasFact1={false}
              hasFact2={false}
              hasFact3={false}
              hasLine
              hasName={false}
              action={
                <>
                  {asking && repeat.newTime
                    ? press(
                        t("gym.repeat.ask.follow", { day: weekdayName(repeat.newTime.weekday) }),
                        () => void steps.follow(repeat),
                      )
                    : null}
                  {!asking && next
                    ? press(
                        t("gym.repeat.skipDay", { day: weekDay(next.date) }),
                        () => void steps.skip(repeat, next),
                      )
                    : null}
                  {press(t("gym.repeat.stop", { day: weekdayName(repeat.weekday) }), () =>
                    steps.askStop({
                      repeatId: repeat.id,
                      weekday: repeat.weekday,
                      held: repeat.held,
                    }),
                  )}
                </>
              }
            />
          );
        })}
      />
      <StopDialog steps={steps} />
    </div>
  );
}

/** The member's answer to what becomes of the ones already booked. */
function StopDialog({ steps }: { steps: WeeklySteps }) {
  const { asked, busy } = steps;
  return asked ? (
    <StopQuestion
      weekday={asked.weekday}
      held={asked.held}
      busy={busy}
      onStop={(keep) => void steps.stop(asked, keep)}
      onClose={steps.keepOn}
    />
  ) : null;
}

/** What "Change booking" opens: every week from here on, and the other times of the same class. */
export function ChangeDialog({
  bookings,
  booking,
  say,
  stale,
  onClose,
}: {
  bookings: WeeklyHooks;
  booking: MyBooking;
  say: (message: string) => void;
  stale: () => void;
  onClose: () => void;
}) {
  const id = useId();
  const offer = bookings.useRepeatFor(booking.classId ? { classId: booking.classId } : null);
  const steps = useWeeklyBooking({ useState }, bookings, {
    said: (message) => {
      say(message);
      onClose();
    },
    stale,
  });
  const change = useBookingChange({ useState }, bookings, booking.changeBy ? booking.id : null, {
    changed: (message) => {
      say(message);
      stale();
      onClose();
    },
    stale,
  });
  const found = offer.data;
  const name = booking.title ?? "Class";
  if (steps.asked) return <StopDialog steps={steps} />;
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("gym.repeat.changeBooking")}</DialogTitle>
          <DialogDescription>
            {[name, booking.startsAt && dayAndTime(booking.startsAt, booking.timeZone)]
              .filter(Boolean)
              .join(", ")}
          </DialogDescription>
        </DialogHeader>
        {steps.problem ? <FieldError>{steps.problem}</FieldError> : null}
        {found && (found.may || found.repeatId) ? (
          <Field orientation="horizontal" className="min-h-11 justify-between">
            <FieldLabel htmlFor={id} className="flex-1 flex-col items-start gap-0">
              {everyDay(found)}
              <span className="text-[13px] font-normal text-muted-foreground">
                {t("gym.repeat.booksItself")}
              </span>
            </FieldLabel>
            <Switch
              id={id}
              checked={Boolean(found.repeatId)}
              disabled={steps.busy}
              onCheckedChange={() => {
                if (found.repeatId)
                  steps.askStop({
                    repeatId: found.repeatId,
                    weekday: found.weekday,
                    held: found.held,
                  });
                else if (booking.classId) void steps.set(booking.classId, name, booking.timeZone);
              }}
            />
          </Field>
        ) : null}
        {booking.changeBy ? (
          <section className="grid gap-2" aria-label={t("gym.repeat.changeTime")}>
            <h3 className="text-sm font-medium">{t("gym.repeat.changeTime")}</h3>
            {change.problem ? <FieldError>{change.problem}</FieldError> : null}
            {change.guests && change.classes.length ? (
              <p className="text-sm text-muted-foreground">{change.guests}</p>
            ) : null}
            {change.failed ? (
              <FieldError>{t("gym.repeat.noAnswer")}</FieldError>
            ) : change.loading ? (
              <PageSkeleton inPage shape="list" label="other times" />
            ) : change.classes.length ? (
              <ul className="grid divide-y rounded-lg border">
                {change.classes.map((klass) => {
                  const when = klass.startsAt ? dayAndTime(klass.startsAt, klass.timeZone) : "";
                  return (
                    <li key={klass.id} className="flex items-center justify-between gap-3 p-3">
                      <span className="grid">
                        <span className="text-sm font-medium tabular-nums">{when}</span>
                        <span className="text-[13px] text-muted-foreground">
                          {[
                            klass.staffMember?.name,
                            klass.location?.name,
                            placesLabel(klass.places),
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      </span>
                      <Button
                        size="sm"
                        className="max-md:h-11"
                        disabled={change.to !== null}
                        aria-busy={change.to === klass.id}
                        aria-label={`${t("gym.repeat.changeTo")} ${when}`}
                        onClick={() => void change.changeTo(klass.id)}
                      >
                        {t("gym.repeat.change")}
                      </Button>
                    </li>
                  );
                })}
              </ul>
            ) : change.problem ? null : (
              <p className="text-sm text-muted-foreground">{t("gym.repeat.changeNone")}</p>
            )}
          </section>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

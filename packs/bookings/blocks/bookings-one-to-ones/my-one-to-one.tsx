// One of the member's own one to ones, or a child's, on the website: when, with whom and what
// paid, then Move and Cancel booking. A cancel is asked about first with what it costs now; whether
// it or a move is still free is the host's answer, asked at the press.
import type { BookingsHooks, Coaching, MyOneToOne } from "@composable-os/pack-bookings/client";
import {
  cancelLabel,
  cancelMore,
  cancelTitle,
  coverWords,
  dayHeading,
  freeUntilLabel,
  minutesWith,
  oneToOneTime,
  paidLine,
  secondLine,
  useBring,
  useOneToOneChange,
  videoLinkLine,
  whereLabel,
} from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { useState } from "react";
import { CouldNotLoad, Facts, Loading, Page, Times } from "../bookings-one-to-one-parts/parts.tsx";
import { WhatToBring } from "../bookings-one-to-one-parts/what-to-bring.tsx";
import { Alert, AlertDescription } from "../ui-alert/alert.tsx";
import { Button } from "../ui-button/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui-dialog/dialog.tsx";
import { BirthDateStep } from "../web-birth-date/birth-date-step.tsx";
import { DifferentCoach } from "./coaching.tsx";

export function MyOneToOnePage({
  bookings,
  one,
  forName,
  currency,
  coaching,
  onBack,
  onChanged,
  onStale,
}: {
  bookings: Pick<
    BookingsHooks,
    | "useOneToOneTimes"
    | "useCancelOneToOne"
    | "useMoveOneToOne"
    | "useGiveBirthDate"
    | "useWhatToBring"
    | "useChangeGear"
  >;
  one: MyOneToOne;
  /** The child it is for; nothing for the member's own. */
  forName?: string | null;
  currency: string | null;
  /** What they have standing: a different coach is asked for here. */
  coaching: Coaching;
  onBack: () => void;
  /** Cancelled or moved, in words: the list says so. */
  onChanged: (said: string) => void;
  /** What is shown may be out of date: read it again. */
  onStale: () => void;
}) {
  const run = useOneToOneChange({ useState }, bookings, one, {
    changed: onChanged,
    stale: onStale,
  });
  const bring = useBring(
    { useState },
    bookings,
    one.state === "booked" ? { appointmentId: one.id } : null,
    { locked: Date.parse(one.startsAt ?? "") <= Date.now(), who: forName ?? null },
  );
  const title = one.title ?? t("gym.oneToOne.one");
  const { birth } = run;
  if (birth) {
    return (
      <Page key="birth" back={t("gym.oneToOne.moveTo")} onBack={run.notNow} title={title}>
        <BirthDateStep
          asked={birth}
          hooks={bookings}
          continueLabel={t("gym.oneToOne.move")}
          onGiven={() => void run.moveTo(birth.startsAt)}
          onCancel={run.notNow}
        />
      </Page>
    );
  }
  if (run.moving) {
    const days = run.times.data?.days ?? [];
    return (
      <Page
        key="move"
        back={title}
        onBack={run.stopMove}
        title={t("gym.oneToOne.moveTo")}
        line={minutesWith(one.minutes, one.staffMember?.name)}
        problem={run.problem}
      >
        {run.times.error ? (
          <CouldNotLoad onAgain={() => void run.times.refetch?.()} />
        ) : run.times.isPending ? (
          <Loading />
        ) : days.length ? (
          days.map((day) => (
            <div key={day.date} className="grid gap-2">
              <h3 className="font-medium text-sm">{dayHeading(day.date, one.timeZone)}</h3>
              <Times
                times={day.times}
                zone={one.timeZone}
                label={dayHeading(day.date, one.timeZone)}
                disabled={run.busy}
                onPick={(at) => void run.moveTo(at)}
              />
            </div>
          ))
        ) : (
          <p>{t("gym.oneToOne.noDayWith", { name: one.staffMember?.name ?? "" })}</p>
        )}
      </Page>
    );
  }
  const booked = one.state === "booked";
  const cover = coverWords(one);
  const linkWords = booked ? videoLinkLine(one) : "";
  const asked = run.asked;
  return (
    <Page
      key="one"
      back={t("gym.oneToOne.title")}
      onBack={onBack}
      title={title}
      line={oneToOneTime(one)}
      problem={run.problem}
    >
      <Facts
        facts={[
          { label: t("gym.bookings.coach"), value: one.staffMember?.name ?? "" },
          { label: t("gym.oneToOne.for"), value: forName ?? "" },
          { label: t("gym.oneToOne.secondLabel"), value: secondLine(one, currency) },
          { label: t("gym.bookings.where"), value: one.video ? "" : whereLabel(one) },
          { label: t("gym.oneToOne.paidWith"), value: paidLine(one, currency) },
          {
            label: t("gym.oneToOne.freeToChange"),
            value: one.freeUntil ? freeUntilLabel(one) : "",
          },
        ]}
      />
      {booked && cover ? (
        <Alert variant="warning">
          <AlertDescription>{cover}</AlertDescription>
        </Alert>
      ) : null}
      {booked && !cover && !one.freeUntil ? (
        <p className="text-muted-foreground text-sm">{t("gym.oneToOne.notFree")}</p>
      ) : null}
      {linkWords ? <p className="text-muted-foreground text-sm">{linkWords}</p> : null}
      <WhatToBring bring={bring} />
      {bring.line ? <p className="text-muted-foreground text-sm">{bring.line}</p> : null}
      <div className="flex flex-wrap gap-2">
        {one.videoLink ? (
          <Button asChild size="touch">
            <a href={one.videoLink} target="_blank" rel="noreferrer">
              {t("gym.oneToOne.joinVideo")}
            </a>
          </Button>
        ) : null}
        {booked && one.moveUntil ? (
          <Button
            type="button"
            variant="outline"
            size="touch"
            disabled={run.busy}
            onClick={run.startMove}
          >
            {t("gym.oneToOne.move")}
          </Button>
        ) : null}
        {booked ? (
          <Button
            type="button"
            variant="outline"
            size="touch"
            className="text-destructive"
            disabled={run.busy}
            onClick={() => void run.askCancel()}
          >
            {t("gym.oneToOne.cancelBooking")}
          </Button>
        ) : null}
      </div>
      {booked ? <DifferentCoach bookings={bookings} coaching={coaching} one={one} /> : null}
      <Dialog
        open={Boolean(asked)}
        onOpenChange={(open) => {
          if (!open && !run.busy) run.keep();
        }}
      >
        {asked ? (
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{cancelTitle(one)}</DialogTitle>
              <DialogDescription>
                {[asked.message, cancelMore(asked, one.timeZone)].filter(Boolean).join(" ")}
              </DialogDescription>
            </DialogHeader>
            <DialogFooter className="max-sm:flex-col-reverse max-sm:items-stretch">
              <Button
                type="button"
                variant="outline"
                size="touch"
                disabled={run.busy}
                onClick={run.keep}
              >
                {t("gym.oneToOne.keepIt")}
              </Button>
              <Button
                type="button"
                variant={asked.moveUntil === null ? "destructive" : "outline"}
                className={asked.moveUntil === null ? undefined : "text-destructive"}
                size="touch"
                disabled={run.busy}
                onClick={() => void run.confirmCancel()}
              >
                {cancelLabel(asked)}
              </Button>
              {asked.moveUntil === null ? null : (
                <Button type="button" size="touch" disabled={run.busy} onClick={run.startMove}>
                  {t("gym.oneToOne.moveFree")}
                </Button>
              )}
            </DialogFooter>
          </DialogContent>
        ) : null}
      </Dialog>
    </Page>
  );
}

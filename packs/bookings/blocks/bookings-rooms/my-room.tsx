// One of the member's own room bookings, or a child's, on the website: when and what there is to
// pay, then Move and Cancel booking while they can. After that it says why not, and that they can
// still come.
import type { BookingsHooks, MyRoom } from "@composable-os/pack-bookings/client";
import {
  peopleLabel,
  pricesDiffer,
  roomFreeUntilLabel,
  roomPaidLine,
  roomSpan,
  roomTooLate,
  shortPrice,
  useBring,
  useRoomChange,
  whereLabel,
} from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { useState } from "react";
import { Facts, Page } from "../bookings-one-to-one-parts/parts.tsx";
import { WhatToBring } from "../bookings-one-to-one-parts/what-to-bring.tsx";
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
import { RoomTimes } from "./room-times.tsx";

export function MyRoomPage({
  bookings,
  one,
  forName,
  currency,
  onBack,
  onChanged,
  onStale,
}: {
  bookings: Pick<
    BookingsHooks,
    | "useRoomTimes"
    | "useCancelRoom"
    | "useMoveRoom"
    | "useGiveBirthDate"
    | "useWhatToBring"
    | "useChangeGear"
  >;
  one: MyRoom;
  /** The child it is for; nothing for the member's own. */
  forName?: string | null;
  currency: string | null;
  onBack: () => void;
  /** Cancelled or moved, in words: the list says so. */
  onChanged: (said: string) => void;
  /** What is shown may be out of date: read it again. */
  onStale: () => void;
}) {
  const run = useRoomChange({ useState }, bookings, one, { changed: onChanged, stale: onStale });
  const bring = useBring(
    { useState },
    bookings,
    one.state === "booked" ? { roomBookingId: one.id } : null,
    { locked: Date.parse(one.startsAt) <= Date.now(), who: forName ?? null },
  );
  const title = whereLabel(one) || t("gym.room.room");
  const people = one.people > 1 ? peopleLabel(one.people) : "";
  if (run.birth) {
    return (
      <Page key="birth" back={t("gym.oneToOne.moveTo")} onBack={run.notNow} title={title}>
        <BirthDateStep
          asked={run.birth}
          hooks={bookings}
          continueLabel={t("gym.oneToOne.move")}
          onGiven={() => void run.moveIt()}
          onCancel={run.notNow}
        />
      </Page>
    );
  }
  if (run.moving) {
    return (
      <Page
        key="move"
        back={title}
        onBack={run.stopMove}
        title={t("gym.oneToOne.moveTo")}
        line={[`${one.minutes} min`, people].filter(Boolean).join(" · ")}
        problem={run.problem}
      >
        {run.guests ? <p className="text-muted-foreground text-sm">{run.guests}</p> : null}
        <RoomTimes
          run={run}
          prices={one.owes !== null && !one.included && pricesDiffer(run.days)}
        />
        {run.chosen ? (
          <div className="grid justify-items-start gap-2 border-t pt-3">
            <p className="font-medium">{roomSpan(run.chosen, one.timeZone)}</p>
            {run.newPrice === null ? null : (
              <p className="text-muted-foreground text-sm">
                {t("gym.oneToOne.toPay", { price: shortPrice(run.newPrice, currency) })}
              </p>
            )}
            <Button
              type="button"
              size="touch"
              disabled={run.busy}
              onClick={() => void run.moveIt()}
            >
              {t("gym.room.moveBooking")}
            </Button>
          </div>
        ) : null}
      </Page>
    );
  }
  const booked = one.state === "booked";
  const over = Date.parse(one.startsAt) <= Date.now();
  return (
    <Page
      key="one"
      back={t("gym.room.title")}
      onBack={onBack}
      title={title}
      line={roomSpan(one, one.timeZone)}
      problem={run.problem}
    >
      <Facts
        facts={[
          { label: t("gym.oneToOne.for"), value: forName ?? "" },
          { label: t("gym.room.howManyCome"), value: people },
          { label: t("gym.oneToOne.paidWith"), value: roomPaidLine(one, currency) },
          {
            label: t("gym.oneToOne.freeToChange"),
            value: one.freeUntil ? roomFreeUntilLabel(one) : "",
          },
        ]}
      />
      {booked && !one.freeUntil && !over ? (
        <p className="text-muted-foreground text-sm">{roomTooLate(one)}</p>
      ) : null}
      <WhatToBring bring={bring} />
      {bring.line ? <p className="text-muted-foreground text-sm">{bring.line}</p> : null}
      {booked && one.freeUntil ? (
        <div className="flex flex-wrap gap-2">
          {one.open ? (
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
          <Button
            type="button"
            variant="outline"
            size="touch"
            className="text-destructive"
            disabled={run.busy}
            onClick={run.ask}
          >
            {t("gym.oneToOne.cancelBooking")}
          </Button>
        </div>
      ) : null}
      <Dialog
        open={run.asking}
        onOpenChange={(open) => {
          if (!open && !run.busy) run.keep();
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("gym.oneToOne.cancelThis")}</DialogTitle>
            <DialogDescription>
              {[t("gym.room.cancelLine"), run.guests].filter(Boolean).join(" ")}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="touch"
              disabled={run.busy}
              onClick={run.keep}
            >
              {t("gym.oneToOne.keepIt")}
            </Button>
            {one.open ? (
              <Button
                type="button"
                variant="outline"
                size="touch"
                disabled={run.busy}
                onClick={run.startMove}
              >
                {t("gym.room.moveInstead")}
              </Button>
            ) : null}
            <Button
              type="button"
              variant="destructive"
              size="touch"
              disabled={run.busy}
              onClick={() => void run.cancelIt()}
            >
              {t("gym.oneToOne.cancelFree")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Page>
  );
}

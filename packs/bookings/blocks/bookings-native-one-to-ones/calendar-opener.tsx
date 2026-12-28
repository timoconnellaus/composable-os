// A one to one opened from the member's Calendar tab (stages 142 and 152): the same page wherever it
// is opened, with "Add to phone calendar". The app gives it to the calendar:
//
//   calendarTab({ …, openers: oneToOneOpener(hooks.bookings, pay) })
//
// One held while it is paid for (stage 171) opens on paying for it: the app may have been closed on
// the payment page.
import { entryState, type PayInApp } from "@composable-os/client";
import type { BookingsHooks, CoachingHooks } from "@composable-os/pack-bookings/client";
import { oneToOnePaidWords, oneToOneTime, useCoaching } from "@composable-os/pack-bookings/client";
import { useEffect, useState } from "react";
import { PageSkeleton } from "../native-base/page-skeleton.tsx";
import {
  type EntryOpeners,
  type OpenedEntry,
  useAddToPhone,
} from "../native-calendar/calendar-screen.tsx";
import { PayStep, usePayOffer } from "../native-pay/pay-step.tsx";
import { CouldNotLoad } from "./book-one-to-one.tsx";
import { MyOneToOnePage } from "./my-one-to-one.tsx";
import { Page } from "./page.tsx";

export type OneToOneEntryHooks = Pick<
  BookingsHooks,
  | "useMyOneToOnes"
  | "useOneToOneTimes"
  | "useCancelOneToOne"
  | "useMoveOneToOne"
  | "useGiveBirthDate"
  | "useWhatToBring"
  | "useChangeGear"
> &
  CoachingHooks;

/** The calendar's page for a one to one, by the object it is a record of. */
export const oneToOneOpener = (bookings: OneToOneEntryHooks, pay?: PayInApp): EntryOpeners => ({
  "bookings.appointment": (opened) => <OneToOneEntry bookings={bookings} pay={pay} {...opened} />,
});

function OneToOneEntry({
  bookings,
  pay,
  id,
  entry,
  back,
  onBack,
  done,
  refresh,
  addToPhone,
}: OpenedEntry & { bookings: OneToOneEntryHooks; pay: PayInApp | undefined }) {
  // One gone by opens too, so not only those coming up.
  const mine = bookings.useMyOneToOnes({ appointmentId: id, upcoming: false });
  const coaching = useCoaching({ useState }, bookings);
  const phone = useAddToPhone(entry, addToPhone);
  const one = mine.data?.oneToOnes[0];
  const offer = usePayOffer(pay, one?.orderId ? undefined : null);
  // Not theirs, or no longer there: the calendar, which has what there is.
  const missing = !one && Boolean(mine.data);
  useEffect(() => {
    if (missing) onBack();
  }, [missing, onBack]);
  if (missing) return null;
  if (!one) {
    return (
      <Page back={back} onBack={onBack} title={entry?.title ?? ""}>
        {mine.error ? (
          <CouldNotLoad onAgain={() => void mine.refetch?.()} />
        ) : (
          <PageSkeleton shape="record" label="the booking" />
        )}
      </Page>
    );
  }
  const child = entry && !entry.person.self ? entry.person.name : null;
  if (one.orderId && pay && offer?.on) {
    return (
      <PayStep
        keep
        pay={pay}
        order={{ id: one.orderId, minutes: null }}
        what={[
          {
            title: one.title ?? "",
            detail: [one.staffMember?.name, child].filter(Boolean).join(" · "),
          },
          { title: oneToOneTime(one) },
        ]}
        back={back}
        onBack={onBack}
        onPaid={() => done({ message: oneToOnePaidWords(one, child) })}
        onGone={(message) => done({ message })}
        onPaying={(message) => done({ message })}
      />
    );
  }
  const state = entry ? entryState(entry) : null;
  return (
    <MyOneToOnePage
      bookings={bookings}
      one={one}
      forName={child}
      currency={mine.data?.currency ?? null}
      coaching={coaching}
      back={back}
      onBack={onBack}
      onChanged={(message) => done({ message })}
      onStale={() => {
        void mine.refetch?.();
        refresh();
      }}
      state={entry && state ? { label: entry.label, value: state } : null}
      toPhone={phone.rows[0] ?? null}
      said={coaching.said ?? phone.said ?? null}
    />
  );
}

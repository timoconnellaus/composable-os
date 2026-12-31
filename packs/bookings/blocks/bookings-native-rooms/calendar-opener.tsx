// A room booking opened from the member's Calendar tab (stages 142 and 158): the same page wherever it
// is opened, with "Add to phone calendar". The app gives it to the calendar:
//
//   calendarTab({ …, openers: { ...oneToOneOpener(b, pay), ...roomOpener(b, pay) } })
//
// One held while it is paid for (stage 171) opens on paying for it: the app may have been closed on
// the payment page.
import { entryState, type PayInApp } from "@composable-os/client";
import type { BookingsHooks } from "@composable-os/pack-bookings/client";
import { roomPaidWords, roomSpan } from "@composable-os/pack-bookings/client";
import { useEffect } from "react";
import { CouldNotLoad } from "../bookings-native-one-to-ones/book-one-to-one.tsx";
import { Page } from "../bookings-native-one-to-ones/page.tsx";
import { PageSkeleton } from "../native-base/page-skeleton.tsx";
import {
  type EntryOpeners,
  type OpenedEntry,
  useAddToPhone,
} from "../native-calendar/calendar-screen.tsx";
import type { BringHooks } from "../native-guests/bring-someone.tsx";
import { PayStep, usePayOffer } from "../native-pay/pay-step.tsx";
import { MyRoomPage } from "./my-room.tsx";

export type RoomEntryHooks = Pick<
  BookingsHooks,
  | "useMyRooms"
  | "useRoomTimes"
  | "useCancelRoom"
  | "useMoveRoom"
  | "useGiveBirthDate"
  | "useWhatToBring"
  | "useChangeGear"
>;

/** The calendar's page for a room booking, by the object it is a record of. */
export const roomOpener = (
  bookings: RoomEntryHooks,
  pay?: PayInApp,
  /** `createGuestsHooks`. With it, a member whose plan lets them can bring somebody (stage 181). */
  guests?: BringHooks,
): EntryOpeners => ({
  "bookings.roombooking": (opened) => (
    <RoomEntry bookings={bookings} pay={pay} guests={guests} {...opened} />
  ),
});

function RoomEntry({
  bookings,
  pay,
  guests,
  id,
  entry,
  back,
  onBack,
  done,
  refresh,
  addToPhone,
}: OpenedEntry & {
  bookings: RoomEntryHooks;
  pay: PayInApp | undefined;
  guests: BringHooks | undefined;
}) {
  // One gone by opens too, so not only those coming up.
  const mine = bookings.useMyRooms({ roomBookingId: id, upcoming: false });
  const phone = useAddToPhone(entry, addToPhone);
  const one = mine.data?.rooms[0];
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
          { title: one.room ?? "", detail: child ?? "" },
          { title: roomSpan(one, one.timeZone) },
        ]}
        back={back}
        onBack={onBack}
        onPaid={() => done({ message: roomPaidWords(one, child) })}
        onGone={(message) => done({ message })}
        onPaying={(message) => done({ message })}
      />
    );
  }
  const state = entry ? entryState(entry) : null;
  return (
    <MyRoomPage
      bookings={bookings}
      one={one}
      forName={child}
      guests={guests}
      currency={mine.data?.currency ?? null}
      back={back}
      onBack={onBack}
      onChanged={(message) => done({ message })}
      onStale={() => {
        void mine.refetch?.();
        refresh();
      }}
      state={entry && state ? { label: entry.label, value: state } : null}
      toPhone={phone.rows[0] ?? null}
      said={phone.said ?? null}
    />
  );
}

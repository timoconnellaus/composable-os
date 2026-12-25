// A room booking opened from the member's Calendar tab (stages 142 and 158): the same page wherever it
// is opened, with "Add to phone calendar". The app gives it to the calendar:
//
//   calendarTab({ …, openers: { ...oneToOneOpener(b), ...roomOpener(b) } })
import { entryState } from "@composable-os/client";
import type { BookingsHooks } from "@composable-os/pack-bookings/client";
import { useEffect } from "react";
import { CouldNotLoad, Loading } from "../bookings-native-one-to-ones/book-one-to-one.tsx";
import { Page } from "../bookings-native-one-to-ones/page.tsx";
import {
  type EntryOpeners,
  type OpenedEntry,
  useAddToPhone,
} from "../native-calendar/calendar-screen.tsx";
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
export const roomOpener = (bookings: RoomEntryHooks): EntryOpeners => ({
  "bookings.roombooking": (opened) => <RoomEntry bookings={bookings} {...opened} />,
});

function RoomEntry({
  bookings,
  id,
  entry,
  back,
  onBack,
  done,
  refresh,
  addToPhone,
}: OpenedEntry & { bookings: RoomEntryHooks }) {
  // One gone by opens too, so not only those coming up.
  const mine = bookings.useMyRooms({ roomBookingId: id, upcoming: false });
  const phone = useAddToPhone(entry, addToPhone);
  const one = mine.data?.rooms[0];
  // Not theirs, or no longer there: the calendar, which has what there is.
  const missing = !one && Boolean(mine.data);
  useEffect(() => {
    if (missing) onBack();
  }, [missing, onBack]);
  if (missing) return null;
  if (!one) {
    return (
      <Page back={back} onBack={onBack} title={entry?.title ?? ""}>
        {mine.error ? <CouldNotLoad onAgain={() => void mine.refetch?.()} /> : <Loading />}
      </Page>
    );
  }
  const state = entry ? entryState(entry) : null;
  return (
    <MyRoomPage
      bookings={bookings}
      one={one}
      forName={entry && !entry.person.self ? entry.person.name : null}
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

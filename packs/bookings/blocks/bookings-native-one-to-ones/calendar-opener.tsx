// A one to one opened from the member's Calendar tab (stages 142 and 152): the same page wherever it
// is opened, with "Add to phone calendar". The app gives it to the calendar:
//
//   calendarTab({ …, openers: oneToOneOpener(hooks.bookings) })
import { entryState } from "@composable-os/client";
import type { BookingsHooks } from "@composable-os/pack-bookings/client";
import { useEffect } from "react";
import {
  type EntryOpeners,
  type OpenedEntry,
  useAddToPhone,
} from "../native-calendar/calendar-screen.tsx";
import { CouldNotLoad, Loading } from "./book-one-to-one.tsx";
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
>;

/** The calendar's page for a one to one, by the object it is a record of. */
export const oneToOneOpener = (bookings: OneToOneEntryHooks): EntryOpeners => ({
  "bookings.appointment": (opened) => <OneToOneEntry bookings={bookings} {...opened} />,
});

function OneToOneEntry({
  bookings,
  id,
  entry,
  back,
  onBack,
  done,
  refresh,
  addToPhone,
}: OpenedEntry & { bookings: OneToOneEntryHooks }) {
  // One gone by opens too, so not only those coming up.
  const mine = bookings.useMyOneToOnes({ appointmentId: id, upcoming: false });
  const phone = useAddToPhone(entry, addToPhone);
  const one = mine.data?.oneToOnes[0];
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
    <MyOneToOnePage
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

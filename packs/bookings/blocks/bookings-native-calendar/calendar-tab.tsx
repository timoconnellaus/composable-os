// The Calendar tab of a gym's phone app (stage 142): the shared calendar (native-calendar), with
// class bookings opened on their own page. Other packs' pages are passed in `openers`, since a
// pack's block imports no other pack's; what none opens is still listed and opened with what the
// calendar knows of it. The app gives it to the member app's `calendar` slot (ADR 2010):
//
//   memberTabs({ …, calendar: calendarTab({ calendar, bookings, addToPhone }) })
import type { CalendarHooks } from "@composable-os/client";
import { t } from "@composable-os/pack-bookings/messages";
import type { ReactNode } from "react";
import type { FaceHooks } from "../bookings-native-timetable/whos-going.tsx";
import {
  type AddToPhone,
  CalendarScreen,
  type EntryOpeners,
} from "../native-calendar/calendar-screen.tsx";
import { BookingPage, type BookingPageHooks } from "./booking-page.tsx";

/** The object a class booking is a record of, as the calendar names it. */
const BOOKING = "bookings.booking";

/** The entry a link or an alert names: `kind:id`, or a class booking by its id alone. */
function entryAt(at: string): { kind: string; id: string } {
  const colon = at.indexOf(":");
  return colon < 0
    ? { kind: BOOKING, id: at }
    : { kind: at.slice(0, colon), id: at.slice(colon + 1) };
}

export function calendarTab({
  calendar,
  bookings,
  openers = {},
  addToPhone,
  photos,
}: {
  calendar: Pick<CalendarHooks, "useCalendar">;
  bookings: BookingPageHooks;
  /** Other packs' pages for their own entries, by the entry's kind. */
  openers?: EntryOpeners;
  /** Saves one entry to the phone's own calendar (the app's, with the phone's permission). */
  addToPhone?: AddToPhone;
  /** Opens the pictures of who is going to a class. Their initials without it. */
  photos?: FaceHooks | undefined;
}): (context: {
  at?: string | undefined;
  open: (tab: "book") => void;
  /** What "Nothing booked" offers: the member app says it, by what there is to book. */
  bookLabel?: string;
}) => ReactNode {
  const pages: EntryOpeners = {
    [BOOKING]: (opened) => <BookingPage bookings={bookings} photos={photos} {...opened} />,
    ...openers,
  };
  return ({ at, open, bookLabel = t("gym.app.home.bookAClass") }) => (
    <CalendarScreen
      title={t("gym.app.titleCalendar")}
      calendar={calendar}
      openers={pages}
      at={at ? entryAt(at) : null}
      book={{ label: bookLabel, onPress: () => open("book") }}
      {...(addToPhone ? { addToPhone } : {})}
    />
  );
}

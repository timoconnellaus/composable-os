// The Calendar tab of a gym's phone app (stage 142): the shared calendar (native-calendar), with
// class bookings opened on their own page. Other packs' pages are passed in `openers`, since a
// pack's block imports no other pack's; what none opens is still listed and opened with what the
// calendar knows of it. What a member has every week is in it too (stage 166): each week that has not
// opened yet, saying when it books itself, with a mark on all of them. The app gives it to the member app's `calendar` slot (ADR 2010):
//
//   memberTabs({ …, calendar: calendarTab({ calendar, bookings, addToPhone }) })
import { type CalendarHooks, entryLength, type PayInApp } from "@composable-os/client";
import { booksOn, everyDay, weekOf } from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { type ComponentProps, type ReactNode, useMemo } from "react";
import type { FaceHooks } from "../bookings-native-timetable/whos-going.tsx";
import {
  type AddToPhone,
  CalendarScreen,
  type EntryOpeners,
} from "../native-calendar/calendar-screen.tsx";
import type { BringHooks } from "../native-guests/bring-someone.tsx";
import { BookingPage, type BookingPageHooks } from "./booking-page.tsx";
import { MovedAsk, WEEK, WeekPage, weekAt, weekEntries } from "./week-page.tsx";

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
  pay,
  photos,
  guests,
}: {
  calendar: Pick<CalendarHooks, "useCalendar">;
  bookings: BookingPageHooks;
  /** Other packs' pages for their own entries, by the entry's kind. */
  openers?: EntryOpeners;
  /** Saves one entry to the phone's own calendar (the app's, with the phone's permission). */
  addToPhone?: AddToPhone;
  /** Paying by card in the app (stage 171), for a class held and not paid for yet. */
  pay?: PayInApp;
  /** Opens the pictures of who is going to a class. Their initials without it. */
  photos?: FaceHooks | undefined;
  /** `createGuestsHooks`. With it, a member whose plan lets them can bring somebody (stage 181). */
  guests?: BringHooks | undefined;
}): (context: {
  at?: string | undefined;
  open: (tab: "book") => void;
  /** What "Nothing booked" offers: the member app says it, by what there is to book. */
  bookLabel?: string;
}) => ReactNode {
  const pages: EntryOpeners = {
    [BOOKING]: (opened) => (
      <BookingPage bookings={bookings} pay={pay} photos={photos} guests={guests} {...opened} />
    ),
    [WEEK]: (opened) => <WeekPage bookings={bookings} {...opened} />,
    ...openers,
  };
  return ({ at, open, bookLabel = t("gym.app.home.bookAClass") }) => (
    <WeeklyCalendar
      bookings={bookings}
      title={t("gym.app.titleCalendar")}
      calendar={calendar}
      openers={pages}
      at={at ? entryAt(at) : null}
      book={{ label: bookLabel, onPress: () => open("book") }}
      {...(addToPhone ? { addToPhone } : {})}
    />
  );
}

/** The calendar with the weeks still to book themselves in it. */
function WeeklyCalendar({
  bookings,
  calendar,
  ...screen
}: ComponentProps<typeof CalendarScreen> & { bookings: BookingPageHooks }) {
  const repeats = bookings.useRepeats().data?.repeats;
  const both = useMemo(
    (): Pick<CalendarHooks, "useCalendar"> => ({
      useCalendar(range) {
        const read = calendar.useCalendar(range);
        const weekly = bookings.useRepeats();
        const { data } = read;
        const weeks = weekly.data?.repeats;
        return {
          ...read,
          data:
            data && weeks
              ? {
                  ...data,
                  entries: [...data.entries, ...weekEntries(weeks, range, data.children)].sort(
                    (a, b) => a.startsAt.localeCompare(b.startsAt),
                  ),
                }
              : data,
          refetch: () => Promise.all([read.refetch?.(), weekly.refetch?.()]),
        };
      },
    }),
    [calendar, bookings],
  );
  return (
    <CalendarScreen
      {...screen}
      calendar={both}
      above={(page) => <MovedAsk bookings={bookings} {...page} />}
      more={(entry) => {
        if (entry.kind === BOOKING) {
          const found = weekOf(repeats, entry.id);
          return found && { repeats: everyDay(found.repeat) };
        }
        const later = entry.kind === WEEK ? weekAt(repeats, entry.id) : null;
        return (
          later && {
            repeats: everyDay(later.repeat),
            detail: [entryLength(entry), booksOn(later.week, entry.timeZone)].join(" · "),
          }
        );
      }}
    />
  );
}

import {
  CALENDAR_HOOKS_CALL,
  type CalendarOperations,
  createCalendarHooks,
} from "@composable-os/client";
import {
  BOOKINGS_HOOKS_CALL,
  type BookingsOperations,
  createBookingsHooks,
} from "@composable-os/pack-bookings/client";
import { calendarTab } from "../../../packs/bookings/blocks/bookings-native-calendar/calendar-tab.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { family } from "./data/bookings.ts";
import { socksToBorrow } from "./data/bring.ts";
import { familyBookings, familyCalendar, familyRepeats } from "./data/calendar.ts";

const calendar = createCalendarHooks(
  react,
  fakeClient<CalendarOperations>(CALENDAR_HOOKS_CALL, { "me.calendar": familyCalendar }),
);
const bookings = createBookingsHooks(
  react,
  fakeClient<BookingsOperations>(BOOKINGS_HOOKS_CALL, {
    "x.bookings.mine": familyBookings,
    "me.family": family,
    "x.bookings.going": { going: null },
    "x.bookings.whatToBring": socksToBorrow,
    "x.bookings.repeats": familyRepeats,
  }),
);

const tab = calendarTab({ calendar, bookings, addToPhone: async () => true });

/** A child's class opened from the calendar, with what the gym says of changing it. */
export default function Preview() {
  return tab({ at: "bk_junior", open: () => {} });
}

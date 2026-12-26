import {
  BOOKINGS_HOOKS_CALL,
  type BookingsOperations,
  createBookingsHooks,
} from "@composable-os/pack-bookings/client";
import { Timetable } from "../../../packs/bookings/blocks/bookings-timetable/timetable.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { busyDay, family, myWeek, timetableOf } from "./data/bookings.ts";
import { reformerNeeds } from "./data/bring.ts";
import { familyRepeats } from "./data/calendar.ts";

const bookings = createBookingsHooks(
  react,
  fakeClient<BookingsOperations>(BOOKINGS_HOOKS_CALL, {
    "x.bookings.whatToBring": reformerNeeds,
    "x.bookings.timetable": timetableOf(busyDay),
    "me.family": family,
    "x.bookings.mine": myWeek,
    "x.bookings.repeats": familyRepeats,
  }),
);

// The design's desk width: the page's own margins leave its rows too narrow at less.
export const width = 1280;

export default function Preview() {
  return <Timetable bookings={bookings} payReturnUrl="https://studio.example.com/timetable" />;
}

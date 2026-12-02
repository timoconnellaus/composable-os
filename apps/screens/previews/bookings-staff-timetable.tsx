import {
  BOOKINGS_HOOKS_CALL,
  type BookingsOperations,
  createBookingsHooks,
} from "@composable-os/pack-bookings/client";
import { StaffTimetable } from "../../../packs/bookings/blocks/bookings-staff-timetable/timetable.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { staffWeek, strengthRoster } from "./data/bookings.ts";

const bookings = createBookingsHooks(
  react,
  fakeClient<BookingsOperations>(BOOKINGS_HOOKS_CALL, {
    "x.bookings.day": staffWeek,
    "x.bookings.roster": strengthRoster,
  }),
);

export const width = 1120;

// The week the timetable opens on, today (Monday) marked with the line at now: each class a block
// with who takes it, where, and booked against places; a full class says who is waiting, a
// cancelled one is quiet, and two at the same time sit side by side.
export default function Preview() {
  return <StaffTimetable bookings={bookings} />;
}

import {
  BOOKINGS_HOOKS_CALL,
  type BookingsOperations,
  createBookingsHooks,
} from "@composable-os/pack-bookings/client";
import { StaffTimetable } from "../../../packs/bookings/blocks/bookings-staff-timetable/timetable.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { monday } from "./data/bookings.ts";

// Each day of the week answers with the same sample day.
const bookings = createBookingsHooks(
  react,
  fakeClient<BookingsOperations>(BOOKINGS_HOOKS_CALL, { "x.bookings.day": monday }),
);

export const width = 1280;

export default function Preview() {
  return <StaffTimetable bookings={bookings} />;
}

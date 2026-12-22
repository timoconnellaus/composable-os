import {
  BOOKINGS_HOOKS_CALL,
  type BookingsOperations,
  createBookingsHooks,
} from "@composable-os/pack-bookings/client";
import { StaffTimetable } from "../../../packs/bookings/blocks/bookings-staff-timetable/timetable.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { monday, streams } from "./data/bookings.ts";

// Each day of the week answers with the same sample day; the Classes view reads the streams.
const bookings = createBookingsHooks(
  react,
  fakeClient<BookingsOperations>(BOOKINGS_HOOKS_CALL, {
    "x.bookings.day": monday,
    "x.bookings.streams": streams,
  }),
);

export const width = 1280;

export default function Preview() {
  // As in the admin: the page scrolls inside what holds it, and a panel beside it stays in sight.
  return (
    <div className="h-[760px] overflow-y-auto">
      <StaffTimetable bookings={bookings} />
    </div>
  );
}

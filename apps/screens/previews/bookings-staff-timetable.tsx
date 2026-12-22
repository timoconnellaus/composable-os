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
    // People are booked: it asks first, and is done once told the count.
    "x.bookings.classTimes": (input) =>
      input.confirm
        ? {
            result: "changed",
            changed: 1,
            ended: 0,
            added: [],
            moved: { classes: 3, bookings: 9 },
            cancelled: { classes: 1, bookings: 2 },
          }
        : {
            result: "confirm",
            classes: 4,
            moved: { classes: 3, bookings: 9 },
            cancelled: { classes: 1, bookings: 2 },
          },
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

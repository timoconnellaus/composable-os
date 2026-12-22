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
    // The sample day on each day of the week, each class on its own date.
    "x.bookings.day": (input) => {
      const days = Math.round(
        (Date.parse(`${input.date}T00:00:00Z`) - Date.parse(`${monday.date}T00:00:00Z`)) /
          86_400_000,
      );
      const on = (iso: string | null) =>
        iso ? new Date(Date.parse(iso) + days * 86_400_000).toISOString() : iso;
      return {
        date: input.date,
        classes: monday.classes.map((klass) => ({
          ...klass,
          id: days ? `${klass.id}_${days}` : klass.id,
          startsAt: on(klass.startsAt),
          endsAt: on(klass.endsAt),
        })),
      };
    },
    "x.bookings.streams": streams,
    // A class dragged: people are booked on it, so it asks, then moves.
    "x.bookings.classMove": (input) =>
      input.confirm
        ? {
            result: "changed",
            added: [],
            moved: { classes: 1, bookings: 6 },
            cancelled: { classes: 0, bookings: 0 },
          }
        : {
            result: "confirm",
            classes: 1,
            moved: { classes: 1, bookings: 6 },
            cancelled: { classes: 0, bookings: 0 },
          },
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

import {
  BOOKINGS_HOOKS_CALL,
  type BookingsOperations,
  createBookingsHooks,
} from "@composable-os/pack-bookings/client";
import { TimetableScreen } from "../../../packs/bookings/blocks/bookings-native-timetable/timetable-screen.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { busyDay, justMe, myWeek, timetableOf } from "./data/bookings.ts";
import { reformerNeeds } from "./data/bring.ts";

const bookings = createBookingsHooks(
  react,
  fakeClient<BookingsOperations>(BOOKINGS_HOOKS_CALL, {
    "x.bookings.whatToBring": reformerNeeds,
    "x.bookings.timetable": timetableOf(busyDay),
    "me.family": justMe,
    "x.bookings.mine": myWeek,
  }),
);

export default function Preview() {
  return <TimetableScreen bookings={bookings} />;
}

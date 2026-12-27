import {
  BOOKINGS_HOOKS_CALL,
  type BookingsOperations,
  createBookingsHooks,
} from "@composable-os/pack-bookings/client";
import { ClassWeekly } from "../../../packs/bookings/blocks/bookings-weekly/weekly-staff.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { foundPeople } from "./data/bookings.ts";
import { weeklyOnClass } from "./data/weekly.ts";

const bookings = createBookingsHooks(
  react,
  fakeClient<BookingsOperations>(BOOKINGS_HOOKS_CALL, {
    "x.bookings.repeatsFor": weeklyOnClass,
    "x.bookings.findPeople": foundPeople,
  }),
);

export const width = 720;

export default function Preview() {
  return <ClassWeekly bookings={bookings} classId="cls_1" />;
}

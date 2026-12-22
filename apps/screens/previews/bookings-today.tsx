import {
  BOOKINGS_HOOKS_CALL,
  type BookingsOperations,
  createBookingsHooks,
} from "@composable-os/pack-bookings/client";
import { TodayClasses } from "../../../packs/bookings/blocks/bookings-today/today-classes.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { monday } from "./data/bookings.ts";

const bookings = createBookingsHooks(
  react,
  fakeClient<BookingsOperations>(BOOKINGS_HOOKS_CALL, { "x.bookings.day": monday }),
);

export const width = 1024;

export default function Preview() {
  return <TodayClasses bookings={bookings} />;
}

import {
  BOOKINGS_HOOKS_CALL,
  type BookingsOperations,
  createBookingsHooks,
} from "@composable-os/pack-bookings/client";
import { TodayAsks } from "../../../packs/bookings/blocks/bookings-today/place-asks.tsx";
import { TodayClasses } from "../../../packs/bookings/blocks/bookings-today/today-classes.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { monday, placeAsks } from "./data/bookings.ts";

const bookings = createBookingsHooks(
  react,
  fakeClient<BookingsOperations>(BOOKINGS_HOOKS_CALL, {
    "x.bookings.day": monday,
    "x.bookings.placeAsks": placeAsks,
  }),
);

export const width = 1024;

export default function Preview() {
  return (
    <>
      <TodayAsks bookings={bookings} />
      <TodayClasses bookings={bookings} />
    </>
  );
}

import {
  BOOKINGS_HOOKS_CALL,
  type BookingsOperations,
  createBookingsHooks,
} from "@composable-os/pack-bookings/client";
import {
  TodayClassList,
  UpNext,
} from "../../../packs/bookings/blocks/bookings-class-list/class-list.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { monday, strengthRoster } from "./data/bookings.ts";

const bookings = createBookingsHooks(
  react,
  fakeClient<BookingsOperations>(BOOKINGS_HOOKS_CALL, {
    "x.bookings.day": monday,
    "x.bookings.roster": strengthRoster,
  }),
);

export const width = 720;

// The block's three faces, as a coach sees them at half past nine: what is up next at the top of
// Today (their own classes and shift), today's classes (now, next, earlier), and the roll of the
// class on now as its own page draws it (in the list it opens in a sheet).
export default function Preview() {
  return (
    <div className="grid gap-8">
      <UpNext bookings={bookings} />
      <TodayClassList bookings={bookings} />
      <TodayClassList bookings={bookings} classId="cls_2" />
    </div>
  );
}

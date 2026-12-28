import {
  BOOKINGS_HOOKS_CALL,
  type BookingsOperations,
  createBookingsHooks,
} from "@composable-os/pack-bookings/client";
import { ClassList } from "../../../packs/bookings/blocks/bookings-class-list/class-list.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { hiitRoster } from "./data/bookings.ts";

const bookings = createBookingsHooks(
  react,
  fakeClient<BookingsOperations>(BOOKINGS_HOOKS_CALL, {
    "x.bookings.roster": hiitRoster,
    "access.mine": { operations: ["x.bookings.missed"] },
    "photo.profile.get": { items: [] },
    "x.bookings.missed": { currency: "AUD", items: [], more: false },
  }),
);

export const width = 390;

export default function Preview() {
  // A coach's phone: the window here is a desk's, so the phone's layout is pinned.
  return (
    <div data-breakpoint="phone">
      <ClassList bookings={bookings} classId="cls_1" />
    </div>
  );
}

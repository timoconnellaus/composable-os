import {
  BOOKINGS_HOOKS_CALL,
  type BookingsOperations,
  createBookingsHooks,
} from "@composable-os/pack-bookings/client";
import { FrontDesk } from "../../../packs/bookings/blocks/bookings-desk/desk.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { deskDay, foundPeople, holdsOf } from "./data/bookings.ts";

const bookings = createBookingsHooks(
  react,
  fakeClient<BookingsOperations>(BOOKINGS_HOOKS_CALL, {
    "x.bookings.day": deskDay,
    // Nothing typed yet: the host finds no one for an empty search.
    "x.bookings.findPeople": ({ query }) => (query.length >= 2 ? foundPeople : { people: [] }),
    "person.basics": holdsOf,
  }),
);

export const width = 720;
// A name typed: who is on file, with what each holds beside them.
export const fill = [["Who are you booking in?", "Hannah"]] as const;

export default function Preview() {
  return <FrontDesk bookings={bookings} />;
}

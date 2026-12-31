import {
  BOOKINGS_HOOKS_CALL,
  type BookingsOperations,
  createBookingsHooks,
} from "@composable-os/pack-bookings/client";
import { FreeClass } from "../../../packs/bookings/blocks/bookings-free-class/free-class.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { week } from "./data/bookings.ts";

const bookings = createBookingsHooks(
  react,
  fakeClient<BookingsOperations>(BOOKINGS_HOOKS_CALL, {
    "x.bookings.freeClasses": {
      on: true,
      mine: true,
      classes: week.classes
        .filter((klass) => klass.state === "scheduled" && klass.places.status !== "sold_out")
        .slice(0, 5),
      asks: { postcode: false, birthDate: true },
      offers: "Can Kestrel Lane Gym text you about offers and news? You can stop at any time.",
      turnstile: false,
      shown: "shown",
    },
    "x.bookings.bookFree": { result: "booked" },
  }),
);

export const width = 720;

export default function Preview() {
  return (
    <FreeClass
      bookings={bookings}
      signedIn={false}
      plansUrl="https://gym.example.com/memberships"
      timetableUrl="https://gym.example.com/timetable"
    />
  );
}

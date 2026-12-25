import {
  BOOKINGS_HOOKS_CALL,
  type BookingsOperations,
  createBookingsHooks,
} from "@composable-os/pack-bookings/client";
import { ClassSettings } from "../../../packs/bookings/blocks/bookings-settings/class-settings.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { bookingSettings, onSale } from "./data/booking-settings.ts";

const bookings = createBookingsHooks(
  react,
  fakeClient<BookingsOperations>(BOOKINGS_HOOKS_CALL, {
    "extensionSettings.list": bookingSettings,
    "record.list": onSale,
    "settings.get": { baseCurrency: "AUD" },
  }),
);

export const width = 1100;

export default function Preview() {
  return <ClassSettings bookings={bookings} />;
}

import { BookingsToSort } from "../../../packs/bookings/blocks/bookings-misses/to-sort.tsx";
import { missHooks } from "./data/misses.ts";

const bookings = missHooks();

export const width = 1100;

export default function Preview() {
  return <BookingsToSort bookings={bookings} />;
}

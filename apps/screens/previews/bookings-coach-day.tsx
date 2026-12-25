import { CoachDay } from "../../../packs/bookings/blocks/bookings-coach-day/coach-day.tsx";
import { oneToOneHooks } from "./data/one-to-ones.ts";

const bookings = oneToOneHooks();

export const width = 720;

export default function Preview() {
  return <CoachDay bookings={bookings} />;
}

import { TodayCoachAsks } from "../../../packs/bookings/blocks/bookings-coach-asks/today-coach-asks.tsx";
import { oneToOneHooks } from "./data/one-to-ones.ts";

const bookings = oneToOneHooks();

export const width = 900;

export default function Preview() {
  return <TodayCoachAsks bookings={bookings} />;
}

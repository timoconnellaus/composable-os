import { HouseRules } from "../../../packs/bookings/blocks/bookings-house-rules/house-rules.tsx";
import { bringHooks } from "./data/bring.ts";

const bookings = bringHooks();

export const width = 640;

export default function Preview() {
  return <HouseRules bookings={bookings} />;
}

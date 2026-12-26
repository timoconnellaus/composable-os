import { BringSetup } from "../../../packs/bookings/blocks/bookings-bring-setup/setup.tsx";
import { bringHooks } from "./data/bring.ts";

const bookings = bringHooks();

export const width = 1280;

export default function Preview() {
  return <BringSetup bookings={bookings} />;
}

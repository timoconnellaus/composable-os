import { OneToOneSetup } from "../../../packs/bookings/blocks/bookings-one-to-one-setup/setup.tsx";
import { oneToOneHooks } from "./data/one-to-ones.ts";

const bookings = oneToOneHooks();

export const width = 1280;

export default function Preview() {
  return <OneToOneSetup bookings={bookings} />;
}

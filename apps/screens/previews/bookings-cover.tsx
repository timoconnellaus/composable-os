import { CoverACoach } from "../../../packs/bookings/blocks/bookings-cover/cover.tsx";
import { oneToOneHooks } from "./data/one-to-ones.ts";

const bookings = oneToOneHooks();

export const width = 1000;

export default function Preview() {
  return <CoverACoach bookings={bookings} recordId="stf_kai" />;
}

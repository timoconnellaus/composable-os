import { OneToOnes } from "../../../packs/bookings/blocks/bookings-one-to-ones/one-to-ones.tsx";
import { pictureUrl } from "./data/content.ts";
import { oneToOneHooks } from "./data/one-to-ones.ts";

const bookings = oneToOneHooks();

export const width = 720;

export default function Preview() {
  return <OneToOnes bookings={bookings} mediaUrl={pictureUrl} />;
}

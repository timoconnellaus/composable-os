import { OneToOnesScreen } from "../../../packs/bookings/blocks/bookings-native-one-to-ones/one-to-ones-part.tsx";
import { pictureUrl } from "./data/content.ts";
import { oneToOneHooks } from "./data/one-to-ones.ts";

const bookings = oneToOneHooks();

export default function Preview() {
  return <OneToOnesScreen bookings={bookings} mediaUrl={pictureUrl} context={{ from: "Book" }} />;
}

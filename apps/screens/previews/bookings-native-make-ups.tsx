import { MakeUpsScreen } from "../../../packs/bookings/blocks/bookings-native-make-ups/make-ups-screen.tsx";
import { makeUpHooks } from "./data/make-ups.ts";

const bookings = makeUpHooks();

export default function Preview() {
  return (
    <MakeUpsScreen bookings={bookings} personId="per_priya" back="Home" onBack={() => undefined} />
  );
}

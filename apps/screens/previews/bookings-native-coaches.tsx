import { CoachPageScreen } from "../../../packs/bookings/blocks/bookings-native-coaches/coach-page.tsx";
import { coachHooks, coachPage } from "./data/coach-pages.ts";

const bookings = coachHooks();

export default function Preview() {
  return (
    <CoachPageScreen
      bookings={bookings}
      id={coachPage.id}
      back="Coaches"
      onBack={() => undefined}
      onClass={() => undefined}
    />
  );
}

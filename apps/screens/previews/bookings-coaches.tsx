import { CoachPageView } from "../../../packs/bookings/blocks/bookings-coaches/coach-page.tsx";
import { coachHooks, coachPage } from "./data/coach-pages.ts";

const bookings = coachHooks();

export const width = 720;

export default function Preview() {
  return (
    <CoachPageView bookings={bookings} id={coachPage.id} back="Coaches" onBack={() => undefined} />
  );
}

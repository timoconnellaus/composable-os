import { CoachWords } from "../../../packs/bookings/blocks/bookings-coach-words/coach-words.tsx";
import { coachHooks, coachPage } from "./data/coach-pages.ts";

const bookings = coachHooks();

export const width = 720;

export default function Preview() {
  return <CoachWords bookings={bookings} staffMemberId={coachPage.id} />;
}

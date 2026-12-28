import { GuestsScreen } from "../../../blocks/native-guests/guests-screen.tsx";
import { guestsHooks } from "./data/guests.ts";

export default function Preview() {
  return <GuestsScreen guests={guestsHooks} back="Account" onBack={() => {}} />;
}

import { GuestsScreen } from "../../../blocks/native-guests/guests-screen.tsx";
import { friendsHooks } from "./data/friends.ts";
import { guestsHooks } from "./data/guests.ts";

export default function Preview() {
  return (
    <GuestsScreen guests={guestsHooks} friends={friendsHooks} back="Account" onBack={() => {}} />
  );
}

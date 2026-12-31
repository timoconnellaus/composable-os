import { YourGuests } from "../../../blocks/web-guests/guests.tsx";
import { friendsHooks } from "./data/friends.ts";
import { guestsHooks } from "./data/guests.ts";

export const width = 720;

export default function Preview() {
  return <YourGuests guests={guestsHooks} friends={friendsHooks} />;
}

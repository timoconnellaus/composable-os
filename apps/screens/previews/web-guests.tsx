import { YourGuests } from "../../../blocks/web-guests/guests.tsx";
import { guestsHooks } from "./data/guests.ts";

export const width = 720;

export default function Preview() {
  return <YourGuests guests={guestsHooks} />;
}

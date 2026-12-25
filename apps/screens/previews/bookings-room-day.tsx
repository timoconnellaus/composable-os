import { RoomDay } from "../../../packs/bookings/blocks/bookings-room-day/room-day.tsx";
import { roomHooks } from "./data/rooms.ts";

const bookings = roomHooks();

export const width = 1280;

export default function Preview() {
  // As in the admin: the page scrolls inside what holds it, and a panel beside it stays in sight.
  return (
    <div className="h-[760px] overflow-y-auto">
      <RoomDay bookings={bookings} recordId="rm_sauna" />
    </div>
  );
}

import { Rooms } from "../../../packs/bookings/blocks/bookings-rooms/rooms.tsx";
import { roomHooks, roomPictureUrl } from "./data/rooms.ts";

const bookings = roomHooks();

export const width = 720;

export default function Preview() {
  return <Rooms bookings={bookings} mediaUrl={roomPictureUrl} />;
}

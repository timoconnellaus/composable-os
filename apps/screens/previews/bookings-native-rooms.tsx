import { RoomsScreen } from "../../../packs/bookings/blocks/bookings-native-rooms/rooms-part.tsx";
import { roomHooks, roomPictureUrl } from "./data/rooms.ts";

const bookings = roomHooks();

export default function Preview() {
  return <RoomsScreen bookings={bookings} mediaUrl={roomPictureUrl} context={{ from: "Book" }} />;
}

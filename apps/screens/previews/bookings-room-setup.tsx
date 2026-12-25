import {
  createMembershipsHooks,
  MEMBERSHIPS_HOOKS_CALL,
  type MembershipsOperations,
} from "@composable-os/pack-memberships/client";
import { RoomSetup } from "../../../packs/bookings/blocks/bookings-room-setup/setup.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { roomHooks, roomPictureUrl } from "./data/rooms.ts";

const bookings = roomHooks();
const plan = (id: string, title: string, roomIds: string[], uses: number | null) => ({
  id,
  title,
  onSale: true,
  roomIds,
  uses,
});
const plans = [
  plan("pln_unlimited", "Unlimited", ["rm_sauna"], null),
  plan("pln_offpeak", "Off-peak", ["rm_sauna"], 2),
  plan("pln_teens", "Teens", [], null),
];
const memberships = createMembershipsHooks(
  react,
  fakeClient<MembershipsOperations>(MEMBERSHIPS_HOOKS_CALL, {
    "x.memberships.roomPlans": { plans },
    "x.memberships.roomPlansSave": { result: "saved", plans },
  }),
);

export const width = 1180;

export default function Preview() {
  return <RoomSetup bookings={bookings} memberships={memberships} mediaUrl={roomPictureUrl} />;
}

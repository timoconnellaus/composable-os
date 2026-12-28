import {
  createMembershipsHooks,
  MEMBERSHIPS_HOOKS_CALL,
  type MembershipsOperations,
} from "@composable-os/pack-memberships/client";
import { MembershipsQueue } from "../../../packs/memberships/blocks/memberships-queue/queue-view.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { leavingRequests, queuePeople, queueSubscriptions } from "./data/memberships.ts";
import { pauseAsks } from "./data/pausing.ts";

const memberships = createMembershipsHooks(
  react,
  fakeClient<MembershipsOperations>(MEMBERSHIPS_HOOKS_CALL, {
    "subscription.list": queueSubscriptions,
    "person.list": queuePeople,
    "subscription.leavingRequests": leavingRequests,
    "subscription.pauseAsks": pauseAsks,
  }),
);

export const width = 1024;

export default function Preview() {
  return <MembershipsQueue memberships={memberships} />;
}

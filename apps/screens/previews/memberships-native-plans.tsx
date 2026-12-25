import {
  createMembershipsHooks,
  MEMBERSHIPS_HOOKS_CALL,
  type MembershipsOperations,
} from "@composable-os/pack-memberships/client";
import { PlansScreen } from "../../../packs/memberships/blocks/memberships-native-plans/plans-screen.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { plans, quoteFor } from "./data/memberships.ts";

const memberships = createMembershipsHooks(
  react,
  fakeClient<MembershipsOperations>(MEMBERSHIPS_HOOKS_CALL, {
    "x.memberships.plans": plans,
    "subscription.quote": quoteFor,
  }),
);

export default function Preview() {
  return <PlansScreen memberships={memberships} planId="plan_unlimited" onJoin={() => {}} />;
}

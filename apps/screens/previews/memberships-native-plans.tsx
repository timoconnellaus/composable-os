import {
  createMembershipsHooks,
  MEMBERSHIPS_HOOKS_CALL,
  type MembershipsOperations,
} from "@composable-os/pack-memberships/client";
import { PlansScreen } from "../../../packs/memberships/blocks/memberships-native-plans/plans-screen.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { passTypes, plans, quoteFor } from "./data/memberships.ts";

const memberships = createMembershipsHooks(
  react,
  fakeClient<MembershipsOperations>(MEMBERSHIPS_HOOKS_CALL, {
    "x.memberships.plans": plans,
    "x.memberships.passTypes": passTypes,
    "me.family": {
      self: { personId: "per_me", name: "Hannah Okafor" },
      dependants: [],
      guardians: [],
    },
    "subscription.quote": quoteFor,
  }),
);

export default function Preview() {
  return <PlansScreen memberships={memberships} planId="plan_unlimited" onJoin={() => {}} />;
}

import {
  createMembershipsHooks,
  MEMBERSHIPS_HOOKS_CALL,
  type MembershipsOperations,
} from "@composable-os/pack-memberships/client";
import { Plans } from "../../../packs/memberships/blocks/memberships-plans/plans.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { family, plans, quoteFor } from "./data/memberships.ts";

const memberships = createMembershipsHooks(
  react,
  fakeClient<MembershipsOperations>(MEMBERSHIPS_HOOKS_CALL, {
    "me.family": family,
    "x.memberships.plans": plans,
    "subscription.quote": quoteFor,
  }),
);

export const width = 720;

export default function Preview() {
  return (
    <Plans
      memberships={memberships}
      signedIn
      planId="plan_unlimited"
      returnUrl="https://studio.example.com/welcome"
    />
  );
}

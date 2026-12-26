import {
  createMembershipsHooks,
  MEMBERSHIPS_HOOKS_CALL,
  type MembershipsOperations,
} from "@composable-os/pack-memberships/client";
import { PlansAndPasses } from "../../../packs/memberships/blocks/memberships-plan-editor/plans-and-passes.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { needsLists } from "./data/bookings.ts";
import { proofKinds, staffPlans, staffRecords } from "./data/memberships.ts";

const memberships = createMembershipsHooks(
  react,
  fakeClient<MembershipsOperations>(MEMBERSHIPS_HOOKS_CALL, {
    "x.memberships.staffPlans": staffPlans,
    "record.list": staffRecords,
    "proof.kinds": proofKinds,
    "needs.choices": needsLists,
  }),
);

export const width = 1280;

export default function Preview() {
  return <PlansAndPasses memberships={memberships} recordId="plan_full" />;
}

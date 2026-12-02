// The Memberships slice of the gym product (stage 86 Part J, ADR 1080). Plans and pass types are
// sold: they keep today's lists until stage 84 step 13's editor. Memberships and passes are logs:
// on the plan, the pass type and the person, reached by link and search (U31).
import type { MenuPlace, MenuSlice } from "../../src/product.ts";

export const membershipsPlaces: MenuPlace[] = [
  {
    key: "plansAndPasses",
    label: "Plans and passes",
    icon: "id-card",
    holds: [{ list: "memberships.plan" }, { list: "memberships.passtype" }],
  },
];

export const memberships: MenuSlice = {
  key: "memberships",
  label: "slice.memberships",
  icon: "id-card",
  places: ["plansAndPasses"],
  settings: { packs: ["memberships"] },
};

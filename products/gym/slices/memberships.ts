// The Memberships slice of the gym product (stage 86 Part J, ADR 1080). Plans and pass types are
// sold: they keep today's lists until stage 84 step 13's editor. A membership and a pass are
// things a member holds (ADR 1080, amended 2026-12-02): they live on the person, reached by link
// and search (U31), and the memberships in trouble (a payment failing) are the home's queue and
// on Today.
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
  home: { queue: "memberships.membership" },
  places: ["plansAndPasses"],
  settings: { packs: ["memberships"] },
};

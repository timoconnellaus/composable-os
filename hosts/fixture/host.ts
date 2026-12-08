// The fixture host (stage 92 Part D, ADR 1180): the platform's own, what hosts/active.ts points at.
// Local development, the e2e suite and the platform's tests run it, on the fixture product. It is
// not sold and never deployed: a business runs a host its product repository builds.
import { defineHost } from "@composable-os/product";

export const host = defineHost({
  id: "fixture",
  label: "Fixture",
  names: {
    app: "fixture-app",
    runner: "fixture-runner",
    gatekeeperPrefix: "fixture-gatekeeper-",
    database: "fixture",
    resourcePrefix: "fixture-",
  },
  packs: ["bookings", "deals", "jobs", "leads", "lifecycle", "memberships"],
  defaultProduct: "fixture",
  updateRepository: "timoconnellaus/composable-os",
  billingUrl: "https://app.fixture.example/billing",
  buildMonthlyUsd: 20,
  strings: {
    name: "Fixture",
  },
});

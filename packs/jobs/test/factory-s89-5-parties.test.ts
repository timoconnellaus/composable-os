// Factory s89-5 (stage 89 step 5, ADR 1141 and the trades brief): a job declares an agency, a
// property manager, a landlord and a tenant as its parties.
import { createTestHost } from "@composable-os/sdk/testing";
import { describe, expect, it } from "vitest";
import extension from "../index.ts";

describe("Jobs' parties", () => {
  it("given the Jobs pack, then its job declares agency, property manager, landlord and tenant", () => {
    const host = createTestHost(extension);
    expect(host.issues).toEqual([]);
    const job = host.manifest.objects.job as {
      parties?: { roles: { value: string; label: string }[] };
    };
    const roles = job.parties?.roles ?? [];
    expect(roles.map((r) => r.label).sort()).toEqual([
      "Agency",
      "Landlord",
      "Property manager",
      "Tenant",
    ]);
    expect(new Set(roles.map((r) => r.value)).size).toBe(4);
  });
});

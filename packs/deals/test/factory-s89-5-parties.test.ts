// Factory s89-5 (stage 89 step 5, ADR 1141): Deals' deal declares parties in the roles its
// participants had, and `deals.participant` is retired.
import { createTestHost } from "@composable-os/sdk/testing";
import { describe, expect, it } from "vitest";
import extension from "../index.ts";

describe("Deals on parties", () => {
  it("given the Deals pack, then its deal declares the five participant roles as parties and it has no participant object", () => {
    const host = createTestHost(extension);
    expect(host.issues).toEqual([]);
    expect(host.manifest.objects.participant).toBeUndefined();
    const deal = host.manifest.objects.deal as {
      parties?: { roles: { value: string; label: string }[] };
    };
    expect(deal.parties?.roles.map((r) => [r.value, r.label])).toEqual([
      ["decisionMaker", "Decision maker"],
      ["champion", "Champion"],
      ["influencer", "Influencer"],
      ["user", "User"],
      ["other", "Other"],
    ]);
    expect(JSON.stringify(host.manifest)).not.toContain("deals.participant");
  });
});

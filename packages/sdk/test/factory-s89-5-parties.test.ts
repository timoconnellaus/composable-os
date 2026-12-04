// Factory s89-5 (stage 89 step 5, ADR 1141): `ObjectSpec.parties: { roles }` is checked by
// validateManifest: each role named, and no two the same.
import { describe, expect, it } from "vitest";
import { validateManifest } from "../src/index.ts";

const withRoles = (roles: unknown) =>
  validateManifest({
    id: "fixture",
    version: "1.0.0",
    contractVersion: 1,
    objects: {
      job: {
        label: "Job",
        plural: "Jobs",
        titleField: "title",
        fields: { title: { type: "text", label: "Title", required: true } },
        parties: { roles },
      },
    },
  });

const partiesIssues = (r: ReturnType<typeof validateManifest>) =>
  r.issues.filter((i) => i.path.includes("parties"));

describe("parties on an object", () => {
  it("given roles each with a value and words, all different, then the manifest is valid and keeps them", () => {
    const roles = [
      { value: "agency", label: "Agency" },
      { value: "propertyManager", label: "Property manager" },
    ];
    const r = withRoles(roles);
    expect(r.issues).toEqual([]);
    expect((r.manifest?.objects.job as { parties?: { roles: unknown } })?.parties?.roles).toEqual(
      roles,
    );
  });

  it("given the same role value twice, then the manifest is refused at the object's parties", () => {
    const r = withRoles([
      { value: "tenant", label: "Tenant" },
      { value: "tenant", label: "Occupant" },
    ]);
    expect(partiesIssues(r).length).toBeGreaterThan(0);
  });

  it("given a role with no words, then the manifest is refused at the object's parties", () => {
    const r = withRoles([{ value: "tenant", label: "" }]);
    expect(r.issues.length).toBeGreaterThan(0);
    expect(r.issues.some((i) => i.path.includes("parties"))).toBe(true);
  });

  it("given a role with no value, then the manifest is refused at the object's parties", () => {
    const r = withRoles([{ label: "Tenant" }]);
    expect(r.issues.some((i) => i.path.includes("parties"))).toBe(true);
  });
});

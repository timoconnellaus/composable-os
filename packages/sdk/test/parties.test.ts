// Parties (stage 89 step 5, ADR 1141): what the contract checks of an object's `parties`. Its roles
// are named and unique; a carry (a pack's data step) names a retired object and one of a person or
// an organisation. The host's side (party.*, erase, merge, the Trash, the carry) is in
// packages/core/test/parties.test.ts and apps/runner/test/deals-parties.test.ts.
import { describe, expect, it } from "vitest";
import { validateManifest } from "../src/index.ts";

function pack(parties: unknown, extra: Record<string, unknown> = {}) {
  return {
    id: "work",
    version: "1.0.0",
    contractVersion: 1,
    objects: {
      job: {
        label: "Job",
        plural: "Jobs",
        titleField: "name",
        fields: { name: { type: "text", label: "Name", required: true } },
        parties,
      },
      ...extra,
    },
  };
}

const issues = (m: unknown) =>
  validateManifest(m).issues.filter((i) => i.path.startsWith("objects.job.parties"));

describe("an object's parties", () => {
  it("are accepted with named, unique roles", () => {
    const m = pack({
      roles: [
        { value: "tenant", label: "Tenant" },
        { value: "propertyManager", label: "Property manager" },
      ],
    });
    expect(issues(m)).toEqual([]);
    expect(validateManifest(m).manifest?.objects.job?.parties?.roles).toHaveLength(2);
  });

  it("refuse no roles, a role declared twice, and a role not named", () => {
    expect(issues(pack({ roles: [] })).map((i) => i.path)).toEqual(["objects.job.parties.roles"]);
    expect(
      issues(
        pack({
          roles: [
            { value: "tenant", label: "Tenant" },
            { value: "tenant", label: "Renter" },
          ],
        }),
      ).map((i) => [i.path, i.message]),
    ).toEqual([["objects.job.parties.roles.1.value", 'The role "tenant" is declared twice']]);
    expect(
      issues(pack({ roles: [{ value: "Property Manager", label: "Property manager" }] })).map(
        (i) => i.path,
      ),
    ).toEqual(["objects.job.parties.roles.0.value"]);
    expect(issues(pack({ roles: [{ value: "tenant", label: " " }] })).map((i) => i.path)).toEqual([
      "objects.job.parties.roles.0.label",
    ]);
  });

  it("carry a retired object's records, never one still declared", () => {
    const roles = [{ value: "tenant", label: "Tenant" }];
    const carry = { from: "occupant", record: "job", person: "person", role: "role" };
    expect(issues(pack({ roles, carry }))).toEqual([]);
    const still = {
      occupant: {
        label: "Occupant",
        plural: "Occupants",
        titleField: "role",
        fields: { role: { type: "text", label: "Role" } },
      },
    };
    expect(issues(pack({ roles, carry }, still)).map((i) => i.path)).toEqual([
      "objects.job.parties.carry.from",
    ]);
    const { person: _, ...nobody } = carry;
    expect(issues(pack({ roles, carry: nobody })).map((i) => i.path)).toEqual([
      "objects.job.parties.carry",
    ]);
  });
});

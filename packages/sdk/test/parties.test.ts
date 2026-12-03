// Parties (stage 89 step 5, ADR 1141): `parties: { roles }` on an object is checked by
// validateManifest: roles named (a camelCase value and words), unique by value and by words, at
// least one; a `movedFrom` names a retired object, never one still declared.
import { describe, expect, it } from "vitest";
import { defineExtension, toManifest, validateManifest } from "../src/index.ts";

function pack(parties: unknown, more: Record<string, unknown> = {}) {
  return toManifest(
    defineExtension({
      id: "works",
      version: "1.0.0",
      contractVersion: 1,
      objects: {
        job: {
          label: "Job",
          plural: "Jobs",
          titleField: "title",
          fields: { title: { type: "text", label: "Title", required: true } },
          // biome-ignore lint/suspicious/noExplicitAny: the check is what is tested, with wrong shapes too.
          parties: parties as any,
        },
        ...more,
      },
    }),
  );
}

const issues = (parties: unknown, more?: Record<string, unknown>) =>
  validateManifest(pack(parties, more)).issues.map((i) => [i.path, i.message]);

describe("parties on an object", () => {
  it("accepts named, unique roles and a retired object to move from", () => {
    expect(
      issues({
        roles: [
          { value: "agency", label: "Agency" },
          { value: "propertyManager", label: "Property manager" },
        ],
        movedFrom: { object: "contact", record: "job", party: "person", role: "role" },
      }),
    ).toEqual([]);
  });

  it("refuses a role without a camelCase value, a role twice, two roles with the same words, and none", () => {
    expect(
      issues({
        roles: [
          { value: "Agency", label: "Agency" },
          { value: "tenant", label: "Tenant" },
          { value: "tenant", label: "Occupant" },
          { value: "renter", label: "tenant" },
        ],
      }),
    ).toEqual([
      ["objects.job.parties.roles.0.value", 'Role "Agency" must be camelCase'],
      ["objects.job.parties.roles.2.value", 'Role "tenant" is declared twice'],
      ["objects.job.parties.roles.3.label", 'Two roles are called "tenant"'],
    ]);
    const none = validateManifest(pack({ roles: [] })).issues;
    expect(none.map((i) => i.path)).toContain("objects.job.parties.roles");
    const unnamed = validateManifest(pack({ roles: [{ value: "x" }] })).issues;
    expect(unnamed.map((i) => i.path)).toContain("objects.job.parties.roles.0.label");
  });

  it("refuses moving from an object the pack still declares", () => {
    expect(
      issues(
        {
          roles: [{ value: "other", label: "Other" }],
          movedFrom: { object: "contact", record: "job", party: "person", role: "role" },
        },
        {
          contact: {
            label: "Contact",
            plural: "Contacts",
            titleField: "role",
            fields: { role: { type: "text", label: "Role", required: true } },
          },
        },
      ),
    ).toEqual([
      [
        "objects.job.parties.movedFrom.object",
        '"contact" is still declared: only a retired object\'s records move onto parties',
      ],
    ]);
  });
});

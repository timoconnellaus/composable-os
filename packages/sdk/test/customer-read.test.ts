// What a customer declaration may list (ADR 0402, amended by ADR 0862 for stage 59 step 5): its
// read names the object's own fields and the record's own times (createdAt, updatedAt), which the
// host sets; its write names its own fields only. The host's side (the seam reading createdAt for
// the customer) is shown in packages/core/test/customer-tool-fields.test.ts.
import { describe, expect, it } from "vitest";
import { validateManifest } from "../src/index.ts";

function pack(customer: Record<string, unknown>) {
  return {
    id: "rep",
    version: "1.0.0",
    contractVersion: 1,
    objects: {
      report: {
        label: "Report",
        plural: "Reports",
        titleField: "subject",
        fields: {
          subject: { type: "text", label: "Subject", required: true },
          owner: { type: "relation", label: "Owner", to: "person" },
        },
        customer: { field: "owner", ...customer },
      },
    },
  };
}

const issues = (m: unknown) =>
  validateManifest(m)
    .issues.filter((i) => i.path.includes("customer"))
    .map((i) => [i.path, i.message]);

describe("a customer declaration's read and write", () => {
  it("may read when the record was made and last changed", () => {
    expect(issues(pack({ read: ["subject", "createdAt"], write: [] }))).toEqual([]);
    expect(issues(pack({ read: ["subject", "updatedAt"], write: ["subject"] }))).toEqual([]);
  });

  it("may not write them, nor read another field every record has", () => {
    expect(issues(pack({ read: ["subject", "createdAt"], write: ["createdAt"] }))).toEqual([
      [
        "objects.report.customer.write",
        'customer.write lists "createdAt", which is not a field of report',
      ],
    ]);
    expect(issues(pack({ read: ["subject", "createdBy"], write: [] }))).toEqual([
      [
        "objects.report.customer.read",
        'customer.read lists "createdBy", which is not a field of report',
      ],
    ]);
  });
});

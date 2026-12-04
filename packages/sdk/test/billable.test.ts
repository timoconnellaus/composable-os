// `billable` (stage 39 step 8, ADR 0757): what the contract checks of a declaration. The lines
// belong to another of the pack's objects, which names whom to bill and may hold invoicedAt (a
// read-only datetime); the line's fields have the types an invoice line is written from; the
// claimable and billed states are its own, both moves between them the host's; `takes` names a
// select of each object and only their options; the host-set invoice field is read-only text; and
// the permission is a restricted one of the pack's tools. That only a shipped pack declares it is
// the host's check (core's install).
import { describe, expect, it } from "vitest";
import { validateManifest } from "../src/index.ts";

type Obj = Record<string, unknown>;

function pack(billable: Obj = {}, line: Obj = {}, job: Obj = {}, top: Obj = {}) {
  return {
    id: "work",
    version: "1.0.0",
    contractVersion: 1,
    restricted: ["work:prices"],
    tools: {
      price: {
        description: "Prices a line of a job, before it is invoiced",
        inputSchema: { type: "object" },
        outputSchema: { type: "object" },
        risk: "write",
        permission: "work:prices",
      },
    },
    objects: {
      job: {
        label: "Job",
        plural: "Jobs",
        titleField: "title",
        fields: {
          title: { type: "text", label: "Title", required: true },
          customer: { type: "relation", label: "Customer", to: "person" },
          organisation: { type: "relation", label: "Organisation", to: "organisation" },
          invoicedAt: { type: "datetime", label: "Invoiced at", readOnly: true },
          billing: {
            type: "select",
            label: "Charged",
            options: [
              { value: "fixed", label: "Fixed" },
              { value: "hourly", label: "Hourly" },
            ],
          },
        },
        ...job,
      },
      line: {
        label: "Line",
        plural: "Lines",
        titleField: "description",
        fields: {
          description: { type: "text", label: "Description", readOnly: true },
          job: { type: "relation", label: "Job", to: "work.job", readOnly: true },
          quantity: { type: "number", label: "Quantity", readOnly: true },
          unit: { type: "text", label: "Unit", readOnly: true },
          unitPrice: { type: "currency", label: "Unit price", readOnly: true },
          taxCode: { type: "text", label: "Tax code", readOnly: true },
          invoice: { type: "text", label: "Invoice", readOnly: true },
          kind: {
            type: "select",
            label: "Kind",
            options: [
              { value: "estimate", label: "Estimate" },
              { value: "labour", label: "Labour" },
            ],
          },
          state: {
            type: "select",
            label: "State",
            options: [
              { value: "draft", label: "Draft" },
              { value: "approved", label: "Approved" },
              { value: "billed", label: "Billed" },
            ],
          },
        },
        states: {
          field: "state",
          initial: "draft",
          moves: [
            { from: "draft", to: "approved", by: ["staff"] },
            { from: "approved", to: "billed", by: ["host"] },
            { from: "billed", to: "approved", by: ["host"] },
          ],
        },
        billable: {
          of: "job",
          billTo: { person: "customer", organisation: "organisation" },
          invoicedAt: "invoicedAt",
          description: "description",
          quantity: "quantity",
          unit: "unit",
          unitPrice: "unitPrice",
          taxCode: "taxCode",
          claimable: "approved",
          billed: "billed",
          invoice: "invoice",
          takes: {
            by: "billing",
            field: "kind",
            when: { fixed: ["estimate"], hourly: ["labour"] },
          },
          permission: "work:prices",
          ...billable,
        },
        ...line,
      },
    },
    ...top,
  };
}

const issues = (m: unknown) =>
  validateManifest(m).issues.filter((i) => i.path.includes("billable"));
const paths = (m: unknown) => issues(m).map((i) => i.path);

describe("billable", () => {
  it("passes for a job's lines", () => {
    expect(validateManifest(pack()).issues).toEqual([]);
  });

  it("belongs to another of the pack's objects, which names a Person to bill", () => {
    expect(paths(pack({ of: "description" }))).toContain("objects.line.billable.of");
    expect(paths(pack({ billTo: { person: "title" } }))).toEqual([
      "objects.line.billable.billTo.person",
    ]);
    expect(paths(pack({ billTo: { person: "customer", organisation: "customer" } }))).toEqual([
      "objects.line.billable.billTo.organisation",
    ]);
  });

  it("invoicedAt is a read-only datetime of what the lines belong to", () => {
    const writable = pack(
      {},
      {},
      {
        fields: {
          title: { type: "text", label: "Title", required: true },
          customer: { type: "relation", label: "Customer", to: "person" },
          organisation: { type: "relation", label: "Organisation", to: "organisation" },
          invoicedAt: { type: "datetime", label: "Invoiced at" },
          billing: {
            type: "select",
            label: "Charged",
            options: [
              { value: "fixed", label: "Fixed" },
              { value: "hourly", label: "Hourly" },
            ],
          },
        },
      },
    );
    expect(paths(writable)).toEqual(["objects.line.billable.invoicedAt"]);
  });

  it("an invoice line's fields have the types it is written from", () => {
    expect(paths(pack({ quantity: "description" }))).toEqual(["objects.line.billable.quantity"]);
    expect(paths(pack({ unitPrice: "kind" }))).toEqual(["objects.line.billable.unitPrice"]);
    expect(paths(pack({ invoice: "description", description: "unit" }))).toEqual([]);
    expect(paths(pack({ invoice: "kind" }))).toEqual(["objects.line.billable.invoice"]);
  });

  it("its states are the line's own, both moves between them the host's", () => {
    expect(paths(pack({ claimable: "gone" }))).toContain("objects.line.billable.claimable");
    expect(paths(pack({ billed: "approved" }))).toContain("objects.line.billable.billed");
    const staffBills = pack(
      {},
      {
        states: {
          field: "state",
          initial: "draft",
          moves: [
            { from: "draft", to: "approved", by: ["staff"] },
            { from: "approved", to: "billed", by: ["staff"] },
            { from: "billed", to: "approved", by: ["host"] },
          ],
        },
      },
    );
    expect(paths(staffBills)).toEqual(["objects.line.billable.billed"]);
  });

  it("takes names a select of each, and only their options", () => {
    expect(paths(pack({ takes: { by: "title", field: "kind", when: {} } }))).toEqual([
      "objects.line.billable.takes.by",
    ]);
    expect(
      paths(pack({ takes: { by: "billing", field: "kind", when: { weekly: ["labour"] } } })),
    ).toEqual(["objects.line.billable.takes.when.weekly"]);
    expect(
      paths(pack({ takes: { by: "billing", field: "kind", when: { fixed: ["parts"] } } })),
    ).toEqual(["objects.line.billable.takes.when.fixed"]);
  });

  it("the permission is a restricted one of the pack's tools", () => {
    expect(paths(pack({ permission: "work:other" }))).toEqual(["objects.line.billable.permission"]);
    expect(paths(pack({}, {}, {}, { restricted: [] }))).toEqual([
      "objects.line.billable.permission",
    ]);
  });
});

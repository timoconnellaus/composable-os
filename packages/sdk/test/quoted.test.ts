// `quoted` (stage 104 step 18, ADR 1850): what the contract checks of a declaration. What the host
// sets on a record when its customer accepts a quote is read-only there; its lines are another of
// the pack's objects, billable to this one; and the move that approves them is the host's. That
// only a shipped pack declares it is the host's check (core's install).
import { describe, expect, it } from "vitest";
import { validateManifest } from "../src/index.ts";

type Obj = Record<string, unknown>;

const QUOTED = {
  acceptedAt: "acceptedAt",
  acceptedBy: { field: "acceptedBy", value: "quote" },
  acceptedHow: "acceptedHow",
  lines: { object: "line", from: "draft", only: { field: "kind", value: "estimate" } },
};

function pack(quoted: Obj = {}, line: Obj = {}, fields: Obj = {}) {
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
          acceptedAt: { type: "datetime", label: "Accepted at", readOnly: true },
          acceptedBy: {
            type: "select",
            label: "Accepted by",
            readOnly: true,
            options: [
              { value: "quote", label: "Quote" },
              { value: "office", label: "Office" },
            ],
          },
          acceptedHow: { type: "text", label: "How", readOnly: true },
          ...fields,
        },
        quoted: { ...QUOTED, ...quoted },
      },
      line: {
        label: "Line",
        plural: "Lines",
        titleField: "description",
        fields: {
          description: { type: "text", label: "Description", readOnly: true },
          job: { type: "relation", label: "Job", to: "work.job", readOnly: true },
          quantity: { type: "number", label: "Quantity", readOnly: true },
          unitPrice: { type: "currency", label: "Unit price", readOnly: true },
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
            { from: "draft", to: "approved", by: ["host"] },
            { from: "approved", to: "billed", by: ["host"] },
            { from: "billed", to: "approved", by: ["host"] },
          ],
        },
        billable: {
          of: "job",
          billTo: { person: "customer" },
          description: "description",
          quantity: "quantity",
          unitPrice: "unitPrice",
          claimable: "approved",
          billed: "billed",
          invoice: "invoice",
          permission: "work:prices",
        },
        ...line,
      },
    },
  };
}

const paths = (m: unknown) =>
  validateManifest(m)
    .issues.filter((i) => i.path.includes("quoted"))
    .map((i) => i.path);

describe("quoted", () => {
  it("passes for a job and the lines its quote is written from, and without lines", () => {
    expect(validateManifest(pack()).issues).toEqual([]);
    expect(validateManifest(pack({ lines: undefined })).issues).toEqual([]);
  });

  it("what the host sets is read-only, of the right type and has the option named", () => {
    const at = { type: "datetime", label: "Accepted at" };
    expect(paths(pack({}, {}, { acceptedAt: at }))).toEqual(["objects.job.quoted.acceptedAt"]);
    expect(paths(pack({ acceptedAt: "acceptedHow" }))).toEqual(["objects.job.quoted.acceptedAt"]);
    expect(paths(pack({ acceptedBy: { field: "acceptedBy", value: "post" } }))).toEqual([
      "objects.job.quoted.acceptedBy",
    ]);
    expect(paths(pack({ acceptedHow: "title" }))).toEqual(["objects.job.quoted.acceptedHow"]);
  });

  it("its lines are billable to this object", () => {
    const lines = (more: Obj) => ({ lines: { ...QUOTED.lines, ...more } });
    expect(paths(pack(lines({ object: "job" })))).toEqual(["objects.job.quoted.lines.object"]);
    expect(paths(pack(lines({ object: "gone" })))).toEqual(["objects.job.quoted.lines.object"]);
    expect(paths(pack({}, { billable: undefined }))).toEqual(["objects.job.quoted.lines.object"]);
    expect(paths(pack(lines({ only: { field: "kind", value: "parts" } })))).toEqual([
      "objects.job.quoted.lines.only",
    ]);
  });

  it("the move that approves them is the host's", () => {
    const staffApproves = {
      states: {
        field: "state",
        initial: "draft",
        moves: [
          { from: "draft", to: "approved", by: ["staff"] },
          { from: "approved", to: "billed", by: ["host"] },
          { from: "billed", to: "approved", by: ["host"] },
        ],
      },
    };
    expect(paths(pack({}, staffApproves))).toEqual(["objects.job.quoted.lines.from"]);
    expect(paths(pack({ lines: { object: "line", from: "gone" } }))).toEqual([
      "objects.job.quoted.lines.from",
    ]);
  });
});

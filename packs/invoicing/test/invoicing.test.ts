// The Invoicing pack against the SDK's test host (stage 35 step 10): the manifest passes the
// contract, each tool asks the host's reads it should and shapes only what they answered, and the
// headless entry only formats. The host's rules (numbers, tax, what is owed, who may record a
// payment) are tested against the real host in packages/core/test.
import { createTestHost, type TestHost } from "@composable-os/sdk/testing";
import { describe, expect, it } from "vitest";
import {
  amountDue,
  canRecordPayment,
  INVOICING_HOOKS_CALL,
  type InvoiceRow,
  type InvoiceSheet,
  isOverdue,
  lineDetail,
  minorFrom,
  refusalWords,
  rowLine,
  rowTitle,
  sentWords,
  typedFrom,
} from "../client/index.ts";
import invoicing from "../index.ts";

const ME = { kind: "staff", userId: "usr_sam", name: "Sam" } as const;

const LISTED = {
  id: "inv_1",
  number: "INV-0042",
  state: "sent",
  kind: "final",
  currency: "AUD",
  personId: "per_leo",
  organisationId: "org_bake",
  netTotal: 100000,
  taxTotal: 10000,
  total: 110000,
  createdAt: "2026-06-01T00:00:00.000Z",
  updatedAt: "2026-06-01T00:00:00.000Z",
  issuedOn: "2026-06-01",
  dueOn: "2026-06-08",
};

const DOC = {
  id: "inv_1",
  version: 3,
  state: "draft",
  kind: "standard",
  number: null,
  currency: "AUD",
  taxMode: "exclusive",
  billTo: { personId: "per_leo", organisationId: null, printed: null },
  siteAddress: null,
  title: "Tap replaced",
  notes: null,
  lines: [
    {
      id: "inl_1",
      description: "Labour",
      quantity: 2,
      unit: "hours",
      unitPrice: 15000,
      net: 30000,
      tax: 3000,
      total: 33000,
      source: "custom",
    },
  ],
  netTotal: 30000,
  taxTotal: 3000,
  total: 33000,
  taxByRate: [{ key: "gst", label: "GST 10%", rate: 10, net: 30000, tax: 3000, total: 33000 }],
  issuedOn: null,
  dueOn: null,
  allowPartPayments: false,
  createdAt: "2026-06-01T00:00:00.000Z",
};

function hostWith(doc: Record<string, unknown> = DOC): TestHost {
  return createTestHost(invoicing, {
    operations: {
      "invoice.list": () => ({ items: [LISTED], nextCursor: null }),
      "invoice.get": () => doc,
      "invoice.settings.get": () => ({
        business: {
          legalName: "Example Trades",
          addressLines: ["1 Example Street"],
          taxNumber: "12 345 678 901",
          taxNumberLabel: "ABN",
        },
        bank: [{ label: "Bank transfer", value: "Account 000" }],
      }),
      "person.list": () => ({ items: [{ id: "per_leo", displayName: "Leo March" }] }),
      "organisation.list": () => ({ items: [{ id: "org_bake", name: "Corner Bakehouse" }] }),
    },
  });
}

const callsTo = (host: TestHost, operation: string) =>
  host.calls.filter((c) => c.operation === operation);

describe("the manifest", () => {
  it("declares one staff screen, opened by its two reads, and no object", () => {
    expect(invoicing.id).toBe("invoicing");
    expect(Object.keys(invoicing.objects ?? {})).toEqual([]);
    expect(invoicing.screens?.invoices).toMatchObject({
      block: "invoicing-invoices",
      export: "Invoices",
      width: "wide",
      skeleton: "table",
      opens: ["invoices", "invoice"],
    });
  });
});

describe("the tools", () => {
  it("invoices asks for one tab's states and names whom each bills, the organisation first", async () => {
    const host = hostWith();
    const out = await host.runTool<{ items: InvoiceRow[] }>(
      "invoices",
      { tab: "unpaid" },
      { caller: ME },
    );
    expect(callsTo(host, "invoice.list")[0]?.input).toMatchObject({
      filter: { field: "state", op: "in", value: ["issued", "sent", "part_paid"] },
      sort: { field: "dueOn", direction: "asc" },
    });
    expect(out.items[0]).toMatchObject({
      id: "inv_1",
      number: "INV-0042",
      billTo: "Corner Bakehouse",
      total: 110000,
      dueOn: "2026-06-08",
    });
    await host.runTool("invoices", { tab: "toSend" }, { caller: ME });
    expect(callsTo(host, "invoice.list")[1]?.input).toMatchObject({
      filter: { field: "state", op: "in", value: ["draft"] },
    });
  });

  it("invoice gives a draft as its sheet, named from the person it bills", async () => {
    const host = hostWith();
    const sheet = await host.runTool<InvoiceSheet>("invoice", { id: "inv_1" }, { caller: ME });
    expect(sheet).toMatchObject({
      version: 3,
      number: null,
      from: { name: "Example Trades", lines: ["ABN 12 345 678 901", "1 Example Street"] },
      billTo: { name: "Leo March", email: null },
      amountsIncludeTax: false,
      netTotal: 30000,
      tax: [{ label: "GST 10%", amount: 3000 }],
      total: 33000,
      money: null,
    });
    expect(sheet.lines[0]).toMatchObject({ amount: 30000, deduction: false });
    expect(amountDue(sheet)).toBe(33000);
    expect(canRecordPayment(sheet)).toBe(false);
  });

  it("invoice keeps the bill-to as printed and the host's balance once issued", async () => {
    const host = hostWith({
      ...DOC,
      state: "part_paid",
      number: "INV-0042",
      billTo: {
        personId: "per_leo",
        organisationId: null,
        printed: {
          name: "Leo M. March",
          address: "2 Side Road",
          taxNumber: null,
          email: "leo@example.com",
        },
      },
      money: {
        paid: 10000,
        credited: 0,
        refunded: 0,
        balance: 23000,
        owedBack: 0,
        orderState: "part_paid",
      },
    });
    const sheet = await host.runTool<InvoiceSheet>("invoice", { id: "inv_1" }, { caller: ME });
    expect(sheet.billTo).toMatchObject({ name: "Leo M. March", email: "leo@example.com" });
    expect(callsTo(host, "person.list")).toHaveLength(0);
    expect(sheet.money).toEqual({ paid: 10000, credited: 0, balance: 23000 });
    expect(amountDue(sheet)).toBe(23000);
    expect(canRecordPayment(sheet)).toBe(true);
  });
});

describe("the headless entry", () => {
  const row: InvoiceRow = {
    id: "inv_1",
    number: "INV-0042",
    state: "sent",
    kind: "final",
    billTo: "Corner Bakehouse",
    currency: "AUD",
    total: 110000,
    issuedOn: "2026-06-01",
    dueOn: "2026-06-08",
    createdAt: "2026-06-01T00:00:00.000Z",
  };

  it("groups by the due date and words a row", () => {
    expect(isOverdue(row, "2026-06-08")).toBe(false);
    expect(isOverdue(row, "2026-06-09")).toBe(true);
    expect(isOverdue({ ...row, state: "paid" }, "2026-06-09")).toBe(false);
    expect(rowTitle(row)).toBe("INV-0042 · Corner Bakehouse");
    expect(rowTitle({ number: null, billTo: "" })).toBe("No customer yet");
    expect(rowLine(row, "2026-06-09", "en-AU")).toMatch(/^Final invoice · Overdue, was due /);
    expect(rowLine({ ...row, state: "part_paid" }, "2026-06-02", "en-AU")).toMatch(/part paid$/);
  });

  it("reads a typed amount as minor units, and nothing else", () => {
    expect(minorFrom("1,250.50")).toBe(125050);
    expect(minorFrom("$40")).toBe(4000);
    expect(minorFrom("0")).toBeNull();
    expect(minorFrom("12.345")).toBeNull();
    expect(minorFrom("ten")).toBeNull();
    expect(typedFrom(313280)).toBe("3132.80");
  });

  it("words a line, a refusal and what happened to the email", () => {
    const line = {
      id: "l",
      description: "Labour",
      quantity: 2,
      unit: "hours",
      unitPrice: 15000,
      amount: 30000,
      deduction: false,
    };
    expect(lineDetail(line, "AUD", "en-AU")).toBe("2 hours at $150.00");
    expect(lineDetail({ ...line, unit: null }, "AUD", "en-AU")).toBe("2 at $150.00");
    expect(refusalWords({ details: { rule: "document_changed" } })).toMatch(/changed/);
    expect(refusalWords({ code: "forbidden" })).toMatch(/Ask an admin/);
    expect(refusalWords({ message: "Never more than is owed" })).toBe("Never more than is owed");
    expect(sentWords("Corner Bakehouse", { status: "sent", reason: null })).toBe(
      "Invoice sent to Corner Bakehouse.",
    );
    expect(sentWords("", { status: "not_sent", reason: "no email channel is set up" })).toMatch(
      /was not sent: no email channel is set up$/,
    );
  });

  it("each hook names the one operation it calls", () => {
    expect(INVOICING_HOOKS_CALL).toEqual({
      useInvoices: ["x.invoicing.invoices"],
      useInvoice: ["x.invoicing.invoice"],
      useIssue: ["invoice.issue"],
      useSend: ["invoice.send"],
      useRecordPayment: ["invoice.recordPayment"],
    });
  });
});

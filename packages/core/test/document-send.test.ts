// Stage 35 step 7 (ADR 1630): a quote and an invoice sent by email, with the document's PDF as the
// email gatekeeper's `invoice` attachment, through the host's own invoices mail. Against the real
// host and its triggers; the mail double stands where the integration host's `callAsHost` is.
//
// The proofs the build was asked for:
//   (a) `quote.send` and `invoice.send` write one email to the bill-to as printed, with the PDF's
//       values, by the `invoices` purpose and no other;
//   (b) the quote's token is in the email's link and in no answer or audit row;
//   (c) an email that does not go leaves the document as it was sent or issued, and says why;
//   (d) the values draw as a PDF, and the same values give the same bytes.

import { invoicePdf } from "@composable-os/pdf";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { sha256Hex } from "../src/digest.ts";
import {
  type ActingUser,
  type IntegrationCallResult,
  type IntegrationRuntime,
  newId,
  PendingApprovalError,
} from "../src/index.ts";
import { documentPdfValues } from "../src/invoices/document.ts";
import { publishAgreement } from "./agreement-fixtures.ts";
import { db, rawSql } from "./database.ts";
import { context, createUser, setPreset, unique } from "./helpers.ts";
import { CURRENCY, outside, PUBLIC, run } from "./order-fixtures.ts";

const GST = { key: "gst", label: "GST", rate: 1000, retired: false };

interface Sent {
  to: string[];
  subject: string;
  text: string;
  invoice?: Record<string, unknown> & { summary: string; number: string; kind: string };
  relatedRecords?: string[];
  idempotencyKey?: string;
}

type Mode = "apply" | "pending" | "throw";

/** The email gatekeeper as the host's `callAsHost` reaches it: it keeps what it was handed. */
function mailDouble() {
  const calls: { purpose: string; appOrigin?: string; message: Sent }[] = [];
  const modes: Mode[] = [];
  const keys = new Set<string>();
  const runtime = {
    appOrigin: async () => "https://app.example",
    async callAsHost(input: {
      method: string;
      purpose: string;
      args: unknown[];
    }): Promise<IntegrationCallResult> {
      const message = input.args[0] as Sent;
      if (message.invoice && input.purpose !== "invoices") {
        throw new Error("Invalid email: invoice is attached only by the host");
      }
      const mode = modes.shift() ?? "apply";
      if (mode === "throw") throw new Error(`provider said no to ${message.text}`);
      const first = !message.idempotencyKey || !keys.has(message.idempotencyKey);
      if (message.idempotencyKey) keys.add(message.idempotencyKey);
      if (first) calls.push({ purpose: input.purpose, message });
      const id = calls.length;
      if (mode === "pending") {
        return {
          value: { status: "pending", id },
          pending: [
            {
              id: `act_${id}`,
              status: "pending",
              changeSetId: `cs_${id}`,
              provisionalIds: [],
              dependsOn: [],
              expiresAt: "2099-01-01T00:00:00.000Z",
              simulated: null,
              message: "waiting",
            },
          ],
          applied: [],
        } as unknown as IntegrationCallResult;
      }
      return {
        value: { status: "sent", id },
        pending: [],
        applied: [{ action: id, actionKind: "email.invoice", title: message.subject }],
      };
    },
  };
  return { runtime: runtime as unknown as IntegrationRuntime, calls, modes };
}

const mail = mailDouble();
let admin: ActingUser;
let personId: string;
let personEmail: string;
let termsVersion: string;

const staff = (extra: Record<string, unknown> = {}) =>
  context(admin, { integrations: mail.runtime, ...extra });

interface Doc {
  id: string;
  number: string | null;
  state: string;
  total: number;
  version: number;
  email?: { status: string; reason: string | null };
}

const lines = [
  { description: "Labour", quantity: 10, unit: "hours", unitPrice: 9000 },
  { description: "Materials", quantity: 1, unitPrice: 10_000 },
];

const draftQuote = (billTo: unknown = { personId }) =>
  run<Doc>("quote.create", { billTo, title: "Bathroom", lines }, staff());
const draftInvoice = (billTo: unknown = { personId }) =>
  run<Doc>("invoice.create", { billTo, lines }, staff());

async function versionOf(table: "core_quote" | "core_invoice", id: string) {
  return (
    (await rawSql.first(`SELECT version FROM ${table} WHERE id = ?`, id)) as { version: number }
  ).version;
}
const sendInvoice = async (id: string, ctx = staff()) =>
  run<Doc>("invoice.send", { id, version: await versionOf("core_invoice", id) }, ctx);

const lastCall = () => mail.calls[mail.calls.length - 1] as (typeof mail.calls)[number];

beforeAll(async () => {
  admin = await createUser("admin");
  await run("order.settings.update", { currency: CURRENCY }, staff());
  await run(
    "invoice.settings.update",
    {
      taxRates: [GST],
      defaultTaxRate: "gst",
      amountsIncludeTax: false,
      business: {
        legalName: "Fixture Trades Pty Ltd",
        addressLines: ["1 Example Street"],
        taxNumber: "00 000 000 000",
        taxNumberLabel: "ABN",
      },
      bank: [{ label: "Account", value: "000000 00000000" }],
    },
    staff(),
  );
  personEmail = `${unique("pat")}@example.com`;
  personId = (
    await run<{ id: string }>(
      "person.create",
      { givenName: "Pat", familyName: "Customer", emails: [{ email: personEmail }] },
      staff(),
    )
  ).id;
  const call = (name: string, input: unknown) => run(name, input, staff());
  termsVersion = (
    await publishAgreement(call, "terms", { points: ["quote"], title: "Quote terms" })
  ).versionId;
  // The host's mail connection (Settings, Notification delivery), as for an order's confirmation.
  const connection = newId("connection");
  const now = new Date().toISOString();
  await rawSql.run(
    "INSERT INTO core_integration_connection (id, vendor, scope, owner_user_id, title, status, resources, created_at, updated_at) VALUES (?, 'email-send', 'org', ?, 'Mail', 'active', ?, ?, ?)",
    connection,
    admin.id,
    JSON.stringify([
      {
        key: "k1",
        url: "email-send://sender/crm%40example.com",
        pattern: "email-send://sender/:address",
        title: "Mail",
        tsType: "X",
        bindingName: "X",
      },
    ]),
    now,
    now,
  );
  await run("notification.updateDeliverySettings", { email: connection }, staff());
}, 120_000);

beforeEach(async () => {
  await setPreset("balanced");
  mail.modes.length = 0;
});

describe("quote.send emails the quote (criterion 10, step 7's part)", () => {
  it("one email to the bill-to as printed, with the PDF's values and the link", async () => {
    const created = await draftQuote();
    const before = mail.calls.length;
    const quote = await run<Doc>(
      "quote.send",
      { id: created.id, version: created.version },
      staff(),
    );
    expect(quote).toMatchObject({ state: "sent", email: { status: "sent", reason: null } });
    expect(mail.calls.length).toBe(before + 1);
    const { purpose, message } = lastCall();
    expect(purpose).toBe("invoices");
    expect(message.to).toEqual([personEmail.toLowerCase()]);
    expect(message.subject).toBe(`Fixture Trades Pty Ltd: quote ${quote.number}`);
    expect(message.idempotencyKey).toBe(`quote-send:${quote.id}`);
    expect(message.relatedRecords).toEqual([quote.id]);
    expect(message.invoice).toMatchObject({
      kind: "quote",
      title: "Quote",
      number: quote.number,
      total: quote.total,
      business: { name: "Fixture Trades Pty Ltd" },
    });
    expect(message.invoice?.summary).toContain(`Quote ${quote.number} to Pat Customer`);
    expect(message.text).toContain(`Here is quote ${quote.number} from Fixture Trades Pty Ltd`);
    expect(message.text).toContain("It is valid until");

    // (b) The link carries the token whose hash the quote keeps, and nothing else does.
    const link = /https:\/\/app\.example\/quote\/([^?\s]+)\?token=([0-9a-f]{64})/.exec(
      message.text,
    );
    expect(link?.[1]).toBe(quote.id);
    const token = link?.[2] as string;
    const row = (await rawSql.first(
      "SELECT token_hash FROM core_quote WHERE id = ?",
      quote.id,
    )) as {
      token_hash: string;
    };
    expect(await sha256Hex(token)).toBe(row.token_hash);
    expect(JSON.stringify(quote)).not.toContain(token);
    const audit = await rawSql.all("SELECT * FROM core_audit WHERE user_id = ?", admin.id);
    expect(JSON.stringify(audit)).not.toContain(token);
  });

  it("an email that fails leaves the quote sent and says so, without the provider's words", async () => {
    const created = await draftQuote();
    mail.modes.push("throw");
    const quote = await run<Doc>(
      "quote.send",
      { id: created.id, version: created.version },
      staff(),
    );
    expect(quote.state).toBe("sent");
    expect(quote.email?.status).toBe("not_sent");
    expect(quote.email?.reason).not.toContain("token=");
    expect(quote.email?.reason).not.toContain("provider said no");
  });

  it("without the integration host the quote is still sent, and the answer says why no email", async () => {
    const created = await draftQuote();
    const quote = await run<Doc>(
      "quote.send",
      { id: created.id, version: created.version },
      context(admin),
    );
    expect(quote).toMatchObject({ state: "sent", email: { status: "not_sent" } });
  });

  it("an AI's send waits for a person, and nothing is emailed until then", async () => {
    const created = await draftQuote();
    const before = mail.calls.length;
    await expect(
      run(
        "quote.send",
        { id: created.id, version: created.version },
        staff({ actor: "assistant" }),
      ),
    ).rejects.toBeInstanceOf(PendingApprovalError);
    expect(mail.calls.length).toBe(before);
  });
});

describe("accepting a quote with a deposit (criterion 11, step 7's part)", () => {
  it("emails the deposit invoice with its PDF, as the host's own", async () => {
    const created = await run<Doc>(
      "quote.create",
      { billTo: { personId }, lines, deposit: { kind: "percent", value: 2500 } },
      staff(),
    );
    await run<Doc>("quote.send", { id: created.id, version: created.version }, staff());
    const token = /token=([0-9a-f]{64})/.exec(lastCall().message.text)?.[1] as string;
    const done = await run<{ depositInvoice: { id: string; number: string; total: number } }>(
      "quote.accept",
      { quoteId: created.id, token, versionId: termsVersion, typedName: "Pat Customer" },
      outside(PUBLIC, { integrations: mail.runtime }),
    );
    const { purpose, message } = lastCall();
    expect(purpose).toBe("invoices");
    expect(message.to).toEqual([personEmail.toLowerCase()]);
    expect(message.invoice).toMatchObject({
      kind: "invoice",
      number: done.depositInvoice.number,
      total: done.depositInvoice.total,
    });
    expect(message.idempotencyKey).toBe(`invoice-send:${done.depositInvoice.id}:deposit`);
    const row = (await rawSql.first(
      "SELECT state, sent_at FROM core_invoice WHERE id = ?",
      done.depositInvoice.id,
    )) as { state: string; sent_at: string | null };
    expect(row).toMatchObject({ state: "sent" });
    expect(row.sent_at).not.toBeNull();
  });
});

describe("invoice.send", () => {
  it("issues a draft, emails it with the PDF's values, and marks it sent", async () => {
    const created = await draftInvoice();
    const before = mail.calls.length;
    const invoice = await sendInvoice(created.id);
    expect(invoice.number).toMatch(/^INV-/);
    expect(invoice).toMatchObject({ state: "sent", email: { status: "sent", reason: null } });
    expect(mail.calls.length).toBe(before + 1);
    const { purpose, message } = lastCall();
    expect(purpose).toBe("invoices");
    expect(message.to).toEqual([personEmail.toLowerCase()]);
    expect(message.subject).toBe(`Fixture Trades Pty Ltd: invoice ${invoice.number}`);
    expect(message.invoice).toMatchObject({
      kind: "invoice",
      number: invoice.number,
      total: invoice.total,
      due: invoice.total,
      paid: 0,
      bank: [{ label: "Account", value: "000000 00000000" }],
    });
    expect(message.text).toContain("is due by");
    // Its own link, whose hash is the invoice's record link (ADR 1640); in no answer.
    const link = /https:\/\/app\.example\/invoice\/([^?\s]+)\?token=([0-9a-f]{64})/.exec(
      message.text,
    );
    expect(link?.[1]).toBe(invoice.id);
    const kept = await rawSql.all<{ token_hash: string }>(
      "SELECT token_hash FROM core_record_link WHERE object = 'invoice' AND record_id = ?",
      invoice.id,
    );
    expect(kept.map((k) => k.token_hash)).toEqual([await sha256Hex(link?.[2] as string)]);
    expect(JSON.stringify(invoice)).not.toContain(link?.[2] as string);
    const row = (await rawSql.first(
      "SELECT state, sent_at FROM core_invoice WHERE id = ?",
      invoice.id,
    )) as { state: string; sent_at: string | null };
    expect(row.state).toBe("sent");
    expect(row.sent_at).not.toBeNull();
    const events = await rawSql.all<{ event: string }>(
      "SELECT event FROM core_invoice_event WHERE document_id = ? ORDER BY seq",
      invoice.id,
    );
    expect(events.map((e) => e.event)).toEqual(["issued", "sent"]);
  });

  it("sent again, it is emailed again under a new key, and logged again", async () => {
    const invoice = await sendInvoice((await draftInvoice()).id);
    const first = lastCall().message.idempotencyKey;
    const again = await sendInvoice(invoice.id);
    expect(again.email?.status).toBe("sent");
    expect(lastCall().message.idempotencyKey).not.toBe(first);
    const events = await rawSql.all<{ event: string }>(
      "SELECT event FROM core_invoice_event WHERE document_id = ? ORDER BY seq",
      invoice.id,
    );
    expect(events.map((e) => e.event)).toEqual(["issued", "sent", "sent"]);
  });

  it("an email that does not go leaves the invoice issued, to send again", async () => {
    const created = await draftInvoice();
    mail.modes.push("throw");
    const invoice = await sendInvoice(created.id);
    expect(invoice).toMatchObject({ state: "issued", email: { status: "not_sent" } });
    const again = await sendInvoice(invoice.id);
    expect(again).toMatchObject({ state: "sent", email: { status: "sent" } });
  });

  it("an email held for a person counts as sent by staff: the invoice is marked sent", async () => {
    const created = await draftInvoice();
    mail.modes.push("pending");
    const invoice = await sendInvoice(created.id);
    expect(invoice).toMatchObject({ state: "sent", email: { status: "waiting" } });
  });

  it("an AI's send waits for a person", async () => {
    const created = await draftInvoice();
    await expect(sendInvoice(created.id, staff({ actor: "assistant" }))).rejects.toBeInstanceOf(
      PendingApprovalError,
    );
    const row = (await rawSql.first("SELECT state FROM core_invoice WHERE id = ?", created.id)) as {
      state: string;
    };
    expect(row.state).toBe("draft");
  });
});

describe("the PDF's values (criterion 13)", () => {
  it("draw as a PDF, and the same values give the same bytes", async () => {
    const invoice = await sendInvoice((await draftInvoice()).id);
    const values = await documentPdfValues(rawDb(), "invoice", invoice.id);
    const again = await documentPdfValues(rawDb(), "invoice", invoice.id);
    const bytes = invoicePdf(values.pdf);
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe("%PDF-");
    expect(invoicePdf(again.pdf)).toEqual(bytes);
    expect(values.pdf.taxes).toEqual([{ label: "GST", amount: expect.any(Number) }]);
  });

  it("a draft has none", async () => {
    const created = await draftInvoice();
    await expect(documentPdfValues(rawDb(), "invoice", created.id)).rejects.toMatchObject({
      details: { rule: "document_draft" },
    });
  });
});

function rawDb() {
  return db.query;
}

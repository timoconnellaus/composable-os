// Stage 61 step 6 (ADR 1660): an invoice issued here reaches the books as its own document under
// its customer, and each payment as money against it, through the outbox and the real integration
// host, against the fake books. Each goes once, in order (contact, invoice, payment), and an
// invoice issued before the start date is never sent. No accounting system but the fake is used.
import { loadGeneralSettings, queueDocuments } from "@composable-os/core";
import { env as testEnv } from "@composable-os/db/testing/env";
import { beforeAll, describe, expect, it } from "vitest";
import { type Books, books, connectBooks, op, post, runAt } from "./accounting-fixture.ts";
import { rawSql } from "./database.ts";
import { unique } from "./helpers.ts";

const env = testEnv as unknown as Env;
const GST = { key: "gst", label: "GST", rate: 1000, retired: false };
const TODAY = new Date().toISOString().slice(0, 10);

/** A day in the business's time zone: an invoice is issued on its local day, not UTC's. */
async function localDay(at = new Date()): Promise<string> {
  const zone = (await loadGeneralSettings(env.DB.query)).timezone || "UTC";
  return new Intl.DateTimeFormat("en-CA", { timeZone: zone }).format(at);
}

interface Invoice {
  id: string;
  number: string;
  version: number;
  total: number;
}

let b: Books;
let personId: string;
let email: string;

const versionOf = async (id: string) =>
  (await rawSql.first<{ version: number }>("SELECT version FROM core_invoice WHERE id = ?", id))
    ?.version ?? 0;

async function issuedInvoice(): Promise<Invoice> {
  const draft = await op<Invoice>(
    "invoice.create",
    {
      billTo: { personId },
      lines: [
        { description: "Replace a tap, fixture", quantity: 2, unitPrice: 5000, taxRate: "gst" },
        { description: "Call-out, fixture", quantity: 1, unitPrice: 8000, taxRate: "gst" },
      ],
    },
    b.admin,
  );
  return op<Invoice>("invoice.issue", { id: draft.id, version: draft.version }, b.admin);
}

/** The outbox's entries for one invoice and its customer, oldest first. */
async function entries(invoiceId: string) {
  return rawSql.all<{ id: string; kind: string; state: string; reference: string }>(
    `SELECT p.id, p.kind, p.state, p.reference FROM core_accounting_post p
     WHERE p.reference IN (?, ?) OR p.depends_on IN
       (SELECT id FROM core_accounting_post WHERE reference = ?)
     ORDER BY p.created_at, p.id`,
    `cos:invoice:${invoiceId}:1`,
    `cos:contact:${personId}:1`,
    `cos:invoice:${invoiceId}:1`,
  );
}

beforeAll(async () => {
  b = await connectBooks();
  for (const row of [
    { kind: "invoice_default", booksRef: "acc-sales", booksName: "Sales" },
    { kind: "method", hostKey: "transfer", booksRef: "acc-bank", booksName: "Business account" },
  ]) {
    await op("accounting.map.set", row, b.admin);
  }
  // Fixture rates and details: not anyone's real ones.
  await op(
    "invoice.settings.update",
    {
      taxRates: [GST],
      defaultTaxRate: "gst",
      business: {
        legalName: "Fixture Trades Pty",
        addressLines: ["1 Example Street"],
        taxNumber: "00 000 000 000",
        taxNumberLabel: "Tax number",
      },
    },
    b.admin,
  );
  email = `${unique("billto")}@example.com`.toLowerCase();
  personId = (
    await op<{ id: string }>(
      "person.create",
      { givenName: unique("Fixture"), emails: [{ email }] },
      b.admin,
    )
  ).id;
}, 120_000);

describe("an invoice issued", () => {
  it("goes to the books under its customer, and its part payment against it, each once and in order", async () => {
    const invoice = await issuedInvoice();
    await op(
      "invoice.allowPartPayments",
      { id: invoice.id, allow: true, version: await versionOf(invoice.id) },
      b.admin,
    );
    await op(
      "invoice.recordPayment",
      {
        invoiceId: invoice.id,
        amount: 6000,
        kind: "transfer",
        receivedOn: TODAY,
        reference: "Fixture ref",
        version: await versionOf(invoice.id),
      },
      b.admin,
    );

    // One run queues the three entries and sends them, each released by the one before it.
    const first = await runAt(new Date());
    expect(first).toMatchObject({ state: "ran", documents: 2 });
    for (let i = 0; i < 3; i++) await runAt(new Date(Date.now() + (i + 1) * 60_000));

    const rows = await entries(invoice.id);
    expect(rows.map((r) => [r.kind, r.state])).toEqual([
      ["contact", "sent"],
      ["invoice", "sent"],
      ["payment", "sent"],
    ]);
    const state = await books.state(b.name);
    const document = state.records.find((r) => r.reference === `cos:invoice:${invoice.id}:1`);
    expect(document).toMatchObject({ kind: "invoice", voided: false });
    expect(document?.input).toMatchObject({
      number: invoice.number,
      issueDate: await localDay(),
      lines: [
        { text: "Replace a tap, fixture", account: "acc-sales", taxRate: "tax-gst" },
        { text: "Call-out, fixture", account: "acc-sales", taxRate: "tax-gst" },
      ],
    });
    // The host's own figures, to the minor unit, whichever way the business prices (with tax in
    // the price or on top).
    const sent =
      ((document?.input ?? {}) as { lines?: { net: number; tax: number }[] }).lines ?? [];
    expect(sent.reduce((sum, line) => sum + line.net + line.tax, 0)).toBe(invoice.total);
    const payment = state.records.find((r) => r.kind === "payment" && r.document === document?.ref);
    expect(payment?.input).toMatchObject({
      account: "acc-bank",
      amount: 6000,
      date: await localDay(),
    });
    // The customer's details are in the contact entry's `detail` alone.
    const contact = await post(rows[0]?.id as string);
    expect(JSON.stringify(contact.detail)).toContain(email);
    expect(JSON.stringify(contact.body)).not.toContain(email);

    // Another run, and another invoice for the same customer: nothing is written twice, and the
    // customer is one contact.
    const second = await issuedInvoice();
    for (let i = 0; i < 3; i++) await runAt(new Date(Date.now() + (i + 5) * 60_000));
    for (const row of rows) expect(await books.writesOf(b.name, row.reference)).toBe(1);
    expect((await entries(second.id)).map((r) => [r.kind, r.state])).toEqual([
      ["contact", "sent"],
      ["invoice", "sent"],
    ]);
    const contacts = await rawSql.first<{ n: number }>(
      "SELECT count(*) AS n FROM core_accounting_post WHERE kind = 'contact' AND source_id = ?",
      personId,
    );
    expect(Number(contacts?.n)).toBe(1);
  });

  it("before the start date is never queued, and neither is its payment", async () => {
    const invoice = await issuedInvoice();
    await op(
      "invoice.recordPayment",
      {
        invoiceId: invoice.id,
        amount: invoice.total,
        kind: "transfer",
        receivedOn: TODAY,
        reference: "Fixture ref",
        version: await versionOf(invoice.id),
      },
      b.admin,
    );
    // As the builder reads the log for books whose start date is after the invoice was issued.
    const today = await localDay();
    const tomorrow = new Date(Date.parse(`${today}T12:00:00Z`) + 86_400_000)
      .toISOString()
      .slice(0, 10);
    const result = await queueDocuments({
      db: env.DB.query,
      connectionId: b.connectionId,
      startDate: tomorrow,
      zone: "UTC",
      now: new Date().toISOString(),
    });
    expect(result).toEqual({ queued: 0, waiting: 0, more: false });
    expect(
      await entries(invoice.id).then((rows) => rows.filter((r) => r.kind !== "contact")),
    ).toEqual([]);
  });
});

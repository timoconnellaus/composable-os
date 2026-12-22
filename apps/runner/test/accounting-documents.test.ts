// Stage 61 step 6 (ADR 1660): an invoice issued here reaches the books as its own document under
// its customer, and each payment as money against it, through the outbox and the real integration
// host, against the fake books. Each goes once, in order (contact, invoice, payment), and an
// invoice issued before the start date is never sent. No accounting system but the fake is used.
import { queueDocuments } from "@composable-os/core";
import { env as testEnv } from "@composable-os/db/testing/env";
import { beforeAll, describe, expect, it } from "vitest";
import { type Books, books, connectBooks, op, post, runAt, ZONE } from "./accounting-fixture.ts";
import { rawSql } from "./database.ts";
import { unique } from "./helpers.ts";

const env = testEnv as unknown as Env;
const GST = { key: "gst", label: "GST", rate: 1000, retired: false };
// Today and tomorrow in the organisation's time zone (the fixture's), as the host dates an invoice
// and a payment. Taken in UTC they were a day behind from 13:00 UTC, when Sydney is on tomorrow.
const TODAY = new Intl.DateTimeFormat("en-CA", { timeZone: ZONE }).format(new Date());
const TOMORROW = new Date(Date.parse(`${TODAY}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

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

async function issuedInvoice(billTo = personId): Promise<Invoice> {
  const draft = await op<Invoice>(
    "invoice.create",
    {
      billTo: { personId: billTo },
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
async function entries(invoiceId: string, billTo = personId) {
  return rawSql.all<{ id: string; kind: string; state: string; reference: string }>(
    `SELECT p.id, p.kind, p.state, p.reference FROM core_accounting_post p
     WHERE p.reference IN (?, ?) OR p.depends_on IN
       (SELECT id FROM core_accounting_post WHERE reference = ?)
     ORDER BY p.created_at, p.id`,
    `cos:invoice:${invoiceId}:1`,
    `cos:contact:${billTo}:1`,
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
      issueDate: TODAY,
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
    expect(payment?.input).toMatchObject({ account: "acc-bank", amount: 6000, date: TODAY });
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
    const result = await queueDocuments({
      db: env.DB.query,
      connectionId: b.connectionId,
      startDate: TOMORROW,
      zone: ZONE,
      now: new Date().toISOString(),
    });
    expect(result).toEqual({ queued: 0, waiting: 0, more: false });
    expect(
      await entries(invoice.id).then((rows) => rows.filter((r) => r.kind !== "contact")),
    ).toEqual([]);
  });
});

describe("a customer the books may already hold", () => {
  const settle = async () => {
    for (let i = 0; i < 4; i++) await runAt(new Date(Date.now() + (40 + i) * 60_000));
  };
  const inBooks = async (invoiceId: string) =>
    (await books.state(b.name)).records.find((r) => r.reference === `cos:invoice:${invoiceId}:1`);

  it("with the same email as one contact is linked to it, and no second contact is made", async () => {
    const known = (
      await op<{ id: string }>(
        "person.create",
        { givenName: unique("Known"), emails: [{ email: "accounts@example.com" }] },
        b.admin,
      )
    ).id;
    const invoice = await issuedInvoice(known);
    await settle();
    expect((await entries(invoice.id, known)).map((r) => [r.kind, r.state])).toEqual([
      ["contact", "sent"],
      ["invoice", "sent"],
    ]);
    // The bookkeeper's own contact, not a new one.
    expect((await inBooks(invoice.id))?.input).toMatchObject({ contact: "con-example" });
  });

  it("with only a name like two contacts waits for a person, who chooses one", async () => {
    const alike = (
      await op<{ id: string }>(
        "person.create",
        {
          givenName: "Sample",
          familyName: "Trading",
          emails: [{ email: `${unique("alike")}@example.com`.toLowerCase() }],
        },
        b.admin,
      )
    ).id;
    const invoice = await issuedInvoice(alike);
    await settle();
    expect((await entries(invoice.id, alike)).map((r) => [r.kind, r.state])).toEqual([
      ["contact", "held"],
      ["invoice", "held"],
    ]);
    expect(await inBooks(invoice.id)).toBeUndefined();

    const { matches } = await op<{
      matches: { id: string; objectId: string; candidates: { ref: string }[] }[];
    }>("accounting.contacts.pending", {}, b.admin);
    const match = matches.find((m) => m.objectId === alike);
    expect(match?.candidates.map((c) => c.ref).sort()).toEqual(["con-sample", "con-sample-2"]);
    // Not one of the candidates: refused. An AI may not choose at all.
    await expect(
      op(
        "accounting.contact.match",
        { id: match?.id, choice: { kind: "link", ref: "con-example" } },
        b.admin,
      ),
    ).rejects.toThrow();
    await expect(
      op(
        "accounting.contact.match",
        { id: match?.id, choice: { kind: "link", ref: "con-sample-2" } },
        b.admin,
        "assistant",
      ),
    ).rejects.toThrow();
    await op(
      "accounting.contact.match",
      { id: match?.id, choice: { kind: "link", ref: "con-sample-2" } },
      b.admin,
    );
    await settle();
    expect((await entries(invoice.id, alike)).map((r) => [r.kind, r.state])).toEqual([
      ["contact", "sent"],
      ["invoice", "sent"],
    ]);
    expect((await inBooks(invoice.id))?.input).toMatchObject({ contact: "con-sample-2" });
  });
});

describe("a void", () => {
  it("is asked for by a person and waits in Approvals; nothing is voided by asking", async () => {
    const who = (
      await op<{ id: string }>(
        "person.create",
        { givenName: unique("Void"), emails: [{ email: `${unique("void")}@example.com` }] },
        b.admin,
      )
    ).id;
    const invoice = await issuedInvoice(who);
    for (let i = 0; i < 4; i++) await runAt(new Date(Date.now() + (40 + i) * 60_000));
    const rows = await entries(invoice.id, who);
    const contact = rows.find((r) => r.kind === "contact");
    const post = rows.find((r) => r.kind === "invoice");
    expect(post?.state).toBe("sent");

    // An AI may not ask, and a contact is not a document.
    await expect(
      op("accounting.void.request", { id: post?.id, reason: "Raised twice" }, b.admin, "assistant"),
    ).rejects.toThrow();
    await expect(
      op("accounting.void.request", { id: contact?.id, reason: "Raised twice" }, b.admin),
    ).rejects.toThrow();

    const asked = await op<{ id: string; waiting: boolean }>(
      "accounting.void.request",
      { id: post?.id, reason: "Raised twice" },
      b.admin,
    );
    expect(asked.waiting).toBe(true);
    const record = (await books.state(b.name)).records.find(
      (r) => r.reference === `cos:invoice:${invoice.id}:1`,
    );
    expect(record).toBeDefined();
    expect(record?.voided).toBe(false);
  });
});

describe("an invoice paid in the books", () => {
  it("is shown to a person, who records it here; that payment is not sent back", async () => {
    const who = (
      await op<{ id: string }>(
        "person.create",
        { givenName: unique("Paid"), emails: [{ email: `${unique("paid")}@example.com` }] },
        b.admin,
      )
    ).id;
    const invoice = await issuedInvoice(who);
    for (let i = 0; i < 4; i++) await runAt(new Date(Date.now() + (40 + i) * 60_000));
    const inBooks = (await books.state(b.name)).records.find(
      (r) => r.reference === `cos:invoice:${invoice.id}:1`,
    );
    expect(inBooks).toBeDefined();
    // The bookkeeper matches a transfer in the bank feed to the invoice, in the books.
    await books.recordPaymentInBooks(b.name, inBooks?.ref ?? "", 5000, TODAY);

    // The next read of the books, half a day on, finds it once; a second read adds nothing.
    await runAt(new Date(Date.now() + 13 * 3_600_000));
    await runAt(new Date(Date.now() + 26 * 3_600_000));
    const list = () =>
      op<{ payments: { id: string; amount: number; paidOn: string }[] }>(
        "accounting.paidInBooks.list",
        { invoiceId: invoice.id },
        b.admin,
      );
    const { payments } = await list();
    expect(payments.map((p) => [p.amount, p.paidOn])).toEqual([[5000, TODAY]]);
    // Nothing was marked paid here by itself.
    expect(
      (
        await rawSql.all<{ state: string }>(
          "SELECT state FROM core_invoice WHERE id = ?",
          invoice.id,
        )
      )[0]?.state,
    ).not.toBe("part_paid");

    // No payment of that amount recorded here yet: refused. An AI may not decide.
    const id = payments[0]?.id;
    await expect(
      op(
        "accounting.paidInBooks.resolve",
        { id, choice: { kind: "recorded", paymentId: "none" } },
        b.admin,
      ),
    ).rejects.toThrow();
    const paid = await op<{ paymentId: string }>(
      "invoice.recordPayment",
      {
        invoiceId: invoice.id,
        amount: 5000,
        kind: "transfer",
        receivedOn: TODAY,
        version: await versionOf(invoice.id),
      },
      b.admin,
    );
    await expect(
      op(
        "accounting.paidInBooks.resolve",
        { id, choice: { kind: "recorded", paymentId: paid.paymentId } },
        b.admin,
        "assistant",
      ),
    ).rejects.toThrow();
    await op(
      "accounting.paidInBooks.resolve",
      { id, choice: { kind: "recorded", paymentId: paid.paymentId } },
      b.admin,
    );
    expect((await list()).payments).toEqual([]);

    // The books still hold the one payment, the bookkeeper's own.
    for (let i = 0; i < 3; i++) await runAt(new Date(Date.now() + (27 * 60 + i) * 60_000));
    const payments2 = (await books.state(b.name)).records.filter(
      (r) => r.kind === "payment" && r.document === inBooks?.ref,
    );
    expect(payments2.map((r) => r.reference)).toEqual([null]);
  });
});

describe("the Accounts pages' reads", () => {
  it("list what was sent and what waits, count what needs a person, and read the books' lists", async () => {
    const log = await op<{
      entries: { kind: string; state: string; booksRef: string | null; lines: unknown[] }[];
    }>("accounting.log", { state: "sent", limit: 200 }, b.admin);
    expect(log.entries.length).toBeGreaterThan(0);
    expect(log.entries.every((e) => e.state === "sent" && e.booksRef !== null)).toBe(true);
    expect(log.entries.some((e) => e.kind === "invoice" && e.lines.length > 0)).toBe(true);

    const issues = await op<{
      held: { code: string | null; count: number }[];
      contactsToMatch: number;
      paidInBooks: number;
    }>("accounting.issues", {}, b.admin);
    const open = await rawSql.all<{ n: number }>(
      "SELECT count(*) AS n FROM core_accounting_readback WHERE state = 'open'",
    );
    expect(issues.paidInBooks).toBe(Number(open[0]?.n));
    expect(issues.contactsToMatch).toBe(0);

    const options = await op<{ accounts: { ref: string }[]; taxRates: unknown[] }>(
      "accounting.options",
      {},
      b.admin,
    );
    expect(options.accounts.map((a) => a.ref)).toContain("acc-sales");
    expect(options.taxRates.length).toBeGreaterThan(0);
  });
});

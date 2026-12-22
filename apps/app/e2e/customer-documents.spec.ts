// Stage 35 step 8 end to end (ADR 1640): a customer with no account opens a quote from its emailed
// link, accepts it with the business's quote terms, pays the deposit on the payments gatekeeper's
// fake provider page and comes back to see it paid; then opens an invoice from its own link and
// pays that. A link with a wrong token shows nothing.
//
// The email that carries a link is stage 35 step 7's. Until it is built a link's token is in no
// answer, so the spec writes a link's row itself (as forms.spec.ts does for a personal link).
import { createHash, randomBytes } from "node:crypto";
import { expect, type Page, test } from "@playwright/test";
import { unique } from "./helpers.ts";
import { localSql } from "./local-database.ts";

/** A staff call through the HTTP surface, with the suite's signed-in session. */
async function staffOp<T>(page: Page, name: string, input: unknown): Promise<T> {
  const response = await page.request.post(`/api/v1/op/${name}`, {
    data: input,
    headers: { "idempotency-key": crypto.randomUUID() },
  });
  const body = (await response.json()) as { data?: T; error?: unknown };
  expect(response.status(), `${name}: ${JSON.stringify(body).slice(0, 300)}`).toBe(200);
  return body.data as T;
}

/** A link to one record, as an email would carry it: its row by the token's hash, and the token. */
function linkTo(object: "quote" | "invoice", recordId: string): string {
  const token = randomBytes(32).toString("hex");
  const id = `rln_${randomBytes(13).toString("hex").toUpperCase().slice(0, 26)}`;
  localSql(
    `INSERT INTO core_record_link (id, object, record_id, token_hash, created_at, created_by) VALUES ('${id}', '${object}', '${recordId}', '${createHash("sha256").update(token).digest("hex")}', '${new Date().toISOString()}', 'e2e');`,
  );
  return token;
}

interface Doc {
  id: string;
  number: string | null;
  version: number;
}

const lines = [
  { description: "Labour", quantity: 10, unit: "hours", unitPrice: 9000 },
  { description: "Materials", quantity: 1, unitPrice: 10_000 },
];

test("a customer accepts a quote from its link, pays the deposit, and pays an invoice from its link", {
  tag: "@phone",
}, async ({ page, baseURL, browser }) => {
  test.setTimeout(240_000);
  const origin = new URL(baseURL ?? "").origin;
  // The business: one currency, its details, a payment account (the fake) and its quote terms.
  await staffOp(page, "order.settings.update", { currency: "AUD", returnOrigins: [origin] });
  await staffOp(page, "invoice.settings.update", {
    taxRates: [{ key: "gst", label: "GST", rate: 1000, retired: false }],
    defaultTaxRate: "gst",
    amountsIncludeTax: false,
    business: {
      legalName: "Fixture Trades Pty",
      addressLines: ["1 Example Street"],
      taxNumber: "00 000 000 000",
      taxNumberLabel: "Tax number",
    },
    bank: [{ label: "Account", value: "000-000 00000000" }],
  });
  await staffOp(page, "integration.setVendor", { vendor: "payments", enabled: true });
  const connections = await staffOp<{ items: { id: string; vendor: string; status: string }[] }>(
    page,
    "connection.list",
    {},
  );
  let connectionId = connections.items.find(
    (c) => c.vendor === "payments" && c.status === "active",
  )?.id;
  if (!connectionId) {
    const created = await staffOp<{ connection: { id: string } }>(page, "connection.create", {
      vendor: "payments",
      scope: "org",
    });
    connectionId = created.connection.id;
  }
  await staffOp(page, "connection.bindResource", {
    id: connectionId,
    url: "payments://merchant/fake",
  });
  const terms = await staffOp<{ id: string }>(page, "agreement.create", {
    title: unique("Quote terms "),
    kind: "terms",
  });
  const saved = await staffOp<{ hash: string; rev: number }>(page, "agreement.draft.save", {
    id: terms.id,
    body: {
      blocks: [
        { type: "paragraph", content: [{ type: "text", text: "Fixture terms for a quote." }] },
      ],
    },
    tickLabel: "I agree to the quote terms",
  });
  await staffOp(page, "agreement.publish", {
    documentId: terms.id,
    draftHash: saved.hash,
    draftRev: saved.rev,
    number: 1,
    change: "small",
  });
  await staffOp(page, "agreement.attach", { documentId: terms.id, points: ["quote"] });
  const person = await staffOp<{ id: string }>(page, "person.create", {
    givenName: "Pat",
    familyName: unique("Customer"),
    emails: [{ email: `${unique("pat")}@customers.test`.toLowerCase() }],
  });

  // A quote for $1,100.00 with GST, a quarter of it as a deposit, sent.
  const draft = await staffOp<Doc>(page, "quote.create", {
    billTo: { personId: person.id },
    title: "Bathroom",
    notes: "Two days in the house.",
    deposit: { kind: "percent", value: 2500 },
    lines,
  });
  const quote = await staffOp<Doc>(page, "quote.send", { id: draft.id, version: draft.version });
  const quoteToken = linkTo("quote", quote.id);

  // The customer: a browser with no session.
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const guest = await context.newPage();

  // A wrong token shows nothing of the quote.
  await guest.goto(`/quote/${quote.id}?token=${"0".repeat(64)}`);
  await expect(guest.getByTestId("document-invalid")).toBeVisible({ timeout: 30_000 });
  await expect(guest.getByText("Bathroom")).toHaveCount(0);

  const quoteUrl = `/quote/${quote.id}?token=${quoteToken}`;
  await guest.goto(quoteUrl);
  await expect(guest.getByRole("heading", { name: `Quote ${quote.number}` })).toBeVisible({
    timeout: 30_000,
  });
  await expect(guest.getByTestId("document-status")).toContainText("$1,100.00 including GST");
  const paper = guest.getByTestId("document-paper");
  await expect(paper).toContainText("Fixture Trades Pty");
  await expect(paper).toContainText("10 hours at $90.00");
  await expect(paper).toContainText("Total, including GST");
  await expect(paper).toContainText("Two days in the house.");

  // Accept: the terms ticked and a name typed. No deposit to pay before that.
  await expect(guest.getByTestId("document-pay")).toHaveCount(0);
  const acceptCard = guest.getByTestId("quote-accept");
  await expect(acceptCard).toContainText("A deposit of $275.00 is due when you accept");
  await acceptCard.getByRole("checkbox").check();
  await acceptCard.getByRole("textbox").first().fill("Pat Customer");
  await acceptCard.getByRole("button", { name: "Accept quote" }).click();
  await expect(guest.getByTestId("document-status")).toContainText("You accepted this quote", {
    timeout: 30_000,
  });
  // Accepted once: nothing left to accept, and the deposit invoice to pay.
  await expect(guest.getByTestId("quote-accept")).toHaveCount(0);
  const pay = guest.getByTestId("document-pay");
  await expect(pay).toContainText("Deposit due now on invoice INV-");
  await expect(pay).toContainText("$275.00");

  // The provider's own page (the fake one): the card is typed there, never on this page.
  await expect(guest.getByTestId("document-pay-button")).toBeEnabled({ timeout: 30_000 });
  await guest.getByTestId("document-pay-button").click();
  await expect(guest).toHaveURL(/\/gatekeeper\/payments\/fake\/pay\/fcs_/);
  await guest.getByRole("button", { name: "Pay", exact: true }).click();
  // Back on the quote: paid once the provider's verified confirmation has been applied.
  await expect(guest).toHaveURL(new RegExp(`/quote/${quote.id}\\?token=${quoteToken}`));
  await expect(guest.getByTestId("deposit-paid")).toContainText("$275.00", { timeout: 60_000 });
  await expect(guest.getByTestId("document-pay")).toHaveCount(0);

  // An invoice of its own, by its own link.
  const invoiceDraft = await staffOp<Doc>(page, "invoice.create", {
    billTo: { personId: person.id },
    title: "Bathroom, final",
    lines,
  });
  const invoice = await staffOp<Doc>(page, "invoice.issue", {
    id: invoiceDraft.id,
    version: invoiceDraft.version,
  });
  const invoiceToken = linkTo("invoice", invoice.id);
  // The quote's token does not open it.
  await guest.goto(`/invoice/${invoice.id}?token=${quoteToken}`);
  await expect(guest.getByTestId("document-invalid")).toBeVisible({ timeout: 30_000 });

  await guest.goto(`/invoice/${invoice.id}?token=${invoiceToken}`);
  await expect(guest.getByRole("heading", { name: `Invoice ${invoice.number}` })).toBeVisible({
    timeout: 30_000,
  });
  await expect(guest.getByTestId("document-status")).toContainText("$1,100.00 due");
  await expect(guest.getByTestId("document-pay")).toContainText("Account 000-000 00000000");
  await expect(guest.getByTestId("document-pay-button")).toBeEnabled({ timeout: 30_000 });
  await guest.getByTestId("document-pay-button").click();
  await expect(guest).toHaveURL(/\/gatekeeper\/payments\/fake\/pay\/fcs_/);
  await guest.getByRole("button", { name: "Pay", exact: true }).click();
  await expect(guest).toHaveURL(new RegExp(`/invoice/${invoice.id}\\?token=${invoiceToken}`));
  await expect(guest.getByTestId("document-status")).toContainText("Paid in full", {
    timeout: 60_000,
  });
  // Paid: no Pay button is left to press a second time.
  await expect(guest.getByTestId("document-pay")).toHaveCount(0);

  // The business withdraws the invoice's links: the same address now shows nothing.
  await staffOp(page, "invoice.revokeLinks", { id: invoice.id });
  await guest.reload();
  await expect(guest.getByTestId("document-invalid")).toBeVisible({ timeout: 30_000 });
  await context.close();
});

// A quote or an invoice by email (stage 35 step 7, ADR 1630): only the host's invoices queue may
// attach one, in the document's shape; the gatekeeper makes the PDF from checked values when the
// send is applied; the approval card says the one line the host gave; and the same values make
// the same bytes. All text here is fixture text, not wording anyone should use.

import { type InvoicePdf, invoicePdf } from "@composable-os/pdf";
import { beforeEach, describe, expect, it } from "vitest";
import type { EmailSendReceipt } from "../../../packages/gatekeeper-email-send/src/types.ts";
import { env, resetFakes, sentEmails, submissions } from "./email-send-module.ts";

const SENDER_URL = "email-send://sender/crm%40example.com";

let seq = 0;
async function host(
  options: {
    hostAgreement?: boolean;
    hostSignIn?: boolean;
    hostRoutine?: { siteOrigin: string | null };
    hostPurpose?: string;
  } = {},
) {
  seq += 1;
  const stub = env.TEST_HOST.getByName(`invoice-${seq}-${crypto.randomUUID()}`);
  await stub.open(SENDER_URL, options);
  return stub;
}
type Host = Awaited<ReturnType<typeof host>>;
const send = async (h: Host, message: unknown) =>
  (await h.call("send", [message])) as EmailSendReceipt;

const INVOICES = { hostPurpose: "invoices" };

const invoice = {
  kind: "invoice",
  title: "Invoice",
  number: "INV-0042",
  business: { name: "Fixture Trades", lines: ["1 Fixture Street", "ABN: 00 000 000 000"] },
  billTo: { name: "Fixture Customer", lines: ["2 Fixture Road"] },
  facts: [
    { label: "Issued", value: "3 Dec 2026" },
    { label: "Due", value: "17 Dec 2026" },
  ],
  currency: "AUD",
  digits: 2,
  taxMode: "exclusive",
  lines: [
    {
      description: "Fixture labour",
      quantity: 10,
      unit: "hours",
      unitPrice: 9000,
      taxLabel: "GST",
      amount: 90_000,
    },
  ],
  taxes: [{ label: "GST", amount: 9000 }],
  total: 99_000,
  paid: 0,
  credited: 0,
  due: 99_000,
  bank: [{ label: "Account", value: "000000 00000000" }],
  summary: "Invoice INV-0042 to Fixture Customer, $990.00, due 17 Dec 2026",
};

const message = {
  to: ["customer@customers.test"],
  subject: "Fixture Trades: invoice INV-0042",
  text: "Here is invoice INV-0042.",
  invoice,
  idempotencyKey: "invoice-send:inv_fixture1:3",
};

beforeEach(resetFakes);

describe("the invoice part", () => {
  it("from the host's invoices queue: its own kind, the one-line card, and the PDF once applied", async () => {
    const h = await host(INVOICES);
    const receipt = await send(h, message);
    expect(receipt.status).toBe("pending");
    const [id, description] = submissions[0] ?? [];
    expect(description?.actionKind?.tag).toBe("email.invoice");
    // Applied by the host's decision (its callAsHost), never by an admin's switch.
    expect(description?.autoApprovable).toBe(false);
    expect(JSON.stringify(description)).toContain(invoice.summary);
    expect(sentEmails).toEqual([]);
    await h.apply(id as number);
    expect(sentEmails).toHaveLength(1);
    const [attachment, ...others] = sentEmails[0]?.attachments ?? [];
    expect(others).toEqual([]);
    expect(attachment).toMatchObject({
      disposition: "attachment",
      filename: "invoice.pdf",
      type: "application/pdf",
    });
    // The same values make the same bytes: a download draws exactly this file.
    const { summary: _summary, ...values } = invoice;
    const bytes = (attachment?.content ?? new Uint8Array()) as Uint8Array;
    expect([...bytes]).toEqual([...invoicePdf(values as InvoicePdf)]);
  });

  it("a quote is attached as quote.pdf", async () => {
    const h = await host(INVOICES);
    const quote = { ...invoice, kind: "quote", title: "Quote", number: "Q-0041" };
    const { paid: _p, credited: _c, due: _d, bank: _b, ...values } = quote;
    await send(h, { ...message, invoice: values, idempotencyKey: "quote-send:quo_fixture1" });
    await h.apply(submissions[0]?.[0] as number);
    expect(sentEmails[0]?.attachments?.[0]).toMatchObject({ filename: "quote.pdf" });
  });

  it("is refused from every other queue: a caller's, orders, agreements, sign-in, routine mail's", async () => {
    for (const options of [
      {},
      { hostPurpose: "orders" },
      { hostAgreement: true, hostPurpose: "agreements" },
      { hostSignIn: true },
      { hostRoutine: { siteOrigin: "https://gym.example" } },
    ]) {
      await resetFakes();
      const h = await host(options);
      await expect(send(h, message), JSON.stringify(options)).rejects.toThrow(
        /invoice is attached only by the host/,
      );
      expect(submissions).toEqual([]);
    }
  });

  it("is refused in any shape but the document's, even from the host's queue", async () => {
    const variants = [
      { ...message, to: ["a@customers.test", "b@customers.test"] },
      { ...message, cc: ["c@customers.test"] },
      { ...message, bcc: ["c@customers.test"] },
      { ...message, html: "<p>Invoice</p>", text: undefined },
      {
        ...message,
        calendar: {
          uid: "rec_1",
          start: "2026-12-07T06:00:00.000Z",
          end: "2026-12-07T07:00:00.000Z",
          title: "Visit",
        },
      },
    ];
    for (const variant of variants) {
      await resetFakes();
      const h = await host(INVOICES);
      await expect(send(h, variant), JSON.stringify(Object.keys(variant))).rejects.toThrow(
        /Invalid email/,
      );
      expect(submissions).toEqual([]);
    }
  });

  it("checks every value", async () => {
    const bad: [string, Record<string, unknown>][] = [
      ["an unknown key", { attachment: "data:application/pdf;base64,AAAA" }],
      ["an unknown kind", { kind: "receipt" }],
      ["a number over lines", { number: "INV-0042\nINV-0043" }],
      ["a control character", { title: "Invoice\u0000" }],
      ["an amount that is not whole", { total: 990.5 }],
      ["a currency that is not a code", { currency: "dollars" }],
      ["no lines", { lines: [] }],
      ["too many lines", { lines: Array.from({ length: 51 }, () => invoice.lines[0]) }],
      ["a line with an unknown key", { lines: [{ ...invoice.lines[0], script: "x" }] }],
      ["no summary", { summary: undefined }],
      ["a summary over lines", { summary: "Invoice\nINV-0042" }],
    ];
    for (const [what, change] of bad) {
      await resetFakes();
      const h = await host(INVOICES);
      await expect(
        send(h, { ...message, invoice: { ...invoice, ...change } }),
        what,
      ).rejects.toThrow(/Invalid email/);
      expect(submissions).toEqual([]);
    }
  });

  it("text that looks like PDF syntax is drawn as text", async () => {
    const h = await host(INVOICES);
    const tricky = {
      ...invoice,
      lines: [{ ...invoice.lines[0], description: "Fixture) Tj /Launch (x" }],
    };
    await send(h, { ...message, invoice: tricky });
    await h.apply(submissions[0]?.[0] as number);
    const bytes = sentEmails[0]?.attachments?.[0]?.content as Uint8Array;
    const structure = new TextDecoder("latin1").decode(bytes).replace(/<[0-9A-F]*>/g, "<>");
    expect(structure).not.toContain("/Launch");
  });
});

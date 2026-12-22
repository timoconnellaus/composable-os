// The customer's page for a quote or an invoice, by its emailed link (stage 35 step 8, ADR 1640).
// invoices/links.ts holds the rules of a link; these are its operations.
//
//   quote.view           the holder of the quote's link (public, reviewed: ADR 0402): the quote as
//                        sent, the quote terms to agree to, and the deposit invoice once accepted
//   invoice.view         the holder of an invoice's link, or of the link of the quote whose
//                        acceptance issued it as its deposit invoice: the invoice and what is owed
//   invoice.checkout     the same holder: the payment provider's page for what the invoice owes
//   invoice.revokeLinks  staff (invoices:send): every emailed link to the invoice stops working
//
// The three open to the public are never queued, never an AI's, rate limited per address (a wrong
// token counts), and answer a wrong id, a wrong token, a withdrawn link and an old one alike.
// They show what the document printed for its customer and nothing else: no ids of the Person or
// the organisation, no email address, no record a line was priced from, no discount's reason.
// Accepting and declining stay `quote.accept` and `quote.decline` (stage 35 step 6); a payment is
// applied once by the provider's confirmation, never by this page (stage 34).
import { flag, jsonColumn } from "@composable-os/db";
import { z } from "zod";
import { businessName } from "../agreements/copy.ts";
import { NotFoundError } from "../errors.ts";
import {
  type DocumentRow,
  type InvoiceRow,
  type LineRow,
  linesOf,
  loadDocument,
  type QuoteRow,
  rateTotalOutput,
} from "../invoices/drafts.ts";
import { businessDays } from "../invoices/issue.ts";
import { invoiceForLink, quoteForLink, revokeRecordLinks } from "../invoices/links.ts";
import { depositOf, quoteTerms } from "../invoices/quotes.ts";
import {
  bankDetailSchema,
  businessSchema,
  type InvoiceSettings,
  loadInvoiceSettings,
} from "../invoices/settings.ts";
import { defineOperation, type HandlerContext } from "../operation.ts";
import { openCheckout } from "../orders/checkout.ts";
import { isNotConnected, paymentsTarget } from "../orders/gateway.ts";
import { loadOrderRow, owedOn } from "../orders/orders.ts";
import { versionOut, versionsById } from "./agreement-acceptance.ts";

const token = z
  .string()
  .min(1)
  .max(128)
  .describe("The token from the link, as the customer's email gave it");
const quoteId = z.string().min(1).max(64).describe("The quote's id (qt_…)");
const invoiceId = z.string().min(1).max(64).describe("The invoice's id (inv_…)");
const viaQuote = quoteId
  .optional()
  .describe(
    "For a quote's deposit invoice: the quote's id, with the quote's own token. Without it the " +
      "token is one of the invoice's own links",
  );

/** A line as its customer reads it. */
const customerLine = z.object({
  position: z.number(),
  description: z.string(),
  quantity: z.number(),
  unit: z.string().nullable(),
  unitPrice: z.number(),
  taxRate: z.object({ label: z.string(), rate: z.number() }).nullable(),
  discount: z.number().describe("What a discount took off this line, in minor units; 0 for none"),
  net: z.number(),
  tax: z.number(),
  total: z.number(),
  deduction: z.boolean().describe("A line that takes off what was paid before (a deposit)"),
});

const businessOut = z.object({
  name: z.string().describe("The business's name, as its customers know it"),
  details: businessSchema,
  bank: z.array(bankDetailSchema).describe("For a bank transfer, as the business entered them"),
  footer: z.string().nullable(),
});

const customerDocument = z.object({
  id: z.string(),
  number: z.string().nullable(),
  currency: z.string(),
  taxMode: z.enum(["exclusive", "inclusive"]),
  billTo: z.object({
    name: z.string().nullable(),
    address: z.string().nullable(),
    taxNumber: z.string().nullable(),
  }),
  siteAddress: z.string().nullable(),
  title: z.string().nullable(),
  notes: z.string().nullable(),
  lines: z.array(customerLine),
  netTotal: z.number(),
  taxTotal: z.number(),
  total: z.number(),
  taxByRate: z.array(rateTotalOutput),
  business: businessOut,
});

const moneyOut = z.object({
  paid: z.number(),
  credited: z.number(),
  balance: z.number().describe("What is still owed, in minor units"),
});

const invoiceSummary = z.object({
  id: z.string(),
  number: z.string().nullable(),
  state: z.enum(["issued", "sent", "part_paid", "paid", "credited"]),
  total: z.number(),
  dueOn: z.string().nullable(),
  money: moneyOut,
});

const quoteViewOutput = customerDocument.extend({
  state: z.enum(["sent", "accepted", "declined", "expired"]),
  sentAt: z.string().nullable(),
  validUntil: z.string().nullable(),
  canDecide: z
    .boolean()
    .describe("Sent and not past its valid-until: it can still be accepted or declined"),
  deposit: z.object({
    kind: z.enum(["none", "amount", "percent"]),
    value: z.number().nullable(),
    amount: z.number().describe("What is due on acceptance, in minor units; 0 for none"),
  }),
  terms: z
    .array(versionOut)
    .describe("The business's quote terms in effect, to agree to when accepting"),
  acceptedAt: z.string().nullable(),
  declinedAt: z.string().nullable(),
  depositInvoice: invoiceSummary
    .nullable()
    .describe("Once accepted: the deposit invoice the acceptance issued, when the quote asked"),
  payOnline: z.boolean().describe("Whether the business takes payments online"),
});

const invoiceViewOutput = customerDocument.extend({
  state: z.enum(["issued", "sent", "part_paid", "paid", "credited"]),
  kind: z.enum(["standard", "deposit", "final"]),
  issuedOn: z.string().nullable(),
  dueOn: z.string().nullable(),
  quote: z
    .object({ number: z.string().nullable(), acceptedAt: z.string().nullable() })
    .nullable()
    .describe("The quote it bills, when it came from one"),
  money: moneyOut,
  allowPartPayments: z.boolean(),
  payOnline: z
    .boolean()
    .describe("Whether it can be paid on this page: something is owed and payments are online"),
});

const parseRates = (json: unknown) => {
  try {
    return z.array(rateTotalOutput).parse(jsonColumn(json));
  } catch {
    return [];
  }
};

function presentLines(lines: readonly LineRow[]): z.infer<typeof customerLine>[] {
  return [...lines]
    .sort((a, b) => a.position - b.position)
    .map((line) => ({
      position: line.position,
      description: line.description,
      quantity: line.quantity_milli / 1000,
      unit: line.unit,
      unitPrice: line.unit_price,
      taxRate:
        line.tax_key === null
          ? null
          : { label: line.tax_label ?? line.tax_key, rate: line.tax_rate },
      discount: line.discount,
      net: line.line_net,
      tax: line.line_tax,
      total: line.line_total,
      deduction: line.source === "deduction",
    }));
}

/** The business as the document names it: an invoice's as at issue, a quote's as it is now. */
async function businessOf(
  ctx: HandlerContext,
  snapshot: unknown,
): Promise<z.infer<typeof businessOut>> {
  const { name } = await businessName(ctx.db);
  let kept: Partial<{
    business: InvoiceSettings["business"];
    bank: InvoiceSettings["bank"];
    footer: string | null;
  }> | null = null;
  try {
    kept = snapshot ? jsonColumn(snapshot) : null;
  } catch {
    kept = null;
  }
  if (kept?.business) {
    return {
      name: kept.business.legalName ?? name,
      details: kept.business,
      bank: kept.bank ?? [],
      footer: kept.footer ?? null,
    };
  }
  const settings = await loadInvoiceSettings(ctx.db);
  return {
    name: settings.business.legalName ?? name,
    details: settings.business,
    bank: settings.bank,
    footer: settings.pdfFooter,
  };
}

async function presentDocument(
  ctx: HandlerContext,
  doc: DocumentRow,
  lines: readonly LineRow[],
  snapshot: unknown,
): Promise<z.infer<typeof customerDocument>> {
  return {
    id: doc.id,
    number: doc.number,
    currency: doc.currency,
    taxMode: doc.tax_mode,
    billTo: {
      name: doc.bill_to_name,
      address: doc.bill_to_address,
      taxNumber: doc.bill_to_tax_number,
    },
    siteAddress: doc.site_address,
    title: doc.title,
    notes: doc.notes,
    lines: presentLines(lines),
    netTotal: doc.net_total,
    taxTotal: doc.tax_total,
    total: doc.total,
    taxByRate: parseRates(doc.tax_by_rate),
    business: await businessOf(ctx, snapshot),
  };
}

/** Whether the business has a payment account: without one, no Pay button is offered. */
async function paymentsOnline(ctx: HandlerContext): Promise<boolean> {
  try {
    await paymentsTarget(ctx.db);
    return true;
  } catch (error) {
    if (isNotConnected(error)) return false;
    throw error;
  }
}

type OpenInvoiceState = z.infer<typeof invoiceSummary>["state"];

async function moneyOf(ctx: HandlerContext, invoice: InvoiceRow) {
  const order = await loadOrderRow(ctx.db, invoice.order_id as string);
  return { paid: order.paid, credited: order.credited, balance: Math.max(0, owedOn(order)) };
}

/** The quote the link opens, or the one answer; a wrong token counts against the address. */
async function openQuote(ctx: HandlerContext, id: string, given: string): Promise<QuoteRow> {
  const quote = await quoteForLink(ctx, id, given);
  if (!quote) {
    await ctx.refused?.();
    throw new NotFoundError("quote", id);
  }
  return quote;
}

async function openInvoice(
  ctx: HandlerContext,
  id: string,
  given: string,
  quote: string | undefined,
): Promise<InvoiceRow> {
  const invoice = await invoiceForLink(ctx, id, given, quote);
  if (!invoice) {
    await ctx.refused?.();
    throw new NotFoundError("invoice", id);
  }
  return invoice;
}

export const quoteView = defineOperation({
  name: "quote.view",
  description:
    "See one quote from its link, as its customer: give the quote's id and the link's token. " +
    "Returns the quote as it was sent (the work, the prices, the tax, the total and the deposit " +
    "asked on acceptance), whether it can still be accepted or declined, the business's quote " +
    "terms to agree to, and once it is accepted its deposit invoice and what that still owes. " +
    "The link opens that quote only, from when it is sent until 90 days after it is accepted, " +
    "declined or lapsed, and never once the business withdraws it. A wrong id, a wrong token and " +
    "an old link are all not found. Read-only.",
  input: z.object({ quoteId, token }).strict(),
  output: quoteViewOutput,
  permission: "records:read",
  risk: "read",
  audiences: ["staff", "customer", "public"],
  actors: ["human"],
  hostInternal: true,
  mcp: { expose: false },
  publicLimit: { tier: "read", addressCounts: "invalid" },
  redact: ["token"],
  auditSummary: (output) => ({ quoteId: output.id, state: output.state }),
  async handler(input, ctx) {
    const quote = await openQuote(ctx, input.quoteId, input.token);
    const lines = await linesOf(ctx.db, "quote", quote.id);
    const { today } = await businessDays(ctx.db, ctx.now);
    const canDecide =
      quote.state === "sent" && (quote.valid_until === null || quote.valid_until >= today);
    // The terms are shown only while there is something to agree to.
    const terms = canDecide
      ? await versionsById(
          ctx,
          (await quoteTerms(ctx)).map((doc) => doc.current.id),
        )
      : new Map<string, z.infer<typeof versionOut>>();
    const deposit =
      quote.state === "accepted"
        ? await ctx.db
            .selectFrom("core_invoice")
            .selectAll()
            .where("quote_id", "=", quote.id)
            .where("kind", "=", "deposit")
            .where("state", "in", ["issued", "sent", "part_paid", "paid", "credited"])
            .orderBy("created_at")
            .executeTakeFirst()
        : undefined;
    return {
      ...(await presentDocument(ctx, quote, lines, null)),
      // Sent and past its valid-until reads as lapsed, whether or not the sweep has run yet.
      state: (quote.state === "sent" && !canDecide ? "expired" : quote.state) as
        | "sent"
        | "accepted"
        | "declined"
        | "expired",
      sentAt: quote.sent_at,
      validUntil: quote.valid_until,
      canDecide,
      deposit: {
        kind: quote.deposit_kind,
        value: quote.deposit_value,
        amount: depositOf(quote),
      },
      terms: [...terms.values()],
      acceptedAt: quote.accepted_at,
      declinedAt: quote.declined_at,
      depositInvoice: deposit?.order_id
        ? {
            id: deposit.id,
            number: deposit.number,
            state: deposit.state as OpenInvoiceState,
            total: deposit.total,
            dueOn: deposit.due_on,
            money: await moneyOf(ctx, deposit),
          }
        : null,
      payOnline: await paymentsOnline(ctx),
    };
  },
});

export const invoiceView = defineOperation({
  name: "invoice.view",
  description:
    "See one invoice from its link, as its customer: give the invoice's id and the link's token " +
    "(or, for the deposit invoice a quote's acceptance issued, the quote's id and the quote's " +
    "token). Returns the invoice as issued (the lines, the tax, the total, the due date, the " +
    "business's bank details), what has been paid and what is still owed, and whether it can be " +
    "paid online. The link opens that invoice only, from issue until 90 days after it is paid or " +
    "credited in full; never a draft or a void invoice, and never once the business withdraws " +
    "its links. A wrong id, a wrong token and an old link are all not found. Read-only.",
  input: z.object({ id: invoiceId, token, quoteId: viaQuote }).strict(),
  output: invoiceViewOutput,
  permission: "records:read",
  risk: "read",
  audiences: ["staff", "customer", "public"],
  actors: ["human"],
  hostInternal: true,
  mcp: { expose: false },
  publicLimit: { tier: "read", addressCounts: "invalid" },
  redact: ["token"],
  auditSummary: (output) => ({ id: output.id, state: output.state }),
  async handler(input, ctx) {
    const invoice = await openInvoice(ctx, input.id, input.token, input.quoteId);
    const lines = await linesOf(ctx.db, "invoice", invoice.id);
    const money = await moneyOf(ctx, invoice);
    const quote = invoice.quote_id
      ? await ctx.db
          .selectFrom("core_quote")
          .select(["number", "accepted_at"])
          .where("id", "=", invoice.quote_id)
          .executeTakeFirst()
      : undefined;
    return {
      ...(await presentDocument(ctx, invoice, lines, invoice.business)),
      state: invoice.state as OpenInvoiceState,
      kind: invoice.kind,
      issuedOn: invoice.issued_on,
      dueOn: invoice.due_on,
      quote: quote ? { number: quote.number, acceptedAt: quote.accepted_at } : null,
      money,
      allowPartPayments: flag(invoice.allow_part_payments),
      payOnline: money.balance > 0 && (await paymentsOnline(ctx)),
    };
  },
});

export const invoiceCheckout = defineOperation({
  name: "invoice.checkout",
  description:
    "Open the payment provider's own page to pay an invoice from its link, and get its address " +
    "to send the customer to: give the invoice's id and the link's token (or, for a quote's " +
    "deposit invoice, the quote's id and token). The host says what is charged: what the invoice " +
    "still owes, or, when the business allowed part payments, a part of it of at least the set " +
    "minimum (`amount`, in the currency's minor unit). The customer comes back to `returnUrl`, " +
    "which must be on one of the deployment's listed sites; coming back marks nothing paid: only " +
    "the provider's confirmation does, and it is applied once. An invoice that owes nothing is " +
    "refused, so it is never paid twice.",
  input: z
    .object({
      id: invoiceId,
      token,
      quoteId: viaQuote,
      returnUrl: z.string().min(1).max(2000).describe("Where the customer comes back to"),
      amount: z
        .number()
        .int()
        .positive()
        .optional()
        .describe("Only where part payments are allowed: how much to pay now, in minor units"),
    })
    .strict(),
  output: z.object({
    url: z.string().describe("The provider's payment page"),
    amount: z.number(),
    currency: z.string(),
    kind: z.enum(["full", "deposit", "balance", "part"]),
    expiresAt: z.string().nullable(),
  }),
  permission: "records:write",
  risk: "write",
  audiences: ["staff", "customer", "public"],
  actors: ["human"],
  hostInternal: true,
  mcp: { expose: false },
  // Per caller by the invoice (ADR 0940): each call opens the payment provider's page.
  publicLimit: { tier: "write", perCaller: { by: "id" }, group: "invoice.checkout" },
  redact: ["token"],
  auditSummary: (output, input) => ({ id: input.id, amount: output.amount, kind: output.kind }),
  async handler(input, ctx) {
    const invoice = await openInvoice(ctx, input.id, input.token, input.quoteId);
    const order = await loadOrderRow(ctx.db, invoice.order_id as string);
    const opened = await openCheckout(ctx, order, {
      returnUrl: input.returnUrl,
      amount: input.amount,
    });
    return {
      url: opened.url,
      amount: opened.amount,
      currency: opened.currency,
      kind: opened.kind,
      expiresAt: opened.expiresAt,
    };
  },
});

export const invoiceRevokeLinks = defineOperation({
  name: "invoice.revokeLinks",
  description:
    "Withdraw every link to one invoice that was emailed to its customer: from then on none of " +
    "them opens it, and sending the invoice again makes a new one. Use it when an invoice went " +
    "to the wrong address. The invoice itself, what is owed on it and a payment already under " +
    "way are not changed. Returns how many links were withdrawn.",
  input: z.object({ id: invoiceId }),
  output: z.object({ id: z.string(), revoked: z.number() }),
  permission: "invoices:send",
  risk: "write",
  auditSummary: (output) => ({ id: output.id, revoked: output.revoked }),
  async handler(input, ctx) {
    const doc = await loadDocument(ctx.db, "invoice", input.id, ctx);
    const live = await ctx.db
      .selectFrom("core_record_link")
      .select("id")
      .where("object", "=", "invoice")
      .where("record_id", "=", doc.id)
      .where("revoked_at", "is", null)
      .execute();
    revokeRecordLinks(ctx, "invoice", doc.id);
    ctx.recordChange({
      object: "invoice",
      id: doc.id,
      action: "update",
      before: { links: live.length },
      after: { links: 0 },
    });
    return { id: doc.id, revoked: live.length };
  },
});

export const documentLinkOperations = [
  quoteView,
  invoiceView,
  invoiceCheckout,
  invoiceRevokeLinks,
] as const;

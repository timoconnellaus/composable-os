// What a sent quote's or an issued invoice's PDF says (stage 35 step 7, ADR 1630): the values
// `@composable-os/pdf`'s `invoicePdf` draws, built from the document's own rows and never stored
// as a file. The same values give the same bytes, whether the email gatekeeper attaches the file
// or a download serves it. An invoice prints the business's details, bank details and footer as
// they were at issue (its snapshot); a quote prints them as they are when it is drawn.
import { type CoreDatabase, jsonColumn } from "@composable-os/db";
import { host } from "@composable-os/hosts/active";
import type { InvoicePdf, PdfAmount, PdfFact, PdfLine, PdfParty } from "@composable-os/pdf";
import { productName } from "@composable-os/product";
import { currencyDigits, formatDay } from "@composable-os/sdk/display";
import type { Kysely } from "kysely";
import { ConflictError, NotFoundError } from "../errors.ts";
import { loadGeneralSettings } from "../settings.ts";
import {
  type InvoiceRow,
  type LineRow,
  linesOf,
  type QuoteRow,
  rateTotalOutput,
} from "./drafts.ts";
import { type InvoiceSettings, loadInvoiceSettings } from "./settings.ts";

type Db = Kysely<CoreDatabase>;

/**
 * The heading each kind of document prints. Stage 129 (a draft) makes these settings a product's
 * setup may start; until it is built every business prints these.
 */
export const DOCUMENT_TITLES = { quote: "Quote", invoice: "Invoice" } as const;

/** A sent quote or an issued invoice, with what its email and its page say beside the PDF. */
export interface DocumentValues {
  pdf: InvoicePdf;
  /** The business's name, as the document prints it. */
  business: string;
  /** The bill-to's email as printed, or null when none was held at send or issue. */
  email: string | null;
  /** `3 Dec 2026`: a quote's valid-until or an invoice's due date. */
  dateWords: string | null;
  /** An invoice's: what is still owed, in minor units. */
  balance: number | null;
}

interface Snapshot {
  business: InvoiceSettings["business"];
  bank: InvoiceSettings["bank"];
  footer: string | null;
}

function snapshotOf(doc: InvoiceRow, settings: InvoiceSettings): Snapshot {
  const now = { business: settings.business, bank: settings.bank, footer: settings.pdfFooter };
  if (!doc.business) return now;
  try {
    const stored = jsonColumn(doc.business) as Partial<Snapshot> | null;
    return {
      business: stored?.business ?? now.business,
      bank: Array.isArray(stored?.bank) ? stored.bank : now.bank,
      footer: stored?.footer ?? null,
    };
  } catch {
    return now;
  }
}

const textLines = (value: string | null) =>
  (value ?? "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l !== "");

function partyOf(name: string, address: string | null, taxNumber: string | null): PdfParty {
  const lines = [...textLines(address), ...(taxNumber ? [taxNumber] : [])];
  return { name, ...(lines.length ? { lines } : {}) };
}

function pdfLine(line: LineRow, inclusive: boolean): PdfLine {
  return {
    description: line.description,
    quantity: line.quantity_milli / 1000,
    ...(line.unit ? { unit: line.unit } : {}),
    unitPrice: line.unit_price,
    ...(line.tax_label ? { taxLabel: line.tax_label } : {}),
    ...(line.discount ? { discount: line.discount } : {}),
    amount: inclusive ? line.line_total : line.line_net,
  };
}

function taxesOf(json: unknown): PdfAmount[] {
  try {
    return rateTotalOutput
      .array()
      .parse(jsonColumn(json))
      .map((r) => ({ label: r.label, amount: r.tax }));
  } catch {
    return [];
  }
}

/**
 * The values of the sent quote or issued invoice `id`. A draft has no number and nothing as
 * printed, so it is refused: there is no PDF of a draft.
 */
export async function documentPdfValues(
  db: Db,
  kind: "quote" | "invoice",
  id: string,
): Promise<DocumentValues> {
  const doc: QuoteRow | InvoiceRow | undefined =
    kind === "quote"
      ? await db.selectFrom("core_quote").selectAll().where("id", "=", id).executeTakeFirst()
      : await db.selectFrom("core_invoice").selectAll().where("id", "=", id).executeTakeFirst();
  if (!doc) throw new NotFoundError(kind, id);
  if (doc.state === "draft" || !doc.number) {
    throw new ConflictError(`A draft ${kind} has no PDF: it gets one when it is sent or issued`, {
      rule: "document_draft",
    });
  }
  const lines = await linesOf(db, kind, id);
  const settings = await loadInvoiceSettings(db);
  const general = await loadGeneralSettings(db);
  const invoice = kind === "invoice" ? (doc as InvoiceRow) : null;
  const quote = kind === "quote" ? (doc as QuoteRow) : null;
  const printed = invoice
    ? snapshotOf(invoice, settings)
    : { business: settings.business, bank: settings.bank, footer: settings.pdfFooter };
  const businessName = printed.business.legalName ?? general.orgName ?? productName(host);
  const business: PdfParty = {
    name: businessName,
    lines: [
      ...printed.business.addressLines,
      ...(printed.business.taxNumber
        ? [
            printed.business.taxNumberLabel
              ? `${printed.business.taxNumberLabel}: ${printed.business.taxNumber}`
              : printed.business.taxNumber,
          ]
        : []),
    ],
  };
  const site = textLines(doc.site_address);
  const inclusive = doc.tax_mode === "inclusive";
  const taxes = taxesOf(doc.tax_by_rate);
  const facts: PdfFact[] = [];
  let dateWords: string | null = null;
  if (quote) {
    if (quote.sent_at) {
      facts.push({ label: "Date", value: formatDay(quote.sent_at, { zone: general.timezone }) });
    }
    if (quote.valid_until) {
      dateWords = formatDay(quote.valid_until);
      facts.push({ label: "Valid until", value: dateWords });
    }
  }
  if (invoice) {
    if (invoice.issued_on) facts.push({ label: "Issued", value: formatDay(invoice.issued_on) });
    if (invoice.due_on) {
      dateWords = formatDay(invoice.due_on);
      facts.push({ label: "Due", value: dateWords });
    }
  }
  if (doc.title) facts.push({ label: "For", value: doc.title.replace(/\s+/g, " ").trim() });

  // A final invoice's deduction lines ("Less deposit paid (INV-0041)") are drawn under the lines.
  const priced = lines.filter((l) => (l as { source?: string }).source !== "deduction");
  const deductions = lines.filter((l) => (l as { source?: string }).source === "deduction");

  let money: { paid: number; credited: number; due: number } | null = null;
  if (invoice?.order_id) {
    const order = await db
      .selectFrom("core_order")
      .select(["paid", "credited"])
      .where("id", "=", invoice.order_id)
      .executeTakeFirst();
    if (order) {
      const paid = Number(order.paid);
      const credited = Number(order.credited);
      money = { paid, credited, due: Math.max(0, doc.total - paid - credited) };
    }
  }

  const pdf: InvoicePdf = {
    kind,
    title: DOCUMENT_TITLES[kind],
    number: doc.number,
    business,
    billTo: partyOf(
      doc.bill_to_name ?? "The customer",
      doc.bill_to_address,
      doc.bill_to_tax_number,
    ),
    ...(site.length ? { site: { name: site[0] as string, lines: site.slice(1) } } : {}),
    facts,
    currency: doc.currency,
    digits: currencyDigits(doc.currency),
    taxMode: taxes.length || doc.tax_total ? doc.tax_mode : "none",
    lines: priced.map((l) => pdfLine(l, inclusive)),
    ...(deductions.length
      ? {
          adjustments: deductions.map((l) => ({
            label: l.description,
            amount: inclusive ? l.line_total : l.line_net,
          })),
        }
      : {}),
    ...(taxes.length ? { taxes } : {}),
    total: doc.total,
    ...(money ? { paid: money.paid, credited: money.credited, due: money.due } : {}),
    ...(invoice && printed.bank.length
      ? { bank: printed.bank.map((b) => ({ label: b.label, value: b.value })) }
      : {}),
    ...(doc.notes?.trim() ? { notes: [doc.notes.trim()] } : {}),
    ...(printed.footer?.trim() ? { footer: printed.footer.trim() } : {}),
  };
  return {
    pdf,
    business: businessName,
    email: doc.bill_to_email,
    dateWords,
    balance: money ? money.due : null,
  };
}

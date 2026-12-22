// A quote, an invoice or a credit note by email (stage 35 step 7, ADR 1630): the host's own mail,
// with the document's PDF this gatekeeper makes from checked values when the send is applied,
// never from bytes a caller supplies. A message may carry `invoice` only when both hold:
//
// 1. The integration host says the session is its own invoices mail. It is asked of the approval
//    queue the host opened the session with (`hostPurpose`), which only the host's `callAsHost`
//    with purpose `invoices` answers; a staff call, an extension, an automation, the assistant,
//    MCP and Code Mode reach this gatekeeper through queues that answer something else, and
//    nothing in the message can change the answer.
// 2. The message is one recipient, plain text, with no cc, bcc, HTML, calendar or agreement.
//
// Anything else carrying `invoice` is refused, so no other caller can attach a file, or send
// someone's invoice anywhere. The values themselves are checked in validate.ts.
//
// No imports but types: cos-runner's fake outbox uses this same module.
import type { InvoicePdf } from "@composable-os/pdf";

export const INVOICE_KIND = {
  tag: "email.invoice",
  label: "Send quotes and invoices",
} as const;

/** The file name each kind of document is attached as. */
export const INVOICE_FILENAMES: Record<InvoicePdf["kind"], string> = {
  quote: "quote.pdf",
  invoice: "invoice.pdf",
  credit_note: "credit-note.pdf",
};

/** What a message's `invoice` holds: the PDF's values, and the approval card's line. */
export type EmailInvoice = InvoicePdf & {
  /** For the approval card: "Invoice INV-0042 to [bill-to], [total], due [date]". */
  summary: string;
};

/** The parts of a message the rule reads (an EmailSendMessage, or the fake outbox's). */
export interface InvoiceCandidate {
  to: readonly string[];
  cc?: readonly string[] | undefined;
  bcc?: readonly string[] | undefined;
  text?: string | undefined;
  html?: string | undefined;
  calendar?: unknown;
  agreement?: unknown;
}

/** Whether `message` has the one shape a document's email may have. */
export function isInvoiceShaped(message: InvoiceCandidate): boolean {
  if (message.to.length !== 1) return false;
  if (message.cc?.length || message.bcc?.length) return false;
  if (message.html !== undefined || typeof message.text !== "string") return false;
  return message.calendar === undefined && message.agreement === undefined;
}

/**
 * Asks the session's approval queue whether it is the host's invoices mail. A queue without the
 * method (another host, a test harness) is not: the answer defaults to no.
 */
export async function isHostInvoiceMail(queue: unknown): Promise<boolean> {
  try {
    const target = queue as { hostPurpose?: () => Promise<unknown> };
    if (typeof target.hostPurpose !== "function") return false;
    return (await target.hostPurpose()) === "invoices";
  } catch {
    return false;
  }
}

/** What the approver is shown of the attachment, in one line. */
export function invoiceSummary(invoice: EmailInvoice): string {
  return invoice.summary;
}

/** The PDF's values of a message's `invoice`: everything but the approval card's line. */
export function invoicePdfValues(invoice: EmailInvoice): InvoicePdf {
  const { summary: _summary, ...values } = invoice;
  return values;
}

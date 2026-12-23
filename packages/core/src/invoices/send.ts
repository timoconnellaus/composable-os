// A quote's or an invoice's email (stage 35 step 7, ADR 1630): the host's own mail, to the
// bill-to's email as printed, with the document's PDF as the gatekeeper's `invoice` attachment.
//
// - It goes through `callAsHost` with purpose `invoices`, the only queue the gatekeeper attaches
//   a document for. No caller names an address and no AI writes or reads the words: host code
//   writes them here from the document.
// - It is sent after the batch that sent or issued the document has committed, so the email never
//   says a number the database did not keep. A send that fails leaves the document sent or issued
//   and says so in the operation's answer (`email`); nothing is thrown.
// - A link carries a token, which exists only in the call that made it (a quote's from
//   `sendQuote`, an invoice's from a new record link, ADR 1640): it is put in the email and
//   nowhere else (never an answer, the audit, a log or an error).
// - Idempotency (ADR 0574): a quote's email has one key for the quote; an invoice's has one per
//   time it is sent, so sending an invoice again sends another email.
import type { CoreDatabase } from "@composable-os/db";
import { formatMinor } from "@composable-os/sdk/display";
import { type Kysely, sql } from "kysely";
import { z } from "zod";
import type { IntegrationRuntime } from "../integrations/runtime.ts";
import { resolveChannelTarget } from "../notifications/channels.ts";
import { loadDeliverySettings } from "../notifications/preferences.ts";
import { type DocumentValues, documentPdfValues } from "./document.ts";
import { documentLinkUrl } from "./links.ts";

type Db = Kysely<CoreDatabase>;

/** What happened to a document's email, as `quote.send` and `invoice.send` answer. */
export const emailOutcome = z.object({
  status: z
    .enum(["sent", "waiting", "not_sent"])
    .describe(
      "sent: handed to the email provider. waiting: held for a person's approval. " +
        "not_sent: it did not go; reason says why",
    ),
  reason: z.string().nullable().describe("Why it was not sent, in plain words; null otherwise"),
});
export type EmailOutcome = z.infer<typeof emailOutcome>;

/** Where the customer opens a document: a route of the app, as an order's page is. */
export function documentLink(
  appOrigin: string | null | undefined,
  kind: "quote" | "invoice",
  id: string,
  token: string,
): string | null {
  return appOrigin ? documentLinkUrl(appOrigin, kind, id, token) : null;
}

export interface DocumentMessage {
  to: string;
  subject: string;
  text: string;
  invoice: DocumentValues["pdf"] & { summary: string };
}

const oneLine = (text: string) => text.replace(/[\r\n]+/g, " ").trim();

/** The email's subject, words and attachment values. `link` is left out when there is none. */
export function documentMessage(
  kind: "quote" | "invoice",
  values: DocumentValues,
  link: string | null,
): Omit<DocumentMessage, "to"> {
  const { pdf, business } = values;
  const total = formatMinor(pdf.total, pdf.currency);
  const lines: string[] = ["Hello,", ""];
  if (kind === "quote") {
    lines.push(
      `Here is quote ${pdf.number} from ${business}, for ${total}. It is attached as a PDF.`,
    );
    if (values.dateWords) lines.push(`It is valid until ${values.dateWords}.`);
    if (link) lines.push("", "To accept or decline it, open this link:", link);
  } else {
    lines.push(
      `Here is invoice ${pdf.number} from ${business}, for ${total}. It is attached as a PDF.`,
    );
    const balance = values.balance ?? pdf.total;
    if (balance <= 0) lines.push("It is paid: nothing is owed on it.");
    else if (values.dateWords) {
      lines.push(`${formatMinor(balance, pdf.currency)} is due by ${values.dateWords}.`);
    } else lines.push(`${formatMinor(balance, pdf.currency)} is owed on it.`);
    if (link) lines.push("", "To see it or pay online, open this link:", link);
    else if (balance > 0 && pdf.bank?.length) lines.push("How to pay is on the invoice.");
  }
  lines.push("", `If you have a question, reply to this email or contact ${business}.`);
  const summary = oneLine(
    kind === "quote"
      ? `Quote ${pdf.number} to ${pdf.billTo.name}, ${total}${values.dateWords ? `, valid until ${values.dateWords}` : ""}`
      : `Invoice ${pdf.number} to ${pdf.billTo.name}, ${total}${values.dateWords ? `, due ${values.dateWords}` : ""}`,
  ).slice(0, 300);
  return {
    subject: oneLine(`${business}: ${kind} ${pdf.number}`).slice(0, 200),
    text: lines.join("\n"),
    invoice: { ...pdf, summary },
  };
}

export interface SendDeps {
  db: Db;
  integrations?: IntegrationRuntime | undefined;
}

const NOT_SENT = (reason: string): EmailOutcome => ({ status: "not_sent", reason });

/**
 * Emails the sent quote or issued invoice `id` to its bill-to as printed. Never throws: what
 * happened is the answer. `token` is the link's token, from the call that made it.
 */
export async function emailDocument(
  deps: SendDeps,
  kind: "quote" | "invoice",
  id: string,
  options: { token?: string | undefined; key: string },
): Promise<EmailOutcome> {
  try {
    const call = deps.integrations?.callAsHost?.bind(deps.integrations);
    if (!call) return NOT_SENT("Email is not set up here");
    const values = await documentPdfValues(deps.db, kind, id);
    if (!values.email) {
      return NOT_SENT("There is no email address for who it is for: add one, then send it again");
    }
    const settings = await loadDeliverySettings(deps.db);
    const resolved = settings.email
      ? await resolveChannelTarget(deps.db, "email", settings.email)
      : { problem: "No email channel is set in Settings, Notification delivery" };
    if ("problem" in resolved) return NOT_SENT(resolved.problem);
    const appOrigin = options.token ? await deps.integrations?.appOrigin?.() : null;
    const link = options.token ? documentLink(appOrigin, kind, id, options.token) : null;
    const message = documentMessage(kind, values, link);
    const result = await call({
      connectionId: resolved.target.connectionId,
      resource: resolved.target.resource,
      method: "send",
      args: [
        {
          to: [values.email],
          subject: message.subject,
          text: message.text,
          invoice: message.invoice,
          relatedRecords: [id],
          idempotencyKey: options.key,
        },
      ],
      purpose: "invoices",
    });
    return result.pending.length
      ? { status: "waiting", reason: null }
      : { status: "sent", reason: null };
  } catch {
    // The gatekeeper's or the provider's words may hold the link: a category only.
    return NOT_SENT(
      kind === "quote"
        ? "The email could not be sent. To send it again, revise the quote and send the revision"
        : "The email could not be sent. Check the email connection, then send it again",
    );
  }
}

/**
 * Marks an issued invoice sent, after its email was handed over: `sent_at` the first time, the
 * state `sent` while nothing is paid, and a `sent` row in the event log, in one statement.
 */
export async function markInvoiceSent(
  db: Db,
  invoice: { id: string; total: number; currency: string },
  at: string,
  /** The staff account that sent it; null for the host's own (a deposit invoice at acceptance). */
  userId: string | null,
): Promise<void> {
  // One statement, so the invoice and its log row agree (interactive transactions are refused,
  // ADR 0014). Raw: the trigger wants the version moved by one, from no read.
  await sql`
    WITH moved AS (
      UPDATE core_invoice
      SET sent_at = COALESCE(sent_at, ${at}),
        state = CASE WHEN state = 'issued' THEN 'sent' ELSE state END,
        version = version + 1, updated_at = ${at},
        updated_by = COALESCE(${userId}::text, updated_by)
      WHERE id = ${invoice.id} AND state IN ('issued', 'sent', 'part_paid', 'paid')
      RETURNING id
    )
    INSERT INTO core_invoice_event
      (document_kind, document_id, invoice_id, event, amount, currency, at, by_user)
    SELECT 'invoice', id, id, 'sent', ${invoice.total}, ${invoice.currency}, ${at}, ${userId}::text
    FROM moved`.execute(db);
}

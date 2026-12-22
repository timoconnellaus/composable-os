// The customer's link to a quote or an invoice (stage 35 step 8, ADR 1640): the address a business
// emails, which a customer with no account opens.
//
// - A link is `<the host's address>/quote/<id>?token=…` or `/invoice/<id>?token=…`
//   (`documentLinkUrl`), as the guest's order page is `/order/<id>?token=…` (ADR 0428).
// - A quote's first token is the one `sendQuote` makes (core_quote.token_hash): one per sending.
// - Every other link is a row of core_record_link (migration 1970): an invoice's, and a quote's
//   when it is emailed again (only a hash is kept, so the first token cannot be sent twice). Each
//   email has its own token, so an older email still opens the document; at most RECORD_LINK_MAX
//   are live at once, the oldest retired first; `revokeRecordLinks` ends them all.
// - Only a token's SHA-256 is kept. A token is 256 random bits, so it cannot be guessed, and a
//   wrong one counts against the caller's address (ADR 0940).
// - What a token opens for reading: a quote from sent until LINK_KEEPS_DAYS after it was
//   accepted, declined or lapsed, never once withdrawn; an invoice from issue until
//   LINK_KEEPS_DAYS after it was paid or credited in full, never once void. Deciding a quote
//   stays `quoteForToken`'s (only while sent).
// - A quote's token also opens the deposit invoice its acceptance issued, and nothing else: the
//   accept page offers "Pay the deposit" without a second email.
// - A wrong id, a wrong token, another document's token, a withdrawn link and an old one are one
//   answer (null here, `not_found` from the operations).
import type { CoreDatabase } from "@composable-os/db";
import type { Kysely } from "kysely";
import { sha256Hex, toHex } from "../digest.ts";
import { ConflictError } from "../errors.ts";
import { newId } from "../ids.ts";
import type { HandlerContext } from "../operation.ts";
import type { InvoiceRow, QuoteRow } from "./drafts.ts";

/** The most live links one record has; a new one past it retires the oldest. */
export const RECORD_LINK_MAX = 20;
/** How long a link still opens a document after it is settled. */
export const LINK_KEEPS_DAYS = 90;

const TOKEN = /^[0-9a-f]{64}$/;
const DAY_MS = 86_400_000;

type Db = Kysely<CoreDatabase>;

/** The address of the customer's page for a quote or an invoice, on the host's own address. */
export function documentLinkUrl(
  appOrigin: string,
  kind: "quote" | "invoice",
  id: string,
  token: string,
): string {
  const origin = appOrigin.replace(/\/+$/, "");
  return `${origin}/${kind}/${encodeURIComponent(id)}?token=${encodeURIComponent(token)}`;
}

/**
 * Queues a new link to one record in the calling batch and returns its token, for host code only
 * (the email that carries it): never in an answer or the audit log.
 */
export async function newRecordLink(
  ctx: HandlerContext,
  object: string,
  recordId: string,
): Promise<string> {
  const live = await ctx.db
    .selectFrom("core_record_link")
    .select("id")
    .where("object", "=", object)
    .where("record_id", "=", recordId)
    .where("revoked_at", "is", null)
    .orderBy("created_at")
    .orderBy("id")
    .execute();
  const retire = live.slice(0, Math.max(0, live.length - (RECORD_LINK_MAX - 1)));
  for (const old of retire) {
    ctx.write(
      ctx.db.updateTable("core_record_link").set({ revoked_at: ctx.now }).where("id", "=", old.id),
    );
  }
  const token = toHex(crypto.getRandomValues(new Uint8Array(32)));
  ctx.write(
    ctx.db.insertInto("core_record_link").values({
      id: newId("recordLink"),
      object,
      record_id: recordId,
      token_hash: await sha256Hex(token),
      created_at: ctx.now,
      created_by: ctx.user.id,
      revoked_at: null,
    }),
  );
  return token;
}

/** Queues the end of every live link to one record. */
export function revokeRecordLinks(ctx: HandlerContext, object: string, recordId: string): void {
  ctx.write(
    ctx.db
      .updateTable("core_record_link")
      .set({ revoked_at: ctx.now })
      .where("object", "=", object)
      .where("record_id", "=", recordId)
      .where("revoked_at", "is", null),
  );
}

/** Whether `token` is a live link to this one record. */
export async function recordLinkOpens(
  db: Db,
  object: string,
  recordId: string,
  token: string,
): Promise<boolean> {
  if (!TOKEN.test(token)) return false;
  const row = await db
    .selectFrom("core_record_link")
    .select(["object", "record_id", "revoked_at"])
    .where("token_hash", "=", await sha256Hex(token))
    .executeTakeFirst();
  return (
    row !== undefined &&
    row.object === object &&
    row.record_id === recordId &&
    row.revoked_at === null
  );
}

/**
 * A new link to an issued invoice, for the email that sends it (queued in the calling batch).
 * Refused for a draft and a void invoice.
 */
export async function newInvoiceLink(ctx: HandlerContext, invoiceId: string): Promise<string> {
  const invoice = await ctx.db
    .selectFrom("core_invoice")
    .select(["id", "state"])
    .where("id", "=", invoiceId)
    .executeTakeFirst();
  if (!invoice || invoice.state === "draft" || invoice.state === "void") {
    throw new ConflictError("Only an issued invoice has a link for its customer", {
      rule: "invoice_not_issued",
    });
  }
  return newRecordLink(ctx, "invoice", invoice.id);
}

/**
 * A further link to a sent quote, for an email that sends it again (queued in the calling batch).
 * Refused unless the quote is `sent`: a draft has no link, and a decided one is not sent again.
 */
export async function newQuoteLink(ctx: HandlerContext, quoteId: string): Promise<string> {
  const quote = await ctx.db
    .selectFrom("core_quote")
    .select(["id", "state"])
    .where("id", "=", quoteId)
    .executeTakeFirst();
  if (quote?.state !== "sent") {
    throw new ConflictError("Only a sent quote has a link for its customer", {
      rule: "quote_not_sent",
    });
  }
  return newRecordLink(ctx, "quote", quote.id);
}

/** Whether `token` is this quote's: the one its sending made, or a later email's link. */
export async function quoteTokenOpens(
  db: Db,
  quote: Pick<QuoteRow, "id" | "token_hash">,
  token: string,
): Promise<boolean> {
  if (!TOKEN.test(token)) return false;
  if (quote.token_hash && quote.token_hash === (await sha256Hex(token))) return true;
  return recordLinkOpens(db, "quote", quote.id, token);
}

const olderThan = (at: string | null, now: string) =>
  at !== null && Date.parse(now) - Date.parse(at) > LINK_KEEPS_DAYS * DAY_MS;

/** The quote `token` opens for reading, or null (the one answer for everything else). */
export async function quoteForLink(
  ctx: Pick<HandlerContext, "db" | "now">,
  quoteId: string,
  token: string,
): Promise<QuoteRow | null> {
  if (!TOKEN.test(token)) return null;
  const row = await ctx.db
    .selectFrom("core_quote")
    .selectAll()
    .where("id", "=", quoteId)
    .executeTakeFirst();
  if (!row || row.state === "draft" || row.state === "withdrawn") return null;
  if (!(await quoteTokenOpens(ctx.db, row, token))) return null;
  // A sent quote past its valid-until has lapsed from that day, whether or not the sweep has run.
  const settled =
    row.accepted_at ??
    row.declined_at ??
    row.expired_at ??
    (row.valid_until ? `${row.valid_until}T23:59:59.999Z` : null);
  if (olderThan(settled, ctx.now)) return null;
  return row;
}

/**
 * The invoice a link opens, or null: by one of its own links, or (with `quoteId`) by the token of
 * the quote whose acceptance issued it as its deposit invoice.
 */
export async function invoiceForLink(
  ctx: Pick<HandlerContext, "db" | "now">,
  invoiceId: string,
  token: string,
  quoteId?: string | undefined,
): Promise<InvoiceRow | null> {
  if (!TOKEN.test(token)) return null;
  const row = await ctx.db
    .selectFrom("core_invoice")
    .selectAll()
    .where("id", "=", invoiceId)
    .executeTakeFirst();
  if (!row || row.state === "draft" || row.state === "void" || !row.order_id) return null;
  if (quoteId !== undefined) {
    if (row.quote_id !== quoteId || row.kind !== "deposit") return null;
    const quote = await quoteForLink(ctx, quoteId, token);
    if (quote?.state !== "accepted") return null;
  } else if (!(await recordLinkOpens(ctx.db, "invoice", row.id, token))) {
    return null;
  }
  if ((row.state === "paid" || row.state === "credited") && olderThan(row.updated_at, ctx.now)) {
    return null;
  }
  return row;
}

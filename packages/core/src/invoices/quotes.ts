// Quotes after the draft (stage 35 step 6, ADR 0736): sending, the link's token, accepting and
// declining by it, withdrawing, revising and expiry, and the deposit invoice an acceptance issues.
//
// - Sending (`sendQuote`) gives the draft the next number of the quote series, fixes its bill-to as
//   printed and its valid-until, moves it to `sent`, keeps the SHA-256 of a new 256-bit token and
//   writes `sent` to the event log, in one batch. The token itself goes back to host code only (step
//   7's email puts it in the link): never in an operation's answer, the audit, a log or an error.
//   A draft that revises a sent quote (`quote.reviseAs`) withdraws that quote in the same batch, and
//   is refused if it was accepted meanwhile (its version moved).
// - Accepting is an agreement acceptance of the business's quote terms (the documents attached at
//   the platform's `quote` point) by the quote's customer themselves (`by: "self"`, channel `link`,
//   no account, the bill-to's email as printed), with the quote as shown as its `context`. In the
//   same batch: the quote `accepted` and naming it, a deposit invoice issued when the quote asks for
//   one (the invoice's own issue path, `issueInvoice`), stage 44's copy queued (the acceptance's
//   insert trigger) and staff told. Declining keeps the reason and tells staff.
// - A quote the token does not open, or that is no longer `sent`, gets one answer, which names no
//   reason a guesser could use (`quoteForToken`); only once the token matches is "expired" said.
import { jsonColumn } from "@composable-os/db";
import type { Compilable } from "kysely";
import { type AcceptRequest, planAcceptance } from "../agreements/accept.ts";
import type { Signature } from "../agreements/capture.ts";
import { attachedDocuments } from "../agreements/due.ts";
import { sha256Hex, toHex } from "../digest.ts";
import { ConflictError, NotFoundError, ValidationError } from "../errors.ts";
import { newId } from "../ids.ts";
import { notifyStatements } from "../notifications/send.ts";
import { type HandlerContext, type RecordChange, recordHostChange } from "../operation.ts";
import { SYSTEM_USER } from "../users.ts";
import { orgReader } from "../visibility/index.ts";
import { recordAccess } from "../visibility/records.ts";
import {
  auditSnapshot,
  checkBillTo,
  checkRecordLines,
  type InvoiceRow,
  type LineRow,
  type QuoteRow,
  requireDraft,
  totalsOf,
} from "./drafts.ts";
import { eventStatement } from "./events.ts";
import { billToPrinted, businessDays, issueInvoice } from "./issue.ts";
import { quoteTokenOpens } from "./links.ts";
import { numberStatements } from "./numbering.ts";
import { acceptOnRecord } from "./quoted.ts";
import { loadInvoiceSettings } from "./settings.ts";
import { depositShares, mulDivHalfUp, type RateTotal } from "./tax.ts";

/** The platform's agreement point for quote terms (fields/invoice.ts declares it on Quote). */
export const QUOTE_POINT = "quote";

/** A quote's states once sent that decide nothing more. */
export const QUOTE_FINAL_STATES = ["accepted", "declined", "expired", "withdrawn"] as const;

/** A new token for one quote's link: 256 random bits, as 64 hex characters (as an order's). */
export function newQuoteToken(): string {
  return toHex(crypto.getRandomValues(new Uint8Array(32)));
}

export function hashQuoteToken(token: string): Promise<string> {
  return sha256Hex(token);
}

/** The quote terms in effect: the live documents attached at the `quote` point. */
export async function quoteTerms(ctx: Pick<HandlerContext, "db">) {
  return attachedDocuments(ctx.db, QUOTE_POINT);
}

/** Refuses while no published quote terms are attached at the `quote` point. */
async function requireWording(ctx: Pick<HandlerContext, "db">) {
  const terms = await quoteTerms(ctx);
  if (!terms.length) {
    throw new ConflictError(
      "No quote terms are published: publish the business's quote terms and attach them to " +
        '"Accepting a quote" (Settings, Agreements) before a quote is sent or accepted',
      { rule: "no_wording", point: QUOTE_POINT },
    );
  }
  return terms;
}

const parseRates = (json: unknown): RateTotal[] => {
  try {
    const parsed = jsonColumn<unknown>(json);
    return Array.isArray(parsed) ? (parsed as RateTotal[]) : [];
  } catch {
    return [];
  }
};

/** What the quote asks to be paid on acceptance, in minor units (0 for none). */
export function depositOf(quote: Pick<QuoteRow, "deposit_kind" | "deposit_value" | "total">) {
  if (quote.deposit_kind === "none" || quote.deposit_value === null) return 0;
  if (quote.deposit_kind === "amount") return quote.deposit_value;
  return mulDivHalfUp(quote.total, quote.deposit_value, 10_000);
}

// --- Sending ----------------------------------------------------------------------------------

export interface SentQuote {
  /** The quote as this batch leaves it, without its number (read it after the commit). */
  quote: QuoteRow;
  /** The link's token: for host code only (step 7's email). Never in an answer or the audit. */
  token: string;
  /** The quote this one replaces, withdrawn in the same batch; null when it replaces none. */
  withdrawn: string | null;
}

/**
 * Queues the send of the draft `doc` in the calling operation's batch: its number, its bill-to as
 * printed, its valid-until (the settings' validity from today when it has none), `sent`, the
 * token's hash and the `sent` event; and, for a revision, the withdrawal of the quote it replaces.
 * Refuses a quote that is not a draft, has no lines or no one to send to, whose valid-until has
 * passed or whose deposit is more than its total, and any send while no quote terms are published.
 */
export async function sendQuote(
  ctx: HandlerContext,
  doc: QuoteRow,
  lines: readonly LineRow[],
): Promise<SentQuote> {
  requireDraft("quote", doc);
  if (!lines.length) {
    throw new ValidationError("A quote needs at least one line to send", {
      field: "lines",
      rule: "no_lines",
    });
  }
  if (!doc.person_id) {
    throw new ValidationError("A quote is sent to someone: give it whom it is for (billTo)", {
      field: "billTo",
      rule: "bill_to_needed",
    });
  }
  await requireWording(ctx);
  await checkBillTo(ctx, { personId: doc.person_id, organisationId: doc.organisation_id });
  // Its record lines still for sale: what it offers is what can be invoiced.
  await checkRecordLines(ctx, doc.currency, lines);
  const settings = await loadInvoiceSettings(ctx.db);
  const days = await businessDays(ctx.db, ctx.now);
  const validUntil = doc.valid_until ?? days.plus(days.today, settings.quoteValidDays);
  if (validUntil < days.today) {
    throw new ValidationError("This quote's valid-until has passed: change it before sending", {
      field: "validUntil",
      rule: "valid_until",
    });
  }
  if (depositOf(doc) > doc.total) {
    throw new ValidationError("The deposit is more than the quote's total", {
      field: "deposit",
      rule: "deposit",
    });
  }

  // A revision withdraws the quote it replaces in this batch; one accepted meanwhile refuses it.
  let withdrawn: string | null = null;
  const replaced = doc.replaces_quote_id
    ? await ctx.db
        .selectFrom("core_quote")
        .selectAll()
        .where("id", "=", doc.replaces_quote_id)
        .executeTakeFirst()
    : undefined;
  if (replaced?.state === "accepted") {
    throw new ConflictError(
      `${replaced.number ?? "The quote this replaces"} was accepted: this revision cannot be sent`,
      { rule: "replaced_accepted", quoteId: replaced.id },
    );
  }

  const token = newQuoteToken();
  const printed = await billToPrinted(ctx, doc);
  const set = {
    state: "sent",
    sent_at: ctx.now,
    valid_until: validUntil,
    token_hash: await hashQuoteToken(token),
    updated_at: ctx.now,
    updated_by: ctx.user.id,
    ...printed,
  };
  ctx.write(...numberStatements(ctx.db, "quote", doc.id, doc.version, set));
  if (replaced?.state === "sent") {
    // Against the version read: accepted or declined since, the trigger refuses the whole batch.
    ctx.write(
      ctx.db
        .updateTable("core_quote")
        .set({
          state: "withdrawn",
          withdrawn_at: ctx.now,
          updated_at: ctx.now,
          updated_by: ctx.user.id,
          version: replaced.version + 1,
        })
        .where("id", "=", replaced.id),
    );
    withdrawn = replaced.id;
    ctx.recordChange({
      object: "quote",
      id: replaced.id,
      action: "update",
      before: { state: replaced.state },
      after: { state: "withdrawn", replacedBy: doc.id },
    });
  }
  ctx.write(
    eventStatement(ctx.db, {
      documentKind: "quote",
      documentId: doc.id,
      event: "sent",
      amount: doc.total,
      currency: doc.currency,
      at: ctx.now,
      byUser: ctx.user.id,
    }),
  );
  const next = { ...doc, ...set, version: doc.version + 1 } as QuoteRow;
  ctx.recordChange({
    object: "quote",
    id: doc.id,
    action: "update",
    before: auditSnapshot(doc, lines),
    after: { ...auditSnapshot(next, lines), validUntil, replacesQuoteId: doc.replaces_quote_id },
  });
  return { quote: next, token, withdrawn };
}

// --- The link ---------------------------------------------------------------------------------

/**
 * The quote `token` opens for deciding, or null: the id and the token must both be this quote's,
 * and the quote still `sent`. A wrong id, a wrong token, another quote's token, and a withdrawn,
 * revised, declined, accepted or expired quote are one answer.
 */
export async function quoteForToken(
  ctx: Pick<HandlerContext, "db">,
  quoteId: string,
  token: string,
): Promise<QuoteRow | null> {
  if (!token || token.length > 128) return null;
  const row = await ctx.db
    .selectFrom("core_quote")
    .selectAll()
    .where("id", "=", quoteId)
    .executeTakeFirst();
  if (row?.state !== "sent") return null;
  // The token its sending made, or a later email's own link (links.ts, ADR 1640).
  if (!(await quoteTokenOpens(ctx.db, row, token))) return null;
  return row;
}

/** Refuses a quote past its valid-until (the token matched: saying so gives nothing away). */
async function requireValid(ctx: HandlerContext, quote: QuoteRow): Promise<void> {
  const { today } = await businessDays(ctx.db, ctx.now);
  if (quote.valid_until !== null && quote.valid_until < today) {
    throw new ConflictError("This quote has expired: ask the business for a new one", {
      rule: "quote_expired",
    });
  }
}

/** The quote as it was shown to the customer: the acceptance's `context`, under its hash. */
export function quoteContext(quote: QuoteRow, lines: readonly LineRow[]) {
  return {
    quote: {
      id: quote.id,
      number: quote.number,
      currency: quote.currency,
      taxMode: quote.tax_mode,
      billTo: quote.bill_to_name,
      validUntil: quote.valid_until,
      lines: [...lines]
        .sort((a, b) => a.position - b.position)
        .map((l) => ({
          position: l.position,
          description: l.description,
          quantity: l.quantity_milli / 1000,
          unit: l.unit,
          unitPrice: l.unit_price,
          taxRate: l.tax_key === null ? null : { key: l.tax_key, rate: l.tax_rate },
          discount: l.discount,
          net: l.line_net,
          tax: l.line_tax,
          total: l.line_total,
        })),
      taxByRate: parseRates(quote.tax_by_rate).map((r) => ({
        key: r.key,
        rate: r.rate,
        net: r.net,
        tax: r.tax,
        total: r.total,
      })),
      netTotal: quote.net_total,
      taxTotal: quote.tax_total,
      total: quote.total,
      deposit: depositOf(quote),
    },
  };
}

/** The staff told of a quote's answer: every admin, and whoever sent it. */
async function tellStaff(
  ctx: HandlerContext,
  quote: QuoteRow,
  title: string,
  body: string,
  kind: string,
): Promise<Compilable[]> {
  const sender = await ctx.db
    .selectFrom("core_user")
    .select("id")
    .where("id", "=", quote.updated_by)
    .where("kind", "=", "human")
    .where("deactivated_at", "is", null)
    .executeTakeFirst();
  const plan = await notifyStatements(
    ctx.db,
    {
      to: [{ role: "admin" }, ...(sender ? [{ userId: sender.id }] : [])],
      type: "system.message",
      title,
      body,
      link: { kind: "record", object: "quote", id: quote.id },
      dedupeKey: `quote.${kind}:${quote.id}`,
      source: { actor: "system" },
    },
    ctx.now,
  );
  return plan.statements;
}

export interface AcceptInput {
  versionId: string;
  typedName: string;
  signature?: Signature | undefined;
}

export interface AcceptedQuote {
  acceptanceId: string;
  /** The deposit invoice issued in the same batch, or null when the quote asks for none. */
  depositInvoiceId: string | null;
}

/**
 * Queues the acceptance of the sent quote `quote` (opened by its token) in the calling batch, as
 * its customer's own: the agreement acceptance with the quote as its context, the quote accepted,
 * its deposit invoice issued, and staff told. Refuses a quote past valid-until, a version that is
 * not the quote terms in effect, and a capture the terms do not take.
 */
export async function acceptQuote(
  ctx: HandlerContext,
  quote: QuoteRow,
  lines: readonly LineRow[],
  input: AcceptInput,
): Promise<AcceptedQuote> {
  await requireValid(ctx, quote);
  const terms = await requireWording(ctx);
  if (!terms.some((doc) => doc.current.id === input.versionId)) {
    throw new ConflictError(
      "These are not the quote terms in effect: read the current ones and agree to those",
      { rule: "agreement_version_replaced" },
    );
  }
  if (!quote.person_id) throw new NotFoundError("quote", quote.id);
  const request: AcceptRequest = {
    versionId: input.versionId,
    personId: quote.person_id,
    by: "self",
    accountId: null,
    email: quote.bill_to_email,
    channel: "link",
    typedName: input.typedName,
    signature: input.signature,
    context: quoteContext(quote, lines),
  };
  const planned = await planAcceptance(ctx.db, request, ctx.now);
  ctx.write(...planned.statements);
  ctx.write(
    ctx.db
      .updateTable("core_quote")
      .set({
        state: "accepted",
        acceptance_id: planned.id,
        accepted_at: ctx.now,
        updated_at: ctx.now,
        updated_by: SYSTEM_USER.id,
        version: quote.version + 1,
      })
      .where("id", "=", quote.id),
  );
  recordHostChange(ctx, {
    object: "quote",
    id: quote.id,
    action: "update",
    before: { state: quote.state },
    after: { state: "accepted", acceptanceId: planned.id, personId: quote.person_id },
  });
  // What the quote is about (a job): accepted, and the lines the quote carried approved.
  await acceptOnRecord(ctx, quote, lines);
  const deposit = depositOf(quote);
  const depositInvoiceId = deposit > 0 ? await issueDepositInvoice(ctx, quote, deposit) : null;
  ctx.write(
    ...(await tellStaff(
      ctx,
      quote,
      `Quote ${quote.number ?? ""} accepted`.replace("  ", " "),
      `${quote.bill_to_name ?? "The customer"} accepted quote ${quote.number ?? ""}.` +
        (depositInvoiceId ? " Its deposit invoice was issued." : ""),
      "accepted",
    )),
  );
  return { acceptanceId: planned.id, depositInvoiceId };
}

/** Queues the decline of the sent quote `quote` (opened by its token), with the reason given. */
export async function declineQuote(
  ctx: HandlerContext,
  quote: QuoteRow,
  reason: string | null,
): Promise<void> {
  await requireValid(ctx, quote);
  ctx.write(
    ctx.db
      .updateTable("core_quote")
      .set({
        state: "declined",
        declined_at: ctx.now,
        decline_reason: reason,
        updated_at: ctx.now,
        updated_by: SYSTEM_USER.id,
        version: quote.version + 1,
      })
      .where("id", "=", quote.id),
  );
  recordHostChange(ctx, {
    object: "quote",
    id: quote.id,
    action: "update",
    before: { state: quote.state },
    after: { state: "declined", personId: quote.person_id },
  });
  ctx.write(
    ...(await tellStaff(
      ctx,
      quote,
      `Quote ${quote.number ?? ""} declined`.replace("  ", " "),
      `${quote.bill_to_name ?? "The customer"} declined quote ${quote.number ?? ""}.` +
        (reason ? ` Their reason: ${reason}` : " They gave no reason."),
      "declined",
    )),
  );
}

// --- The deposit invoice ----------------------------------------------------------------------

/**
 * Queues the deposit invoice of the accepted quote `quote`, issued in the acceptance's batch
 * (decision 4): one typed line per rate of the quote, each the deposit's share of it with the
 * quote's tax at that rate in the same proportion (`depositShares`, ADR 0732), and one with no
 * tax for the quote's untaxed part. Its amounts are typed with tax, so each line costs exactly its
 * share. Due on the settings' deposit terms (on issue by default). Its email is step 7's.
 */
async function issueDepositInvoice(
  ctx: HandlerContext,
  quote: QuoteRow,
  deposit: number,
): Promise<string> {
  const settings = await loadInvoiceSettings(ctx.db);
  const shares = depositShares(
    {
      net: quote.net_total,
      tax: quote.tax_total,
      total: quote.total,
      byRate: parseRates(quote.tax_by_rate),
    },
    deposit,
  );
  const id = newId("invoice");
  const description = `Deposit for quote ${quote.number ?? ""}`.trim();
  const parts: { rate: RateTotal | null; net: number; tax: number; total: number }[] = [
    ...shares.byRate.map((r) => ({ rate: r, net: r.net, tax: r.tax, total: r.total })),
    { rate: null, net: shares.untaxed, tax: 0, total: shares.untaxed },
  ].filter((p) => p.total > 0);
  const lines: LineRow[] = parts.map((part, position) => ({
    id: newId("invoiceLine"),
    document_id: id,
    position,
    description: part.rate ? `${description} (${part.rate.label})` : description,
    quantity_milli: 1000,
    unit: null,
    unit_price: part.total,
    tax_key: part.rate?.key ?? null,
    tax_label: part.rate ? part.rate.label : null,
    tax_rate: part.rate?.rate ?? 0,
    discount_kind: null,
    discount_value: null,
    discount_reason: null,
    discount: 0,
    line_net: part.net,
    line_tax: part.tax,
    line_total: part.total,
    source: "custom",
    source_object: null,
    source_id: null,
    source_category: null,
    source_price: null,
    deducts_invoice_id: null,
    created_at: ctx.now,
  }));
  const row = {
    id,
    state: "draft",
    kind: "deposit",
    number: null,
    number_seq: null,
    currency: quote.currency,
    tax_mode: "inclusive",
    person_id: quote.person_id,
    organisation_id: quote.organisation_id,
    bill_to_name: null,
    bill_to_address: null,
    bill_to_tax_number: null,
    bill_to_email: null,
    site_address: quote.site_address,
    about_object: quote.about_object,
    about_id: quote.about_id,
    title: description,
    notes: null,
    quote_id: quote.id,
    order_id: null,
    payment_terms_days: settings.depositDueDays,
    issued_on: null,
    due_on: null,
    issued_at: null,
    sent_at: null,
    allow_part_payments: 0,
    reminders_paused: 0,
    reminders_paused_reason: null,
    business: null,
    created_at: ctx.now,
    created_by: SYSTEM_USER.id,
    updated_at: ctx.now,
    updated_by: SYSTEM_USER.id,
    version: 0,
    ...totalsOf(lines),
  } as InvoiceRow;
  ctx.write(
    ctx.db.insertInto("core_invoice").values(row),
    ...lines.map((line) => {
      const { document_id, ...rest } = line;
      return ctx.db.insertInto("core_invoice_line").values({ ...rest, invoice_id: document_id });
    }),
  );
  recordHostChange(ctx, {
    object: "invoice",
    id,
    action: "create",
    after: { ...auditSnapshot(row, lines), kind: "deposit", quoteId: quote.id },
  });
  // The host issues it: its reads of the bill-to are org-wide, whoever holds the link (as the
  // host's own writes during a customer's or the public's call are, ADR 0428).
  const host = Object.create(ctx, {
    records: { value: recordAccess(orgReader(ctx.db)) },
    recordChange: { value: (change: RecordChange) => recordHostChange(ctx, change) },
  }) as HandlerContext;
  await issueInvoice(host, row, lines, { host: true });
  return id;
}

// --- Withdraw, revise, expire -------------------------------------------------------------------

/** Queues the withdrawal of the sent quote `doc`: its token decides nothing from then on. */
export function withdrawQuote(ctx: HandlerContext, doc: QuoteRow): void {
  if (doc.state !== "sent") {
    throw new ConflictError(
      doc.state === "draft"
        ? "This quote has not been sent: delete the draft instead"
        : `This quote is ${doc.state}: only a sent quote is withdrawn`,
      { rule: "quote_state", state: doc.state },
    );
  }
  ctx.write(
    ctx.db
      .updateTable("core_quote")
      .set({
        state: "withdrawn",
        withdrawn_at: ctx.now,
        updated_at: ctx.now,
        updated_by: ctx.user.id,
        version: doc.version + 1,
      })
      .where("id", "=", doc.id),
  );
}

/** The sent quotes past their valid-until, oldest first, at most `limit`. */
export async function quotesDueToExpire(
  ctx: Pick<HandlerContext, "db" | "now">,
  limit: number,
): Promise<QuoteRow[]> {
  const { today } = await businessDays(ctx.db, ctx.now);
  return ctx.db
    .selectFrom("core_quote")
    .selectAll()
    .where("state", "=", "sent")
    .where("valid_until", "<", today)
    .orderBy("valid_until")
    .orderBy("id")
    .limit(limit)
    .execute();
}

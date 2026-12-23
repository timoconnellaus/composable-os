// Quotes once they leave the draft (stage 35 step 6, ADR 0736).
//
//   quote.send        staff (invoices:send): number, bill-to as printed, the link's token (kept as a
//                     hash only), `sent`; an AI asks, a person approves. The PDF and the email are
//                     step 7's: until then nothing is emailed.
//   quote.withdraw    staff (invoices:send): a sent quote's token decides nothing from then on
//   quote.reviseAs    staff (invoices:send): a sent quote copied into a draft that replaces it;
//                     sending the draft withdraws it in the same batch
//   quote.accept      the holder of the quote's link (public, reviewed: ADR 0402), as the quote's
//   quote.decline     customer; never staff, an AI, an MCP client or an extension
//   quote.expireDue   the host's own cron (automation actor): sent quotes past valid-until expire
//
// Accepting and declining are open to the public (open-operations.json), never queued, rate
// limited per address (a wrong token counts), and answer a wrong quote, a wrong token and a quote
// that can no longer be decided alike.
import { jsonColumn } from "@composable-os/db";
import { z } from "zod";
import { signatureSchema, typedNameSchema } from "../agreements/capture.ts";
import { ConflictError, ForbiddenError, NotFoundError } from "../errors.ts";
import { newId } from "../ids.ts";
import {
  auditSnapshot,
  insertLine,
  linesOf,
  loadDocument,
  presentQuote,
  type QuoteRow,
  quoteOutput,
} from "../invoices/drafts.ts";
import {
  acceptQuote,
  declineQuote,
  quoteForToken,
  quotesDueToExpire,
  sendQuote,
  withdrawQuote,
} from "../invoices/quotes.ts";
import { emailDocument, emailOutcome, markInvoiceSent } from "../invoices/send.ts";
import { defineOperation, type HandlerContext } from "../operation.ts";

const quoteId = z.string().min(1).max(64).describe("The quote's id (qt_…)");
const token = z
  .string()
  .min(1)
  .max(128)
  .describe("The token from the quote's link, as the customer's email gave it");
const pinnedVersion = z
  .number()
  .int()
  .min(0)
  .describe(
    "The version you read (from quote.get): required, so what is approved is what was asked; one changed since is refused",
  );

/** The most quotes one sweep expires (the cron runs every minute). */
const EXPIRE_MAX = 100;

function checkVersion(doc: { version: number }, version: number | undefined): void {
  if (version !== undefined && version !== doc.version) {
    throw new ConflictError("It changed since you read it. Look at it again.", {
      rule: "document_changed",
      version: doc.version,
    });
  }
}

/** The quote as it is once the batch has committed (its number, its state). */
const quoteAfter = (ctx: HandlerContext, id: string) =>
  ctx.afterCommit(async () => {
    const doc = await loadDocument(ctx.db, "quote", id, ctx);
    return presentQuote(doc, await linesOf(ctx.db, "quote", id));
  });

/** Staff never decide a quote for its customer (stage 35, "What an AI may do"; ADR 0642). */
function refuseStaff(ctx: HandlerContext): void {
  if (ctx.principal.kind === "staff" && !ctx.onBehalfOf) {
    throw new ForbiddenError(
      "Only the customer decides a quote, from its link: staff never accept or decline for them",
      { rule: "quote_customer_only" },
    );
  }
}

/**
 * The sent quote `token` opens, or the one answer for everything else. A wrong token counts
 * against the caller's address (ADR 0940).
 */
async function openByToken(ctx: HandlerContext, id: string, given: string): Promise<QuoteRow> {
  const quote = await quoteForToken(ctx, id, given);
  if (!quote) {
    await ctx.refused?.();
    throw new NotFoundError("quote", id);
  }
  return quote;
}

// --- Staff ------------------------------------------------------------------------------------

export const quoteSend = defineOperation({
  name: "quote.send",
  description:
    "Send a draft quote: it takes the next number of the quote series (Q-0041), its bill-to as " +
    "printed, its valid-until (the draft's, or today plus the settings' validity) and the token " +
    "its link carries, which only the customer's email will show. From then on it is never " +
    "changed: it is withdrawn, or revised as a new quote. A draft that revises a sent quote " +
    "withdraws that one in the same step, and is refused if it was accepted meanwhile. Refused " +
    "without lines, without whom it is for, past its valid-until, and while the business has no " +
    "quote terms published (Settings, Agreements: the customer accepts them with the quote). " +
    "Once it is sent, the host emails it to the bill-to's email with its PDF attached and the " +
    "link; `email` in the answer says whether that email went, waits for a person, or did not " +
    "go and why. An AI assistant can ask; a person approves. Returns the quote.",
  input: z.object({ id: quoteId, version: pinnedVersion }),
  output: quoteOutput.extend({ email: emailOutcome.optional() }),
  permission: "invoices:send",
  risk: "outbound",
  actors: ["human", "assistant", "mcp"],
  // An AI asks; a person decides (stage 35, "What an AI may do").
  alwaysReview: ["assistant", "mcp"],
  auditSummary: (output, input) => ({
    id: input.id,
    number: output.number,
    total: output.total,
    replaces: output.replacesQuoteId,
  }),
  async handler(input, ctx) {
    const doc = await loadDocument(ctx.db, "quote", input.id, ctx);
    checkVersion(doc, input.version);
    // The token is for step 7's email, in this call only: never in the answer or the audit.
    const sent = await sendQuote(ctx, doc, await linesOf(ctx.db, "quote", doc.id));
    // Step 7 (ADR 1630): once the batch has committed, the email with the PDF and the link.
    return ctx.afterCommit(async () => {
      const email = await emailDocument(
        { db: ctx.db, integrations: ctx.integrations },
        "quote",
        doc.id,
        { token: sent.token, key: `quote-send:${doc.id}` },
      );
      const after = await loadDocument(ctx.db, "quote", doc.id, ctx);
      return { ...presentQuote(after, await linesOf(ctx.db, "quote", doc.id)), email };
    });
  },
});

export const quoteWithdraw = defineOperation({
  name: "quote.withdraw",
  description:
    "Withdraw a sent quote: the customer can no longer accept or decline it from its link. To " +
    "offer something different, revise it (quote.reviseAs) and send the new one, which withdraws " +
    "it for you. Returns the quote.",
  input: z.object({
    id: quoteId,
    version: pinnedVersion.optional(),
    reason: z.string().trim().min(1).max(500).optional().describe("Why, for the timeline"),
  }),
  output: quoteOutput,
  permission: "invoices:send",
  risk: "write",
  async handler(input, ctx) {
    const doc = await loadDocument(ctx.db, "quote", input.id, ctx);
    checkVersion(doc, input.version);
    withdrawQuote(ctx, doc);
    ctx.recordChange({
      object: "quote",
      id: doc.id,
      action: "update",
      before: { state: doc.state },
      after: {
        state: "withdrawn",
        personId: doc.person_id,
        ...(input.reason ? { reason: input.reason } : {}),
      },
    });
    return quoteAfter(ctx, doc.id);
  },
});

export const quoteReviseAs = defineOperation({
  name: "quote.reviseAs",
  description:
    'Revise a sent quote: copy it into a new draft that replaces it ("replaces Q-0041"), to ' +
    "change and send. The sent quote stands until the new one is sent, which withdraws it in the " +
    "same step; if the customer accepted it meanwhile, the new one cannot be sent. Returns the " +
    "new draft.",
  input: z.object({ id: quoteId }),
  output: quoteOutput,
  permission: "invoices:send",
  risk: "write",
  async handler(input, ctx) {
    const doc = await loadDocument(ctx.db, "quote", input.id, ctx);
    if (doc.state !== "sent") {
      throw new ConflictError(
        doc.state === "draft"
          ? "This quote has not been sent: change the draft instead"
          : `This quote is ${doc.state}: only a sent quote is revised`,
        { rule: "quote_state", state: doc.state },
      );
    }
    const lines = await linesOf(ctx.db, "quote", doc.id);
    const id = newId("quote");
    const row: QuoteRow = {
      ...doc,
      id,
      state: "draft",
      number: null,
      number_seq: null,
      bill_to_name: null,
      bill_to_address: null,
      bill_to_tax_number: null,
      bill_to_email: null,
      // A new validity from the day it is sent.
      valid_until: null,
      replaces_quote_id: doc.id,
      // Read back as a list: written as JSON text.
      tax_by_rate: JSON.stringify(jsonColumn(doc.tax_by_rate)),
      acceptance_id: null,
      sent_at: null,
      accepted_at: null,
      declined_at: null,
      decline_reason: null,
      withdrawn_at: null,
      expired_at: null,
      token_hash: null,
      created_at: ctx.now,
      created_by: ctx.user.id,
      updated_at: ctx.now,
      updated_by: ctx.user.id,
      version: 0,
    };
    const copied = lines.map((line) => ({
      ...line,
      id: newId("quoteLine"),
      document_id: id,
      created_at: ctx.now,
    }));
    ctx.write(
      ctx.db.insertInto("core_quote").values(row),
      ...copied.map((line) => insertLine(ctx.db, "quote", line)),
    );
    ctx.recordChange({
      object: "quote",
      id,
      action: "create",
      after: { ...auditSnapshot(row, copied), replaces: doc.id },
    });
    return presentQuote(row, copied);
  },
});

export const quoteExpireDue = defineOperation({
  name: "quote.expireDue",
  description:
    "Platform use only: the sent quotes whose valid-until has passed become expired (the minute " +
    "cron). No input names a quote.",
  input: z.object({}),
  output: z.object({ expired: z.array(z.string()) }),
  permission: "invoices:send",
  risk: "write",
  actors: ["automation"],
  hostStep: true,
  mcp: { expose: false },
  auditSummary: (output) => ({ count: output.expired.length }),
  async handler(_input, ctx) {
    if (ctx.origin.surface !== "system") {
      throw new ForbiddenError("Only the host's own cron expires quotes");
    }
    const due = await quotesDueToExpire(ctx, EXPIRE_MAX);
    for (const quote of due) {
      // Only while still sent: one accepted, declined or withdrawn meanwhile is left as it is.
      ctx.write(
        ctx.db
          .updateTable("core_quote")
          .set({
            state: "expired",
            expired_at: ctx.now,
            updated_at: ctx.now,
            updated_by: ctx.user.id,
            version: quote.version + 1,
          })
          .where("id", "=", quote.id)
          .where("state", "=", "sent"),
      );
      ctx.recordChange({
        object: "quote",
        id: quote.id,
        action: "update",
        before: { state: "sent" },
        after: { state: "expired", personId: quote.person_id },
      });
    }
    return { expired: due.map((q) => q.id) };
  },
});

// --- The customer, by the link -----------------------------------------------------------------

const decidedOutput = z.object({
  quoteId: z.string(),
  number: z.string().nullable(),
  state: z.enum(["accepted", "declined"]),
});

export const quoteAccept = defineOperation({
  name: "quote.accept",
  description:
    "Accept a quote from its link, as its customer: give the quote's id and the link's token, the " +
    "version of the business's quote terms you read, the name you type, and a signature when the " +
    "terms are agreed to by drawing. Recorded for good as the customer's acceptance of the terms, " +
    "with the quote as it was shown; a copy is emailed. A quote that asks for a deposit has its " +
    "deposit invoice issued at once and emailed with its PDF. A quote past its valid-until cannot be accepted.",
  input: z
    .object({
      quoteId,
      token,
      versionId: z.string().min(1).max(64).describe("The quote terms' version you read (agv_…)"),
      typedName: typedNameSchema,
      signature: signatureSchema.optional(),
    })
    .strict(),
  output: decidedOutput.extend({
    acceptanceId: z.string(),
    depositInvoice: z
      .object({ id: z.string(), number: z.string().nullable(), total: z.number() })
      .nullable()
      .describe("The deposit invoice issued with the acceptance, when the quote asks for one"),
  }),
  permission: "records:write",
  risk: "write",
  audiences: ["staff", "customer", "public"],
  actors: ["human"],
  hostInternal: true,
  mcp: { expose: false },
  publicLimit: { tier: "write", addressCounts: "invalid" },
  // The office may be changing the job it is about at that moment (ADR 1850).
  readAgain: true,
  // The token, the name typed and the signature never reach the audit log.
  redact: ["token", "typedName", "signature"],
  auditSummary: (output) => ({
    quoteId: output.quoteId,
    acceptanceId: output.acceptanceId,
    depositInvoiceId: output.depositInvoice?.id ?? null,
  }),
  async handler(input, ctx) {
    refuseStaff(ctx);
    const quote = await openByToken(ctx, input.quoteId, input.token);
    const lines = await linesOf(ctx.db, "quote", quote.id);
    const accepted = await acceptQuote(ctx, quote, lines, {
      versionId: input.versionId,
      typedName: input.typedName,
      signature: input.signature,
    });
    return ctx.afterCommit(async () => {
      const invoice = accepted.depositInvoiceId
        ? await ctx.db
            .selectFrom("core_invoice")
            .select(["id", "number", "total"])
            .where("id", "=", accepted.depositInvoiceId)
            .executeTakeFirst()
        : undefined;
      // Step 7 (ADR 1630): the deposit invoice's email, the host's own, once the batch is in.
      if (invoice) {
        const email = await emailDocument(
          { db: ctx.db, integrations: ctx.integrations },
          "invoice",
          invoice.id,
          { key: `invoice-send:${invoice.id}:deposit` },
        );
        if (email.status !== "not_sent") {
          await markInvoiceSent(
            ctx.db,
            { id: invoice.id, total: invoice.total, currency: quote.currency },
            ctx.now,
            null,
          ).catch(() => undefined);
        }
      }
      return {
        quoteId: quote.id,
        number: quote.number,
        state: "accepted" as const,
        acceptanceId: accepted.acceptanceId,
        depositInvoice: invoice
          ? { id: invoice.id, number: invoice.number, total: invoice.total }
          : null,
      };
    });
  },
});

export const quoteDecline = defineOperation({
  name: "quote.decline",
  description:
    "Decline a quote from its link, as its customer, with your reason if you want to give one. " +
    "The business is told. A quote past its valid-until has already lapsed.",
  input: z
    .object({
      quoteId,
      token,
      reason: z.string().trim().min(1).max(1000).optional().describe("Why, for the business"),
    })
    .strict(),
  output: decidedOutput,
  permission: "records:write",
  risk: "write",
  audiences: ["staff", "customer", "public"],
  actors: ["human"],
  hostInternal: true,
  mcp: { expose: false },
  publicLimit: { tier: "write", addressCounts: "invalid" },
  redact: ["token"],
  auditSummary: (output) => ({ quoteId: output.quoteId }),
  async handler(input, ctx) {
    refuseStaff(ctx);
    const quote = await openByToken(ctx, input.quoteId, input.token);
    await declineQuote(ctx, quote, input.reason ?? null);
    return { quoteId: quote.id, number: quote.number, state: "declined" as const };
  },
});

export const quoteOperations = [
  quoteSend,
  quoteWithdraw,
  quoteReviseAs,
  quoteExpireDue,
  quoteAccept,
  quoteDecline,
] as const;

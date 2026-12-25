// Gift cards (stage 155, ADR 2152): what is for sale, buying one, adding its code to someone's
// credit, and staff's list. A code used at a checkout is the order's (order.applyGiftCard).
import type { CoreDatabase } from "@composable-os/db";
import type { Kysely } from "kysely";
import { z } from "zod";
import { normaliseCustomerEmail } from "../customers/accounts.ts";
import { ConflictError, NotFoundError, ValidationError } from "../errors.ts";
import { defineOperation } from "../operation.ts";
import { hashOrderToken, newOrderToken, resolveBuyer } from "../orders/guests.ts";
import {
  loadGiftCardAmounts,
  loadGiftCardYears,
  loadOrderCurrency,
  noOrderCurrency,
} from "../orders/settings.ts";
import { placedAs } from "../principals.ts";
import { jsonList } from "../records/common.ts";
import { loadGeneralSettings } from "../settings.ts";
import { lastDayOf } from "../stored-value/expiry.ts";
import {
  addCardToCredit,
  buyGiftCard,
  GIFT_CARD_MAX_DAYS_AHEAD,
  loadCard,
  refundAsked,
} from "../stored-value/gift-cards.ts";
import { isLiveDependant, linkGuardStatement } from "../visibility/guardians.ts";

const name = z.string().trim().min(1).max(100);

const code = z
  .string()
  .trim()
  .min(1)
  .max(60)
  .describe("The code from the gift card's email. Capitals, spaces and dashes don't matter.");

export const giftCardForSale = defineOperation({
  name: "giftCard.forSale",
  description:
    "Whether gift cards are sold here, and for what amounts (in the currency's minor unit), and " +
    "how many years one lasts. No amounts: they are not sold. Read-only.",
  input: z.object({}),
  output: z.object({
    currency: z.string().nullable(),
    amounts: z.array(z.number()),
    years: z.number(),
    maxDaysAhead: z.number().describe("How many days ahead one may be sent"),
  }),
  permission: "records:read",
  risk: "read",
  audiences: ["staff", "customer", "public"],
  hostInternal: true,
  mcp: { idempotent: true },
  async handler(_input, ctx) {
    const currency = await loadOrderCurrency(ctx.db);
    return {
      currency,
      amounts: currency ? await loadGiftCardAmounts(ctx.db) : [],
      years: await loadGiftCardYears(ctx.db),
      maxDaysAhead: GIFT_CARD_MAX_DAYS_AHEAD,
    };
  },
});

export const giftCardBuy = defineOperation({
  name: "giftCard.buy",
  description:
    "Start an order for a gift card: one of the amounts sold here, who it is for, their email " +
    "address, an optional message, and the day it is sent (today when left out). Pay for it with " +
    "order.checkout; the card is emailed to them on its day once it is paid. A discount never " +
    "applies, and credit cannot pay for one. A guest gives their own email address and gets a " +
    "token, shown once; staff give the buyer's. Returns the order's id and total.",
  input: z.object({
    amount: z.number().int().positive().describe("One of giftCard.forSale's amounts"),
    toName: name.describe("Who it is for"),
    toEmail: z.string().trim().min(3).max(320).describe("Where it is sent"),
    fromName: name.describe("Who it is from, as the email says it"),
    message: z.string().trim().max(500).optional().describe("A message for them"),
    sendOn: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "A date is YYYY-MM-DD")
      .optional()
      .describe("The day it is sent, in the business's time zone. Left out: today"),
    email: z
      .string()
      .trim()
      .max(320)
      .optional()
      .describe("The buyer's address: for a guest or staff; a signed-in customer passes none"),
  }),
  output: z.object({
    orderId: z.string(),
    total: z.number(),
    currency: z.string(),
    sendOn: z.string(),
    token: z.string().nullable().describe("A guest's key to the order. Null for everyone else"),
  }),
  permission: "records:write",
  risk: "write",
  audiences: ["staff", "customer", "public"],
  publicLimit: { tier: "write", perCaller: {}, group: "order.start" },
  hostInternal: true,
  mcp: { expose: false },
  // Who it is for and what is said to them is theirs: never in the audit log.
  auditRedact: ["toName", "toEmail", "fromName", "message", "email"],
  auditSummary: (output) => ({ orderId: output.orderId, total: output.total }),
  async handler(input, ctx) {
    const currency = await loadOrderCurrency(ctx.db);
    if (!currency) throw noOrderCurrency();
    const toEmail = normaliseCustomerEmail(input.toEmail);
    if (!toEmail) {
      throw new ValidationError("That email address doesn't look right. Check it.", {
        field: "toEmail",
      });
    }
    const caller = ctx.principal;
    let personId: string | null;
    let email: string;
    let token: string | null = null;
    if (caller.kind === "customer") {
      if (input.email !== undefined) {
        throw new ValidationError("You are signed in: the order uses your account's address", {
          field: "email",
        });
      }
      const account = await ctx.db
        .selectFrom("core_customer")
        .select("email")
        .where("id", "=", caller.customerId)
        .executeTakeFirst();
      if (!account) throw new NotFoundError("customer", caller.customerId);
      personId = caller.personId;
      email = account.email;
    } else {
      if (!input.email) {
        throw new ValidationError("An order needs the buyer's email address", { field: "email" });
      }
      const buyer = await resolveBuyer(ctx, input.email);
      personId = buyer.personId;
      email = buyer.email;
      if (caller.kind === "public") token = newOrderToken();
    }
    const started = await buyGiftCard(
      ctx,
      {
        amount: input.amount,
        toName: input.toName,
        toEmail,
        fromName: input.fromName,
        ...(input.message ? { message: input.message } : {}),
        ...(input.sendOn ? { sendOn: input.sendOn } : {}),
      },
      {
        personId,
        email,
        placedAs: placedAs(caller),
        accessHash: token ? await hashOrderToken(token) : null,
        currency,
      },
    );
    return {
      orderId: started.row.id,
      total: started.row.total,
      currency,
      sendOn: started.sendOn,
      token,
    };
  },
});

export const giftCardAdd = defineOperation({
  name: "giftCard.add",
  description:
    "Add what is left on a gift card to someone's credit, by its code: a signed-in customer's " +
    "own, or a child's they act for (forPersonId); staff name the person. A card is added once. " +
    "It keeps the date it had to run out. A code that doesn't work has one answer, rule " +
    "gift_code_not_valid, whatever the reason. Returns what was added.",
  input: z.object({
    code,
    forPersonId: z
      .string()
      .min(1)
      .max(64)
      .optional()
      .describe("Staff: whose credit. A customer: a child they act for"),
  }),
  output: z.object({ amount: z.number(), currency: z.string() }),
  permission: "records:write",
  risk: "write",
  audiences: ["staff", "customer"],
  publicLimit: { tier: "write", perCaller: {}, group: "giftcode", guesses: "code" },
  hostInternal: true,
  actors: ["human"],
  mcp: { expose: false },
  auditRedact: ["code"],
  auditSummary: (output) => ({ amount: output.amount }),
  async handler(input, ctx) {
    const caller = ctx.principal;
    let personId: string;
    if (caller.kind === "customer") {
      personId = input.forPersonId ?? caller.personId;
      if (personId !== caller.personId) {
        if (!(await isLiveDependant(ctx.db, caller.personId, personId))) {
          throw new NotFoundError("person", personId);
        }
        ctx.write(linkGuardStatement(caller.personId, personId));
      }
    } else {
      if (!input.forPersonId) {
        throw new ValidationError("Say whose credit it is added to", { field: "forPersonId" });
      }
      personId = input.forPersonId;
      await ctx.records.get("person", personId);
    }
    const added = await addCardToCredit(ctx, input.code, personId);
    return { amount: added.amount, currency: added.currency };
  },
});

const listed = z.object({
  id: z.string(),
  orderId: z.string(),
  amount: z.number(),
  left: z.number().describe("What is still on the card; nothing once it is added to credit"),
  currency: z.string(),
  toName: z.string().nullable(),
  toEmail: z.string().nullable(),
  fromName: z.string().nullable(),
  sendOn: z.string(),
  sentAt: z.string().nullable(),
  state: z.enum(["unpaid", "live", "void"]),
  mail: z.enum(["none", "queued", "sending", "sent", "failed", "cancelled"]),
  useBy: z.string().nullable().describe("The last day it can be used (YYYY-MM-DD)"),
  createdAt: z.string(),
});

export const giftCardList = defineOperation({
  name: "giftCard.list",
  description:
    "The gift cards people have bought, newest first: who each is for, the day it is sent, " +
    "whether its email went, and what is left on it. Never its code: only the email has it. " +
    "Pass orderId for one order's. Read-only.",
  input: z.object({
    orderId: z.string().min(1).max(64).optional(),
    cursor: z.string().max(100).optional().describe("nextCursor from the page before"),
    limit: z.number().int().min(1).max(100).default(50),
  }),
  output: z.object({ items: z.array(listed), nextCursor: z.string().nullable() }),
  permission: "records:read",
  risk: "read",
  mcp: { idempotent: true },
  async handler(input, ctx) {
    let query = ctx.db
      .selectFrom("core_gift_card as g")
      .innerJoin("core_stored_value as s", "s.id", "g.id")
      .selectAll("g")
      .select(["s.currency", "s.balance"])
      .orderBy("g.id", "desc")
      .limit(input.limit + 1);
    if (input.orderId) query = query.where("g.order_id", "=", input.orderId);
    // An order nobody paid for made no card.
    else query = query.where("g.state", "!=", "unpaid").where("g.mail", "!=", "none");
    if (input.cursor) query = query.where("g.id", "<", input.cursor);
    const rows = await query.execute();
    const page = rows.slice(0, input.limit);
    const lots = page.length
      ? await ctx.db
          .selectFrom("core_stored_value_lot")
          .select("stored_value_id")
          .select((eb) => eb.fn.max("expires_at").as("expires_at"))
          .where("stored_value_id", "in", jsonList(page.map((r) => r.id)))
          .groupBy("stored_value_id")
          .execute()
      : [];
    const ends = new Map(lots.map((l) => [l.stored_value_id, l.expires_at]));
    const { timezone } = await loadGeneralSettings(ctx.db);
    const useByOf = (id: string) => {
      const end = ends.get(id);
      return end ? lastDayOf(end, timezone) : null;
    };
    return {
      items: page.map((r) => ({
        id: r.id,
        orderId: r.order_id,
        amount: r.amount,
        left: r.balance,
        currency: r.currency,
        toName: r.to_name,
        toEmail: r.to_email,
        fromName: r.from_name,
        sendOn: r.send_on,
        sentAt: r.sent_at,
        state: r.state,
        mail: r.mail,
        useBy: useByOf(r.id),
        createdAt: r.created_at,
      })),
      nextCursor: rows.length > input.limit ? (page.at(-1)?.id ?? null) : null,
    };
  },
});

/** Whether a card would be sent to another address than the one it has. */
async function sendsElsewhere(
  db: Kysely<CoreDatabase>,
  input: { id: string; toEmail?: string | undefined },
): Promise<boolean> {
  if (input.toEmail === undefined) return false;
  const card = await db
    .selectFrom("core_gift_card")
    .select("to_email")
    .where("id", "=", input.id)
    .executeTakeFirst();
  return !!card && normaliseCustomerEmail(input.toEmail) !== card.to_email;
}

export const giftCardResend = defineOperation({
  name: "giftCard.resend",
  description:
    "Send a gift card's email again, to the same address or a corrected one: a new code is made " +
    "and the ones before stop working. Refused once nothing is left on the card. A person only. " +
    "It goes within a minute, whatever day it was to be sent. Another address waits in the " +
    "Approvals inbox for an admin, unless an admin asks: whoever gets the email can spend the card.",
  input: z.object({
    id: z.string().min(1).max(64),
    toEmail: z.string().trim().min(3).max(320).optional().describe("A corrected address"),
  }),
  output: z.object({
    id: z.string(),
    toEmail: z.string(),
    newAddress: z.boolean().describe("Whether it went to another address than before"),
  }),
  permission: "orders:discount",
  risk: "write",
  actors: ["human"],
  mcp: { expose: false },
  // Whether it went somewhere else is kept; where is not (the approval holds it, until erased).
  auditRedact: ["toEmail"],
  auditSummary: (output) => ({ id: output.id, newAddress: output.newAddress }),
  reviewWhen: async (input, db, caller) => {
    if (!(await sendsElsewhere(db, input))) return false;
    const user = await db
      .selectFrom("core_user")
      .select("role")
      .where("id", "=", caller.userId)
      .executeTakeFirst();
    return user?.role !== "admin";
  },
  async handler(input, ctx) {
    const card = await loadCard(ctx.db, input.id);
    const row = await ctx.db
      .selectFrom("core_stored_value")
      .select("balance")
      .where("id", "=", card.id)
      .executeTakeFirst();
    if (card.state !== "live" || !row?.balance) {
      throw new ConflictError("Nothing is left on this gift card, so there is nothing to send", {
        rule: "gift_card_used",
      });
    }
    const toEmail = input.toEmail ? normaliseCustomerEmail(input.toEmail) : card.to_email;
    if (!toEmail) {
      throw new ValidationError("Give the address to send it to", { field: "toEmail" });
    }
    const newAddress = toEmail !== card.to_email;
    // The pipeline asked on an earlier read: the address may have changed since.
    if (newAddress && !ctx.approval && !ctx.simulation && ctx.user.role !== "admin") {
      throw new ConflictError("Its address changed a moment ago. Look again.", {
        rule: "gift_card_address",
      });
    }
    if (await refundAsked(ctx.db, card.order_id, ctx.now)) {
      throw new ConflictError(
        "Its refund is waiting for approval. Turn the refund down first, then send it again.",
        { rule: "gift_card_refunding" },
      );
    }
    if (card.mail === "sending") {
      throw new ConflictError("It is being sent now. Look again in a few minutes.", {
        rule: "gift_card_sending",
      });
    }
    ctx.write(
      ctx.db
        .updateTable("core_gift_card_code")
        .set({ stopped_at: ctx.now })
        .where("gift_card_id", "=", card.id)
        .where("stopped_at", "is", null),
      ctx.db
        .updateTable("core_gift_card")
        .set({
          to_email: toEmail,
          mail: "queued",
          mail_key: `gift-card:${card.id}:s${Date.parse(ctx.now)}`,
          mail_attempts: 0,
          mail_next_at: ctx.now,
          mail_error: null,
          updated_at: ctx.now,
        })
        .where("id", "=", card.id),
    );
    return { id: card.id, toEmail, newAddress };
  },
});

export const giftCardOperations = [
  giftCardForSale,
  giftCardBuy,
  giftCardAdd,
  giftCardList,
  giftCardResend,
] as const;

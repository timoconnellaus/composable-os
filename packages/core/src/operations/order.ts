// order.* operations (stage 25, ADRs 0427 and 0428).
//
// Who may call what:
//   order.start            staff, customers and the public   starts an order, priced by the host
//   order.get              staff and customers               an order through the visibility seam
//   order.list             staff                             a page of orders, filtered and sorted
//   order.view             anyone, with the order's token    a guest's way back to one order
//   order.cancel           staff; a customer, their own unpaid order
//   order.extendBalanceDue staff                             a part-paid order's due date
//   order.setPerson        staff                             after merging people with one address
//   order.overdue          staff                             balances past their due date
//   order.checkout         staff, customers and the public   the provider's page to pay on
//   order.paidLate         staff                             late payments awaiting a decision
//   order.honourLate       staff (a person, orders:refund)   keep a late payment
//   order.refund           staff (orders:refund)             ask for a refund; a person approves
//   order.payments         staff                             checkouts, payments and refunds
//   order.adjust           staff (orders:discount)           money off a pending order, with a reason;
//                                                            over the limit, or from an AI, a human
//                                                            admin approves (ADR 0691)
//   order.unadjust         staff (orders:discount)           take that money off again
//   order.recordPayment    staff (a person, orders:payments) a payment taken another way (ADR 0694)
//   order.reversePayment   staff (a person, orders:payments) undo one entered in error
//   order.recordRefund     staff (a person, orders:refund)   money paid back on a recorded payment
//   order.startHeld        a pack's tool: staff, customers, the public   a record made with its order
//   order.applyCode        staff, customers (own order), the public (token)  a promo code on a pending
//   order.removeCode       order before its payment page opens (ADR 0693); the host decides what
//                          it takes off, the better of it and any member's price
//   order.applyPaymentEvent, order.expireDue, order.upfrontSweep, order.refundDue the host's own (actor automation)
//   order.settings.*       staff; changed by a human admin only
//
// No operation here takes a price or a total. Two functions make an order paid, and neither is an
// operation: `applyVerifiedPayment` (the provider's payment the gatekeeper verified) and
// `applyOtherPayment` (orders/payments.ts, ADR 0694), which only order.recordPayment calls here: a
// person with `orders:payments` saying they received an amount, never more than is owed. The other
// amount a caller names is a staff discount's (order.adjust): money off, given by a person with
// `orders:discount` and a reason, within a limit only a human admin sets.
//
// order.start, order.view, order.cancel and order.checkout are `hostInternal` (ADR 0428): the host itself starts
// and changes the order for a caller outside the org, so they keep the database. They touch only
// the order they made or the one the caller proved is theirs (their own Person through the seam,
// or the order's token), and answer only with what a customer may read of an order.

import type { CoreDatabase } from "@composable-os/db";
import { ADULT_RULES_PASSED, AGE_RULES, anywaySchema, NEEDS_RULE } from "@composable-os/sdk";
import type { Kysely } from "kysely";
import { z } from "zod";
import { paperCopyAddress } from "../agreements/copy.ts";
import { isMinor, personFacts } from "../agreements/due.ts";
import { enforcePurchase, guestAcceptancesSchema, pointsOfObjects } from "../agreements/enforce.ts";
import { sameEmailPeople } from "../customers/accounts.ts";
import { CODE_MAX_LENGTH, type Deal } from "../discounts/deal.ts";
import { giftsFollowPerson } from "../discounts/uses.ts";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "../errors.ts";
import { heldBy, wouldHold } from "../family/held-by.ts";
import { getObject, listObjects } from "../fields/index.ts";
import { ORDER_STATES } from "../fields/order.ts";
import type { ObjectDefinition, StockDefinition } from "../fields/types.ts";
import { filterSchema } from "../filter.ts";
import { LIST_MAX_LIMIT, sortSchema } from "../list.ts";
import { joiningHome, requireOpen, requireQuotable } from "../locations/home-move.ts";
import { defineOperation, type HandlerContext } from "../operation.ts";
import { openCheckout } from "../orders/checkout.ts";
import { changeOrderCode } from "../orders/codes.ts";
import { applyPaymentEvent } from "../orders/events.ts";
import { takeFree } from "../orders/free.ts";
import { deliveryRequestSchema } from "../orders/goods.ts";
import { grantsFollowPerson } from "../orders/grants.ts";
import {
  hashOrderToken,
  newOrderToken,
  ORDER_TOKEN,
  orderForToken,
  resolveBuyer,
} from "../orders/guests.ts";
import {
  assertPaysInApp,
  assertUsedInPerson,
  chargeInApp,
  IN_APP_STATES,
  inAppOffer,
  inAppState,
  letGo,
  payInApp,
} from "../orders/in-app.ts";
import { EXPIRE_BATCH, expireDueOrders, honourLatePayment, paidLate } from "../orders/late.ts";
import {
  movesFollowPerson,
  priceInApp,
  releaseUnsettledGuest,
  startHeld,
} from "../orders/moves.ts";
import {
  changeOrder,
  chargeFor,
  chargeOptions,
  createOrder,
  loadOrderRow,
  mayCostNothing,
  ORDER_MAX_LINES,
  ORDER_MAX_QUANTITY,
  type OrderRow,
  OVERDUE_LIMIT,
  overdueOrders,
  owedOn,
  type PricedLine,
  priceOrder,
  refuseInvoiceOrder,
  requireState,
} from "../orders/orders.ts";
import {
  applyOtherPayment,
  payWithCredit,
  RECORDED_KINDS,
  reverseOtherPayment,
} from "../orders/payments.ts";
import { PEOPLE_RULE, withPeople } from "../orders/people.ts";
import { requestDueRefund } from "../orders/refund-due.ts";
import {
  recordRefund,
  refundAsCredit,
  refundablePayments,
  requestRefund,
} from "../orders/refunds.ts";
import {
  CREDIT_LIMIT_SETTING,
  CREDIT_MONTHS_SETTING,
  creditLimitSchema,
  creditMonthsSchema,
  currencySchema,
  discountLimitSchema,
  GIFT_CARD_AMOUNTS_SETTING,
  GIFT_CARD_YEARS_SETTING,
  giftCardAmountsSchema,
  giftCardYearsSchema,
  loadCreditLimit,
  loadCreditMonths,
  loadDiscountLimit,
  loadGiftCardAmounts,
  loadGiftCardYears,
  loadMinCharge,
  loadMinPartPayment,
  loadOrderCurrency,
  loadOrderExpiryMinutes,
  loadOrderTax,
  loadOrderTaxCodes,
  loadPaysInApp,
  loadRecordedPaymentNotice,
  loadReturnOrigins,
  minChargeSchema,
  minPartPaymentSchema,
  noOrderCurrency,
  ORDER_CURRENCY_SETTING,
  ORDER_DISCOUNT_LIMIT_SETTING,
  ORDER_EXPIRY_SETTING,
  ORDER_IN_APP_SETTING,
  ORDER_MIN_CHARGE_SETTING,
  ORDER_MIN_PART_SETTING,
  ORDER_RECORDED_NOTICE_SETTING,
  ORDER_RETURN_ORIGINS_SETTING,
  ORDER_TAX_CODES_SETTING,
  ORDER_TAX_SETTING,
  orderExpiryMinutesSchema,
  recordedPaymentNoticeSchema,
  returnOriginsSchema,
  taxCodesSchema,
} from "../orders/settings.ts";
import {
  type AdjustmentRow,
  giveStaffDiscount,
  liveAdjustments,
  type Repriced,
  removeAdjustment,
  staffDiscountWithinLimit,
} from "../orders/staff-discounts.ts";
import { taxCodeOf } from "../orders/tax.ts";
import { endUpfront } from "../orders/upfront.ts";
import { HELD_RULE } from "../person-stops/enforce.ts";
import { holdsPermission, placedAs } from "../principals.ts";
import { letPast } from "../records/anyway.ts";
import { callerMover } from "../records/lifecycle.ts";
import { callerOf } from "../records/transitions.ts";
import { readStockNumbersOf } from "../stock/index.ts";
import { giftCardsInUse, holdCard, takeCardsOff } from "../stored-value/gift-cards.ts";
import { drawn, heldFor, take } from "../stored-value/ledger.ts";
import { creditFor, creditOn, creditRefused, planCredit } from "../stored-value/pay.ts";
import { MAX_JOINING_FEES } from "../subscriptions/fees.ts";
import { visibleSource } from "../visibility/index.ts";
import type { VisibleRecord } from "../visibility/records.ts";
import { outsideStockView, stockStatus } from "../visibility/stock.ts";
import { WHO_RULES } from "../who-can/enforce.ts";
import { ownOrDependant } from "./ages.ts";

/** A post delivery's address, as its buyer and staff read it. */
const deliveryAddressOutput = z.object({
  name: z.string(),
  line1: z.string(),
  line2: z.string().nullable(),
  city: z.string().nullable(),
  region: z.string().nullable(),
  postcode: z.string().nullable(),
  country: z.string(),
});

const orderId = z.string().min(1).max(64).describe("Order id (ord_…)");

/** A promo code a buyer typed (ADR 0693): a word, never an amount. */
export const codeSchema = z
  .string()
  .trim()
  .min(1)
  .max(CODE_MAX_LENGTH)
  .describe(
    "A promo code the buyer typed. The host decides what it takes off, from the discount it " +
      "names: the better for the buyer of it and any membership's price applies. One answer for a " +
      "code that does not apply, whatever the reason.",
  );

/** The one deal on an order (ADR 0693), as its buyer reads it. */
export const dealSchema = z
  .object({
    kind: z
      .enum(["code", "automatic"])
      .describe("code: a promo code; automatic: e.g. a membership's price"),
    title: z.string().describe("The discount's name"),
    amount: z.number().describe("What it takes off the order, in the currency's minor unit"),
  })
  .nullable()
  .describe("The order's one deal: a promo code or a price that applied by itself; null: none");

const toDeal = (deal: Deal | null): z.infer<typeof dealSchema> =>
  deal ? { kind: deal.kind, title: deal.title, amount: deal.amount } : null;

const codeAppliedSchema = z
  .boolean()
  .nullable()
  .describe(
    "Whether the code given is the deal: false when a better one applied instead (a membership's " +
      "price); null when no code was given",
  );
const when = z.string().nullable();

const lineSchema = z.object({
  id: z.string(),
  position: z.number(),
  /** The object and id of the record bought. */
  object: z.string(),
  recordId: z.string(),
  title: z.string(),
  quantity: z.number(),
  unitPrice: z.number(),
  total: z.number(),
  taxAmount: z
    .number()
    .describe("The tax inside this line's payments, as the payment provider calculated it"),
  discount: z
    .number()
    .describe("The line's share of the order's discounts: it costs total less this"),
});

/** Money off an order, as staff read it (ADR 0690). */
const adjustmentSchema = z.object({
  id: z.string(),
  lineId: z.string().nullable().describe("The line it is on; null: spread over the order"),
  kind: z.enum(["code", "automatic", "staff", "referral"]),
  amount: z.number().describe("What it took off, in the currency's minor unit"),
  percent: z.number().nullable().describe("The percentage asked for, when it was one"),
  reason: z.string().nullable(),
  givenBy: z.string().nullable().describe("The staff account that gave it"),
  approval: z.string().nullable().describe("The approval it waited in, when it did"),
  createdAt: z.string(),
});

/**
 * An order as its buyer may read it. Amounts are integers in the currency's minor unit (cents).
 * `personId`, `email` and `placedAs` are there for staff only.
 */
export const orderSchema = z.object({
  id: z.string(),
  state: z.enum(ORDER_STATES),
  currency: z.string(),
  total: z.number(),
  paid: z.number(),
  balance: z.number(),
  refunded: z.number().describe("What has gone back to the buyer, confirmed by the provider"),
  pay: z.enum(["full", "deposit"]),
  deposit: z.number().nullable(),
  balanceDueAt: when,
  expiresAt: when,
  paidAt: when,
  createdAt: z.string(),
  taxAmount: z
    .number()
    .describe(
      "The tax inside what has been paid, as the payment provider calculated it. Prices include " +
        "it, so it does not add to the total. Zero when tax is off or none was charged.",
    ),
  taxRefunded: z.number().describe("The tax the provider said went back with refunds"),
  taxCountry: z.string().nullable().describe("The country the latest taxed payment was for"),
  discount: z
    .number()
    .describe("Money taken off the order (its discounts), already out of the total"),
  lines: z.array(lineSchema),
  adjustments: z
    .array(adjustmentSchema)
    .optional()
    .describe("Staff only: the discounts on the order, in the order they were given"),
  giftCard: z
    .number()
    .optional()
    .describe("order.view and the gift card operations: what gift cards on it pay, not yet taken"),
  personId: z.string().nullable().optional(),
  email: z.string().nullable().optional(),
  placedAs: z.enum(["customer", "public", "staff"]).optional(),
});
export type Order = z.infer<typeof orderSchema>;

const isStaff = (ctx: HandlerContext) => ctx.principal.kind === "staff";

/** What the gift cards on an order hold for it (ADR 2152): taken when it is paid. */
const giftCardOn = async (ctx: HandlerContext, id: string) => (await creditOn(ctx.db, id)).giftCard;

/** The order from its table row, as its buyer may read it (and, for staff, whose it is). */
function fromRow(row: OrderRow, lines: readonly Order["lines"][number][], staff: boolean): Order {
  return {
    id: row.id,
    state: row.state,
    currency: row.currency,
    total: row.total,
    paid: row.paid,
    balance: owedOn(row),
    refunded: row.refunded,
    pay: row.pay,
    deposit: row.deposit,
    balanceDueAt: row.balance_due_at,
    expiresAt: row.expires_at,
    paidAt: row.paid_at,
    createdAt: row.created_at,
    taxAmount: row.tax_amount,
    taxRefunded: row.tax_refunded,
    taxCountry: row.tax_country,
    discount: row.discount,
    lines: [...lines],
    ...(staff ? { personId: row.person_id, email: row.email, placedAs: row.placed_as } : {}),
  };
}

const toLine = (line: PricedLine): Order["lines"][number] => ({
  id: line.id,
  position: line.position,
  object: line.object,
  recordId: line.recordId,
  title: line.title,
  quantity: line.quantity,
  unitPrice: line.unitPrice,
  total: line.total,
  taxAmount: 0,
  discount: line.discount,
});

/** The lines of an order the host has already established the caller may see. */
async function linesOf(ctx: HandlerContext, id: string): Promise<Order["lines"]> {
  const rows = await ctx.db
    .selectFrom("core_order_line")
    .selectAll()
    .where("order_id", "=", id)
    .orderBy("position")
    .execute();
  return rows.map((row) => ({
    id: row.id,
    position: row.position,
    object: row.object_type,
    recordId: row.record_id,
    title: row.title,
    quantity: row.quantity,
    unitPrice: row.unit_price,
    total: row.line_total,
    taxAmount: row.tax_amount,
    discount: row.line_discount,
  }));
}

const toAdjustment = (row: AdjustmentRow): z.infer<typeof adjustmentSchema> => ({
  id: row.id,
  lineId: row.line_id,
  // The invoice's host kinds are left out before this (throughSeam).
  kind: row.kind as z.infer<typeof adjustmentSchema>["kind"],
  amount: row.amount,
  percent: row.percent,
  reason: row.reason,
  givenBy: row.given_by,
  approval: row.approval,
  createdAt: row.created_at,
});

const text = (value: unknown) => (value == null ? null : String(value));

/** An order record the seam returned, without its lines. */
function fromRecord(record: VisibleRecord, staff: boolean): Omit<Order, "lines"> {
  const v = record.values;
  return orderSchema.omit({ lines: true }).parse({
    id: record.id,
    state: v.state,
    currency: v.currency,
    total: v.total,
    paid: v.paid,
    balance: v.balance,
    refunded: v.refunded ?? 0,
    pay: v.pay,
    deposit: v.deposit ?? null,
    balanceDueAt: text(v.balanceDueAt),
    expiresAt: text(v.expiresAt),
    paidAt: text(v.paidAt),
    createdAt: String(v.createdAt),
    taxAmount: v.taxAmount ?? 0,
    taxRefunded: v.taxRefunded ?? 0,
    taxCountry: text(v.taxCountry),
    discount: v.discount ?? 0,
    ...(staff ? { personId: text(v.personId), email: text(v.email), placedAs: v.placedAs } : {}),
  });
}

/** An order read through the seam: only what the caller's scope returned is in `values`. */
async function throughSeam(ctx: HandlerContext, id: string): Promise<Order> {
  const record: VisibleRecord = await ctx.records.get("order", id);
  const page = await ctx.records.list("orderLine", {
    filter: { field: "orderId", op: "eq", value: id },
    sort: { field: "position", direction: "asc" },
    limit: ORDER_MAX_LINES,
  });
  const v = record.values;
  const staff = isStaff(ctx);
  return orderSchema.parse({
    id: record.id,
    state: v.state,
    currency: v.currency,
    total: v.total,
    paid: v.paid,
    balance: v.balance,
    refunded: v.refunded ?? 0,
    pay: v.pay,
    deposit: v.deposit ?? null,
    balanceDueAt: text(v.balanceDueAt),
    expiresAt: text(v.expiresAt),
    paidAt: text(v.paidAt),
    createdAt: String(v.createdAt),
    taxAmount: v.taxAmount ?? 0,
    taxRefunded: v.taxRefunded ?? 0,
    taxCountry: text(v.taxCountry),
    discount: v.discount ?? 0,
    lines: page.items.map((line) => ({
      id: line.id,
      position: line.values.position,
      object: line.values.object,
      recordId: line.values.recordId,
      title: line.values.title,
      quantity: line.values.quantity,
      unitPrice: line.values.unitPrice,
      total: line.values.total,
      taxAmount: line.values.taxAmount ?? 0,
      discount: line.values.discount ?? 0,
    })),
    // A final invoice's "less deposit paid" (`prepaid`, ADR 0731; step 6 writes it) is not in this
    // operation's contract yet: step 6 adds the kind here when it writes one.
    ...(staff
      ? {
          adjustments: (await liveAdjustments(ctx.db, id))
            .filter((a) => a.kind !== "prepaid")
            .map(toAdjustment),
        }
      : {}),
    ...(staff ? { personId: text(v.personId), email: text(v.email), placedAs: v.placedAs } : {}),
  });
}

// --- Starting an order -------------------------------------------------------------------------

export const orderStartInput = z.object({
  lines: z
    .array(
      z.object({
        object: z.string().min(1).max(80).describe("The object of the record to buy"),
        id: z.string().min(1).max(64).describe("The record to buy"),
        quantity: z.number().int().min(1).max(ORDER_MAX_QUANTITY).default(1),
        priceId: z
          .string()
          .min(1)
          .max(64)
          .optional()
          .describe(
            "A plan's price that is paid once, upfront: the plan's record is the line, one of " +
              "it. What a subscription to the plan gives is given from the payment until the " +
              "price's length is over. Any other plan is subscribed to (subscription.start)",
          ),
        amount: z
          .number()
          .int()
          .min(0)
          .optional()
          .describe(
            "What the buyer pays for each, in the minor unit, for a thing sold for what they like " +
              "to pay: at least its least. Refused on anything with a set price",
          ),
        gift: z
          .number()
          .int()
          .min(1)
          .optional()
          .describe(
            "What they give on top to the thing's cause, in the minor unit: a line of its own",
          ),
        people: z
          .array(
            z.object({
              personId: z
                .string()
                .min(1)
                .max(64)
                .optional()
                .describe("A child linked to the buyer. Left out with no name: the buyer"),
              name: z.string().trim().min(1).max(80).optional().describe("A guest's name"),
              email: z
                .string()
                .trim()
                .max(320)
                .optional()
                .describe("The guest's address, which their own link is sent to"),
            }),
          )
          .min(1)
          .max(ORDER_MAX_QUANTITY)
          .optional()
          .describe(
            "Who is coming, for a thing booked by name (an event's ticket): {} is the buyer, " +
              "{ personId } a child of theirs, { name, email? } a guest. One place each, so " +
              "`quantity` is not needed. Left out, the first is the buyer's and the rest are " +
              "guests with no name",
          ),
        firstDay: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .optional()
          .describe(
            "The first day of a pass whose buyer picks it (YYYY-MM-DD): from today, up to as " +
              "many days ahead as the pass allows. Left out: today",
          ),
      }),
    )
    .min(1)
    .max(ORDER_MAX_LINES)
    .describe(
      "What to buy. There is no price here: the host reads it from each record, and a price " +
        "or total sent anyway is ignored.",
    ),
  pay: z
    .enum(["full", "deposit"])
    .default("full")
    .describe(
      "full: pay the whole price now. deposit: pay the deposit now and the balance by its due " +
        "date, when every line offers a deposit.",
    ),
  email: z
    .string()
    .trim()
    .max(320)
    .optional()
    .describe(
      "The buyer's email address. Required when the caller is not a signed-in customer; a " +
        "signed-in customer's order uses their account's address and must not pass one.",
    ),
  personId: z
    .string()
    .min(1)
    .max(64)
    .optional()
    .describe(
      "Staff only: who is buying, by id, in place of `email`. Their receipt goes to the address on " +
        "file, if there is one",
    ),
  soldAt: z
    .string()
    .min(1)
    .max(64)
    .optional()
    .describe(
      "Staff only: the location it is sold at, whose shelf it comes off. Left out, the order's own",
    ),
  forPersonId: z
    .string()
    .min(1)
    .max(64)
    .optional()
    .describe(
      "Who holds what it gives, when not the buyer: a child linked to the signed-in parent " +
        "buying it, or anyone staff name. The buyer pays",
    ),
  agreements: guestAcceptancesSchema.optional(),
  anyway: anywaySchema.optional(),
  code: codeSchema.optional(),
  location: z
    .string()
    .min(1)
    .max(64)
    .optional()
    .describe(
      "The home location of a buyer who is new here: whose prices they pay. Kept as theirs. " +
        "Refused (rule home_location) when it is not the home location they have, which is the " +
        "main one for anybody who already holds something and never chose",
    ),
  delivery: deliveryRequestSchema
    .optional()
    .describe(
      "How the goods get to the buyer, when the order has goods (records sold as goods): one " +
        "delivery option (posted, collected, or taken now in person) and, to post, the address. " +
        "Required with goods, refused without. The host prices it (free over an amount when " +
        "the option says so) and works out from it whether the order is online or in person; " +
        "each goods line must be sold there.",
    ),
  leaveOutFees: z
    .array(z.string().min(1).max(64))
    .max(MAX_JOINING_FEES)
    .optional()
    .describe(
      "Staff only: joining fees of a plan paid once that this person is not charged, by id",
    ),
});

export const orderStart = defineOperation({
  name: "order.start",
  description:
    "Start an order for one or more records that are for sale, as a signed-in customer, a guest " +
    "(with an email address) or staff. The host prices it from the records: a caller never " +
    "sends a price or a total. The order starts pending and is not paid: paying happens on the " +
    "payment provider's page (order.checkout), and only the provider's confirmation marks it " +
    "paid. An unpaid order expires after a few minutes. Nobody buys without the agreements the " +
    "business needs for what is bought: refused with rule agreements_due and the documents " +
    "while any is due (a guest passes their acceptances in `agreements`; a signed-in customer " +
    "agrees first; staff send a link, sign at the desk or record paper). Goods (things posted, " +
    "collected or taken now) need a `delivery`: the host adds it as the last line, priced by " +
    "the host, and refuses goods not sold that way (rule not_sold_here), a post delivery with " +
    "no address or one outside the option's countries, and what is sold out. order.quote gives " +
    "the same prices without starting anything. Money off is the host's: a membership's price " +
    "applies by itself, and `code` is a promo code the buyer typed; the one that takes more off " +
    "applies (rule code_not_valid, one answer whatever the reason, when the code does not). " +
    "Returns the order with its lines and amounts " +
    "in the currency's minor unit; a guest also gets `token`, shown once, which is the only way " +
    "back to the order (order.view).",
  input: orderStartInput,
  output: orderSchema.extend({
    token: z.string().nullable().describe("A guest's key to this order. Null for everyone else."),
    deal: dealSchema,
    codeApplied: codeAppliedSchema,
  }),
  permission: "records:write",
  risk: "write",
  audiences: ["staff", "customer", "public"],
  // Per caller, with order.startHeld: one count for both (ADR 0940). Each start holds stock and
  // places until it expires. A guest names no order yet: counted per address at the flood level.
  publicLimit: { tier: "write", perCaller: {}, group: "order.start", guesses: "code" },
  staffInput: ["anyway", "leaveOutFees", "personId", "soldAt"],
  hostInternal: true,
  mcp: { expose: false },
  // What a visitor typed, drew and answered never reaches the audit log.
  redact: ["agreements", "address"],
  // Nor a code typed (a single-use code is a secret until it is used, ADR 0699): the order's
  // adjustments name the discount and the code's record. Kept for an approver of a waiting call.
  auditRedact: ["code"],
  // Never the token: it is the guest's, and the audit log is read by staff.
  auditSummary: (output) => ({ id: output.id }),
  handler: startOrder,
});

export const orderTakeFree = defineOperation({
  name: "order.takeFree",
  description:
    "From a pack's tool: a signed-in customer takes something that costs nothing and is one for " +
    "each person (a free visit, a free trial), for themselves or a child linked to them. The host " +
    "asks everything buying it would, uses the person's one, and gives it at once. Refused with " +
    "rule not_free when it costs anything, and once_per_person when they have had theirs, with " +
    "the day the next can be from when there is one.",
  input: z.object({
    object: z.string().min(1).max(80).describe("The object of the record to take"),
    id: z.string().min(1).max(64).describe("The record to take"),
    forPersonId: z
      .string()
      .min(1)
      .max(64)
      .optional()
      .describe("A child linked to the signed-in parent, who will hold it"),
    firstDay: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional()
      .describe("The first day, when its buyer picks it"),
    location: z.string().min(1).max(64).optional().describe("The home location of someone new"),
  }),
  output: z.object({ recordId: z.string(), title: z.string() }),
  permission: "records:write",
  risk: "write",
  audiences: ["customer"],
  hostInternal: true,
  toolOnly: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    const caller = ctx.principal;
    if (caller.kind !== "customer") throw new NotFoundError("person", "customer");
    const personId = await heldBy(ctx, caller.personId, input.forPersonId, "forPersonId");
    if (!personId) throw new NotFoundError("person", caller.personId);
    const location = await joiningHome(ctx, personId, input.location);
    return takeFree(
      ctx,
      { object: input.object, id: input.id, firstDay: input.firstDay },
      { personId, payerId: caller.personId, location: location ?? null },
    );
  },
});

/** order.start's work, which starting one in the phone app shares (order.startInApp). */
async function startOrder(input: z.output<typeof orderStartInput>, ctx: HandlerContext) {
  const caller = ctx.principal;
  let personId: string | null;
  let email: string | null;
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
    if (input.personId) {
      if (input.email) {
        throw new ValidationError("Give the buyer or their email address, not both", {
          field: "email",
        });
      }
      const person = await ctx.db
        .selectFrom(visibleSource(ctx, "person"))
        .select("id")
        .where("id", "=", input.personId)
        .executeTakeFirst();
      if (!person) throw new NotFoundError("person", input.personId);
      personId = input.personId;
      email = await paperCopyAddress(ctx.db as Kysely<CoreDatabase>, personId);
    } else {
      if (!input.email) {
        throw new ValidationError("An order needs the buyer's email address", { field: "email" });
      }
      const buyer = await resolveBuyer(ctx, input.email);
      personId = buyer.personId;
      email = buyer.email;
    }
    if (caller.kind === "public") token = newOrderToken();
  }
  const forPersonId = await heldBy(ctx, personId, input.forPersonId, "forPersonId");
  const location = await joiningHome(ctx, forPersonId ?? personId, input.location);
  if (input.soldAt) await requireOpen(ctx, input.soldAt, false);
  const heldPast = letPast(ctx, input.anyway, [HELD_RULE]);
  if (heldPast.length && !input.anyway?.reason) {
    throw new ValidationError("Say why you are booking them anyway", {
      field: "anyway.reason",
      rule: "anyway_reason",
    });
  }
  const started = await createOrder(ctx, {
    lines: input.lines,
    location,
    soldAt: input.soldAt,
    personId,
    email,
    placedAs: placedAs(caller),
    pay: input.pay,
    accessHash: token ? await hashOrderToken(token) : null,
    forPersonId,
    agreements: input.agreements,
    agesPast: letPast(ctx, input.anyway, AGE_RULES),
    whoPast: letPast(ctx, input.anyway, WHO_RULES),
    leaveOutFees: input.leaveOutFees,
    needsPast: letPast(ctx, input.anyway, [NEEDS_RULE]),
    peoplePast: letPast(ctx, input.anyway, [PEOPLE_RULE]),
    heldPast,
    adultPast: letPast(ctx, input.anyway, ADULT_RULES_PASSED),
    delivery: input.delivery,
    code: input.code,
  });
  return {
    ...fromRow(started.row, started.lines.map(toLine), isStaff(ctx)),
    token,
    deal: toDeal(started.deal),
    codeApplied: started.codeApplied,
  };
}

// --- A quote: the host's prices, holding nothing (ADR 0683) ------------------------------------

const availabilitySchema = z
  .object({
    status: z.enum(["in_stock", "low", "sold_out"]),
    available: z
      .number()
      .optional()
      .describe("How many can be bought now: for staff, and for others when the item shows it"),
    onHand: z.number().optional().describe("Staff only"),
    held: z.number().optional().describe("Staff only"),
  })
  .describe("Stock, for a line of something counted on a shelf; null for anything else");

const quoteProblemSchema = z.object({
  rule: z.enum(["delivery_needed", "address_needed", "sold_out", "not_enough", "code_not_valid"]),
  message: z.string(),
  line: z.number().optional().describe("The position of the line it is about"),
});

export const orderQuote = defineOperation({
  name: "order.quote",
  description:
    "Price a basket without starting an order: the host's price of each line, the delivery " +
    "(its postage, nothing when the goods reach the option's free-over amount), the total and " +
    "what is available, exactly as order.start would charge. Holds nothing and writes nothing: " +
    "stock is held only once an order is started. Refuses what order.start refuses (not for " +
    "sale, not sold that way, an address outside the option's countries) and reports, in " +
    "`problems`, what the buyer still has to do (choose a delivery, give an address) and what " +
    "is sold out or short; `ready` is true when none is left. Money off is worked out as " +
    "order.start would: a membership's price by itself, and `code` (the better of the two), without " +
    "holding a use of it; a code that does not apply is reported as code_not_valid. Amounts are " +
    "in the currency's minor unit. Read-only.",
  input: z.object({
    lines: orderStartInput.shape.lines.describe(
      "What is in the basket. There is no price here: the host reads it from each record.",
    ),
    delivery: deliveryRequestSchema
      .optional()
      .describe(
        "The delivery option chosen, and to post, the address (its country decides whether " +
          "the option posts there). Left out, the quote says one is needed when there are goods.",
      ),
    location: z
      .string()
      .min(1)
      .max(64)
      .optional()
      .describe("The home location to price it at; left out, the caller's own, else the main one"),
    code: codeSchema.optional(),
    forPersonId: orderStartInput.shape.forPersonId,
  }),
  output: z.object({
    currency: z.string(),
    channel: z
      .enum(["online", "in_person"])
      .nullable()
      .describe(
        "online (posted or collected) or in_person (taken now); null without goods or delivery",
      ),
    lines: z.array(
      z.object({
        position: z.number(),
        object: z.string(),
        recordId: z.string(),
        title: z.string(),
        quantity: z.number(),
        unitPrice: z.number(),
        total: z.number(),
        discount: z.number().describe("The line's share of the deal: it costs total less this"),
        goods: z.boolean().describe("Goods: posted, collected or taken now"),
        availability: availabilitySchema.nullable(),
      }),
    ),
    delivery: z
      .object({
        object: z.string(),
        recordId: z.string(),
        title: z.string(),
        kind: z.enum(["post", "collect", "here"]),
        price: z.number().describe("The option's own price"),
        freeOver: z.number().nullable().describe("Goods at or above this post free"),
        free: z.boolean(),
        charged: z.number().describe("What the delivery costs on this order: 0 when free"),
      })
      .nullable(),
    goodsTotal: z
      .number()
      .describe(
        "What the goods cost, before the delivery and after the deal (free over counts it)",
      ),
    discount: z.number().describe("What the deal takes off"),
    deal: dealSchema,
    codeApplied: codeAppliedSchema,
    total: z.number().describe("What order.start would charge for this basket"),
    ready: z.boolean().describe("Nothing in `problems`: the order can be started as it is"),
    problems: z.array(quoteProblemSchema),
  }),
  permission: "records:read",
  risk: "read",
  audiences: ["staff", "customer", "public"],
  // A code given counts toward the caller's wrong codes (ADR 0940).
  publicLimit: { tier: "read", guesses: "code" },
  hostInternal: true,
  mcp: { idempotent: true },
  redact: ["address"],
  // A code typed is never kept in the audit log (ADR 0699).
  auditRedact: ["code"],
  async handler(input, ctx) {
    const currency = await loadOrderCurrency(ctx.db);
    if (!currency) {
      throw noOrderCurrency();
    }
    await requireQuotable(ctx, input.location);
    // Whose basket it is, for who a discount is for: a signed-in customer's own Person; staff
    // and guests are nobody proved (order.start, for a Person, may find more).
    const caller = ctx.principal;
    const forPersonId = await wouldHold(
      ctx,
      caller.kind === "customer" ? caller.personId : null,
      input.forPersonId,
      "forPersonId",
    );
    const outcome = await priceOrder(
      ctx.db,
      await withPeople(ctx, input.lines, {
        personId: caller.kind === "customer" ? caller.personId : null,
        holderId: forPersonId,
        email: null,
      }),
      input.delivery,
      currency,
      ctx.now,
      callerOf(ctx),
      "quote",
      {
        location: input.location,
        code: input.code,
        guesses: ctx.guesses,
        dealBuyer:
          caller.kind === "customer"
            ? { personId: caller.personId, holderId: forPersonId, placedAs: "customer" }
            : {
                personId: null,
                holderId: forPersonId,
                placedAs: caller.kind === "staff" ? "staff" : "public",
              },
        forPersonId,
      },
    );
    const deliveryLine = outcome.delivery?.line;
    const things = outcome.lines.filter((line) => line !== deliveryLine && !line.delivery);
    // Stock, read once for every counted line: what an order would hold now. Nothing is held.
    const counted = things.filter((line) => getObject(line.object)?.stock);
    const numbersOf = await readStockNumbersOf(
      ctx.db,
      counted.map((line) => ({ object: line.object, id: line.recordId })),
    );
    const problems: z.infer<typeof quoteProblemSchema>[] = [...outcome.problems];
    const staff = isStaff(ctx);
    // Two things counted as one part (ADR 1930) draw on one number: what the lines so far ask of it.
    const asked = new Map<string, { quantity: number; titles: string[] }>();
    const lines = things.map((line) => {
      const object = getObject(line.object);
      let availability: z.infer<typeof availabilitySchema> | null = null;
      if (object?.stock) {
        const numbers = numbersOf(line.object, line.recordId);
        const { onHand, held, available, counter } = numbers;
        const before = asked.get(counter) ?? { quantity: 0, titles: [] };
        const all = {
          quantity: before.quantity + line.quantity,
          titles: [...before.titles, line.title],
        };
        asked.set(counter, all);
        const withStock = object as ObjectDefinition & { stock: StockDefinition };
        const shown = staff && !numbers.uncounted;
        const view = shown
          ? { status: stockStatus(withStock.stock, available), available, onHand, held }
          : outsideStockView(withStock, line.recordId, available);
        availability = {
          status: view.status,
          ...(view.available !== undefined ? { available: view.available } : {}),
          ...(shown ? { onHand, held } : {}),
        };
        if (available <= 0) {
          problems.push({
            rule: "sold_out",
            message: `${line.title} is sold out`,
            line: line.position,
          });
        } else if (all.quantity > available && view.available !== undefined) {
          // Only a caller who is shown the count is told a quantity is too many: for anyone
          // else each answer would narrow the count down (ADR 0683). order.start still
          // refuses at the database.
          problems.push({
            rule: "not_enough",
            message:
              all.titles.length > 1
                ? `Only ${available} left between ${all.titles.join(" and ")}`
                : `Only ${available} of ${line.title} left`,
            line: line.position,
          });
        }
      }
      return {
        position: line.position,
        object: line.object,
        recordId: line.recordId,
        title: line.title,
        quantity: line.quantity,
        unitPrice: line.unitPrice,
        total: line.total,
        discount: line.discount,
        goods: Boolean(line.goods),
        availability,
      };
    });
    // The same seam as order.start: the deal is already off (ADR 0693).
    const adjusted = outcome.adjusted;
    const delivery = outcome.delivery;
    return {
      currency,
      channel: outcome.channel,
      lines,
      delivery: delivery
        ? {
            object: delivery.line.object,
            recordId: delivery.line.recordId,
            title: delivery.line.title,
            kind: delivery.kind,
            price: delivery.price,
            freeOver: delivery.freeOver,
            free: delivery.free,
            charged: delivery.line.total,
          }
        : null,
      goodsTotal: outcome.goodsTotal,
      discount: adjusted.discount,
      deal: toDeal(outcome.deal),
      codeApplied: outcome.code.given && outcome.code.valid ? outcome.code.applied : null,
      total: adjusted.total,
      ready: problems.length === 0 && (adjusted.total > 0 || mayCostNothing(outcome.lines)),
      problems,
    };
  },
});

// --- An order's delivery and its address (ADR 0682) --------------------------------------------

export const orderDeliveryGet = defineOperation({
  name: "order.delivery.get",
  description:
    "How one order's goods get to the buyer: the delivery option chosen, its kind (post, " +
    "collect, or here: taken now in person), whether the order is online or in person, and " +
    "for a post delivery the address. One order at a time: addresses are in no list, view, " +
    "export or search. Staff read any order's (each read is on record in the audit log); a " +
    "signed-in customer their own; a guest with the order's token. An order without goods " +
    "has none (not found). Read-only.",
  input: z.object({
    id: orderId,
    token: z.string().min(1).max(128).optional().describe("A guest's token for the order"),
  }),
  output: z.object({
    orderId: z.string(),
    channel: z.enum(["online", "in_person"]).nullable(),
    kind: z.enum(["post", "collect", "here"]),
    lineId: z.string().describe("The order's delivery line"),
    option: z.object({ object: z.string(), recordId: z.string(), title: z.string() }),
    address: deliveryAddressOutput.nullable().describe("A post delivery's; null otherwise"),
    erased: z.boolean().describe("The buyer's erase removed the address"),
  }),
  permission: "records:read",
  risk: "read",
  audiences: ["staff", "customer", "public"],
  hostInternal: true,
  // An address is a person's, read one order at a time by a person or the buyer.
  mcp: { expose: false },
  auditReads: true,
  redact: ["token"],
  auditSummary: (output) => ({ id: output.orderId, kind: output.kind }),
  redactResult: ["address"],
  async handler(input, ctx) {
    const row = await orderForPaying(ctx, input.id, input.token);
    const delivery = await ctx.db
      .selectFrom("core_order_delivery")
      .select([
        "kind",
        "line_id",
        "name",
        "line1",
        "line2",
        "city",
        "region",
        "postcode",
        "country",
        "erased_at",
      ])
      .where("order_id", "=", row.id)
      .executeTakeFirst();
    if (!delivery) throw new NotFoundError("order delivery", row.id);
    const line = (await linesOf(ctx, row.id)).find((l) => l.id === delivery.line_id);
    if (!line) throw new NotFoundError("order delivery", row.id);
    return {
      orderId: row.id,
      channel: row.channel ?? null,
      kind: delivery.kind,
      lineId: delivery.line_id,
      option: { object: line.object, recordId: line.recordId, title: line.title },
      address:
        delivery.kind === "post" && delivery.erased_at === null && delivery.country
          ? {
              name: delivery.name ?? "",
              line1: delivery.line1 ?? "",
              line2: delivery.line2,
              city: delivery.city,
              region: delivery.region,
              postcode: delivery.postcode,
              country: delivery.country,
            }
          : null,
      erased: delivery.erased_at !== null,
    };
  },
});

/**
 * The People an address is theirs: the live ones with it, and the survivor of any merge of one
 * that had it.
 */
async function addressPeople(ctx: HandlerContext, email: string): Promise<Set<string>> {
  if (!email) return new Set();
  const people = new Set(await sameEmailPeople(ctx.db, email));
  const merged = await ctx.db
    .selectFrom("core_person_emails as e")
    .innerJoin("core_person as p", "p.id", "e.person_id")
    .select("p.merged_into_id")
    .where("e.email", "=", email)
    .where("p.merged_into_id", "is not", null)
    .execute();
  for (const row of merged) if (row.merged_into_id) people.add(row.merged_into_id);
  return people;
}

// --- Reading an order --------------------------------------------------------------------------

export const orderGet = defineOperation({
  name: "order.get",
  description:
    "Get one order with its lines: its state, amounts (in the currency's minor unit), what has " +
    "been paid, the balance and when it is due. A signed-in customer gets their own orders only; " +
    "anyone else's is not found. Read-only.",
  input: z.object({ id: orderId }),
  output: orderSchema,
  permission: "records:read",
  risk: "read",
  audiences: ["staff", "customer"],
  mcp: { idempotent: true },
  async handler(input, ctx) {
    return throughSeam(ctx, input.id);
  },
});

export const orderList = defineOperation({
  name: "order.list",
  description:
    "A page of orders, newest first unless sorted otherwise, without their lines (order.get has " +
    "them). Filter and sort on an order's fields: state, total, paid, balance, pay, personId, " +
    "email, createdAt, balanceDueAt, location. Amounts are in the currency's minor unit. Pass nextCursor " +
    "back as cursor for the next page. Read-only.",
  input: z.object({
    filter: filterSchema.optional(),
    sort: sortSchema.optional(),
    cursor: z.string().max(1000).optional(),
    limit: z.number().int().min(1).max(LIST_MAX_LIMIT).default(50),
  }),
  output: z.object({
    items: z.array(orderSchema.omit({ lines: true })),
    nextCursor: z.string().nullable(),
  }),
  permission: "records:read",
  risk: "read",
  mcp: { idempotent: true },
  async handler(input, ctx) {
    const page = await ctx.records.list("order", input);
    return {
      items: page.items.map((record) => fromRecord(record, true)),
      nextCursor: page.nextCursor,
    };
  },
});

export const orderView = defineOperation({
  name: "order.view",
  description:
    "See one order with the token it was started with (a guest's link from order.start or the " +
    "confirmation email). The token opens that order only, while it is open and for 30 days " +
    "after it closes. A wrong id, a wrong token and an old link are all not found. Read-only.",
  input: z.object({
    id: orderId,
    token: z.string().min(1).max(128).describe("The order's token"),
  }),
  output: orderSchema,
  permission: "records:read",
  risk: "read",
  audiences: ["staff", "customer", "public"],
  hostInternal: true,
  mcp: { expose: false },
  redact: ["token"],
  async handler(input, ctx) {
    const row = ORDER_TOKEN.test(input.token)
      ? await orderForToken(ctx.db, input.id, input.token, ctx.now)
      : null;
    if (!row) throw new NotFoundError("order", input.id);
    // Whoever holds the token sees what a customer may read of an order, and no more.
    return {
      ...fromRow(row, await linesOf(ctx, row.id), false),
      giftCard: await giftCardOn(ctx, row.id),
    };
  },
});

// --- Changing an order -------------------------------------------------------------------------

export const orderCancel = defineOperation({
  name: "order.cancel",
  description:
    "Cancel an order. A signed-in customer can cancel their own order while nothing has been " +
    "paid on it. Staff can also cancel an order that is part paid (a deposit was paid): that " +
    "gives up its places, and refunding what was paid is a separate step. A paid order is " +
    "refunded, not cancelled. Returns the order.",
  input: z.object({ id: orderId }),
  output: orderSchema,
  permission: "records:write",
  risk: "write",
  audiences: ["staff", "customer"],
  hostInternal: true,
  async handler(input, ctx) {
    // A customer's own order only: another's is not found, as through the seam.
    if (!isStaff(ctx)) await ctx.records.get("order", input.id);
    const row = await loadOrderRow(ctx.db, input.id);
    refuseInvoiceOrder(row, "void the invoice or credit it (invoice.void, creditNote.create)");
    requireState(row, ["pending", "part_paid"], "cancelled");
    // The engine has the rule: a customer may make only `pending` → `cancelled`.
    const next = await changeOrder(
      ctx,
      row,
      "cancelled",
      { cancelled_at: ctx.now },
      callerMover(ctx),
    );
    return fromRow(next, await linesOf(ctx, row.id), isStaff(ctx));
  },
});

export const orderExtendBalanceDue = defineOperation({
  name: "order.extendBalanceDue",
  description:
    "Give a part-paid order (a deposit was paid) more time: set the date its balance is due. " +
    "The new date must be in the future. Nothing else changes: the order keeps its places, and " +
    "the buyer pays the rest from their order link. Returns the order.",
  input: z.object({
    id: orderId,
    balanceDueAt: z.iso
      .datetime({ offset: true })
      .describe("When the balance is now due (ISO 8601, with a time zone)"),
  }),
  output: orderSchema,
  permission: "records:write",
  risk: "write",
  async handler(input, ctx) {
    const row = await loadOrderRow(ctx.db, input.id);
    refuseInvoiceOrder(row, "it is due when the invoice is");
    requireState(row, ["part_paid"], "given a new due date");
    const due = new Date(input.balanceDueAt).toISOString();
    if (due <= ctx.now) {
      throw new ValidationError("The new due date must be in the future", {
        field: "balanceDueAt",
      });
    }
    const next = await changeOrder(ctx, row, row.state, { balance_due_at: due }, callerMover(ctx));
    return fromRow(next, await linesOf(ctx, row.id), true);
  },
});

export const orderSetPerson = defineOperation({
  name: "order.setPerson",
  description:
    "Say whose order it is, for an order that belongs to no one yet because the address it was " +
    "placed with matched several people. Merge those people first, then pass the one that " +
    "remains. An order that already has a person is refused. Returns the order.",
  input: z.object({ id: orderId, personId: z.string().min(1).max(64) }),
  output: orderSchema,
  permission: "records:write",
  risk: "write",
  async handler(input, ctx) {
    const row = await loadOrderRow(ctx.db, input.id);
    if (row.person_id) {
      throw new ConflictError("This order already has a person", { order: row.id });
    }
    // The person must be one the caller can see, and live.
    await ctx.records.get("person", input.personId);
    // One of the People the order's address matches, or the survivor of merging them (stage 44,
    // the review of PR #280): never a Person with another address, whom the order's guest
    // acceptances would otherwise settle to.
    if (!(await addressPeople(ctx, row.email ?? "")).has(input.personId)) {
      throw new ValidationError(
        "That Person does not have this order's address: merge the People who do, then pass the " +
          "one that remains",
        { field: "personId", rule: "order_person" },
      );
    }
    // A minor is the order's only once nothing is due for them (a guest's acceptances never count
    // for a minor): a parent, a guardian or a paper form agrees first, or the order is refunded.
    if (isMinor(await personFacts(ctx.db, input.personId, ctx.now))) {
      const lines = await ctx.db
        .selectFrom("core_order_line")
        .select("object_type")
        .where("order_id", "=", row.id)
        .execute();
      const agreed = await enforcePurchase(
        ctx,
        pointsOfObjects(lines.map((line) => line.object_type)),
        { guest: false, participant: input.personId, payer: input.personId },
        undefined,
      );
      if (agreed.guards.length) ctx.write(...agreed.guards);
    }
    const next = await changeOrder(
      ctx,
      row,
      row.state,
      { person_id: input.personId },
      callerMover(ctx),
    );
    // What the order already granted to its buyer (a ticket's holder) follows, in this batch; so
    // does a paid guest drop-in still held for it (ADR 0560).
    await grantsFollowPerson(ctx, row.id, input.personId);
    await giftsFollowPerson(ctx, row, input.personId);
    await movesFollowPerson(ctx, row.id, input.personId);
    return fromRow(next, await linesOf(ctx, row.id), true);
  },
});

export const orderOverdue = defineOperation({
  name: "order.overdue",
  description:
    "List part-paid orders whose balance is past its due date, and invoices' orders past the " +
    "invoice's due date, oldest first. Nothing happens to them by itself: extend the date " +
    "(order.extendBalanceDue), cancel (order.cancel), or the buyer pays; an invoice's is credited " +
    "or paid on the invoice. Read-only.",
  input: z.object({ limit: z.number().int().min(1).max(OVERDUE_LIMIT).default(50) }),
  output: z.object({ items: z.array(orderSchema.omit({ lines: true })) }),
  permission: "records:read",
  risk: "read",
  mcp: { idempotent: true },
  async handler(input, ctx) {
    const rows = await overdueOrders(ctx.db, ctx.now, input.limit);
    return {
      items: rows.map((row) => {
        const { lines: _lines, ...rest } = fromRow(row, [], true);
        return rest;
      }),
    };
  },
});

// --- Paying ------------------------------------------------------------------------------------

/** The order a checkout is for: the caller's own (customer), any (staff), or the token's. */
async function orderForPaying(
  ctx: HandlerContext,
  id: string,
  token: string | undefined,
): Promise<OrderRow> {
  if (token !== undefined) {
    const row = ORDER_TOKEN.test(token) ? await orderForToken(ctx.db, id, token, ctx.now) : null;
    if (!row) throw new NotFoundError("order", id);
    return row;
  }
  if (ctx.principal.kind === "public") throw new NotFoundError("order", id);
  // A customer's own order only: another's is not found, as through the seam.
  if (!isStaff(ctx)) await ctx.records.get("order", id);
  return loadOrderRow(ctx.db, id);
}

export const orderCheckout = defineOperation({
  name: "order.checkout",
  description:
    "Open the payment provider's own page to pay for an order, and get its address to send the " +
    "buyer to. The host says what is charged: the whole price or the deposit for an order with " +
    "nothing paid (no amount may be given), or, for a part-paid order, the balance or a part of " +
    "it of at least the set minimum (`amount`, in the currency's minor unit). The buyer comes " +
    "back to `returnUrl`, which must be on one of the deployment's listed sites; coming back " +
    "does not mark anything paid. Only the provider's confirmation does. The buyer's credit, and " +
    "any gift card on the order, is used first and the page asks for the rest; when they cover " +
    "everything the order is paid at once and no page opens. Never for a plan. A guest passes the " +
    "order's token; a signed-in customer pays their own orders.",
  input: z.object({
    id: orderId,
    token: z.string().min(1).max(128).optional().describe("A guest's token for the order"),
    returnUrl: z.string().min(1).max(2000).describe("Where the buyer comes back to"),
    amount: z
      .number()
      .int()
      .positive()
      .optional()
      .describe("Part-paid orders only: how much to pay towards the balance, in minor units"),
    credit: z
      .boolean()
      .optional()
      .describe(
        "Whether the buyer's credit is used first. A signed-in customer's is unless false " +
          "(\"Don't use my credit\"); staff's call uses the person's only when true, and needs " +
          "the permission to record payments",
      ),
  }),
  output: z.object({
    url: z.string().describe("The provider's payment page"),
    amount: z.number(),
    currency: z.string(),
    kind: z.enum(["full", "deposit", "balance", "part"]),
    expiresAt: z.string().nullable(),
    credit: z
      .number()
      .describe(
        "What credit or a gift card pays of it. When `amount` is 0 it paid for everything: the " +
          "order is paid, and `url` is `returnUrl`",
      ),
  }),
  permission: "records:write",
  risk: "write",
  audiences: ["staff", "customer", "public"],
  // Per caller (ADR 0940): each opens the payment provider's page. A guest by the order.
  publicLimit: { tier: "write", perCaller: { by: "id" }, group: "order.checkout" },
  hostInternal: true,
  mcp: { expose: false },
  redact: ["token"],
  auditSummary: (output, input) => ({ id: input.id, amount: output.amount, kind: output.kind }),
  async handler(input, ctx) {
    const row = await orderForPaying(ctx, input.id, input.token);
    // An invoice is paid online from its own page (stage 35 step 8, a reviewed change): until
    // then only staff open its order's checkout, which asks for what the invoice allows.
    if (row.invoice_id && !isStaff(ctx)) throw new NotFoundError("order", input.id);
    // A guest's link opens the order, not the credit of whoever's address was typed on it. An AI
    // never spends someone's credit.
    let credit: "own" | "held" | "cards" = input.credit === false ? "cards" : "held";
    if (ctx.principal.kind === "customer" && input.token === undefined && input.credit !== false) {
      credit = "own";
    } else if (isStaff(ctx) && input.credit) {
      if (
        ctx.actor !== "human" ||
        !holdsPermission(ctx.user, ctx.permissionGrants, "orders:payments")
      ) {
        throw new ForbiddenError(
          "Using a person's credit needs the permission to record payments",
          { permission: "orders:payments" },
        );
      }
      credit = "own";
    }
    const opened = await openCheckout(ctx, row, {
      returnUrl: input.returnUrl,
      amount: input.amount,
      credit,
    });
    return {
      url: opened.url,
      amount: opened.amount,
      currency: opened.currency,
      kind: opened.kind,
      expiresAt: opened.expiresAt,
      credit: opened.credit,
    };
  },
});

// --- Paying in the phone app (stage 171, ADRs 2310 to 2312) ----------------------------------------

/** What only the signed-in person's own app calls: never an AI, and never on their behalf. */
const IN_APP = {
  audiences: ["customer"],
  actors: ["human"],
  hostInternal: true,
  mcp: { expose: false },
} as const;

const savedCardSchema = z.object({
  brand: z.string().describe("The brand, lower case: visa, mastercard"),
  last4: z.string(),
});

/** The signed-in customer's own order; anybody else's is not found. */
async function ownOrder(ctx: HandlerContext, id: string): Promise<OrderRow> {
  await ctx.records.get("order", id);
  const row = await loadOrderRow(ctx.db, id);
  if (row.invoice_id) throw new NotFoundError("order", id);
  return row;
}

export const orderInApp = defineOperation({
  name: "order.inApp",
  description:
    "Whether the signed-in customer can pay in the phone app here, and the card they already have " +
    "with the business (its brand and last four digits), or null. Only a card they gave when they " +
    "started a plan: nothing is ever saved without being asked. With `of`, also what one would " +
    "cost them (a class they have not booked). Read-only.",
  input: z.object({
    of: z
      .object({
        object: z.string().min(1).max(80),
        values: z.record(z.string(), z.unknown()),
        personId: z.string().min(1).max(64).optional().describe("Who for; left out, themselves"),
      })
      .optional()
      .describe("What they would pay for: { object, values } as they would make it"),
  }),
  output: z.object({
    on: z.boolean().describe("The business takes cards in the app now"),
    price: z
      .number()
      .nullable()
      .describe("With `of`: what one costs in the app, in the minor unit; null: not sold in it"),
    currency: z.string().nullable(),
    card: savedCardSchema.nullable(),
  }),
  permission: "records:read",
  risk: "read",
  ...IN_APP,
  async handler(input, ctx) {
    const [offer, price] = await Promise.all([
      inAppOffer(ctx),
      input.of
        ? priceInApp(ctx, {
            ...input.of,
            personId: (await ownOrDependant(ctx, input.of.personId)).personId,
          })
        : null,
    ]);
    return { ...offer, price, currency: await loadOrderCurrency(ctx.db) };
  },
});

export const orderStartInApp = defineOperation({
  name: "order.startInApp",
  description:
    "Start an order from the phone app, for things used in person: a pass, a plan paid upfront, an " +
    "event, gear. As order.start, which prices it; anything used online is refused (rule " +
    "online_only: it is bought on the website), and so is everything while the business has paying " +
    "in the app turned off. order.payInApp pays it.",
  input: orderStartInput.omit({
    email: true,
    agreements: true,
    anyway: true,
    pay: true,
    leaveOutFees: true,
    personId: true,
    soldAt: true,
  }),
  output: orderSchema.extend({ deal: dealSchema, codeApplied: codeAppliedSchema }),
  permission: "records:write",
  risk: "write",
  ...IN_APP,
  redact: ["address"],
  auditRedact: ["code"],
  auditSummary: (output) => ({ id: output.id }),
  async handler(input, ctx) {
    await assertUsedInPerson(ctx, input.lines);
    if (input.delivery) await assertUsedInPerson(ctx, [input.delivery]);
    const { token: _token, ...started } = await startOrder({ ...input, pay: "full" }, ctx);
    // What is free takes no card (ADR 2431): it is had in the app whether or not cards are taken.
    if (started.total > 0) await assertPaysInApp(ctx);
    return started;
  },
});

export const orderPayInApp = defineOperation({
  name: "order.payInApp",
  description:
    "Pay the signed-in customer's own unpaid order from the phone app. Answers what to do next: " +
    "`page`, open `url` (the payment provider's own page) in the app's browser sheet; `card`, call " +
    "order.chargeSavedCard for the card they already have (asked for with `savedCard`); `paying`, " +
    "an earlier payment is going through; `paid`, nothing is left to pay (credit covered it, or it " +
    "was paid). Any page opened for the order before is closed first, so it is never paid twice. " +
    "Refused for anything used online (rule online_only), when the time to pay is over (rule " +
    "hold_gone), and while paying in the app is off. Closing the sheet tells the host nothing: " +
    "ask order.inAppState.",
  input: z.object({
    id: orderId,
    savedCard: z.boolean().default(false).describe("Use the card order.inApp gave"),
    credit: z.boolean().default(true).describe("Whether their credit is used first"),
  }),
  output: z.object({
    next: z.enum(["page", "card", "paying", "paid"]),
    url: z.string().nullable(),
    amount: z.number().describe("What the card pays, in the currency's minor unit"),
    currency: z.string(),
    credit: z.number().describe("What their credit or a gift card pays of it"),
    expiresAt: z.string().nullable().describe("Until when it can be paid"),
  }),
  permission: "records:write",
  risk: "write",
  ...IN_APP,
  auditSummary: (output, input) => ({ id: input.id, next: output.next, amount: output.amount }),
  async handler(input, ctx) {
    const row = await ownOrder(ctx, input.id);
    return payInApp(ctx, row, { credit: input.credit, card: input.savedCard });
  },
});

export const orderChargeSavedCard = defineOperation({
  name: "order.chargeSavedCard",
  description:
    "Charge the signed-in customer's saved card for the payment order.payInApp just prepared, for " +
    "the `amount` they were shown; refused when it is another (rule price_changed). At most one " +
    "charge however often it is asked. `declined`: nothing was taken, pay with another card. " +
    "`paid` and `pending` are the provider's word: order.inAppState says when the host has it.",
  input: z.object({
    id: orderId,
    amount: z.number().int().positive().describe("What they were shown, in minor units"),
  }),
  output: z.object({ status: z.enum(["paid", "declined", "pending"]) }),
  permission: "records:write",
  risk: "write",
  ...IN_APP,
  auditSummary: (output, input) => ({ id: input.id, status: output.status }),
  async handler(input, ctx) {
    const row = await ownOrder(ctx, input.id);
    return { status: await chargeInApp(ctx, row, input.amount) };
  },
});

export const orderInAppState = defineOperation({
  name: "order.inAppState",
  description:
    "How the signed-in customer's own order stands after they were on its payment page: `to_pay` " +
    "(nothing paid, still held until `expiresAt`), `paying` (the payment provider has it and the " +
    "host is waiting to hear), `paid`, or `gone` (its time ran out, or it was given up). Read-only.",
  input: z.object({ id: orderId }),
  output: z.object({ state: z.enum(IN_APP_STATES), expiresAt: z.string().nullable() }),
  permission: "records:read",
  risk: "read",
  ...IN_APP,
  async handler(input, ctx) {
    const row = await ownOrder(ctx, input.id);
    return { state: await inAppState(ctx, row), expiresAt: row.expires_at };
  },
});

export const orderLetGo = defineOperation({
  name: "order.letGo",
  description:
    "Give up the signed-in customer's own unpaid order and the place it holds, because they picked " +
    "something else. Its payment page is closed first. Refused when a payment is going through " +
    "(rule being_paid). Nothing happens when it is over already.",
  input: z.object({ id: orderId }),
  output: z.object({ id: z.string() }),
  permission: "records:write",
  risk: "write",
  ...IN_APP,
  // A booking tool gives up the one before when its customer picks another time.
  actors: ["human", "extension"],
  async handler(input, ctx) {
    await letGo(ctx, await ownOrder(ctx, input.id));
    return { id: input.id };
  },
});

export const orderToPay = defineOperation({
  name: "order.toPay",
  description:
    "What paying for an order now would take, before its payment page opens: what is due, what a " +
    "gift card on it pays, what the buyer's credit pays, and what is left for the card. `amount` " +
    "and `credit` as in order.checkout, which charges the same. Holds nothing. A guest passes " +
    "the order's token and has no credit; a signed-in customer's own orders only. Read-only.",
  input: z.object({
    id: orderId,
    token: z.string().min(1).max(128).optional().describe("A guest's token for the order"),
    amount: z.number().int().positive().optional().describe("Part-paid orders only"),
    credit: z.boolean().optional().describe("False: without the buyer's credit"),
  }),
  output: z.object({
    currency: z.string(),
    due: z.number(),
    giftCard: z.number().describe("What gift cards on the order pay of it"),
    credit: z.number().describe("What the buyer's credit pays of it"),
    card: z.number().describe("What is left for the payment page"),
    creditToUse: z.number().describe("What their credit would pay, were it used"),
    takesGiftCard: z.boolean().describe("Whether a gift card's code can be used on it"),
  }),
  permission: "records:read",
  risk: "read",
  audiences: ["staff", "customer", "public"],
  hostInternal: true,
  mcp: { expose: false },
  redact: ["token"],
  async handler(input, ctx) {
    const row = await orderForPaying(ctx, input.id, input.token);
    if (row.invoice_id && !isStaff(ctx)) throw new NotFoundError("order", input.id);
    const { amount: due, currency } = chargeFor(
      row,
      await loadMinPartPayment(ctx.db),
      input.amount,
      await chargeOptions(ctx.db, row),
    );
    const refused = await creditRefused(ctx.db, row);
    // As order.checkout: a guest's token opens the order, not anyone's credit.
    const own = ctx.principal.kind === "customer" && input.token === undefined;
    const [without, withOwn] = refused
      ? [0, 0]
      : await Promise.all([
          planCredit(ctx, row, due, "cards").then((p) => p.credit),
          planCredit(ctx, row, due, own ? "own" : "cards").then((p) => p.credit),
        ]);
    const used = input.credit === false ? without : withOwn;
    return {
      currency,
      due,
      giftCard: Math.min(without, used),
      credit: Math.max(0, used - without),
      card: due - used,
      creditToUse: Math.max(0, withOwn - without),
      takesGiftCard: !refused && row.state === "pending" && (await giftCardsInUse(ctx.db)),
    };
  },
});

export const orderApplyPaymentEvent = defineOperation({
  name: "order.applyPaymentEvent",
  description:
    "Platform use only: apply a payment or refund event the payments gatekeeper verified and the " +
    "host stored. Takes only the event's key: the event itself is read from what the host " +
    "stored, so nothing passed here can describe a payment. Applying an event twice changes " +
    "nothing. Run by the host's payments adapter and the minute cron.",
  input: z.object({
    provider: z.string().min(1).max(40),
    eventId: z.string().min(1).max(200),
  }),
  output: z.object({
    outcome: z.string(),
    orderId: z.string().nullable(),
    state: z.enum(ORDER_STATES).nullable(),
    confirmation: z.object({ orderId: z.string(), token: z.string() }).nullable(),
  }),
  permission: "records:write",
  risk: "write",
  // The host applying what the provider verified (COS-51, ADR 0520): never queued from the system.
  hostStep: true,
  actors: ["automation"],
  mcp: { expose: false },
  // Never the confirmation's token.
  auditSummary: (output) => ({ outcome: output.outcome, orderId: output.orderId }),
  async handler(input, ctx) {
    return applyPaymentEvent(ctx, input);
  },
});

export const orderExpireDue = defineOperation({
  name: "order.expireDue",
  description:
    "Platform use only: expire pending orders whose time to pay has run out (the minute cron). " +
    "Their held places go back. Part-paid orders never expire. Returns the orders expired.",
  input: z.object({ limit: z.number().int().min(1).max(EXPIRE_BATCH).default(EXPIRE_BATCH) }),
  output: z.object({ expired: z.array(z.string()) }),
  permission: "records:write",
  risk: "write",
  // The host carrying out the order's time to pay (COS-51, ADR 0520): never queued from the system.
  hostStep: true,
  actors: ["automation"],
  mcp: { expose: false },
  auditSummary: (output) => ({ count: output.expired.length }),
  async handler(input, ctx) {
    return { expired: await expireDueOrders(ctx, input.limit) };
  },
});

export const orderUpfrontSweep = defineOperation({
  name: "order.upfrontSweep",
  description:
    "Platform use only: end what plans paid once, upfront, gave when their time is over (the " +
    "minute cron). Nothing is charged or refunded. Returns how many ended.",
  input: z.object({}),
  output: z.object({ ended: z.number() }),
  permission: "records:write",
  risk: "write",
  // The host keeping to the time that was paid for (ADR 2113): never queued under a floor.
  hostStep: true,
  actors: ["automation"],
  mcp: { expose: false },
  async handler(_input, ctx) {
    if (ctx.origin.surface !== "system") {
      throw new ForbiddenError("Only the host's own cron ends a plan paid upfront");
    }
    return endUpfront(ctx);
  },
});

const latePaymentSchema = z.object({
  orderId: z.string(),
  provider: z.string(),
  eventId: z.string(),
  amount: z.number(),
  currency: z.string(),
  receivedAt: z.string(),
  orderState: z.enum(ORDER_STATES),
  orderTotal: z.number(),
});

export const orderPaidLate = defineOperation({
  name: "order.paidLate",
  description:
    "List payments that arrived after their order had closed (expired or cancelled), oldest " +
    "first, that staff have not decided on: honour one (order.honourLate) or refund it " +
    "(order.refund). Amounts are in the currency's minor unit. Read-only.",
  input: z.object({ limit: z.number().int().min(1).max(200).default(50) }),
  output: z.object({ items: z.array(latePaymentSchema) }),
  permission: "records:read",
  risk: "read",
  mcp: { idempotent: true },
  async handler(input, ctx) {
    return { items: await paidLate(ctx.db, input.limit) };
  },
});

export const orderHonourLate = defineOperation({
  name: "order.honourLate",
  description:
    "Keep a payment that arrived after the order expired: the order becomes paid (part paid for " +
    "a late deposit). When what it bought has limited places they are taken again, and this is " +
    "refused when they have gone: refund the payment instead. A person with the refund " +
    "permission decides, not an AI assistant. Returns the order.",
  input: z.object({ id: orderId }),
  output: orderSchema,
  permission: "orders:refund",
  risk: "write",
  actors: ["human"],
  mcp: { expose: false },
  async handler(input, ctx) {
    const row = await loadOrderRow(ctx.db, input.id);
    const next = await honourLatePayment(ctx, row);
    return fromRow(next, await linesOf(ctx, row.id), true);
  },
});

export const orderRefund = defineOperation({
  name: "order.refund",
  description:
    "Ask for a refund of an order's payments: all that can be refunded, or `amount` (in the " +
    "currency's minor unit). Nothing is sent yet: each refund goes to the Approvals inbox, with " +
    "what will be sent back and to which payment, and a person with the refund permission " +
    "approves it (an AI assistant can ask, never approve). The order is marked refunded only " +
    "when the payment provider confirms everything paid has gone back; a part refund is " +
    "recorded as an amount. A part-paid order is cancelled first. What credit or a gift card paid " +
    "goes back onto it at once, after the card's part, when a person asks. A gift card's own " +
    "order is refunded in full, and only while none of the card is used. Returns the refunds asked for " +
    "and the pending approvals.",
  input: z.object({
    id: orderId,
    amount: z.number().int().positive().optional().describe("Minor units; default all"),
    reason: z.string().trim().min(1).max(500).describe("Why, in staff's words"),
  }),
  output: z.object({
    refunds: z.array(
      z.object({
        id: z.string(),
        paymentRef: z.string(),
        amount: z.number(),
        pendingActionId: z.string().nullable(),
      }),
    ),
    pending: z.array(z.record(z.string(), z.unknown())),
    credited: z
      .number()
      .describe("What went back onto the credit or gift card that paid it, at once"),
  }),
  permission: "orders:refund",
  // The refund itself is the gatekeeper's outbound action, reviewed on its own, always: asking
  // is never queued, so a refund is not reviewed twice.
  risk: "outbound",
  bookkeeping: true,
  auditSummary: (output, input) => ({
    id: input.id,
    refunds: output.refunds.map((r) => ({ id: r.id, amount: r.amount })),
  }),
  async handler(input, ctx) {
    const row = await loadOrderRow(ctx.db, input.id);
    // An invoice's order (ADR 0735): what was applied to it goes back only by a credit note, so
    // the documents say it; a payment that arrived late or did not match is refunded here.
    const asked = await requestRefund(ctx, row, {
      amount: input.amount,
      reason: input.reason,
      ...(row.invoice_id ? { outcome: "unapplied" as const } : {}),
    });
    return {
      refunds: asked.refunds,
      pending: asked.pending as unknown as Record<string, unknown>[],
      credited: asked.credited.reduce((sum, c) => sum + c.amount, 0),
    };
  },
});

export const orderPayments = defineOperation({
  name: "order.payments",
  description:
    "An order's money in detail, for staff: each checkout opened, each payment (the provider's, " +
    "applied, late or not matching; or one a person recorded, and its reversal) and each refund " +
    "(asked for or confirmed), with what can still be refunded per payment. Amounts are in the " +
    "currency's minor unit. Read-only.",
  input: z.object({ id: orderId }),
  output: z.object({
    checkouts: z.array(
      z.object({
        provider: z.string(),
        ref: z.string(),
        amount: z.number(),
        kind: z.string(),
        createdAt: z.string(),
        taxed: z.boolean().describe("Whether tax was asked of the provider for this payment"),
      }),
    ),
    payments: z.array(
      z.object({
        provider: z.string(),
        eventId: z.string(),
        amount: z.number(),
        currency: z.string(),
        outcome: z.string(),
        paymentRef: z.string().nullable(),
        resolved: z.string().nullable(),
        receivedAt: z.string(),
        taxAmount: z.number().nullable().describe("The provider's tax on it; null: not taxed"),
        taxCountry: z.string().nullable(),
        method: z
          .string()
          .describe(
            "provider (the payment page), recorded (taken another way by a person) or stored_value " +
              "(credit or a gift card)",
          ),
        recordedKind: z.string().nullable().describe("A recorded one: transfer, cash, …"),
        recordedBy: z.string().nullable().describe("A recorded one: who received it"),
        receivedOn: z.string().nullable(),
        reference: z.string().nullable(),
        reverses: z
          .string()
          .nullable()
          .describe("A reversal: the payment it takes back off (its amount is negative)"),
        reason: z.string().nullable().describe("A reversal's reason"),
      }),
    ),
    refunds: z.array(
      z.object({
        id: z.string(),
        amount: z.number(),
        status: z.string(),
        paymentRef: z.string().nullable(),
        reason: z.string().nullable(),
        pendingActionId: z.string().nullable(),
        createdAt: z.string(),
        confirmedAt: z.string().nullable(),
        taxAmount: z
          .number()
          .nullable()
          .describe("The tax it gave back, when the provider said; null: not said"),
        method: z
          .string()
          .describe("provider, recorded (paid back by a person) or stored_value (put on credit)"),
        recordedKind: z.string().nullable(),
      }),
    ),
    refundable: z.array(
      z.object({
        paymentRef: z.string(),
        method: z.string(),
        paid: z.number(),
        refundable: z.number(),
      }),
    ),
  }),
  permission: "records:read",
  risk: "read",
  mcp: { idempotent: true },
  async handler(input, ctx) {
    const row = await loadOrderRow(ctx.db, input.id);
    const [checkouts, payments, refunds, refundable] = await Promise.all([
      ctx.db
        .selectFrom("core_order_checkout")
        .selectAll()
        .where("order_id", "=", row.id)
        .orderBy("created_at")
        .execute(),
      ctx.db
        .selectFrom("core_order_payment")
        .selectAll()
        .where("order_id", "=", row.id)
        .orderBy("received_at")
        .orderBy("event_id")
        .execute(),
      ctx.db
        .selectFrom("core_order_refund")
        .selectAll()
        .where("order_id", "=", row.id)
        .orderBy("created_at")
        .orderBy("id")
        .execute(),
      refundablePayments(ctx, row.id),
    ]);
    return {
      checkouts: checkouts.map((c) => ({
        provider: c.provider,
        ref: c.ref,
        amount: c.amount,
        kind: c.kind,
        createdAt: c.created_at,
        taxed: c.tax_lines !== null,
      })),
      payments: payments.map((p) => ({
        provider: p.provider,
        eventId: p.event_id,
        amount: p.amount,
        currency: p.currency,
        outcome: p.outcome,
        paymentRef: p.payment_ref,
        resolved: p.resolved,
        receivedAt: p.received_at,
        taxAmount: p.tax_amount,
        taxCountry: p.tax_country,
        method: p.method,
        recordedKind: p.recorded_kind,
        recordedBy: p.recorded_by,
        receivedOn: p.received_on,
        reference: p.reference,
        reverses: p.reverses,
        reason: p.reason,
      })),
      refunds: refunds.map((r) => ({
        id: r.id,
        amount: r.amount,
        status: r.status,
        paymentRef: r.payment_ref,
        reason: r.reason,
        pendingActionId: r.pending_action_id,
        createdAt: r.created_at,
        confirmedAt: r.confirmed_at,
        taxAmount: r.tax_amount,
        method: r.method,
        recordedKind: r.recorded_kind,
      })),
      refundable: refundable.map((r) => ({
        paymentRef: r.paymentRef,
        method: r.method,
        paid: r.paid,
        refundable: r.refundable,
      })),
    };
  },
});

// --- Payments taken another way (stage 34, ADR 0694) ---------------------------------------------

const recordedKind = z
  .enum(RECORDED_KINDS)
  .describe("How it was paid: transfer, cash, cheque, card_machine or other");
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "A date is YYYY-MM-DD");

/** How far back a recorded payment's day may be. */
const RECEIVED_DAYS_BACK = 366;

/**
 * A real calendar day, no later than tomorrow in UTC (today wherever the business is) and at most
 * a year back: a payment is recorded once received, and soon after (review of PR #426).
 */
export function receivedDayOk(day: string, now: string): boolean {
  const at = Date.parse(`${day}T00:00:00Z`);
  if (Number.isNaN(at) || new Date(at).toISOString().slice(0, 10) !== day) return false;
  const today = Date.parse(`${now.slice(0, 10)}T00:00:00Z`);
  return at <= today + 86_400_000 && at >= today - RECEIVED_DAYS_BACK * 86_400_000;
}

/**
 * What a person's credit pays when staff use it at the desk: what the order holds and their own, up
 * to what is owed. Refused when credit cannot pay for this order, or they have none.
 */
async function deskCredit(ctx: HandlerContext, row: OrderRow) {
  const refused = await creditRefused(ctx.db, row);
  if (refused) {
    throw new ConflictError(
      refused === "plan" ? "Credit can't pay for a plan" : "Credit can't buy a gift card",
      { rule: "credit_not_here", reason: refused },
    );
  }
  const held = drawn(await heldFor(ctx.db, row.id));
  const own = await creditFor(ctx, row);
  const amount = Math.min(owedOn(row), held + drawn(own));
  if (amount <= 0) {
    throw new ConflictError("They have no credit to use", { rule: "credit_short", order: row.id });
  }
  return { amount, extra: take(own, Math.max(0, amount - held)) };
}

const paidAnotherWay = z.object({
  paymentId: z.string(),
  order: orderSchema,
});

export const orderRecordPayment = defineOperation({
  name: "order.recordPayment",
  description:
    "Record a payment taken another way than the payment page (a bank transfer, cash, a " +
    "cheque, a card machine) on an order still owed money: any amount up to what is owed, never " +
    "more (a drop-in that books a place is paid in full). The order becomes paid (or part paid) " +
    "as if the provider had been paid, and what it bought is given. The payment names you as " +
    "the person who received it. Admins are told of one over the amount an admin set, or when " +
    "the buyer had opened a payment page (a payment made there now is refunded). A person only, with the permission to record payments: " +
    "AI assistants, MCP clients, automations and extensions are refused. Returns the payment's " +
    "id and the order.",
  input: z.object({
    id: orderId,
    amount: z
      .number()
      .int()
      .min(1)
      .max(100_000_000)
      .describe("What was received, in the currency's minor unit (cents)"),
    kind: recordedKind,
    receivedOn: isoDate.describe("The day it was received (YYYY-MM-DD)"),
    reference: z
      .string()
      .trim()
      .min(1)
      .max(200)
      .optional()
      .describe("The payer's reference: a bank reference, a cheque number"),
    credit: z
      .boolean()
      .optional()
      .describe("Use the person's credit first: `amount` is then what they paid for the rest"),
  }),
  output: paidAnotherWay,
  permission: "orders:payments",
  risk: "write",
  actors: ["human"],
  mcp: { expose: false },
  auditSummary: (output, input) => ({
    id: input.id,
    paymentId: output.paymentId,
    amount: input.amount,
    kind: input.kind,
  }),
  async handler(input, ctx) {
    if (!receivedDayOk(input.receivedOn, ctx.now)) {
      throw new ValidationError(
        "The day received is a real day, not after today and at most a year ago",
        { field: "receivedOn", rule: "received_on" },
      );
    }
    const row = await loadOrderRow(ctx.db, input.id);
    refuseInvoiceOrder(row, "record it on the invoice (invoice.recordPayment)");
    const credit = input.credit ? await deskCredit(ctx, row) : undefined;
    const paid = await applyOtherPayment(ctx, {
      credit,
      orderId: input.id,
      amount: input.amount,
      payment: {
        method: "recorded",
        kind: input.kind,
        // Who received it is the caller, never input.
        recordedBy: ctx.user.id,
        receivedOn: input.receivedOn,
        reference: input.reference ?? null,
      },
    });
    return {
      paymentId: paid.paymentId,
      order: fromRow(paid.order, await linesOf(ctx, paid.order.id), true),
    };
  },
});

export const orderReversePayment = defineOperation({
  name: "order.reversePayment",
  description:
    "Reverse a payment recorded in error (order.recordPayment): a second entry takes it back " +
    "off, nothing is deleted, and an order it had paid is part paid again with the amount owed. " +
    "What the order gave stays: take the right payment or cancel the order. A drop-in's booking " +
    "is cancelled first. Not for the payment " +
    "provider's payments (refund those). Admins are told. A person only, with the permission to " +
    "record payments. Get the payment's id from order.payments. Returns the reversal's id and " +
    "the order.",
  input: z.object({
    paymentId: z.string().min(1).max(64).describe("The recorded payment (opy_…)"),
    reason: z.string().trim().min(1).max(500).describe("Why it was entered in error"),
  }),
  output: paidAnotherWay,
  permission: "orders:payments",
  risk: "write",
  actors: ["human"],
  mcp: { expose: false },
  auditSummary: (output, input) => ({
    paymentId: input.paymentId,
    reversalId: output.paymentId,
    id: output.order.id,
  }),
  async handler(input, ctx) {
    const paidOn = await ctx.db
      .selectFrom("core_order_payment")
      .select("order_id")
      .where("event_id", "=", input.paymentId)
      .executeTakeFirst();
    if (paidOn) {
      refuseInvoiceOrder(
        await loadOrderRow(ctx.db, paidOn.order_id),
        "reverse it on the invoice (invoice.reversePayment)",
      );
    }
    const reversed = await reverseOtherPayment(ctx, {
      paymentId: input.paymentId,
      reason: input.reason,
      reversedBy: ctx.user.id,
    });
    return {
      paymentId: reversed.reversalId,
      order: fromRow(reversed.order, await linesOf(ctx, reversed.order.id), true),
    };
  },
});

export const orderRecordRefund = defineOperation({
  name: "order.recordRefund",
  description:
    "Record money paid back by hand on a payment that was recorded (taken by transfer, cash and " +
    "so on): how it went back, how much (default: all that is left on that payment) and why. " +
    "Nothing is sent: you say you paid it. The order is refunded once everything paid has gone " +
    "back. Payments made on the payment page are refunded with order.refund instead. A person " +
    "only, with the refund permission. Returns the refund and the order.",
  input: z.object({
    id: orderId,
    paymentId: z.string().min(1).max(64).describe("The recorded payment it went back on (opy_…)"),
    amount: z.number().int().positive().optional().describe("Minor units; default all"),
    kind: recordedKind.describe(
      "How it was paid back: transfer, cash, cheque, card_machine or other",
    ),
    reference: z.string().trim().min(1).max(200).optional().describe("Its reference, if any"),
    reason: z.string().trim().min(1).max(500).describe("Why, in staff's words"),
  }),
  output: z.object({ refundId: z.string(), amount: z.number(), order: orderSchema }),
  permission: "orders:refund",
  risk: "write",
  actors: ["human"],
  mcp: { expose: false },
  auditSummary: (output, input) => ({
    id: input.id,
    paymentId: input.paymentId,
    refundId: output.refundId,
    amount: output.amount,
  }),
  async handler(input, ctx) {
    const row = await loadOrderRow(ctx.db, input.id);
    const done = await recordRefund(ctx, row, {
      paymentId: input.paymentId,
      amount: input.amount,
      kind: input.kind,
      reference: input.reference ?? null,
      reason: input.reason,
    });
    return {
      refundId: done.refundId,
      amount: done.amount,
      order: fromRow(done.order, await linesOf(ctx, done.order.id), true),
    };
  },
});

// --- Staff discounts (stage 34, ADR 0691) -------------------------------------------------------

const adjustInput = z
  .object({
    id: orderId,
    lineId: z
      .string()
      .min(1)
      .max(64)
      .optional()
      .describe(
        "The line to take it off (orl_…). Left out: the whole order, spread over its lines",
      ),
    percent: z
      .number()
      .gt(0)
      .max(100)
      .multipleOf(0.01)
      .optional()
      .describe("A percentage off what is left to pay, rounded down on each line. Or pass amount"),
    amount: z
      .number()
      .int()
      .min(1)
      .max(100_000_000)
      .optional()
      .describe("An amount off, in the currency's minor unit (cents). Or pass percent"),
    reason: z.string().trim().min(1).max(500).describe("Why: shown to staff on the order"),
  })
  .refine((v) => (v.percent === undefined) !== (v.amount === undefined), {
    message: "Pass percent or amount, not both",
  });

/** The order as a change to its adjustments leaves it: its lines' shares are not written yet. */
async function repriced(ctx: HandlerContext, result: Repriced): Promise<Order> {
  const lines = await linesOf(ctx, result.order.id);
  return fromRow(
    result.order,
    lines.map((line) => ({ ...line, discount: result.discounts.get(line.id) ?? line.discount })),
    true,
  );
}

// --- Credit and gift cards on an order (stage 155, ADRs 2151 to 2153) ---------------------------

export const orderUseCredit = defineOperation({
  name: "order.useCredit",
  description:
    "At the desk: pay an order with the credit of the person it is for (for a " +
    "child's drop-in, the child's first). It pays all it can, up to what is owed; a drop-in that " +
    "books a place is paid in full or not at all, so record the rest at the same time instead " +
    "(order.recordPayment with credit). An order that comes to nothing (free with a plan) uses " +
    "none and is finished by it: paid, and what it sold is given. Never for a plan, an invoice or a gift card. A person " +
    "only, with the permission to record payments. Returns what was used and the order.",
  input: z.object({ id: orderId }),
  output: z.object({ used: z.number(), order: orderSchema }),
  permission: "orders:payments",
  risk: "write",
  actors: ["human"],
  mcp: { expose: false },
  auditSummary: (output, input) => ({ id: input.id, used: output.used }),
  async handler(input, ctx) {
    const row = await loadOrderRow(ctx.db, input.id);
    refuseInvoiceOrder(row, "it is paid from the invoice");
    requireState(row, ["pending", "part_paid"], "paid");
    // Free, so there is nothing to spend: confirmed with no payment (ADR 2431).
    const credit = row.total === 0 ? { amount: 0, extra: [] } : await deskCredit(ctx, row);
    const order = await payWithCredit(ctx, row, { ...credit, by: ctx.user.id });
    return { used: credit.amount, order: fromRow(order, await linesOf(ctx, row.id), true) };
  },
});

export const orderRefundAsCredit = defineOperation({
  name: "order.refundAsCredit",
  description:
    "Give what a card, cash or a transfer paid on an order back as credit instead of sending the " +
    "money back. Only when the buyer agreed to it: say so with `agreed`. All that can be " +
    "refunded, or `amount` (in the currency's minor unit). They can spend it at once; it counts " +
    "as a refund of the order. What credit itself paid goes back with order.refund. A person " +
    "only. Returns the order.",
  input: z.object({
    id: orderId,
    amount: z.number().int().positive().optional().describe("Minor units; default all"),
    agreed: z.literal(true).describe("The buyer agreed to credit instead of their money back"),
    reason: z.string().trim().min(1).max(500).describe("Why, in staff's words"),
  }),
  output: z.object({ amount: z.number(), order: orderSchema }),
  permission: "orders:refund",
  risk: "write",
  actors: ["human"],
  mcp: { expose: false },
  auditSummary: (output, input) => ({ id: input.id, amount: output.amount }),
  async handler(input, ctx) {
    const row = await loadOrderRow(ctx.db, input.id);
    const given = await refundAsCredit(ctx, row, { amount: input.amount, reason: input.reason });
    return { amount: given.amount, order: fromRow(given.order, await linesOf(ctx, row.id), true) };
  },
});

export const orderApplyGiftCard = defineOperation({
  name: "order.applyGiftCard",
  description:
    "Use a gift card's code on an order nothing has been paid on: what is on the card is kept for " +
    "the order, up to what it costs, and order.checkout then asks for the rest. The money leaves " +
    "the card when the order is paid, and goes back if it is not. A code that doesn't work has " +
    "one answer, rule gift_code_not_valid, whatever the reason. Never for a plan or another gift " +
    "card. A guest passes the order's token. Returns the order, with `giftCard`.",
  input: z.object({
    id: orderId,
    token: z.string().min(1).max(128).optional().describe("A guest's token for the order"),
    code: z.string().trim().min(1).max(60).describe("The code from the gift card's email"),
  }),
  output: orderSchema,
  permission: "records:write",
  risk: "write",
  audiences: ["staff", "customer", "public"],
  publicLimit: { tier: "write", perCaller: { by: "id" }, group: "giftcode", guesses: "code" },
  hostInternal: true,
  actors: ["human"],
  mcp: { expose: false },
  redact: ["token"],
  auditRedact: ["code"],
  auditSummary: (output) => ({ id: output.id, giftCard: output.giftCard }),
  async handler(input, ctx) {
    const row = await orderForPaying(ctx, input.id, input.token);
    const before = await giftCardOn(ctx, row.id);
    const { held } = await holdCard(ctx, row, input.code);
    return {
      ...fromRow(row, await linesOf(ctx, row.id), isStaff(ctx)),
      giftCard: before + held,
    };
  },
});

export const orderRemoveGiftCard = defineOperation({
  name: "order.removeGiftCard",
  description:
    "Take the gift cards off an order nothing has been paid on, before its payment page opens: " +
    "what was kept goes back on them. A guest passes the order's token. Returns the order.",
  input: z.object({
    id: orderId,
    token: z.string().min(1).max(128).optional().describe("A guest's token for the order"),
  }),
  output: orderSchema,
  permission: "records:write",
  risk: "write",
  audiences: ["staff", "customer", "public"],
  hostInternal: true,
  mcp: { expose: false },
  redact: ["token"],
  auditSummary: (output) => ({ id: output.id }),
  async handler(input, ctx) {
    const row = await orderForPaying(ctx, input.id, input.token);
    requireState(row, ["pending"], "changed");
    await takeCardsOff(ctx, row);
    return { ...fromRow(row, await linesOf(ctx, row.id), isStaff(ctx)), giftCard: 0 };
  },
});

export const orderAdjust = defineOperation({
  name: "order.adjust",
  description:
    "Give a discount on a pending order whose payment page has not opened: a percentage or an " +
    "amount, off one line or the whole order, with a reason. Within the limit an admin set it " +
    "applies at once and the order's total drops; above it, the discount waits in the Approvals " +
    "inbox for an admin, and the order cannot be paid until it is decided. An AI's request " +
    "always waits. A discount cannot take an order to nothing. Returns the order.",
  input: adjustInput,
  output: orderSchema,
  permission: "orders:discount",
  risk: "write",
  actors: ["human", "assistant", "mcp"],
  // An AI asks; a person decides (ADR 0480): whatever the preset or the amount.
  alwaysReview: ["assistant", "mcp"],
  // A person's discount over the limit a human admin set waits for an admin.
  reviewWhen: (input, db) => staffDiscountWithinLimit(db, input).then((within) => !within),
  async handler(input, ctx) {
    return repriced(ctx, await giveStaffDiscount(ctx, input.id, input));
  },
});

export const orderUnadjust = defineOperation({
  name: "order.unadjust",
  description:
    "Take a discount off a pending order whose payment page has not opened: the order's total " +
    "goes back up by what it took off. Get the discount's id from order.get. An AI's request " +
    "always waits for an admin. Returns the order.",
  input: z.object({
    id: orderId,
    adjustmentId: z.string().min(1).max(64).describe("The discount to take off (oad_…)"),
  }),
  output: orderSchema,
  permission: "orders:discount",
  risk: "write",
  actors: ["human", "assistant", "mcp"],
  // Raising the price a customer was given, perhaps undoing an admin's approval: an AI asks, a
  // human admin decides (review of PR #380).
  alwaysReview: ["assistant", "mcp"],
  async handler(input, ctx) {
    return repriced(ctx, await removeAdjustment(ctx, input.id, input.adjustmentId));
  },
});

// --- Promo codes on a pending order (stage 34 step 4, ADR 0693) -------------------------------

const codeOutput = orderSchema.extend({ deal: dealSchema, codeApplied: codeAppliedSchema });

/** The order as a change of its code leaves it: its lines' shares are not written yet. */
async function withCode(
  ctx: HandlerContext,
  result: Awaited<ReturnType<typeof changeOrderCode>>,
): Promise<z.infer<typeof codeOutput>> {
  const lines = await linesOf(ctx, result.order.id);
  return {
    ...fromRow(
      result.order,
      lines.map((line) => {
        const now = result.lines.get(line.id);
        return now ? { ...line, ...now } : line;
      }),
      isStaff(ctx),
    ),
    deal: toDeal(result.deal),
    codeApplied: result.codeApplied,
  };
}

export const orderApplyCode = defineOperation({
  name: "order.applyCode",
  description:
    "Put a promo code on a pending order whose payment page has not opened. The host works out " +
    "what it takes off from the discount it names, for the order's own buyer and lines: the " +
    "better for the buyer of the code and any price that applies by itself (a membership's) is the " +
    "deal, and only one deal is on an order (a staff discount may be added on top). A code that " +
    "does not apply is refused with one answer, rule code_not_valid, whatever the reason " +
    "(unknown, ended, used up, not for this buyer or these items), and nothing changes. A code " +
    "never makes an order free. A signed-in customer changes their own orders; a guest passes " +
    "the order's token. Returns the order, its deal and whether the code is it.",
  input: z.object({
    id: orderId,
    token: z.string().min(1).max(128).optional().describe("A guest's token for the order"),
    code: codeSchema,
  }),
  output: codeOutput,
  permission: "records:write",
  risk: "write",
  audiences: ["staff", "customer", "public"],
  // Code guessing (ADR 0940): per caller with discount.check (a guest by the order), and wrong
  // codes counted per caller: 20 in a quarter-hour and that order's codes are refused for 15 minutes.
  publicLimit: { tier: "write", perCaller: { by: "id" }, group: "code", guesses: "code" },
  hostInternal: true,
  mcp: { expose: false },
  redact: ["token"],
  // A code typed is never kept in the audit log (ADR 0699).
  auditRedact: ["code"],
  auditSummary: (output) => ({ id: output.id, total: output.total, deal: output.deal?.kind }),
  async handler(input, ctx) {
    const row = await orderForPaying(ctx, input.id, input.token);
    return withCode(ctx, await changeOrderCode(ctx, row.id, input.code));
  },
});

export const orderRemoveCode = defineOperation({
  name: "order.removeCode",
  description:
    "Take the promo code off a pending order whose payment page has not opened: the order is " +
    "priced again without it (a price that applies by itself, such as a membership's, still does). " +
    "Refused (rule no_code) when the order has no code. A signed-in customer changes their own " +
    "orders; a guest passes the order's token. Returns the order and its deal.",
  input: z.object({
    id: orderId,
    token: z.string().min(1).max(128).optional().describe("A guest's token for the order"),
  }),
  output: codeOutput,
  permission: "records:write",
  risk: "write",
  audiences: ["staff", "customer", "public"],
  hostInternal: true,
  mcp: { expose: false },
  redact: ["token"],
  auditSummary: (output) => ({ id: output.id, total: output.total }),
  async handler(input, ctx) {
    const row = await orderForPaying(ctx, input.id, input.token);
    return withCode(ctx, await changeOrderCode(ctx, row.id, null));
  },
});

// --- Settings ----------------------------------------------------------------------------------

const orderSettings = z.object({
  currency: z
    .string()
    .nullable()
    .describe("The one currency every order is in (ISO 4217). Null: not set, nothing can be sold."),
  expiryMinutes: z.number().describe("Minutes an order nothing has been paid on lasts."),
  minPartPayment: z
    .number()
    .describe("The least a buyer may pay towards a balance, in the currency's minor unit."),
  returnOrigins: z
    .array(z.string())
    .describe("The sites a buyer may be sent back to after paying (https origins)."),
  tax: z
    .boolean()
    .describe(
      "Whether the payment provider calculates tax at checkout (Stripe Tax). Off until a human " +
        "admin turns it on. Prices include tax, so what a buyer pays does not change.",
    ),
  taxCodes: z
    .record(z.string(), z.string())
    .describe("A human admin's product tax code per object, over the one its pack declares."),
  discountLimit: discountLimitSchema.describe(
    "How much staff may take off one order on their own (order.adjust). Above it, a discount " +
      "waits for an admin. Nothing (0) until a human admin sets it.",
  ),
  minCharge: z
    .number()
    .describe(
      "The smallest amount an order can be charged, in minor units (0.50 by default): a " +
        "discount that would leave an order with something to pay but less than this does not " +
        "apply. It stands in for the payment provider's own minimum.",
    ),
  recordedPaymentNotice: z
    .number()
    .describe(
      "Admins are told of a payment recorded by hand (order.recordPayment) for more than this, " +
        "in minor units. 0 until a human admin sets it: every one is told.",
    ),
  creditMonths: z
    .number()
    .nullable()
    .describe("Months until credit put on a person runs out. Null: it never does."),
  giftCardAmounts: z
    .array(z.number())
    .describe("The amounts a gift card is sold for, in minor units. None: gift cards are off."),
  giftCardYears: z.number().describe("Years a gift card lasts from the day it is paid for."),
  creditLimit: z
    .number()
    .describe(
      "How much credit one member of staff may give in 30 days without an admin's approval, in " +
        "minor units.",
    ),
  inApp: z
    .boolean()
    .describe("People pay by card in the phone app, for what they use in person (ADR 2310)"),
});

async function loadSettings(ctx: HandlerContext) {
  return {
    currency: await loadOrderCurrency(ctx.db),
    expiryMinutes: await loadOrderExpiryMinutes(ctx.db),
    minPartPayment: await loadMinPartPayment(ctx.db),
    returnOrigins: await loadReturnOrigins(ctx.db),
    tax: await loadOrderTax(ctx.db),
    taxCodes: await loadOrderTaxCodes(ctx.db),
    discountLimit: await loadDiscountLimit(ctx.db),
    recordedPaymentNotice: await loadRecordedPaymentNotice(ctx.db),
    minCharge: await loadMinCharge(ctx.db),
    creditMonths: await loadCreditMonths(ctx.db),
    giftCardAmounts: await loadGiftCardAmounts(ctx.db),
    giftCardYears: await loadGiftCardYears(ctx.db),
    creditLimit: await loadCreditLimit(ctx.db),
    inApp: await loadPaysInApp(ctx.db),
  };
}

/** Every object for sale that declares a product tax code: what tax at checkout can apply to. */
function taxObjects(codes: Readonly<Record<string, string>>) {
  return listObjects()
    .filter((object) => object.sellable?.tax)
    .map((object) => ({
      object: object.name,
      label: object.label,
      declared: object.sellable?.tax?.code as string,
      code: taxCodeOf(object, codes) as string,
      place: Boolean(object.sellable?.tax?.place),
    }));
}

export const orderSettingsGet = defineOperation({
  name: "order.settings.get",
  description:
    "Get the order settings: the deployment's currency, how long an unpaid order lasts, the " +
    "least a buyer may pay towards a balance, and tax at checkout: whether it is on, and each " +
    "object for sale that declares a product tax code with the code it is taxed at. Read-only.",
  input: z.object({}),
  output: orderSettings.extend({
    taxObjects: z.array(
      z.object({
        object: z.string(),
        label: z.string(),
        declared: z.string().describe("The code its pack declares"),
        code: z.string().describe("The code it is taxed at: an admin's, else the pack's"),
        place: z.boolean().describe("Taxed where it takes place (an in-person event)"),
      }),
    ),
  }),
  permission: "records:read",
  risk: "read",
  mcp: { idempotent: true },
  async handler(_input, ctx) {
    const settings = await loadSettings(ctx);
    return { ...settings, taxObjects: taxObjects(settings.taxCodes) };
  },
});

export const orderSettingsUpdate = defineOperation({
  name: "order.settings.update",
  description:
    "Change the order settings: the currency every order is in, the minutes an unpaid order " +
    "lasts, the least part payment, the sites a buyer may come back to after paying, whether " +
    "the payment provider calculates tax at checkout, the product tax code of an object for " +
    "sale, how much staff may take off an order on their own, or above what a payment recorded " +
    "by hand tells admins, the smallest amount an order can be charged after a discount, when " +
    "credit and gift cards run out, the amounts gift cards are sold for, how much credit " +
    "staff may give without approval, or whether people can pay in the phone app. " +
    "Only what you pass changes. Orders already started keep the currency they were " +
    "started in; turning tax on or off changes only payments made from then on. Admins only, " +
    "and only a human can call it: AI assistants, MCP clients, automations and extensions are " +
    "refused.",
  input: z.object({
    currency: currencySchema.optional(),
    expiryMinutes: orderExpiryMinutesSchema.optional(),
    minPartPayment: minPartPaymentSchema.optional(),
    returnOrigins: returnOriginsSchema
      .optional()
      .describe(
        "Replaces the list of sites a buyer may come back to, e.g. https://shop.example.com",
      ),
    tax: z
      .boolean()
      .optional()
      .describe(
        "Turn tax at checkout on or off. On, the provider taxes each line whose object declares " +
          "a tax code, inside the price, where the org has a tax registration in its account.",
      ),
    taxCodes: taxCodesSchema
      .optional()
      .describe(
        "Replaces the admin's product tax codes, by object (e.g. ticketing.tickettype → " +
          "txcd_50010001). Only objects that declare a tax code may be given one; an object left " +
          "out is taxed at its pack's code.",
      ),
    discountLimit: discountLimitSchema
      .optional()
      .describe(
        "How much staff may take off one order without an admin's approval: at most this " +
          "percentage of the order and at most this amount (minor units), both at once.",
      ),
    minCharge: minChargeSchema
      .optional()
      .describe(
        "The smallest amount an order can be charged (minor units): a discount leaving less does not apply",
      ),
    recordedPaymentNotice: recordedPaymentNoticeSchema
      .optional()
      .describe("Tell admins of a payment recorded by hand for more than this (minor units)"),
    creditMonths: creditMonthsSchema
      .optional()
      .describe("Months until credit given from now on runs out; null for never"),
    giftCardAmounts: giftCardAmountsSchema
      .optional()
      .describe("Replaces the amounts a gift card is sold for (minor units); none turns them off"),
    giftCardYears: giftCardYearsSchema
      .optional()
      .describe("Years a gift card sold from now on lasts, at least 3 (Australian law)"),
    creditLimit: creditLimitSchema
      .optional()
      .describe("Credit one member of staff may give in 30 days without approval (minor units)"),
    inApp: z
      .boolean()
      .optional()
      .describe("Whether people pay by card in the phone app, for what they use in person"),
  }),
  output: orderSettings.extend({ previous: orderSettings }),
  permission: "settings:manage",
  risk: "write",
  actors: ["human"],
  mcp: { expose: false },
  async handler(input, ctx) {
    if (Object.values(input).every((value) => value === undefined)) {
      throw new ValidationError(
        "Pass currency, expiryMinutes, minPartPayment, returnOrigins, tax, taxCodes, discountLimit, recordedPaymentNotice, minCharge, creditMonths, giftCardAmounts, giftCardYears, creditLimit or inApp",
      );
    }
    for (const object of Object.keys(input.taxCodes ?? {})) {
      if (!getObject(object)?.sellable?.tax) {
        throw new ValidationError(
          `${object} declares no tax code, so it is not taxed and cannot be given one`,
          { field: "taxCodes", object },
        );
      }
    }
    const previous = await loadSettings(ctx);
    const next = {
      currency: input.currency ?? previous.currency,
      expiryMinutes: input.expiryMinutes ?? previous.expiryMinutes,
      minPartPayment: input.minPartPayment ?? previous.minPartPayment,
      returnOrigins: input.returnOrigins
        ? [...new Set(input.returnOrigins)]
        : previous.returnOrigins,
      tax: input.tax ?? previous.tax,
      taxCodes: input.taxCodes ?? previous.taxCodes,
      discountLimit: input.discountLimit ?? previous.discountLimit,
      recordedPaymentNotice: input.recordedPaymentNotice ?? previous.recordedPaymentNotice,
      minCharge: input.minCharge ?? previous.minCharge,
      creditMonths: input.creditMonths === undefined ? previous.creditMonths : input.creditMonths,
      giftCardAmounts: input.giftCardAmounts ?? previous.giftCardAmounts,
      giftCardYears: input.giftCardYears ?? previous.giftCardYears,
      creditLimit: input.creditLimit ?? previous.creditLimit,
      inApp: input.inApp ?? previous.inApp,
    };
    const store = (key: string, field: keyof typeof next) => {
      const value = JSON.stringify(next[field]);
      ctx.write(
        ctx.db
          .insertInto("core_settings")
          .values({ key, value, updated_at: ctx.now, updated_by: ctx.user.id })
          .onConflict((oc) =>
            oc.column("key").doUpdateSet({ value, updated_at: ctx.now, updated_by: ctx.user.id }),
          ),
      );
      ctx.recordChange({
        object: "settings",
        id: key,
        action: "update",
        before: { [field]: previous[field] },
        after: { [field]: next[field] },
      });
    };
    if (input.currency !== undefined) store(ORDER_CURRENCY_SETTING, "currency");
    if (input.expiryMinutes !== undefined) store(ORDER_EXPIRY_SETTING, "expiryMinutes");
    if (input.minPartPayment !== undefined) store(ORDER_MIN_PART_SETTING, "minPartPayment");
    if (input.returnOrigins !== undefined) store(ORDER_RETURN_ORIGINS_SETTING, "returnOrigins");
    if (input.tax !== undefined) store(ORDER_TAX_SETTING, "tax");
    if (input.taxCodes !== undefined) store(ORDER_TAX_CODES_SETTING, "taxCodes");
    if (input.discountLimit !== undefined) store(ORDER_DISCOUNT_LIMIT_SETTING, "discountLimit");
    if (input.minCharge !== undefined) store(ORDER_MIN_CHARGE_SETTING, "minCharge");
    if (input.creditMonths !== undefined) store(CREDIT_MONTHS_SETTING, "creditMonths");
    if (input.giftCardAmounts !== undefined) store(GIFT_CARD_AMOUNTS_SETTING, "giftCardAmounts");
    if (input.giftCardYears !== undefined) store(GIFT_CARD_YEARS_SETTING, "giftCardYears");
    if (input.creditLimit !== undefined) store(CREDIT_LIMIT_SETTING, "creditLimit");
    if (input.inApp !== undefined) store(ORDER_IN_APP_SETTING, "inApp");
    if (input.recordedPaymentNotice !== undefined) {
      store(ORDER_RECORDED_NOTICE_SETTING, "recordedPaymentNotice");
    }
    return { ...next, previous };
  },
});

// --- A record made with its order (ADR 0560) ------------------------------------------------------

export const orderStartHeld = defineOperation({
  name: "order.startHeld",
  description:
    "From a pack's tool: make a record that is bought when it is made (a drop-in booking for a " +
    "class) and start its order, in one step. The record is held for the order (a place in the " +
    "class) while it is unpaid, and the host prices it: a caller never sends a price. Paying on " +
    "the provider's page (order.checkout) moves it on; the order expiring unpaid releases it. " +
    "`values` are the record's fields a customer may set (its class); whose it is is the caller, " +
    "or with forPersonId a child staff linked to them. A guest gives their email address and is " +
    "matched to no one until the payment is verified (the answer is the same whatever it matches). The " +
    "record's own rules apply as for the caller's own booking (when booking opens and closes, " +
    "booked by staff only, places left, one per person). A membership's price applies by itself, and " +
    "`code` is a promo code the buyer typed (the better of the two). Returns the order; a guest " +
    "also gets `token`, shown once.",
  input: z.object({
    object: z
      .string()
      .min(1)
      .max(80)
      .describe("The object to make a record of, e.g. bookings.booking"),
    values: z
      .record(z.string().max(80), z.unknown())
      .default({})
      .describe("The record's fields a customer may set, e.g. { class: <id> }"),
    forPersonId: z
      .string()
      .min(1)
      .max(64)
      .optional()
      .describe("A child linked to the signed-in customer to make it for (ADR 0540)"),
    email: z
      .string()
      .trim()
      .max(320)
      .optional()
      .describe("The buyer's address: required for a guest; a signed-in customer passes none"),
    agreements: guestAcceptancesSchema.optional(),
    code: codeSchema.optional(),
    inApp: z
      .boolean()
      .optional()
      .describe(
        "It will be paid for in the phone app: refused for anything used online, and held for " +
          "the pack's own minutes",
      ),
    price: z
      .number()
      .positive()
      .max(1_000_000)
      .optional()
      .describe("The price of one, only from the pack's own tool where its object lets it say"),
  }),
  output: orderSchema.extend({
    recordId: z.string().describe("The record made and held for the order"),
    token: z.string().nullable().describe("A guest's key to this order. Null for everyone else."),
    deal: dealSchema,
    codeApplied: codeAppliedSchema,
  }),
  permission: "records:write",
  risk: "write",
  audiences: ["staff", "customer", "public"],
  // Per caller, with order.start: one count for both (ADR 0940).
  publicLimit: { tier: "write", perCaller: {}, group: "order.start", guesses: "code" },
  hostInternal: true,
  toolOnly: true,
  mcp: { expose: false },
  redact: ["agreements"],
  // A code typed is never kept in the audit log (ADR 0699).
  auditRedact: ["code"],
  auditSummary: (output) => ({ id: output.id, recordId: output.recordId }),
  async handler(input, ctx) {
    const started = await startHeld(ctx, input);
    return {
      ...fromRow(started.row, started.lines.map(toLine), isStaff(ctx)),
      recordId: started.recordId,
      token: started.token,
      deal: toDeal(started.deal),
      codeApplied: started.codeApplied,
    };
  },
});

export const orderReleaseUnsettled = defineOperation({
  name: "order.releaseUnsettled",
  description:
    "Platform use only (the minute cron): release one paid guest drop-in still held for no one " +
    "(an address several People share, not settled by staff) once booking for it has closed: " +
    "its place goes back and its refund is owed, for a person to approve. One record per call.",
  input: z.object({ object: z.string().min(1).max(80), recordId: z.string().min(1).max(64) }),
  output: z.object({ released: z.boolean() }),
  permission: "records:write",
  risk: "write",
  // The host carrying out the class's booking close (COS-51, ADR 0520): never queued from the system.
  hostStep: true,
  actors: ["automation"],
  mcp: { expose: false },
  async handler(input, ctx) {
    return { released: await releaseUnsettledGuest(ctx, input.object, input.recordId) };
  },
});

export const orderRefundDue = defineOperation({
  name: "order.refundDue",
  description:
    "Platform use only (the minute cron): ask for a refund the host owes, recorded when a record " +
    "bought with its order (a drop-in booking) was cancelled in time or by the business. Asks as " +
    "order.refund does: nothing is sent; each refund waits in the Approvals inbox for a person " +
    "with the refund permission (an AI can never approve one).",
  input: z.object({ id: z.string().min(1).max(64) }),
  output: z.object({
    state: z.enum(["asked", "skipped"]),
    refunds: z.array(
      z.object({
        id: z.string(),
        paymentRef: z.string(),
        amount: z.number(),
        pendingActionId: z.string().nullable(),
      }),
    ),
    note: z.string().nullable(),
  }),
  permission: "orders:refund",
  // As order.refund: the refund is the gatekeeper's outbound action, reviewed on its own, always.
  risk: "outbound",
  bookkeeping: true,
  actors: ["automation"],
  mcp: { expose: false },
  async handler(input, ctx) {
    return requestDueRefund(ctx, input.id);
  },
});

export const orderOperations = [
  orderUseCredit,
  orderRefundAsCredit,
  orderApplyGiftCard,
  orderRemoveGiftCard,
  orderStart,
  orderTakeFree,
  orderQuote,
  orderDeliveryGet,
  orderStartHeld,
  orderRefundDue,
  orderReleaseUnsettled,
  orderGet,
  orderList,
  orderView,
  orderCancel,
  orderExtendBalanceDue,
  orderSetPerson,
  orderOverdue,
  orderCheckout,
  orderInApp,
  orderStartInApp,
  orderPayInApp,
  orderChargeSavedCard,
  orderInAppState,
  orderLetGo,
  orderToPay,
  orderApplyPaymentEvent,
  orderExpireDue,
  orderUpfrontSweep,
  orderPaidLate,
  orderHonourLate,
  orderRefund,
  orderPayments,
  orderRecordPayment,
  orderReversePayment,
  orderRecordRefund,
  orderAdjust,
  orderUnadjust,
  orderApplyCode,
  orderRemoveCode,
  orderSettingsGet,
  orderSettingsUpdate,
] as const;

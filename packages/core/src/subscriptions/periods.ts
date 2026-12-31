// An order per paid period (stage 32a, decision 3, ADR 0486). When the provider says a period's
// invoice is paid, the host writes a `core_order` born paid: created `pending` and moved to `paid`
// by the host in one batch, from the verified event, with one line for the plan, the period's
// dates, the provider's tax figures and its invoice and payment references. So revenue,
// `rec_order`, tax reports, the confirmation email, refunds and the dashboards stay one path.
//
// - An invoice with nothing paid (a trial's, a free continuation's) is no order.
// - One invoice is one order, however often or by whichever event it is reported (the unique
//   index on core_order (provider, invoice_ref) holds it under two deliveries at once).
// - Money paid never vanishes from orders. A period paid other than as agreed (less: a coupon or
//   the customer's balance; more; or in another currency, or on a subscription whose terms were
//   changed at the provider) is an order for what was actually paid, flagged (`period_flag`), and
//   staff are told once for the subscription.
// - Joining fees and charges that waited for this payment (stage 160, ADRs 2200 and 2201) are lines
//   of their own after the plan's: what is left once they are counted is what the plan was paid,
//   and only that is compared with what was agreed. An order of fees alone (a free start) covers no
//   period.
// - The provider's tax is kept only for a subscription opened with tax, and only while it fits
//   (no more than what was paid), as for a checkout (ADR 0479).
import { sql } from "kysely";
import { getObject } from "../fields/index.ts";
import { orderObject } from "../fields/order.ts";
import { newId } from "../ids.ts";
import { notifyStatements } from "../notifications/send.ts";
import { type HandlerContext, recordHostChange } from "../operation.ts";
import type { PaymentsEvent, ProviderInvoice } from "../orders/gateway.ts";
import { hashOrderToken, newOrderToken } from "../orders/guests.ts";
import { changeOrder, formatMoney, type OrderRow, orderSnapshot } from "../orders/orders.ts";
import { splitInProportion } from "../orders/tax.ts";
import { type InvoiceExtras, NO_EXTRAS } from "../owing/owed.ts";
import { applyTransition } from "../records/lifecycle.ts";
import { takeOffs } from "../rewards/offs.ts";
import { offOf } from "./deals.ts";
import type { SubscriptionRow } from "./events.ts";
import { FEE_LINE } from "./fees.ts";
import { readableInstant } from "./trial.ts";

type SubscriptionEvent = Extract<PaymentsEvent, { kind: "subscription" }>;

/**
 * What a period is paid on: a subscription, or (id null) the terms of a checkout whose provider
 * subscription was not made here because it was not as agreed.
 */
export type PeriodTerms = Omit<SubscriptionRow, "id"> & { id: string | null };

export type PeriodFlag = "paid_less" | "paid_more" | "not_as_agreed";

export interface PaidPeriod {
  outcome: "period_paid" | "period_flagged" | "period_duplicate" | "period_free";
  orderId: string | null;
  confirmation: { orderId: string; token: string } | null;
}

/** A paid invoice that is not one whole period, and that the host agreed or asked for. */
export interface ExpectedPart {
  title: string;
  planId: string;
  /** When the days it pays for are over, when that is not the invoice's period's end. */
  until?: string;
}

/** Why a paid invoice is not as agreed, or null when it is. */
export function periodFlag(
  terms: Pick<PeriodTerms, "amount" | "currency">,
  invoice: Pick<ProviderInvoice, "amountPaid" | "currency">,
  termsChanged: boolean,
): PeriodFlag | null {
  if (termsChanged || invoice.currency !== terms.currency) return "not_as_agreed";
  if (invoice.amountPaid < terms.amount) return "paid_less";
  if (invoice.amountPaid > terms.amount) return "paid_more";
  return null;
}

/** What of a paid invoice was for the plan, once its fees are counted. */
export function planPart(
  invoice: Pick<ProviderInvoice, "amountPaid">,
  extras: Pick<InvoiceExtras, "total">,
): number {
  return Math.max(0, invoice.amountPaid - extras.total);
}

/** As `periodFlag`, of an invoice with fees: fees alone are as agreed when the plan started free. */
function paidFlag(
  sub: Pick<PeriodTerms, "amount" | "currency">,
  invoice: ProviderInvoice,
  extras: InvoiceExtras,
  termsChanged: boolean,
): PeriodFlag | null {
  const plan = planPart(invoice, extras);
  const flag = periodFlag(sub, { amountPaid: plan, currency: invoice.currency }, termsChanged);
  return flag === "paid_less" && extras.total > 0 && invoice.amountPaid === extras.total
    ? null
    : flag;
}

const FLAG_WORDS: Record<PeriodFlag, string> = {
  paid_less: "less than its price (a coupon or the payer's balance at the provider, say)",
  paid_more: "more than its price",
  not_as_agreed: "on terms that are not the ones agreed",
};

/**
 * Writes the paid order for one paid invoice, in the calling batch. `termsChanged`: the
 * subscription's price, currency or interval is no longer what was agreed at the provider.
 */
export async function recordPaidPeriod(
  ctx: HandlerContext,
  sub: PeriodTerms,
  event: SubscriptionEvent,
  invoice: ProviderInvoice,
  termsChanged = false,
  /**
   * Part of a period the host asked for (stage 32b): an upgrade's prorated charge, the first
   * period after a pause, the days before a shared payment day or before the price moves. Recorded for what was paid, with this title and plan, not flagged.
   */
  part: ExpectedPart | null = null,
  /** What it carries beside the plan: joining fees and waiting charges. */
  extras: InvoiceExtras = NO_EXTRAS,
): Promise<PaidPeriod> {
  const none = (outcome: PaidPeriod["outcome"], orderId: string | null = null): PaidPeriod => ({
    outcome,
    orderId,
    confirmation: null,
  });
  const take = (orderId: string | null) => {
    if (extras.offs.length) {
      ctx.write(...takeOffs(ctx, extras.offs, { invoiceRef: invoice.ref, orderId }));
    }
    if (!extras.charges.length) return;
    ctx.write(
      ctx.db
        .updateTable("core_pending_charge")
        .set({
          state: "taken",
          settled_at: ctx.now,
          invoice_ref: invoice.ref,
          order_id: orderId,
        })
        .where(
          "id",
          "in",
          extras.charges.map((c) => c.id),
        )
        .where("state", "=", "waiting"),
    );
  };
  if (invoice.amountPaid === 0) {
    // Settled from the payer's balance at the provider: nothing is waiting any more.
    if (invoice.status === "paid") take(null);
    return none("period_free");
  }
  const seen = await ctx.db
    .selectFrom("core_order")
    .select("id")
    .where("provider", "=", event.provider)
    .where("invoice_ref", "=", invoice.ref)
    .executeTakeFirst();
  if (seen) return none("period_duplicate", seen.id);

  const amount = invoice.amountPaid;
  const currency = invoice.currency;
  const plan = planPart(invoice, extras);
  const flag = part ? null : paidFlag(sub, invoice, extras, termsChanged);
  // Only a taxed subscription's figure is kept, as the provider said it, and only while it fits.
  const tax = sub.tax_code && invoice.tax && invoice.tax.amount <= amount ? invoice.tax : null;
  // The usual price and the one offer that came off it, by name (stage 170).
  const off = part || flag || plan <= 0 ? null : await offOf(ctx.db, sub, plan);
  const id = newId("order");
  const lineId = newId("orderLine");
  // What a reward took off comes off the plan's line (ADR 2491).
  const rewarded = Math.min(extras.off, plan);
  const planPaid = plan - rewarded;
  // What the plan was paid, then each fee. Paid less than the fees alone: each its share of it.
  const fees = extras.lines.map((line) => line.amount);
  const forFees = amount - planPaid;
  const extraAmounts =
    forFees === fees.reduce((sum, one) => sum + one, 0) ? fees : splitInProportion(forFees, fees);
  const lines = [
    ...(planPaid > 0
      ? [
          {
            object_type: sub.plan_object,
            record_id: part?.planId ?? sub.plan_id,
            title: part?.title ?? sub.plan_title,
            amount: planPaid,
          },
        ]
      : []),
    ...extras.lines.map((line, i) => ({
      object_type: FEE_LINE,
      record_id: line.recordId,
      title: line.title,
      amount: extraAmounts[i] ?? 0,
    })),
  ].filter((line) => line.amount > 0);
  const lineTax = tax
    ? splitInProportion(
        tax.amount,
        lines.map((line) => line.amount),
      )
    : [];
  const pending: OrderRow = {
    id,
    person_id: sub.payer_person_id,
    email: sub.email,
    currency,
    total: amount,
    paid: 0,
    state: "pending",
    pay: "full",
    deposit: null,
    balance_due_at: null,
    // Never pending past this batch: nothing can expire it.
    expires_at: null,
    placed_as: sub.placed_as,
    provider: event.provider,
    provider_ref: null,
    access_hash: null,
    access_until: null,
    email_link_hash: null,
    refunded: 0,
    tax_amount: 0,
    tax_refunded: 0,
    tax_country: null,
    subscription_id: sub.id,
    period_start: plan > 0 ? invoice.periodStart : null,
    // Days charged by the day end when they do, not when a whole period would.
    period_end: plan > 0 ? (part?.until ?? invoice.periodEnd) : null,
    invoice_ref: invoice.ref,
    period_flag: flag,
    paid_at: null,
    // The provider's own time for the payment (its verified event's), for cooling off (ADR 0647).
    provider_paid_at: readableInstant(event.occurredAt),
    cancelled_at: null,
    refunded_at: null,
    created_at: ctx.now,
    updated_at: ctx.now,
    version: 0,
    discount: planPaid > 0 ? (off?.amount ?? 0) + rewarded : 0,
    channel: null,
    invoice_id: null,
    credited: 0,
    location: null,
    sold_at: null,
    for_person_id: sub.holder_person_id === sub.payer_person_id ? null : sub.holder_person_id,
  };
  const order = getObject("order") ?? orderObject;
  // Created as the host, then paid as the host: two history rows, one batch.
  const started = await applyTransition(ctx, order, id, null, { state: "pending" }, { by: "host" });
  ctx.write(
    ctx.db.insertInto("core_order").values({
      ...pending,
      // Where the member calls home the day it is paid (ADR 2284); null reads as the main one.
      location: sql<string>`(SELECT location_id FROM core_person_location WHERE person_id = ${sub.holder_person_id ?? sub.payer_person_id})`,
    }),
    ...lines.map((line, position) => {
      // The plan's line shows its usual price and the offer that came off it.
      const taken = planPaid > 0 && position === 0 ? (off?.amount ?? 0) + rewarded : 0;
      return ctx.db.insertInto("core_order_line").values({
        id: position === 0 ? lineId : newId("orderLine"),
        order_id: id,
        position,
        object_type: line.object_type,
        record_id: line.record_id,
        title: line.title,
        quantity: 1,
        unit_price: line.amount + taken,
        line_total: line.amount + taken,
        line_discount: taken,
        created_at: ctx.now,
        ...(tax ? { tax_amount: lineTax[position] ?? 0, tax_code: sub.tax_code } : {}),
      });
    }),
    ...started.history,
    ...(rewarded > 0 && planPaid > 0
      ? [
          ctx.db.insertInto("core_order_adjustment").values({
            id: newId("orderAdjustment"),
            order_id: id,
            line_id: lineId,
            kind: "referral",
            source_object: "reward",
            source_id: extras.offs[0]?.reward_id ?? null,
            amount: rewarded,
            created_at: ctx.now,
          }),
        ]
      : []),
    ...(off && planPaid > 0
      ? [
          ctx.db.insertInto("core_order_adjustment").values({
            id: newId("orderAdjustment"),
            order_id: id,
            line_id: lineId,
            kind: off.kind,
            source_object: off.object,
            source_id: off.id,
            percent: off.percent,
            amount: off.amount,
            created_at: ctx.now,
          }),
        ]
      : []),
    ctx.db.insertInto("core_order_payment").values({
      provider: event.provider,
      event_id: event.eventId,
      order_id: id,
      amount,
      currency,
      outcome: "applied",
      payment_ref: invoice.paymentRef,
      invoice_ref: invoice.ref,
      received_at: ctx.now,
      ...(tax ? { tax_amount: tax.amount, tax_country: tax.country } : {}),
    }),
  );
  recordHostChange(ctx, { object: "order", id, action: "create", after: orderSnapshot(pending) });
  take(id);
  if (flag) {
    const notice = await notifyStatements(
      ctx.db,
      {
        to: [{ role: "admin" }],
        type: "system.message",
        title: "A subscription period was paid other than as agreed",
        body:
          `Invoice ${invoice.ref} (${sub.id ? `subscription ${sub.id}` : `provider subscription ${event.subscription.ref}`}) ` +
          `was paid ${formatMoney(amount, currency)}, ${FLAG_WORDS[flag]}; the subscription is ` +
          `${formatMoney(sub.amount, sub.currency)}. It is recorded as order ${id}, flagged. ` +
          "Check it with the provider.",
        link: { kind: "record", object: "order", id },
        // Once for the subscription (or the provider's subscription), not once per period.
        dedupeKey: `subscription.period_flag:${event.provider}:${sub.id ?? event.subscription.ref}`,
        source: { actor: "system" },
      },
      ctx.now,
    );
    ctx.write(...notice.statements);
  }
  // The confirmation email's own way back to this one order (ADR 0428), as for any paid order.
  const token = sub.email ? newOrderToken() : null;
  await changeOrder(
    ctx,
    pending,
    "paid",
    {
      paid: amount,
      paid_at: ctx.now,
      ...(tax ? { tax_amount: tax.amount, tax_country: tax.country } : {}),
    },
    // The host's move: a verified invoice of the provider's said this period is paid.
    "host",
  );
  if (token) {
    ctx.write(
      ctx.db
        .updateTable("core_order")
        .set({ email_link_hash: await hashOrderToken(token) })
        .where("id", "=", id),
    );
  }
  return {
    outcome: flag ? "period_flagged" : "period_paid",
    orderId: id,
    confirmation: token ? { orderId: id, token } : null,
  };
}

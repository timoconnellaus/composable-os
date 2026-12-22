// What a subscription's payer is shown about its payments (ADR 1750): each paid period, from the
// order the host wrote for it (periods.ts), and, while a payment is failing, since when and when
// what it gives stops (`failing_since` plus PAST_DUE_GRACE_DAYS, as access.ts counts it). Nothing
// is stored for this: both are facts the host already holds. The card, the provider's next try
// and its number of tries stay the provider's.
import type { HandlerContext } from "../operation.ts";
import { loadSubscriptionRow } from "./events.ts";
import { PAST_DUE_GRACE_DAYS } from "./sweep.ts";

const DAY = 86_400_000;

export interface SubscriptionPayment {
  orderId: string;
  paidAt: string;
  amount: number;
  refunded: number;
  currency: string;
  periodStart: string | null;
  periodEnd: string | null;
}

export interface SubscriptionPayments {
  payments: SubscriptionPayment[];
  failing: { since: string; accessUntil: string; amount: number; currency: string } | null;
}

const instant = (value: unknown) => new Date(value as string | Date).toISOString();

/**
 * The newest `limit` paid periods of one subscription and whether a payment is failing. Read
 * through the seam first: a customer's own only, anyone else's is not found.
 */
export async function subscriptionPayments(
  ctx: HandlerContext,
  id: string,
  limit: number,
): Promise<SubscriptionPayments> {
  await ctx.records.get("subscription", id);
  // The period orders through the seam too: a customer's own orders only (the payer's).
  const [row, orders] = await Promise.all([
    loadSubscriptionRow(ctx.db, id),
    ctx.records.list("order", {
      filter: {
        and: [
          { field: "subscriptionId", op: "eq", value: id },
          { field: "paid", op: "gt", value: 0 },
        ],
      },
      sort: { field: "createdAt", direction: "desc" },
      limit,
    }),
  ]);
  const failing =
    (row.state === "past_due" || row.state === "unpaid") && row.failing_since
      ? {
          since: instant(row.failing_since),
          accessUntil: new Date(
            Date.parse(instant(row.failing_since)) + PAST_DUE_GRACE_DAYS * DAY,
          ).toISOString(),
          amount: row.amount,
          currency: row.currency,
        }
      : null;
  return {
    payments: orders.items.map(({ id: orderId, values: o }) => ({
      orderId,
      paidAt: instant(o.paidAt ?? o.createdAt),
      amount: Number(o.paid),
      refunded: Number(o.refunded ?? 0),
      currency: String(o.currency),
      periodStart: o.periodStart ? instant(o.periodStart) : null,
      periodEnd: o.periodEnd ? instant(o.periodEnd) : null,
    })),
    failing,
  };
}

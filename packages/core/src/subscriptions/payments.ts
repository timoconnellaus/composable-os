// What a subscription's payer is shown about its payments (ADR 1750): each paid period, from the
// order the host wrote for it (periods.ts), and, while a payment is failing, since when and when
// what it gives stops (`failing_since` plus PAST_DUE_GRACE_DAYS, as access.ts counts it). Nothing
// is stored for this: both are facts the host already holds. The card, the provider's next try
// and its number of tries stay the provider's.
import { sql } from "kysely";
import type { HandlerContext } from "../operation.ts";
import { loadSubscriptionRow } from "./events.ts";
import { PAST_DUE_GRACE_DAYS } from "./sweep.ts";

const DAY = 86_400_000;
/** When the provider says it was paid; the host's own moment for an order it has none for. */
const PAID_AT = sql<string>`coalesce(o.provider_paid_at, o.paid_at, o.created_at)`;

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
  const [row, orders] = await Promise.all([
    loadSubscriptionRow(ctx.db, id),
    ctx.db
      .selectFrom("core_order as o")
      .select([
        "o.id",
        "o.paid",
        "o.refunded",
        "o.currency",
        "o.period_start",
        "o.period_end",
        PAID_AT.as("paid_at"),
      ])
      .where("o.subscription_id", "=", id)
      .where("o.paid", ">", 0)
      .orderBy(PAID_AT, "desc")
      .orderBy("o.id", "desc")
      .limit(limit)
      .execute(),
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
    payments: orders.map((o) => ({
      orderId: o.id,
      paidAt: instant(o.paid_at),
      amount: o.paid,
      refunded: o.refunded,
      currency: o.currency,
      periodStart: o.period_start ? instant(o.period_start) : null,
      periodEnd: o.period_end ? instant(o.period_end) : null,
    })),
    failing,
  };
}

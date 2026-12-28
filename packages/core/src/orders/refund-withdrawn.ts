// A record whose order was owed a refund, and that takes its place again (stage 173, ADR 2331): a
// paid class whose place was given away, and the person let in after all. They have what they paid
// for, so the refund is not owed any more. One the host has not asked for yet goes with the move, in
// its batch. One already asked for may be paid out at any moment, so the move is refused: they pay
// again, or a person rejects the refund first.
import { sql } from "kysely";
import { ConflictError } from "../errors.ts";
import type { HandlerContext } from "../operation.ts";
import type { OrderRow } from "./orders.ts";
import { refundablePayments } from "./refunds.ts";

/** A refund nobody has been asked for, or that came to nothing. */
const NOT_ASKED = ["due", "lapsed", "skipped"] as const;

export async function withdrawRefund(ctx: HandlerContext, order: OrderRow): Promise<void> {
  if (order.state !== "paid" && order.state !== "refunded") return;
  const [owed, payments] = await Promise.all([
    ctx.db
      .selectFrom("core_sellable_refund_due")
      .select("state")
      .where("order_id", "=", order.id)
      .where("payment_ref", "is", null)
      .executeTakeFirst(),
    refundablePayments(ctx, order.id, "applied"),
  ]);
  const gone = payments.length > 0 && payments.every((p) => p.refundable <= 0);
  if (
    order.state === "refunded" ||
    gone ||
    (owed && !NOT_ASKED.some((state) => state === owed.state))
  ) {
    throw new ConflictError("What was paid for it is being refunded, or has been", {
      rule: "refunded",
      order: order.id,
    });
  }
  if (!owed) return;
  ctx.write(
    ctx.db
      .deleteFrom("core_sellable_refund_due")
      .where("order_id", "=", order.id)
      .where("payment_ref", "is", null)
      .where("state", "in", [...NOT_ASKED]),
    // Asked for between the read and this write: the whole move fails, and can be looked at again.
    sql`INSERT INTO core_write_guard (kind, object_type, record_id, expected)
      SELECT 'unmoved', 'order', CAST(${order.id} AS text), -1 WHERE EXISTS (
        SELECT 1 FROM core_sellable_refund_due WHERE order_id = ${order.id} AND payment_ref IS NULL
      )`.compile(ctx.db),
  );
}

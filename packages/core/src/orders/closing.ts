// Whether an order whose money has all gone back is over (stage 183, ADR 2434).
import type { CoreDatabase } from "@composable-os/db";
import type { Kysely } from "kysely";
import type { OrderRow } from "./orders.ts";

/**
 * An order is `refunded` once everything paid on it has gone back, which voids what it gave. Not when
 * all that went back was for places given up and somebody on it is still going: they keep theirs.
 */
export async function allGivenBack(
  db: Kysely<CoreDatabase>,
  row: OrderRow,
  refunded: number,
): Promise<boolean> {
  if (row.state !== "paid" || refunded < row.paid) return false;
  const going = await db
    .selectFrom("core_order_person")
    .select("id")
    .where("order_id", "=", row.id)
    .where("state", "=", "going")
    .limit(1)
    .executeTakeFirst();
  if (!going) return true;
  const { sum } = await db
    .selectFrom("core_pull_out")
    .select((eb) => eb.fn.sum("amount").as("sum"))
    .where("order_id", "=", row.id)
    .where("gives", "!=", "nothing")
    .executeTakeFirstOrThrow();
  return Number(sum ?? 0) < refunded;
}

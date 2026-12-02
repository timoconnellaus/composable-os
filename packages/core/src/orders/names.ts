// An order as staff name it (U14, U34.1, R5): an order has no name of its own and the business
// has no order numbers, so staff know it by who bought what: "Jess Tran · Ten-class pass", or
// "Jess Tran · 3 items". Its id is never its name. The day it was placed is beside it on every
// screen that lists orders, in the viewer's own format, so it is not in these words.
import type { CoreDatabase } from "@composable-os/db";
import type { Kysely } from "kysely";
import { jsonList } from "../records/common.ts";

/** What an order's name is made from: whose it is. */
export interface OrderNameSource {
  id: string;
  personId: string | null;
  email: string | null;
}

/** One order's name and its buyer's. */
export interface OrderName {
  /** "Jess Tran · Ten-class pass": the buyer and what was bought. */
  title: string;
  /** The buyer's name: the person's, else the address the order was placed with; null: neither. */
  buyerName: string | null;
}

/** What was bought, in words: the one line's title ("2 × Ten-class pass"), or "3 items". */
export function boughtWords(lines: readonly { title: string; quantity: number }[]): string | null {
  if (!lines.length) return null;
  const count = lines.reduce((sum, line) => sum + Math.max(line.quantity, 1), 0);
  const [only] = lines;
  if (lines.length === 1 && only)
    return only.quantity > 1 ? `${only.quantity} × ${only.title}` : only.title;
  return `${count} items`;
}

/** An order's name from its buyer's name and its lines. */
export function orderTitle(
  buyerName: string | null,
  lines: readonly { title: string; quantity: number }[],
): string {
  const bought = boughtWords(lines);
  return [buyerName ?? "A guest", bought ?? "Nothing yet"].join(" · ");
}

/** The names of `orders`, by id, in two reads whatever their number. */
export async function orderNames(
  db: Kysely<CoreDatabase>,
  orders: readonly OrderNameSource[],
): Promise<Map<string, OrderName>> {
  const out = new Map<string, OrderName>();
  if (!orders.length) return out;
  const personIds = [...new Set(orders.flatMap((o) => (o.personId ? [o.personId] : [])))];
  const [people, lines] = await Promise.all([
    personIds.length
      ? db
          .selectFrom("core_person")
          .select(["id", "display_name"])
          .where("id", "in", jsonList(personIds))
          .execute()
      : Promise.resolve([]),
    db
      .selectFrom("core_order_line")
      .select(["order_id", "title", "quantity"])
      .where("order_id", "in", jsonList(orders.map((o) => o.id)))
      .orderBy("order_id")
      .orderBy("position")
      .execute(),
  ]);
  const nameOf = new Map(people.map((p) => [p.id, p.display_name]));
  const linesOf = new Map<string, { title: string; quantity: number }[]>();
  for (const line of lines) {
    const list = linesOf.get(line.order_id) ?? [];
    list.push({ title: line.title, quantity: line.quantity });
    linesOf.set(line.order_id, list);
  }
  for (const order of orders) {
    const person = order.personId ? nameOf.get(order.personId)?.trim() : undefined;
    const buyerName = person || order.email || null;
    out.set(order.id, { buyerName, title: orderTitle(buyerName, linesOf.get(order.id) ?? []) });
  }
  return out;
}

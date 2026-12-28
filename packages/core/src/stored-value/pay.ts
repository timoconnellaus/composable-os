// Credit and gift cards paying for orders (stage 155, ADR 2151).
//
// - Opening a payment page holds the credit it will use, and the page asks for the rest. The hold
//   stays until the order is paid or closes, so whichever of an order's pages is paid, the amount
//   it was opened with still matches.
// - When nothing is left to pay, the credit pays at once and no page opens.
// - Whose credit: the order's Person's, when it is that Person who is paying; for a drop-in made
//   for their child, the child's first. A guest never uses a Person's credit, whatever address
//   they typed: a guest uses a gift card's code. Staff use it for the person in front of them.
// - Never for a plan (its price is the payment provider's to collect), an invoice, or a gift card.
import type { CoreDatabase } from "@composable-os/db";
import type { Kysely } from "kysely";
import { ConflictError } from "../errors.ts";
import { getObject } from "../fields/index.ts";
import type { HandlerContext } from "../operation.ts";
import type { OrderRow } from "../orders/orders.ts";
import { loadMinCharge } from "../orders/settings.ts";
import { type MoveHook, onRecordMove } from "../records/move-hooks.ts";
import { isLiveDependant } from "../visibility/guardians.ts";
import { availableLots, type Draw, drawn, heldFor, hold, release, spend, take } from "./ledger.ts";

type Db = Kysely<CoreDatabase>;

/** The object type of an order's line that is a gift card (ADR 2152). Not a registry object. */
export const GIFT_CARD_LINE = "giftCard";

/**
 * Whether what an order is for is a plan: credit pays for no plan yet (piece 20 takes it off the
 * next payment). The one place to say so of a new way to sell a plan.
 */
const isPlan = (object: string) => Boolean(getObject(object)?.sellable?.recurring);

/** Why credit cannot pay for this order, or null when it can. */
export async function creditRefused(
  db: Db,
  row: Pick<OrderRow, "id" | "invoice_id" | "subscription_id">,
): Promise<"invoice" | "plan" | "gift_card" | null> {
  if (row.invoice_id) return "invoice";
  if (row.subscription_id) return "plan";
  const lines = await db
    .selectFrom("core_order_line")
    .select("object_type")
    .where("order_id", "=", row.id)
    .execute();
  if (lines.some((l) => l.object_type === GIFT_CARD_LINE)) return "gift_card";
  return lines.some((l) => isPlan(l.object_type)) ? "plan" : null;
}

/** The stored value rows of `people`, in their order: their own credit, never a gift card. */
export async function creditRowsOf(
  db: Db,
  people: readonly string[],
  currency: string,
): Promise<string[]> {
  if (!people.length) return [];
  const rows = await db
    .selectFrom("core_stored_value")
    .select(["id", "person_id", "main"])
    .where("kind", "=", "credit")
    .where("person_id", "in", [...people])
    .where("currency", "=", currency)
    .execute();
  return rows
    .sort(
      (a, b) =>
        people.indexOf(a.person_id as string) - people.indexOf(b.person_id as string) ||
        Number(a.main) - Number(b.main) ||
        a.id.localeCompare(b.id),
    )
    .map((r) => r.id);
}

/** Whose credit may pay for `row` on this call, first used first. Empty: nobody's. */
async function payers(ctx: HandlerContext, row: OrderRow): Promise<string[]> {
  const caller = ctx.principal;
  if (!row.person_id) return [];
  const staff = caller.kind === "staff" && ctx.actor === "human";
  const own = caller.kind === "customer" && caller.personId === row.person_id;
  if (!staff && !own) return [];
  const { movedRecords } = await import("../orders/moves.ts");
  const people = new Set<string>();
  for (const moved of await movedRecords(ctx, row.id)) {
    if (!moved.personId || moved.personId === row.person_id) continue;
    if (await isLiveDependant(ctx.db, row.person_id, moved.personId)) people.add(moved.personId);
  }
  return [...people, row.person_id];
}

/** The credit that may pay for `row` on this call and is not held for anything. */
export async function creditFor(ctx: HandlerContext, row: OrderRow): Promise<Draw[]> {
  if (await creditRefused(ctx.db, row)) return [];
  const people = await payers(ctx, row);
  return availableLots(ctx.db, await creditRowsOf(ctx.db, people, row.currency), ctx.now);
}

/**
 * How much of `charge` credit of `have` pays: all it can, but never leaving a card payment smaller
 * than `least`, the least that can be charged.
 */
export function creditTowards(charge: number, have: number, least: number): number {
  const credit = Math.min(charge, have);
  const rest = charge - credit;
  return rest > 0 && rest < least ? Math.max(0, charge - least) : credit;
}

export interface CreditPlan {
  /** What credit pays of the charge. */
  credit: number;
  /** What must be held as well as what the order holds already. */
  extra: Draw[];
}

/**
 * What of `charge` credit pays: what the order holds already, then the payer's own.
 */
export async function planCredit(
  ctx: HandlerContext,
  row: OrderRow,
  charge: number,
  /** `own`: the payer's credit too; `held`: only what the order holds; `cards`: only gift cards. */
  use: "own" | "held" | "cards",
): Promise<CreditPlan> {
  const all = await heldFor(ctx.db, row.id);
  const held = use === "cards" ? all.filter((h) => h.card) : all;
  const own = use === "own" ? await creditFor(ctx, row) : [];
  const credit = creditTowards(charge, drawn(held) + drawn(own), await loadMinCharge(ctx.db));
  return { credit, extra: take(own, Math.max(0, credit - drawn(held))) };
}

/** Holds what a payment page is opened with. */
export function holdCredit(ctx: HandlerContext, row: OrderRow, plan: CreditPlan): void {
  hold(ctx, row.id, plan.extra);
}

/**
 * Spends `amount` of credit on an order as it is paid: what it holds first, then `extra`. When the
 * payment settles the order (`closes`), anything else held goes back.
 */
export async function spendCredit(
  ctx: HandlerContext,
  row: OrderRow,
  amount: number,
  options: { extra?: readonly Draw[]; closes: boolean; byUser?: string | null },
): Promise<void> {
  const held = await heldFor(ctx.db, row.id);
  const fromHeld = take(held, amount);
  const fromExtra = take(options.extra ?? [], amount - drawn(fromHeld));
  if (drawn(fromHeld) + drawn(fromExtra) !== amount) {
    throw new ConflictError("There is not that much credit left. Look again.", {
      rule: "credit_short",
      order: row.id,
    });
  }
  release(ctx, row.id, options.closes ? held : fromHeld);
  if (amount > 0) {
    spend(ctx, row.id, row.currency, [...fromHeld, ...fromExtra], options.byUser ?? null);
  }
}

/** Gives back all an order holds: it closed unpaid, or its holds went stale. */
export async function releaseHolds(ctx: HandlerContext, orderId: string): Promise<number> {
  const held = await heldFor(ctx.db, orderId);
  release(ctx, orderId, held);
  return drawn(held);
}

/**
 * The credit a late payment's page was opened with, taken again from where it was held, when staff
 * honour the payment (orders/late.ts). Null when it has been used for something else since.
 */
export async function creditAgain(
  ctx: HandlerContext,
  row: OrderRow,
  amount: number,
): Promise<Draw[] | null> {
  const from = await ctx.db
    .selectFrom("core_stored_value_entry")
    .select("stored_value_id")
    .distinct()
    .where("order_id", "=", row.id)
    .where("kind", "=", "hold")
    .execute();
  const lots = await availableLots(
    ctx.db,
    from.map((f) => f.stored_value_id),
    ctx.now,
  );
  const draws = take(lots, amount);
  return drawn(draws) === amount ? draws : null;
}

/** What credit and gift cards have paid on an order, and what is held for it. */
export async function creditOn(
  db: Db,
  orderId: string,
): Promise<{ used: number; held: number; giftCard: number }> {
  const used = await db
    .selectFrom("core_order_payment")
    .select((eb) => eb.fn.coalesce(eb.fn.sum<number>("amount"), eb.val(0)).as("sum"))
    .where("order_id", "=", orderId)
    .where("method", "=", "stored_value")
    .executeTakeFirst();
  const held = await heldFor(db, orderId);
  return {
    used: Number(used?.sum ?? 0),
    held: drawn(held),
    giftCard: drawn(held.filter((h) => h.card)),
  };
}

const orderCredit: MoveHook = async (ctx, move) => {
  const from = move.from?.id ?? null;
  // Closed unpaid, or with a balance owing: what was held for it goes back.
  if (
    (move.to.id === "expired" || move.to.id === "cancelled") &&
    (from === "pending" || from === "part_paid")
  ) {
    await releaseHolds(ctx, move.id);
  }
};

onRecordMove("order", orderCredit);

// The ledger of money the business holds for people (stage 155, ADR 2150): one `credit` row a
// Person and currency, and one row a gift card. Every change is a `core_stored_value_entry`, which
// the database adds to the balance and to the amount ("lot") it draws on, and refuses when either
// would go below zero. This module is the only writer of entries.
//
// A call plans its entries from what it read. Two at once may both plan on the same money: the
// second one's batch fails in the database (`core_stored_value_short`), never here.
import type { CoreDatabase, CoreStoredValueEntryTable } from "@composable-os/db";
import { type Insertable, type Kysely, sql } from "kysely";
import { newId } from "../ids.ts";
import type { HandlerContext } from "../operation.ts";
import { jsonList } from "../records/common.ts";

type Db = Kysely<CoreDatabase>;
type Rule = CoreStoredValueEntryTable["rule"];

/** An amount taken from, or given back to, one lot. */
export interface Draw {
  storedValueId: string;
  lotId: string;
  amount: number;
}

export const drawn = (draws: readonly Draw[]) => draws.reduce((sum, d) => sum + d.amount, 0);

/** Queues one ledger entry; returns its id. */
export function writeEntry(
  ctx: Pick<HandlerContext, "db" | "write" | "now">,
  /** `lot_id` left out: the entry starts a lot of its own. */
  entry: Omit<Insertable<CoreStoredValueEntryTable>, "id" | "created_at" | "lot_id"> & {
    lot_id?: string;
  },
): string {
  const id = newId("storedValueEntry");
  ctx.write(
    ctx.db.insertInto("core_stored_value_entry").values({
      lot_id: id,
      ...entry,
      id,
      created_at: ctx.now,
    }),
  );
  return id;
}

/** A Person's credit row that new credit is added to, or null while they never had any. */
export async function creditRow(db: Db, personId: string, currency: string) {
  return (
    (await db
      .selectFrom("core_stored_value")
      .selectAll()
      .where("kind", "=", "credit")
      .where("main", "=", 1)
      .where("person_id", "=", personId)
      .where("currency", "=", currency)
      .executeTakeFirst()) ?? null
  );
}

/** A Person's credit row's id, made in this batch when they have none. */
export async function ensureCredit(
  ctx: Pick<HandlerContext, "db" | "write" | "now">,
  personId: string,
  currency: string,
): Promise<string> {
  const row = await creditRow(ctx.db, personId, currency);
  if (row) return row.id;
  const id = newId("storedValue");
  ctx.write(
    ctx.db.insertInto("core_stored_value").values({
      id,
      kind: "credit",
      person_id: personId,
      currency,
      created_at: ctx.now,
      updated_at: ctx.now,
    }),
  );
  return id;
}

/** Puts an amount on a stored value row: a new lot, with its own date to run out. */
export function issue(
  ctx: Pick<HandlerContext, "db" | "write" | "now">,
  input: {
    storedValueId: string;
    amount: number;
    rule: Rule;
    expiresAt: string | null;
    orderId?: string | null;
    refundId?: string | null;
    fromId?: string | null;
    byUser?: string | null;
    approval?: string | null;
    why?: string | null;
  },
): string {
  return writeEntry(ctx, {
    stored_value_id: input.storedValueId,
    kind: "issue",
    amount: input.amount,
    rule: input.rule,
    expires_at: input.expiresAt,
    order_id: input.orderId ?? null,
    refund_id: input.refundId ?? null,
    from_id: input.fromId ?? null,
    by_user: input.byUser ?? null,
    approval: input.approval ?? null,
    why: input.why ?? null,
  });
}

/** What can be used now of `ids`, in the order given, what runs out first used first. */
export async function availableLots(db: Db, ids: readonly string[], now: string): Promise<Draw[]> {
  if (!ids.length) return [];
  const rows = await db
    .selectFrom("core_stored_value_lot")
    .select(["id", "stored_value_id", "remaining", "expires_at", "created_at"])
    .where("stored_value_id", "in", jsonList(ids))
    .where("remaining", ">", 0)
    .where((eb) => eb.or([eb("expires_at", "is", null), eb("expires_at", ">", now)]))
    .execute();
  const end = (at: string | null) => at ?? "9999";
  return rows
    .sort(
      (a, b) =>
        ids.indexOf(a.stored_value_id) - ids.indexOf(b.stored_value_id) ||
        end(a.expires_at).localeCompare(end(b.expires_at)) ||
        a.created_at.localeCompare(b.created_at) ||
        a.id.localeCompare(b.id),
    )
    .map((r) => ({ storedValueId: r.stored_value_id, lotId: r.id, amount: r.remaining }));
}

/** The first `amount` of `lots`, in their order; less when they do not hold as much. */
export function take(lots: readonly Draw[], amount: number): Draw[] {
  const out: Draw[] = [];
  let left = amount;
  for (const lot of lots) {
    if (left <= 0) break;
    const part = Math.min(left, lot.amount);
    if (part > 0) {
      out.push({ storedValueId: lot.storedValueId, lotId: lot.lotId, amount: part });
    }
    left -= part;
  }
  return out;
}

/** What is held for an order now: gift cards first, then in the order it was held. */
export async function heldFor(db: Db, orderId: string): Promise<(Draw & { card: boolean })[]> {
  const rows = await db
    .selectFrom("core_stored_value_entry as e")
    .innerJoin("core_stored_value as s", "s.id", "e.stored_value_id")
    .select(["e.stored_value_id", "e.lot_id", "s.kind"])
    .select((eb) => eb.fn.sum<number>("e.amount").as("sum"))
    .select((eb) => eb.fn.min("e.created_at").as("first"))
    .where("e.order_id", "=", orderId)
    .where("e.kind", "in", ["hold", "release"])
    .groupBy(["e.stored_value_id", "e.lot_id", "s.kind"])
    .orderBy("s.kind", "desc")
    .orderBy("first")
    .orderBy("e.lot_id")
    .execute();
  return rows
    .map((r) => ({
      storedValueId: r.stored_value_id,
      lotId: r.lot_id,
      amount: -Number(r.sum),
      card: r.kind === "gift_card",
    }))
    .filter((d) => d.amount > 0);
}

export function hold(ctx: HandlerContext, orderId: string, draws: readonly Draw[]): void {
  for (const d of draws) {
    writeEntry(ctx, {
      stored_value_id: d.storedValueId,
      lot_id: d.lotId,
      kind: "hold",
      amount: -d.amount,
      rule: "order",
      order_id: orderId,
    });
  }
}

export function release(ctx: HandlerContext, orderId: string, draws: readonly Draw[]): void {
  for (const d of draws) {
    writeEntry(ctx, {
      stored_value_id: d.storedValueId,
      lot_id: d.lotId,
      kind: "release",
      amount: d.amount,
      rule: "order",
      order_id: orderId,
    });
  }
}

/**
 * Pays `draws` towards an order: the `spend` entries, then one payment row for each stored value
 * row they came from. The database takes such a payment only with its entries (migration 2350).
 */
export function spend(
  ctx: HandlerContext,
  orderId: string,
  currency: string,
  draws: readonly Draw[],
  byUser: string | null,
): { paymentId: string; storedValueId: string; amount: number }[] {
  const paid: { paymentId: string; storedValueId: string; amount: number }[] = [];
  for (const storedValueId of new Set(draws.map((d) => d.storedValueId))) {
    const own = draws.filter((d) => d.storedValueId === storedValueId);
    const paymentId = newId("orderPayment");
    for (const d of own) {
      writeEntry(ctx, {
        stored_value_id: d.storedValueId,
        lot_id: d.lotId,
        kind: "spend",
        amount: -d.amount,
        rule: "order",
        order_id: orderId,
        payment_id: paymentId,
        by_user: byUser,
      });
    }
    ctx.write(
      ctx.db.insertInto("core_order_payment").values({
        provider: "host",
        event_id: paymentId,
        order_id: orderId,
        amount: drawn(own),
        currency,
        outcome: "applied",
        payment_ref: paymentId,
        received_at: ctx.now,
        method: "stored_value",
        stored_value_id: storedValueId,
      }),
    );
    paid.push({ paymentId, storedValueId, amount: drawn(own) });
  }
  return paid;
}

/**
 * Puts `amount` of a stored value payment back on what paid it (`refund` entries). Each comes back
 * with the date it had to run out, unless that has passed: then with `freshExpiry`.
 */
export async function putBack(
  ctx: HandlerContext,
  input: {
    orderId: string;
    paymentId: string;
    refundId: string;
    amount: number;
    freshExpiry: string | null;
  },
): Promise<void> {
  const spent = await ctx.db
    .selectFrom("core_stored_value_entry as e")
    .innerJoin("core_stored_value_lot as l", "l.id", "e.lot_id")
    .select(["e.stored_value_id", "e.lot_id", "e.amount", "l.expires_at"])
    .where("e.payment_id", "=", input.paymentId)
    .where("e.kind", "=", "spend")
    .execute();
  const before = await ctx.db
    .selectFrom("core_stored_value_entry")
    .select((eb) => eb.fn.coalesce(eb.fn.sum<number>("amount"), eb.val(0)).as("sum"))
    .where("payment_id", "=", input.paymentId)
    .where("kind", "=", "refund")
    .executeTakeFirst();
  // What lasts longest was used last, so it comes back first; what earlier refunds of this payment
  // gave back is passed over.
  const end = (at: string | null) => at ?? "9999";
  const lots = spent
    .sort((a, b) => end(b.expires_at).localeCompare(end(a.expires_at)))
    .map((s) => ({ ...s, amount: -s.amount }));
  let skip = Number(before?.sum ?? 0);
  let left = input.amount;
  for (const lot of lots) {
    const passed = Math.min(skip, lot.amount);
    skip -= passed;
    const part = Math.min(left, lot.amount - passed);
    if (part <= 0) continue;
    left -= part;
    writeEntry(ctx, {
      stored_value_id: lot.stored_value_id,
      kind: "refund",
      amount: part,
      rule: "refund",
      order_id: input.orderId,
      payment_id: input.paymentId,
      refund_id: input.refundId,
      expires_at: lot.expires_at && lot.expires_at <= ctx.now ? input.freshExpiry : lot.expires_at,
    });
  }
}

/** Takes everything left on `ids` away, lot by lot (a gift card stopped, a Person erased). */
export async function voidAll(
  ctx: Pick<HandlerContext, "db" | "write" | "now">,
  ids: readonly string[],
  rule: Rule,
  more: { orderId?: string | null; byUser?: string | null } = {},
): Promise<number> {
  if (!ids.length) return 0;
  const lots = await ctx.db
    .selectFrom("core_stored_value_lot")
    .select(["id", "stored_value_id", "remaining"])
    .where("stored_value_id", "in", jsonList(ids))
    .where("remaining", ">", 0)
    .execute();
  for (const lot of lots) {
    writeEntry(ctx, {
      stored_value_id: lot.stored_value_id,
      lot_id: lot.id,
      kind: "void",
      amount: -lot.remaining,
      rule,
      order_id: more.orderId ?? null,
      by_user: more.byUser ?? null,
    });
  }
  return lots.reduce((sum, lot) => sum + lot.remaining, 0);
}

/** What staff `userId` gave since `since` without an approval: what their limit is judged on. */
export async function givenSince(db: Db, userId: string, since: string): Promise<number> {
  const row = await db
    .selectFrom("core_stored_value_entry")
    .select((eb) => eb.fn.coalesce(eb.fn.sum<number>("amount"), eb.val(0)).as("sum"))
    .where("kind", "=", "issue")
    .where("rule", "=", "staff")
    .where("approval", "is", null)
    .where("by_user", "=", userId)
    .where("created_at", ">=", since)
    .executeTakeFirst();
  return Number(row?.sum ?? 0);
}

/** The batch fails unless what `userId` gave since `since` is still `expected` (migration 2350). */
export const givenGuard = (db: Db, userId: string, since: string, expected: number) =>
  sql`SELECT core_stored_value_given(${userId}, ${since}, ${expected})`.compile(db);

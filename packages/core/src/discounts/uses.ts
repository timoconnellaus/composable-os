// A discount's uses (stage 34 step 4, ADR 0693, migration 0953), on the shape of things sold once
// per Person (orders/once.ts, ADR 0512):
//
//   - held from the order's start, in the batch that writes the order (or that puts a code on a
//     pending order); the database's trigger refuses the use past a limit (total, per code, per
//     Person with folded addresses as one), so of two orders started at once at the last use, one
//     exists;
//   - used in the batch that first marks the order paid or part paid;
//   - released when the unpaid order expires or is cancelled, and when its deal changes before it
//     is paid (order.applyCode, order.removeCode). A refund keeps it used;
//   - a late payment honoured on an expired order takes it again, judged by the limits again: the
//     batch fails when it is past one (staff refund instead).
import type { CoreDatabase } from "@composable-os/db";
import type { Selectable } from "kysely";
import { samePeople } from "../customers/accounts.ts";
import { ConflictError } from "../errors.ts";
import { getObject } from "../fields/index.ts";
import { newId } from "../ids.ts";
import type { HandlerContext } from "../operation.ts";
import { grantItem, voidGranted } from "../orders/grants.ts";
import { type MoveHook, onRecordMove } from "../records/move-hooks.ts";
import { type Deal, type DealBuyer, TAKEN } from "./deal.ts";

/** Queues the deal's use, held, in the calling batch, after the order it names. */
export function holdDealUse(
  ctx: HandlerContext,
  orderId: string,
  deal: Deal,
  buyer: DealBuyer,
): void {
  ctx.write(
    ctx.db.insertInto("core_discount_use").values({
      id: newId("discountUse"),
      discount_object: deal.discountObject,
      discount_id: deal.discountId,
      code_object: deal.codeObject,
      code_id: deal.codeId,
      kind: deal.kind,
      person_id: buyer.holderId ?? buyer.personId,
      order_id: orderId,
      state: "held",
      amount: deal.amount,
      gift: deal.gift?.words ?? null,
      gift_object: deal.gift?.item?.object ?? null,
      gift_id: deal.gift?.item?.id ?? null,
      max_uses: deal.limits.maxUses,
      max_per_person: deal.limits.maxPerPerson,
      code_max_uses: deal.limits.codeMaxUses,
      created_at: ctx.now,
      updated_at: ctx.now,
    }),
  );
}

/** Queues giving back an order's held use (its deal is changing, or it ended unpaid). */
export function releaseDealUses(ctx: HandlerContext, orderId: string): void {
  ctx.write(
    ctx.db
      .updateTable("core_discount_use")
      .set({ state: "released", updated_at: ctx.now })
      .where("order_id", "=", orderId)
      .where("state", "=", "held"),
  );
}

/** A person merge: the merged Person's uses become the survivor's (they count as one already). */
export function queueMergeDiscountUses(
  ctx: HandlerContext,
  survivorId: string,
  mergedId: string,
): void {
  ctx.write(
    ctx.db
      .updateTable("core_discount_use")
      .set({ person_id: survivorId, updated_at: ctx.now })
      .where("person_id", "=", mergedId),
  );
}

type UseRow = Selectable<CoreDatabase["core_discount_use"]>;

/** Whether taking `use` again would pass one of the limits copied onto it (the trigger's rules). */
async function pastLimit(ctx: HandlerContext, use: UseRow): Promise<boolean> {
  const taken = (filter: "discount" | "code" | "person") => {
    let query = ctx.db
      .selectFrom("core_discount_use")
      .select((eb) => eb.fn.countAll<number>().as("n"))
      .where(TAKEN);
    if (filter === "code") {
      query = query.where("code_id", "=", use.code_id as string);
    } else {
      query = query
        .where("discount_object", "=", use.discount_object)
        .where("discount_id", "=", use.discount_id);
    }
    if (filter === "person") {
      query = query.where("person_id", "in", samePeople(ctx.db, use.person_id as string));
    }
    return query.executeTakeFirst().then((row) => Number(row?.n ?? 0));
  };
  if (use.max_uses !== null && (await taken("discount")) >= use.max_uses) return true;
  if (use.code_max_uses !== null && use.code_id && (await taken("code")) >= use.code_max_uses) {
    return true;
  }
  return (
    use.max_per_person !== null &&
    use.person_id !== null &&
    (await taken("person")) >= use.max_per_person
  );
}

/** What something free is given to: whoever the use is for, by the order or the plan it came with. */
export async function giveGift(ctx: HandlerContext, use: UseRow): Promise<void> {
  // An order that belongs to nobody yet: given once staff say whose it is (`giftsFollowPerson`).
  if (!use.gift || !use.gift_object || !use.gift_id || use.gift_given_at || !use.person_id) return;
  const given = await grantItem(
    ctx,
    { object: use.gift_object, id: use.gift_id, title: use.gift },
    { personId: use.person_id, email: null, orderId: use.order_id },
  );
  if (!given) return;
  ctx.write(
    ctx.db
      .updateTable("core_discount_use")
      .set({ gift_given_at: ctx.now, gift_record_id: given })
      .where("id", "=", use.id),
  );
}

/** An order that belonged to no one has its Person now: what came free with it is given to them. */
export async function giftsFollowPerson(
  ctx: HandlerContext,
  order: { id: string; state: string },
  personId: string,
): Promise<void> {
  const uses = await ctx.db
    .selectFrom("core_discount_use")
    .selectAll()
    .where("order_id", "=", order.id)
    .where("person_id", "is", null)
    .where("state", "in", ["held", "used"])
    .execute();
  for (const use of uses) {
    ctx.write(
      ctx.db
        .updateTable("core_discount_use")
        .set({ person_id: personId, updated_at: ctx.now })
        .where("id", "=", use.id),
    );
    if (order.state === "paid" || order.state === "part_paid") {
      await giveGift(ctx, { ...use, person_id: personId });
    }
  }
}

/**
 * An order refunded in full, or cancelled after it was paid: what came free with it is void, as what
 * it bought is. A membership's gift came with its first payment, so only that one's refund counts.
 */
async function voidGifts(
  ctx: HandlerContext,
  order: { id: string; subscriptionId: string | null },
) {
  const first = order.subscriptionId
    ? await ctx.db
        .selectFrom("core_order")
        .select("id")
        .where("subscription_id", "=", order.subscriptionId)
        .where("paid_at", "is not", null)
        .orderBy("paid_at")
        .orderBy("created_at")
        .limit(1)
        .executeTakeFirst()
    : undefined;
  const uses = await ctx.db
    .selectFrom("core_discount_use")
    .select(["gift_object", "gift_record_id"])
    .where((eb) =>
      eb.or([
        eb("order_id", "=", order.id),
        ...(order.subscriptionId && first?.id === order.id
          ? [eb("subscription_id", "=", order.subscriptionId)]
          : []),
      ]),
    )
    .where("gift_record_id", "is not", null)
    .execute();
  for (const { gift_object: item, gift_record_id: id } of uses) {
    const granted = item ? getObject(item)?.sellable?.grants?.object : undefined;
    if (granted && id) await voidGranted(ctx, granted, [id]);
  }
}

const orderUses: MoveHook = async (ctx, move) => {
  const from = move.from?.id ?? null;
  const to = move.to.id;
  if ((to === "paid" || to === "part_paid") && from === "pending") {
    ctx.write(
      ctx.db
        .updateTable("core_discount_use")
        .set({ state: "used", updated_at: ctx.now })
        .where("order_id", "=", move.id)
        .where("state", "=", "held"),
    );
    const gifts = await ctx.db
      .selectFrom("core_discount_use")
      .selectAll()
      .where("order_id", "=", move.id)
      .where("state", "=", "held")
      .where("gift", "is not", null)
      .execute();
    for (const use of gifts) await giveGift(ctx, use);
    return;
  }
  if ((to === "paid" || to === "part_paid") && from === "expired") {
    // Honoured late: the use of the deal still on the order went back at expiry. Taken again,
    // used; the trigger refuses it past a limit, which fails the batch (staff refund instead).
    const deal = await ctx.db
      .selectFrom("core_order_adjustment")
      .select("source_id")
      .where("order_id", "=", move.id)
      .where("kind", "in", ["code", "automatic"])
      .where("removed_at", "is", null)
      .executeTakeFirst();
    if (!deal?.source_id) return;
    const released = await ctx.db
      .selectFrom("core_discount_use")
      .selectAll()
      .where("order_id", "=", move.id)
      .where("discount_id", "=", deal.source_id)
      .where("state", "=", "released")
      .orderBy("updated_at", "desc")
      .orderBy("id", "desc")
      .limit(1)
      .executeTakeFirst();
    if (!released) return;
    // Past a limit since the order expired (another order took the last use): refused with words
    // for the person honouring it, before anything is written, as once.ts does. The trigger stays
    // the backstop for one taken at the same moment.
    if (await pastLimit(ctx, released)) {
      throw new ConflictError(
        "This late payment cannot be honoured: its discount has been used up since the order " +
          "expired (another order took the last use). Refund the payment instead",
        { rule: "discount_used_up", reason: "had_since", order: move.id },
      );
    }
    const again = {
      ...released,
      id: newId("discountUse"),
      state: "used" as const,
      created_at: ctx.now,
      updated_at: ctx.now,
    };
    ctx.write(ctx.db.insertInto("core_discount_use").values(again));
    await giveGift(ctx, again);
    return;
  }
  if ((to === "expired" || to === "cancelled") && from === "pending") {
    releaseDealUses(ctx, move.id);
    return;
  }
  if (to === "refunded" || to === "cancelled") {
    const { subscriptionId } = move.after;
    await voidGifts(ctx, {
      id: move.id,
      subscriptionId: typeof subscriptionId === "string" ? subscriptionId : null,
    });
  }
};

onRecordMove("order", orderUses);

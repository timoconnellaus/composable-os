// Writing the price a running membership goes to on its next payment, or a later one, outside what
// was agreed when it started: a home moved to a location with its own price (ADR 2283), and a new
// price its payer was told of (ADR 2481). The host asks the provider when the day is near
// (moves.ts). Writes `moves_at` and `then_*` and nothing else: what is paid already stays paid.
import { type RawBuilder, sql } from "kysely";
import { ConflictError } from "../errors.ts";
import { type HandlerContext, recordHostChange } from "../operation.ts";
import { type ChangeRow, NO_MOVE } from "./changes.ts";
import { MOVE_ASK_AGAIN_MS } from "./moves.ts";
import type { PriceInterval } from "./prices.ts";

/** A move this sets, or puts back. */
export interface PlannedMove {
  subscriptionId: string;
  /** What is paid now, and what will be. The same as `was`: nothing moves. */
  was: number;
  amount: number;
  /** The first payment at `amount`. */
  from: string;
  priceId: string;
  every: { interval: PriceInterval; count: number };
  /** It already moves to another price, and only what that comes to changes. */
  keepsDay?: boolean | undefined;
}

/** The change under way on a subscription, or null; refused when it is not a price moving. */
export async function moveUnderWay(
  ctx: Pick<HandlerContext, "db">,
  subscriptionId: string,
  refusal: { message: string; rule: string },
): Promise<Pick<ChangeRow, "id" | "kind"> | null> {
  const open = await ctx.db
    .selectFrom("core_subscription_change")
    .select(["id", "kind"])
    .where("subscription_id", "=", subscriptionId)
    .where("state", "in", ["requested", "waiting"])
    .executeTakeFirst();
  if (open && open.kind !== "move") {
    throw new ConflictError(refusal.message, { rule: refusal.rule, subscriptionId });
  }
  return open ?? null;
}

/** The price already moving on a subscription, or null; any other change of theirs is let be. */
export async function priceMoving(
  ctx: Pick<HandlerContext, "db">,
  subscriptionId: string,
): Promise<Pick<ChangeRow, "id"> | null> {
  const open = await ctx.db
    .selectFrom("core_subscription_change")
    .select("id")
    .where("subscription_id", "=", subscriptionId)
    .where("state", "in", ["requested", "waiting"])
    .where("kind", "=", "move")
    .executeTakeFirst();
  return open ?? null;
}

/** Queues the move, and asks the provider again when it was asked for the last one already. */
export function writeMove(
  ctx: HandlerContext,
  move: PlannedMove,
  open: Pick<ChangeRow, "id"> | null,
  why: string,
): void {
  const version: RawBuilder<number> = sql<number>`version + 1`;
  ctx.write(
    ctx.db
      .updateTable("core_subscription")
      .set({
        ...(move.keepsDay
          ? { then_amount: move.amount }
          : // Back to what they pay already, before anybody was asked: nothing moves.
            move.amount === move.was && !open
            ? NO_MOVE
            : {
                moves_at: move.from,
                then_price_id: move.priceId,
                then_amount: move.amount,
                then_interval: move.every.interval,
                then_interval_count: move.every.count,
              }),
        version,
        updated_at: ctx.now,
      })
      .where("id", "=", move.subscriptionId),
  );
  if (open) {
    ctx.write(
      ctx.db
        .updateTable("core_subscription_change")
        .set({
          to_amount: move.amount,
          call_outcome: null,
          updated_at: new Date(Date.parse(ctx.now) - MOVE_ASK_AGAIN_MS).toISOString(),
        })
        .where("id", "=", open.id),
    );
  }
  recordHostChange(ctx, {
    object: "subscription",
    id: move.subscriptionId,
    action: "update",
    before: { amount: move.was },
    after: { movesAt: move.from, thenAmount: move.amount, why },
  });
}

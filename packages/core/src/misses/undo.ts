// Taking a miss back (stage 164, ADR 2240): its fee, and the stop it led to. Kept apart from what
// settles one, so that the transition engine can use it without loading the record operations.
import type { CoreDatabase } from "@composable-os/db";
import { formatMinor } from "@composable-os/sdk/display";
import type { Kysely } from "kysely";
import { ConflictError } from "../errors.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import type { HandlerContext } from "../operation.ts";
import { changeOrder, loadOrderRow } from "../orders/orders.ts";
import { loadCharge, removePendingCharge } from "../owing/charges.ts";
import { queueStopOver } from "../person-stops/mail.ts";
import { creditExpiry } from "../stored-value/expiry.ts";
import { ensureCredit, issue } from "../stored-value/ledger.ts";
import { localDaysBefore } from "../time/local.ts";
import { missesNow } from "./count.ts";
import { setMissUndo } from "./enforce.ts";
import { type Booked, instantOf } from "./rule.ts";

type Values = Record<string, unknown>;

/** What a fee is for, once: this miss of this booking. */
export const occasionOf = (object: ObjectDefinition, id: string, missedAt: unknown) =>
  `miss:${object.name}:${id}:${instantOf(missedAt)}`;

/** The stop a Person is under now for missing too many, if any. */
export const liveStop = (db: Kysely<CoreDatabase>, personId: string, now: string) =>
  db
    .selectFrom("core_person_stop")
    .select(["id", "starts_at"])
    .where("person_id", "=", personId)
    .where("kind", "=", "missed")
    .where("ended_at", "is", null)
    .where((eb) => eb.or([eb("ends_at", "is", null), eb("ends_at", ">", now)]))
    .executeTakeFirst();

// --- Taking it back -------------------------------------------------------------------------------

/** Takes a fee back: off the next payment, or, once it was asked for, as credit. */
export async function undoFee(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
  values: Values,
  reason: string,
): Promise<void> {
  const db = ctx.db as Kysely<CoreDatabase>;
  const found = await db
    .selectFrom("core_pending_charge")
    .select("id")
    .where("occasion", "=", occasionOf(object, id, values.missedAt))
    .executeTakeFirst();
  if (!found) return;
  const charge = await loadCharge(db, found.id);
  if (charge.state === "removed") return;
  if (charge.state === "waiting") {
    try {
      await removePendingCharge(ctx, charge.id, reason);
      return;
    } catch (error) {
      const details = error instanceof ConflictError ? (error.details as { rule?: string }) : null;
      // On a payment already: it is taken, and comes back as credit.
      if (details?.rule !== "charge_on_payment") throw error;
    }
  }
  if (charge.state === "ordered" && charge.order_id) {
    const order = await loadOrderRow(db, charge.order_id);
    if (order.state === "pending") {
      await changeOrder(ctx, order, "cancelled", { cancelled_at: ctx.now }, "host");
      return;
    }
    // Cancelled, expired or refunded already: nothing was paid that is still kept.
    if (order.state !== "paid" && order.state !== "part_paid") return;
  }
  issue(ctx, {
    storedValueId: await ensureCredit(ctx, charge.person_id, charge.currency),
    amount: charge.amount,
    rule: "refund",
    expiresAt: await creditExpiry(ctx.db, ctx.now),
    orderId: charge.order_id,
    why: reason,
  });
  ctx.postActivity({
    subject: `Credit given back: ${formatMinor(charge.amount, charge.currency)}`,
    payload: { kind: "credit.given", amount: charge.amount, currency: charge.currency },
    links: [{ object: "person", id: charge.person_id }],
  });
}

/** Ends a stop that no longer has enough misses behind it, once this one is taken off. */
export async function liftStop(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
  booked: Booked,
): Promise<boolean> {
  const { personId, settings, rule, zone } = booked;
  if (!personId || !settings.tooMany) return false;
  const live = await liveStop(ctx.db as Kysely<CoreDatabase>, personId, ctx.now);
  if (!live) return false;
  const since = new Date(
    localDaysBefore(Date.parse(live.starts_at), settings.tooMany.days, zone),
  ).toISOString();
  const left = await missesNow(ctx, object, rule, settings, {
    personId,
    zone,
    now: ctx.now,
    except: id,
    sinceStart: since,
  });
  if (left >= settings.tooMany.most) return false;
  ctx.write(
    ctx.db
      .updateTable("core_person_stop")
      // Ended by the host, not by a person: the misses still behind it go on counting (count.ts).
      .set((eb) => ({ ended_at: ctx.now, ended_by: null, rev: eb("rev", "+", 1) }))
      .where("id", "=", live.id)
      .where("ended_at", "is", null),
  );
  queueStopOver(ctx, live.id);
  ctx.postActivity({
    subject: "Hold ended",
    payload: { kind: "person_hold", action: "ended", holdId: live.id },
    links: [{ object: "person", id: personId }],
  });
  return true;
}

setMissUndo({ undoFee, liftStop });

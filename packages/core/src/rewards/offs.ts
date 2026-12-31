// Money off a next payment (stage 189, ADR 2491), given to the payment provider as a charge below zero
// (owing/charges.ts is the same for what is owed): claimed first, asked by its own id, taken by the
// invoice that says it carries it.
import type { CoreDatabase, CorePaymentOffTable } from "@composable-os/db";
import { type CompiledQuery, type Kysely, type Selectable, sql } from "kysely";
import type { IntegrationRuntime } from "../integrations/runtime.ts";
import type { HandlerContext } from "../operation.ts";
import { callSubscriptionGatekeeper, paymentsTarget } from "../orders/gateway.ts";
import { jsonList } from "../records/common.ts";

type Db = Kysely<CoreDatabase>;
export type PaymentOff = Selectable<CorePaymentOffTable>;
export interface Asks {
  db: Db;
  integrations?: IntegrationRuntime | undefined;
  now: Date;
}

/** A row given with no answer is given again after this long. */
const CLAIM_MS = 5 * 60_000;
const BATCH = 20;
const COMING = ["trialing", "active", "past_due"] as const;

/** The invoice that carries them is paid: they are used, and a reward with nothing left is done. */
export function takeOffs(
  ctx: Pick<HandlerContext, "db" | "now">,
  offs: readonly PaymentOff[],
  on: { invoiceRef: string; orderId: string | null },
): CompiledQuery[] {
  const ids = jsonList(offs.map((one) => one.id));
  return [
    ctx.db
      .updateTable("core_payment_off")
      .set({
        state: "taken",
        settled_at: ctx.now,
        invoice_ref: on.invoiceRef,
        order_id: on.orderId,
      })
      .where("id", "in", ids)
      .where("state", "=", "waiting")
      .compile(),
    sql`UPDATE core_reward r SET state = 'done', done_at = CAST(${ctx.now} AS timestamptz),
        updated_at = CAST(${ctx.now} AS timestamptz)
      WHERE r.id IN (${sql.join(offs.map((one) => one.reward_id))}) AND r.state = 'waiting'
        AND r.left_amount = 0 AND NOT EXISTS (SELECT 1 FROM core_payment_off o
          WHERE o.reward_id = r.id AND o.state = 'waiting')`.compile(ctx.db),
  ];
}

/** Gives the provider what waits for a next payment: the minute cron's step. */
export async function giveOffs({ db, integrations, now }: Asks): Promise<{ given: number }> {
  const stale = new Date(now.getTime() - CLAIM_MS).toISOString();
  const due = await db
    .selectFrom("core_payment_off as o")
    .innerJoin("core_subscription as s", "s.id", "o.subscription_id")
    .select(["o.id", "o.amount", "o.currency", "o.title", "o.tax_code"])
    .select(["s.provider", "s.provider_ref", "s.customer_ref"])
    .where("o.state", "=", "waiting")
    .where("o.provider_ref", "is", null)
    .where((eb) => eb.or([eb("o.claimed_at", "is", null), eb("o.claimed_at", "<", stale)]))
    .where("s.state", "in", [...COMING])
    .orderBy("o.created_at")
    .limit(BATCH)
    .execute();
  const out = { given: 0 };
  if (!due.length || !integrations) return out;
  const target = await paymentsTarget(db).catch(() => null);
  for (const row of due) {
    if (!target || target.provider !== row.provider) continue;
    const claimed = await db
      .updateTable("core_payment_off")
      .set({ claimed_at: now.toISOString() })
      .where("id", "=", row.id)
      .where("state", "=", "waiting")
      .where("provider_ref", "is", null)
      .where((eb) => eb.or([eb("claimed_at", "is", null), eb("claimed_at", "<", stale)]))
      .returning("id")
      .executeTakeFirst();
    if (!claimed) continue;
    const ref = await callSubscriptionGatekeeper(integrations, target, "addCharge", {
      chargeId: row.id,
      subscriptionRef: row.provider_ref,
      customerRef: row.customer_ref,
      amount: Number(row.amount),
      off: true,
      currency: row.currency,
      description: row.title,
      ...(row.tax_code ? { tax: { behavior: "inclusive", taxCode: row.tax_code } } : {}),
    }).then(
      ({ value }) => (value as { ref?: unknown } | null)?.ref,
      () => undefined,
    );
    if (typeof ref !== "string") continue;
    await db
      .updateTable("core_payment_off")
      .set({ provider_ref: ref })
      .where("id", "=", row.id)
      .execute();
    out.given += 1;
  }
  return out;
}

/** Those on a plan with no payment coming any more. */
export const strandedOffs = (db: Db) =>
  db
    .selectFrom("core_payment_off as o")
    .leftJoin("core_subscription as s", "s.id", "o.subscription_id")
    .selectAll("o")
    .where("o.state", "=", "waiting")
    .where((eb) => eb.or([eb("s.id", "is", null), eb("s.state", "not in", [...COMING, "paused"])]))
    .orderBy("o.created_at")
    .limit(BATCH);

/**
 * Takes one off the payment again and puts it back on its reward, in the calling batch. False when it
 * is on a payment already, or may be: one being given right now is known in a minute.
 */
export async function takeOffPayment(
  ctx: HandlerContext,
  row: PaymentOff,
  /** Its plan is over: what was never answered is never used there. */
  over = false,
): Promise<"off" | "on_payment" | "busy"> {
  if (row.invoice_ref) return "on_payment";
  if (!row.provider_ref && row.claimed_at && !over) return "busy";
  if (row.provider_ref) {
    const target = await paymentsTarget(ctx.db);
    const { value } = await callSubscriptionGatekeeper(ctx.integrations, target, "removeCharge", {
      chargeId: row.id,
      ref: row.provider_ref,
    });
    if ((value as { removed?: unknown } | null)?.removed !== true) return "on_payment";
  }
  ctx.write(
    ctx.db
      .updateTable("core_payment_off")
      .set({ state: "removed", settled_at: ctx.now })
      .where("id", "=", row.id)
      .where("state", "=", "waiting"),
    sql`UPDATE core_reward SET left_amount = left_amount + ${Number(row.amount)},
      updated_at = CAST(${ctx.now} AS timestamptz) WHERE id = ${row.reward_id}`.compile(ctx.db),
  );
  return "off";
}

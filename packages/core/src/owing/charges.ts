// Amounts that wait for someone's next payment (stage 160, ADR 2201): a late cancel, a fee for a
// payment that failed, something staff add. One row each in `core_pending_charge`.
//
//   added     the row is written with whatever asked for it, naming whose next payment takes it.
//             What it was for (`occasion`) is unique, so asking twice adds one. Someone with no
//             payment coming gets an order of their own to pay instead.
//   given     the minute cron gives it to the payment provider, which puts it on the next invoice
//             as its own line. The provider is asked by the row's id, so asking again after a lost
//             answer adds nothing.
//   taken     an invoice that says it carries the row is paid: the row becomes a line on that
//             payment's order (subscriptions/periods.ts), once per invoice.
//   removed   staff take it off, until it is on a payment. The provider answers whether it is.
//
// A subscription that ends with something still waiting: the hourly step takes it off the provider
// and finds the person's next payment again, or makes the order.
import type { CoreDatabase, CorePendingChargeTable, CrmDb } from "@composable-os/db";
import { type Kysely, type Selectable, sql } from "kysely";
import { adminNotice, paperCopyAddress } from "../agreements/copy.ts";
import { ConflictError, NotFoundError, ValidationError } from "../errors.ts";
import { newId } from "../ids.ts";
import type { IntegrationRuntime } from "../integrations/runtime.ts";
import type { HandlerContext } from "../operation.ts";
import {
  callSubscriptionGatekeeper,
  type PaymentsTarget,
  paymentsTarget,
} from "../orders/gateway.ts";
import { createOrder, feeLine } from "../orders/orders.ts";
import { loadOrderCurrency, noOrderCurrency } from "../orders/settings.ts";

type Db = Kysely<CoreDatabase>;
export type PendingCharge = Selectable<CorePendingChargeTable>;

/** At most 1,000.00 of a two-decimal currency: a slip of the finger is not a charge. */
export const MAX_CHARGE = 100_000;
/** The rule of a joining fee that waited with its first payment (subscriptions/health-wait.ts). */
export const JOINING_FEE = "joining_fee";
/** The states a subscription still has a payment coming in. */
const COMING = ["trialing", "active", "past_due"] as const;
/** A row given to the provider with no answer is given again after this long. */
const CLAIM_MS = 5 * 60_000;
/** Admins hear about a row the provider has not taken for this long. */
const STUCK_MS = 24 * 60 * 60_000;
const BATCH = 20;

/** What to add, and what for. `rule` left out: staff added it. */
export interface NewCharge {
  personId: string;
  /** Minor units. */
  amount: number;
  /** What the person reads: "Late cancel (Spin, Tue 2 Feb)". */
  title: string;
  rule?: string | undefined;
  /** What it is for, once: a second charge for the same occasion is the first one. */
  occasion?: string | undefined;
  /** The subscription whose payment takes it, when it is about that one (a leaving fee). */
  subscriptionId?: string | undefined;
  /** An amount somebody agreed to when they joined may be more than a slip of the finger. */
  agreed?: true | undefined;
  /**
   * May wait for a paused subscription's payments when no other is coming: a pause's fee, taken by
   * the payment that starts it again (ADR 2222), or a locker kept meanwhile (ADR 2453).
   */
  whilePaused?: true | undefined;
  /** Owed now, whatever payment is coming. */
  itsOwnOrder?: true | undefined;
}

/** The subscription whose next payment `personId` makes soonest, in the currency sold in. */
async function comingPayment(
  db: Db,
  personId: string,
  currency: string,
  leaveOut: string | null = null,
  only: string | null = null,
  whilePaused = false,
) {
  return (
    db
      .selectFrom("core_subscription")
      .select(["id", "tax_code", "customer_ref"])
      .where("payer_person_id", "=", personId)
      .where("currency", "=", currency)
      .where("state", "in", whilePaused ? [...COMING, "paused" as const] : [...COMING])
      .where("customer_ref", "is not", null)
      // One that waits until its holder can train (ADR 2373) has no payment coming yet.
      .where(({ not, exists, selectFrom }) =>
        not(
          exists(
            selectFrom("core_health_wait as w")
              .select("w.subscription_id")
              .whereRef("w.subscription_id", "=", "core_subscription.id")
              .where("w.state", "=", "waiting"),
          ),
        ),
      )
      .$if(leaveOut !== null, (q) => q.where("id", "!=", leaveOut))
      .$if(only !== null, (q) => q.where("id", "=", only))
      // A paused one's payment is the furthest away.
      .orderBy(sql`state = 'paused'`)
      .orderBy("cancel_at_period_end")
      .orderBy("current_period_end")
      .orderBy("id")
      .executeTakeFirst()
  );
}

/** Whether a payment is coming that an amount could go on, or their plan is only on a break. */
export async function hasPaymentComing(db: Kysely<CoreDatabase>, personId: string) {
  const found = await db
    .selectFrom("core_subscription")
    .select("id")
    .where("payer_person_id", "=", personId)
    .where("state", "in", [...COMING, "paused"])
    .limit(1)
    .executeTakeFirst();
  return found !== undefined;
}

/** Whether a plan `personId` pays for, or has, is paused now. */
export async function onAPause(db: Kysely<CoreDatabase>, personId: string): Promise<boolean> {
  const found = await db
    .selectFrom("core_subscription")
    .select("id")
    .where((eb) =>
      eb.or([eb("payer_person_id", "=", personId), eb("holder_person_id", "=", personId)]),
    )
    .where("state", "=", "paused")
    .limit(1)
    .executeTakeFirst();
  return found !== undefined;
}

/** The order a charge is when no payment is coming: owed from now, paid like any other. */
async function orderFor(
  ctx: HandlerContext,
  charge: { id: string; person_id: string; title: string; amount: number },
): Promise<string> {
  const started = await createOrder(ctx, {
    lines: [{ object: "fee", id: charge.id, quantity: 1 }],
    priced: [feeLine({ recordId: charge.id, title: charge.title, amount: charge.amount }, 0)],
    personId: charge.person_id,
    email: await paperCopyAddress(ctx.db as Db, charge.person_id),
    placedAs: "staff",
    pay: "full",
    noDeal: true,
    due: true,
  });
  return started.row.id;
}

/** Adds one charge, in the calling operation's batch. */
export async function addPendingCharge(
  ctx: HandlerContext,
  input: NewCharge,
): Promise<PendingCharge> {
  const db = ctx.db as Db;
  if (input.occasion) {
    const known = await db
      .selectFrom("core_pending_charge")
      .selectAll()
      .where("occasion", "=", input.occasion)
      .executeTakeFirst();
    if (known) return known;
  }
  if (
    !Number.isInteger(input.amount) ||
    input.amount < 1 ||
    (input.amount > MAX_CHARGE && !input.agreed)
  ) {
    throw new ValidationError("Give an amount up to 1,000", { field: "amount" });
  }
  const currency = await loadOrderCurrency(db);
  if (!currency) throw noOrderCurrency();
  const next = input.itsOwnOrder
    ? undefined
    : await comingPayment(
        db,
        input.personId,
        currency,
        null,
        input.subscriptionId ?? null,
        input.whilePaused,
      );
  const row: PendingCharge = {
    id: newId("pendingCharge"),
    person_id: input.personId,
    amount: input.amount,
    currency,
    title: input.title,
    source: input.rule ? "rule" : "staff",
    rule: input.rule ?? null,
    occasion: input.occasion ?? null,
    added_by: input.rule ? null : ctx.user.id,
    state: next ? "waiting" : "ordered",
    subscription_id: next?.id ?? null,
    tax_code: next?.tax_code ?? null,
    claimed_at: null,
    provider_ref: null,
    invoice_ref: null,
    order_id: null,
    created_at: ctx.now,
    settled_at: next ? null : ctx.now,
    removed_by: null,
    removed_reason: null,
  };
  if (!next) row.order_id = await orderFor(ctx, row);
  ctx.write(db.insertInto("core_pending_charge").values(row));
  return row;
}

export async function loadCharge(db: Db, id: string): Promise<PendingCharge> {
  const row = await db
    .selectFrom("core_pending_charge")
    .selectAll()
    .where("id", "=", id)
    .executeTakeFirst();
  if (!row) throw new NotFoundError("charge", id);
  return row;
}

const onPayment = () =>
  new ConflictError(
    "This is already on a payment, so it can't be taken off. Refund it once that payment is made",
    { rule: "charge_on_payment" },
  );

/**
 * Takes a charge off the provider's next invoice; false when it is already on one. One the
 * provider was never given has nothing to take off.
 */
async function takeBack(
  integrations: IntegrationRuntime | undefined,
  db: Db,
  row: PendingCharge,
  over = false,
): Promise<boolean> {
  if (row.invoice_ref) return false;
  // Given with no answer yet: it may be there. On a subscription that is over it is never charged.
  if (!row.provider_ref) return row.claimed_at === null || over;
  const target = await paymentsTarget(db);
  const { value } = await callSubscriptionGatekeeper(integrations, target, "removeCharge", {
    chargeId: row.id,
    ref: row.provider_ref,
  });
  return (value as { removed?: unknown } | null)?.removed === true;
}

/** Staff take a waiting charge off. Refused once it is on a payment. */
export async function removePendingCharge(
  ctx: HandlerContext,
  id: string,
  reason: string | null,
): Promise<void> {
  const db = ctx.db as Db;
  const row = await loadCharge(db, id);
  if (row.state === "removed") return;
  if (row.state === "ordered") {
    throw new ConflictError("This is an order of its own. Cancel the order to take it off", {
      rule: "charge_ordered",
      order: row.order_id,
    });
  }
  if (row.state === "taken") throw onPayment();
  // Being given to the provider right now: whether it has it is known in a minute.
  if (row.claimed_at && !row.provider_ref) {
    throw new ConflictError("This is being added to the payment. Try again in a minute", {
      rule: "charge_busy",
    });
  }
  if (!(await takeBack(ctx.integrations, db, row))) throw onPayment();
  // The database refuses it if the cron took it up, or a payment took it, since it was read.
  ctx.write(
    db
      .updateTable("core_pending_charge")
      .set({
        state: "removed",
        settled_at: ctx.now,
        removed_by: ctx.user.id,
        removed_reason: reason,
      })
      .where("id", "=", id),
  );
}

// --- The cron -------------------------------------------------------------------------------------

export interface ChargeDeps {
  crm: CrmDb;
  integrations?: IntegrationRuntime | undefined;
  clock?: () => Date;
}

type Asks = { db: Db; integrations?: IntegrationRuntime | undefined; now: Date };

/** What the provider has not been given yet, and may be: a payment takes it when one is coming. */
const toGive = (db: Db, stale: string) =>
  db
    .selectFrom("core_pending_charge as c")
    .innerJoin("core_subscription as s", "s.id", "c.subscription_id")
    .select(["c.id", "c.amount", "c.currency", "c.title", "c.tax_code", "c.created_at"])
    .select(["s.provider", "s.provider_ref", "s.customer_ref"])
    .where("c.state", "=", "waiting")
    .where("c.provider_ref", "is", null)
    .where((eb) => eb.or([eb("c.claimed_at", "is", null), eb("c.claimed_at", "<", stale)]))
    // A pause's fee waits for the payment that starts it again; anything else until it runs.
    .where((eb) =>
      eb.or([
        eb("s.state", "in", [...COMING]),
        eb.and([eb("s.state", "=", "paused"), eb("c.rule", "=", "pause")]),
      ]),
    )
    .orderBy("c.created_at");
type ToGive = Awaited<ReturnType<ReturnType<typeof toGive>["execute"]>>[number];

/** Gives one, claimed first: whether the provider has it now, or null when another call has it. */
async function giveOne(
  { db, integrations, now }: Asks,
  row: ToGive,
  target: PaymentsTarget | null,
  stale: string,
): Promise<boolean | null> {
  if (!target || target.provider !== row.provider || !integrations) return false;
  const claimed = await db
    .updateTable("core_pending_charge")
    .set({ claimed_at: now.toISOString() })
    .where("id", "=", row.id)
    .where("state", "=", "waiting")
    .where("provider_ref", "is", null)
    .where((eb) => eb.or([eb("claimed_at", "is", null), eb("claimed_at", "<", stale)]))
    .returning("id")
    .executeTakeFirst();
  if (!claimed) return null;
  // A refusal or a lost answer: tried again once the claim is stale, by the same id.
  const ref = await callSubscriptionGatekeeper(integrations, target, "addCharge", {
    chargeId: row.id,
    subscriptionRef: row.provider_ref,
    customerRef: row.customer_ref,
    amount: row.amount,
    currency: row.currency,
    description: row.title,
    ...(row.tax_code ? { tax: { behavior: "inclusive", taxCode: row.tax_code } } : {}),
  }).then(
    ({ value }) => (value as { ref?: unknown } | null)?.ref,
    () => undefined,
  );
  if (typeof ref !== "string") return false;
  await db
    .updateTable("core_pending_charge")
    .set({ provider_ref: ref })
    .where("id", "=", row.id)
    .execute();
  return true;
}

const staleBefore = (now: Date) => new Date(now.getTime() - CLAIM_MS).toISOString();

/**
 * Gives one charge now, outside any batch: a pause that ends early is asked to end right after, and
 * its fee is on the payment that makes (ADR 2222). False: it waits for the cron.
 */
export async function giveCharge(
  ctx: Pick<HandlerContext, "db" | "integrations" | "now">,
  id: string,
): Promise<boolean> {
  const db = ctx.db as Db;
  const now = new Date(ctx.now);
  const stale = staleBefore(now);
  const row = await toGive(db, stale).where("c.id", "=", id).executeTakeFirst();
  if (!row) return false;
  const target = await paymentsTarget(db);
  return (await giveOne({ db, integrations: ctx.integrations, now }, row, target, stale)) === true;
}

/** Gives the provider what waits for a next payment: the minute cron's step. */
export async function giveCharges(deps: ChargeDeps): Promise<{ given: number; stuck: number }> {
  const db = deps.crm.query as Db;
  const now = deps.clock?.() ?? new Date();
  const out = { given: 0, stuck: 0 };
  const stale = staleBefore(now);
  const due = await toGive(db, stale).limit(BATCH).execute();
  if (!due.length) return out;
  const target = await paymentsTarget(db).catch(() => null);
  for (const row of due) {
    const old = Date.parse(row.created_at) < now.getTime() - STUCK_MS;
    const given = await giveOne({ db, integrations: deps.integrations, now }, row, target, stale);
    if (given === null) continue;
    if (given) out.given += 1;
    else if (old) {
      out.stuck += 1;
      await adminNotice(db, now.toISOString(), {
        title: "An amount could not be added to a next payment",
        body:
          `"${row.title}" has waited more than a day for the payment provider to take it. It is ` +
          "tried again every few minutes. Take it off, or check Settings, Orders.",
        dedupeKey: `charge.stuck:${row.id}`,
      });
    }
  }
  return out;
}

/** Waiting charges whose subscription has no payment coming any more. */
export function strandedCharges(db: Db) {
  return db
    .selectFrom("core_pending_charge as c")
    .leftJoin("core_subscription as s", "s.id", "c.subscription_id")
    .selectAll("c")
    .leftJoin("core_health_wait as w", "w.subscription_id", "c.subscription_id")
    .select(["s.state as subscription_state", "w.state as wait_state"])
    .where("c.state", "=", "waiting")
    .where("c.invoice_ref", "is", null)
    .where((eb) => eb.or([eb("s.id", "is", null), eb("s.state", "not in", [...COMING, "paused"])]))
    .orderBy("c.created_at")
    .limit(BATCH);
}

/**
 * Whether a charge is owed no more: a leaving fee, when they left another way than the one it was
 * for, or a fee to join what never started (ADR 2373). Null: it is still owed. (A joining fee with no
 * wait here was moved from a membership that did start, and is still owed.)
 */
async function owedNoMore(
  db: Db,
  row: PendingCharge & { wait_state: string | null },
): Promise<string | null> {
  if (row.rule === JOINING_FEE && row.wait_state && row.wait_state !== "started") {
    return "The membership ended before it started";
  }
  if (row.rule !== "leaving") return null;
  const leaving = await db
    .selectFrom("core_subscription_leaving")
    .select("fee")
    .where("fee_charge_id", "=", row.id)
    .executeTakeFirst();
  return leaving && Number(leaving.fee) === 0
    ? "They left another way, which has no leaving fee"
    : null;
}

/**
 * Moves each stranded charge to the person's next payment, or makes it an order to pay. One that
 * nobody owes any more is taken off instead.
 */
export async function rehomeCharges(ctx: HandlerContext): Promise<number> {
  const db = ctx.db as Db;
  let moved = 0;
  for (const row of await strandedCharges(db).execute()) {
    // On an invoice already: that payment, or what is owed for it, carries the charge.
    const over = row.subscription_state !== "unpaid";
    const free = await takeBack(ctx.integrations, db, row, over).catch(() => false);
    if (!free) continue;
    const forgone = await owedNoMore(db, row);
    if (forgone) {
      // Its claim is over with the subscription, and is dropped first: the database keeps a claimed
      // row from removal.
      const mine = db.updateTable("core_pending_charge").where("id", "=", row.id);
      ctx.write(mine.set({ claimed_at: null }).where("state", "=", "waiting"));
      ctx.write(
        mine
          .set({ state: "removed", settled_at: ctx.now, removed_reason: forgone })
          .where("state", "=", "waiting"),
      );
      moved += 1;
      continue;
    }
    const next = await comingPayment(db, row.person_id, row.currency, row.subscription_id);
    const set = next
      ? {
          subscription_id: next.id,
          tax_code: next.tax_code,
          claimed_at: null,
          provider_ref: null,
        }
      : {
          state: "ordered" as const,
          order_id: await orderFor(ctx, row),
          settled_at: ctx.now,
          subscription_id: null,
          provider_ref: null,
        };
    ctx.write(
      db
        .updateTable("core_pending_charge")
        .set(set)
        .where("id", "=", row.id)
        .where("state", "=", "waiting"),
    );
    moved += 1;
  }
  return moved;
}

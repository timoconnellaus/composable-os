// Paying by card in the phone app (stage 171, ADRs 2310 to 2312).
//
// The app sells only what is used in person (`sellable.usedIn`): a room, a class, a session, a
// pass. Paying opens the payment provider's own page in the app's browser sheet, the page the
// website opens, and the gatekeeper's "go back to the app" page follows it. Somebody who pays for
// a plan by card already may use that card with one press. The app never says anything is paid: it
// asks the host, and the host knows only from the provider's verified event.
//
// At most one payment is open for an order at a time: opening another closes the one before, and
// one that turns out to be paid stops anything new being opened. So nobody pays twice.

import { flag } from "@composable-os/db";
import { ConflictError, NotFoundError, ValidationError } from "../errors.ts";
import { getObject } from "../fields/index.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import type { HandlerContext } from "../operation.ts";
import { viewColumnOf } from "../records/columns.ts";
import { pathReader, UNREADABLE } from "../records/windows.ts";
import { isWaiting } from "../subscriptions/health-wait.ts";
import { orgReader, visibleSource } from "../visibility/index.ts";
import { type OpenedCheckout, openCheckout } from "./checkout.ts";
import {
  type CheckoutStatus,
  chargeProviderSavedCard,
  expireProviderCheckout,
  isNotConnected,
  type PaymentsTarget,
  paymentsTarget,
  providerSavedCard,
  readProviderCheckout,
  type SavedCard,
  type SavedCardOwner,
} from "./gateway.ts";
import { changeOrder, type OrderRow } from "./orders.ts";
import { viewRow } from "./sellable.ts";
import { loadOrderCurrency, loadOrderTax, loadPaysInApp } from "./settings.ts";

/** The most payments of one order asked about at once: more were opened than anybody presses. */
const MOST_OPEN = 20;

// --- What the app may sell ------------------------------------------------------------------------

/**
 * Whether a record is used in person, so may be paid for in the app: its object's `usedIn`, read
 * from the record as it is (or as it is about to be made). One whose answer cannot be read is not.
 */
export async function usedInPerson(
  ctx: HandlerContext,
  object: ObjectDefinition | undefined,
  values: Record<string, unknown> | null,
): Promise<boolean> {
  const usedIn = object?.sellable?.usedIn;
  if (!object || !usedIn || usedIn === "online") return false;
  if (usedIn === "in_person") return true;
  if (!values) return false;
  const reader = pathReader(ctx, object, values);
  for (const clause of usedIn.online) {
    for (const path of clause.first) {
      const value = await reader.read(path);
      if (value === UNREADABLE) return false;
      if (value === null || value === "") continue;
      const online = clause.in.some((one) =>
        typeof one === "boolean" ? flag(value) === one : String(value) === one,
      );
      if (online) return false;
      break;
    }
  }
  return true;
}

const onlineOnly = () =>
  new ValidationError("This is used online, so it is bought on the website, not in the app.", {
    rule: "online_only",
  });

/** A record's stored values by registry name, read org-wide; null when it is gone. */
async function valuesOf(ctx: HandlerContext, object: ObjectDefinition, id: string) {
  const row = await viewRow(ctx.db, visibleSource(orgReader(ctx.db), object), id);
  if (!row) return null;
  const values: Record<string, unknown> = {};
  for (const field of object.fields) {
    const column = viewColumnOf(field);
    if (column && Object.hasOwn(row, column)) values[field.name] = row[column];
  }
  return values;
}

/** Refuses anything used online among these, whatever path asked for it in the app. */
export async function assertUsedInPerson(
  ctx: HandlerContext,
  lines: readonly { object: string; id: string }[],
): Promise<void> {
  // The host's own reads: what a class is online is the business's record, not the buyer's.
  const { hostView } = await import("./moves.ts");
  const host = hostView(ctx);
  for (const line of lines) {
    const object = getObject(line.object);
    const usedIn = object?.sellable?.usedIn;
    const values =
      object && typeof usedIn === "object" ? await valuesOf(ctx, object, line.id) : null;
    if (!(await usedInPerson(host, object, values))) throw onlineOnly();
  }
}

/** Refuses when the business has turned paying in the app off. */
export async function assertPaysInApp(ctx: HandlerContext): Promise<void> {
  if (await loadPaysInApp(ctx.db)) return;
  throw new ConflictError("Paying in the app is turned off here. Pay on the website instead.", {
    rule: "in_app_off",
  });
}

/** Whether people pay in the app now: turned on, a payment account connected and a currency set. */
export async function paysInApp(ctx: HandlerContext): Promise<PaymentsTarget | null> {
  if (!(await loadPaysInApp(ctx.db)) || !(await loadOrderCurrency(ctx.db))) return null;
  try {
    return await paymentsTarget(ctx.db);
  } catch (error) {
    if (isNotConnected(error)) return null;
    throw error;
  }
}

// --- A card they already have here ----------------------------------------------------------------

/**
 * Whose card: the signed-in person's own provider customer, from a subscription they pay for. Null
 * for anybody who pays for none, so nobody's card is offered who did not give it here.
 */
async function cardOwner(
  ctx: HandlerContext,
  target: PaymentsTarget,
): Promise<SavedCardOwner | null> {
  if (ctx.principal.kind !== "customer") return null;
  const rows = await ctx.db
    .selectFrom("core_subscription")
    .select(["customer_ref", "provider_ref", "state"])
    .where("payer_person_id", "=", ctx.principal.personId)
    .where("provider", "=", target.provider)
    .where("customer_ref", "is not", null)
    .orderBy("created_at", "desc")
    .orderBy("id", "desc")
    .limit(20)
    .execute();
  // One still running first: its card is the one the business charges now.
  const running = rows.find((r) => r.state !== "ended" && r.state !== "expired");
  const row = running ?? rows[0];
  if (!row?.customer_ref) return null;
  return {
    customerRef: row.customer_ref,
    ...(running?.provider_ref ? { subscriptionRef: running.provider_ref } : {}),
  };
}

/**
 * What the app can offer the signed-in person: whether they can pay in it, and the card they have
 * here. A provider that does not answer offers no card, never an error: the page still opens.
 */
export async function inAppOffer(
  ctx: HandlerContext,
): Promise<{ on: boolean; card: SavedCard | null }> {
  const target = await paysInApp(ctx);
  if (!target) return { on: false, card: null };
  // Tax is worked out on the provider's page (ADR 0479), so a saved card is not used beside it.
  if (await loadOrderTax(ctx.db)) return { on: true, card: null };
  const owner = await cardOwner(ctx, target);
  if (!owner) return { on: true, card: null };
  try {
    return { on: true, card: await providerSavedCard(ctx.integrations, target, owner) };
  } catch {
    return { on: true, card: null };
  }
}

// --- One payment at a time ------------------------------------------------------------------------

async function checkoutsOf(ctx: HandlerContext, orderId: string, provider: string) {
  return ctx.db
    .selectFrom("core_order_checkout")
    .select(["ref", "amount"])
    .where("order_id", "=", orderId)
    .where("provider", "=", provider)
    .orderBy("created_at", "desc")
    .limit(MOST_OPEN)
    .execute();
}

/**
 * Closes every payment opened for an order. True when one of them was paid first: the provider's
 * event is on its way, and nothing else may be opened or given up.
 */
export async function closePayments(
  ctx: HandlerContext,
  target: PaymentsTarget,
  orderId: string,
): Promise<{ paid: boolean; opened: number }> {
  const rows = await checkoutsOf(ctx, orderId, target.provider);
  const statuses = await Promise.all(
    rows.map((row) => expireProviderCheckout(ctx.integrations, target, row.ref)),
  );
  // All of them, past the ones asked about: the number names the next payment at the provider, and
  // one used before would be answered with the closed payment it named.
  const { n } = await ctx.db
    .selectFrom("core_order_checkout")
    .select((eb) => eb.fn.countAll().as("n"))
    .where("order_id", "=", orderId)
    .where("provider", "=", target.provider)
    .executeTakeFirstOrThrow();
  return { paid: statuses.includes("complete"), opened: Number(n) };
}

// --- Paying ---------------------------------------------------------------------------------------

export const IN_APP_STATES = ["to_pay", "paying", "paid", "gone"] as const;
export type InAppState = (typeof IN_APP_STATES)[number];

export interface InAppPayment {
  /** `page`: open `url`. `card`: charge the saved card next. `paying`, `paid`: nothing to open. */
  next: "page" | "card" | "paying" | "paid";
  url: string | null;
  amount: number;
  currency: string;
  credit: number;
  expiresAt: string | null;
}

const gone = (row: OrderRow) =>
  new ConflictError("The time to pay for this ran out. Try again.", {
    rule: "hold_gone",
    order: row.id,
    state: row.state,
  });

const lapsed = (row: OrderRow, now: string) =>
  row.expires_at !== null && Date.parse(row.expires_at) <= Date.parse(now);

/**
 * Opens what the signed-in person pays their order with in the app: the provider's page, or, with
 * `card`, one payment prepared on the card they already have (nothing is charged until
 * `chargeInApp`). What was opened for the order before is closed first.
 */
export async function payInApp(
  ctx: HandlerContext,
  row: OrderRow,
  input: { credit: boolean; card: boolean },
): Promise<InAppPayment> {
  const said = (next: "paying" | "paid"): InAppPayment => ({
    next,
    url: null,
    amount: row.total,
    currency: row.currency,
    credit: 0,
    expiresAt: row.expires_at,
  });
  if (row.state === "paid") return said("paid");
  if (row.state !== "pending") throw gone(row);
  if (row.total === 0) {
    // Free (ADR 2431): it is theirs now, and no card is asked for.
    if (lapsed(row, ctx.now)) throw gone(row);
    await openCheckout(ctx, row, { way: { attempt: 0, card: null }, credit: "cards" });
    return said("paid");
  }
  await assertPaysInApp(ctx);
  const lines = await ctx.db
    .selectFrom("core_order_line")
    .select(["object_type as object", "record_id as id"])
    .where("order_id", "=", row.id)
    .execute();
  await assertUsedInPerson(ctx, lines);
  const target = await paymentsTarget(ctx.db);
  const before = await closePayments(ctx, target, row.id);
  if (before.paid) return said("paying");
  if (lapsed(row, ctx.now)) throw gone(row);
  let card: SavedCardOwner | null = null;
  if (input.card) {
    card = (await loadOrderTax(ctx.db)) ? null : await cardOwner(ctx, target);
    if (!card) {
      throw new ValidationError("There is no saved card to use. Pay with a card instead.", {
        rule: "no_saved_card",
      });
    }
  }
  const opened: OpenedCheckout = await openCheckout(ctx, row, {
    way: { attempt: before.opened, card },
    credit: input.credit ? "own" : "cards",
  });
  return {
    next: opened.amount === 0 ? "paid" : card ? "card" : "page",
    url: opened.amount === 0 || card ? null : opened.url,
    amount: opened.amount,
    currency: opened.currency,
    credit: opened.credit,
    expiresAt: row.expires_at,
  };
}

/**
 * Charges the saved card for the payment `payInApp` prepared, for exactly the amount the person
 * was shown. One payment is taken at most once, however often this is asked.
 */
export async function chargeInApp(
  ctx: HandlerContext,
  row: OrderRow,
  amount: number,
): Promise<"paid" | "declined" | "pending"> {
  if (row.state === "paid") return "paid";
  if (row.state !== "pending" || lapsed(row, ctx.now)) throw gone(row);
  await assertPaysInApp(ctx);
  const target = await paymentsTarget(ctx.db);
  const [latest] = await checkoutsOf(ctx, row.id, target.provider);
  if (!latest || latest.ref !== row.provider_ref) {
    throw new ConflictError("There is no payment to make. Start again.", { rule: "no_payment" });
  }
  if (latest.amount !== amount) {
    throw new ConflictError("The price has changed. Check it and pay again.", {
      rule: "price_changed",
    });
  }
  return chargeProviderSavedCard(ctx.integrations, target, latest.ref);
}

/**
 * How an order stands for the app: still to pay, being paid (the provider has it, its event is on
 * its way), paid, or gone. The provider is asked only while the order is unpaid and something was
 * opened for it.
 */
export async function inAppState(ctx: HandlerContext, row: OrderRow): Promise<InAppState> {
  if (row.state === "paid" || row.state === "part_paid") return "paid";
  if (row.state !== "pending") return "gone";
  const over = lapsed(row, ctx.now);
  if (!row.provider || !row.provider_ref || row.provider === "host")
    return over ? "gone" : "to_pay";
  const target = await paymentsTarget(ctx.db);
  const status: CheckoutStatus = await readProviderCheckout(
    ctx.integrations,
    target,
    row.provider_ref,
  );
  if (status === "complete") return "paying";
  return over ? "gone" : "to_pay";
}

/** How a plan the signed-in person started in the app stands. Another's is not found. */
export async function startedInApp(
  ctx: HandlerContext,
  id: string,
): Promise<{ state: InAppState; waits: boolean }> {
  const personId = ctx.principal.kind === "customer" ? ctx.principal.personId : null;
  const page = await ctx.db
    .selectFrom("core_subscription_checkout")
    .select(["ref", "provider", "payer_person_id"])
    .where("id", "=", id)
    .executeTakeFirst();
  if (!page || !personId || page.payer_person_id !== personId) {
    throw new NotFoundError("subscription", id);
  }
  // The subscription takes its checkout's id once the provider confirms it (ADR 0485).
  const made = await ctx.db
    .selectFrom("core_subscription")
    .select("state")
    .where("id", "=", id)
    .executeTakeFirst();
  // The first payment is taken once a health answer lets them train (stage 177, ADR 2373).
  const waits = await isWaiting(ctx.db, id);
  if (made) {
    const over = made.state === "expired";
    return { state: over ? "gone" : made.state === "incomplete" ? "paying" : "paid", waits };
  }
  const status = await readProviderCheckout(
    ctx.integrations,
    await paymentsTarget(ctx.db),
    page.ref,
  );
  return {
    state: status === "complete" ? "paying" : status === "open" ? "to_pay" : "gone",
    waits,
  };
}

/**
 * Gives up an unpaid order and what it holds, because the person picked something else. What was
 * opened to pay it is closed first; one paid meanwhile is not given up.
 */
export async function letGo(ctx: HandlerContext, row: OrderRow): Promise<void> {
  if (row.state === "expired" || row.state === "cancelled") return;
  if (row.state !== "pending") {
    throw new ConflictError("This is paid for, so it is cancelled, not given up.", {
      rule: "being_paid",
      order: row.id,
    });
  }
  let target: PaymentsTarget | null = null;
  try {
    target = await paymentsTarget(ctx.db);
  } catch (error) {
    if (!isNotConnected(error)) throw error;
  }
  if (target && (await closePayments(ctx, target, row.id)).paid) {
    throw new ConflictError("Your payment is going through. Wait a moment.", {
      rule: "being_paid",
      order: row.id,
    });
  }
  await changeOrder(ctx, row, "cancelled", { cancelled_at: ctx.now }, "customer");
}

// --- When the time to pay is over -----------------------------------------------------------------

/** How long past its time an order is kept while its payment is being heard about. */
export const HEAR_MINUTES = 30;
/** How many orders' payments are closed at once. */
const CLOSE_AT_ONCE = 5;

/**
 * Of these orders whose time is up, the ones to keep a little longer (ADR 2311). An order that
 * holds a place gives it back only once nothing can be paid for it: its open payments are closed at
 * the provider first. One that was paid just before, or whose provider did not answer, is kept
 * until the next minute, for HEAR_MINUTES at most.
 */
export async function stillPaying(
  ctx: HandlerContext,
  rows: readonly OrderRow[],
): Promise<Set<string>> {
  const kept = new Set<string>();
  const since = Date.parse(ctx.now) - HEAR_MINUTES * 60_000;
  const recent = rows.filter((r) => r.provider_ref && Date.parse(r.expires_at as string) > since);
  if (!recent.length || !ctx.integrations?.callAsHost) return kept;
  const lines = await ctx.db
    .selectFrom("core_order_line")
    .select(["order_id", "object_type"])
    .where(
      "order_id",
      "in",
      recent.map((r) => r.id),
    )
    .execute();
  const holds = new Set(
    lines.filter((l) => getObject(l.object_type)?.sellable?.moves).map((l) => l.order_id),
  );
  const due = recent.filter((r) => holds.has(r.id));
  if (!due.length) return kept;
  let target: PaymentsTarget;
  try {
    target = await paymentsTarget(ctx.db);
  } catch (error) {
    if (isNotConnected(error)) return kept;
    throw error;
  }
  for (let i = 0; i < due.length; i += CLOSE_AT_ONCE) {
    await Promise.all(
      due.slice(i, i + CLOSE_AT_ONCE).map(async (row) => {
        try {
          if ((await closePayments(ctx, target, row.id)).paid) kept.add(row.id);
        } catch {
          kept.add(row.id);
        }
      }),
    );
  }
  return kept;
}

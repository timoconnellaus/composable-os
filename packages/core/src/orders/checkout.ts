// Opening a checkout (stage 25, ADR 0429): the provider's hosted page for one payment on an order.
//
// What the page charges is the host's: `chargeFor` says it, from the order as the host reads it.
// A buyer chooses an amount only towards a part-paid order's balance, between the set minimum and
// the balance. The buyer is sent back to `returnUrl`, which must be on an origin the deployment
// lists; coming back there tells the host nothing. Only the provider's verified webhook marks a
// payment (orders/events.ts).

import { sha256Hex } from "../digest.ts";
import { ConflictError, ValidationError } from "../errors.ts";
import type { HandlerContext } from "../operation.ts";
import { holdCredit, planCredit } from "../stored-value/pay.ts";
import {
  openProviderCheckout,
  type ProviderCheckout,
  paymentsTarget,
  prepareProviderSavedCard,
  type SavedCardOwner,
} from "./gateway.ts";
import { type Charge, chargeFor, chargeOptions, type OrderRow } from "./orders.ts";
import { payWithCredit } from "./payments.ts";
import { isAllowedReturnUrl, loadMinPartPayment, loadReturnOrigins } from "./settings.ts";
import { discountsWaiting } from "./staff-discounts.ts";
import { checkoutTax } from "./tax.ts";

export interface OpenedCheckout {
  url: string;
  provider: string;
  ref: string;
  amount: number;
  currency: string;
  kind: Charge["kind"];
  expiresAt: string | null;
  /** What credit or a gift card pays of it (ADR 2151): `amount` is the rest. */
  credit: number;
}

/** What the payments gatekeeper is told instead of an address when somebody pays in the app. */
export const RETURN_TO_APP = "app";

/** How long the provider's page stays open after it is made (its sessions last a day). */
export const CHECKOUT_OPEN_HOURS = 24;

/**
 * Refuses a change to what an invoice's order is owed (a credit note, a recorded payment) while a
 * payment page opened for it in the last day has had no payment since (stage 35): the page asks
 * for the old amount, and a payment made there would no longer match. The buyer may be on that page
 * now, so the host does not close it under them: it waits for the page to be paid or to lapse.
 */
export async function refusePageOpen(ctx: HandlerContext, row: OrderRow, what: string) {
  const since = new Date(Date.parse(ctx.now) - CHECKOUT_OPEN_HOURS * 3_600_000).toISOString();
  const page = await ctx.db
    .selectFrom("core_order_checkout")
    .select(["created_at"])
    .where("order_id", "=", row.id)
    .where("created_at", ">", since)
    .orderBy("created_at", "desc")
    .limit(1)
    .executeTakeFirst();
  if (!page) return;
  const paidSince = await ctx.db
    .selectFrom("core_order_payment")
    .select("event_id")
    .where("order_id", "=", row.id)
    // A payment made on a page (a recorded one leaves the page open).
    .where("provider", "!=", "host")
    .where("received_at", ">=", page.created_at)
    .limit(1)
    .executeTakeFirst();
  if (paidSince) return;
  throw new ConflictError(
    `A payment page for this invoice was opened for what it owed then: ${what} once it is paid, or after it lapses (a day after it opened)`,
    { rule: "checkout_open", order: row.id, openedAt: page.created_at },
  );
}

/** A retried press of "Pay" within ten minutes, for the same amount, opens the same page. */
const IDEMPOTENCY_WINDOW_MS = 10 * 60_000;

/** The first 8 bytes of the SHA-256 of `text`, as 16 hex characters. */
async function shortHash(text: string): Promise<string> {
  return (await sha256Hex(text)).slice(0, 16);
}

const KIND_WORDS: Record<Charge["kind"], string> = {
  full: "",
  deposit: "Deposit: ",
  balance: "Balance: ",
  part: "Towards the balance: ",
};

/**
 * Opens the provider's page for what `row` may be charged now, and records the checkout in the
 * calling operation's batch. Refuses a deployment with no payment account, a return address off
 * the deployment's list, an amount `chargeFor` refuses, and an order with a staff discount
 * waiting for approval (ADR 0691): its price is not settled until a person decides.
 */
export async function openCheckout(
  ctx: HandlerContext,
  row: OrderRow,
  input: {
    /** Where the buyer comes back to. Left out only for a payment made in the app (`way`). */
    returnUrl?: string | undefined;
    /**
     * Paid in the phone app (stage 171, ADR 2310): the provider's page, followed by the
     * gatekeeper's own "go back to the app", or with `card` one payment prepared on the card the
     * payer has already. `attempt` is how many were opened for the order before: each is closed
     * before the next, so each is a new one.
     */
    way?: { attempt: number; card: SavedCardOwner | null } | undefined;
    amount?: number | undefined;
    /**
     * Whether the payer's own credit is used first (ADR 2151); left out, only what the order
     * holds. `cards`: they said not to use their credit, so only a gift card on the order.
     */
    credit?: "own" | "held" | "cards" | undefined;
  },
): Promise<OpenedCheckout> {
  const { way } = input;
  const returnUrl = way ? RETURN_TO_APP : (input.returnUrl ?? "");
  if (!way && !isAllowedReturnUrl(returnUrl, await loadReturnOrigins(ctx.db))) {
    throw new ValidationError("The return address is not on this deployment's list of sites", {
      field: "returnUrl",
      rule: "return_origin",
    });
  }
  const charge = chargeFor(
    row,
    await loadMinPartPayment(ctx.db),
    input.amount,
    await chargeOptions(ctx.db, row),
  );
  if (row.state === "pending" && (await discountsWaiting(ctx.db, row.id, ctx.now)) > 0) {
    throw new ConflictError(
      "A discount on this order is waiting for approval: pay once it is decided",
      {
        rule: "discount_waiting",
        order: row.id,
      },
    );
  }
  const credit = row.invoice_id
    ? { credit: 0, extra: [] }
    : await planCredit(ctx, row, charge.amount, input.credit ?? "held");
  const asked = charge.amount - credit.credit;
  if (asked === 0) {
    // Nothing is left for a card: paid now, and the buyer goes straight back.
    await payWithCredit(ctx, row, { amount: credit.credit, extra: credit.extra, by: null });
    return {
      url: returnUrl,
      provider: "host",
      ref: row.id,
      amount: 0,
      currency: charge.currency,
      kind: charge.kind,
      expiresAt: null,
      credit: credit.credit,
    };
  }
  // A business with no payment account takes no card online.
  const target = await paymentsTarget(ctx.db);
  holdCredit(ctx, row, credit);
  const lines = await ctx.db
    .selectFrom("core_order_line")
    .select(["title", "quantity"])
    .where("order_id", "=", row.id)
    .orderBy("position")
    .execute();
  const items = lines.map((l) => (l.quantity > 1 ? `${l.quantity} x ${l.title}` : l.title));
  const description = `${KIND_WORDS[charge.kind]}${items.join(", ")}`.slice(0, 200) || row.id;
  const bucket = Math.floor(Date.parse(ctx.now) / IDEMPOTENCY_WINDOW_MS);
  const idempotencyKey = way
    ? `${row.id}:${row.version}:${asked}:${way.card ? "card" : "app"}:${way.attempt}`
    : `${row.id}:${row.version}:${asked}:${bucket}:${await shortHash(returnUrl)}`;
  // Tax at checkout (ADR 0479): null unless an admin turned it on and the lines declare a code,
  // and then the request is exactly as before. An invoice's order asks the provider for none,
  // tax at checkout on or off: its tax was worked out on the document (ADRs 0731 and 0732).
  const taxed = row.invoice_id
    ? null
    : await checkoutTax(ctx.db, row.id, asked, KIND_WORDS[charge.kind]);
  const tax = taxed?.tax ?? null;
  const payment = { orderId: row.id, amount: asked, currency: charge.currency, description };
  const opened: ProviderCheckout = way?.card
    ? {
        provider: target.provider,
        ref: await prepareProviderSavedCard(ctx.integrations, target, {
          ...way.card,
          ...payment,
          idempotencyKey,
        }),
        url: "",
        expiresAt: null,
      }
    : await openProviderCheckout(ctx.integrations, target, {
        ...payment,
        returnUrl,
        ...(row.email ? { customerEmail: row.email } : {}),
        idempotencyKey: tax ? `${idempotencyKey}:tax` : idempotencyKey,
        ...(tax ? { tax } : {}),
      });
  ctx.write(
    ctx.db
      .insertInto("core_order_checkout")
      .values({
        provider: opened.provider,
        ref: opened.ref,
        order_id: row.id,
        amount: asked,
        credit: credit.credit,
        currency: charge.currency,
        kind: charge.kind,
        created_at: ctx.now,
        // Without a buyer's address (ADR 0682): the provider was told where posted goods go.
        tax_lines: taxed ? JSON.stringify(taxed.stored) : null,
      })
      .onConflict((oc) => oc.columns(["provider", "ref"]).doNothing()),
    // The latest checkout's reference, for staff and the provider's dashboard. Not a record field
    // and not the order's money, so it is written without a move.
    ctx.db
      .updateTable("core_order")
      .set({ provider: opened.provider, provider_ref: opened.ref })
      .where("id", "=", row.id),
  );
  return {
    url: opened.url,
    provider: opened.provider,
    ref: opened.ref,
    amount: asked,
    currency: charge.currency,
    kind: charge.kind,
    expiresAt: opened.expiresAt,
    credit: credit.credit,
  };
}

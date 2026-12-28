// The payments gatekeeper as the host sees it (stage 25, ADR 0429): the org connection that takes
// money, and the three calls the host makes on it. Core never imports the gatekeeper's package:
// the shapes here are the session's (packages/gatekeeper-payments/src/types.d.ts), as JSON.
//
// - Opening a checkout and sending the confirmation email are the host's own calls
//   (`callAsHost`): no person or agent asked for them, they move no money, and the host composed
//   what they say.
// - A refund is the caller's call (`call`, as the person or agent asking): the gatekeeper submits
//   it as the outbound action `payments.refund`, which waits for a person with `orders:refund`.
import { type CoreDatabase, jsonColumn } from "@composable-os/db";
import type { Kysely } from "kysely";
import { ConfigError, ConflictError, OperationError } from "../errors.ts";
import type {
  IntegrationCaller,
  IntegrationCallResult,
  IntegrationRuntime,
} from "../integrations/runtime.ts";
import type { CheckoutTax } from "./tax.ts";

/** The vendor of the payments gatekeeper (a connections process module, `/gatekeeper/payments/*`). */
export const PAYMENTS_VENDOR = "payments";
export const PAYMENTS_RESOURCE_PATTERN = "payments://merchant/:provider";
/** The outbound action kind of a refund. Never auto-applied; approved only by a person. */
export const REFUND_ACTION_KIND = "payments.refund";

export type PaymentsProviderName = "stripe" | "fake";

/** A bound payment account: the org connection and its `payments://merchant/<provider>` facet. */
export interface PaymentsTarget {
  connectionId: string;
  /** The bound resource's key on the connection. */
  resource: string;
  provider: PaymentsProviderName;
}

export interface CheckoutRequest {
  orderId: string;
  amount: number;
  currency: string;
  description: string;
  returnUrl: string;
  customerEmail?: string | undefined;
  idempotencyKey: string;
  /** Tax at checkout (ADR 0479): absent, the request is exactly as before tax existed. */
  tax?: CheckoutTax;
}

/** The tax the provider calculated on a payment (gatekeeper PaymentsTaxReport). */
export interface PaymentsTaxReport {
  amount: number;
  country: string | null;
  lines: { ref: string; amount: number }[];
}

export interface ProviderCheckout {
  provider: PaymentsProviderName;
  ref: string;
  url: string;
  expiresAt: string | null;
}

export interface RefundRequest {
  orderId: string;
  paymentRef: string;
  amount: number;
  currency: string;
  reason: string;
  refundId: string;
  /** A subscription period's invoice: the refund is credited on it (ADR 0486). */
  invoiceRef?: string;
}

/** A subscription as the gatekeeper read it (gatekeeper PaymentsSubscription). */
export interface ProviderSubscription {
  provider: PaymentsProviderName;
  ref: string;
  customerRef: string | null;
  subscriptionId: string | null;
  status:
    | "incomplete"
    | "incomplete_expired"
    | "trialing"
    | "active"
    | "past_due"
    | "unpaid"
    | "paused"
    | "canceled";
  amount: number;
  currency: string;
  interval: "week" | "month" | "year" | null;
  /** Charged every this many intervals (stage 151). */
  intervalCount: number;
  cancelAtPeriodEnd: boolean;
  /** A date it ends on set at the provider another way (its dashboard); resume does not undo it. */
  cancelAt: string | null;
  trialEnd: string | null;
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  canceledAt: string | null;
  endedAt: string | null;
  endReason: string | null;
  observedAt: string;
}

/** One invoice of a subscription (gatekeeper PaymentsInvoice). */
export interface ProviderInvoice {
  ref: string;
  status: string;
  amountPaid: number;
  amountDue: number;
  currency: string;
  paymentRef: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  billingReason: string | null;
  attemptCount: number;
  nextAttemptAt: string | null;
  hostedUrl: string | null;
  tax?: { amount: number; country: string | null };
  /** What the host put on it beside the plan (ADR 2201), inside `amountDue`. */
  charges?: { chargeId: string; ref: string; amount: number }[];
}

export type SubscriptionTrigger =
  | "checkout_completed"
  | "created"
  | "updated"
  | "deleted"
  | "paused"
  | "resumed"
  | "trial_will_end"
  | "invoice_paid"
  | "invoice_payment_failed"
  | "invoice_action_required"
  | "invoice_finalization_failed";

/** What the host asks the gatekeeper for to start a subscription (ADR 0485). */
export interface SubscriptionCheckoutRequest {
  subscriptionId: string;
  amount: number;
  currency: string;
  interval: "week" | "month" | "year";
  /** Charged every this many intervals (stage 151). */
  intervalCount: number;
  /** What is paid at the start when it is not one full period (a shared payment day). */
  firstPart?: { amount: number; until: string; description: string };
  /** What is charged once with the first payment (ADR 2200), each its own line. */
  fees?: { ref: string; amount: number; description: string }[];
  description: string;
  returnUrl: string;
  customerEmail?: string;
  customerRef?: string;
  trialDays?: number;
  trialEnd?: string;
  idempotencyKey: string;
  tax?: { behavior: "inclusive"; taxCode: string };
}

/** A verified event, as the gatekeeper delivers it to the host's hook. */
export type PaymentsEvent =
  | {
      kind: "payment";
      provider: PaymentsProviderName;
      eventId: string;
      orderId: string;
      checkoutRef: string;
      amount: number;
      currency: string;
      paymentRef: string | null;
      occurredAt: string;
      tax?: PaymentsTaxReport;
    }
  | {
      kind: "refund";
      provider: PaymentsProviderName;
      eventId: string;
      orderId: string | null;
      refundId: string | null;
      refundRef: string;
      paymentRef: string | null;
      amount: number;
      currency: string;
      occurredAt: string;
      tax?: { amount: number };
      /** A credit note's report of the tax refund `refundRef` gave back; it confirms nothing. */
      creditNote?: boolean;
    }
  | {
      kind: "subscription";
      provider: PaymentsProviderName;
      eventId: string;
      trigger: SubscriptionTrigger;
      /** A current read of the subscription, made when the event arrived (ADR 0485). */
      subscription: ProviderSubscription;
      invoice?: ProviderInvoice;
      occurredAt: string;
    };

/**
 * Why a refusal for want of a payment account says so (the owner, 2026-12-15: a business may take
 * no money online at all). It is the business's choice, not a fault: refused as not on sale, the
 * rule a buyer's screen already words, and never logged as an error.
 */
export const PAYMENTS_NOT_CONNECTED = "payments_not_connected";

const notConnected = () =>
  new ConflictError("This business does not take payments online", {
    rule: "not_for_sale",
    reason: PAYMENTS_NOT_CONNECTED,
  });

/** Whether `error` is the refusal of a host with no payment account bound. */
export function isNotConnected(error: unknown): boolean {
  return (
    error instanceof OperationError &&
    (error.details as { reason?: unknown } | undefined)?.reason === PAYMENTS_NOT_CONNECTED
  );
}

/**
 * The deployment's payment account: the first active org connection of the payments gatekeeper
 * with a payment account bound. Refuses when there is none.
 */
export async function paymentsTarget(db: Kysely<CoreDatabase>): Promise<PaymentsTarget> {
  const rows = await db
    .selectFrom("core_integration_connection")
    .select(["id", "resources", "status", "scope"])
    .where("vendor", "=", PAYMENTS_VENDOR)
    .where("scope", "=", "org")
    .where("status", "=", "active")
    .orderBy("created_at")
    .execute();
  for (const row of rows) {
    let resources: { key?: unknown; url?: unknown; pattern?: unknown }[] = [];
    try {
      const parsed = jsonColumn(row.resources) as unknown;
      if (Array.isArray(parsed)) resources = parsed as typeof resources;
    } catch {}
    for (const bound of resources) {
      if (bound.pattern !== PAYMENTS_RESOURCE_PATTERN || typeof bound.key !== "string") continue;
      const provider = typeof bound.url === "string" ? providerOfUrl(bound.url) : null;
      if (provider) return { connectionId: row.id, resource: bound.key, provider };
    }
  }
  throw notConnected();
}

export function providerOfUrl(url: string): PaymentsProviderName | null {
  const match = /^payments:\/\/merchant\/(stripe|fake)$/.exec(url);
  return match ? (match[1] as PaymentsProviderName) : null;
}

function requireHostCalls(integrations: IntegrationRuntime | undefined) {
  const call = integrations?.callAsHost;
  if (!integrations || !call) {
    throw new ConfigError("Payments need the integration host, which is not reachable here");
  }
  return call.bind(integrations);
}

/** Opens the provider's hosted page for one payment. The host's own call. */
export async function openProviderCheckout(
  integrations: IntegrationRuntime | undefined,
  target: PaymentsTarget,
  request: CheckoutRequest,
): Promise<ProviderCheckout> {
  const call = requireHostCalls(integrations);
  const result = await call({
    connectionId: target.connectionId,
    resource: target.resource,
    method: "createCheckout",
    args: [request],
    purpose: "orders",
  });
  const value = result.value as Partial<ProviderCheckout> | null;
  if (!value || typeof value.ref !== "string" || typeof value.url !== "string") {
    throw new ConfigError("The payments gatekeeper did not open a checkout");
  }
  return {
    provider: value.provider === "stripe" ? "stripe" : target.provider,
    ref: value.ref,
    url: value.url,
    expiresAt: typeof value.expiresAt === "string" ? value.expiresAt : null,
  };
}

/**
 * A pretend payment (the demo's, issue #610): pays one of the fake provider's checkouts as its
 * page's Pay does, so the provider's verified events arrive as for a real payment. The host's own
 * call; the gatekeeper refuses it unless the provider is the fake one and the fake provider is on.
 */
export async function payPretendCheckout(
  integrations: IntegrationRuntime | undefined,
  target: PaymentsTarget,
  ref: string,
): Promise<boolean> {
  if (target.provider !== "fake") return false;
  const call = requireHostCalls(integrations);
  const result = await call({
    connectionId: target.connectionId,
    resource: target.resource,
    method: "payPretendCheckout",
    args: [ref],
    purpose: "orders",
  });
  return (result.value as { paid?: unknown } | null)?.paid === true;
}

/** What became of one payment the host asked for (stage 171): the gatekeeper's status. */
export type CheckoutStatus = "open" | "complete" | "expired";

async function checkoutStatus(
  integrations: IntegrationRuntime | undefined,
  target: PaymentsTarget,
  method: "readCheckout" | "expireCheckout",
  ref: string,
): Promise<CheckoutStatus> {
  const result = await requireHostCalls(integrations)({
    connectionId: target.connectionId,
    resource: target.resource,
    method,
    args: [ref],
    purpose: "orders",
  });
  const status = (result.value as { status?: unknown } | null)?.status;
  if (status !== "open" && status !== "complete" && status !== "expired") {
    throw new ConfigError("The payments gatekeeper did not say what became of a payment");
  }
  return status;
}

/** What became of a payment, as the provider says it now. */
export const readProviderCheckout = (
  integrations: IntegrationRuntime | undefined,
  target: PaymentsTarget,
  ref: string,
) => checkoutStatus(integrations, target, "readCheckout", ref);

/** Closes a payment still open, so it can never be paid, and says what it is after. */
export const expireProviderCheckout = (
  integrations: IntegrationRuntime | undefined,
  target: PaymentsTarget,
  ref: string,
) => checkoutStatus(integrations, target, "expireCheckout", ref);

/** Whose saved card: the payer's provider customer, and the subscription it pays for. */
export interface SavedCardOwner {
  customerRef: string;
  subscriptionRef?: string;
}
export interface SavedCard {
  brand: string;
  last4: string;
}

/** The card a payer already has with the business, or null. */
export async function providerSavedCard(
  integrations: IntegrationRuntime | undefined,
  target: PaymentsTarget,
  owner: SavedCardOwner,
): Promise<SavedCard | null> {
  const result = await requireHostCalls(integrations)({
    connectionId: target.connectionId,
    resource: target.resource,
    method: "savedCard",
    args: [owner],
    purpose: "orders",
  });
  const card = result.value as Partial<SavedCard> | null;
  return card && typeof card.brand === "string" && typeof card.last4 === "string"
    ? { brand: card.brand, last4: card.last4 }
    : null;
}

/** Prepares one payment on the payer's saved card. Moves no money. */
export async function prepareProviderSavedCard(
  integrations: IntegrationRuntime | undefined,
  target: PaymentsTarget,
  request: SavedCardOwner & {
    orderId: string;
    amount: number;
    currency: string;
    description: string;
    idempotencyKey: string;
  },
): Promise<string> {
  const result = await requireHostCalls(integrations)({
    connectionId: target.connectionId,
    resource: target.resource,
    method: "prepareSavedCard",
    args: [request],
    purpose: "orders",
  });
  const ref = (result.value as { ref?: unknown } | null)?.ref;
  if (typeof ref !== "string") {
    throw new ConfigError("The payments gatekeeper did not prepare a payment");
  }
  return ref;
}

/** Charges a payment `prepareProviderSavedCard` made: at most once, however often it is asked. */
export async function chargeProviderSavedCard(
  integrations: IntegrationRuntime | undefined,
  target: PaymentsTarget,
  ref: string,
): Promise<"paid" | "declined" | "pending"> {
  const result = await requireHostCalls(integrations)({
    connectionId: target.connectionId,
    resource: target.resource,
    method: "chargeSavedCard",
    args: [ref],
    purpose: "orders",
  });
  const status = (result.value as { status?: unknown } | null)?.status;
  return status === "paid" || status === "declined" ? status : "pending";
}

/** Moves one of the fake provider's subscriptions on by a step (a failed charge): the demo's. */
export async function stepPretendSubscription(
  integrations: IntegrationRuntime | undefined,
  target: PaymentsTarget,
  ref: string,
  step: "renew" | "fail" | "retry_fail" | "recover" | "give_up" | "pause_ends",
): Promise<boolean> {
  if (target.provider !== "fake") return false;
  const call = requireHostCalls(integrations);
  const result = await call({
    connectionId: target.connectionId,
    resource: target.resource,
    method: "stepPretendSubscription",
    args: [ref, step],
    purpose: "orders",
  });
  return (result.value as { ok?: unknown } | null)?.ok === true;
}

/**
 * Asks the gatekeeper for a refund, as `caller`. The gatekeeper submits it as a
 * `payments.refund` outbound action: the result's `pending` holds the action waiting for approval.
 */
export async function requestProviderRefund(
  integrations: IntegrationRuntime | undefined,
  target: PaymentsTarget,
  caller: IntegrationCaller,
  request: RefundRequest,
): Promise<IntegrationCallResult> {
  if (!integrations) {
    throw new ConfigError("Payments need the integration host, which is not reachable here");
  }
  return integrations.call({
    connectionId: target.connectionId,
    resource: target.resource,
    method: "refund",
    args: [request],
    caller,
  });
}

/**
 * A subscription call the host makes for itself (ADR 0485): opening the provider's page, asking
 * it to end a subscription at its period's end or undo that, or opening its portal. Each is made
 * only after the host's operation has established the caller may (their own subscription).
 * Cancel and resume are the gatekeeper's outbound actions, which the host's own call applies at
 * once; the subscription's state changes only when the provider's verified event says so.
 */
export async function callSubscriptionGatekeeper(
  integrations: IntegrationRuntime | undefined,
  target: PaymentsTarget,
  method:
    | "createSubscriptionCheckout"
    | "getSubscriptionCheckout"
    | "expireSubscriptionCheckout"
    | "cancelSubscription"
    | "resumeSubscription"
    | "changeSubscription"
    | "pauseSubscription"
    | "unpauseSubscription"
    | "voidPendingUpdate"
    | "addCharge"
    | "removeCharge"
    | "getSubscription"
    | "openPortal"
    | "updateCustomerEmail",
  request: unknown,
): Promise<IntegrationCallResult> {
  const call = requireHostCalls(integrations);
  return call({
    connectionId: target.connectionId,
    resource: target.resource,
    method,
    args: [request],
    purpose: "orders",
  });
}

/** Sends one email the host composed (a confirmation), through an email channel target. */
export async function sendHostEmail(
  integrations: IntegrationRuntime | undefined,
  target: { connectionId: string; resource: string },
  message: {
    to: string;
    subject: string;
    text: string;
    /** A send retried after a crash sends nothing twice (ADR 0574). */
    idempotencyKey?: string;
  },
  purpose: "orders" | "gift-cards" = "orders",
): Promise<IntegrationCallResult> {
  const call = requireHostCalls(integrations);
  return call({
    connectionId: target.connectionId,
    resource: target.resource,
    method: "send",
    args: [
      {
        to: [message.to],
        subject: message.subject,
        text: message.text,
        ...(message.idempotencyKey ? { idempotencyKey: message.idempotencyKey } : {}),
      },
    ],
    purpose,
  });
}

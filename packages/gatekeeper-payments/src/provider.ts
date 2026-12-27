// The provider-neutral interface every payment provider implements, and the configuration that
// says which providers this deployment offers. The host never sees a provider's keys: the
// connections process holds them, sealed in the client's schema (stage 73 step 4).

import type {
  PaymentsAddChargeInput,
  PaymentsCancelSubscriptionInput,
  PaymentsChangeSubscriptionInput,
  PaymentsCheckoutInput,
  PaymentsCustomerEmailInput,
  PaymentsEvent,
  PaymentsListPayoutsInput,
  PaymentsPauseSubscriptionInput,
  PaymentsPayment,
  PaymentsPayoutLinePage,
  PaymentsPayoutLinesInput,
  PaymentsPayoutPage,
  PaymentsPortalInput,
  PaymentsPresentation,
  PaymentsPresentInput,
  PaymentsProviderName,
  PaymentsReader,
  PaymentsRefundInput,
  PaymentsRegisterReaderInput,
  PaymentsRemoveChargeInput,
  PaymentsRemoveReaderInput,
  PaymentsResumeSubscriptionInput,
  PaymentsSavedCard,
  PaymentsSavedCardInput,
  PaymentsSavedCardOwner,
  PaymentsSubscription,
  PaymentsSubscriptionCheckoutInput,
  PaymentsSubscriptionTrigger,
  PaymentsUnpauseSubscriptionInput,
  PaymentsVoidUpdateInput,
} from "./types.js";

export type CheckoutInput = PaymentsCheckoutInput;
export type RefundInput = PaymentsRefundInput;
export type SubscriptionCheckoutInput = PaymentsSubscriptionCheckoutInput;

/**
 * A verified subscription event whose content the gatekeeper reads from the provider before it is
 * stored (ADR 0485): the event names what happened; the read says what is true now.
 */
export type PendingRead = {
  trigger: PaymentsSubscriptionTrigger;
  subscriptionRef: string;
  invoiceRef: string | null;
  occurredAt: string;
};

/** What a verified webhook delivery carries. */
export type VerifiedWebhook =
  | { ok: true; events: PaymentsEvent[]; eventId: string; reads?: PendingRead[] }
  /** `retry`: verified, but not yet readable in full; answered 500 so the provider sends it again. */
  | { ok: false; reason: string; retry?: boolean };

export interface PaymentProvider {
  readonly name: PaymentsProviderName;
  createCheckout(
    input: CheckoutInput,
  ): Promise<{ ref: string; url: string; expiresAt: string | null }>;
  getPayment(ref: string): Promise<PaymentsPayment>;
  /** What became of one payment: a checkout page's, or a saved card's (stage 171). */
  readCheckout(ref: string): Promise<"open" | "complete" | "expired">;
  /** Closes an open payment, so it can never be paid, and says what it is now (stage 171). */
  expireCheckout(ref: string): Promise<"open" | "complete" | "expired">;
  /** The card a payer already has here, or null (stage 171). */
  savedCard(owner: PaymentsSavedCardOwner): Promise<PaymentsSavedCard | null>;
  /** One unpaid payment on the payer's saved card. The same idempotency key makes no second one. */
  prepareSavedCard(input: PaymentsSavedCardInput): Promise<{ ref: string }>;
  /** Charges it, at most once however often it is asked. */
  chargeSavedCard(ref: string): Promise<"paid" | "declined" | "pending">;
  /**
   * Sends a refund. Throws `ActionApplyError` when the provider refused it before refunding
   * anything, and `ActionOutcomeUnknownError` when it may have gone through.
   */
  refund(input: RefundInput): Promise<{ refundRef: string; status: "pending" | "succeeded" }>;
  /** Opens the provider's page that takes the card and starts a subscription (ADR 0485). */
  createSubscriptionCheckout(
    input: SubscriptionCheckoutInput,
  ): Promise<{ ref: string; url: string; expiresAt: string | null }>;
  /** Reads one subscription now. */
  getSubscription(ref: string): Promise<PaymentsSubscription>;
  /** Whether a subscription checkout's page is still open, was submitted, or has expired. */
  getSubscriptionCheckout(ref: string): Promise<"open" | "complete" | "expired">;
  /** Closes an open page, so it can never be completed, and says what it is now (stage 151). */
  expireSubscriptionCheckout(ref: string): Promise<"open" | "complete" | "expired">;
  /**
   * Ends a subscription at its period's end or now. Throws `ActionApplyError` when the provider
   * refused before changing anything, `ActionOutcomeUnknownError` when it may have changed it.
   */
  cancelSubscription(input: PaymentsCancelSubscriptionInput): Promise<void>;
  /** Undoes a cancellation at the period's end. Throws as `cancelSubscription` does. */
  resumeSubscription(input: PaymentsResumeSubscriptionInput): Promise<void>;
  /**
   * A new price (stage 32b, ADR 0530): now, applied only once its prorated charge is paid, or from
   * the next invoice with nothing prorated. Throws as `cancelSubscription` does.
   */
  changeSubscription(input: PaymentsChangeSubscriptionInput): Promise<void>;
  /** The provider's own pause, from now or a moment, until a moment (ADR 0531). */
  pauseSubscription(input: PaymentsPauseSubscriptionInput): Promise<void>;
  /** Ends a pause now, or withdraws one that has not started. */
  unpauseSubscription(input: PaymentsUnpauseSubscriptionInput): Promise<void>;
  /** Cancels an upgrade's pending update (voids its open invoice). Refused when none is pending. */
  voidPendingUpdate(input: PaymentsVoidUpdateInput): Promise<void>;
  /**
   * Puts one amount on the subscription's next invoice, once per `chargeId` (stage 160). Throws
   * when the provider refused or did not answer: the same call again is safe.
   */
  addCharge(input: PaymentsAddChargeInput): Promise<{ ref: string }>;
  /** Takes it off again; `removed: false` when it is already on a payment. */
  removeCharge(input: PaymentsRemoveChargeInput): Promise<{ removed: boolean }>;
  /** Opens the customer portal for one customer: card, billing details and invoices only. */
  openPortal(input: PaymentsPortalInput): Promise<{ url: string }>;
  /**
   * Gives one customer a new email address (stage 48, ADR 0712). Throws as `cancelSubscription`
   * does.
   */
  updateCustomerEmail(input: PaymentsCustomerEmailInput): Promise<void>;
  /**
   * Registers a card reader to the account at its address (stage 50, ADR 0774). Throws
   * `ActionApplyError` when the provider refused it (a wrong or used code) and registered nothing.
   */
  registerReader(input: PaymentsRegisterReaderInput): Promise<PaymentsReader>;
  /** The account's readers, at most 100. */
  listReaders(): Promise<PaymentsReader[]>;
  /** Takes a reader off the account; one already gone is not an error. Throws as `refund` does. */
  removeReader(input: PaymentsRemoveReaderInput): Promise<void>;
  /**
   * A card-present payment of `amount` on the reader, the order id in its metadata. The same
   * idempotency key makes no second payment: a retry re-presents the same one, or answers `paid`.
   */
  presentPayment(input: PaymentsPresentInput): Promise<Omit<PaymentsPresentation, "provider">>;
  /** Clears the payment on the reader, if any. */
  cancelPresented(readerRef: string): Promise<void>;
  /**
   * Payouts arriving on or after `since`, a page at a time (stage 52 step 4, ADR 0793). Read only;
   * the bank destination is never read. Answers `unavailable` (never throws) when the account's
   * key may not read payouts; throws on anything else (a network failure, a 5xx).
   */
  listPayouts(input: PaymentsListPayoutsInput): Promise<PaymentsPayoutPage>;
  /** One payout's lines, a page at a time. As `listPayouts`. */
  payoutLines(input: PaymentsPayoutLinesInput): Promise<PaymentsPayoutLinePage>;
  /** Verifies a webhook delivery; returns the typed events it carries (possibly none), or a rejection reason. */
  verifyWebhook(
    headers: Record<string, string>,
    body: Uint8Array,
    nowSeconds: number,
  ): Promise<VerifiedWebhook>;
}

/**
 * The settings the payments gatekeeper reads (the connections process's environment for the
 * client, and the connection's sealed keys over it): every value a string, or absent.
 */
export type PaymentsSettings = {
  /** The public base the routes are served under: `<origin>/gatekeeper/payments`. */
  BASE_URL?: string | undefined;
  /** The Stripe API base; empty means https://api.stripe.com. Overridden by tests. */
  STRIPE_API_BASE?: string | undefined;
  /** A Stripe connected account id (acct_…), sent as Stripe-Account; empty for the key's own. */
  STRIPE_ACCOUNT?: string | undefined;
  /** The Stripe secret API key. Without it the Stripe payment account is refused. */
  STRIPE_SECRET_KEY?: string | undefined;
  /** The signing secret (`whsec_…`) of the Stripe webhook endpoint posting to `/in/stripe`. */
  STRIPE_WEBHOOK_SECRET?: string | undefined;
  /** "true" turns on the fake provider (development, tests and staging only, ADR 0485). */
  PAYMENTS_FAKE_PROVIDER?: string | undefined;
  /** The fake provider's own signing secret; unset, the public default, on localhost only. */
  PAYMENTS_FAKE_WEBHOOK_SECRET?: string | undefined;
};

/** The fake provider's signing secret when PAYMENTS_FAKE_WEBHOOK_SECRET is empty. Not a secret. */
export const DEFAULT_FAKE_WEBHOOK_SECRET = "fake-payments-dev-secret";

/** Reads a setting as a plain string. */
function stringVar(value: unknown): string {
  return typeof value === "string" ? value : "";
}

/** `value` without trailing slashes. */
export function stripTrailingSlashes(value: string): string {
  let end = value.length;
  while (end > 0 && value.charCodeAt(end - 1) === 47) --end;
  return end === value.length ? value : value.slice(0, end);
}

/** The public base the routes are served under, without a trailing slash. */
export function baseUrl(settings: PaymentsSettings): string {
  return stripTrailingSlashes(
    stringVar(settings.BASE_URL) || "http://localhost:5173/gatekeeper/payments",
  );
}

export function stripeApiBase(settings: PaymentsSettings): string {
  return stripTrailingSlashes(stringVar(settings.STRIPE_API_BASE) || "https://api.stripe.com");
}

export function stripeAccount(settings: PaymentsSettings): string {
  return stringVar(settings.STRIPE_ACCOUNT);
}

export function stripeSecretKey(settings: PaymentsSettings): string {
  return stringVar(settings.STRIPE_SECRET_KEY);
}

export function stripeWebhookSecret(settings: PaymentsSettings): string {
  return stringVar(settings.STRIPE_WEBHOOK_SECRET);
}

/**
 * Whether the fake provider is on: asked for (PAYMENTS_FAKE_PROVIDER=true), and either given its
 * own signing secret (PAYMENTS_FAKE_WEBHOOK_SECRET) or served on this machine only (a localhost
 * base, as the dev server and e2e run it). The default secret is public, so with it anyone who
 * can reach the webhook could report a fake payment or a paid subscription period; a deployment
 * reachable from elsewhere (a staging host) must set a secret of its own (ADR 0485).
 */
export function fakeEnabled(settings: PaymentsSettings): boolean {
  return stringVar(settings.PAYMENTS_FAKE_PROVIDER) === "true" && fakeSecretOrLocal(settings);
}

function fakeSecretOrLocal(settings: PaymentsSettings): boolean {
  if (stringVar(settings.PAYMENTS_FAKE_WEBHOOK_SECRET) !== "") return true;
  try {
    const { protocol, hostname } = new URL(baseUrl(settings));
    return protocol === "http:" && (hostname === "localhost" || hostname === "127.0.0.1");
  } catch {
    return false;
  }
}

export function fakeWebhookSecret(settings: PaymentsSettings): string {
  return stringVar(settings.PAYMENTS_FAKE_WEBHOOK_SECRET) || DEFAULT_FAKE_WEBHOOK_SECRET;
}

/** Why `provider` cannot be used in this deployment, or undefined when it can. */
export function unavailableReason(
  settings: PaymentsSettings,
  provider: PaymentsProviderName,
): string | undefined {
  if (provider === "fake") {
    if (stringVar(settings.PAYMENTS_FAKE_PROVIDER) !== "true") {
      return (
        "The fake payment provider is off in this deployment. It is for development and tests " +
        "only, and is turned on with PAYMENTS_FAKE_PROVIDER=true."
      );
    }
    return fakeSecretOrLocal(settings)
      ? undefined
      : "The fake payment provider needs its own signing secret here: the connections " +
          "process's PAYMENTS_FAKE_WEBHOOK_SECRET. Without one it runs only on localhost.";
  }
  return stringVar(settings.STRIPE_SECRET_KEY)
    ? undefined
    : "Stripe is not set up for this business: an administrator sets its secret key on the " +
        "payments connection (Settings, Integrations), which keeps it sealed.";
}

/** Throws the reason `provider` cannot be used, if any. */
export function assertProviderAvailable(
  settings: PaymentsSettings,
  provider: PaymentsProviderName,
): void {
  const reason = unavailableReason(settings, provider);
  if (reason !== undefined) throw new Error(reason);
}

export const PROVIDER_TITLES: Record<PaymentsProviderName, string> = {
  stripe: "Stripe",
  fake: "Fake provider (development)",
};

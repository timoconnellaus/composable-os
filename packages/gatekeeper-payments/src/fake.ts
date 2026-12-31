// The fake provider, for development and tests: a ledger standing in for the provider's books
// (kept in the client's schema by the connections process, through a snapshot of its keys: kv.ts), a hosted page with Pay and Cancel buttons, and signed webhook deliveries to the
// gatekeeper's own `/in/fake` route. It is on only when PAYMENTS_FAKE_PROVIDER is "true".
// Fake card readers (stage 50, ADR 0774) stand in for the provider's server-driven readers: a page
// per reader with Tap card, Decline and Cancel, delivering signed events the same way.
//
// It never asks for card details: its page has no card fields, and it stores nothing a customer
// typed.

import { ActionApplyError } from "./errors.js";
import type { LedgerKv } from "./kv.js";
import type { CheckoutInput, PaymentProvider, RefundInput, VerifiedWebhook } from "./provider.js";
import { randomId, verifySignatureHeader } from "./signature.js";
import { subscriptionEvent } from "./subscription-shape.js";
import type {
  PaymentsAddChargeInput,
  PaymentsCancelSubscriptionInput,
  PaymentsChangeSubscriptionInput,
  PaymentsCheckoutTax,
  PaymentsCustomerEmailInput,
  PaymentsEvent,
  PaymentsInterval,
  PaymentsInvoice,
  PaymentsListPayoutsInput,
  PaymentsPauseSubscriptionInput,
  PaymentsPayment,
  PaymentsPayout,
  PaymentsPayoutLinePage,
  PaymentsPayoutLinesInput,
  PaymentsPayoutPage,
  PaymentsPortalInput,
  PaymentsPresentInput,
  PaymentsReader,
  PaymentsRegisterReaderInput,
  PaymentsRemoveChargeInput,
  PaymentsRemoveReaderInput,
  PaymentsResumeSubscriptionInput,
  PaymentsSavedCard,
  PaymentsSavedCardInput,
  PaymentsSavedCardOwner,
  PaymentsSubscription,
  PaymentsSubscriptionCheckoutInput,
  PaymentsSubscriptionStatus,
  PaymentsSubscriptionTrigger,
  PaymentsTaxReport,
  PaymentsUnpauseSubscriptionInput,
  PaymentsVoidUpdateInput,
} from "./types.js";

const CHECKOUT_LIFETIME_MS = 30 * 60 * 1000;

/**
 * The fake provider's tax registrations: the countries where it collects tax, and the rate, in
 * basis points. Everywhere else it collects none, as Stripe Tax collects only where the org has
 * added a registration. Development and tests only: these are not advice on any rate.
 */
export const FAKE_TAX_REGISTRATIONS: Readonly<Record<string, number>> = {
  AU: 1000,
  NZ: 1500,
  GB: 2000,
};
/** Stripe's product tax code for something not taxable; the fake collects nothing on it. */
export const NONTAXABLE_TAX_CODE = "txcd_00000000";
/** The billing countries the fake page offers. */
export const FAKE_BILLING_COUNTRIES = ["AU", "NZ", "GB", "US", "DE"] as const;

/** The tax inside a tax-inclusive `amount` at `basisPoints`, rounded to the minor unit. */
export function inclusiveTax(amount: number, basisPoints: number): number {
  return amount - Math.round((amount * 10_000) / (10_000 + basisPoints));
}

/**
 * What the fake provider calculates for a taxed checkout paid from `country`: each line's tax
 * inside its own amount, at the rate of the country where it is registered, else nothing.
 */
export function fakeTaxReport(tax: PaymentsCheckoutTax, country: string): PaymentsTaxReport {
  // A line with a place (an in-person event) is taxed where the event is, not where the buyer is.
  const where = (line: PaymentsCheckoutTax["lines"][number]) => line.place?.country ?? country;
  const lines = tax.lines.map((line) => ({
    ref: line.ref,
    amount:
      line.taxCode === NONTAXABLE_TAX_CODE
        ? 0
        : inclusiveTax(line.amount, FAKE_TAX_REGISTRATIONS[where(line)] ?? 0),
  }));
  const places = new Set(tax.lines.map(where));
  return {
    amount: lines.reduce((sum, line) => sum + line.amount, 0),
    country: places.size === 1 ? (places.values().next().value as string) : country,
    lines,
  };
}
/** Checkouts and refunds the ledger keeps; the oldest go first. */
const MAX_CHECKOUTS = 1000;
const MAX_REFUNDS = 1000;

export type FakeCheckout = {
  ref: string;
  orderId: string;
  amount: number;
  currency: string;
  description: string;
  returnUrl: string;
  status: "open" | "paid";
  /** Closed before it was paid (`expireSubscriptionCheckout`): it can never be. */
  closed?: true;
  paymentRef: string | null;
  idempotencyKey: string;
  /** ISO 8601. */
  createdAt: string;
  expiresAt: string;
  /** What the payment event reported, when a test overrode it. */
  paidAmount: number | null;
  /** The tax the host asked for, only when it asked (absent: a checkout exactly as before tax). */
  tax?: PaymentsCheckoutTax;
  /** Once paid with tax: the billing country given on the page and the tax calculated. */
  billingCountry?: string;
  taxReport?: PaymentsTaxReport;
  /** A subscription checkout (ADR 0485): what the page starts. Absent: one payment. */
  subscription?: FakeSubscriptionCheckout;
  /**
   * A card-present payment (stage 50, ADR 0774): presented on this reader, with no hosted page.
   * Its `ref` is the payment's own reference, which becomes `paymentRef` once paid.
   */
  inPerson?: { readerRef: string };
  /** A payment on the payer's saved card (stage 171), with no hosted page. As `inPerson`. */
  savedCard?: { customerRef: string };
};

/** The card every fake customer has saved. */
export const FAKE_SAVED_CARD: PaymentsSavedCard = { brand: "visa", last4: "4242" };

/** A fake card reader, registered to the fake account. */
export type FakeReader = {
  ref: string;
  readerId: string;
  label: string;
  locationRef: string;
  createdAt: string;
  /** The payment on the reader now, waiting for a card, or null. */
  action: { paymentRef: string } | null;
};

/** What a test or a person does at a fake reader. */
export type FakeReaderOutcome = "tap" | "decline" | "cancel";

/** What a subscription checkout starts once the page is submitted. */
export type FakeSubscriptionCheckout = {
  subscriptionId: string;
  interval: PaymentsInterval;
  /** Every this many intervals (stage 151). Absent: 1. */
  intervalCount?: number;
  /** What is paid on the page when it is not one full period, and until when. */
  firstPart?: { amount: number; until: string } | null;
  /** What is charged once with the first payment (stage 160). */
  fees?: { ref: string; amount: number; description: string }[];
  customerRef: string | null;
  trialDays: number | null;
  trialEnd: string | null;
  taxCode: string | null;
  /** The subscription it started, once submitted. */
  ref: string | null;
};

export type FakeInvoice = {
  ref: string;
  status: "paid" | "open";
  amountPaid: number;
  amountDue: number;
  paymentRef: string | null;
  periodStart: string;
  periodEnd: string;
  billingReason: string;
  attemptCount: number;
  hostedUrl: string | null;
  tax: { amount: number; country: string | null } | null;
  /** The charges on it, inside `amountDue` (stage 160). */
  charges?: FakeCharge[];
};

/** One amount for a subscription's next invoice (Stripe's pending invoice item; stage 160). */
export type FakeCharge = { chargeId: string; ref: string; amount: number; description: string };

/** The fake provider's subscription, standing in for Stripe's. */
export type FakeSubscription = {
  ref: string;
  customerRef: string;
  subscriptionId: string;
  status: PaymentsSubscriptionStatus;
  amount: number;
  currency: string;
  interval: PaymentsInterval;
  /** Every this many intervals (stage 151). Absent: 1. */
  intervalCount?: number;
  cancelAtPeriodEnd: boolean;
  /** Stage 161 (ADR 2210): the moment it ends, when that is after the paid period. */
  cancelAt?: string | null;
  /** The last period, cut short at `cancelAt`: when the whole one would have ended. */
  wholePeriodEnd?: string | null;
  trialEnd: string | null;
  currentPeriodStart: string;
  currentPeriodEnd: string;
  /** The day of the month it bills on (Stripe's `billing_cycle_anchor`), kept through short months. */
  billingDay?: number;
  canceledAt: string | null;
  endedAt: string | null;
  endReason: string | null;
  taxCode: string | null;
  billingCountry: string | null;
  createdAt: string;
  invoices: FakeInvoice[];
  /** What the next invoice carries beside the plan. */
  charges?: FakeCharge[];
  /** Stage 32b (ADR 0530): the payer's card declines every charge until told otherwise. */
  declines?: boolean;
  /** An upgrade waiting on its prorated charge (Stripe's pending update): the price it applies. */
  pendingAmount?: number | null;
  /** A pause (ADR 0531): when it starts (null once it has) and when the provider resumes it. */
  pauseAt?: string | null;
  resumeAt?: string | null;
  /** The unused time of the period paused in, credited on the resumption invoice. */
  pauseCredit?: number;
};

/** A payment or refund the ledger holds, as a payout settles it (refunds negative). */
type FakeMovement = {
  ref: string;
  kind: "payment" | "refund";
  amount: number;
  currency: string;
  paymentRef: string;
  refundRef: string | null;
  at: string;
};

/** One movement a fake payout settled (stage 52 step 4, ADR 0793). */
export type FakePayoutLine = {
  ref: string;
  kind: "payment" | "refund" | "dispute" | "adjustment" | "fee" | "payout_reversal";
  amount: number;
  fee: number;
  currency: string;
  paymentRef: string | null;
  refundRef: string | null;
  /** A `payout_reversal`'s payout (the one the bank returned). */
  reversalOf?: string | null;
  occurredAt: string;
};

/** A fake payout: what the fake provider sent to the bank, and what it settled. */
export type FakePayout = {
  ref: string;
  amount: number;
  currency: string;
  arrivalDate: string;
  status: "paid" | "pending" | "in_transit" | "failed" | "canceled";
  createdAt: string;
  itemised: boolean;
  lines: FakePayoutLine[];
};

/**
 * What a test makes a payout of. By default: every payment and refund the ledger holds that no
 * payout settled yet, in one currency, each payment with a fee of 1.75% and 30 minor units (a
 * development figure, not any provider's price), arriving today (UTC).
 */
export type FakePayoutOptions = {
  currency?: string;
  /** `YYYY-MM-DD`; default today (UTC). */
  arrivalDate?: string;
  status?: "paid" | "pending" | "in_transit";
  /** Only these payments and refunds (their references); default every one not yet paid out. */
  only?: string[];
  /** Settle none of the ledger's own payments: only `extra`. */
  none?: boolean;
  /** Lines the ledger has no payment for: a dispute, an adjustment, a charge made at the provider. */
  extra?: {
    kind: FakePayoutLine["kind"];
    amount: number;
    fee?: number;
    paymentRef?: string | null;
    refundRef?: string | null;
    reversalOf?: string | null;
  }[];
  /** Added to the payout's amount, so its lines do not sum to it. */
  skew?: number;
  /** False: a payout made by hand at the provider, whose lines cannot be listed. */
  itemised?: boolean;
  feeBasisPoints?: number;
  feeFixed?: number;
};

/** How the fake answers payout reads: a test turns a refusal or a failure on. */
export type FakePayoutReads = {
  /**
   * `unavailable`: the key lacks the permission (a 403). `error`: the provider fails (a 5xx).
   * `revoked`: the key is refused (a 401), a failure, not a missing scope.
   */
  reads: "ok" | "unavailable" | "error" | "revoked";
  /** Payouts or lines per page (the provider's is 100). */
  pageSize: number;
  /** A page cursor that does not move: every later page answers the cursor it was asked with. */
  stuck?: boolean;
  /**
   * Development's schedule: on a first page read, everything settled before today (UTC) and not
   * yet paid out is paid out, arriving today. Tests turn it off and make payouts themselves.
   */
  auto: boolean;
};

/**
 * What a test or a developer makes the fake provider's schedule do next (no public route: through
 * the ledger's binding only). `renew`: the period ends and the next is charged, or the subscription
 * ends when it was set to. `fail`: the next charge fails. `retry_fail`: the provider's retry fails
 * again. `recover`: a retry pays the open invoice. `action_required`: the next charge needs the
 * payer to confirm it (3D Secure). `give_up`: the retries ran out and the provider cancels.
 * `trial_will_end`: three days before the trial ends.
 */
export type FakeSubscriptionStep =
  | "renew"
  | "fail"
  | "retry_fail"
  | "recover"
  | "action_required"
  | "give_up"
  | "trial_will_end"
  // Stage 32b: the card starts or stops declining; a scheduled pause starts; the pause ends on
  // its date and the provider charges the new period.
  | "card_declines"
  | "card_works"
  | "pause_starts"
  | "pause_ends";

/**
 * The end of the period from `from`: `count` intervals later, in UTC. A month with no such day ends
 * on its last (31 January and a month: 28 February), as Stripe's does. `billingDay` is the day of the
 * month the subscription bills on, when `from` is a short month's end (28 February and a month, for
 * one bought on the 31st: 31 March).
 */
export function addInterval(
  from: string,
  interval: PaymentsInterval,
  count = 1,
  billingDay?: number,
): string {
  const at = new Date(from);
  if (interval === "week") {
    at.setUTCDate(at.getUTCDate() + 7 * count);
    return at.toISOString();
  }
  const day = billingDay ?? at.getUTCDate();
  at.setUTCDate(1);
  at.setUTCMonth(at.getUTCMonth() + (interval === "month" ? count : 12 * count));
  const last = new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth() + 1, 0)).getUTCDate();
  at.setUTCDate(Math.min(day, last));
  return at.toISOString();
}

const dayOf = (at: string): number => new Date(at).getUTCDate();

export type FakeRefund = {
  refundRef: string;
  paymentRef: string;
  amount: number;
  currency: string;
  orderId: string;
  refundId: string;
  createdAt: string;
  /** For a period's refund credited on its invoice: the tax it gave back. */
  tax?: number;
};

export type FakeLedgerState = {
  checkouts: FakeCheckout[];
  refunds: FakeRefund[];
  subscriptions: FakeSubscription[];
  /** Each customer's email, as the host last gave it (stage 48), by customer ref. */
  customerEmails: Record<string, string>;
  readers: FakeReader[];
};

/** What `pay()` did. */
export type FakePayResult =
  | { found: false }
  /** A taxed checkout paid without a billing address: nothing was paid. */
  | { found: true; needsAddress: true }
  | {
      found: true;
      checkout: FakeCheckout;
      newlyPaid: boolean;
      needsAddress?: undefined;
      /** A subscription checkout's events, to deliver in this order. */
      deliveries?: FakeWebhookBody[];
    };

export type FakeRefundResult =
  | { ok: true; refund: FakeRefund; created: boolean }
  | { ok: false; reason: string };

const CHECKOUT = "checkout:";
const IDEMPOTENCY = "idem:";
const REFUND = "refund:";
const REFUND_BY_ID = "refund-id:";
const SUBSCRIPTION = "subscription:";
const CUSTOMER_EMAIL = "customer-email:";
const EVENT_COUNTER = "event-counter";
const READER = "reader:";
const READER_BY_ID = "reader-id:";
const READER_CODE = "reader-code:";
const LOCATION = "location:";
/** A presented payment waits for its card this long before it reads as expired. */
const PRESENTATION_LIFETIME_MS = 24 * 60 * 60 * 1000;
/** Readers the fake account holds at most, as `listReaders` answers at most 100. */
const MAX_READERS = 100;
const CLOCK = "clock";
const PAYOUT = "payout:";
/** A payment or refund reference a payout settled → that payout's reference. */
const PAID_OUT = "paid-out:";
const PAYOUT_READS = "payout-reads";
/** A failed payout's money back in the balance, to be paid out again: `reversal:<payout ref>`. */
const REVERSAL = "reversal:";

/** Where a page after `after` starts; null when the cursor names nothing in the list. */
function cursorAt(list: readonly { ref: string }[], after: string | null | undefined) {
  if (!after) return 0;
  const i = list.findIndex((x) => x.ref === after);
  return i === -1 ? null : i + 1;
}
/** How many payout reads (pages of payouts or lines) the ledger answered: tests bound it. */
const PAYOUT_READ_COUNT = "payout-read-count";
const DEFAULT_PAYOUT_READS: FakePayoutReads = { reads: "ok", pageSize: 100, auto: true };

/** The fake's development fee on a payment: 1.75% and 30 minor units, rounded half up. */
export function fakeFee(amount: number, basisPoints = 175, fixed = 30): number {
  return amount > 0 ? Math.round((amount * basisPoints) / 10_000) + fixed : 0;
}

/** A fake payout as the provider-neutral read of it. */
export function fakePayoutRead(payout: FakePayout): PaymentsPayout {
  return {
    provider: "fake",
    ref: payout.ref,
    amount: payout.amount,
    currency: payout.currency,
    arrivalDate: payout.arrivalDate,
    status: payout.status,
    createdAt: payout.createdAt,
    itemised: payout.itemised,
  };
}

/** The part of the subscription's price for its period up to `until`, of one ending at `end`. */
function partOfPeriod(sub: FakeSubscription, until: string, end: string): number {
  const start = Date.parse(sub.currentPeriodStart);
  return Math.round(
    (sub.amount * (Date.parse(until) - start)) / Math.max(1, Date.parse(end) - start),
  );
}

/** A fake subscription as a read of it at `observedAt`. */
export function fakeSubscriptionRead(
  sub: FakeSubscription,
  observedAt: string,
): PaymentsSubscription {
  return {
    provider: "fake",
    ref: sub.ref,
    customerRef: sub.customerRef,
    subscriptionId: sub.subscriptionId,
    status: sub.status,
    amount: sub.amount,
    currency: sub.currency,
    interval: sub.interval,
    intervalCount: sub.intervalCount ?? 1,
    cancelAtPeriodEnd: sub.cancelAtPeriodEnd,
    cancelAt: sub.cancelAt ?? null,
    trialEnd: sub.trialEnd,
    currentPeriodStart: sub.currentPeriodStart,
    currentPeriodEnd: sub.currentPeriodEnd,
    canceledAt: sub.canceledAt,
    endedAt: sub.endedAt,
    endReason: sub.endReason,
    observedAt,
  };
}

export function fakeInvoiceRead(sub: FakeSubscription, invoice: FakeInvoice): PaymentsInvoice {
  return {
    ref: invoice.ref,
    status: invoice.status,
    amountPaid: invoice.amountPaid,
    amountDue: invoice.amountDue,
    currency: sub.currency,
    paymentRef: invoice.paymentRef,
    periodStart: invoice.periodStart,
    periodEnd: invoice.periodEnd,
    billingReason: invoice.billingReason,
    attemptCount: invoice.attemptCount,
    nextAttemptAt:
      invoice.status === "open"
        ? new Date(Date.parse(invoice.periodStart) + 3 * 86_400_000).toISOString()
        : null,
    hostedUrl: invoice.hostedUrl,
    ...(invoice.tax ? { tax: invoice.tax } : {}),
    ...(invoice.charges?.length
      ? { charges: invoice.charges.map(({ chargeId, ref, amount }) => ({ chargeId, ref, amount })) }
      : {}),
  };
}

/**
 * The fake provider's books, over a snapshot of its keys (kv.ts): one per payments connection's
 * fake resource. Its methods run one at a time (`ledgerOver`), as the Durable Object's did.
 */
export class FakePaymentsLedger {
  readonly #kv: LedgerKv;

  constructor(kv: LedgerKv) {
    this.#kv = kv;
  }

  /** Opens a checkout, or returns the one opened before under the same idempotency key. */
  async createCheckout(input: CheckoutInput): Promise<FakeCheckout> {
    const kv = this.#kv;
    const existingRef = kv.get<string>(IDEMPOTENCY + input.idempotencyKey);
    if (existingRef !== undefined) {
      const existing = kv.get<FakeCheckout>(CHECKOUT + existingRef);
      if (existing) return existing;
    }
    const now = Date.parse(this.#tick());
    const ref = randomId("fcs_");
    const checkout: FakeCheckout = {
      ref,
      orderId: input.orderId,
      amount: input.amount,
      currency: input.currency,
      description: input.description,
      returnUrl: input.returnUrl,
      status: "open",
      paymentRef: null,
      idempotencyKey: input.idempotencyKey,
      createdAt: new Date(now).toISOString(),
      expiresAt: new Date(now + CHECKOUT_LIFETIME_MS).toISOString(),
      paidAmount: null,
      ...(input.tax ? { tax: input.tax } : {}),
    };
    kv.put(CHECKOUT + ref, checkout);
    kv.put(IDEMPOTENCY + input.idempotencyKey, ref);
    this.#prune<FakeCheckout>(CHECKOUT, MAX_CHECKOUTS, (row) =>
      kv.delete(IDEMPOTENCY + row.idempotencyKey),
    );
    return checkout;
  }

  async getCheckout(ref: string): Promise<FakeCheckout | null> {
    return this.#kv.get<FakeCheckout>(CHECKOUT + ref) ?? null;
  }

  /** Closes an open checkout, as the provider's own expiry does: it can never be paid. */
  async closeCheckout(ref: string): Promise<void> {
    const checkout = this.#kv.get<FakeCheckout>(CHECKOUT + ref);
    if (checkout?.status !== "open") return;
    this.#kv.put(CHECKOUT + ref, { ...checkout, closed: true });
  }

  /**
   * The card a customer has saved: every customer a subscription made has one, as the page that
   * started it took it.
   */
  async savedCard(owner: PaymentsSavedCardOwner): Promise<PaymentsSavedCard | null> {
    return this.#subscriptions().some((s) => s.customerRef === owner.customerRef)
      ? FAKE_SAVED_CARD
      : null;
  }

  /** One unpaid payment on a customer's saved card; the same key returns the one made before. */
  async prepareSavedCard(input: PaymentsSavedCardInput): Promise<FakeCheckout | null> {
    const kv = this.#kv;
    const existingRef = kv.get<string>(IDEMPOTENCY + input.idempotencyKey);
    const existing =
      existingRef === undefined ? undefined : kv.get<FakeCheckout>(CHECKOUT + existingRef);
    if (existing) return existing;
    if (!(await this.savedCard(input))) return null;
    const now = Date.parse(this.#tick());
    const checkout: FakeCheckout = {
      ref: randomId("fpi_"),
      orderId: input.orderId,
      amount: input.amount,
      currency: input.currency,
      description: input.description,
      returnUrl: "",
      status: "open",
      paymentRef: null,
      idempotencyKey: input.idempotencyKey,
      createdAt: new Date(now).toISOString(),
      expiresAt: new Date(now + PRESENTATION_LIFETIME_MS).toISOString(),
      paidAmount: null,
      savedCard: { customerRef: input.customerRef },
    };
    kv.put(CHECKOUT + checkout.ref, checkout);
    kv.put(IDEMPOTENCY + input.idempotencyKey, checkout.ref);
    this.#prune<FakeCheckout>(CHECKOUT, MAX_CHECKOUTS, (row) =>
      kv.delete(IDEMPOTENCY + row.idempotencyKey),
    );
    return checkout;
  }

  /** Charges a saved card's payment, once. A card made to decline (`card_declines`) declines it. */
  async chargeSavedCard(
    ref: string,
  ): Promise<{ status: "paid" | "declined"; checkout: FakeCheckout; newlyPaid: boolean } | null> {
    const checkout = this.#kv.get<FakeCheckout>(CHECKOUT + ref);
    if (!checkout?.savedCard) return null;
    if (checkout.status === "paid") return { status: "paid", checkout, newlyPaid: false };
    const { customerRef } = checkout.savedCard;
    const declines = this.#subscriptions().some((s) => s.customerRef === customerRef && s.declines);
    if (checkout.closed || declines) return { status: "declined", checkout, newlyPaid: false };
    const paid: FakeCheckout = { ...checkout, status: "paid", paymentRef: checkout.ref };
    this.#kv.put(CHECKOUT + ref, paid);
    return { status: "paid", checkout: paid, newlyPaid: true };
  }

  /**
   * Marks a checkout paid, once. A second pay changes nothing. A taxed checkout needs the buyer's
   * billing country (Stripe requires the billing address when it calculates tax), and the tax is
   * calculated then, as the provider does it.
   */
  async pay(
    ref: string,
    amountOverride: number | null,
    billingCountry: string | null = null,
  ): Promise<FakePayResult> {
    const kv = this.#kv;
    const checkout = kv.get<FakeCheckout>(CHECKOUT + ref);
    if (!checkout || checkout.closed) return { found: false };
    if (checkout.status === "paid") return { found: true, checkout, newlyPaid: false };
    if ((checkout.tax || checkout.subscription?.taxCode) && billingCountry === null) {
      return { found: true, needsAddress: true };
    }
    if (checkout.subscription) return this.#startSubscription(checkout, billingCountry);
    const paid: FakeCheckout = {
      ...checkout,
      status: "paid",
      paymentRef: randomId("fpi_"),
      paidAmount: amountOverride,
      ...(checkout.tax && billingCountry !== null
        ? { billingCountry, taxReport: fakeTaxReport(checkout.tax, billingCountry) }
        : {}),
    };
    kv.put(CHECKOUT + ref, paid);
    return { found: true, checkout: paid, newlyPaid: true };
  }

  /**
   * Records a refund against a paid checkout. Refused when the payment is unknown, the currency
   * differs, or the refunds on that payment would total more than was paid. The same refundId
   * returns the refund recorded before.
   */
  async refund(input: RefundInput): Promise<FakeRefundResult> {
    const kv = this.#kv;
    const priorRef = kv.get<string>(REFUND_BY_ID + input.refundId);
    if (priorRef !== undefined) {
      const prior = kv.get<FakeRefund>(REFUND + priorRef);
      if (prior) return { ok: true, refund: prior, created: false };
    }
    // A subscription period's payment is on its invoice (ADR 0486); any other is a checkout's.
    let paid: number;
    let currency: string;
    let invoiceTax: { amount: number; paid: number } | null = null;
    if (input.invoiceRef !== undefined) {
      const found = this.#subscriptions()
        .flatMap((sub) => sub.invoices.map((invoice) => ({ sub, invoice })))
        .find(({ invoice }) => invoice.ref === input.invoiceRef);
      if (found?.invoice.status !== "paid" || found.invoice.paymentRef !== input.paymentRef) {
        return { ok: false, reason: "no paid invoice has that reference and payment" };
      }
      paid = found.invoice.amountPaid;
      currency = found.sub.currency;
      if (found.invoice.tax) invoiceTax = { amount: found.invoice.tax.amount, paid };
    } else {
      const checkout = [...kv.list<FakeCheckout>({ prefix: CHECKOUT })]
        .map(([, row]) => row)
        .find(
          (row) =>
            row.paymentRef === input.paymentRef && row.status === "paid" && !row.subscription,
        );
      if (!checkout) return { ok: false, reason: "no paid payment has that reference" };
      paid = checkout.paidAmount ?? checkout.amount;
      currency = checkout.currency;
    }
    if (currency !== input.currency) {
      return { ok: false, reason: `the payment was in ${currency}` };
    }
    const refunded = [...kv.list<FakeRefund>({ prefix: REFUND })]
      .map(([, row]) => row)
      .filter((row) => row.paymentRef === input.paymentRef)
      .reduce((sum, row) => sum + row.amount, 0);
    if (refunded + input.amount > paid) {
      return {
        ok: false,
        reason: `that would refund ${refunded + input.amount} of a payment of ${paid} minor units`,
      };
    }
    const refund: FakeRefund = {
      refundRef: randomId("fre_"),
      paymentRef: input.paymentRef,
      amount: input.amount,
      currency: input.currency,
      orderId: input.orderId,
      refundId: input.refundId,
      createdAt: this.#tick(),
      // A credit note splits the refund between tax and net in proportion, as Stripe's does.
      ...(invoiceTax
        ? { tax: Math.round((invoiceTax.amount * input.amount) / invoiceTax.paid) }
        : {}),
    };
    kv.put(REFUND + refund.refundRef, refund);
    kv.put(REFUND_BY_ID + input.refundId, refund.refundRef);
    this.#prune<FakeRefund>(REFUND, MAX_REFUNDS, (row) => kv.delete(REFUND_BY_ID + row.refundId));
    return { ok: true, refund, created: true };
  }

  /** Everything the ledger holds, for tests (no route serves it). */
  async state(): Promise<FakeLedgerState> {
    const kv = this.#kv;
    return {
      checkouts: [...kv.list<FakeCheckout>({ prefix: CHECKOUT })].map(([, row]) => row),
      refunds: [...kv.list<FakeRefund>({ prefix: REFUND })].map(([, row]) => row),
      subscriptions: this.#subscriptions(),
      customerEmails: Object.fromEntries(
        [...kv.list<string>({ prefix: CUSTOMER_EMAIL })].map(([key, email]) => [
          key.slice(CUSTOMER_EMAIL.length),
          email,
        ]),
      ),
      readers: this.#readers(),
    };
  }

  /**
   * A customer's new email (stage 48). Refused for a customer the fake never made (no
   * subscription of theirs), as the provider refuses an unknown customer.
   */
  async setCustomerEmail(
    input: PaymentsCustomerEmailInput,
  ): Promise<{ ok: true } | { ok: false; reason: string }> {
    if (!this.#subscriptions().some((s) => s.customerRef === input.customerRef)) {
      return { ok: false, reason: "no such customer" };
    }
    this.#kv.put(CUSTOMER_EMAIL + input.customerRef, input.email);
    return { ok: true };
  }

  // --- Card readers (stage 50, ADR 0774) ------------------------------------------------------

  /**
   * Registers a reader at a location made once per address. The same host id returns the reader
   * registered before; a code already used is refused, as the provider's codes are single-use.
   */
  async registerReader(
    input: PaymentsRegisterReaderInput,
  ): Promise<{ ok: true; reader: FakeReader } | { ok: false; reason: string }> {
    const kv = this.#kv;
    const priorRef = kv.get<string>(READER_BY_ID + input.readerId);
    const prior = priorRef === undefined ? undefined : kv.get<FakeReader>(READER + priorRef);
    if (prior) return { ok: true, reader: prior };
    if (kv.get<string>(READER_CODE + input.registrationCode) !== undefined) {
      return { ok: false, reason: "that registration code has been used" };
    }
    if (this.#readers().length >= MAX_READERS) {
      return { ok: false, reason: `the account has ${MAX_READERS} readers` };
    }
    const { address } = input;
    const place =
      LOCATION +
      JSON.stringify([
        input.locationName,
        address.country,
        address.line1,
        address.city,
        address.postcode,
        address.region ?? null,
      ]);
    let locationRef = kv.get<string>(place);
    if (locationRef === undefined) {
      locationRef = randomId("floc_");
      kv.put(place, locationRef);
    }
    const reader: FakeReader = {
      ref: randomId("frd_"),
      readerId: input.readerId,
      label: input.label,
      locationRef,
      createdAt: new Date().toISOString(),
      action: null,
    };
    kv.put(READER + reader.ref, reader);
    kv.put(READER_BY_ID + input.readerId, reader.ref);
    kv.put(READER_CODE + input.registrationCode, reader.ref);
    return { ok: true, reader };
  }

  async listReaders(): Promise<FakeReader[]> {
    return this.#readers();
  }

  async getReader(ref: string): Promise<FakeReader | null> {
    return this.#kv.get<FakeReader>(READER + ref) ?? null;
  }

  /**
   * Takes a reader off the account, clearing what was on it. One already gone is not an error; a
   * reader that is not the host's reader of that id is refused, and nothing is removed.
   */
  async removeReader(
    input: PaymentsRemoveReaderInput,
  ): Promise<{ ok: true } | { ok: false; reason: string }> {
    const kv = this.#kv;
    const reader = kv.get<FakeReader>(READER + input.readerRef);
    if (!reader) return { ok: true };
    if (reader.readerId !== input.readerId) {
      return { ok: false, reason: `that reader is not reader ${input.readerId}` };
    }
    kv.delete(READER + reader.ref);
    kv.delete(READER_BY_ID + reader.readerId);
    return { ok: true };
  }

  /**
   * Puts a card-present payment on a reader. The same idempotency key is the same payment: paid,
   * it is answered `paid` and not presented again; unpaid, it goes back on its reader (a retry
   * after a timeout, or after a decline). A reader with another payment on it refuses.
   */
  async present(
    input: PaymentsPresentInput,
  ): Promise<
    | { ok: true; checkout: FakeCheckout; status: "presented" | "paid" }
    | { ok: false; reason: string }
  > {
    const kv = this.#kv;
    const existingRef = kv.get<string>(IDEMPOTENCY + input.idempotencyKey);
    let checkout =
      existingRef === undefined ? undefined : kv.get<FakeCheckout>(CHECKOUT + existingRef);
    if (checkout && !checkout.inPerson) {
      return { ok: false, reason: "that idempotency key opened a checkout, not a presentation" };
    }
    // As the provider refuses a key sent again with other details: a host bug, never hidden.
    if (
      checkout &&
      (checkout.orderId !== input.orderId ||
        checkout.amount !== input.amount ||
        checkout.currency !== input.currency)
    ) {
      return { ok: false, reason: "that idempotency key was presented with other details" };
    }
    if (checkout?.status === "paid") return { ok: true, checkout, status: "paid" };
    if (checkout && checkout.inPerson?.readerRef !== input.readerRef) {
      return { ok: false, reason: "that idempotency key was presented on another reader" };
    }
    const reader = kv.get<FakeReader>(READER + input.readerRef);
    if (!reader) return { ok: false, reason: "no reader has that reference" };
    if (reader.action && reader.action.paymentRef !== checkout?.ref) {
      return { ok: false, reason: "the reader is busy with another payment" };
    }
    if (!checkout) {
      const now = Date.parse(this.#tick());
      checkout = {
        ref: randomId("fpi_"),
        orderId: input.orderId,
        amount: input.amount,
        currency: input.currency,
        description: input.description,
        returnUrl: "",
        status: "open",
        paymentRef: null,
        idempotencyKey: input.idempotencyKey,
        createdAt: new Date(now).toISOString(),
        expiresAt: new Date(now + PRESENTATION_LIFETIME_MS).toISOString(),
        paidAmount: null,
        inPerson: { readerRef: reader.ref },
      };
      kv.put(CHECKOUT + checkout.ref, checkout);
      kv.put(IDEMPOTENCY + input.idempotencyKey, checkout.ref);
      this.#prune<FakeCheckout>(CHECKOUT, MAX_CHECKOUTS, (row) =>
        kv.delete(IDEMPOTENCY + row.idempotencyKey),
      );
    }
    kv.put<FakeReader>(READER + reader.ref, { ...reader, action: { paymentRef: checkout.ref } });
    return { ok: true, checkout, status: "presented" };
  }

  /**
   * What happens at the reader: the card is tapped (the payment is paid), declined, or the action
   * is cancelled (on the reader or by the host). Returns the delivery the provider would send, or
   * null when nothing was on the reader.
   */
  async readerOutcome(
    readerRef: string,
    outcome: FakeReaderOutcome,
  ): Promise<{ found: false } | { found: true; delivery: FakeWebhookBody | null }> {
    const kv = this.#kv;
    const reader = kv.get<FakeReader>(READER + readerRef);
    if (!reader) return { found: false };
    const checkout = reader.action
      ? kv.get<FakeCheckout>(CHECKOUT + reader.action.paymentRef)
      : undefined;
    kv.put<FakeReader>(READER + reader.ref, { ...reader, action: null });
    if (!checkout || checkout.status === "paid") return { found: true, delivery: null };
    const created = Math.floor(Date.now() / 1000);
    if (outcome === "tap") {
      const paid: FakeCheckout = { ...checkout, status: "paid", paymentRef: checkout.ref };
      kv.put(CHECKOUT + checkout.ref, paid);
      return {
        found: true,
        delivery: {
          // One id per payment, as for a checkout: confirmed once, however often it is delivered.
          id: `fevt_pay_${paid.ref}`,
          type: "payment.succeeded",
          created,
          data: {
            orderId: paid.orderId,
            checkoutRef: paid.ref,
            amount: paid.amount,
            currency: paid.currency,
            paymentRef: paid.ref,
          },
        },
      };
    }
    const n = (kv.get<number>(EVENT_COUNTER) ?? 0) + 1;
    kv.put(EVENT_COUNTER, n);
    return {
      found: true,
      delivery: {
        id: `fevt_reader_${n}_${reader.ref}`,
        type: "reader.action_failed",
        created,
        data: {
          readerRef: reader.ref,
          paymentRef: checkout.ref,
          outcome: outcome === "decline" ? "failed" : "cancelled",
          failureCode: outcome === "decline" ? "card_declined" : null,
        },
      },
    };
  }

  #readers(): FakeReader[] {
    return [...this.#kv.list<FakeReader>({ prefix: READER })].map(([, row]) => row);
  }

  // --- Subscriptions (stage 32a, ADR 0485) ----------------------------------------------------

  /** Opens a subscription checkout, or returns the one opened before under the same key. */
  async createSubscriptionCheckout(
    input: PaymentsSubscriptionCheckoutInput,
  ): Promise<FakeCheckout> {
    const kv = this.#kv;
    const existingRef = kv.get<string>(IDEMPOTENCY + input.idempotencyKey);
    if (existingRef !== undefined) {
      const existing = kv.get<FakeCheckout>(CHECKOUT + existingRef);
      if (existing) return existing;
    }
    const now = Date.now();
    const ref = randomId("fcs_");
    const checkout: FakeCheckout = {
      ref,
      orderId: input.subscriptionId,
      amount: input.amount,
      currency: input.currency,
      description: input.description,
      returnUrl: input.returnUrl,
      status: "open",
      paymentRef: null,
      idempotencyKey: input.idempotencyKey,
      createdAt: new Date(now).toISOString(),
      expiresAt: new Date(now + CHECKOUT_LIFETIME_MS).toISOString(),
      paidAmount: null,
      subscription: {
        subscriptionId: input.subscriptionId,
        interval: input.interval,
        intervalCount: input.intervalCount ?? 1,
        firstPart: input.firstPart
          ? { amount: input.firstPart.amount, until: input.firstPart.until }
          : null,
        ...(input.fees ? { fees: input.fees } : {}),
        customerRef: input.customerRef ?? null,
        trialDays: input.trialDays ?? null,
        trialEnd: input.trialEnd ?? null,
        taxCode: input.tax?.taxCode ?? null,
        ref: null,
      },
    };
    kv.put(CHECKOUT + ref, checkout);
    kv.put(IDEMPOTENCY + input.idempotencyKey, ref);
    return checkout;
  }

  async getSubscription(ref: string): Promise<FakeSubscription | null> {
    return this.#kv.get<FakeSubscription>(SUBSCRIPTION + ref) ?? null;
  }

  /** Sets a subscription to end at its period's end, at a moment or now, or undoes that. */
  async changeSubscription(
    ref: string,
    change: "period_end" | "now" | "resume" | { at: string },
  ): Promise<{ ok: true; deliveries: FakeWebhookBody[] } | { ok: false; reason: string }> {
    const sub = await this.getSubscription(ref);
    if (!sub) return { ok: false, reason: "no subscription has that reference" };
    if (sub.status === "canceled" || sub.status === "incomplete_expired") {
      return { ok: false, reason: "the subscription has ended" };
    }
    const now = this.#tick();
    if (change === "now") {
      Object.assign(sub, {
        status: "canceled",
        canceledAt: now,
        endedAt: now,
        endReason: "cancellation_requested",
      });
      this.#putSubscription(sub);
      return { ok: true, deliveries: [this.#delivery("deleted", sub)] };
    }
    if (typeof change === "object") {
      // As the host asks for it: never inside what is already paid.
      if (change.at < sub.currentPeriodEnd) {
        return { ok: false, reason: "that moment is inside the paid period" };
      }
      if (sub.cancelAt === change.at) return { ok: true, deliveries: [] };
      Object.assign(sub, {
        cancelAt: change.at,
        cancelAtPeriodEnd: false,
        canceledAt: now,
        endReason: "cancellation_requested",
      });
      this.#putSubscription(sub);
      return { ok: true, deliveries: [this.#delivery("updated", sub)] };
    }
    const ending = change === "period_end";
    if (!ending && sub.cancelAt) return { ok: true, deliveries: this.#keep(sub) };
    if (sub.cancelAtPeriodEnd === ending) return { ok: true, deliveries: [] };
    sub.cancelAtPeriodEnd = ending;
    sub.canceledAt = ending ? now : null;
    sub.endReason = ending ? "cancellation_requested" : null;
    this.#putSubscription(sub);
    return { ok: true, deliveries: [this.#delivery("updated", sub)] };
  }

  /** Takes the end date away; in a last period cut short, charges the rest of it (Stripe's
   * `always_invoice`). */
  #keep(sub: FakeSubscription): FakeWebhookBody[] {
    Object.assign(sub, { cancelAt: null, canceledAt: null, endReason: null });
    const whole = sub.wholePeriodEnd;
    if (!whole) {
      this.#putSubscription(sub);
      return [this.#delivery("updated", sub)];
    }
    const invoice = this.#invoice(sub, "subscription_update");
    invoice.amountDue = sub.amount - partOfPeriod(sub, sub.currentPeriodEnd, whole);
    invoice.periodStart = sub.currentPeriodEnd;
    invoice.periodEnd = whole;
    sub.currentPeriodEnd = whole;
    sub.wholePeriodEnd = null;
    sub.invoices.push(invoice);
    this.#settle(sub, invoice);
    this.#putSubscription(sub);
    return [this.#delivery("updated", sub), this.#delivery("invoice_paid", sub, invoice)];
  }

  /**
   * A new price (stage 32b, ADR 0530). `now`: the rest of the period is invoiced at once, prorated
   * on the time left, and the price changes only once that invoice is paid (Stripe's pending
   * update); a decline leaves the old price and an open invoice. `next_period`: the price changes
   * now and is charged from the next invoice, nothing prorated (Stripe's `proration_behavior=none`).
   */
  async changePrice(
    input: PaymentsChangeSubscriptionInput,
  ): Promise<{ ok: true; deliveries: FakeWebhookBody[] } | { ok: false; reason: string }> {
    const sub = await this.getSubscription(input.subscriptionRef);
    if (!sub) return { ok: false, reason: "no subscription has that reference" };
    // One on trial takes a moment to start (Stripe's `trial_end`, moved); nothing else.
    const starts = sub.status === "trialing" && Boolean(input.startsAt);
    if (sub.status !== "active" && !starts) {
      return { ok: false, reason: `the subscription is ${sub.status}` };
    }
    // As Stripe's host-made schedule with a pause still to come refuses it (review of 32b).
    if (sub.pauseAt) return { ok: false, reason: "a pause is scheduled" };
    if (input.currency !== sub.currency) {
      return { ok: false, reason: "the currency stays the subscription's" };
    }
    const count = input.intervalCount ?? 1;
    const alike = input.interval === sub.interval && count === (sub.intervalCount ?? 1);
    if (!alike && !input.startsAt) {
      return { ok: false, reason: "a price paid at another time needs the moment it starts" };
    }
    const now = this.#tick();
    if (input.when === "next_period") {
      sub.amount = input.amount;
      sub.interval = input.interval;
      sub.intervalCount = count;
      // The schedule starts again at `startsAt`: the period paid for ends there, nothing charged.
      // A read calls it active from then on (stripe.ts, `cos_starts`).
      if (input.startsAt) {
        sub.currentPeriodEnd = input.startsAt;
        sub.billingDay = dayOf(input.startsAt);
        sub.status = "active";
        sub.trialEnd = null;
      }
      sub.pendingAmount = null;
      this.#putSubscription(sub);
      return { ok: true, deliveries: [this.#delivery("updated", sub)] };
    }
    if (sub.invoices.some((invoice) => invoice.status === "open")) {
      return { ok: false, reason: "an invoice is still open" };
    }
    const start = Date.parse(sub.currentPeriodStart);
    const end = Date.parse(sub.currentPeriodEnd);
    const left = Math.max(0, end - Date.parse(now)) / Math.max(1, end - start);
    const invoice = this.#invoice(sub, "subscription_update");
    invoice.amountDue = Math.max(0, Math.round((input.amount - sub.amount) * left));
    invoice.periodStart = now;
    sub.invoices.push(invoice);
    if (sub.declines) {
      invoice.attemptCount = 1;
      sub.pendingAmount = input.amount;
      this.#putSubscription(sub);
      return { ok: true, deliveries: [this.#delivery("invoice_payment_failed", sub, invoice)] };
    }
    this.#settle(sub, invoice);
    sub.amount = input.amount;
    sub.pendingAmount = null;
    this.#putSubscription(sub);
    return {
      ok: true,
      deliveries: [this.#delivery("updated", sub), this.#delivery("invoice_paid", sub, invoice)],
    };
  }

  /**
   * The provider's pause (stage 32b, ADR 0531): refused on trial, unpaid, paused, incomplete or
   * ended, as Stripe's. Now: `paused` at once, the period cut at the pause and its unused time
   * credited on the resumption invoice. Later: scheduled, nothing changes until `pause_starts`.
   */
  async pause(
    input: PaymentsPauseSubscriptionInput,
  ): Promise<{ ok: true; deliveries: FakeWebhookBody[] } | { ok: false; reason: string }> {
    const sub = await this.getSubscription(input.subscriptionRef);
    if (!sub) return { ok: false, reason: "no subscription has that reference" };
    if (sub.status !== "active" && sub.status !== "past_due") {
      return { ok: false, reason: `a ${sub.status} subscription cannot be paused` };
    }
    if (sub.pauseAt || sub.resumeAt) return { ok: false, reason: "a pause is already scheduled" };
    sub.resumeAt = input.until;
    if (input.from) {
      sub.pauseAt = input.from;
      this.#tick();
      this.#putSubscription(sub);
      return { ok: true, deliveries: [this.#delivery("updated", sub)] };
    }
    this.#startPause(sub);
    this.#putSubscription(sub);
    return { ok: true, deliveries: [this.#delivery("paused", sub)] };
  }

  /** Cancels an upgrade's pending update: voids its open invoice; refused when none is pending. */
  async voidUpdate(
    input: PaymentsVoidUpdateInput,
  ): Promise<{ ok: true; deliveries: FakeWebhookBody[] } | { ok: false; reason: string }> {
    const sub = await this.getSubscription(input.subscriptionRef);
    if (!sub) return { ok: false, reason: "no subscription has that reference" };
    // Nothing pending: nothing left to void (round three).
    if (!sub.pendingAmount) return { ok: true, deliveries: [] };
    const open = sub.invoices.find(
      (invoice) => invoice.status === "open" && invoice.billingReason === "subscription_update",
    );
    if (sub.status !== "active" || !open) {
      return { ok: false, reason: "the pending update is not an active subscription's upgrade" };
    }
    sub.invoices = sub.invoices.filter((invoice) => invoice !== open);
    sub.pendingAmount = null;
    this.#tick();
    this.#putSubscription(sub);
    return { ok: true, deliveries: [this.#delivery("updated", sub)] };
  }

  /** Ends a pause now, moves the end of one that is running, or withdraws one not started. */
  async unpause(
    input: PaymentsUnpauseSubscriptionInput,
  ): Promise<{ ok: true; deliveries: FakeWebhookBody[] } | { ok: false; reason: string }> {
    const sub = await this.getSubscription(input.subscriptionRef);
    if (!sub) return { ok: false, reason: "no subscription has that reference" };
    if (input.until) {
      if (sub.status !== "paused" || !sub.resumeAt) {
        return { ok: false, reason: "the subscription is not paused" };
      }
      sub.resumeAt = input.until;
      this.#tick();
      this.#putSubscription(sub);
      return { ok: true, deliveries: [this.#delivery("updated", sub)] };
    }
    if (sub.status !== "paused") {
      if (!sub.pauseAt) return { ok: false, reason: "the subscription is not paused" };
      sub.pauseAt = null;
      sub.resumeAt = null;
      this.#tick();
      this.#putSubscription(sub);
      return { ok: true, deliveries: [this.#delivery("updated", sub)] };
    }
    return { ok: true, deliveries: this.#endPause(sub, this.#tick()) };
  }

  #startPause(sub: FakeSubscription): void {
    const now = this.#tick();
    const start = Date.parse(sub.currentPeriodStart);
    const end = Date.parse(sub.currentPeriodEnd);
    const left = Math.max(0, end - Date.parse(now)) / Math.max(1, end - start);
    sub.pauseCredit = Math.round(sub.amount * left);
    sub.status = "paused";
    sub.pauseAt = null;
    sub.currentPeriodEnd = now;
  }

  /** The pause ends at `at`: a new period from then, charged less the credit for the paused one. */
  #endPause(sub: FakeSubscription, at: string): FakeWebhookBody[] {
    sub.currentPeriodStart = at;
    sub.billingDay = dayOf(at);
    sub.currentPeriodEnd = addInterval(at, sub.interval, sub.intervalCount);
    sub.resumeAt = null;
    const invoice = this.#invoice(sub, "subscription_cycle");
    invoice.amountDue = Math.max(0, invoice.amountDue - (sub.pauseCredit ?? 0));
    sub.pauseCredit = 0;
    sub.invoices.push(invoice);
    if (sub.declines) {
      // Stripe's resume_on_payment_success: a resumption whose payment fails stays paused.
      invoice.attemptCount = 1;
      invoice.status = "open";
      this.#putSubscription(sub);
      return [this.#delivery("invoice_payment_failed", sub, invoice)];
    }
    this.#settle(sub, invoice);
    this.#putSubscription(sub);
    return [this.#delivery("resumed", sub), this.#delivery("invoice_paid", sub, invoice)];
  }

  /** Puts an amount on the subscription's next invoice, once per charge (stage 160). */
  async addCharge(
    input: PaymentsAddChargeInput,
  ): Promise<{ ok: true; ref: string } | { ok: false; reason: string }> {
    const sub = await this.getSubscription(input.subscriptionRef);
    if (!sub) return { ok: false, reason: "no subscription has that reference" };
    const known = [
      ...(sub.charges ?? []),
      ...sub.invoices.flatMap((invoice) => invoice.charges ?? []),
    ].find((charge) => charge.chargeId === input.chargeId);
    if (known) return { ok: true, ref: known.ref };
    if (sub.customerRef !== input.customerRef) {
      return { ok: false, reason: "the subscription has another customer" };
    }
    if (sub.status === "canceled" || sub.status === "incomplete_expired") {
      return { ok: false, reason: "the subscription has ended" };
    }
    if (input.currency !== sub.currency) {
      return { ok: false, reason: "the currency stays the subscription's" };
    }
    const ref = randomId("fii_");
    sub.charges = [
      ...(sub.charges ?? []),
      {
        chargeId: input.chargeId,
        ref,
        amount: input.off ? -input.amount : input.amount,
        description: input.description,
      },
    ];
    this.#putSubscription(sub);
    return { ok: true, ref };
  }

  /** Takes a charge off again: false when an invoice already carries it. */
  async removeCharge(input: PaymentsRemoveChargeInput): Promise<boolean> {
    for (const sub of this.#subscriptions()) {
      const on = (charges: FakeCharge[] | undefined) =>
        charges?.some((charge) => charge.ref === input.ref) === true;
      if (sub.invoices.some((invoice) => on(invoice.charges))) return false;
      if (!on(sub.charges)) continue;
      sub.charges = (sub.charges ?? []).filter((charge) => charge.ref !== input.ref);
      this.#putSubscription(sub);
    }
    return true;
  }

  /** Moves a subscription's schedule on by one step (tests and development only). */
  async stepSubscription(
    ref: string,
    step: FakeSubscriptionStep,
  ): Promise<{ ok: true; deliveries: FakeWebhookBody[] } | { ok: false; reason: string }> {
    const sub = await this.getSubscription(ref);
    if (!sub) return { ok: false, reason: "no subscription has that reference" };
    if (sub.status === "canceled") return { ok: false, reason: "the subscription has ended" };
    const open = sub.invoices.find((invoice) => invoice.status === "open");
    const out: FakeWebhookBody[] = [];
    if (step === "trial_will_end") {
      if (sub.status !== "trialing") return { ok: false, reason: "not trialing" };
      this.#tick();
      return { ok: true, deliveries: [this.#delivery("trial_will_end", sub)] };
    }
    if (step === "card_declines" || step === "card_works") {
      sub.declines = step === "card_declines";
      this.#putSubscription(sub);
      return { ok: true, deliveries: [] };
    }
    if (step === "pause_starts") {
      if (!sub.pauseAt) return { ok: false, reason: "no pause is scheduled" };
      this.#startPause(sub);
      this.#putSubscription(sub);
      return { ok: true, deliveries: [this.#delivery("paused", sub)] };
    }
    if (step === "pause_ends") {
      if (sub.status !== "paused" || !sub.resumeAt) return { ok: false, reason: "not paused" };
      const at = sub.resumeAt;
      this.#tick();
      return { ok: true, deliveries: this.#endPause(sub, at) };
    }
    if (sub.status === "paused") return { ok: false, reason: "the subscription is paused" };
    if (step === "give_up") {
      const now = this.#tick();
      Object.assign(sub, {
        status: "canceled",
        canceledAt: now,
        endedAt: now,
        endReason: "payment_failed",
      });
      this.#putSubscription(sub);
      return { ok: true, deliveries: [this.#delivery("deleted", sub)] };
    }
    if (step === "retry_fail" || step === "recover") {
      if (!open) return { ok: false, reason: "no invoice is open" };
      this.#tick();
      if (step === "retry_fail") {
        open.attemptCount += 1;
        this.#putSubscription(sub);
        return { ok: true, deliveries: [this.#delivery("invoice_payment_failed", sub, open)] };
      }
      this.#settle(sub, open);
      // An upgrade's pending update applies once its charge is paid.
      if (open.billingReason === "subscription_update" && sub.pendingAmount) {
        sub.amount = sub.pendingAmount;
        sub.pendingAmount = null;
      }
      this.#putSubscription(sub);
      out.push(this.#delivery("updated", sub), this.#delivery("invoice_paid", sub, open));
      return { ok: true, deliveries: out };
    }
    // renew, fail, action_required: the period ends.
    if (open) return { ok: false, reason: "an invoice is still open" };
    const end = sub.currentPeriodEnd;
    this.#tick();
    if (sub.cancelAtPeriodEnd || (sub.cancelAt && sub.cancelAt <= end)) {
      // What still waits is billed on a last invoice of its own, as Stripe's is.
      const last = sub.charges?.length ? this.#invoice(sub, "subscription_cycle", 0) : null;
      if (last) {
        sub.invoices.push(last);
        if (step === "renew" && !sub.declines) this.#settle(sub, last);
        else last.attemptCount = 1;
      }
      Object.assign(sub, { status: "canceled", endedAt: end });
      this.#putSubscription(sub);
      out.push(this.#delivery("deleted", sub));
      if (last) {
        out.push(
          this.#delivery(
            last.status === "paid" ? "invoice_paid" : "invoice_payment_failed",
            sub,
            last,
          ),
        );
      }
      return { ok: true, deliveries: out };
    }
    sub.currentPeriodStart = end;
    sub.currentPeriodEnd = addInterval(end, sub.interval, sub.intervalCount, sub.billingDay);
    // It ends inside this period: the period stops there, and is charged by the time left.
    let price = sub.amount;
    if (sub.cancelAt && sub.cancelAt < sub.currentPeriodEnd) {
      sub.wholePeriodEnd = sub.currentPeriodEnd;
      price = partOfPeriod(sub, sub.cancelAt, sub.currentPeriodEnd);
      sub.currentPeriodEnd = sub.cancelAt;
    }
    const invoice = this.#invoice(sub, "subscription_cycle", price);
    sub.invoices.push(invoice);
    if (step === "renew" && !sub.declines) {
      this.#settle(sub, invoice);
      this.#putSubscription(sub);
      out.push(this.#delivery("updated", sub), this.#delivery("invoice_paid", sub, invoice));
      return { ok: true, deliveries: out };
    }
    invoice.attemptCount = 1;
    sub.status = "past_due";
    if (step === "action_required") {
      invoice.hostedUrl = `https://fake-provider.invalid/invoice/${invoice.ref}`;
    }
    this.#putSubscription(sub);
    out.push(
      this.#delivery("updated", sub),
      this.#delivery(
        step === "action_required" ? "invoice_action_required" : "invoice_payment_failed",
        sub,
        invoice,
      ),
    );
    return { ok: true, deliveries: out };
  }

  /** The subscription a submitted subscription checkout starts, and the events it sends. */
  #startSubscription(checkout: FakeCheckout, billingCountry: string | null): FakePayResult {
    const plan = checkout.subscription as FakeSubscriptionCheckout;
    const now = this.#tick();
    const trialEnd = plan.trialEnd
      ? plan.trialEnd
      : plan.trialDays
        ? new Date(Date.parse(now) + plan.trialDays * 86_400_000).toISOString()
        : null;
    const firstEnd = trialEnd ?? plan.firstPart?.until;
    const sub: FakeSubscription = {
      ref: randomId("fsub_"),
      customerRef: plan.customerRef ?? randomId("fcus_"),
      subscriptionId: plan.subscriptionId,
      status: trialEnd ? "trialing" : "active",
      amount: checkout.amount,
      currency: checkout.currency,
      interval: plan.interval,
      intervalCount: plan.intervalCount ?? 1,
      cancelAtPeriodEnd: false,
      trialEnd,
      currentPeriodStart: now,
      currentPeriodEnd: firstEnd ?? addInterval(now, plan.interval, plan.intervalCount),
      billingDay: dayOf(firstEnd ?? now),
      canceledAt: null,
      endedAt: null,
      endReason: null,
      taxCode: plan.taxCode,
      billingCountry,
      createdAt: now,
      invoices: [],
    };
    // The first invoice: nothing to pay during a trial (Stripe makes one for zero), else the
    // first period, paid on the page.
    const first = this.#invoice(sub, "subscription_create");
    const fees = (plan.fees ?? []).reduce((sum, fee) => sum + fee.amount, 0);
    if (trialEnd) {
      first.amountDue = fees;
      first.periodEnd = trialEnd;
      if (fees > 0) {
        this.#settle(sub, first);
        sub.status = "trialing";
      } else {
        first.tax = sub.taxCode ? { amount: 0, country: billingCountry } : null;
        first.status = "paid";
      }
    } else {
      first.amountDue = (plan.firstPart ? plan.firstPart.amount : sub.amount) + fees;
      this.#settle(sub, first);
    }
    sub.invoices.push(first);
    this.#putSubscription(sub);
    const paid: FakeCheckout = {
      ...checkout,
      status: "paid",
      paymentRef: first.paymentRef,
      subscription: { ...plan, ref: sub.ref },
      ...(billingCountry ? { billingCountry } : {}),
    };
    this.#kv.put(CHECKOUT + checkout.ref, paid);
    return {
      found: true,
      checkout: paid,
      newlyPaid: true,
      deliveries: [
        this.#delivery("checkout_completed", sub),
        this.#delivery("invoice_paid", sub, first),
      ],
    };
  }

  /**
   * A new invoice for the subscription's current period, open, asking for its price (`price`), with
   * what waits for the next payment on it when a period begins.
   */
  #invoice(sub: FakeSubscription, billingReason: string, price = sub.amount): FakeInvoice {
    const charges = billingReason === "subscription_cycle" ? (sub.charges ?? []) : [];
    if (charges.length) sub.charges = [];
    return {
      ref: randomId("fin_"),
      status: "open",
      amountPaid: 0,
      amountDue: Math.max(0, price + charges.reduce((sum, charge) => sum + charge.amount, 0)),
      paymentRef: null,
      periodStart: sub.currentPeriodStart,
      periodEnd: sub.currentPeriodEnd,
      billingReason,
      attemptCount: 0,
      hostedUrl: null,
      tax: null,
      ...(charges.length ? { charges } : {}),
    };
  }

  /** Pays an invoice in full, with the tax the fake calculates, and makes the subscription active. */
  #settle(sub: FakeSubscription, invoice: FakeInvoice): void {
    invoice.status = "paid";
    invoice.amountPaid = invoice.amountDue;
    invoice.attemptCount += 1;
    invoice.paymentRef = randomId("fpi_");
    invoice.hostedUrl = null;
    if (sub.taxCode) {
      const country = sub.billingCountry;
      const rate =
        sub.taxCode === NONTAXABLE_TAX_CODE ? 0 : (FAKE_TAX_REGISTRATIONS[country ?? ""] ?? 0);
      invoice.tax = { amount: inclusiveTax(invoice.amountPaid, rate), country };
    }
    sub.status = "active";
  }

  #delivery(
    trigger: PaymentsSubscriptionTrigger,
    sub: FakeSubscription,
    invoice?: FakeInvoice,
  ): FakeWebhookBody {
    const kv = this.#kv;
    const n = (kv.get<number>(EVENT_COUNTER) ?? 0) + 1;
    kv.put(EVENT_COUNTER, n);
    return {
      id: `fevt_sub_${n}_${sub.ref}`,
      type: "subscription.event",
      created: Math.floor(Date.now() / 1000),
      data: {
        trigger,
        subscription: fakeSubscriptionRead(sub, this.#last()),
        ...(invoice ? { invoice: fakeInvoiceRead(sub, invoice) } : {}),
      },
    };
  }

  #subscriptions(): FakeSubscription[] {
    return [...this.#kv.list<FakeSubscription>({ prefix: SUBSCRIPTION })].map(([, row]) => row);
  }

  #putSubscription(sub: FakeSubscription): void {
    this.#kv.put(SUBSCRIPTION + sub.ref, sub);
  }

  // --- Payouts (stage 52 step 4, ADR 0793) ----------------------------------------------------

  /** Every payment and refund the ledger holds, as a payout would settle it. */
  #movements(): FakeMovement[] {
    const kv = this.#kv;
    const out: FakeMovement[] = [];
    for (const [, c] of kv.list<FakeCheckout>({ prefix: CHECKOUT })) {
      if (c.status !== "paid" || c.subscription || !c.paymentRef) continue;
      out.push({
        ref: c.paymentRef,
        kind: "payment",
        amount: c.paidAmount ?? c.amount,
        currency: c.currency,
        paymentRef: c.paymentRef,
        refundRef: null,
        at: c.createdAt,
      });
    }
    for (const sub of this.#subscriptions()) {
      for (const invoice of sub.invoices) {
        if (invoice.status !== "paid" || !invoice.paymentRef || invoice.amountPaid <= 0) continue;
        out.push({
          ref: invoice.paymentRef,
          kind: "payment",
          amount: invoice.amountPaid,
          currency: sub.currency,
          paymentRef: invoice.paymentRef,
          refundRef: null,
          at: invoice.periodStart,
        });
      }
    }
    for (const [, r] of kv.list<FakeRefund>({ prefix: REFUND })) {
      out.push({
        ref: r.refundRef,
        kind: "refund",
        amount: -r.amount,
        currency: r.currency,
        paymentRef: r.paymentRef,
        refundRef: r.refundRef,
        at: r.createdAt,
      });
    }
    // Checkouts and refunds are stamped by the ledger's clock, so no two share a time and the
    // order is the order they were made in; the reference only breaks a tie between invoices.
    return out.sort((a, b) => a.at.localeCompare(b.at) || a.ref.localeCompare(b.ref));
  }

  /**
   * Makes a payout (tests and development only: no public route), settling what no payout settled
   * yet, once each. Null when there is nothing to pay out.
   */
  async makePayout(options: FakePayoutOptions = {}): Promise<FakePayout | null> {
    const kv = this.#kv;
    const open = options.none
      ? []
      : this.#movements().filter(
          (m) =>
            kv.get<string>(PAID_OUT + m.ref) === undefined &&
            (!options.only || options.only.includes(m.ref)),
        );
    const currency = (options.currency ?? open[0]?.currency ?? "AUD").toUpperCase();
    const settled = open.filter((m) => m.currency.toUpperCase() === currency);
    const lines: FakePayoutLine[] = settled.map((m) => ({
      ref: randomId("ftx_"),
      kind: m.kind,
      amount: m.amount,
      fee: m.kind === "payment" ? fakeFee(m.amount, options.feeBasisPoints, options.feeFixed) : 0,
      currency,
      paymentRef: m.paymentRef,
      refundRef: m.refundRef,
      occurredAt: m.at,
    }));
    // A failed payout's money, back in the balance, is paid out again as a reversal line.
    const reversals = options.none
      ? []
      : [...kv.list<{ amount: number; currency: string }>({ prefix: REVERSAL })].filter(
          ([, r]) => r.currency.toUpperCase() === currency,
        );
    for (const [key, r] of reversals) {
      lines.push({
        ref: randomId("ftx_"),
        kind: "payout_reversal",
        amount: r.amount,
        fee: 0,
        currency,
        paymentRef: null,
        refundRef: null,
        reversalOf: key.slice(REVERSAL.length),
        occurredAt: this.#tick(),
      });
    }
    for (const extra of options.extra ?? []) {
      lines.push({
        ref: randomId("ftx_"),
        kind: extra.kind,
        amount: extra.amount,
        fee: extra.fee ?? 0,
        currency,
        paymentRef: extra.paymentRef ?? null,
        refundRef: extra.refundRef ?? null,
        reversalOf: extra.reversalOf ?? null,
        occurredAt: this.#tick(),
      });
    }
    if (!lines.length) return null;
    const payout: FakePayout = {
      ref: randomId("fpo_"),
      amount: lines.reduce((n, l) => n + l.amount - l.fee, 0) + (options.skew ?? 0),
      currency,
      arrivalDate: options.arrivalDate ?? new Date().toISOString().slice(0, 10),
      status: options.status ?? "paid",
      createdAt: this.#tick(),
      itemised: options.itemised ?? true,
      lines: options.itemised === false ? [] : lines,
    };
    kv.put(PAYOUT + payout.ref, payout);
    for (const m of settled) kv.put(PAID_OUT + m.ref, payout.ref);
    for (const [key] of reversals) kv.delete(key);
    return payout;
  }

  /** Many payouts at once (a year of them, for a backlog). */
  async makePayouts(list: FakePayoutOptions[]): Promise<FakePayout[]> {
    const out: FakePayout[] = [];
    for (const options of list) {
      const made = await this.makePayout(options);
      if (made) out.push(made);
    }
    return out;
  }

  /**
   * A payout the bank returned (or one that failed before it arrived): the provider reports it
   * failed, and its money is back in the balance, paid out again in the next payout as a
   * `payout_reversal` line naming it, as Stripe's `payout_failure` balance transaction does.
   */
  async failPayout(ref: string): Promise<FakePayout | null> {
    const kv = this.#kv;
    const payout = kv.get<FakePayout>(PAYOUT + ref);
    if (!payout) return null;
    if (payout.status === "failed") return payout;
    const failed: FakePayout = { ...payout, status: "failed" };
    kv.put(PAYOUT + ref, failed);
    kv.put(REVERSAL + ref, { amount: payout.amount, currency: payout.currency });
    return failed;
  }

  /** How payout reads are answered from now on. */
  async configurePayoutReads(change: Partial<FakePayoutReads>): Promise<FakePayoutReads> {
    const next = { ...this.#payoutReads(), ...change };
    this.#kv.put(PAYOUT_READS, next);
    return next;
  }

  /** Every payout, and how many pages of payouts or lines were read. */
  async payoutState(): Promise<{ payouts: FakePayout[]; reads: number }> {
    const kv = this.#kv;
    return {
      payouts: [...kv.list<FakePayout>({ prefix: PAYOUT })].map(([, p]) => p),
      reads: kv.get<number>(PAYOUT_READ_COUNT) ?? 0,
    };
  }

  #payoutReads(): FakePayoutReads {
    return {
      ...DEFAULT_PAYOUT_READS,
      ...(this.#kv.get<FakePayoutReads>(PAYOUT_READS) ?? {}),
    };
  }

  /**
   * Counts a read, and answers a refusal or a failure when a test turned one on. A failure is
   * answered as `{ failed }` (FakeProvider throws it): a Durable Object method that throws leaves
   * workerd logging an unhandled rejection on every hop.
   */
  #read(): FakePayoutReads | { unavailable: true; reason: string } | { failed: string } {
    const kv = this.#kv;
    kv.put(PAYOUT_READ_COUNT, (kv.get<number>(PAYOUT_READ_COUNT) ?? 0) + 1);
    const mode = this.#payoutReads();
    if (mode.reads === "error") return { failed: "The fake provider could not be read (a 5xx)." };
    if (mode.reads === "revoked") {
      return {
        failed: "The fake provider refused the key (HTTP 401): the connection needs attention.",
      };
    }
    if (mode.reads === "unavailable") {
      return { unavailable: true, reason: "this account's key may not read payouts" };
    }
    return mode;
  }

  async listPayouts(
    input: PaymentsListPayoutsInput,
  ): Promise<PaymentsPayoutPage | { failed: string }> {
    const mode = this.#read();
    if ("unavailable" in mode || "failed" in mode) return mode;
    if (mode.auto && !input.after) {
      const today = new Date().toISOString().slice(0, 10);
      const before = this.#movements().filter(
        (m) => m.at.slice(0, 10) < today && this.#kv.get<string>(PAID_OUT + m.ref) === undefined,
      );
      const currencies = [...new Set(before.map((m) => m.currency.toUpperCase()))];
      for (const currency of currencies) {
        await this.makePayout({
          currency,
          only: before.filter((m) => m.currency.toUpperCase() === currency).map((m) => m.ref),
        });
      }
    }
    // Newest first, as Stripe lists them; the cursor is the last payout of the page before.
    const all = [...this.#kv.list<FakePayout>({ prefix: PAYOUT })]
      .map(([, p]) => p)
      .filter((p) => p.arrivalDate >= input.since)
      .sort((a, b) => b.arrivalDate.localeCompare(a.arrivalDate) || b.ref.localeCompare(a.ref));
    const from = cursorAt(all, input.after);
    if (from === null) return { failed: "The fake provider does not know that page cursor." };
    const page = all.slice(from, from + mode.pageSize);
    return {
      payouts: page.map(fakePayoutRead),
      next:
        mode.stuck && input.after
          ? input.after
          : from + mode.pageSize < all.length
            ? (page.at(-1)?.ref ?? null)
            : null,
    };
  }

  async payoutLines(
    input: PaymentsPayoutLinesInput,
  ): Promise<PaymentsPayoutLinePage | { failed: string }> {
    const mode = this.#read();
    if ("unavailable" in mode || "failed" in mode) return mode;
    const payout = this.#kv.get<FakePayout>(PAYOUT + input.payoutRef);
    if (!payout) return { failed: "The fake provider has no payout with that reference." };
    if (!payout.itemised) return { failed: "A payout made by hand has no lines to list." };
    const from = cursorAt(payout.lines, input.after);
    if (from === null) return { failed: "The fake provider does not know that page cursor." };
    const page = payout.lines.slice(from, from + mode.pageSize);
    return {
      lines: page.map((l) => ({ ...l })),
      next:
        mode.stuck && input.after
          ? input.after
          : from + mode.pageSize < payout.lines.length
            ? (page.at(-1)?.ref ?? null)
            : null,
    };
  }

  /** The ledger's clock: never goes back, and moves on at every change, so reads are ordered. */
  #tick(): string {
    const kv = this.#kv;
    const at = Math.max(Date.now(), (kv.get<number>(CLOCK) ?? 0) + 1);
    kv.put(CLOCK, at);
    return new Date(at).toISOString();
  }

  #last(): string {
    return new Date(this.#kv.get<number>(CLOCK) ?? Date.now()).toISOString();
  }

  /** Keeps the newest `max` rows under `prefix`, by `createdAt`. */
  #prune<Row extends { createdAt: string }>(
    prefix: string,
    max: number,
    alsoForget: (row: Row) => void,
  ): void {
    const kv = this.#kv;
    const rows = [...kv.list<Row>({ prefix })];
    if (rows.length <= max) return;
    rows.sort(([, a], [, b]) => a.createdAt.localeCompare(b.createdAt));
    for (const [key, row] of rows.slice(0, rows.length - max)) {
      kv.delete(key);
      alsoForget(row);
    }
  }
}

/** The ledger's methods, as a caller reaches them (each one at a time, `ledgerOver`). */
export type FakeLedger = {
  [K in keyof FakePaymentsLedger]: FakePaymentsLedger[K];
};

/** What the fake provider posts to `/in/fake`. */
export type FakeWebhookBody =
  | {
      id: string;
      type: "payment.succeeded";
      created: number;
      data: {
        orderId: string;
        checkoutRef: string;
        amount: number;
        currency: string;
        paymentRef: string | null;
        /** A taxed checkout's tax, as the provider calculated it. */
        tax?: PaymentsTaxReport;
      };
    }
  | {
      id: string;
      type: "refund.succeeded";
      created: number;
      data: {
        orderId: string | null;
        refundId: string | null;
        refundRef: string;
        paymentRef: string | null;
        amount: number;
        currency: string;
        /** A period's refund credited on its invoice: the tax it gave back. */
        tax?: number;
      };
    }
  | {
      /** A reader's action that took no payment (stage 50, ADR 0774). */
      id: string;
      type: "reader.action_failed";
      created: number;
      data: {
        readerRef: string;
        paymentRef: string | null;
        outcome: "failed" | "cancelled";
        failureCode: string | null;
      };
    }
  | {
      id: string;
      type: "subscription.event";
      created: number;
      data: {
        trigger: PaymentsSubscriptionTrigger;
        subscription: PaymentsSubscription;
        invoice?: PaymentsInvoice;
      };
    };

export type FakeProviderOptions = {
  ledger: FakeLedger;
  /** The public base, for the hosted page URL. */
  baseUrl: string;
  webhookSecret: string;
  /** Posts a signed delivery to the gatekeeper's own `/in/fake` route, in process. */
  deliver(body: FakeWebhookBody): Promise<void>;
  /** Keeps work going after the current call returns (a delivery the provider sends later). */
  defer(work: Promise<unknown>): void;
};

export class FakeProvider implements PaymentProvider {
  readonly name = "fake" as const;
  readonly #options: FakeProviderOptions;

  constructor(options: FakeProviderOptions) {
    this.#options = options;
  }

  async createCheckout(
    input: CheckoutInput,
  ): Promise<{ ref: string; url: string; expiresAt: string | null }> {
    const checkout = await this.#options.ledger.createCheckout(input);
    return {
      ref: checkout.ref,
      url: fakePayUrl(this.#options.baseUrl, checkout.ref),
      expiresAt: checkout.expiresAt,
    };
  }

  async getPayment(ref: string): Promise<PaymentsPayment> {
    const checkout = await this.#options.ledger.getCheckout(ref);
    if (!checkout) throw new Error("The fake provider has no checkout with that reference.");
    return checkoutToPayment(checkout);
  }

  async readCheckout(ref: string): Promise<"open" | "complete" | "expired"> {
    const checkout = await this.#options.ledger.getCheckout(ref);
    if (!checkout) throw new Error("The fake provider has no checkout with that reference.");
    if (checkout.status === "paid") return "complete";
    if (checkout.closed) return "expired";
    return Date.parse(checkout.expiresAt) < Date.now() ? "expired" : "open";
  }

  async expireCheckout(ref: string): Promise<"open" | "complete" | "expired"> {
    await this.#options.ledger.closeCheckout(ref);
    return this.readCheckout(ref);
  }

  savedCard(owner: PaymentsSavedCardOwner): Promise<PaymentsSavedCard | null> {
    return this.#options.ledger.savedCard(owner);
  }

  async prepareSavedCard(input: PaymentsSavedCardInput): Promise<{ ref: string }> {
    const prepared = await this.#options.ledger.prepareSavedCard(input);
    if (!prepared) throw new Error("The payer has no saved card with the fake provider.");
    return { ref: prepared.ref };
  }

  /** Charges it, then confirms it by webhook once this call has returned. */
  async chargeSavedCard(ref: string): Promise<"paid" | "declined" | "pending"> {
    const charged = await this.#options.ledger.chargeSavedCard(ref);
    if (!charged) throw new Error("The fake provider has no saved card payment of that reference.");
    if (charged.newlyPaid) {
      const { checkout } = charged;
      this.#options.defer(
        this.#options
          .deliver({
            id: `fevt_pay_${ref}`,
            type: "payment.succeeded",
            created: Math.floor(Date.now() / 1000),
            data: {
              orderId: checkout.orderId,
              checkoutRef: ref,
              amount: checkout.amount,
              currency: checkout.currency,
              paymentRef: checkout.paymentRef,
            },
          })
          .catch(() => console.warn("payments: the fake payment webhook was not accepted")),
      );
    }
    return charged.status;
  }

  /** Records the refund, then confirms it by webhook once this call has returned. */
  async refund(
    input: RefundInput,
  ): Promise<{ refundRef: string; status: "pending" | "succeeded" }> {
    const result = await this.#options.ledger.refund(input);
    if (!result.ok) {
      throw new ActionApplyError(
        `The fake provider refused the refund, so nothing was refunded: ${result.reason}.`,
      );
    }
    const { refund } = result;
    if (result.created) {
      const delivery = this.#options.deliver({
        id: `fevt_refund_${refund.refundRef}`,
        type: "refund.succeeded",
        created: Math.floor(Date.now() / 1000),
        data: {
          orderId: refund.orderId,
          refundId: refund.refundId,
          refundRef: refund.refundRef,
          paymentRef: refund.paymentRef,
          amount: refund.amount,
          currency: refund.currency,
          ...(refund.tax !== undefined ? { tax: refund.tax } : {}),
        },
      });
      this.#options.defer(
        delivery.catch(() => console.warn("payments: the fake refund webhook was not accepted")),
      );
    }
    return { refundRef: refund.refundRef, status: "pending" };
  }

  async createSubscriptionCheckout(
    input: PaymentsSubscriptionCheckoutInput,
  ): Promise<{ ref: string; url: string; expiresAt: string | null }> {
    const checkout = await this.#options.ledger.createSubscriptionCheckout(input);
    return {
      ref: checkout.ref,
      url: fakePayUrl(this.#options.baseUrl, checkout.ref),
      expiresAt: checkout.expiresAt,
    };
  }

  async getSubscription(ref: string): Promise<PaymentsSubscription> {
    const sub = await this.#options.ledger.getSubscription(ref);
    if (!sub) throw new Error("The fake provider has no subscription with that reference.");
    return fakeSubscriptionRead(sub, new Date().toISOString());
  }

  async getSubscriptionCheckout(ref: string): Promise<"open" | "complete" | "expired"> {
    const checkout = await this.#options.ledger.getCheckout(ref);
    if (!checkout?.subscription) {
      throw new Error("The fake provider has no subscription checkout with that reference.");
    }
    return this.readCheckout(ref);
  }

  async expireSubscriptionCheckout(ref: string): Promise<"open" | "complete" | "expired"> {
    await this.#options.ledger.closeCheckout(ref);
    return this.getSubscriptionCheckout(ref);
  }

  async cancelSubscription(input: PaymentsCancelSubscriptionInput): Promise<void> {
    await this.#change(
      input.subscriptionRef,
      input.when === "at" && input.at
        ? { at: input.at }
        : input.when === "now"
          ? "now"
          : "period_end",
    );
  }

  async resumeSubscription(input: PaymentsResumeSubscriptionInput): Promise<void> {
    await this.#change(input.subscriptionRef, "resume");
  }

  async changeSubscription(input: PaymentsChangeSubscriptionInput): Promise<void> {
    await this.#send(await this.#options.ledger.changePrice(input));
  }

  async pauseSubscription(input: PaymentsPauseSubscriptionInput): Promise<void> {
    await this.#send(await this.#options.ledger.pause(input));
  }

  async unpauseSubscription(input: PaymentsUnpauseSubscriptionInput): Promise<void> {
    await this.#send(await this.#options.ledger.unpause(input));
  }

  async voidPendingUpdate(input: PaymentsVoidUpdateInput): Promise<void> {
    await this.#send(await this.#options.ledger.voidUpdate(input));
  }

  async addCharge(input: PaymentsAddChargeInput): Promise<{ ref: string }> {
    const result = await this.#options.ledger.addCharge(input);
    if (!result.ok) throw new Error(`The fake provider refused the charge: ${result.reason}.`);
    return { ref: result.ref };
  }

  async removeCharge(input: PaymentsRemoveChargeInput): Promise<{ removed: boolean }> {
    return { removed: await this.#options.ledger.removeCharge(input) };
  }

  async openPortal(input: PaymentsPortalInput): Promise<{ url: string }> {
    return { url: `${this.#options.baseUrl}/fake/portal/${encodeURIComponent(input.customerRef)}` };
  }

  async updateCustomerEmail(input: PaymentsCustomerEmailInput): Promise<void> {
    const result = await this.#options.ledger.setCustomerEmail(input);
    if (!result.ok) {
      throw new ActionApplyError(
        `The fake provider refused the email change, so nothing changed: ${result.reason}.`,
      );
    }
  }

  async registerReader(input: PaymentsRegisterReaderInput): Promise<PaymentsReader> {
    const result = await this.#options.ledger.registerReader(input);
    if (!result.ok) {
      throw new ActionApplyError(
        `The fake provider refused the reader, so nothing was registered: ${result.reason}.`,
      );
    }
    return fakeReaderRead(result.reader);
  }

  async listReaders(): Promise<PaymentsReader[]> {
    return (await this.#options.ledger.listReaders()).map(fakeReaderRead);
  }

  async removeReader(input: PaymentsRemoveReaderInput): Promise<void> {
    const result = await this.#options.ledger.removeReader(input);
    if (!result.ok) {
      throw new ActionApplyError(
        `The fake provider refused the removal, so nothing was removed: ${result.reason}.`,
      );
    }
  }

  async presentPayment(
    input: PaymentsPresentInput,
  ): Promise<{ ref: string; readerRef: string; status: "presented" | "paid" }> {
    const result = await this.#options.ledger.present(input);
    if (!result.ok) {
      throw new Error(`The fake provider refused the payment on the reader: ${result.reason}.`);
    }
    return {
      ref: result.checkout.ref,
      readerRef: result.checkout.inPerson?.readerRef ?? input.readerRef,
      status: result.status,
    };
  }

  /** Clears the reader, then reports the cancelled action by webhook once this call returns. */
  async cancelPresented(readerRef: string): Promise<void> {
    const result = await this.#options.ledger.readerOutcome(readerRef, "cancel");
    if (!result.found) throw new Error("The fake provider has no reader with that reference.");
    if (result.delivery) {
      this.#options.defer(
        this.#options
          .deliver(result.delivery)
          .catch(() => console.warn("payments: the fake reader webhook was not accepted")),
      );
    }
  }

  async listPayouts(input: PaymentsListPayoutsInput): Promise<PaymentsPayoutPage> {
    const page = await this.#options.ledger.listPayouts(input);
    if ("failed" in page) throw new Error(page.failed);
    return page;
  }

  async payoutLines(input: PaymentsPayoutLinesInput): Promise<PaymentsPayoutLinePage> {
    const page = await this.#options.ledger.payoutLines(input);
    if ("failed" in page) throw new Error(page.failed);
    return page;
  }

  /** Changes the subscription, then confirms it by webhook once this call has returned. */
  async #change(
    ref: string,
    change: "period_end" | "now" | "resume" | { at: string },
  ): Promise<void> {
    await this.#send(await this.#options.ledger.changeSubscription(ref, change));
  }

  /** Throws a refusal as nothing changed; otherwise delivers its events once this call returns. */
  async #send(
    result: { ok: true; deliveries: FakeWebhookBody[] } | { ok: false; reason: string },
  ): Promise<void> {
    if (!result.ok) {
      throw new ActionApplyError(
        `The fake provider refused the change, so nothing changed: ${result.reason}.`,
      );
    }
    const deliveries = result.deliveries;
    const send = async () => {
      for (const body of deliveries) await this.#options.deliver(body);
    };
    this.#options.defer(
      send().catch(() => console.warn("payments: the fake subscription webhook was not accepted")),
    );
  }

  verifyWebhook(
    headers: Record<string, string>,
    body: Uint8Array,
    nowSeconds: number,
  ): Promise<VerifiedWebhook> {
    return verifyFakeWebhook(this.#options.webhookSecret, headers, body, nowSeconds);
  }
}

/** A fake reader as the provider-neutral read of it. */
export function fakeReaderRead(reader: FakeReader): PaymentsReader {
  return {
    provider: "fake",
    ref: reader.ref,
    readerId: reader.readerId,
    label: reader.label,
    locationRef: reader.locationRef,
    status: "online",
    deviceType: "fake_reader",
  };
}

/** The fake reader's page, standing in for the device on the desk. */
export function fakeReaderUrl(baseUrl: string, readerRef: string): string {
  return `${baseUrl}/fake/reader/${readerRef}`;
}

export function fakePayUrl(baseUrl: string, ref: string): string {
  return `${baseUrl}/fake/pay/${ref}`;
}

export function checkoutToPayment(checkout: FakeCheckout): PaymentsPayment {
  const expired = checkout.status === "open" && Date.parse(checkout.expiresAt) < Date.now();
  return {
    provider: "fake",
    ref: checkout.ref,
    status: checkout.status === "paid" ? "paid" : expired ? "expired" : "open",
    orderId: checkout.orderId,
    amount: checkout.amount,
    currency: checkout.currency,
    paymentRef: checkout.paymentRef,
  };
}

function field(data: Record<string, unknown>, name: string): unknown {
  return data[name];
}

function idOrNull(value: unknown): string | null | undefined {
  if (value === null) return null;
  return typeof value === "string" && /^[A-Za-z0-9_-]{1,255}$/.test(value) ? value : undefined;
}

/** Verifies a fake provider delivery and maps the event it carries. */
export async function verifyFakeWebhook(
  secret: string,
  headers: Record<string, string>,
  body: Uint8Array,
  nowSeconds: number,
): Promise<VerifiedWebhook> {
  const check = await verifySignatureHeader(secret, headers["x-fake-signature"], body, nowSeconds);
  if (!check.ok) return check;
  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder().decode(body));
  } catch {
    return { ok: false, reason: "malformed body" };
  }
  const event = mapFakeEvent(parsed);
  if (!event) return { ok: false, reason: "malformed body" };
  return { ok: true, eventId: event.eventId, events: [event] };
}

const minor = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0;

/** A tax report as delivered, or null when it is malformed. */
export function taxReportOf(value: unknown): PaymentsTaxReport | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const { amount, country, lines } = value as Record<string, unknown>;
  if (!minor(amount) || !Array.isArray(lines) || lines.length > 100) return null;
  if (country !== null && (typeof country !== "string" || !/^[A-Z]{2}$/.test(country))) {
    return null;
  }
  const parsed: PaymentsTaxReport["lines"] = [];
  for (const line of lines) {
    if (!line || typeof line !== "object") return null;
    const { ref, amount: lineAmount } = line as Record<string, unknown>;
    const id = idOrNull(ref);
    if (!id || !minor(lineAmount)) return null;
    parsed.push({ ref: id, amount: lineAmount });
  }
  return { amount, country, lines: parsed };
}

/** The PaymentsEvent a fake delivery stands for, or null when it is malformed. */
export function mapFakeEvent(value: unknown): PaymentsEvent | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const body = value as Record<string, unknown>;
  const eventId = idOrNull(body.id);
  const data = body.data;
  if (!eventId || !data || typeof data !== "object" || Array.isArray(data)) return null;
  const fields = data as Record<string, unknown>;
  if (body.type === "reader.action_failed") {
    const readerRef = idOrNull(fields.readerRef);
    const checkoutRef = idOrNull(fields.paymentRef ?? null);
    const failureCode = fields.failureCode ?? null;
    const outcome = fields.outcome;
    if (!readerRef || checkoutRef === undefined) return null;
    if (outcome !== "failed" && outcome !== "cancelled") return null;
    if (
      failureCode !== null &&
      (typeof failureCode !== "string" || !/^[a-z_]{1,60}$/.test(failureCode))
    ) {
      return null;
    }
    const created =
      typeof body.created === "number" && Number.isSafeInteger(body.created) && body.created >= 0
        ? body.created * 1000
        : Date.now();
    return {
      kind: "reader",
      provider: "fake",
      eventId,
      readerRef,
      checkoutRef,
      outcome,
      failureCode,
      occurredAt: new Date(created).toISOString(),
    };
  }
  if (body.type === "subscription.event") {
    const created =
      typeof body.created === "number" && Number.isSafeInteger(body.created) && body.created >= 0
        ? body.created * 1000
        : Date.now();
    return subscriptionEvent(
      "fake",
      eventId,
      fields.trigger,
      fields.subscription,
      fields.invoice,
      new Date(created).toISOString(),
    );
  }
  const amount = field(fields, "amount");
  const currency = field(fields, "currency");
  if (typeof amount !== "number" || !Number.isSafeInteger(amount) || amount < 0) return null;
  if (typeof currency !== "string" || !/^[A-Za-z]{3}$/.test(currency)) return null;
  const created =
    typeof body.created === "number" && Number.isSafeInteger(body.created) && body.created >= 0
      ? body.created * 1000
      : Date.now();
  const occurredAt = new Date(created).toISOString();
  const paymentRef = idOrNull(field(fields, "paymentRef") ?? null);
  if (paymentRef === undefined) return null;

  if (body.type === "payment.succeeded") {
    const orderId = idOrNull(field(fields, "orderId"));
    const checkoutRef = idOrNull(field(fields, "checkoutRef"));
    if (!orderId || !checkoutRef) return null;
    const tax = field(fields, "tax");
    const report = tax === undefined ? undefined : taxReportOf(tax);
    if (report === null) return null;
    return {
      kind: "payment",
      provider: "fake",
      eventId,
      orderId,
      checkoutRef,
      amount,
      currency: currency.toUpperCase(),
      paymentRef,
      occurredAt,
      ...(report ? { tax: report } : {}),
    };
  }
  if (body.type === "refund.succeeded") {
    const orderId = idOrNull(field(fields, "orderId") ?? null);
    const refundId = idOrNull(field(fields, "refundId") ?? null);
    const refundRef = idOrNull(field(fields, "refundRef"));
    if (orderId === undefined || refundId === undefined || !refundRef) return null;
    const tax = field(fields, "tax");
    if (tax !== undefined && !minor(tax)) return null;
    return {
      ...(tax !== undefined ? { tax: { amount: tax as number } } : {}),
      kind: "refund",
      provider: "fake",
      eventId,
      orderId,
      refundId,
      refundRef,
      paymentRef,
      amount,
      currency: currency.toUpperCase(),
      occurredAt,
    };
  }
  return null;
}

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/** The fake hosted page: self-contained, no external assets, no card fields. */
export function fakePayPage(checkout: FakeCheckout, formattedAmount: string): string {
  const paid = checkout.status === "paid";
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Fake payment page</title>
<style>
  body { font-family: system-ui, sans-serif; margin: 0; padding: 2rem 1rem; background: #f6f6f4; color: #1d1d1b; }
  main { max-width: 26rem; margin: 0 auto; background: #fff; border: 1px solid #ddd; border-radius: 8px; padding: 1.5rem; }
  h1 { font-size: 1.1rem; margin: 0 0 1rem; }
  .amount { font-size: 2rem; font-weight: 600; margin: 0.5rem 0 1rem; }
  .note { color: #666; font-size: 0.85rem; }
  .actions { display: flex; gap: 0.5rem; margin-top: 1rem; }
  button { font: inherit; padding: 0.6rem 1.2rem; border-radius: 6px; border: 1px solid #1d1d1b; cursor: pointer; }
  button.pay { background: #1d1d1b; color: #fff; }
  button.cancel { background: #fff; color: #1d1d1b; }
</style>
</head>
<body>
<main>
  <h1>Fake payment page</h1>
  <p>${escapeHtml(checkout.description)}</p>
  <p class="amount">${escapeHtml(formattedAmount)}${checkout.subscription ? ` every ${escapeHtml(checkout.subscription.interval)}` : ""}</p>
  ${checkout.subscription?.trialEnd || checkout.subscription?.trialDays ? `<p class="note">Nothing is charged until ${escapeHtml(checkout.subscription.trialEnd?.slice(0, 10) ?? `${checkout.subscription.trialDays} days from now`)}.</p>` : ""}
  ${paid ? '<p class="note">This checkout is already paid.</p>' : ""}
  ${checkout.tax || checkout.subscription?.taxCode ? '<p class="note">Prices include tax, worked out from your billing address.</p>' : ""}
  <div class="actions">
    <form method="post">
      <input type="hidden" name="outcome" value="pay">
      ${
        checkout.tax || checkout.subscription?.taxCode
          ? `<label>Billing country <select name="country" required><option value="">Choose…</option>${FAKE_BILLING_COUNTRIES.map((c) => `<option value="${c}">${c}</option>`).join("")}</select></label>`
          : ""
      }
      <button type="submit" class="pay">Pay</button>
    </form>
    <form method="post">
      <input type="hidden" name="outcome" value="cancel">
      <button type="submit" class="cancel">Cancel</button>
    </form>
  </div>
  <p class="note">A development stand-in for a payment provider. No card details are asked for or stored.</p>
</main>
</body>
</html>`;
}

/**
 * The fake reader's page (stage 50, ADR 0774): what the device on the desk would show, and the
 * buyer's three moves. Self-contained, no external assets, no card fields.
 */
export function fakeReaderPage(
  reader: FakeReader,
  payment: { description: string; amount: string } | null,
): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Fake card reader</title>
<style>
  body { font-family: system-ui, sans-serif; margin: 0; padding: 2rem 1rem; background: #f6f6f4; color: #1d1d1b; }
  main { max-width: 26rem; margin: 0 auto; background: #fff; border: 1px solid #ddd; border-radius: 8px; padding: 1.5rem; }
  h1 { font-size: 1.1rem; margin: 0 0 1rem; }
  .amount { font-size: 2rem; font-weight: 600; margin: 0.5rem 0 1rem; }
  .note { color: #666; font-size: 0.85rem; }
  .actions { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-top: 1rem; }
  button { font: inherit; padding: 0.6rem 1.2rem; border-radius: 6px; border: 1px solid #1d1d1b; cursor: pointer; background: #fff; color: #1d1d1b; }
  button.tap { background: #1d1d1b; color: #fff; }
</style>
</head>
<body>
<main>
  <h1>Fake card reader: ${escapeHtml(reader.label)}</h1>
  ${
    payment
      ? `<p>${escapeHtml(payment.description)}</p>
  <p class="amount">${escapeHtml(payment.amount)}</p>
  <div class="actions">
    ${(["tap", "decline", "cancel"] as const)
      .map(
        (outcome) => `<form method="post">
      <input type="hidden" name="outcome" value="${outcome}">
      <button type="submit" class="${outcome}">${outcome === "tap" ? "Tap card" : outcome === "decline" ? "Decline" : "Cancel"}</button>
    </form>`,
      )
      .join("\n    ")}
  </div>`
      : '<p class="note">Waiting for a payment.</p>'
  }
  <p class="note">A development stand-in for a card reader. No card details are asked for or stored.</p>
</main>
</body>
</html>`;
}

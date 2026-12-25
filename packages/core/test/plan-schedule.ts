// A provider that keeps a subscription's schedule as the real one does, for the tests that run a plan
// for months in a moment. The clock is the test's own (`time.now`).
import {
  addPeriods,
  type PaymentsEvent,
  type ProviderInvoice,
  type ProviderSubscription,
} from "../src/index.ts";
import { unique } from "./helpers.ts";
import { CURRENCY } from "./order-fixtures.ts";
import type { paymentsDouble } from "./payments-double.ts";

export interface TestTime {
  now: string;
  /** The host's minute step, at `now`. */
  minute(): Promise<unknown>;
}

const DAY = 86_400_000;
export const plusDays = (iso: string, days: number) =>
  new Date(Date.parse(iso) + days * DAY).toISOString();

/**
 * A provider's subscription: charges at each period's end what its price then is, and does what a
 * change asks as Stripe does (checked 2026-12-25): between prices paid alike, the new price from
 * the next charge; with `startsAt`, the period paid for ends there and the new price starts on it.
 */
export class Schedule {
  sub: ProviderSubscription;
  private answered: number;
  private seen = 0;
  readonly invoices: ProviderInvoice[] = [];

  constructor(
    readonly id: string,
    private readonly payments: ReturnType<typeof paymentsDouble>,
    private readonly time: TestTime,
  ) {
    const { gw } = payments;
    this.answered = gw.changes.length;
    const page = gw.subscriptions.find((s) => s.subscriptionId === id) as unknown as {
      amount: number;
      interval: "week" | "month" | "year";
      intervalCount: number;
      firstPart?: { amount: number; until: string };
      trialDays?: number;
      trialEnd?: string;
    };
    const free = page.trialDays ? plusDays(time.now, page.trialDays) : (page.trialEnd ?? null);
    this.sub = {
      provider: "fake",
      ref: `fsub_${id}`,
      customerRef: `fcus_${id}`,
      subscriptionId: id,
      status: free ? "trialing" : "active",
      amount: page.amount,
      currency: CURRENCY,
      interval: page.interval,
      intervalCount: page.intervalCount,
      cancelAtPeriodEnd: false,
      cancelAt: null,
      trialEnd: free,
      currentPeriodStart: time.now,
      currentPeriodEnd:
        free ?? page.firstPart?.until ?? addPeriods(time.now, page.interval, page.intervalCount),
      canceledAt: null,
      endedAt: null,
      endReason: null,
      observedAt: time.now,
    };
    this.first = page.firstPart?.amount ?? page.amount;
  }
  private first: number;

  private deliver(
    trigger: Extract<PaymentsEvent, { kind: "subscription" }>["trigger"],
    invoice?: ProviderInvoice,
  ) {
    this.seen += 1;
    this.sub = {
      ...this.sub,
      observedAt: new Date(Date.parse(this.time.now) + this.seen).toISOString(),
    };
    return this.payments.deliver(
      {
        kind: "subscription",
        provider: "fake",
        eventId: `fevt_${unique("s")}`,
        trigger,
        subscription: this.sub,
        ...(invoice ? { invoice } : {}),
        occurredAt: this.time.now,
      },
      () => new Date(Date.parse(this.time.now) + this.seen),
    );
  }

  private invoice(amount: number, billingReason: string): ProviderInvoice {
    const invoice: ProviderInvoice = {
      ref: `fin_${unique("i")}`,
      status: "paid",
      amountPaid: amount,
      amountDue: amount,
      currency: CURRENCY,
      paymentRef: `fpi_${unique("p")}`,
      periodStart: this.sub.currentPeriodStart ?? this.time.now,
      periodEnd: this.sub.currentPeriodEnd ?? this.time.now,
      billingReason,
      attemptCount: 1,
      nextAttemptAt: null,
      hostedUrl: null,
    };
    this.invoices.push(invoice);
    return invoice;
  }

  /** The page is paid: the subscription starts, and its first invoice unless it starts free. */
  async paid() {
    await this.deliver("checkout_completed");
    if (!this.sub.trialEnd) {
      await this.deliver("invoice_paid", this.invoice(this.first, "subscription_create"));
    }
    return this;
  }

  /** What the host asked for since: the provider's subscription does it, and says so. */
  async asked() {
    const mine = this.payments.gw.changes
      .slice(this.answered)
      .filter((c) => c.method === "changeSubscription" && c.request.subscriptionId === this.id);
    this.answered = this.payments.gw.changes.length;
    for (const { request } of mine) {
      this.sub = {
        ...this.sub,
        amount: request.amount as number,
        interval: request.interval as "week" | "month" | "year",
        intervalCount: (request.intervalCount as number | undefined) ?? 1,
        currentPeriodEnd: (request.startsAt as string | undefined) ?? this.sub.currentPeriodEnd,
      };
      await this.deliver("updated");
    }
    return mine.map((c) => c.request);
  }

  /** The host's minute step, at the test's time, and the provider doing what it asked. */
  async minute() {
    await this.time.minute();
    return this.asked();
  }

  /** The period ends: the next one starts and is charged at the price it is this.time.now. */
  async renew() {
    this.time.now = this.sub.currentPeriodEnd as string;
    const { interval, intervalCount } = this.sub;
    this.sub = {
      ...this.sub,
      status: "active",
      currentPeriodStart: this.time.now,
      currentPeriodEnd: addPeriods(this.time.now, interval as "week", intervalCount),
    };
    await this.deliver("updated");
    await this.deliver("invoice_paid", this.invoice(this.sub.amount, "subscription_cycle"));
  }

  /** `count` renewals, with the host's minute step just after each and just before the next. */
  async run(count: number) {
    for (let n = 0; n < count; n += 1) {
      this.time.now = plusDays(this.time.now, 1 / 1440);
      await this.minute();
      await this.renew();
    }
    this.time.now = plusDays(this.time.now, 1 / 1440);
    await this.minute();
  }

  /** The subscription is over, now. */
  async ended() {
    this.sub = {
      ...this.sub,
      status: "canceled",
      canceledAt: this.time.now,
      endedAt: this.time.now,
      endReason: "cancelled",
    };
    await this.deliver("deleted");
  }
}

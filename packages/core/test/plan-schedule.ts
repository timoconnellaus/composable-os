// A provider that keeps a subscription's schedule as the real one does, for the tests that run
// months of payments in a moment: the plan prices' (stage 151) and the families' (stage 163).
import {
  addPeriods,
  type memoryEventSink,
  type PaymentsEvent,
  type ProviderInvoice,
  type ProviderSubscription,
  runPlanPriceSweep,
} from "../src/index.ts";
import { db, unique } from "./helpers.ts";
import { CURRENCY } from "./order-fixtures.ts";
import type { paymentsDouble } from "./payments-double.ts";

const DAY = 86_400_000;
export const plusDays = (iso: string, days: number) =>
  new Date(Date.parse(iso) + days * DAY).toISOString();

/** What a schedule runs in: the test's clock, its payments double and where its events go. */
export interface ScheduleEnv {
  now: string;
  payments: ReturnType<typeof paymentsDouble>;
  events: () => ReturnType<typeof memoryEventSink>;
}

/**
 * A provider's subscription: charges at each period's end what its price then is, and does what a
 * change asks as Stripe does (checked 2026-12-25): between prices paid alike, the new price from
 * the next charge; with `startsAt`, the period paid for ends there and the new price starts on it.
 */
export function schedules(env: ScheduleEnv) {
  const { gw } = env.payments;
  return class Schedule {
    sub: ProviderSubscription;
    private answered = gw.changes.length;
    private seen = 0;
    readonly invoices: ProviderInvoice[] = [];

    constructor(readonly id: string) {
      const page = gw.subscriptions.find((s) => s.subscriptionId === id) as unknown as {
        amount: number;
        interval: "week" | "month" | "year";
        intervalCount: number;
        firstPart?: { amount: number; until: string };
        trialDays?: number;
        trialEnd?: string;
        fees?: { amount: number }[];
      };
      const free = page.trialDays ? plusDays(env.now, page.trialDays) : (page.trialEnd ?? null);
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
        currentPeriodStart: env.now,
        currentPeriodEnd:
          free ?? page.firstPart?.until ?? addPeriods(env.now, page.interval, page.intervalCount),
        canceledAt: null,
        endedAt: null,
        endReason: null,
        observedAt: env.now,
      };
      this.first = page.firstPart?.amount ?? page.amount;
      this.fees = (page.fees ?? []).reduce((sum, fee) => sum + fee.amount, 0);
    }
    private first: number;
    private fees: number;

    private deliver(
      trigger: Extract<PaymentsEvent, { kind: "subscription" }>["trigger"],
      invoice?: ProviderInvoice,
    ) {
      this.seen += 1;
      this.sub = {
        ...this.sub,
        observedAt: new Date(Date.parse(env.now) + this.seen).toISOString(),
      };
      return env.payments.deliver(
        {
          kind: "subscription",
          provider: "fake",
          eventId: `fevt_${unique("s")}`,
          trigger,
          subscription: this.sub,
          ...(invoice ? { invoice } : {}),
          occurredAt: env.now,
        },
        () => new Date(Date.parse(env.now) + this.seen),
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
        periodStart: this.sub.currentPeriodStart ?? env.now,
        periodEnd: this.sub.currentPeriodEnd ?? env.now,
        billingReason,
        attemptCount: 1,
        nextAttemptAt: null,
        hostedUrl: null,
      };
      this.invoices.push(invoice);
      return invoice;
    }

    /**
     * The page is paid: the subscription starts, and its first invoice with the joining fees. One
     * that starts free is charged its fees alone.
     */
    async paid() {
      await this.deliver("checkout_completed");
      const first = (this.sub.trialEnd ? 0 : this.first) + this.fees;
      if (first) await this.deliver("invoice_paid", this.invoice(first, "subscription_create"));
      return this;
    }

    /** What the host asked for since: the provider's subscription does it, and says so. */
    async asked() {
      const mine = gw.changes
        .slice(this.answered)
        .filter((c) => c.method === "changeSubscription" && c.request.subscriptionId === this.id);
      this.answered = gw.changes.length;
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

    /** The provider says it is set to end with its period, or that it carries on after all. */
    async ending(on: boolean) {
      this.sub = { ...this.sub, cancelAtPeriodEnd: on };
      await this.deliver("updated");
    }

    /** The subscription is over, now. */
    async ended() {
      this.sub = {
        ...this.sub,
        status: "canceled",
        canceledAt: env.now,
        endedAt: env.now,
        endReason: "cancelled",
      };
      await this.deliver("deleted");
    }

    /** The host's minute step, at the test's time, and the provider doing what it asked. */
    async minute() {
      await runPlanPriceSweep(db, {
        integrations: env.payments.runtime,
        events: env.events(),
        clock: () => new Date(env.now),
      });
      return this.asked();
    }

    /** The period ends: the next one starts and is charged at the price it is env.now. */
    async renew() {
      env.now = this.sub.currentPeriodEnd as string;
      const { interval, intervalCount } = this.sub;
      this.sub = {
        ...this.sub,
        status: "active",
        currentPeriodStart: env.now,
        currentPeriodEnd: addPeriods(env.now, interval as "week", intervalCount),
      };
      await this.deliver("updated");
      await this.deliver("invoice_paid", this.invoice(this.sub.amount, "subscription_cycle"));
    }

    /** `count` renewals, with the host's minute step just after each and just before the next. */
    async run(count: number) {
      for (let n = 0; n < count; n += 1) {
        env.now = plusDays(env.now, 1 / 1440);
        await this.minute();
        await this.renew();
      }
      env.now = plusDays(env.now, 1 / 1440);
      await this.minute();
    }
  };
}

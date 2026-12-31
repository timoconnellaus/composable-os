// The payment provider's side of a subscription, over the payments double: it keeps the schedule and
// does what the host asked of it (`gw.changes`), telling the host by events. It ends, and pauses, when
// it was asked to. Used by the tests of leaving (stage 161) and pausing (stage 162).
import {
  addPeriods,
  type PaymentsEvent,
  type ProviderInvoice,
  type ProviderSubscription,
} from "../src/index.ts";
import { unique } from "./helpers.ts";
import { CURRENCY } from "./order-fixtures.ts";
import type { PaymentsDouble } from "./payments-double.ts";

type Trigger = Extract<PaymentsEvent, { kind: "subscription" }>["trigger"];
/** What of `amount` for `from` to `to` the time until `until` comes to. */
export const partOf = (amount: number, from: string, until: string, to: string) =>
  Math.round(
    (amount * (Date.parse(until) - Date.parse(from))) / (Date.parse(to) - Date.parse(from)),
  );

/** The class of subscriptions at the provider. `clock.now` is the test's: a payment moves it on. */
export function scheduleDouble(payments: PaymentsDouble, clock: { now: string }) {
  const { gw } = payments;
  const date = () => new Date(clock.now);
  /** The provider's subscription: it ends when it was asked to, its last payment by the time used. */
  return class Schedule {
    sub: ProviderSubscription;
    private seen = 0;
    private asked = 0;
    taken: number[] = [];
    /** A pause asked for that has not started, and the one it is in. */
    pauseAt: string | null = null;
    resumeAt: string | null = null;
    private credit = 0;
    constructor(readonly id: string) {
      const page = this.page();
      const free = page.trialEnd ?? null;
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
        currentPeriodStart: clock.now,
        currentPeriodEnd: free ?? addPeriods(clock.now, page.interval, page.intervalCount),
        canceledAt: null,
        endedAt: null,
        endReason: null,
        observedAt: clock.now,
      };
    }
    page() {
      return gw.subscriptions.find((s) => s.subscriptionId === this.id) as unknown as {
        amount: number;
        interval: "week" | "month";
        intervalCount: number;
        trialEnd?: string;
        fees?: { amount: number }[];
      };
    }
    deliver(trigger: Trigger, invoice?: ProviderInvoice) {
      this.seen += 1;
      this.sub = {
        ...this.sub,
        observedAt: new Date(Date.parse(clock.now) + this.seen).toISOString(),
      };
      return payments.deliver(
        {
          kind: "subscription",
          provider: "fake",
          eventId: `fevt_${unique("s")}`,
          trigger,
          subscription: this.sub,
          ...(invoice ? { invoice } : {}),
          occurredAt: clock.now,
        },
        date,
      );
    }
    invoice(amount: number, billingReason: string, more: Partial<ProviderInvoice> = {}) {
      this.taken.push(amount);
      return {
        ref: `fin_${unique("i")}`,
        status: "paid",
        amountPaid: amount,
        amountDue: amount,
        currency: CURRENCY,
        paymentRef: amount ? `fpi_${unique("p")}` : null,
        periodStart: this.sub.currentPeriodStart ?? clock.now,
        periodEnd: this.sub.currentPeriodEnd ?? clock.now,
        billingReason,
        attemptCount: 1,
        nextAttemptAt: null,
        hostedUrl: null,
        ...more,
      } as ProviderInvoice;
    }
    async paid() {
      await this.deliver("checkout_completed");
      const { fees = [], amount, trialEnd } = this.page();
      const total = (trialEnd ? 0 : amount) + fees.reduce((sum, f) => sum + f.amount, 0);
      if (total) await this.deliver("invoice_paid", this.invoice(total, "subscription_create"));
      return this;
    }
    /** Every ask of the host's since the last look, done and told back. */
    async hear() {
      const asks = gw.changes.filter((c) => c.request.subscriptionId === this.id).slice(this.asked);
      this.asked += asks.length;
      for (const { method, request } of asks) {
        if (method === "cancelSubscription") {
          this.sub =
            request.when === "period_end"
              ? { ...this.sub, cancelAtPeriodEnd: true }
              : request.when === "at"
                ? { ...this.sub, cancelAt: String(request.at) }
                : { ...this.sub, status: "canceled", endedAt: clock.now, endReason: "requested" };
          await this.deliver(request.when === "now" ? "deleted" : "updated");
        }
        if (method === "resumeSubscription") {
          this.sub = { ...this.sub, cancelAtPeriodEnd: false, cancelAt: null };
          await this.deliver("updated");
        }
        if (method === "pauseSubscription") {
          this.resumeAt = String(request.until);
          if (request.from) this.pauseAt = String(request.from);
          else await this.pause();
        }
        if (method === "unpauseSubscription" && request.until) {
          this.resumeAt = String(request.until);
        } else if (method === "unpauseSubscription" && this.sub.status === "paused") {
          await this.resume();
        } else if (method === "unpauseSubscription") {
          this.pauseAt = null;
          this.resumeAt = null;
        }
      }
      return asks.map((a) => a.request);
    }
    /** The pause starts: what was paid for and not used is kept for the payment that ends it. */
    private async pause() {
      const { currentPeriodStart: from, currentPeriodEnd: to, amount } = this.sub;
      const left = Date.parse(to as string) - Date.parse(clock.now);
      this.credit = Math.round(
        (amount * left) / (Date.parse(to as string) - Date.parse(from as string)),
      );
      this.pauseAt = null;
      this.sub = { ...this.sub, status: "paused", currentPeriodEnd: clock.now };
      await this.deliver("paused");
    }
    /** A new period from now, less what was kept, with every charge that waits. */
    private async resume() {
      const credit = this.credit;
      this.credit = 0;
      this.resumeAt = null;
      const { interval, intervalCount } = this.sub;
      this.sub = {
        ...this.sub,
        status: "active",
        currentPeriodStart: clock.now,
        currentPeriodEnd: addPeriods(clock.now, interval as "month", intervalCount),
      };
      await this.deliver("resumed");
      await this.bill(Math.max(0, this.sub.amount - credit));
    }
    private async bill(price: number) {
      const charges = [...gw.charges].filter(
        ([ref, c]) => c.subscriptionRef === this.sub.ref && !gw.charged.has(ref),
      );
      for (const [ref] of charges) gw.charged.add(ref);
      await this.deliver(
        "invoice_paid",
        this.invoice(
          price + charges.reduce((sum, [, c]) => sum + c.amount, 0),
          "subscription_cycle",
          { charges: charges.map(([ref, c]) => ({ chargeId: c.chargeId, ref, amount: c.amount })) },
        ),
      );
    }
    /** On to `moment`, doing what is due on the way. A pause at a payment's moment goes first. */
    async runTo(moment: string) {
      for (;;) {
        await this.hear();
        const paused = this.sub.status === "paused";
        if (this.sub.status === "canceled") break;
        const next = paused ? this.resumeAt : this.sub.currentPeriodEnd;
        const first = !paused && this.pauseAt && (!next || this.pauseAt <= next);
        const at = first ? (this.pauseAt as string) : next;
        if (!at || at > moment) break;
        if (at > clock.now) clock.now = at;
        if (first) await this.pause();
        else if (paused) await this.resume();
        else if (!(await this.renew())) break;
      }
      clock.now = moment;
    }
    /** On to the next payment, or the end. False when it ended. */
    async renew(): Promise<boolean> {
      await this.hear();
      clock.now = this.sub.currentPeriodEnd as string;
      const { cancelAt } = this.sub;
      if (this.sub.cancelAtPeriodEnd || (cancelAt && cancelAt <= clock.now)) {
        this.sub = { ...this.sub, status: "canceled", endedAt: clock.now, endReason: "requested" };
        await this.deliver("deleted");
        return false;
      }
      const whole = addPeriods(clock.now, this.sub.interval as "month", this.sub.intervalCount);
      const end = cancelAt && cancelAt < whole ? cancelAt : whole;
      this.sub = {
        ...this.sub,
        status: "active",
        currentPeriodStart: clock.now,
        currentPeriodEnd: end,
      };
      await this.bill(partOf(this.sub.amount, clock.now, end, whole));
      return true;
    }
  };
}

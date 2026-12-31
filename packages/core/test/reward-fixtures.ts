// The gym of the rewards tests (stage 189): plans with prices, a pass, a yes or no to shout-outs, and
// a small payment provider that keeps each plan's schedule and what waits for its next invoice.
import type { ExtensionManifest } from "@composable-os/sdk";
import {
  addPeriods,
  type memoryEventSink,
  type PaymentsEvent,
  type ProviderInvoice,
  type ProviderSubscription,
} from "../src/index.ts";
import { clubManifest } from "./circle-fixtures.ts";
import { unique } from "./helpers.ts";
import { CURRENCY } from "./order-fixtures.ts";
import type { PaymentsDouble } from "./payments-double.ts";
import { planPricesFixture } from "./plan-prices-fixture.ts";

export type Events = ReturnType<typeof memoryEventSink>;

// biome-ignore lint/suspicious/noExplicitAny: a declaration changed part by part.
type Any = any;

export function rewardsGym(id: string): ExtensionManifest {
  const gym = planPricesFixture(id, { fees: true, who: true, leaving: true }) as Any;
  const { membership, pass, passtype } = gym.objects;
  const holds = (per: string, live: string[]) => ({
    holds: {
      person: "person",
      uses: "uses",
      per,
      from: "from",
      until: "until",
      live,
      emptyIsUnlimited: true,
      spendsOn: { object: "booking" },
    },
  });
  membership.allowance = holds("week", ["trialing", "active", "past_due"]);
  pass.fields.plan = { type: "relation", label: "Type", to: `${id}.passtype`, readOnly: true };
  pass.allowance = holds("total", ["active"]);
  passtype.sellable.grants.set.plan = "item";
  gym.objects.klass = {
    label: "Class",
    plural: "Classes",
    titleField: "name",
    fields: {
      name: { type: "text", label: "Name", required: true },
      startsAt: { type: "datetime", label: "Starts at" },
    },
  };
  gym.objects.booking = {
    label: "Booking",
    plural: "Bookings",
    titleField: "name",
    fields: {
      name: { type: "text", label: "Name" },
      klass: { type: "relation", label: "Class", to: `${id}.klass` },
      person: { type: "relation", label: "Person", to: "person" },
      holder: { type: "text", label: "Paid by" },
      state: {
        type: "select",
        label: "State",
        options: ["booked", "cancelled"].map((value) => ({ value, label: value })),
      },
    },
    states: {
      field: "state",
      initial: "booked",
      moves: [{ from: "booked", to: "cancelled", by: ["staff"], final: true }],
    },
    allowance: {
      spends: {
        person: "person",
        holder: "holder",
        spendIn: ["booked"],
        returnIn: ["cancelled"],
      },
    },
  };
  return gym;
}

/** Where people say yes or no to being named: the club of the circle tests, with shout-outs. */
export function shoutOutsClub(id: string): ExtensionManifest {
  const club = clubManifest(id) as Any;
  const { profile } = club.objects;
  profile.fields.inShoutOuts = { type: "boolean", label: "In shout-outs" };
  profile.customer.read.push("inShoutOuts");
  profile.circle.shows.shoutOuts = "inShoutOuts";
  return club;
}

/** One plan at the provider: its schedule, moved by free time, and the charges waiting for it. */
export class Schedule {
  sub: ProviderSubscription;
  private seen = 0;
  constructor(
    readonly id: string,
    readonly payments: PaymentsDouble,
    readonly clock: { now: string },
  ) {
    const { now } = clock;
    const page = payments.gw.subscriptions.find((s) => s.subscriptionId === id) as unknown as {
      amount: number;
      interval: "week";
      intervalCount: number;
    };
    this.sub = {
      provider: "fake",
      ref: `fsub_${id}`,
      customerRef: `fcus_${id}`,
      subscriptionId: id,
      status: "active",
      amount: page.amount,
      currency: CURRENCY,
      interval: page.interval,
      intervalCount: page.intervalCount,
      cancelAtPeriodEnd: false,
      cancelAt: null,
      trialEnd: null,
      currentPeriodStart: now,
      currentPeriodEnd: addPeriods(now, page.interval, page.intervalCount),
      canceledAt: null,
      endedAt: null,
      endReason: null,
      observedAt: now,
    };
  }
  deliver(trigger: string, invoice?: ProviderInvoice) {
    this.seen += 1;
    const observedAt = new Date(Date.parse(this.clock.now) + this.seen).toISOString();
    this.sub = { ...this.sub, observedAt };
    return this.payments.deliver(
      {
        kind: "subscription",
        provider: "fake",
        eventId: `fevt_${unique("s")}`,
        trigger,
        subscription: this.sub,
        ...(invoice ? { invoice } : {}),
        occurredAt: this.clock.now,
      } as PaymentsEvent,
      () => new Date(this.clock.now),
    );
  }
  invoice(amount: number, billingReason: string, more: Partial<ProviderInvoice> = {}) {
    return {
      ref: `fin_${unique("i")}`,
      status: "paid",
      amountPaid: amount,
      amountDue: amount,
      currency: CURRENCY,
      paymentRef: `fpi_${unique("p")}`,
      periodStart: this.sub.currentPeriodStart ?? this.clock.now,
      periodEnd: this.sub.currentPeriodEnd ?? this.clock.now,
      billingReason,
      attemptCount: 1,
      nextAttemptAt: null,
      hostedUrl: null,
      ...more,
    } as ProviderInvoice;
  }
  async paid() {
    await this.deliver("checkout_completed");
    await this.deliver("invoice_paid", this.invoice(this.sub.amount, "subscription_create"));
    return this;
  }
  /** The next payment is taken, on its day: the price, and what waited for it. */
  async renew() {
    this.clock.now = this.sub.currentPeriodEnd as string;
    this.sub = {
      ...this.sub,
      currentPeriodStart: this.clock.now,
      currentPeriodEnd: addPeriods(
        this.clock.now,
        this.sub.interval as "week",
        this.sub.intervalCount,
      ),
    };
    const { gw } = this.payments;
    const charges = [...gw.charges]
      .filter(([ref, c]) => c.subscriptionRef === this.sub.ref && !gw.charged.has(ref))
      .map(([ref, c]) => ({
        ref,
        chargeId: c.chargeId,
        // `off` is money off: the provider keeps it below zero.
        amount: (c as { off?: boolean }).off ? -c.amount : c.amount,
      }));
    for (const { ref } of charges) gw.charged.add(ref);
    const total = this.sub.amount + charges.reduce((sum, c) => sum + c.amount, 0);
    const invoice = this.invoice(total, "subscription_cycle", { charges });
    await this.deliver("invoice_paid", invoice);
    return invoice;
  }
  /** The provider has moved the next payment to where it was asked to. */
  async moved() {
    const asked = this.payments.gw.changes.filter(
      (c) => c.method === "changeSubscription" && c.request.subscriptionRef === this.sub.ref,
    );
    const to = asked.at(-1)?.request.startsAt as string;
    this.sub = { ...this.sub, currentPeriodEnd: to };
    await this.deliver("updated");
    return { to, asked: asked.length, request: asked.at(-1)?.request };
  }
  async end() {
    this.sub = {
      ...this.sub,
      status: "canceled",
      canceledAt: this.clock.now,
      endedAt: this.clock.now,
      endReason: "cancellation_requested",
    } as ProviderSubscription;
    await this.deliver("deleted");
  }
}

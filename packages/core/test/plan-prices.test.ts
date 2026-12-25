// Stage 151 (ADRs 2110 to 2113): a plan's prices, in the host, with a fixture extension shaped like
// the Memberships pack and a small provider that keeps a subscription's schedule as the real one
// does (`Schedule` below). The clock is each test's own: a year of periods runs in a moment.
//
// What is checked, by the spec's acceptance criteria:
//   1  $54 every 2 weeks for 12 months and $64 every 2 weeks with no contract, on one plan: six
//      periods each, one order a period, each keeping the price and contract it was sold with
//   2  $14 every 2 weeks for 7 weeks, then $50: 14, 14, 14, 7, 50, on the 50's own cycle, nothing
//      flagged, and all of it shown before paying
//   4  a plan paid once, upfront: one order, its period, ended by itself, ended by a full refund
//   5  one payment day for everybody: the first part by the day or in full, then the shared day
//   6  a price a member cannot see, another plan's, or one off sale cannot be bought by its id
//   7  another plan or price paid at another time starts when what is paid runs out
// Criterion 3 (today's monthly members, charged as before) is every other subscription test here,
// none of which declares prices, and `plan-prices-upgrade.test.ts`.

import { jsonColumn } from "@composable-os/db";
import { type ExtensionManifest, validateManifest } from "@composable-os/sdk";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  type ActingUser,
  addPeriods,
  memoryEventSink,
  type PaymentsEvent,
  type ProviderInvoice,
  type ProviderSubscription,
  runPlanPriceSweep,
} from "../src/index.ts";
import { rawSql } from "./database.ts";
import { extId, reconcile } from "./extension-helpers.ts";
import { context, createUser, db, unique } from "./helpers.ts";
import { type Buyer, CURRENCY, createBuyer, outside, refusal, run } from "./order-fixtures.ts";
import { paymentsDouble } from "./payments-double.ts";
import { planPricesFixture } from "./plan-prices-fixture.ts";

const GYM = extId("planprices");
const PLAN = `${GYM}.plan`;
const PRICE = `${GYM}.price`;
const MEMBERSHIP = `${GYM}.membership`;
const RETURN = "https://gym.example.com/account";
const DAY = 86_400_000;

let events: ReturnType<typeof memoryEventSink>;
const payments = paymentsDouble(() => events);
const { runtime, gw } = payments;
let admin: ActingUser;
let ana: Buyer;

/** The moment every call runs at, in this test. */
let now = "2027-02-01T00:00:00.000Z";
const clock = () => new Date(now);
const plusDays = (iso: string, days: number) =>
  new Date(Date.parse(iso) + days * DAY).toISOString();

const staff = () => context(admin, { integrations: runtime, events, clock });
const as = (buyer: Buyer) => outside(buyer.principal, { integrations: runtime, events, clock });
const visitor = () => outside({ kind: "public" }, { integrations: runtime, events, clock });

async function create(object: string, values: Record<string, unknown>): Promise<string> {
  return ((await run("record.create", { object, values }, context(admin))) as { id: string }).id;
}

const newPlan = (title: string, values: Record<string, unknown> = {}) =>
  create(PLAN, { title, status: "on_sale", uses: 3, ...values });

const newPrice = (plan: string, amount: number, values: Record<string, unknown> = {}) =>
  create(PRICE, {
    title: `${amount}`,
    plan,
    amount,
    unit: "week",
    count: 2,
    lengthUnit: "none",
    shown: "shown",
    ...values,
  });

/**
 * A provider's subscription: charges at each period's end what its price then is, and does what a
 * change asks as Stripe does (checked 2026-12-25): between prices paid alike, the new price from
 * the next charge; with `startsAt`, the period paid for ends there and the new price starts on it.
 */
class Schedule {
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
    };
    const free = page.trialDays ? plusDays(now, page.trialDays) : (page.trialEnd ?? null);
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
      currentPeriodStart: now,
      currentPeriodEnd:
        free ?? page.firstPart?.until ?? addPeriods(now, page.interval, page.intervalCount),
      canceledAt: null,
      endedAt: null,
      endReason: null,
      observedAt: now,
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
      observedAt: new Date(Date.parse(now) + this.seen).toISOString(),
    };
    return payments.deliver(
      {
        kind: "subscription",
        provider: "fake",
        eventId: `fevt_${unique("s")}`,
        trigger,
        subscription: this.sub,
        ...(invoice ? { invoice } : {}),
        occurredAt: now,
      },
      () => new Date(Date.parse(now) + this.seen),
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
      periodStart: this.sub.currentPeriodStart ?? now,
      periodEnd: this.sub.currentPeriodEnd ?? now,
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

  /** The host's minute step, at the test's time, and the provider doing what it asked. */
  async minute() {
    await runPlanPriceSweep(db, { integrations: runtime, events, clock });
    return this.asked();
  }

  /** The period ends: the next one starts and is charged at the price it is now. */
  async renew() {
    now = this.sub.currentPeriodEnd as string;
    const { interval, intervalCount } = this.sub;
    this.sub = {
      ...this.sub,
      status: "active",
      currentPeriodStart: now,
      currentPeriodEnd: addPeriods(now, interval as "week", intervalCount),
    };
    await this.deliver("updated");
    await this.deliver("invoice_paid", this.invoice(this.sub.amount, "subscription_cycle"));
  }

  /** `count` renewals, with the host's minute step just after each and just before the next. */
  async run(count: number) {
    for (let n = 0; n < count; n += 1) {
      now = plusDays(now, 1 / 1440);
      await this.minute();
      await this.renew();
    }
    now = plusDays(now, 1 / 1440);
    await this.minute();
  }
}

async function orders(subscriptionId: string) {
  return (
    await rawSql.all<{
      total: number;
      period_flag: string | null;
      period_start: string;
      period_end: string;
      state: string;
    }>(
      "SELECT total, period_flag, period_start, period_end, state FROM core_order WHERE subscription_id = ? ORDER BY period_start, created_at",
      subscriptionId,
    )
  ).map((o) => ({
    ...o,
    total: Number(o.total),
    period_start: new Date(o.period_start).toISOString(),
    period_end: new Date(o.period_end).toISOString(),
  }));
}

interface Shown {
  planId: string;
  amount: number;
  interval: string;
  intervalCount: number;
  priceId: string | null;
  committedUntil: string | null;
  movesAt: string | null;
  movesTo: { amount: number } | null;
  state: string;
  change: { kind: string; state: string; effectiveAt: string | null } | null;
}
const shown = (id: string) => run<Shown>("subscription.get", { id }, staff());

async function told(prefix: string): Promise<number> {
  const row = await rawSql.first<{ n: number }>(
    "SELECT count(*) AS n FROM core_notifications WHERE dedupe_key LIKE ?",
    `${prefix}%`,
  );
  return Number(row?.n ?? 0);
}

async function join(buyer: Buyer, plan: string, priceId?: string) {
  const started = await run<{
    subscriptionId: string;
    amount: number;
    today: number;
    interval: string;
    intervalCount: number;
    committedUntil: string | null;
  }>(
    "subscription.start",
    { plan: { object: PLAN, id: plan }, returnUrl: RETURN, ...(priceId ? { priceId } : {}) },
    as(buyer),
  );
  return { started, schedule: await new Schedule(started.subscriptionId).paid() };
}

interface Quote {
  today: number;
  amount: number;
  committedUntil: string | null;
  movesAt: string | null;
  endsAt: string | null;
  payments: { amount: number; from: string; every: unknown; times: number | null }[];
}
const quote = (plan: string, priceId: string, who = visitor(), once = false) =>
  run<Quote>("subscription.quote", { plan: { object: PLAN, id: plan }, priceId, once }, who);

const membershipsOf = (personId: string) =>
  run<{ items: { id: string; values: Record<string, unknown> }[] }>(
    "record.list",
    { object: MEMBERSHIP, filter: { field: "person", op: "eq", value: personId } },
    staff(),
  ).then((page) => page.items);

const settings = (values: Record<string, unknown>) =>
  run("extensionSettings.update", { extension: GYM, values }, context(admin));

beforeAll(async () => {
  admin = await createUser("admin");
  const m: ExtensionManifest = planPricesFixture(GYM);
  expect(validateManifest(m).issues).toEqual([]);
  await reconcile(m);
  const at = new Date().toISOString();
  await rawSql.run(
    "INSERT INTO core_extensions (id, source, status, version, commit_oid, manifest, user_id, installed_at, updated_at) VALUES (?, 'runtime', 'active', '1.0.0', 'c1', ?, ?, ?, ?)",
    GYM,
    jsonColumn(m),
    admin.id,
    at,
    at,
  );
  await run(
    "order.settings.update",
    { currency: CURRENCY, returnOrigins: ["https://gym.example.com"] },
    context(admin),
  );
  await payments.connect(admin.id);
});

beforeEach(async () => {
  events = memoryEventSink();
  now = "2027-02-01T00:00:00.000Z";
  ana = await createBuyer(admin, unique("ana"));
});

describe("several prices on one plan (criterion 1)", () => {
  it("charges a contract price and a no contract one every 2 weeks, one order a period", async () => {
    const plan = await newPlan("Unlimited");
    const year = await newPrice(plan, 54, { lengthUnit: "months", length: 12 });
    const open = await newPrice(plan, 64);
    const ben = await createBuyer(admin, unique("ben"));

    const a = await join(ana, plan, year);
    const b = await join(ben, plan, open);
    expect(a.started).toMatchObject({ amount: 5400, today: 5400, interval: "week" });
    expect(a.started.intervalCount).toBe(2);
    expect(a.started.committedUntil).toBe("2028-02-01T00:00:00.000Z");
    expect(b.started).toMatchObject({ amount: 6400, committedUntil: null });

    await a.schedule.run(5);
    now = "2027-02-01T00:00:00.000Z";
    await b.schedule.run(5);
    for (const [{ started }, total] of [
      [a, 5400],
      [b, 6400],
    ] as const) {
      const paid = await orders(started.subscriptionId);
      expect(paid.map((o) => [o.total, o.period_flag, o.state])).toEqual(
        Array.from({ length: 6 }, () => [total, null, "paid"]),
      );
      expect(paid.map((o) => o.period_start)).toEqual(
        [0, 14, 28, 42, 56, 70].map((d) => plusDays("2027-02-01T00:00:00.000Z", d)),
      );
    }
    expect(await shown(a.started.subscriptionId)).toMatchObject({
      amount: 5400,
      intervalCount: 2,
      priceId: year,
      committedUntil: "2028-02-01T00:00:00.000Z",
      movesAt: null,
      state: "active",
    });

    // The business raises the price and shortens the contract: nobody already on it is touched.
    await run(
      "record.update",
      { object: PRICE, id: year, values: { amount: 99, length: 6 } },
      context(admin),
    );
    await a.schedule.run(1);
    expect((await orders(a.started.subscriptionId)).at(-1)).toMatchObject({
      total: 5400,
      period_flag: null,
    });
    expect((await shown(a.started.subscriptionId)).committedUntil).toBe("2028-02-01T00:00:00.000Z");
  });

  it("asks which price when there are several, and takes the only one there is", async () => {
    const plan = await newPlan("Two prices");
    const one = await newPrice(plan, 20);
    expect((await join(ana, plan)).started.amount).toBe(2000);
    await newPrice(plan, 30);
    const refused = await refusal(
      run("subscription.start", { plan: { object: PLAN, id: plan }, returnUrl: RETURN }, as(ana)),
    );
    expect(refused).toMatchObject({ details: { rule: "choose_price" } });
    expect((refused.details as { prices: string[] }).prices).toContain(one);
  });

  it("reads three months back as three months, and flags a price that is not the one agreed", async () => {
    const plan = await newPlan("Quarterly");
    const quarter = await newPrice(plan, 150, { unit: "month", count: 3 });
    const { started, schedule } = await join(ana, plan, quarter);
    expect((await shown(started.subscriptionId)).intervalCount).toBe(3);
    await schedule.run(1);
    expect((await orders(started.subscriptionId)).map((o) => o.period_end)).toEqual([
      "2027-05-01T00:00:00.000Z",
      "2027-08-01T00:00:00.000Z",
    ]);
    // The same money, but every month: someone changed it at the provider.
    schedule.sub = { ...schedule.sub, intervalCount: 1 };
    await schedule.renew();
    expect((await orders(started.subscriptionId)).at(-1)?.period_flag).toBe("not_as_agreed");
    expect(await told(`subscription.terms_changed:fake:${started.subscriptionId}`)).toBe(1);
  });
});

describe("a price that moves to another (criterion 2)", () => {
  async function trialOffer() {
    const plan = await newPlan("Starter");
    const full = await newPrice(plan, 50);
    const intro = await newPrice(plan, 14, { lengthUnit: "weeks", length: 7, next: full });
    return { plan, full, intro };
  }

  it("charges 14, 14, 14, 7 for the last week, then 50 on its own cycle, with nothing flagged", async () => {
    const { plan, intro, full } = await trialOffer();
    // All of it is shown before anyone pays.
    expect(await quote(plan, intro)).toMatchObject({
      today: 1400,
      movesAt: "2027-03-22T00:00:00.000Z",
      payments: [
        { amount: 1400, from: "2027-02-01T00:00:00.000Z", times: 3 },
        { amount: 700, from: "2027-03-15T00:00:00.000Z", every: null, times: 1 },
        {
          amount: 5000,
          from: "2027-03-22T00:00:00.000Z",
          every: { interval: "week", count: 2 },
          times: null,
        },
      ],
    });
    const { started, schedule } = await join(ana, plan, intro);
    expect(await shown(started.subscriptionId)).toMatchObject({
      amount: 1400,
      movesAt: "2027-03-22T00:00:00.000Z",
      movesTo: { amount: 5000 },
    });
    await schedule.run(5);
    const paid = await orders(started.subscriptionId);
    expect(paid.map((o) => [o.total, o.period_start.slice(0, 10), o.period_flag])).toEqual([
      [1400, "2027-02-01", null],
      [1400, "2027-02-15", null],
      [1400, "2027-03-01", null],
      [700, "2027-03-15", null],
      [5000, "2027-03-22", null],
      [5000, "2027-04-05", null],
    ]);
    // The part pays for its week only.
    expect(paid[3]?.period_end).toBe("2027-03-22T00:00:00.000Z");
    expect(await shown(started.subscriptionId)).toMatchObject({
      amount: 5000,
      priceId: full,
      movesAt: null,
      movesTo: null,
      change: null,
    });
    expect(await told(`subscription.terms_changed:fake:${started.subscriptionId}`)).toBe(0);
    // Asked twice in all: the part, then the new price. Nothing more on later minutes.
    expect(
      gw.changes.filter((c) => c.request.subscriptionId === started.subscriptionId).length,
    ).toBe(2);
  });

  it("asks for the new price alone when the move falls on a period's end", async () => {
    const plan = await newPlan("Six weeks");
    const full = await newPrice(plan, 50);
    const intro = await newPrice(plan, 14, { lengthUnit: "weeks", length: 6, next: full });
    const { started, schedule } = await join(ana, plan, intro);
    await schedule.run(4);
    expect((await orders(started.subscriptionId)).map((o) => [o.total, o.period_flag])).toEqual([
      [1400, null],
      [1400, null],
      [1400, null],
      [5000, null],
      [5000, null],
    ]);
  });

  it("starts from nothing to pay, then charges the price that comes", async () => {
    const plan = await newPlan("Free month");
    const full = await newPrice(plan, 80, { unit: "month", count: 1 });
    const free = await newPrice(plan, 0, {
      unit: "month",
      count: 1,
      lengthUnit: "payments",
      length: 1,
      next: full,
    });
    const { started, schedule } = await join(ana, plan, free);
    expect(gw.subscriptions.at(-1)).toMatchObject({ amount: 0 });
    expect(started.today).toBe(0);
    await schedule.run(2);
    expect((await orders(started.subscriptionId)).filter((o) => o.total > 0)).toMatchObject([
      { total: 8000, period_flag: null },
      { total: 8000, period_flag: null },
    ]);
  });

  it("asks again an hour after a refusal, telling staff once, and keeps the old price until then", async () => {
    const plan = await newPlan("Refused");
    const full = await newPrice(plan, 50);
    const intro = await newPrice(plan, 14, { lengthUnit: "weeks", length: 2, next: full });
    const { started, schedule } = await join(ana, plan, intro);
    now = plusDays(now, 1);
    gw.nextChange = "refused";
    expect(await runPlanPriceSweep(db, { integrations: runtime, events, clock })).toMatchObject({
      asked: 0,
    });
    const tries = () =>
      gw.changes.filter((c) => c.request.subscriptionId === started.subscriptionId).length;
    expect(tries()).toBe(1);
    now = plusDays(now, 1 / 48);
    await runPlanPriceSweep(db, { integrations: runtime, events, clock });
    expect(tries()).toBe(1);
    now = plusDays(now, 1 / 24);
    gw.nextChange = "refused";
    await runPlanPriceSweep(db, { integrations: runtime, events, clock });
    now = plusDays(now, 1 / 12);
    await runPlanPriceSweep(db, { integrations: runtime, events, clock });
    expect(tries()).toBe(3);
    expect(await told(`subscription.move_refused:${started.subscriptionId}`)).toBe(1);
    expect((await shown(started.subscriptionId)).amount).toBe(1400);
    // The test's provider refused the first two: only the last ask is one it does.
    schedule.sub = { ...schedule.sub, amount: 5000 };
    await schedule.renew();
    expect((await orders(started.subscriptionId)).at(-1)).toMatchObject({
      total: 5000,
      period_flag: null,
    });
  });

  it("does nothing for a member who is leaving", async () => {
    const { plan, intro } = await trialOffer();
    const { started, schedule } = await join(ana, plan, intro);
    await schedule.run(2);
    schedule.sub = { ...schedule.sub, cancelAtPeriodEnd: true };
    await schedule.renew();
    now = plusDays(now, 1);
    expect(await schedule.minute()).toEqual([]);
    expect((await shown(started.subscriptionId)).amount).toBe(1400);
  });

  it("is a way in only: a member already on the plan cannot change to it", async () => {
    const { plan, intro, full } = await trialOffer();
    const { started } = await join(ana, plan, full);
    const refused = await refusal(
      run(
        "subscription.change",
        { id: started.subscriptionId, planId: plan, priceId: intro },
        as(ana),
      ),
    );
    expect(refused).toMatchObject({ details: { rule: "joining_price" } });
  });
});

describe("a plan paid once, upfront (criterion 4)", () => {
  async function upfront() {
    const plan = await newPlan("A year at once");
    const once = await newPrice(plan, 1200, {
      unit: "once",
      count: null,
      lengthUnit: "months",
      length: 12,
    });
    return { plan, once };
  }
  const buy = (buyer: Buyer, plan: string, priceId: string) =>
    run<{ id: string; total: number }>(
      "order.start",
      { lines: [{ object: PLAN, id: plan, quantity: 1, priceId }] },
      as(buyer),
    );

  it("is one order that gives the membership for its year, and ends by itself", async () => {
    const { plan, once } = await upfront();
    expect(await quote(plan, once, visitor(), true)).toMatchObject({
      today: 120_000,
      endsAt: "2028-02-01T00:00:00.000Z",
      payments: [{ amount: 120_000, every: null, times: 1 }],
    });
    const order = await buy(ana, plan, once);
    expect(order.total).toBe(120_000);
    await run("order.checkout", { id: order.id, returnUrl: RETURN }, as(ana));
    await payments.providerPays(order.id);
    const [membership] = await membershipsOf(ana.principal.personId);
    expect(membership?.values).toMatchObject({ status: "active", plan, uses: 3 });
    const row = await rawSql.first<{ period_start: string; period_end: string }>(
      "SELECT period_start, period_end FROM core_order WHERE id = ?",
      order.id,
    );
    const start = new Date(row?.period_start ?? "");
    const end = new Date(row?.period_end ?? "");
    expect(end.getUTCFullYear() - start.getUTCFullYear()).toBe(1);
    expect(end.getUTCMonth()).toBe(start.getUTCMonth());
    // The day before: nothing. The day after: over, with nobody asked and nothing charged.
    now = plusDays(end.toISOString(), -1);
    expect(await runPlanPriceSweep(db, { integrations: runtime, events, clock })).toEqual({
      asked: 0,
      ended: 0,
    });
    now = plusDays(end.toISOString(), 1);
    expect(await runPlanPriceSweep(db, { integrations: runtime, events, clock })).toEqual({
      asked: 0,
      ended: 1,
    });
    expect((await membershipsOf(ana.principal.personId))[0]?.values.status).toBe("ended");
  });

  it("ends however many belong to an extension that is not installed now", async () => {
    const { plan, once } = await upfront();
    const order = await buy(ana, plan, once);
    await run("order.checkout", { id: order.id, returnUrl: RETURN }, as(ana));
    await payments.providerPays(order.id);
    await rawSql.run(
      `INSERT INTO core_order_grant (object_type, record_id, order_id, line_id, code, created_at, ends_at)
       SELECT 'gone.membership', 'gone_' || n, order_id, line_id, NULL, created_at, created_at
       FROM core_order_grant, generate_series(1, 25) AS n WHERE order_id = ?`,
      order.id,
    );
    now = plusDays(now, 400);
    expect(await runPlanPriceSweep(db, { integrations: runtime, events, clock })).toEqual({
      asked: 0,
      ended: 1,
    });
    expect((await membershipsOf(ana.principal.personId))[0]?.values.status).toBe("ended");
    // Theirs are still there to end once it is back.
    expect(
      await rawSql.first(
        "SELECT count(*)::int AS n FROM core_order_grant WHERE object_type = 'gone.membership' AND ends_at IS NOT NULL",
      ),
    ).toEqual({ n: 25 });
  });

  it("ends at once when it is refunded in full", async () => {
    const { plan, once } = await upfront();
    const order = await buy(ana, plan, once);
    await run("order.checkout", { id: order.id, returnUrl: RETURN }, as(ana));
    await payments.providerPays(order.id);
    expect((await membershipsOf(ana.principal.personId))[0]?.values.status).toBe("active");
    const refunding = (await run(
      "order.refund",
      { id: order.id, amount: 120_000, reason: "Moving away" },
      staff(),
    )) as { pendingActionId?: string };
    await payments.providerRefunds(gw.action);
    expect(refunding).toBeTruthy();
    expect((await membershipsOf(ana.principal.personId))[0]?.values.status).toBe("ended");
  });

  it("is only for the ages the plan is for, as a price paid by the week is", async () => {
    const { plan, once } = await upfront();
    const weekly = await newPrice(plan, 30);
    await run(
      "record.update",
      { object: PLAN, id: plan, values: { agesFrom: 18 } },
      context(admin),
    );
    const personId = ana.principal.personId;
    const start = () =>
      run(
        "subscription.start",
        { plan: { object: PLAN, id: plan }, priceId: weekly, returnUrl: RETURN },
        as(ana),
      );
    for (const ask of [() => buy(ana, plan, once), start]) {
      expect(await refusal(ask())).toMatchObject({ details: { rule: "birth_date_needed" } });
    }
    await run("person.birthDate.set", { personId, birthDate: "2012-01-05" }, staff());
    for (const ask of [() => buy(ana, plan, once), start]) {
      expect(await refusal(ask())).toMatchObject({
        message: "You are 15. A year at once is for 18 and over.",
        details: { rule: "ages" },
      });
    }
    // Staff may let them past, for the rule they were shown and no other.
    const byStaff = (rules: string[]) =>
      run<{ total: number }>(
        "order.start",
        {
          email: ana.email,
          lines: [{ object: PLAN, id: plan, quantity: 1, priceId: once }],
          anyway: { rules },
        },
        staff(),
      );
    expect(await refusal(byStaff(["birth_date_needed"]))).toMatchObject({
      details: { rule: "ages" },
    });
    expect(await byStaff(["ages"])).toMatchObject({ total: 120_000 });
  });

  it("can be bought by someone on hold, as any plan can: a hold stops bookings, not paying", async () => {
    const { plan, once } = await upfront();
    const weekly = await newPrice(plan, 30);
    await run(
      "person.hold.start",
      {
        personId: ana.principal.personId,
        until: "2027-03-01",
        words: "See the desk first.",
        covers: "both",
      },
      staff(),
    );
    expect(await buy(ana, plan, once)).toMatchObject({ total: 120_000 });
    expect(await join(ana, plan, weekly)).toBeTruthy();
  });

  it("is never paid with credit", async () => {
    const { plan, once } = await upfront();
    await run(
      "credit.give",
      { personId: ana.principal.personId, amount: 5000, why: "Goodwill" },
      staff(),
    );
    const order = await buy(ana, plan, once);
    expect(await refusal(run("order.useCredit", { id: order.id }, staff()))).toMatchObject({
      details: { rule: "credit_not_here", reason: "plan" },
    });
    expect(
      await run("order.checkout", { id: order.id, returnUrl: RETURN, credit: true }, as(ana)),
    ).toMatchObject({ amount: 120_000, credit: 0 });
  });

  it("is not a subscription, nor a subscription's price an order", async () => {
    const { plan, once } = await upfront();
    const weekly = await newPrice(plan, 30);
    expect(
      await refusal(
        run(
          "subscription.start",
          { plan: { object: PLAN, id: plan }, priceId: once, returnUrl: RETURN },
          as(ana),
        ),
      ),
    ).toMatchObject({ details: { rule: "once_price" } });
    expect(await refusal(buy(ana, plan, weekly))).toMatchObject({
      details: { rule: "not_for_sale" },
    });
  });
});

describe("one payment day for everybody (criterion 5)", () => {
  const shared = { payDay: "shared", payWeekday: "4", payDate: 1 };

  it("charges the days until the shared weekday, then everyone on it", async () => {
    // Monday 1 February 2027; the day for everybody is Thursday.
    const plan = await newPlan("Thursdays", { ...shared, payFirst: "days" });
    const price = await newPrice(plan, 28);
    const said = await quote(plan, price);
    const { started, schedule } = await join(ana, plan, price);
    // Three days of fourteen: 28.00 x 3 / 14.
    expect(said.today).toBe(600);
    expect(started.today).toBe(600);
    expect(said.payments[1]?.from.slice(0, 10)).toBe("2027-02-04");
    await schedule.run(2);
    const paid = await orders(started.subscriptionId);
    expect(paid.map((o) => [o.total, o.period_start.slice(0, 10), o.period_flag])).toEqual([
      [600, "2027-02-01", null],
      [2800, "2027-02-04", null],
      [2800, "2027-02-18", null],
    ]);
  });

  it("is not paused before that day, when the provider would refuse it, and is after it", async () => {
    const plan = await newPlan("Paused later", { ...shared, payFirst: "days" });
    const { started, schedule } = await join(ana, plan, await newPrice(plan, 28));
    const pause = (from?: string) =>
      run(
        "subscription.pause",
        {
          id: started.subscriptionId,
          until: plusDays(now, 30),
          reason: "Injury",
          ...(from ? { from } : {}),
        },
        staff(),
      );
    const asked = gw.changes.length;
    for (const from of [undefined, plusDays(now, 7)]) {
      expect(await refusal(pause(from))).toMatchObject({
        message:
          "This can't be paused yet: its regular payments start on 4 Feb 2027. Pause it after that day's payment",
        details: { rule: "before_payment_day" },
      });
    }
    expect(gw.changes.length).toBe(asked);
    await schedule.run(1);
    expect(await pause()).toMatchObject({ asked: "sent" });
  });

  it("charges the first part in full when the business says so", async () => {
    const plan = await newPlan("Full first", { ...shared, payFirst: "full" });
    const price = await newPrice(plan, 80, { unit: "month", count: 1 });
    now = "2027-02-10T00:00:00.000Z";
    const { started, schedule } = await join(ana, plan, price);
    expect(started.today).toBe(8000);
    await schedule.run(1);
    expect((await orders(started.subscriptionId)).map((o) => [o.total, o.period_start])).toEqual([
      [8000, "2027-02-10T00:00:00.000Z"],
      [8000, "2027-03-01T12:00:00.000Z"],
    ]);
  });

  it("takes the business's day when the plan says nothing, and the plan's own over it", async () => {
    await settings(shared);
    const follows = await newPlan("Follows");
    const own = await newPlan("Own day", { payDay: "joined" });
    const a = await newPrice(follows, 28);
    const b = await newPrice(own, 28);
    expect((await quote(follows, a)).today).toBe(600);
    expect((await quote(own, b)).today).toBe(2800);
    await settings({ payDay: "joined" });
    expect((await quote(follows, a)).today).toBe(2800);
  });
});

describe("who may buy which price (criterion 6)", () => {
  const start = (plan: string, priceId: string, who: ReturnType<typeof as>) =>
    run<{ amount: number }>(
      "subscription.start",
      { plan: { object: PLAN, id: plan }, priceId, returnUrl: RETURN },
      who,
    );

  it("refuses a hidden price, another plan's and one off sale, all by one answer or a reason", async () => {
    const plan = await newPlan("Guarded");
    const other = await newPlan("Other");
    await newPrice(plan, 40);
    const hidden = await newPrice(plan, 5, { shown: "hidden" });
    const elsewhere = await newPrice(other, 6);
    const over = await newPrice(plan, 7, { saleTo: "2027-01-01" });
    for (const id of [hidden, elsewhere, "rec_nothing"]) {
      const refused = await refusal(start(plan, id, as(ana)));
      expect(refused).toMatchObject({
        message: "This price cannot be bought",
        details: { rule: "not_for_sale" },
      });
      expect(await refusal(quote(plan, id, as(ana)))).toMatchObject({
        details: { rule: "not_for_sale" },
      });
    }
    expect(await refusal(start(plan, over, as(ana)))).toMatchObject({
      details: { rule: "sale_window" },
    });
    // Staff sell the hidden one to a person.
    const sold = await run<{ amount: number }>(
      "subscription.start",
      {
        plan: { object: PLAN, id: plan },
        priceId: hidden,
        returnUrl: RETURN,
        email: ana.email,
      },
      staff(),
    );
    expect(sold.amount).toBe(500);
  });

  it("refuses every price of a plan not on sale", async () => {
    const draft = await newPlan("Not yet", { status: "draft" });
    const price = await newPrice(draft, 10);
    await refusal(start(draft, price, as(ana)));
    await refusal(quote(draft, price));
  });
});

describe("changing to another price (criterion 7)", () => {
  const change = (id: string, planId: string, priceId: string) =>
    run<{ kind: string; effectiveAt: string | null; asked: string }>(
      "subscription.change",
      { id, planId, priceId },
      as(ana),
    );

  it("starts a price paid at another time when what is paid runs out, dearer or not", async () => {
    const plan = await newPlan("Either way");
    const fortnight = await newPrice(plan, 40);
    const month = await newPrice(plan, 120, {
      unit: "month",
      count: 1,
      lengthUnit: "months",
      length: 6,
    });
    const { started, schedule } = await join(ana, plan, fortnight);
    now = plusDays(now, 3);
    const asked = await change(started.subscriptionId, plan, month);
    expect(asked).toMatchObject({ kind: "downgrade", effectiveAt: "2027-02-15T00:00:00.000Z" });
    expect(await schedule.asked()).toMatchObject([
      { amount: 12_000, interval: "month", startsAt: "2027-02-15T00:00:00.000Z" },
    ]);
    // Kept until then.
    expect(await shown(started.subscriptionId)).toMatchObject({
      amount: 4000,
      change: { kind: "downgrade", state: "waiting" },
    });
    await schedule.run(2);
    expect(
      (await orders(started.subscriptionId)).map((o) => [
        o.total,
        o.period_start.slice(0, 10),
        o.period_flag,
      ]),
    ).toEqual([
      [4000, "2027-02-01", null],
      [12_000, "2027-02-15", null],
      [12_000, "2027-03-15", null],
    ]);
    expect(await shown(started.subscriptionId)).toMatchObject({
      amount: 12_000,
      interval: "month",
      intervalCount: 1,
      priceId: month,
      committedUntil: "2027-08-15T00:00:00.000Z",
      change: null,
    });
  });

  it("charges the rest of the period now between two prices paid alike, as before", async () => {
    const plan = await newPlan("Cheaper");
    const better = await newPlan("Better", { uses: 5 });
    const a = await newPrice(plan, 40);
    const b = await newPrice(better, 60);
    const { started } = await join(ana, plan, a);
    expect(await change(started.subscriptionId, better, b)).toMatchObject({
      kind: "upgrade",
      effectiveAt: null,
    });
    expect(gw.changes.at(-1)?.request).toMatchObject({ when: "now", amount: 6000 });
  });

  it("puts back the price it left, on its own day, when staff withdraw the change", async () => {
    const plan = await newPlan("Undo");
    const fortnight = await newPrice(plan, 40);
    const month = await newPrice(plan, 90, { unit: "month", count: 1 });
    const { started, schedule } = await join(ana, plan, fortnight);
    await change(started.subscriptionId, plan, month);
    await schedule.asked();
    await run(
      "subscription.change.withdraw",
      { id: started.subscriptionId, reason: "Changed their mind" },
      staff(),
    );
    expect(await schedule.asked()).toMatchObject([
      { amount: 4000, interval: "week", intervalCount: 2, startsAt: "2027-02-15T00:00:00.000Z" },
    ]);
    await schedule.run(1);
    expect((await orders(started.subscriptionId)).at(-1)).toMatchObject({
      total: 4000,
      period_flag: null,
    });
    expect(await told(`subscription.terms_changed:fake:${started.subscriptionId}`)).toBe(0);
  });
});

describe("joining at a location (stage 168, ADR 2282)", () => {
  const MAIN = "loc_00000000000000000000000001";
  let harbour: string;
  let hidden: string;
  let plan: string;
  let usual: string;
  let once: string;

  beforeAll(async () => {
    const place = async (values: Record<string, unknown>) =>
      (await run<{ id: string }>("location.create", values, context(admin))).id;
    harbour = await place({ name: unique("Harbour Road") });
    hidden = await place({ name: unique("Not open yet"), public: false });
    plan = await newPlan("Anywhere");
    usual = await newPrice(plan, 60);
    once = await newPrice(plan, 600, { unit: "once", count: 1, lengthUnit: "months", length: 12 });
    await run(
      "location.values.set",
      { of: { object: PRICE, id: usual }, field: "amount", location: harbour, value: 40 },
      context(admin),
    );
  });

  const homeRow = async (buyer: Buyer) =>
    (
      await rawSql.first<{ location_id: string }>(
        "SELECT location_id FROM core_person_location WHERE person_id = ?",
        buyer.principal.personId,
      )
    )?.location_id ?? null;
  const moveOf = (id: string) =>
    rawSql.first<Record<string, unknown>>(
      "SELECT amount, moves_at, then_amount FROM core_subscription WHERE id = ?",
      id,
    );
  type Who = ReturnType<typeof as> | ReturnType<typeof staff>;
  const order = (location: string, who: Who = as(ana), extra = {}) =>
    run<{ id: string; total: number }>(
      "order.start",
      { lines: [{ object: PLAN, id: plan, quantity: 1, priceId: once }], location, ...extra },
      who,
    );
  const subscribe = (location: string, who: Who = as(ana), extra = {}) =>
    run<{ amount: number }>(
      "subscription.start",
      { plan: { object: PLAN, id: plan }, priceId: usual, returnUrl: RETURN, location, ...extra },
      who,
    );
  const refusedHome = { details: { rule: "home_location", home: MAIN } };

  it("somebody new joins at a location, at its price, and it is their home from then", async () => {
    expect((await subscribe(harbour)).amount).toBe(4000);
    expect(await homeRow(ana)).toBe(harbour);
    // From then it is moved as anybody moves it.
    expect(await refusal(subscribe(MAIN))).toMatchObject({
      details: { rule: "home_location", home: harbour },
    });
  });

  it("a member from before the second location keeps the main one, and their price", async () => {
    const { started } = await join(ana, plan, usual);
    await run("location.settings.set", { membersCanMove: false }, context(admin));
    try {
      expect(await refusal(order(harbour))).toMatchObject(refusedHome);
      expect(await refusal(subscribe(harbour))).toMatchObject(refusedHome);
      // Staff and an AI are told the same: `person.location.set` moves it, and an AI's waits there.
      const { email } = ana;
      expect(await refusal(order(harbour, staff(), { email }))).toMatchObject(refusedHome);
      for (const actor of ["assistant", "mcp"] as const) {
        const ai = context(admin, { integrations: runtime, events, clock, actor });
        expect(await refusal(order(harbour, ai, { email }))).toMatchObject(refusedHome);
        expect(await homeRow(ana)).toBeNull();
      }
      // Naming the home they have is no change, and nothing is written for it.
      await order(MAIN);
    } finally {
      await run("location.settings.set", { membersCanMove: true }, context(admin));
    }
    expect(await homeRow(ana)).toBeNull();
    expect(await moveOf(started.subscriptionId)).toMatchObject({
      amount: 6000,
      moves_at: null,
      then_amount: null,
    });
  });

  it("a child's location is their parent's to say", async () => {
    const child = await createBuyer(admin, unique("leo"));
    await run(
      "person.birthDate.set",
      { personId: child.principal.personId, birthDate: "2018-03-01" },
      context(admin),
    );
    expect(await refusal(order(harbour, as(child)))).toMatchObject(refusedHome);
    expect(await homeRow(child)).toBeNull();
    // The front desk says it for them, while they have nothing here.
    await order(harbour, staff(), { email: child.email });
    expect(await homeRow(child)).toBe(harbour);
  });

  it("a location the public is not shown is not there for a customer or a visitor", async () => {
    const none = { code: "invalid_input", message: "There is no such location" };
    const typed = { email: ana.email };
    expect(await refusal(order(hidden))).toMatchObject(none);
    expect(await refusal(subscribe(hidden))).toMatchObject(none);
    // Also for somebody known here, for whom nothing is written.
    expect(await refusal(subscribe(hidden, visitor(), typed))).toMatchObject(none);
    expect(
      await refusal(subscribe(hidden, visitor(), { email: "new@guests.example" })),
    ).toMatchObject(none);
    const quoted = { plan: { object: PLAN, id: plan }, priceId: usual, location: hidden };
    expect(await refusal(run("subscription.quote", quoted, visitor()))).toMatchObject(none);
    expect(await homeRow(ana)).toBeNull();
    // Staff can put someone there before it is shown, and it is their home like any other.
    await order(hidden, staff(), typed);
    expect(await homeRow(ana)).toBe(hidden);
    await order(hidden);
  });

  it("only whoever pays is told what moving would cost", async () => {
    const parent = await createBuyer(admin, unique("priya"));
    const { subscriptionId } = await run<{ subscriptionId: string }>(
      "subscription.start",
      {
        plan: { object: PLAN, id: plan },
        priceId: usual,
        returnUrl: RETURN,
        email: parent.email,
        holderPersonId: ana.principal.personId,
      },
      staff(),
    );
    await new Schedule(subscriptionId).paid();
    const own = await join(parent, plan, usual);

    const there = (who: Buyer) =>
      run<{ canChange: boolean; prices: Record<string, unknown>[] }>(
        "me.location.get",
        { to: harbour },
        as(who),
      );
    expect(await there(parent)).toMatchObject({
      canChange: true,
      prices: [{ subscriptionId: own.started.subscriptionId, was: 6000, amount: 4000 }],
    });
    expect(await there(ana)).toMatchObject({ canChange: false, prices: [] });
    const refused = await refusal(run("me.location.set", { location: harbour }, as(ana)));
    expect(refused).toMatchObject({ details: { rule: "home_paid_by_other" } });
    expect(JSON.stringify(refused)).not.toContain("4000");

    const agreed = [{ subscriptionId: own.started.subscriptionId, amount: 4000 }];
    await run("me.location.set", { location: harbour, prices: agreed }, as(parent));
    expect(await moveOf(own.started.subscriptionId)).toMatchObject({ then_amount: 4000 });
  });
});

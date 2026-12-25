// Stage 151, criterion 3 (ADR 2110): an extension whose plans had one monthly price starts keeping
// prices as records. Each plan becomes a plan with that one price, and a member already paying is
// charged exactly as before: the same money, every month, nothing asked of the provider.
import { beforeAll, describe, expect, it } from "vitest";
import {
  type ActingUser,
  memoryEventSink,
  type ProviderInvoice,
  type ProviderSubscription,
  runPlanPriceSweep,
} from "../src/index.ts";
import { rawSql } from "./database.ts";
import { extId, reconcile } from "./extension-helpers.ts";
import { context, createUser, db, unique } from "./helpers.ts";
import { type Buyer, CURRENCY, createBuyer, outside, run } from "./order-fixtures.ts";
import { paymentsDouble } from "./payments-double.ts";
import { planPricesFixture } from "./plan-prices-fixture.ts";

const GYM = extId("planupgrade");
const PLAN = `${GYM}.plan`;
const PRICE = `${GYM}.price`;
const RETURN = "https://gym.example.com/account";
const events = memoryEventSink();
const payments = paymentsDouble(() => events);
const { runtime, gw } = payments;
let admin: ActingUser;
let member: Buyer;
let plan: string;
let unpriced: string;
let subscriptionId: string;

const month = (n: number) => new Date(Date.UTC(2027, 1 + n, 1)).toISOString();

function read(n: number): ProviderSubscription {
  return {
    provider: "fake",
    ref: `fsub_${subscriptionId}`,
    customerRef: "fcus_1",
    subscriptionId,
    status: "active",
    amount: 8900,
    currency: CURRENCY,
    interval: "month",
    intervalCount: 1,
    cancelAtPeriodEnd: false,
    cancelAt: null,
    trialEnd: null,
    currentPeriodStart: month(n),
    currentPeriodEnd: month(n + 1),
    canceledAt: null,
    endedAt: null,
    endReason: null,
    observedAt: month(n),
  };
}

const invoice = (n: number): ProviderInvoice => ({
  ref: `fin_${unique("i")}`,
  status: "paid",
  amountPaid: 8900,
  amountDue: 8900,
  currency: CURRENCY,
  paymentRef: `fpi_${unique("p")}`,
  periodStart: month(n),
  periodEnd: month(n + 1),
  billingReason: n === 0 ? "subscription_create" : "subscription_cycle",
  attemptCount: 1,
  nextAttemptAt: null,
  hostedUrl: null,
});

const paidMonth = (n: number) =>
  payments.deliver(
    {
      kind: "subscription",
      provider: "fake",
      eventId: `fevt_${unique("s")}`,
      trigger: "invoice_paid",
      subscription: read(n),
      invoice: invoice(n),
      occurredAt: month(n),
    },
    () => new Date(month(n)),
  );

const row = () =>
  rawSql.first<Record<string, unknown>>(
    "SELECT * FROM core_subscription WHERE id = ?",
    subscriptionId,
  );
const prices = () =>
  run<{ items: { id: string; values: Record<string, unknown> }[] }>(
    "record.list",
    { object: PRICE },
    context(admin),
  ).then((page) => page.items);

beforeAll(async () => {
  admin = await createUser("admin");
  await reconcile(planPricesFixture(GYM, { prices: false }));
  await run(
    "order.settings.update",
    { currency: CURRENCY, returnOrigins: ["https://gym.example.com"] },
    context(admin),
  );
  await payments.connect(admin.id);
  const create = async (values: Record<string, unknown>) =>
    ((await run("record.create", { object: PLAN, values }, context(admin))) as { id: string }).id;
  plan = await create({ title: "Unlimited", price: 89, status: "on_sale" });
  unpriced = await create({ title: "Not priced", status: "draft" });
  member = await createBuyer(admin, "monthly");
  subscriptionId = (
    await run<{ subscriptionId: string }>(
      "subscription.start",
      { plan: { object: PLAN, id: plan }, returnUrl: RETURN },
      outside(member.principal, { integrations: runtime, events }),
    )
  ).subscriptionId;
  await paidMonth(0);
});

describe("a plan with one monthly price, upgraded to prices of its own", () => {
  it("gives each plan that one price, and changes nothing for its members", async () => {
    const before = await row();
    await reconcile(planPricesFixture(GYM));
    const made = await prices();
    expect(made.map((p) => p.values)).toEqual([
      expect.objectContaining({
        plan,
        amount: 89,
        unit: "month",
        count: 1,
        lengthUnit: "none",
        shown: "shown",
      }),
    ]);
    expect(made.some((p) => p.values.plan === unpriced)).toBe(false);
    expect(await row()).toEqual(before);

    // Two more months: one order each, the same money, nothing flagged, nothing asked.
    await paidMonth(1);
    await runPlanPriceSweep(db, { integrations: runtime, events, clock: () => new Date(month(1)) });
    await paidMonth(2);
    const orders = await rawSql.all<Record<string, unknown>>(
      "SELECT total, period_flag FROM core_order WHERE subscription_id = ? ORDER BY period_start",
      subscriptionId,
    );
    expect(orders.map((o) => [Number(o.total), o.period_flag])).toEqual([
      [8900, null],
      [8900, null],
      [8900, null],
    ]);
    expect(gw.changes).toEqual([]);
    const told = await rawSql.first<{ n: number }>(
      "SELECT count(*) AS n FROM core_notifications WHERE dedupe_key LIKE 'subscription.%'",
    );
    expect(Number(told?.n)).toBe(0);
  });

  it("sells the plan as before to someone new, at that price", async () => {
    const next = await createBuyer(admin, "next");
    expect(
      await run(
        "subscription.start",
        { plan: { object: PLAN, id: plan }, returnUrl: RETURN },
        outside(next.principal, { integrations: runtime, events }),
      ),
    ).toMatchObject({ amount: 8900, interval: "month", intervalCount: 1, committedUntil: null });
  });

  it("does it once: a price staff delete stays deleted", async () => {
    const [only] = await prices();
    await run("record.delete", { object: PRICE, id: only?.id }, context(admin));
    await reconcile(planPricesFixture(GYM));
    expect(await prices()).toEqual([]);
  });
});

// Stage 151: a plan with several prices, in the real host with real Postgres, the real payments
// gatekeeper and its fake provider, and the Memberships pack as shipped: staff save the plan in the
// plan editor's own tool, members read it and join, and the fake provider charges period by period.
// What each price comes to, who may buy it and the payment day are tested in
// packages/core/test/plan-prices.test.ts; here, that the two ends agree about them.

import {
  type ActingUser,
  type CustomerPrincipal,
  type ExtensionHost,
  type InvocationContext,
  type OutsideInvocationContext,
  paymentsTarget,
  refreshSchemaRegistry,
  runOwingDue,
  runPlanPriceSweep,
  stepPretendSubscription,
} from "@composable-os/core";
import { env } from "@composable-os/db/testing/env";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { integrationRuntime } from "../src/integrations/runtime.ts";
import Runner from "../src/runner.ts";
import { setPreset } from "./automation-fixture.ts";
import { rawSql } from "./database.ts";
import { executionContext } from "./execution-context.ts";
import { createAdmin, db, host, newCustomer, refusal, run, unique } from "./helpers.ts";
import { waitDelivered } from "./jobs.ts";
import { filesByName, packFiles } from "./pack-files.ts";

const files: Record<string, Record<string, string>> = {
  memberships: packFiles("memberships"),
  offers: packFiles("offers"),
  bookings: filesByName(
    import.meta.glob<string>("../../../packs/memberships/test/fixtures/bookings/*.ts", {
      query: "?raw",
      import: "default",
      eager: true,
    }),
  ),
};
const OURS = new Set(Object.keys(files));

const shippedHost: ExtensionHost = {
  ...host,
  shipped: async () => [
    ...(await host.shipped()).filter((s) => !OURS.has(s.id)),
    { id: "memberships", version: "0.1.0" },
    { id: "offers", version: "0.1.0" },
    { id: "bookings", version: "0.0.1" },
  ],
  commitShipped: (id) =>
    OURS.has(id)
      ? host.commit({
          id,
          files: files[id] as Record<string, string>,
          message: `Shipped ${id}`,
          author: { name: "Composable OS", email: "release@composableos.dev" },
        })
      : host.commitShipped(id),
};

const integrations = integrationRuntime(env);
const runner = new Runner(executionContext(), env as unknown as Env);
const RETURN = "https://gym.test/account";
const PLAN = "memberships.plan";
const DAY = 86_400_000;
const WAIT = { timeout: 20_000 };

let admin: ActingUser;
const staff = (): InvocationContext => ({
  actor: "human",
  user: admin,
  origin: { surface: "ui" },
  db,
  integrations,
  extensionHost: shippedHost,
});
const outside = (principal: OutsideInvocationContext["principal"]): OutsideInvocationContext => ({
  principal,
  db,
  integrations,
  extensionHost: shippedHost,
});
const guest = outside({ kind: "public" });

interface PlanShown {
  id: string;
  prices: { id: string; amount: number; next: { amount: number } | null }[];
}
/** A plan saved and put on sale as the plan editor does, and its prices' ids in order. */
async function savePlan(title: string, prices: Record<string, unknown>[]) {
  return run<{ planId: string; priceIds: string[] }>(
    "x.memberships.savePlan",
    { title: unique(title), status: "on_sale", prices },
    staff(),
  );
}

async function pay(url: string) {
  const paid = await runner.gatekeeperFetch(
    "payments",
    new Request(url, {
      method: "POST",
      body: new URLSearchParams({ outcome: "pay" }),
      redirect: "manual",
    }),
  );
  expect(paid.status).toBe(303);
}

const subscription = (id: string) =>
  rawSql.first<Record<string, unknown>>("SELECT * FROM core_subscription WHERE id = ?", id);

const orders = (id: string) =>
  rawSql.all<{ total: number; period_flag: string | null; period_start: string }>(
    "SELECT total, period_flag, period_start FROM core_order WHERE subscription_id = ? ORDER BY period_start, created_at",
    id,
  );

/** A member who joined `plan` at `price` and paid on the provider's page. */
async function join(label: string, plan: string, priceId: string) {
  const member = (await newCustomer(staff(), label)).principal;
  const started = await run<{ subscriptionId: string; url: string }>(
    "subscription.start",
    { plan: { object: PLAN, id: plan }, priceId, returnUrl: RETURN },
    outside(member),
  );
  await pay(started.url);
  await waitDelivered(
    async () => expect(await orders(started.subscriptionId)).toHaveLength(1),
    WAIT,
  );
  return { member, id: started.subscriptionId };
}

/** `count` periods end and the next is charged, with the host's minute step before each. */
async function renew(id: string, count: number) {
  for (let n = 0; n < count; n += 1) {
    const before = (await orders(id)).length;
    await runPlanPriceSweep(db, { integrations });
    const ref = (await subscription(id))?.provider_ref as string;
    expect(
      await stepPretendSubscription(integrations, await paymentsTarget(db.query), ref, "renew"),
    ).toBe(true);
    await waitDelivered(async () => expect(await orders(id)).toHaveLength(before + 1), WAIT);
  }
}

/** Days from the first period's start to each one's. */
const daysOf = (all: { period_start: string }[]) =>
  all.map((o) =>
    Math.round((Date.parse(o.period_start) - Date.parse(all[0]?.period_start ?? "")) / DAY),
  );

const holdings = async (member: CustomerPrincipal) =>
  (
    await run<{ holdings: { kind: string; until: string | null; live: boolean }[] }>(
      "x.memberships.mine",
      {},
      outside(member),
    )
  ).holdings;

beforeAll(async () => {
  admin = await createAdmin();
  await setPreset("balanced");
  await refreshSchemaRegistry(db.query);
  for (const id of ["bookings", "memberships", "offers"]) {
    await run("extension.install", { id, shipped: true }, staff());
  }
  await refreshSchemaRegistry(db.query);
  await run(
    "order.settings.update",
    { currency: "AUD", returnOrigins: ["https://gym.test"] },
    staff(),
  );
  await run("integration.setVendor", { vendor: "payments", enabled: true }, staff());
  const payments = await run<{ connection: { id: string } }>(
    "connection.create",
    { vendor: "payments", scope: "org" },
    staff(),
  );
  await run(
    "connection.bindResource",
    { id: payments.connection.id, url: "payments://merchant/fake" },
    staff(),
  );
});

afterAll(async () => {
  await setPreset("balanced");
});

describe("a plan with several prices, through the fake provider", () => {
  it("charges a 12 month price and a no contract one for six periods each, one order a period", async () => {
    const { planId, priceIds } = await savePlan("Full Gym ", [
      { amount: 64, unit: "week", count: 2 },
      { amount: 54, unit: "week", count: 2, lengthUnit: "months", length: 12 },
    ]);
    const [open, contract] = priceIds as [string, string];
    const shown = await run<{ plans: PlanShown[] }>("x.memberships.plans", {}, guest);
    expect(shown.plans.find((p) => p.id === planId)?.prices.map((p) => p.amount)).toEqual([64, 54]);

    for (const [label, priceId, total] of [
      ["open", open, 6400],
      ["contract", contract, 5400],
    ] as const) {
      const { member, id } = await join(label, planId, priceId);
      await renew(id, 5);
      const all = await orders(id);
      expect(all.map((o) => [o.total, o.period_flag])).toEqual(
        Array.from({ length: 6 }, () => [total, null]),
      );
      expect(daysOf(all)).toEqual([0, 14, 28, 42, 56, 70]);
      expect(await subscription(id)).toMatchObject({ interval: "week", interval_count: 2 });
      const contractEnds = (await subscription(id))?.committed_until;
      expect(Boolean(contractEnds)).toBe(priceId === contract);
      expect((await holdings(member))[0]).toMatchObject({ kind: "membership", live: true });
    }
  }, 120_000);

  it("charges $14 every 2 weeks for 7 weeks, the last week $7, then $50 from day 50, nothing flagged", async () => {
    const { planId, priceIds } = await savePlan("Six week start ", [
      { amount: 14, unit: "week", count: 2, lengthUnit: "weeks", length: 7, next: 1 },
      { amount: 50, unit: "week", count: 2 },
    ]);
    const quote = await run<{ payments: { amount: number }[] }>(
      "subscription.quote",
      { plan: { object: PLAN, id: planId }, priceId: priceIds[0] },
      guest,
    );
    expect(quote.payments.map((p) => p.amount)).toEqual([1400, 700, 5000]);
    const { id } = await join("starter", planId, priceIds[0] as string);
    await renew(id, 5);
    const all = await orders(id);
    expect(all.map((o) => [o.total, o.period_flag])).toEqual([
      [1400, null],
      [1400, null],
      [1400, null],
      [700, null],
      [5000, null],
      [5000, null],
    ]);
    // Day 50 is 49 days after the first.
    expect(daysOf(all)).toEqual([0, 14, 28, 42, 49, 63]);
    expect(await subscription(id)).toMatchObject({ price_id: priceIds[1], moves_at: null });
  }, 120_000);

  it("reads three months back as three months", async () => {
    const { planId, priceIds } = await savePlan("Quarterly ", [
      { amount: 210, unit: "month", count: 3 },
    ]);
    const { id } = await join("quarter", planId, priceIds[0] as string);
    await renew(id, 1);
    expect(await subscription(id)).toMatchObject({ interval: "month", interval_count: 3 });
    const all = await orders(id);
    expect(all.map((o) => [o.total, o.period_flag])).toEqual([
      [21_000, null],
      [21_000, null],
    ]);
    expect(daysOf(all)[1]).toBeGreaterThanOrEqual(89);
  }, 60_000);

  it("sells a year upfront as one order that gives the membership, with no subscription", async () => {
    const { planId, priceIds } = await savePlan("Year upfront ", [
      { amount: 1560, unit: "once", lengthUnit: "months", length: 12 },
    ]);
    const member = (await newCustomer(staff(), "upfront")).principal;
    const order = await run<{ id: string; total: number }>(
      "x.memberships.buyPlan",
      { planId, priceId: priceIds[0] },
      outside(member),
    );
    expect(order.total).toBe(156_000);
    const page = await run<{ url: string }>(
      "order.checkout",
      { id: order.id, returnUrl: RETURN },
      outside(member),
    );
    await pay(page.url);
    await waitDelivered(async () => expect(await holdings(member)).toHaveLength(1), WAIT);
    const [held] = await holdings(member);
    expect(held).toMatchObject({ kind: "membership", live: true });
    const days = (Date.parse(held?.until ?? "") - Date.now()) / DAY;
    expect(days).toBeGreaterThan(363);
    expect(days).toBeLessThan(367);
    const subscriptions = await rawSql.first<{ n: number }>(
      "SELECT count(*)::int AS n FROM core_subscription WHERE holder_person_id = ?",
      member.personId,
    );
    expect(subscriptions?.n).toBe(0);
  }, 60_000);

  // Stage 160: the pack's joining fees, an amount added by staff, and a payment that fails.
  it("takes $75 to join with the first $62, then $62, then an added $10 once", async () => {
    const { planId, priceIds } = await run<{ planId: string; priceIds: string[] }>(
      "x.memberships.savePlan",
      {
        title: unique("Joining "),
        status: "on_sale",
        prices: [
          { amount: 62, unit: "week", count: 2 },
          { amount: 50, unit: "week", count: 2, lengthUnit: "months", length: 12 },
        ],
        fees: [{ name: "Joining fee", amount: 75, price: 0 }],
      },
      staff(),
    );
    const quote = (priceId: string | undefined) =>
      run<{ today: number; fees: { title: string; amount: number }[] }>(
        "subscription.quote",
        { plan: { object: PLAN, id: planId }, priceId },
        guest,
      );
    expect(await quote(priceIds[0])).toMatchObject({ fees: [{ amount: 7500 }] });
    // The 12 month price has none.
    expect((await quote(priceIds[1])).fees).toEqual([]);

    const { member, id } = await join("fees", planId, priceIds[0] as string);
    expect((await orders(id))[0]).toMatchObject({ total: 13_700, period_flag: null });
    await renew(id, 1);
    expect((await orders(id))[1]).toMatchObject({ total: 6200, period_flag: null });

    const personId = (await subscription(id))?.payer_person_id as string;
    await run("charge.add", { personId, title: "Late cancel (Spin)", amount: 1000 }, staff());
    const next = async () =>
      (await run<{ next: { total: number }[] }>("owing.get", {}, outside(member))).next[0]?.total;
    expect(await next()).toBe(7200);
    await runOwingDue({ crm: db, integrations });
    await renew(id, 2);
    expect((await orders(id)).map((o) => [o.total, o.period_flag])).toEqual([
      [13_700, null],
      [6200, null],
      [7200, null],
      [6200, null],
    ]);
  }, 120_000);

  it("keeps a failed payment as owed until the card works", async () => {
    const { planId, priceIds } = await savePlan("Late ", [{ amount: 64, unit: "week", count: 2 }]);
    const { member, id } = await join("late", planId, priceIds[0] as string);
    const owed = async () =>
      (
        await run<{ owed: { amount: number; attempts: number }[] }>(
          "owing.get",
          {},
          outside(member),
        )
      ).owed;
    const step = async (what: "fail" | "recover") =>
      stepPretendSubscription(
        integrations,
        await paymentsTarget(db.query),
        (await subscription(id))?.provider_ref as string,
        what,
      );
    expect(await owed()).toEqual([]);
    await step("fail");
    await waitDelivered(
      async () => expect(await owed()).toMatchObject([{ amount: 6400, attempts: 1 }]),
      WAIT,
    );
    await step("recover");
    await waitDelivered(async () => expect(await owed()).toEqual([]), WAIT);
    expect((await orders(id)).map((o) => o.total)).toEqual([6400, 6400]);
  }, 120_000);
});

// Stage 170 (ADRs 2300 to 2303), through both packs' own tools and the fake provider.
describe("an offer on a plan, through the fake provider", () => {
  const offer = (values: Record<string, unknown>) =>
    run<{ id: string; state: string }>(
      "x.offers.saveOffer",
      { appliesTo: [PLAN], live: true, ...values },
      staff(),
    );
  const quote = (member: CustomerPrincipal, planId: string, priceId: string) =>
    run<{ today: number; payments: { amount: number }[]; offer: { title: string } | null }>(
      "subscription.quote",
      { plan: { object: PLAN, id: planId }, priceId },
      outside(member),
    );

  it("takes the better of two off the first two payments, then charges the usual one", async () => {
    const { planId, priceIds } = await savePlan("Unlimited ", [
      { amount: 50, unit: "week", count: 1 },
    ]);
    const priceId = priceIds[0] as string;
    const half = await offer({
      name: unique("Half price start "),
      kind: "percent",
      percent: 50,
      payments: 2,
      plans: [planId],
      whoCan: ["new"],
    });
    await offer({
      name: unique("A dollar off "),
      kind: "amount",
      amount: 1,
      payments: 3,
      plans: [planId],
    });

    const { member, id } = await join("offer", planId, priceId);
    await renew(id, 3);
    const all = await orders(id);
    expect(all.map((o) => [o.total, o.period_flag])).toEqual([
      [2500, null],
      [2500, null],
      [5000, null],
      [5000, null],
    ]);
    const used = await rawSql.all<{ source_id: string }>(
      "SELECT DISTINCT a.source_id FROM core_order_adjustment a JOIN core_order o ON o.id = a.order_id WHERE o.subscription_id = ?",
      id,
    );
    expect(used).toEqual([{ source_id: half.id }]);
    // No longer new: the offer for anyone is what is left for them.
    const again = await quote(member, planId, priceId);
    expect(again).toMatchObject({ today: 4900 });
  }, 120_000);

  it("refuses an intro plan to a past member, and to them under a second address", async () => {
    const { planId, priceIds } = await run<{ planId: string; priceIds: string[] }>(
      "x.memberships.savePlan",
      {
        title: unique("Intro "),
        status: "on_sale",
        whoCan: ["new"],
        prices: [{ amount: 30, unit: "week", count: 1 }],
      },
      staff(),
    );
    const priceId = priceIds[0] as string;
    const { member } = await join("intro", planId, priceId);
    const start = (who: CustomerPrincipal) =>
      run(
        "subscription.start",
        { plan: { object: PLAN, id: planId }, priceId, returnUrl: RETURN },
        outside(who),
      );
    expect(await refusal(start(member))).toMatchObject({ details: { rule: "who_can" } });

    const second = (await newCustomer(staff(), "second")).principal;
    const born = "1994-03-02";
    for (const who of [member, second]) {
      await rawSql.run(
        "UPDATE core_person SET name_key = ? WHERE id = ?",
        `same-${member.personId}`,
        who.personId,
      );
      await run("person.birthDate.set", { personId: who.personId, birthDate: born }, staff());
    }
    expect(await refusal(start(second))).toMatchObject({ details: { rule: "who_can" } });
  }, 120_000);
});

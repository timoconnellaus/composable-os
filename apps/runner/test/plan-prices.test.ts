// Stage 151: a plan with several prices, in the real host with real Postgres, the real payments
// gatekeeper and its fake provider, and the Memberships pack as shipped: staff save the plan in the
// plan editor's own tool, members read it and join, and the fake provider charges period by period.
// What each price comes to, who may buy it and the payment day are tested in
// packages/core/test/plan-prices.test.ts; here, that the two ends agree about them.

import {
  type CustomerPrincipal,
  paymentsTarget,
  runOwingDue,
  stepPretendSubscription,
} from "@composable-os/core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { setPreset } from "./automation-fixture.ts";
import { rawSql } from "./database.ts";
import { db, newCustomer, refusal, run, unique } from "./helpers.ts";
import { waitDelivered } from "./jobs.ts";
import {
  DAY,
  daysOf,
  guest,
  holdings,
  integrations,
  join,
  openBusiness,
  orders,
  outside,
  PLAN,
  type PlanShown,
  pay,
  RETURN,
  renew,
  savePlan,
  staff,
  subscription,
  WAIT,
} from "./plans-on-sale.ts";

beforeAll(() => openBusiness());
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

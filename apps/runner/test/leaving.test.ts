// Stage 161: leaving a plan, in the real host with the real payments gatekeeper and its fake
// provider, which runs the schedule and takes the money: what a member is shown before they cancel
// is what is then charged, and nothing after their last day. The stage's five "done when" cases, for
// a gym's plan and for a trades business's (the Memberships pack is both's). The dates and amounts
// themselves are tested in packages/core/test/leaving.test.ts.

import { runOwingDue, runPlanPriceSweep, sendSubscriptionMail } from "@composable-os/core";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { setPreset } from "./automation-fixture.ts";
import { rawSql } from "./database.ts";
import { db, run, unique } from "./helpers.ts";
import { waitDelivered } from "./jobs.ts";
import {
  clock,
  DAY,
  guest,
  integrations,
  join,
  openBusiness,
  orders,
  outside,
  PLAN,
  renew,
  setClock,
  staff,
  step,
  subscription,
  WAIT,
} from "./plans-on-sale.ts";

interface Leaving {
  terms: { notice: { unit: string; count: number } | null; reasons: string[] } | null;
  committedUntil: string | null;
  left: { payments: number; of: number | null } | null;
  options: {
    how: string;
    lastDay: string;
    endsAt: string;
    payments: { at: string; amount: number; part: boolean }[];
    fee: number;
    total: number;
  }[];
  leaving: { state: string; lastDay: string | null } | null;
}
type Member = Awaited<ReturnType<typeof join>>;

const leavingOf = async ({ member, id }: Member): Promise<Leaving> => {
  const { items } = await run<{ items: Leaving[] }>(
    "subscription.leaving",
    { ids: [id] },
    outside(member),
  );
  return items[0] as Leaving;
};
const totals = async (id: string) => (await orders(id)).map((o) => o.total);
const later = (iso: string, days: number) => new Date(Date.parse(iso) + days * DAY).toISOString();
const periodEnd = async (id: string) => (await subscription(id))?.current_period_end as string;

/** Cancels as the page does: the option shown, and the figures that were on it. */
async function cancel(who: Member, option: Leaving["options"][number] | undefined) {
  return run<{ state: string; lastDay: string; fee: number }>(
    "subscription.cancel",
    {
      id: who.id,
      how: option?.how,
      seen: { lastDay: option?.lastDay, total: option?.total },
    },
    outside(who.member),
  );
}

/** The day before each payment, the host's minute steps; then the payment is taken. */
async function payments(id: string, count: number) {
  for (let n = 0; n < count; n += 1) {
    setClock(later(await periodEnd(id), -1));
    await runPlanPriceSweep(db, { integrations, clock });
    await runOwingDue({ crm: db, integrations, clock });
    await renew(id, 1);
  }
}

/** The provider ends it when its last period runs out, and is then left for three more. */
async function overAndQuiet(id: string) {
  const before = await totals(id);
  await step(id, "renew");
  await waitDelivered(async () => expect((await subscription(id))?.state).toBe("ended"), WAIT);
  for (let n = 0; n < 3; n += 1) {
    await step(id, "renew");
    await runPlanPriceSweep(db, { integrations, clock });
  }
  expect(await totals(id)).toEqual(before);
}

beforeAll(async () => {
  await openBusiness();
  await run(
    "extensionSettings.update",
    { extension: "memberships", values: { leavingOn: true } },
    staff(),
  );
});
afterEach(() => setClock(null));
afterAll(async () => {
  await setPreset("balanced");
});

describe.each([
  { business: "a gym", title: "Full Gym ", reasons: ["Injury or illness", "Moving away"] },
  { business: "a trades business", title: "Yearly care ", reasons: ["Sold the house"] },
])("leaving a plan at $business", ({ title, reasons }) => {
  /** $59 a month for 12 months, with two more payments and $200 to leave inside them. */
  const onSale = (extra: Record<string, unknown> = {}, price: Record<string, unknown> = {}) =>
    run<{ planId: string; priceIds: string[] }>(
      "x.memberships.savePlan",
      {
        title: unique(title),
        status: "on_sale",
        prices: [
          {
            amount: 59,
            unit: "month",
            count: 1,
            lengthUnit: "months",
            length: 12,
            contract: true,
            ...price,
          },
          ...(price.next ? [{ amount: 65, unit: "month", count: 1 }] : []),
        ],
        noticeCount: 2,
        noticeUnit: "payments",
        leaveEarly: "amount",
        leaveAmount: 200,
        leaveReasons: reasons,
        ...extra,
      },
      staff(),
    );

  it("five months into twelve: shows two payments, $200 and the day, and takes exactly that", async () => {
    const { planId, priceIds } = await onSale();
    const who = await join("five", planId, priceIds[0] as string);
    await renew(who.id, 4);
    const paid = await totals(who.id);
    expect(paid).toEqual([5900, 5900, 5900, 5900, 5900]);
    const next = await periodEnd(who.id);
    // The day before the sixth payment: the clock follows the pretend provider's.
    setClock(later(next, -1));
    const shown = await leavingOf(who);
    expect(shown.terms).toMatchObject({ notice: { unit: "payments", count: 2 }, reasons });
    const [option] = shown.options;
    expect(option?.payments.map((p) => p.amount)).toEqual([5900, 5900]);
    expect(option?.payments[0]?.at).toBe(next);
    expect(option).toMatchObject({ how: "notice", fee: 20_000, total: 31_800 });
    expect(await cancel(who, option)).toMatchObject({
      state: "leaving",
      lastDay: option?.lastDay,
      fee: 20_000,
    });
    await payments(who.id, 2);
    const taken = (await totals(who.id)).slice(paid.length);
    expect(taken.reduce((sum, total) => sum + total, 0)).toBe(option?.total);
    expect(taken).toHaveLength(2);
    expect(await periodEnd(who.id)).toBe(option?.endsAt);
    await overAndQuiet(who.id);
  }, 120_000);

  it("notice the day before a payment: they are told it is taken, and it is", async () => {
    const { planId, priceIds } = await onSale(
      { noticeCount: 2, noticeUnit: "weeks", leaveEarly: null, leaveReasons: [] },
      { lengthUnit: "none", length: null, contract: false },
    );
    const who = await join("day-before", planId, priceIds[0] as string);
    const next = await periodEnd(who.id);
    setClock(later(next, -1));
    const [option] = (await leavingOf(who)).options;
    // Only the days up to the last one.
    expect(option?.payments).toHaveLength(1);
    expect(option?.payments[0]).toMatchObject({ at: next, part: true });
    expect(option?.payments[0]?.amount).toBeLessThan(5900);
    expect(option?.fee).toBe(0);
    await cancel(who, option);
    await renew(who.id, 1);
    expect(await totals(who.id)).toEqual([5900, option?.total]);
    await overAndQuiet(who.id);
  }, 120_000);

  it("editing the plan afterwards changes nothing for the people on it", async () => {
    const { planId, priceIds } = await onSale();
    const who = await join("frozen", planId, priceIds[0] as string);
    const before = await leavingOf(who);
    await run(
      "x.memberships.savePlan",
      {
        planId,
        title: unique(title),
        status: "on_sale",
        prices: [
          {
            id: priceIds[0],
            amount: 59,
            unit: "month",
            count: 1,
            lengthUnit: "months",
            length: 6,
            contract: true,
          },
        ],
        noticeCount: 3,
        noticeUnit: "months",
        leaveEarly: "share",
        leaveShare: 100,
        leaveReasons: [],
      },
      staff(),
    );
    const after = await leavingOf(who);
    expect(after.terms).toEqual(before.terms);
    expect(after.committedUntil).toBe(before.committedUntil);
    expect(after.options.map((o) => [o.payments.length, o.fee, o.total])).toEqual(
      before.options.map((o) => [o.payments.length, o.fee, o.total]),
    );
    // Somebody joining now reads the new terms.
    const quote = await run<{ leaving: { notice: unknown } }>(
      "subscription.quote",
      { plan: { object: PLAN, id: planId }, priceId: priceIds[0] },
      guest,
    );
    expect(quote.leaving.notice).toEqual({ unit: "months", count: 3 });
  }, 60_000);

  it("a $59 contract that moves to $65 says so 30 days before, then charges $65", async () => {
    const { planId, priceIds } = await onSale({}, { next: 1 });
    const who = await join("moves", planId, priceIds[0] as string);
    await renew(who.id, 11);
    const moves = (await subscription(who.id))?.moves_at as string;
    const told = () =>
      rawSql.all<{ what: string }>(
        "SELECT what FROM core_subscription_mail WHERE subscription_id = ? AND what = 'contract_ends'",
        who.id,
      );
    setClock(later(moves, -32));
    await runPlanPriceSweep(db, { integrations, clock });
    await sendSubscriptionMail({ db: db.query, integrations, clock });
    expect(await told()).toEqual([]);
    setClock(later(moves, -29));
    await runPlanPriceSweep(db, { integrations, clock });
    await sendSubscriptionMail({ db: db.query, integrations, clock });
    expect(await told()).toHaveLength(1);
    await renew(who.id, 2);
    expect((await totals(who.id)).slice(-3)).toEqual([5900, 6500, 6500]);
  }, 120_000);
});

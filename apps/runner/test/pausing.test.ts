// Stage 162: a member pauses their plan, in the real host with the real payments gatekeeper and its
// fake provider, which holds the pause and takes the money: what they are shown before they pause is
// what is then taken, once, and coming back early charges from that day. For a gym's plan and for a
// trades business's (the Memberships pack is both's). A gym's classes inside a pause are in
// pausing-bookings.test.ts; the rules, day by day, in packages/core/test/pausing.test.ts and
// pause-terms.test.ts.

import { runOwingDue, runPlanPriceSweep, type SubscriptionPausing } from "@composable-os/core";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { setPreset } from "./automation-fixture.ts";
import { db, run, unique } from "./helpers.ts";
import { waitDelivered } from "./jobs.ts";
import {
  clock,
  DAY,
  integrations,
  join,
  openBusiness,
  orders,
  outside,
  setClock,
  staff,
  step,
  subscription,
  WAIT,
} from "./plans-on-sale.ts";

type Member = Awaited<ReturnType<typeof join>>;
const TODAY = () => new Date().toISOString().slice(0, 10);
const plus = (day: string, days: number) =>
  new Date(Date.parse(day) + days * DAY).toISOString().slice(0, 10);

const read = async ({ member, id }: Member, ask: Record<string, unknown> = {}) => {
  const { items } = await run<{ items: SubscriptionPausing[] }>(
    "subscription.pausing",
    { ids: [id], ...ask },
    outside(member),
  );
  const [item] = items;
  if (!item) throw new Error("no pausing");
  return item;
};
const totals = async (id: string) => (await orders(id)).map((o) => o.total);
const stateOf = async (id: string) => (await subscription(id))?.state;
const minute = async () => {
  await runPlanPriceSweep(db, { integrations, clock });
  await runOwingDue({ crm: db, integrations, clock });
};
const reach = (id: string, state: string) =>
  waitDelivered(async () => expect(await stateOf(id)).toBe(state), WAIT);

/** Pauses as the page does: the length chosen, and the figures that were on it. */
async function pause(who: Member, chosen: NonNullable<SubscriptionPausing["chosen"]>) {
  return run<{ asked: string }>(
    "subscription.pause",
    {
      id: who.id,
      backOn: chosen.backOn,
      seen: {
        backOn: chosen.backOn,
        fee: chosen.fee,
        nextPayment: chosen.nextPayment.amount,
      },
    },
    outside(who.member),
  );
}

beforeAll(async () => {
  await openBusiness();
});
afterEach(() => setClock(null));
afterAll(async () => {
  await setPreset("balanced");
});

describe.each([
  { business: "a gym", title: "Full Gym " },
  { business: "a trades business", title: "Yearly care " },
])("pausing a plan at $business", ({ title }) => {
  /** $59 a month on a year's contract, paused by the member for $5 a week, 1 to 8 weeks. */
  const onSale = (pausing: Record<string, unknown> = {}) =>
    run<{ planId: string; priceIds: string[] }>(
      "x.memberships.savePlan",
      {
        title: unique(title),
        status: "on_sale",
        prices: [
          { amount: 59, unit: "month", count: 1, lengthUnit: "months", length: 12, contract: true },
        ],
        pausing: { who: "members", most: 8, fee: "week", feeAmount: 5, adds: true, ...pausing },
      },
      staff(),
    );

  it("takes what was shown on the day they are back, once, and the contract is that much longer", async () => {
    const { planId, priceIds } = await onSale();
    const who = await join("pause", planId, priceIds[0] as string);
    const ends = (await subscription(who.id))?.committed_until as string;
    const back = plus(TODAY(), 21);
    const { chosen } = await read(who, { backOn: back });
    if (!chosen) throw new Error("nothing chosen");
    expect(chosen).toMatchObject({ refusals: [], fee: 1500, feeAt: [], backOn: back });
    expect(chosen.nextPayment.fee).toBe(1500);
    expect(await pause(who, chosen)).toMatchObject({ asked: "sent" });
    await reach(who.id, "paused");
    const until = (await subscription(who.id))?.committed_until as string;
    expect(Math.round((Date.parse(until) - Date.parse(ends)) / DAY)).toBe(21);
    // The day before they are back, the fee goes on the payment it was shown on.
    setClock(new Date(Date.parse(chosen.until) - DAY).toISOString());
    await minute();
    await minute();
    await step(who.id, "pause_ends");
    await reach(who.id, "active");
    await waitDelivered(async () => expect(await totals(who.id)).toHaveLength(2), WAIT);
    const [, taken] = await totals(who.id);
    // The provider credits the unused days by the second, so a few cents either way.
    expect(Math.abs((taken ?? 0) - chosen.nextPayment.amount)).toBeLessThan(100);
    await minute();
    expect(await totals(who.id)).toHaveLength(2);
  }, 120_000);

  it("back early is charged from that day, once, and the new payment is shown first", async () => {
    const { planId, priceIds } = await onSale();
    const who = await join("early", planId, priceIds[0] as string);
    const { chosen } = await read(who, { backOn: plus(TODAY(), 28) });
    if (!chosen) throw new Error("nothing chosen");
    await pause(who, chosen);
    await reach(who.id, "paused");
    setClock(new Date(Date.now() + 3 * DAY).toISOString());
    const today = (await read(who)).pause?.endNow;
    if (!today) throw new Error("no figures for today");
    // Three days in: one week of the four.
    expect(today.fee).toBe(500);
    expect(today.nextPayment.amount).toBeLessThan(chosen.nextPayment.amount);
    await run(
      "subscription.unpause",
      { id: who.id, seen: { fee: today.fee, nextPayment: today.nextPayment.amount } },
      outside(who.member),
    );
    await reach(who.id, "active");
    await waitDelivered(async () => expect(await totals(who.id)).toHaveLength(2), WAIT);
    const [, taken] = await totals(who.id);
    expect(Math.abs((taken ?? 0) - today.nextPayment.amount)).toBeLessThan(100);
    await minute();
    expect(await totals(who.id)).toHaveLength(2);
  }, 120_000);

  it("holds the plan's rules for the member and the desk, and staff go past one with why", async () => {
    const { planId, priceIds } = await onSale({ max: 2 });
    const who = await join("rules", planId, priceIds[0] as string);
    const back = plus(TODAY(), 28);
    const asked = { id: who.id, backOn: back };
    await expect(run("subscription.pause", asked, outside(who.member))).rejects.toMatchObject({
      details: { rule: "pause_length" },
    });
    await expect(
      run("subscription.pause", { ...asked, reason: "Working away" }, staff()),
    ).rejects.toMatchObject({ details: { rule: "pause_length" } });
    await run(
      "subscription.pause",
      {
        ...asked,
        reason: "Working away",
        anyway: { rules: ["pause_length"], reason: "Working away" },
      },
      staff(),
    );
    await reach(who.id, "paused");
  }, 60_000);
});

import { expect } from "vitest";
import type { Actor } from "../index.ts";
import { create, type Journey } from "./journey.ts";

/**
 * A pass is put on sale, given to a customer, and theirs to see. A plan is put on sale at two prices
 * and one only staff sell; the customer reads the two, and the business has all three to manage. The
 * first price has a joining fee, which the customer is told with what they pay today. With leaving
 * switched on, a yearly contract says its notice and what leaving early costs before they join.
 */
export const memberships: Journey = async (host) => {
  const passType = await create(host.admin, "memberships.passtype", {
    title: "Five visits",
    price: 100,
    uses: 5,
    validDays: 60,
    status: "on_sale",
  });
  const customer = await host.customer("holder");
  const given = await host.staff.call<{ passId: string }>("x.memberships.givePass", {
    personId: customer.personId,
    passTypeId: passType.id,
    reason: "Paid at the desk",
  });
  expect(JSON.stringify(await customer.call("x.memberships.mine"))).toContain(given.passId);

  const saved = await host.admin.call<{ planId: string; priceIds: string[] }>(
    "x.memberships.savePlan",
    {
      title: "Every week",
      status: "on_sale",
      prices: [
        { amount: 64, unit: "week", count: 2 },
        { amount: 500, unit: "once", lengthUnit: "months", length: 12 },
        { amount: 40, unit: "month", shown: false },
      ],
      fees: [{ name: "Joining fee", amount: 75, price: 0 }],
    },
  );
  const amounts = async (who: Actor, tool: string) =>
    (await who.call<{ plans: { id: string; prices: { amount: number }[] }[] }>(tool)).plans
      .find((plan) => plan.id === saved.planId)
      ?.prices.map((price) => price.amount);
  expect(await amounts(customer, "x.memberships.plans")).toEqual([64, 500]);
  expect(await amounts(host.admin, "x.memberships.staffPlans")).toEqual([64, 500, 40]);
  await host.admin.call("order.settings.update", { currency: "AUD" });
  const today = async (priceId: string | undefined) => {
    const quote = await customer.call<{ today: number; fees: { name: string }[] }>(
      "subscription.quote",
      { plan: { object: "memberships.plan", id: saved.planId }, priceId },
    );
    return [quote.today, quote.fees.map((fee) => fee.name)];
  };
  expect(await today(saved.priceIds[0])).toEqual([13_900, ["Joining fee"]]);

  await host.admin.call("extensionSettings.update", {
    extension: "memberships",
    values: { leavingOn: true },
  });
  const yearly = await host.admin.call<{ planId: string; priceIds: string[] }>(
    "x.memberships.savePlan",
    {
      title: "A year at a time",
      status: "on_sale",
      prices: [{ amount: 59, unit: "month", lengthUnit: "months", length: 12, contract: true }],
      noticeCount: 4,
      noticeUnit: "weeks",
      leaveEarly: "amount",
      leaveAmount: 200,
      leaveReasons: ["Moving away"],
    },
  );
  const terms = await customer.call<{ leaving: unknown; committedUntil: string | null }>(
    "subscription.quote",
    { plan: { object: "memberships.plan", id: yearly.planId }, priceId: yearly.priceIds[0] },
  );
  expect(terms.committedUntil).not.toBeNull();
  expect(terms.leaving).toMatchObject({
    notice: { unit: "weeks", count: 4 },
    early: { how: "amount", amount: 20_000 },
    reasons: ["Moving away"],
  });
  expect(await host.staff.call("subscription.leavingRequests")).toEqual({ items: [] });
};

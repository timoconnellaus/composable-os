import { expect } from "vitest";
import type { Actor } from "../index.ts";
import { create, type Journey } from "./journey.ts";

/**
 * A pass is put on sale, given to a customer, and theirs to see. A plan is put on sale at two prices
 * and one only staff sell; the customer reads the two, and the business has all three to manage.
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
    },
  );
  const amounts = async (who: Actor, tool: string) =>
    (await who.call<{ plans: { id: string; prices: { amount: number }[] }[] }>(tool)).plans
      .find((plan) => plan.id === saved.planId)
      ?.prices.map((price) => price.amount);
  expect(await amounts(customer, "x.memberships.plans")).toEqual([64, 500]);
  expect(await amounts(host.admin, "x.memberships.staffPlans")).toEqual([64, 500, 40]);
};

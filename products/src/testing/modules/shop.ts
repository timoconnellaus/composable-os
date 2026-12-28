import { expect } from "vitest";
import { create, type Journey, person } from "./journey.ts";

/**
 * Something goes on the shelf, is counted, and one is written off. Then something people bring back is
 * lent to one of them for a few days, is on the list of what is out, and comes back.
 */
export const shop: Journey = async ({ admin }) => {
  const item = await create(admin, "shop.item", { name: "Work gloves", whereSold: "both" });
  await admin.call("record.publish", { object: "shop.item", id: item.id });
  const variant = await create(admin, "shop.variant", {
    item: item.id,
    name: "Work gloves, large",
    price: 25,
  });
  const stock = { object: "shop.variant", id: variant.id };
  await admin.call("stock.opening", { ...stock, quantity: 5 });
  await admin.call("stock.adjust", { ...stock, quantity: -1, reason: "Damaged" });
  expect(await admin.call("stock.get", stock)).toMatchObject({ onHand: 4 });
  expect(JSON.stringify(await admin.call("x.shop.stockLevels"))).toContain(variant.id);

  const { hire } = await admin.call<{ hire: { id: string } }>("x.shop.saveHire", {
    name: "Drying fan",
    kind: "gear",
    length: 3,
    lengthUnit: "days",
    price: null,
    weekPrice: null,
    monthPrice: null,
    memberPrice: null,
    notBack: 80,
    open: false,
    units: [{ name: "Drying fan 1" }],
  });
  const personId = await person(admin, "Linden");
  const { loan } = await admin.call<{ loan: { id: string } }>("x.shop.lendOne", {
    hire: hire.id,
    personId,
  });
  expect(JSON.stringify(await admin.call("x.shop.whatsOut"))).toContain("Drying fan 1");
  await admin.call("x.shop.giveBack", { loanId: loan.id });
  expect(JSON.stringify(await admin.call("x.shop.whatsOut"))).not.toContain(loan.id);
};

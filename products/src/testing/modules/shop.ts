import { expect } from "vitest";
import { create, type Journey } from "./journey.ts";

/** Something goes on the shelf, is counted, and one is written off. */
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
};

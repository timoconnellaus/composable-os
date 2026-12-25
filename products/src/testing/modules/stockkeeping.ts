import { expect } from "vitest";
import { create, type Journey } from "./journey.ts";

/** Parts are counted in at the warehouse, some are sent to a van, and one is sold in the shop too. */
export const stockkeeping: Journey = async ({ admin }) => {
  const from = await create(admin, "stockkeeping.place", { name: "Depot", kind: "warehouse" });
  const to = await create(admin, "stockkeeping.place", { name: "Van 1", kind: "vehicle" });
  const part = await create(admin, "stockkeeping.part", { name: "15 mm elbow" });
  const stock = { object: "stockkeeping.part", id: part.id };
  await admin.call("stock.opening", { ...stock, place: from.id, quantity: 20 });
  const { id: transferId } = await admin.call<{ id: string }>("x.stockkeeping.askTransfer", {
    fromId: from.id,
    toId: to.id,
    lines: [{ partId: part.id, quantity: 8 }],
    requestId: crypto.randomUUID(),
  });
  await admin.call("x.stockkeeping.sendTransfer", { transferId });
  await admin.call("x.stockkeeping.receiveTransfer", { transferId });
  const counted = await admin.call<{ places: { place: string; onHand: number }[] }>(
    "stock.get",
    stock,
  );
  expect(Object.fromEntries(counted.places.map((p) => [p.place, p.onHand]))).toEqual({
    [from.id]: 12,
    [to.id]: 8,
  });

  // Where the business also has a shop, a part it sells has one count.
  const item = await create(admin, "shop.item", { name: "Elbows", whereSold: "both" });
  const sold = await create(admin, "shop.variant", { item: item.id, name: "Elbow", price: 4 });
  await admin.call("stock.opening", { object: "shop.variant", id: sold.id, quantity: 5 });
  await admin.call("stock.countAs", {
    object: "shop.variant",
    id: sold.id,
    as: stock,
    place: from.id,
  });
  await admin.call("stock.adjust", { ...stock, place: to.id, quantity: -2, reason: "Damaged" });
  expect(await admin.call("stock.get", stock)).toMatchObject({ onHand: 23 });
  const levels = await admin.call<{ variants: { variantId: string; onHand: number }[] }>(
    "x.shop.stockLevels",
  );
  expect(levels.variants.find((v) => v.variantId === sold.id)?.onHand).toBe(23);
};

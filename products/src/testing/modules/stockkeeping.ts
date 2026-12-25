import { expect } from "vitest";
import { create, type Journey } from "./journey.ts";

/** Parts are counted in at the warehouse, and some are sent to a van. */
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
};

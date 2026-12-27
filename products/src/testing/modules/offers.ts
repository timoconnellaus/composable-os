import { expect } from "vitest";
import { create, get, type Journey, person } from "./journey.ts";

/**
 * A discount code is drafted, turned on and ended; then an offer for people with proof is saved from
 * the editor, someone's card is accepted, and it is on sale for them and nobody else (stage 170).
 */
export const offers: Journey = async ({ admin }) => {
  const made = await admin.call<{ id: string }>("x.offers.draftDiscount", {
    name: "Ten off",
    kind: "percent",
    percent: 10,
    code: "JOURNEY10",
  });
  const discountId = made.id;
  await admin.call("x.offers.activateDiscount", { discountId });
  expect((await get(admin, "offers.discount", discountId)).values.state).toBe("active");
  await admin.call("x.offers.endDiscount", { discountId });
  expect((await get(admin, "offers.discount", discountId)).values.state).toBe("ended");

  const item = await create(admin, "shop.item", { name: "Lunch box", whereSold: "both" });
  await admin.call("record.publish", { object: "shop.item", id: item.id });
  const variant = await create(admin, "shop.variant", { item: item.id, name: "Box", price: 20 });
  const kind = await admin.call<{ id: string }>("proof.kind.save", { name: "Student" });
  await admin.call("x.offers.saveOffer", {
    name: "Students",
    kind: "percent",
    percent: 25,
    appliesTo: ["shop.variant"],
    whoCan: ["proof"],
    whoProofs: [kind.id],
    live: true,
  });
  const [student, other] = [await person(admin, "Tess"), await person(admin, "Owen")];
  await admin.call("proof.give", { personId: student, kindId: kind.id });
  const priceFor = async (personId: string) =>
    (
      await admin.call<{ items: { title: string; usual: number; amount: number }[] }>(
        "discount.onSale",
        { object: "shop.variant", ids: [variant.id], personId },
      )
    ).items;
  expect(await priceFor(student)).toMatchObject([{ title: "Students", usual: 2000, amount: 1500 }]);
  expect(await priceFor(other)).toEqual([]);
};

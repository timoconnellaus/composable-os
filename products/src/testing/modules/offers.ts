import { expect } from "vitest";
import { get, type Journey } from "./journey.ts";

/** A discount code is drafted, turned on and ended. */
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
};

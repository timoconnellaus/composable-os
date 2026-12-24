import { expect } from "vitest";
import { create, type Journey } from "./journey.ts";

/** A pass is put on sale, given to a customer, and theirs to see. */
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
};

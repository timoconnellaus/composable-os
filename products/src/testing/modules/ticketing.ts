import { expect } from "vitest";
import { create, type Journey, ZONE } from "./journey.ts";

/** An event goes on sale, and a customer sees it and its tickets. */
export const ticketing: Journey = async (host) => {
  const startsAt = new Date(Date.now() + 30 * 24 * 3_600_000);
  const event = await create(host.admin, "ticketing.event", {
    name: "Open evening",
    timezone: ZONE,
    startsAt: startsAt.toISOString(),
  });
  await create(host.admin, "ticketing.tickettype", {
    event: event.id,
    name: "General",
    price: 20,
  });
  await host.admin.call("record.update", {
    object: "ticketing.event",
    id: event.id,
    values: { status: "on_sale" },
  });
  const customer = await host.customer("guest");
  expect(JSON.stringify(await customer.call("x.ticketing.eventsOnSale"))).toContain(event.id);
  expect(await host.admin.call("x.ticketing.salesSummary", { eventId: event.id })).toMatchObject({
    ticketTypes: [{ name: "General", price: 20, sold: 0 }],
  });
};

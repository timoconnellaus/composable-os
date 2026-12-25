import { expect } from "vitest";
import { create, get, type Journey, person } from "./journey.ts";

/** An enquiry goes nowhere, and says why. */
export const leads: Journey = async ({ admin, staff }) => {
  const lead = await create(staff, "leads.lead", {
    name: "Asked for a price",
    person: await person(admin, "Lena"),
  });
  expect(lead.values.status).toBe("new");
  await staff.call("x.leads.disqualify", { leadId: lead.id, reason: "badTiming" });
  expect((await get(staff, "leads.lead", lead.id)).values.status).toBe("unqualified");
};

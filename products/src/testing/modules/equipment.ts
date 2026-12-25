import { expect } from "vitest";
import { create, get, type Journey } from "./journey.ts";

/** Something breaks: staff report it and take it out of use, and it is fixed and put back. */
export const equipment: Journey = async ({ admin, staff }) => {
  const item = await create(admin, "equipment.item", { name: "Compressor" });
  const report = await staff.call<{ faultId: string }>("x.equipment.reportFault", {
    itemId: item.id,
    description: "Leaking at the hose",
    severity: "not_working",
    takeOut: { reason: "Leaking" },
  });
  expect((await get(admin, "equipment.item", item.id)).values.state).toBe("out_of_service");
  await admin.call("x.equipment.triage", {
    faultId: report.faultId,
    action: "fixed",
    why: "New hose fitted",
  });
  await admin.call("x.equipment.putBack", { itemId: item.id });
  expect((await get(admin, "equipment.item", item.id)).values.state).toBe("in_service");
};

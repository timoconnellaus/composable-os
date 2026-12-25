import { expect } from "vitest";
import { create, HOUR, type Journey, ZONE } from "./journey.ts";

/** A shift goes on the roster, someone is put on it, and it is among their own. */
export const rostering: Journey = async ({ admin, staff }) => {
  const duty = await create(admin, "rostering.duty", { name: "Front desk" });
  const startsAt = new Date(Date.now() + 24 * HOUR);
  const shift = await create(admin, "rostering.shift", {
    duty: duty.id,
    startsAt: startsAt.toISOString(),
    endsAt: new Date(startsAt.getTime() + 4 * HOUR).toISOString(),
    timezone: ZONE,
  });
  await admin.call("x.rostering.qualify", {
    account: staff.id,
    kind: { object: "rostering.duty", id: duty.id },
  });
  await admin.call("x.rostering.assign", {
    object: "rostering.shift",
    id: shift.id,
    account: staff.id,
  });
  expect(JSON.stringify(await staff.call("x.rostering.mine"))).toContain(shift.id);
};

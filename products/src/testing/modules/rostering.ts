import { expect } from "vitest";
import type { ProductHost } from "../index.ts";
import { create, dateOf, HOUR, type Journey, ZONE } from "./journey.ts";

/**
 * A kind of work asks for a certificate. Theirs runs out before the shift, so they can't be put
 * on it while the business says so, and it is they who read when theirs ends.
 */
async function certified({ admin, staff }: ProductHost, duty: string): Promise<void> {
  const rule = (certificateRule: string) =>
    admin.call("extensionSettings.update", { extension: "rostering", values: { certificateRule } });
  const { id: certificate } = await admin.call<{ id: string }>("x.rostering.certificateSave", {
    name: "Safe lifting",
    needed: true,
    lastsMonths: 36,
    needs: [{ object: "rostering.duty", id: duty }],
  });
  const until = dateOf(new Date(Date.now() + 4 * 24 * HOUR));
  await admin.call("x.rostering.certificateHold", { account: staff.id, certificate, until });
  const startsAt = new Date(Date.now() + 6 * 24 * HOUR);
  const shift = await create(admin, "rostering.shift", {
    duty,
    startsAt: startsAt.toISOString(),
    endsAt: new Date(startsAt.getTime() + HOUR).toISOString(),
    timezone: ZONE,
  });
  const put = { object: "rostering.shift", id: shift.id, account: staff.id };
  await rule("block");
  const refused = await admin.refused("x.rostering.assign", put);
  expect(refused?.message).toContain("Safe lifting");
  await rule("warn");
  expect(JSON.stringify(await admin.call("x.rostering.assign", put))).toContain("Safe lifting");
  expect(JSON.stringify(await staff.call("x.rostering.certificatesPerson", {}))).toContain(until);
  expect(JSON.stringify(await admin.call("x.rostering.certificatesTeam", {}))).toContain(shift.id);
}

/** A shift goes on the roster, someone is put on it, and it is among their own. */
export const rostering: Journey = async (host) => {
  const { admin, staff } = host;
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
  await certified(host, duty.id);
};

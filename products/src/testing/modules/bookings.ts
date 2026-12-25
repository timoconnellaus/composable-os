import { expect } from "vitest";
import type { ProductHost } from "../index.ts";
import { create, get, HOUR, holding, type Journey, MINUTE, ZONE } from "./journey.ts";

/**
 * With no limit set, nothing is asked of whoever books them in. With one, staff read which rule it
 * passes in words, and go on.
 */
async function limited(host: ProductHost, classType: string, personId: string): Promise<void> {
  const settings = (values: Record<string, unknown>) =>
    host.admin.call("extensionSettings.update", { extension: "bookings", values });
  const next = async (hours: number) => {
    const at = Date.now() + hours * HOUR;
    const { id } = await create(host.admin, "bookings.class", {
      classType,
      startsAt: new Date(at).toISOString(),
      endsAt: new Date(at + HOUR).toISOString(),
      timezone: ZONE,
      places: 6,
    });
    return { classId: id, personId, paidAtDesk: true };
  };
  type Asked = { result: string; rules?: { code: string; message: string }[] };
  const book = (input: Record<string, unknown>) =>
    host.staff.call<Asked>("x.bookings.bookFor", input);
  expect((await book(await next(5))).result).toBe("booked");
  await settings({ mostAtOnce: 2 });
  const third = await next(10);
  expect(await book(third)).toMatchObject({
    result: "confirm",
    rules: [{ code: "most_at_once", message: "They have 2 classes booked, the most at once." }],
  });
  expect((await book({ ...third, anyway: { reason: "Asked nicely" } })).result).toBe("booked");
  await settings({ mostAtOnce: null });
}

/** A session goes on the timetable, a customer books it and pays at the desk, and is ticked in. */
export const bookings: Journey = async (host) => {
  const type = await create(host.admin, "bookings.classtype", { name: "Saturday session" });
  const startsAt = new Date(Date.now() + 5 * MINUTE);
  const session = await create(host.admin, "bookings.class", {
    classType: type.id,
    startsAt: startsAt.toISOString(),
    endsAt: new Date(startsAt.getTime() + HOUR).toISOString(),
    timezone: ZONE,
    places: 6,
  });
  const customer = await host.customer("booker");
  const booked = await host.staff.call<{ result: string; bookingId: string }>(
    "x.bookings.bookFor",
    {
      classId: session.id,
      personId: customer.personId,
      paidAtDesk: true,
    },
  );
  expect(booked.result).toBe("booked");
  await limited(host, type.id, customer.personId);
  const mine = await customer.call("x.bookings.mine");
  expect(JSON.stringify(mine)).toContain(booked.bookingId);
  const at = { at: startsAt };
  await holding(host, "staffmember").call(
    "x.bookings.markAttended",
    { bookingId: booked.bookingId },
    at,
  );
  const after = await get(host.admin, "bookings.booking", booked.bookingId);
  expect(after.values.state).toBe("attended");
};

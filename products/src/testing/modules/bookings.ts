import { expect } from "vitest";
import { create, get, HOUR, holding, type Journey, MINUTE, ZONE } from "./journey.ts";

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

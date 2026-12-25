import { expect } from "vitest";
import { create, get, HOUR, holding, type Journey, MINUTE, ZONE } from "./journey.ts";

/**
 * A session goes on the timetable, a customer books it and pays at the desk, and is ticked in. Then
 * their bookings go on hold: refused at the desk, booked anyway with a reason, and free again.
 */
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

  // On hold (stage 146, ADR 2060): one rule for whatever the business books.
  const next = await create(host.admin, "bookings.class", {
    classType: type.id,
    startsAt: new Date(startsAt.getTime() + 24 * HOUR).toISOString(),
    endsAt: new Date(startsAt.getTime() + 25 * HOUR).toISOString(),
    timezone: ZONE,
    places: 6,
  });
  const bookNext = (more: object = {}) =>
    host.staff.call<{ result: string; reason?: string; message?: string }>("x.bookings.bookFor", {
      classId: next.id,
      personId: customer.personId,
      paidAtDesk: true,
      ...more,
    });
  const hold = await host.admin.call<{ id: string }>("person.hold.start", {
    personId: customer.personId,
    covers: "bookings",
    note: "Spoke on the phone",
  });
  const refused = await bookNext();
  expect(refused).toMatchObject({ result: "refused", reason: "on_hold" });
  expect(JSON.stringify(refused)).not.toContain("Spoke on the phone");
  const passed = await bookNext({ anyway: { reason: "Agreed with the manager" } });
  expect(passed.result).toBe("booked");
  await host.admin.call("person.hold.end", { id: hold.id });
  const may = await host.staff.call<{ items: { book: boolean }[] }>("person.may", {
    personIds: [customer.personId],
  });
  expect(may.items[0]?.book).toBe(true);
};

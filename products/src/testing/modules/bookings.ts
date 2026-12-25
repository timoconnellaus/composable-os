import { expect } from "vitest";
import { create, dateOf, get, HOUR, holding, type Journey, MINUTE, ZONE } from "./journey.ts";

/**
 * A session goes on the timetable, a customer books it and pays at the desk, and is ticked in.
 * Then a room is open only while someone is on, and a day the business is closed cancels that
 * day's session once the person has been told how many are booked on it (stage 145).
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

  // --- Opening hours, a room's hours and a day the business is closed ---
  const room = await create(host.admin, "bookings.room", { name: "Back room" });
  const everyDay = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
  await host.admin.call("openingHours.set", {
    open: [{ days: everyDay, from: "00:00", to: "00:00" }],
    staffed: [],
    things: [{ object: "bookings.room", id: room.id, as: "staffed" }],
  });
  const later = new Date(startsAt.getTime() + 20 * 24 * HOUR);
  const off = await create(host.admin, "bookings.class", {
    classType: type.id,
    startsAt: later.toISOString(),
    endsAt: new Date(later.getTime() + HOUR).toISOString(),
    timezone: ZONE,
    places: 6,
  });
  const second = await host.staff.call<{ bookingId: string }>("x.bookings.bookFor", {
    classId: off.id,
    personId: customer.personId,
    paidAtDesk: true,
  });
  const date = dateOf(later);
  const closing = {
    date,
    name: "Annual clean",
    open: { as: "closed", hours: [] },
    staffed: { as: "closed", hours: [] },
    classes: "cancel",
  };
  const unsaid = await host.admin.refused("openingHours.day.set", closing);
  expect(unsaid?.details).toMatchObject({ rule: "special_day_confirm", count: 1, people: 1 });
  await host.admin.call("openingHours.day.set", { ...closing, confirm: { classes: 1, people: 1 } });
  const cancelled = await get(host.admin, "bookings.booking", second.bookingId);
  expect(cancelled.values.state).not.toBe("booked");
  // The timetable says the same day is closed, and the customer reads both.
  const day = await host.staff.call<{ closed: unknown }>("x.bookings.day", {
    date,
    timeZone: ZONE,
  });
  expect(day.closed).not.toBeNull();
  const now = await customer.call<{
    open: unknown;
    staffed: unknown;
    things: unknown[];
    comingUp: unknown[];
  }>("openingHours.now", {});
  expect(now.open).toMatchObject({ now: true, always: true });
  expect(now.staffed).toMatchObject({ now: false });
  expect(now.things).toContainEqual(
    expect.objectContaining({ name: "Back room", now: false, why: "staffed" }),
  );
  expect(now.comingUp).toContainEqual(
    expect.objectContaining({ date, name: "Annual clean", classes: false }),
  );
};

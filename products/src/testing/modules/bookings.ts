import { expect } from "vitest";
import { create, get, HOUR, holding, type Journey, MINUTE, ZONE } from "./journey.ts";

/**
 * A session goes on the timetable, a customer books it and pays at the desk, and is ticked in.
 * Another is found by its label, joined online, and called off with a reason customers read.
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

  const label = await create(host.admin, "bookings.label", { name: "Refresher" });
  const evening = await create(host.admin, "bookings.classtype", {
    name: "Evening session",
    labels: [label.id],
    online: "also",
    onlineLink: "https://video.example.com/evening",
  });
  const starts = new Date(Date.now() + 24 * HOUR);
  const other = await create(host.admin, "bookings.class", {
    classType: evening.id,
    startsAt: starts.toISOString(),
    endsAt: new Date(starts.getTime() + HOUR).toISOString(),
    timezone: ZONE,
    places: 6,
  });
  interface Listed {
    classes: { id: string; state: string | null; membersReason: string | null }[];
  }
  const labelled = () => customer.call<Listed>("x.bookings.timetable", { labels: [label.id] });
  expect((await labelled()).classes.map((c) => c.id)).toEqual([other.id]);
  await host.staff.call("x.bookings.bookFor", {
    classId: other.id,
    personId: customer.personId,
    paidAtDesk: true,
    online: true,
  });
  // The link is a day away: when it opens is said, and never what it is.
  const listed = JSON.stringify([await labelled(), await customer.call("x.bookings.mine")]);
  expect(listed).not.toContain("video.example.com");
  await host.admin.call("x.bookings.cancelClass", {
    classId: other.id,
    reason: "Double booked with the stocktake",
    membersReason: "We are closed that evening.",
  });
  const off = JSON.stringify(await labelled());
  expect(off).toContain("We are closed that evening.");
  expect(off).not.toContain("stocktake");
};

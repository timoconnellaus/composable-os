import { expect } from "vitest";
import type { Customer, ProductHost } from "../index.ts";
import {
  create,
  dateOf,
  first,
  get,
  HOUR,
  holding,
  type Journey,
  list,
  MINUTE,
  ZONE,
} from "./journey.ts";

/**
 * On the day (stage 173): two people for each who gives it, and one place kept for staff. Another
 * one on it adds two, and taking them off takes nobody's place away. Somebody who comes with no
 * booking is ticked in and put in a group. A kind of session people just turn up to is not booked.
 */
async function onTheDay(host: ProductHost, classType: string): Promise<void> {
  const settings = (values: Record<string, unknown>) =>
    host.admin.call("extensionSettings.update", { extension: "bookings", values });
  const gives = async (name: string) =>
    (await create(host.admin, "bookings.staffmember", { name })).id;
  const starts = Date.now() + 10 * MINUTE;
  const { id: classId } = await create(host.admin, "bookings.class", {
    classType,
    staffMember: await gives("Bea Marsh"),
    startsAt: new Date(starts).toISOString(),
    endsAt: new Date(starts + HOUR).toISOString(),
    timezone: ZONE,
    places: 6,
  });
  await settings({ coachPlaces: 2, staffPlaces: 1, staffPlacesMinutes: 0 });
  type Booked = { result: string; reason?: string; bookingId: string; ticked?: boolean };
  const bookIn = async (name: string, more: object = {}) =>
    host.staff.call<Booked>("x.bookings.bookFor", {
      classId,
      personId: (await host.customer(name)).personId,
      paidAtDesk: true,
      ...more,
    });
  const passType = await create(host.admin, "memberships.passtype", {
    title: "Five sessions",
    price: 50,
    uses: 5,
    validDays: 60,
    status: "on_sale",
  });
  const books = async (name: string, id: string) => {
    const who = await host.customer(name);
    await host.staff.call("x.memberships.givePass", {
      personId: who.personId,
      passTypeId: passType.id,
      reason: "Paid at the desk",
    });
    return who.call<Booked>("x.bookings.book", { classId: id });
  };
  // Of the two places, one is kept for staff: a second customer finds it full (it is too
  // close to the start for the waitlist), and staff can still book.
  expect(await books("dayfirst", classId)).toMatchObject({ result: "booked" });
  expect(await books("daysecond", classId)).toMatchObject({ reason: "waitlist_closed" });
  expect((await bookIn("daythird")).result).toBe("booked");
  expect((await bookIn("dayfourth")).result).not.toBe("booked");
  const another = await host.admin.call<{ result: string }>("x.bookings.classCoachAdd", {
    classId,
    staffMemberId: await gives("Cal Marsh"),
  });
  expect(another).toMatchObject({ result: "added", classes: 1 });
  const walked = await bookIn("daywalkin", { walkIn: true });
  expect(walked).toMatchObject({ result: "booked", ticked: true });
  await host.staff.call("x.bookings.setGroup", {
    classId,
    bookingIds: [walked.bookingId],
    group: "Left side",
  });
  const also = first(await list(host.admin, "bookings.classcoach"), "who else gives it");
  await host.admin.call("x.bookings.classCoachRemove", { id: also.id });
  const kept = await get(host.admin, "bookings.booking", walked.bookingId);
  expect(kept.values).toMatchObject({ state: "attended", group: "Left side" });
  await settings({ coachPlaces: null, staffPlaces: null, staffPlacesMinutes: null });

  const open = await create(host.admin, "bookings.classtype", { name: "Open hour", turnUp: true });
  const { id: openId } = await create(host.admin, "bookings.class", {
    classType: open.id,
    startsAt: new Date(starts).toISOString(),
    endsAt: new Date(starts + HOUR).toISOString(),
    timezone: ZONE,
    places: 6,
  });
  expect(await books("daylast", openId)).toMatchObject({ result: "refused" });
}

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
  expect(
    (await book({ ...third, anyway: { rules: ["most_at_once"], reason: "Asked nicely" } })).result,
  ).toBe("booked");
  await settings({ mostAtOnce: null });
}

/** Who gives them has a page the customer reads, until the business turns the pages off. */
async function aboutThem(host: ProductHost, customer: Customer): Promise<void> {
  const them = await create(host.admin, "bookings.staffmember", {
    name: "Robin Page",
    bio: "Ten years of showing people how.",
    active: true,
  });
  const page = async () =>
    JSON.stringify(await customer.call("x.bookings.coachPage", { staffMemberId: them.id }));
  expect(await page()).toContain("Ten years of showing people how.");
  const pages = (coachPages: string) =>
    host.admin.call("extensionSettings.update", { extension: "bookings", values: { coachPages } });
  await pages("off");
  expect(await page()).not.toContain("Ten years");
  await pages("on");
}

/** Another is found by its label, joined online, and called off with a reason customers read. */
async function foundAndCalledOff(host: ProductHost, customer: Customer): Promise<void> {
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
}

/**
 * One place, and two waiting for it: the business asks before it books, staff offer it by hand to
 * the second, whose yes books them (stage 165). The list takes no more than the business says.
 */
async function waitedFor(host: ProductHost, classType: string, holder: Customer): Promise<void> {
  const settings = (values: Record<string, unknown>) =>
    host.admin.call("extensionSettings.update", { extension: "bookings", values });
  const starts = Date.now() + 30 * HOUR;
  const { id: classId } = await create(host.admin, "bookings.class", {
    classType,
    startsAt: new Date(starts).toISOString(),
    endsAt: new Date(starts + HOUR).toISOString(),
    timezone: ZONE,
    places: 1,
  });
  const taken = await host.staff.call<{ bookingId: string }>("x.bookings.bookFor", {
    classId,
    personId: holder.personId,
    paidAtDesk: true,
  });
  const passType = await create(host.admin, "memberships.passtype", {
    title: "Ten sessions",
    price: 100,
    uses: 10,
    validDays: 60,
    status: "on_sale",
  });
  await settings({ waitlistWay: "ask", waitlistMost: 2 });
  const waiting: { who: Customer; bookingId: string }[] = [];
  const join = async (name: string) => {
    const who = await host.customer(name);
    await host.staff.call("x.memberships.givePass", {
      personId: who.personId,
      passTypeId: passType.id,
      reason: "Paid at the desk",
    });
    const joined = await who.call<{ result: string; reason?: string; bookingId: string }>(
      "x.bookings.book",
      { classId },
    );
    if (joined.result === "waiting") waiting.push({ who, bookingId: joined.bookingId });
    return joined;
  };
  expect((await join("waitsfirst")).result).toBe("waiting");
  expect((await join("waitssecond")).result).toBe("waiting");
  expect(await join("waitsthird")).toMatchObject({ result: "refused", reason: "waitlist_full" });

  await host.staff.call("x.bookings.cancelFor", { bookingId: taken.bookingId });
  const second = first(waiting.slice(1), "somebody second in line");
  expect(
    await host.staff.call("x.bookings.offerPlace", { bookingId: second.bookingId }),
  ).toMatchObject({ result: "asked" });
  expect(
    await second.who.call("x.bookings.answerFreePlace", { bookingId: second.bookingId, yes: true }),
  ).toMatchObject({ result: "booked" });
  await settings({ waitlistWay: null, waitlistMost: null });
}

/**
 * Cancelled late, by a customer who is told what it costs first; the desk sees it and lets them off
 * with a reason (stage 164). With nothing set there is no fee and nobody is stopped.
 */
async function lateAndLetOff(
  host: ProductHost,
  customer: Customer,
  classType: string,
): Promise<void> {
  // After the first session, and later than a cancel is free until: 4 hours, as a new gym starts.
  await host.admin.call("extensionSettings.update", {
    extension: "bookings",
    values: { lateMinutes: 240 },
  });
  const at = Date.now() + 90 * MINUTE;
  const soon = await create(host.admin, "bookings.class", {
    classType,
    startsAt: new Date(at).toISOString(),
    endsAt: new Date(at + HOUR).toISOString(),
    timezone: ZONE,
    places: 6,
  });
  const { bookingId } = await host.staff.call<{ bookingId: string }>("x.bookings.bookFor", {
    classId: soon.id,
    personId: customer.personId,
    paidAtDesk: true,
  });
  const asked = await customer.call<{ state: string }>("x.bookings.cancel", { bookingId });
  expect(asked).toMatchObject({ result: "preview", state: "late_cancelled", fee: null });
  await customer.call("x.bookings.cancel", { bookingId, confirm: true, expect: asked.state });
  const { items } = await host.staff.call<{ items: { bookingId: string; miss: unknown }[] }>(
    "x.bookings.missed",
    { personId: customer.personId },
  );
  expect(items.find((item) => item.bookingId === bookingId)?.miss).toMatchObject({ kind: "late" });
  const off = await host.staff.call("x.bookings.letOff", { bookingId, reason: "Van broke down" });
  expect(off).toMatchObject({ result: "let_off", fee: null });
  const after = await get(host.admin, "bookings.booking", bookingId);
  expect(after.values).toMatchObject({ state: "excused", letOffReason: "Van broke down" });
}

/**
 * A session needs safety boots: the customer reads what to bring in the business's own words, the
 * rules everyone keeps to, and says they borrow a pair, at the business's price.
 */
async function whatToBring(host: ProductHost, customer: Customer): Promise<void> {
  const { gearId } = await host.admin.call<{ gearId: string }>("x.bookings.gearSave", {
    name: "Safety boots",
    must: true,
    borrow: true,
    borrowPrice: 4,
  });
  const site = await create(host.admin, "bookings.classtype", { name: "Site session" });
  await host.admin.call("x.bookings.bringSave", {
    kind: "classType",
    id: site.id,
    gearIds: [gearId],
    know: { lines: [{ text: "Arrive", when: "early", amount: 10, unit: "minutes" }] },
  });
  await host.admin.call("x.bookings.houseRulesSave", {
    rules: [{ rule: "Cancel up to {free cancel time} before" }],
  });
  const starts = new Date(Date.now() + 36 * HOUR);
  const session = await create(host.admin, "bookings.class", {
    classType: site.id,
    startsAt: starts.toISOString(),
    endsAt: new Date(starts.getTime() + HOUR).toISOString(),
    timezone: ZONE,
    places: 6,
  });
  const read = await customer.call("x.bookings.whatToBring", { classId: session.id });
  expect(read).toMatchObject({
    gear: [{ name: "Safety boots", must: true }],
    know: ["Arrive 10 minutes early"],
  });
  const rules = JSON.stringify(await customer.call("x.bookings.houseRules", {}));
  expect(rules).toMatch(/Cancel up to \d+ (minutes?|hours?|days?) before/);
  const { bookingId } = await host.staff.call<{ bookingId: string }>("x.bookings.bookFor", {
    classId: session.id,
    personId: customer.personId,
    paidAtDesk: true,
  });
  const list = () =>
    host.staff.call<{ gearLine: string }>("x.bookings.classList", { classId: session.id });
  expect((await list()).gearLine).toBe("1 still to ask");
  expect(
    await customer.call("x.bookings.changeGear", {
      bookingId,
      gear: [{ item: gearId, way: "borrow" }],
    }),
  ).toMatchObject({ result: "saved", due: 4 });
  expect((await list()).gearLine).toBe("1 to borrow");
}

/**
 * Staff book the same class every week for a customer (stage 166); the customer reads theirs and
 * stops it, and nobody else sees it.
 */
async function weekly(
  host: ProductHost,
  classId: string,
  customer: Awaited<ReturnType<ProductHost["customer"]>>,
): Promise<void> {
  const { personId } = customer;
  const set = await host.staff.call<{ result: string; repeatId: string }>(
    "x.bookings.repeatSetFor",
    { classId, personId },
  );
  expect(set.result).toBe("set");
  const onClass = await host.staff.call<{ repeats: { personId: string }[] }>(
    "x.bookings.repeatsFor",
    { classId },
  );
  expect(onClass.repeats.map((one) => one.personId)).toEqual([personId]);
  const theirs = await customer.call<{ repeats: { id: string; state: string }[] }>(
    "x.bookings.repeats",
    {},
  );
  expect(theirs.repeats).toMatchObject([{ id: set.repeatId, state: "active" }]);
  const other = await host.customer("bystander");
  expect(await other.call("x.bookings.repeats", {})).toEqual({ repeats: [] });
  const stopped = await customer.call<{ result: string }>("x.bookings.repeatStop", {
    repeatId: set.repeatId,
    keep: true,
  });
  expect(stopped.result).toBe("stopped");
}

/**
 * A child under the age the business sets is booked only with an adult who comes too (stage 167):
 * refused with the words that say so, then booked with one by name, who is on the list.
 */
async function withAnAdult(host: ProductHost, classId: string): Promise<void> {
  const child = await host.staff.call<{ id: string }>("person.create", {
    givenName: "Leo",
  });
  const born = new Date(Date.now() - 9 * 366 * 24 * HOUR).toISOString().slice(0, 10);
  await host.staff.call("person.birthDate.set", { personId: child.id, birthDate: born });
  const book = (more: object = {}) =>
    host.staff.call<{ result: string; reason?: string; message?: string }>("x.bookings.bookFor", {
      classId,
      personId: child.id,
      paidAtDesk: true,
      ...more,
    });
  await host.admin.call("ages.updateSettings", { adultUnder: 13 });
  expect(await book()).toMatchObject({ result: "refused", reason: "adult_needed" });
  expect((await book({ adult: { name: "Priya" } })).result).toBe("booked");
  const list = await host.staff.call<{ bookings: { adult: { name: string } | null }[] }>(
    "x.bookings.classList",
    { classId },
  );
  expect(list.bookings.map((one) => one.adult?.name)).toContain("Priya");
  await host.admin.call("ages.updateSettings", { adultUnder: null });
}

/**
 * A session goes on the timetable, a customer books it and pays at the desk, and is ticked in. Then
 * their bookings go on hold: refused at the desk, booked anyway with a reason, and free again.
 * They have the next one every week, then stop it. A child is booked on it with an adult (stage 167).
 * On the way in the door's code shows on their phone, and coming is one visit (stage 169).
 * Then a room is open only while someone is on, and a day the business is closed cancels that
 * day's session once the person has been told how many are booked on it (stage 145). And a room
 * opened to customers by the place is shared up to its most, not past it, and the desk sees who has
 * it (stage 158). Then one is found by its label, joined online and called off (stage 154), one
 * asks what they bring (stage 179), one is cancelled late and let off (stage 164), and
 * a place that comes free is offered to somebody waiting for it (stage 165). Last, one is run on
 * the day: people for each who gives it, a place kept back, a walk-in, and one nobody books
 * (stage 173).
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
  await limited(host, type.id, customer.personId);
  const mine = await customer.call("x.bookings.mine");
  expect(JSON.stringify(mine)).toContain(booked.bookingId);
  // Getting in (stage 169): with one door code, it shows on their phone for what they booked, a few
  // minutes before it starts. Being ticked on the list after that is the same visit.
  const getIn = () => customer.call<{ comeIn: boolean; button: boolean }>("me.getIn", {});
  expect((await getIn()).button).toBe(false);
  await host.admin.call("door.code.set", { code: "4417#" });
  await host.admin.call("door.settings.update", { way: "code" });
  // Nobody has said when someone is on, so nobody is, and their age is not known.
  expect(await getIn()).toMatchObject({ comeIn: false, reason: { code: "birth_date_needed" } });
  await host.admin.call("door.settings.update", { aloneAge: null });
  expect(await getIn()).toMatchObject({ way: "code", button: true, comeIn: true, reason: null });
  const shown = await customer.call<{ code: string | null }>("me.getIn.code", {});
  expect(shown.code).toBe("4417#");
  const visits = () =>
    host.staff.call<{ total: number }>("visit.list", { personId: customer.personId });
  expect((await visits()).total).toBe(1);
  const at = { at: startsAt };
  await holding(host, "staffmember").call(
    "x.bookings.markAttended",
    { bookingId: booked.bookingId },
    at,
  );
  const after = await get(host.admin, "bookings.booking", booked.bookingId);
  expect(after.values.state).toBe("attended");
  expect((await visits()).total).toBe(1);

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
  const passed = await bookNext({
    anyway: { rules: ["person_on_hold"], reason: "Agreed with the manager" },
  });
  expect(passed.result).toBe("booked");
  await host.admin.call("person.hold.end", { id: hold.id });
  const may = await host.staff.call<{ items: { book: boolean }[] }>("person.may", {
    personIds: [customer.personId],
  });
  expect(may.items[0]?.book).toBe(true);

  await weekly(host, next.id, customer);
  await withAnAdult(host, next.id);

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
    // Weeks ahead, before booking opens: the desk goes on past it.
    anyway: { rules: ["not_open"] },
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

  // --- A room customers book for themselves, shared by the place (stage 158) ---
  const bay = await host.admin.call<{ roomId: string }>("x.bookings.roomSave", {
    name: "Wash bay",
    bookable: true,
    byPlace: true,
    most: 2,
    lengths: [{ minutes: 60, price: 20, otherPrice: 30 }],
  });
  const wanted = new Date(startsAt.getTime() + 2 * 24 * HOUR);
  const offered = await customer.call<{
    days: { times: { startsAt: string; left: number | null; price: number | null }[] }[];
  }>("x.bookings.roomTimes", { roomId: bay.roomId, from: wanted.toISOString() });
  const slot = first(
    offered.days.flatMap((d) => d.times),
    "a free time in the room",
  );
  expect(slot).toMatchObject({ left: 2, price: 30 });
  const pressed = (who: typeof customer) =>
    who.call<{ result: string }>("x.bookings.bookRoom", {
      roomId: bay.roomId,
      startsAt: slot.startsAt,
      payThere: true,
    });
  expect(await pressed(customer)).toMatchObject({ result: "booked" });
  expect(await pressed(await host.customer("sharer"))).toMatchObject({ result: "booked" });
  expect(await pressed(await host.customer("toolate"))).toMatchObject({ result: "refused" });
  // By card in the phone app (stage 171): this business sells nothing by card yet, so it is
  // refused in words and nothing is held.
  const another = first(
    offered.days
      .flatMap((d) => d.times)
      .filter((t) => Date.parse(t.startsAt) >= Date.parse(slot.startsAt) + HOUR),
    "another free time in the room",
  );
  const noCards = await (await host.customer("cardpayer")).call<{ result: string }>(
    "x.bookings.bookRoom",
    { roomId: bay.roomId, startsAt: another.startsAt, payNow: true },
  );
  expect(noCards).toMatchObject({
    result: "refused",
    message: expect.stringMatching(/nothing can be sold/),
  });
  const desk = await host.staff.call<{
    rooms: { id: string; items: { name?: string | null }[] }[];
  }>("x.bookings.roomDay", { date: dateOf(new Date(slot.startsAt)), roomId: bay.roomId });
  expect(JSON.stringify(desk.rooms)).toContain("booker");
  await foundAndCalledOff(host, customer);
  await lateAndLetOff(host, customer, type.id);
  await aboutThem(host, customer);
  await whatToBring(host, customer);
  await waitedFor(host, type.id, customer);
  await onTheDay(host, type.id);
};

// Stage 158 (ADRs 2180 to 2183): rooms a member books, in the real host and sandbox, with the shipped
// Bookings and Memberships packs. The member's, the desk's and the set-up screen's tools ask, price
// and report; every rule tested here is the host's.
//
// Clocks: a tool's own calls read the real clock, so the times are placed from now, on whole hours
// of days to come. The host's zone is UTC here.
import {
  type ActingUser,
  type CustomerPrincipal,
  type ExtensionHost,
  type InvocationContext,
  type OutsideInvocationContext,
  personCodeKeys,
  refreshSchemaRegistry,
} from "@composable-os/core";
import { beforeAll, describe, expect, it } from "vitest";
import { setPreset } from "./automation-fixture.ts";
import { rawSql } from "./database.ts";
import {
  createAdmin,
  createMonthlyPlan,
  db,
  host,
  newCustomer,
  refusal,
  run,
  unique,
} from "./helpers.ts";
import { packFiles } from "./pack-files.ts";

const files: Record<string, Record<string, string>> = {
  bookings: packFiles("bookings"),
  memberships: packFiles("memberships"),
};
const shippedHost: ExtensionHost = {
  ...host,
  shipped: async () => [
    ...(await host.shipped()),
    { id: "bookings", version: "0.1.0" },
    { id: "memberships", version: "0.1.0" },
  ],
  commitShipped: (id) =>
    files[id]
      ? host.commit({
          id,
          files: files[id] as Record<string, string>,
          message: `Shipped ${id} 0.1.0`,
          author: { name: "Composable OS", email: "release@composableos.dev" },
        })
      : host.commitShipped(id),
};

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const BOOKING = "bookings.roombooking";
/** The main location (migration 1390), whose id is the same on every host. */
const MAIN_LOCATION_ID = "loc_00000000000000000000000001";
let admin: ActingUser;

const staff = (extra: Partial<InvocationContext> = {}): InvocationContext => ({
  actor: "human",
  user: admin,
  origin: { surface: "ui" },
  db,
  extensionHost: shippedHost,
  ...extra,
});
const as = (principal: CustomerPrincipal): OutsideInvocationContext => ({
  principal,
  db,
  extensionHost: shippedHost,
});
const visitor = (): OutsideInvocationContext => ({
  principal: { kind: "public" },
  db,
  extensionHost: shippedHost,
});
const create = async (object: string, values: Record<string, unknown>) =>
  (await run<{ id: string }>("record.create", { object, values }, staff())).id;
const get = async (object: string, id: string) =>
  (await run<{ values: Record<string, unknown> }>("record.get", { object, id }, staff())).values;

/** `hour` o'clock (17.5 is half past five) on the day `days` from today, UTC. */
const at = (days: number, hour: number) =>
  new Date(Math.floor(Date.now() / DAY) * DAY + days * DAY + hour * HOUR).toISOString();
/** How many days until the next of a weekday (0 Sunday), at least two away. */
const next = (weekday: number) => {
  const today = new Date().getUTCDay();
  const ahead = (weekday - today + 7) % 7;
  return ahead >= 2 ? ahead : ahead + 7;
};

interface Time {
  startsAt: string;
  left: number | null;
  price: number | null;
  passes: string | null;
}
interface Answer {
  result: string;
  reason?: string;
  message?: string;
  code?: string | null;
  warnings?: string[];
  roomBookingId?: string;
  roomId?: string;
  blockId?: string;
  cancelled?: number;
  owes?: number | null;
  freeUntil?: string | null;
  times?: Time[];
  holders?: { id: string; left: number | null; after: number | null }[];
  usedUp?: string | null;
  extras?: number;
  alone?: number | null;
  bookings?: { roomBookingId: string; name: string | null }[];
}
const call = <T = Answer>(
  name: string,
  input: Record<string, unknown>,
  ctx: InvocationContext | OutsideInvocationContext,
) => run<T>(`x.bookings.${name}`, input, ctx);

const member = async (label: string) =>
  (await newCustomer(staff(), label.replaceAll(" ", "-"))).principal;

/** A room saved from the set-up screen: one hour, open to members, free to change until 4 hours. */
async function newRoom(values: Record<string, unknown> = {}) {
  const saved = await call<{ roomId: string; lengthIds: string[] }>(
    "roomSave",
    {
      name: unique("Sauna "),
      location: MAIN_LOCATION_ID,
      bookable: true,
      most: 4,
      mostDay: null,
      backToBack: true,
      lengths: [{ minutes: 60, price: 20, otherPrice: 30 }],
      ...values,
    },
    staff(),
  );
  return { roomId: saved.roomId, lengthIds: saved.lengthIds };
}

/** A membership a person holds of a plan that includes these rooms, as a subscription gives it. */
async function membershipOf(
  personId: string,
  roomIds: string[],
  uses: number | null = null,
  classes: number | null = null,
  worksAt = "every",
) {
  const plan = await createMonthlyPlan(staff(), {
    title: unique("Unlimited "),
    price: 60,
    status: "on_sale",
    worksAt,
  });
  for (const roomId of roomIds) {
    await run("x.memberships.roomPlansSave", { roomId, plans: [{ id: plan, uses }] }, staff());
  }
  const { id } = await run<{ id: string }>(
    "record.create",
    {
      object: "memberships.membership",
      values: {
        title: "Unlimited",
        person: personId,
        plan,
        per: "week",
        uses: classes,
        from: at(-1, 0),
      },
    },
    staff({
      actor: "extension",
      extension: {
        id: "memberships",
        tool: {
          name: "give",
          humanOnly: true,
          permission: "memberships:plans",
          calledBy: { account: admin.id, actor: "human" },
        },
        permissions: { operations: [], objects: { "memberships.membership": ["read", "write"] } },
      } as never,
    }),
  );
  return { plan, membership: id };
}

const book = (
  who: CustomerPrincipal,
  roomId: string,
  startsAt: string,
  more: Record<string, unknown> = {},
) => call("bookRoom", { roomId, startsAt, payThere: true, ...more }, as(who));

const timesOf = async (
  ctx: InvocationContext | OutsideInvocationContext,
  input: Record<string, unknown>,
) => {
  const read = await call<{
    days: { date: string; times: Time[] }[];
    room: { included: boolean; most: number };
  }>("roomTimes", input, ctx);
  return { ...read, all: read.days.flatMap((d) => d.times) };
};

beforeAll(async () => {
  admin = await createAdmin();
  await setPreset("balanced");
  await refreshSchemaRegistry(db.query);
  for (const id of ["bookings", "memberships"]) {
    await run("extension.install", { id, shipped: true }, staff());
  }
  await refreshSchemaRegistry(db.query);
}, 120_000);

describe("what is offered", () => {
  it("offers the rooms a person opened, to anyone, and none that staff keep", async () => {
    const open = await newRoom({ about: "Up to four at a time.", agesFrom: 16 });
    const shut = await newRoom({ bookable: false });
    const floor = await create("bookings.room", { name: unique("Floor ") });
    const shown = await call<{ rooms: { id: string; next: string | null; from: number }[] }>(
      "rooms",
      {},
      visitor(),
    );
    const ids = shown.rooms.map((r) => r.id);
    expect(ids).toContain(open.roomId);
    expect(ids).not.toContain(shut.roomId);
    expect(ids).not.toContain(floor);
    expect(shown.rooms.find((r) => r.id === open.roomId)).toMatchObject({
      about: "Up to four at a time.",
      byPlace: false,
      most: 4,
      ages: { from: 16, to: null },
      from: 30,
      included: false,
      next: expect.any(String),
    });
    const who = await member("shut");
    expect(await book(who, shut.roomId, at(3, 9))).toMatchObject({ reason: "not_found" });
    expect((await refusal(timesOf(as(who), { roomId: shut.roomId }))).inner).toBe("not_found");
  });

  it("says what money its prices are in, to everyone who reads one", async () => {
    await run("order.settings.update", { currency: "AUD" }, staff());
    const { roomId } = await newRoom();
    const who = await member("money");
    const reads = await Promise.all([
      call("rooms", {}, visitor()),
      call("roomTimes", { roomId }, visitor()),
      call("roomCheck", { roomId, startsAt: at(3, 9), people: 1 }, as(who)),
      call("roomSetup", {}, staff()),
      call("roomDay", { roomId }, staff()),
    ]);
    expect(reads.map((r) => (r as { currency?: string | null }).currency)).toEqual(
      Array(reads.length).fill("AUD"),
    );
  });

  it("lets anyone read its prices only while it is open", async () => {
    const priced = (bookable: boolean) => ({
      bookable,
      times: [
        {
          weekdays: ["mon"],
          from: "09:00",
          until: "14:00",
          prices: [{ minutes: 60, price: 15, otherPrice: 25 }],
        },
      ],
    });
    const open = await newRoom(priced(true));
    const shut = await newRoom(priced(false));
    // As a pack's tool reads it for a visitor.
    const tool = { extension: "bookings", tool: "roomTimes" };
    for (const object of ["bookings.roomlength", "bookings.roomprice"]) {
      const { items } = await run<{ items: unknown[] }>("public.list", { object, limit: 100 }, {
        ...visitor(),
        tool,
      } as OutsideInvocationContext);
      expect(JSON.stringify(items)).toContain(open.lengthIds[0]);
      expect(JSON.stringify(items)).not.toContain(shut.lengthIds[0]);
    }
  });

  it("keeps an hour away from a class, with the minutes kept free after a booking", async () => {
    const { roomId } = await newRoom({ keepFree: 15, step: 15 });
    const who = await member("gap");
    expect((await book(who, roomId, at(4, 9))).result).toBe("booked");
    const { all } = await timesOf(visitor(), { roomId, from: at(4, 8) });
    const starts = all.map((t) => t.startsAt);
    expect(starts).not.toContain(at(4, 10));
    expect(starts).toContain(at(4, 10.25));
    // Its own 15 minutes must be free before the next, too.
    expect(starts).not.toContain(at(4, 8));
  });
});

describe("the last place (two phones at once)", () => {
  it("gives it to one, and tells the other what is left", async () => {
    const { roomId } = await newRoom({ byPlace: true, most: 3 });
    const [a, b, c] = [await member("a"), await member("b"), await member("c")];
    const t = at(5, 17);
    expect((await book(a, roomId, t, { people: 2 })).result).toBe("booked");
    const answers = await Promise.all([book(b, roomId, t), book(c, roomId, t)]);
    expect(answers.map((x) => x.result).sort()).toEqual(["booked", "refused"]);
    const missed = answers.find((x) => x.result === "refused");
    expect(missed).toMatchObject({
      reason: "taken",
      message: "That time has just been taken. Pick another.",
    });
    expect(missed?.times?.length).toBeGreaterThan(0);
    expect(missed?.times?.map((x) => x.startsAt)).not.toContain(t);
  });

  it("counts who is there at 5:45, begun at 5:00 and at 5:30", async () => {
    const { roomId } = await newRoom({
      byPlace: true,
      most: 4,
      lengths: [
        { minutes: 15, price: 5, otherPrice: 5 },
        { minutes: 60, price: 20, otherPrice: 20 },
      ],
      step: 15,
    });
    const setup = await call<{
      rooms: { id: string; lengths: { id: string; minutes: number }[] }[];
    }>("roomSetup", {}, staff());
    const lengths = setup.rooms.find((r) => r.id === roomId)?.lengths ?? [];
    const hour = lengths.find((l) => l.minutes === 60)?.id;
    const [a, b] = [await member("five"), await member("halfpast")];
    await book(a, roomId, at(5, 17), { lengthId: hour, people: 2 });
    await book(b, roomId, at(5, 17.5), { lengthId: hour });
    const { all } = await timesOf(visitor(), { roomId, from: at(5, 16.75) });
    const left = Object.fromEntries(all.map((t) => [t.startsAt, t.left]));
    expect([16.75, 17, 17.25, 17.5, 17.75, 18, 18.5].map((h) => left[at(5, h)])).toEqual([
      4, 2, 2, 1, 1, 3, 4,
    ]);
  });
});

describe("classes and rooms", () => {
  it("refuses a class over someone's booking, and says whose it is", async () => {
    const { roomId } = await newRoom();
    const who = await member("priya");
    const day = next(3);
    expect((await book(who, roomId, at(day, 10))).result).toBe("booked");
    const name = (await run<{ displayName: string }>("person.get", { id: who.personId }, staff()))
      .displayName;
    const add = (time: string) =>
      call<{ result: string }>(
        "classAdd",
        {
          name: unique("Yoga "),
          roomId,
          places: 10,
          firstDate: at(0, 0).slice(0, 10),
          times: [{ weekdays: ["wed"], time, length: 60 }],
        },
        staff(),
      );
    const refused = await refusal(add("10:30"));
    expect(refused.message).toContain(name);
    expect((await add("11:00")).result).toBe("added");

    // One class made or moved onto it by itself is refused by the host, and named when moved.
    const type = await create("bookings.classtype", { name: unique("Pilates") });
    const klass = { classType: type, room: roomId, timezone: "UTC", places: 5 };
    const over = await refusal(
      create("bookings.class", { ...klass, startsAt: at(day, 9.5), endsAt: at(day, 10.5) }),
    );
    expect(over.details).toMatchObject({ rule: "room_taken" });
    const early = await create("bookings.class", {
      ...klass,
      startsAt: at(day, 7),
      endsAt: at(day, 8),
    });
    const moved = await refusal(
      call(
        "classMove",
        { classId: early, date: at(day, 0).slice(0, 10), time: "09:30", length: 60, every: false },
        staff(),
      ),
    );
    expect(moved.message).toContain(name);
    // And the other way: nobody books over the class.
    expect(await book(who, roomId, at(day, 7))).toMatchObject({ reason: "taken" });
  });
});

describe("what it costs", () => {
  it("shows $45 before 2 pm on weekdays and $60 after, on each start", async () => {
    const { roomId } = await newRoom({
      lengths: [{ minutes: 60, price: 60, otherPrice: 60, extraPrice: 20 }],
      times: [
        {
          weekdays: ["mon", "tue", "wed", "thu", "fri"],
          from: "00:00",
          until: "14:00",
          prices: [{ minutes: 60, price: 45, otherPrice: 45 }],
        },
      ],
    });
    const tuesday = next(2);
    const saturday = next(6);
    const price = async (days: number, people = 1) =>
      Object.fromEntries(
        (await timesOf(visitor(), { roomId, people, from: at(days, 0) })).all.map((t) => [
          t.startsAt,
          t.price,
        ]),
      );
    const one = await price(tuesday);
    expect(one[at(tuesday, 13.5)]).toBe(45);
    expect(one[at(tuesday, 14)]).toBe(60);
    const two = await price(tuesday, 2);
    expect(two[at(tuesday, 13.5)]).toBe(65);
    expect(two[at(tuesday, 14)]).toBe(80);
    expect((await price(saturday))[at(saturday, 9)]).toBe(60);

    // Moved over 2 pm, what is still to pay follows the new time.
    const who = await member("off peak");
    const booked = await book(who, roomId, at(tuesday, 13), { people: 2, amount: 65 });
    expect(booked).toMatchObject({ result: "booked", owes: 65 });
    const move = { roomBookingId: booked.roomBookingId, startsAt: at(tuesday, 15) };
    expect(await call("moveRoom", { ...move, amount: 65 }, as(who))).toMatchObject({
      reason: "price_changed",
    });
    expect(await call("moveRoom", { ...move, amount: 80 }, as(who))).toMatchObject({
      result: "booked",
      owes: 80,
    });
  });

  it("three prices over a day, one of them past midnight, by the person and half hour", async () => {
    const each = (from: string, until: string, price: number) => ({
      weekdays: [],
      from,
      until,
      prices: [{ minutes: 30, price: null, otherPrice: price }],
    });
    const { roomId } = await newRoom({
      byPlace: true,
      lengths: [{ minutes: 30, otherPrice: 1 }],
      times: [each("23:00", "06:00", 6), each("06:00", "17:00", 9), each("17:00", "23:00", 12)],
    });
    const { all } = await timesOf(visitor(), { roomId, people: 2, from: at(3, 0) });
    const price = Object.fromEntries(all.map((t) => [t.startsAt, t.price]));
    // Two people, each paying for their own place.
    expect([0, 5.5, 6, 16.5, 17, 22.5, 23].map((h) => price[at(3, h)])).toEqual([
      12, 12, 18, 18, 24, 24, 12,
    ]);
  });

  it("is refused when the price has changed, or cannot be paid for at the desk", async () => {
    const { roomId } = await newRoom({ payThere: false });
    const who = await member("card only");
    expect(await book(who, roomId, at(3, 9))).toMatchObject({ reason: "nothing_pays" });
    const free = await newRoom({
      payThere: false,
      lengths: [{ minutes: 30, price: 0, otherPrice: 0 }],
    });
    expect(await book(who, free.roomId, at(3, 9), { amount: 0 })).toMatchObject({
      result: "booked",
      owes: null,
    });
    // Only members buy this one.
    const members = await newRoom({ lengths: [{ minutes: 30, price: 10 }] });
    expect(await book(who, members.roomId, at(3, 11))).toMatchObject({ reason: "nothing_pays" });
  });
});

describe("a plan that includes it", () => {
  it("covers the room, not the extra people, so many a week, and gives one back", async () => {
    const { roomId } = await newRoom({
      lengths: [{ minutes: 45, price: 25, otherPrice: 40, extraPrice: 20 }],
    });
    const other = await newRoom();
    const who = await member("in plan");
    const { membership } = await membershipOf(who.personId, [roomId], 1);
    const monday = next(1);
    const ask = { roomId, startsAt: at(monday, 9), people: 2 };
    expect(await call("roomCheck", ask, as(who))).toMatchObject({
      result: "check",
      holders: [{ id: membership, title: expect.stringContaining("Unlimited"), left: 1, after: 0 }],
      extras: 20,
      alone: 45,
      freeUntil: at(monday, 5),
    });
    const booked = await call("bookRoom", { ...ask, holderId: membership, amount: 20 }, as(who));
    expect(booked).toMatchObject({ result: "booked", owes: 20 });
    // The week's one is used: paid for at the member's price, or another week.
    expect(await call("roomCheck", { roomId, startsAt: at(monday + 1, 9) }, as(who))).toMatchObject(
      { holders: [], usedUp: expect.stringContaining("Unlimited"), alone: 25 },
    );
    expect(await call("bookRoom", { roomId, startsAt: at(monday + 1, 9) }, as(who))).toMatchObject({
      reason: "nothing_pays",
      message: "You have used all the room bookings in your plan for that week.",
    });
    // Another room is not in it.
    expect(
      await call("bookRoom", { roomId: other.roomId, startsAt: at(monday + 1, 9) }, as(who)),
    ).toMatchObject({ reason: "nothing_pays", message: "Your plan does not include this room." });
    // Moved in the week, it stays the week's one. Cancelled, it is theirs to use again.
    const moved = await call(
      "moveRoom",
      { roomBookingId: booked.roomBookingId, startsAt: at(monday + 1, 9) },
      as(who),
    );
    expect(moved).toMatchObject({ result: "booked", owes: 20 });
    expect((await get(BOOKING, booked.roomBookingId as string)).state).toBe("moved");
    expect(await call("cancelRoom", { roomBookingId: moved.roomBookingId }, as(who))).toMatchObject(
      {
        result: "cancelled",
      },
    );
    expect(await call("roomCheck", ask, as(who))).toMatchObject({ holders: [{ left: 1 }] });
  });

  it("counts rooms apart: a class and a room this week, and the class's count is of classes", async () => {
    const { roomId } = await newRoom({ changeMinutes: 0 });
    const who = await member("both this week");
    const { membership } = await membershipOf(who.personId, [roomId], 2, 3);
    // Soon, so both are in the period now runs in (or, late on a Sunday, the next one's).
    const soon = Math.ceil(Date.now() / HOUR) * HOUR + HOUR;
    const type = await create("bookings.classtype", { name: unique("Yoga") });
    const klass = await create("bookings.class", {
      classType: type,
      startsAt: new Date(soon).toISOString(),
      endsAt: new Date(soon + HOUR).toISOString(),
      timezone: "UTC",
      places: 5,
    });
    expect(await call("book", { classId: klass }, as(who))).toMatchObject({ result: "booked" });
    const start = new Date(soon + 2 * HOUR).toISOString();
    expect(
      await call("bookRoom", { roomId, startsAt: start, holderId: membership }, as(who)),
    ).toMatchObject({ result: "booked" });
    const counted = await rawSql.all<{ period: string; used: string }>(
      "SELECT period, used FROM core_allowance_period WHERE record_id = ?",
      membership,
    );
    expect(
      counted.map((c) => `${c.period.includes("@") ? "apart" : "own"} ${c.used}`).sort(),
    ).toEqual(["apart 1", "own 1"]);
    // Whatever day this runs on, both periods are now's.
    await rawSql.run(
      "UPDATE core_allowance_period SET starts_at = now() - interval '1 day', ends_at = now() + interval '1 day' WHERE record_id = ?",
      membership,
    );
    const listed = await run<{ items: { id: string; values: Record<string, unknown> }[] }>(
      "record.list",
      { object: "memberships.membership", limit: 100 },
      staff(),
    );
    expect(listed.items.find((m) => m.id === membership)?.values).toMatchObject({
      used: 1,
      left: 2,
    });
  });
});

describe("the limits, in words", () => {
  it("fits so many, so far ahead, once a day, not two in a row", async () => {
    const { roomId } = await newRoom({ most: 2, mostDay: 1, aheadDays: 7, name: unique("Float ") });
    const who = await member("limits");
    expect(
      await call("roomCheck", { roomId, startsAt: at(2, 9), people: 3 }, as(who)),
    ).toMatchObject({ reason: "too_many_people", message: "It fits 2." });
    expect(await book(who, roomId, at(2, 9), { people: 3 })).toMatchObject({
      reason: "too_many_people",
    });
    expect(await book(who, roomId, at(9, 9))).toMatchObject({
      reason: "too_far_ahead",
      message: "It can be booked up to 7 days ahead. Pick a closer day.",
    });
    expect((await book(who, roomId, at(2, 9))).result).toBe("booked");
    const { all } = await timesOf(as(who), { roomId, from: at(2, 12) });
    expect(all.find((t) => t.startsAt === at(2, 14))?.passes).toBe("in_day");
    expect(await book(who, roomId, at(2, 14))).toMatchObject({
      reason: "in_day",
      message: "It can be booked once a day. Pick another day.",
    });
    // Another room the same day is theirs to book.
    const red = await newRoom();
    expect((await book(who, red.roomId, at(2, 14))).result).toBe("booked");
    const row = await newRoom({ backToBack: false });
    expect((await book(who, row.roomId, at(3, 9))).result).toBe("booked");
    expect(await book(who, row.roomId, at(3, 10))).toMatchObject({ reason: "in_row" });
    const both = await newRoom({ backToBack: true });
    expect((await book(who, both.roomId, at(4, 9))).result).toBe("booked");
    expect((await book(who, both.roomId, at(4, 10))).result).toBe("booked");
  });
});

describe("changing it", () => {
  it("is free until the room says, then neither, and they are told they can still come", async () => {
    const { roomId } = await newRoom({ changeMinutes: 2 * 24 * 60, name: unique("Court ") });
    const who = await member("late");
    const booked = await book(who, roomId, at(1, 23));
    expect(booked).toMatchObject({ result: "booked", freeUntil: null });
    const own = { roomBookingId: booked.roomBookingId };
    expect(await call("cancelRoom", own, as(who))).toMatchObject({
      reason: "too_late",
      message: "Too late to cancel: it starts at 11:00 pm. You can still come.",
    });
    expect(await call("moveRoom", { ...own, startsAt: at(5, 9) }, as(who))).toMatchObject({
      reason: "too_late",
      message: "Too late to move: it starts at 11:00 pm. You can still come.",
    });
    const mine = await call<{ rooms: { id: string; freeUntil: string | null }[] }>(
      "myRooms",
      {},
      as(who),
    );
    expect(mine.rooms).toMatchObject([{ id: booked.roomBookingId, freeUntil: null, owes: 30 }]);
    // Staff still can.
    expect(await call("roomCancelFor", own, staff())).toMatchObject({ result: "cancelled" });
    expect((await call<{ rooms: unknown[] }>("myRooms", {}, as(who))).rooms).toEqual([]);
  });

  it("never reaches someone else's", async () => {
    const { roomId } = await newRoom();
    const [who, stranger] = [await member("owner"), await member("stranger")];
    const booked = await book(who, roomId, at(5, 9));
    const own = { roomBookingId: booked.roomBookingId };
    for (const [tool, input] of [
      ["cancelRoom", own],
      ["moveRoom", { ...own, startsAt: at(5, 11) }],
      ["bookRoom", { roomId, startsAt: at(5, 11), personId: who.personId, payThere: true }],
    ] as const) {
      expect(await call(tool, input, as(stranger))).toMatchObject({ reason: "not_found" });
    }
    expect((await call<{ rooms: unknown[] }>("myRooms", own, as(stranger))).rooms).toEqual([]);
    for (const tool of ["roomDay", "roomSetup"]) {
      expect((await refusal(call(tool, {}, as(stranger)))).code).toBeTruthy();
    }
    expect((await get(BOOKING, booked.roomBookingId as string)).state).toBe("booked");
  });
});

describe("ages", () => {
  it("a child cannot book a 16 and over sauna, and a parent cannot book it for them", async () => {
    const { roomId } = await newRoom({ agesFrom: 16 });
    const born = (years: number) => {
      const day = new Date();
      day.setUTCFullYear(day.getUTCFullYear() - years);
      return day.toISOString().slice(0, 10);
    };
    const birth = (personId: string, birthDate: string) =>
      run("person.birthDate.set", { personId, birthDate }, staff());
    const child = await member("leo");
    await birth(child.personId, born(9));
    const parent = await member("parent");
    await birth(parent.personId, born(40));
    await run(
      "person.link.add",
      { guardianId: parent.personId, dependantId: child.personId },
      staff(),
    );
    expect(await book(child, roomId, at(3, 9))).toMatchObject({ reason: "ages" });
    expect(await book(parent, roomId, at(3, 9), { personId: child.personId })).toMatchObject({
      reason: "ages",
    });
    expect((await book(parent, roomId, at(3, 9))).result).toBe("booked");
    // A room with no ages is theirs to book for the child.
    const court = await newRoom();
    const booked = await book(parent, court.roomId, at(3, 9), { personId: child.personId });
    expect(booked.result).toBe("booked");
    expect(await get(BOOKING, booked.roomBookingId as string)).toMatchObject({
      person: child.personId,
      madeBy: parent.personId,
    });
    // Where a parent signs first, the refusal comes back as it is, for the screen to answer.
    await run("ages.updateSettings", { parentSigns: true }, staff());
    try {
      const again = () => book(parent, court.roomId, at(4, 9), { personId: child.personId });
      await expect(again()).rejects.toMatchObject({
        details: { details: { rule: "guardian_signs", personId: child.personId, self: false } },
      });
      await run(
        "me.family.sign",
        { personId: child.personId, typedName: "Fixture Parent", relationship: "Mother" },
        as(parent),
      );
      expect((await again()).result).toBe("booked");
    } finally {
      await run("ages.updateSettings", { parentSigns: false }, staff());
    }
  });
});

describe("on hold, or limited in what they can book", () => {
  it("binds rooms too, and staff go on with the code and a reason", async () => {
    const { roomId } = await newRoom({ mostDay: null, mostWeek: null });
    const other = await newRoom({ mostDay: null, mostWeek: null });
    const who = await member("held");
    const kept = await book(who, roomId, at(5, 9));
    await run("person.hold.start", { personId: who.personId }, staff());
    expect(await book(who, roomId, at(5, 12))).toMatchObject({ reason: "on_hold" });
    const ask = { roomId, personId: who.personId, startsAt: at(5, 12), minutes: 60, pays: "there" };
    const refused = await call("roomFor", { ...ask, sure: true }, staff());
    expect(refused).toMatchObject({ reason: "on_hold", code: "person_on_hold" });
    // A rule they were not shown stays in the way, and so does a hold with no reason.
    for (const anyway of [{ rules: ["ages"], reason: "Rehab" }, { rules: ["person_on_hold"] }]) {
      const again = await call("roomFor", { ...ask, sure: true, anyway }, staff()).catch(
        () => null,
      );
      expect(again?.result).not.toBe("booked");
    }
    const anyway = { rules: ["person_on_hold"], reason: "Rehab with a coach" };
    const booked = await call("roomFor", { ...ask, sure: true, anyway }, staff());
    expect(await get(BOOKING, booked.roomBookingId as string)).toMatchObject({
      anywayRules: ["person_on_hold"],
      anywayReason: "Rehab with a coach",
    });
    // Moving the one they had is asked about in the same way.
    const move = { roomBookingId: kept.roomBookingId, startsAt: at(5, 15), sure: true };
    expect(await call("roomMoveFor", move, staff())).toMatchObject({ code: "person_on_hold" });
    expect(await call("roomMoveFor", { ...move, anyway }, staff())).toMatchObject({
      result: "booked",
    });

    const limited = await member("limited");
    await run(
      "person.limit.set",
      { personId: limited.personId, only: [{ object: "bookings.room", id: roomId }] },
      staff(),
    );
    expect(await book(limited, other.roomId, at(6, 9))).toMatchObject({ reason: "limited" });
    expect((await book(limited, roomId, at(6, 9))).result).toBe("booked");
  });

  it("is lost in a suspension, and booked again with what was paid when that is taken back", async () => {
    const { roomId, lengthIds } = await newRoom();
    const who = await member("suspended");
    const ask = { roomId, lengthId: lengthIds[0], personId: who.personId, startsAt: at(6, 9) };
    const booked = await call("roomFor", { ...ask, pays: "there", sure: true }, staff());
    const id = booked.roomBookingId as string;
    await call("roomPaid", { roomBookingId: id }, staff());
    const { id: warning } = await run<{ id: string }>(
      "warning.give",
      {
        personId: who.personId,
        does: "suspend",
        bookings: "lose",
        bookingIds: [id],
        message: "Told.",
      },
      staff(),
    );
    expect((await get(BOOKING, id)).state).toBe("lost");
    const { bookings } = await run<{ bookings: { object: string; id: string }[] }>(
      "warning.takeBack",
      { id: warning },
      staff(),
    );
    expect(bookings).toMatchObject([{ object: BOOKING, id }]);
    const again = await run<{ id: string }>(
      "warning.giveBack",
      { id: warning, object: BOOKING, bookingId: id },
      staff(),
    );
    const [was, now] = [await get(BOOKING, id), await get(BOOKING, again.id)];
    expect(was.state).toBe("cancelled_by_us");
    for (const field of ["room", "startsAt", "endsAt", "person", "amount", "paidAt"]) {
      expect(now[field], field).toEqual(was[field]);
    }
    expect(now).toMatchObject({ state: "booked", person: who.personId });
  });
});

describe("at the desk", () => {
  it("books someone in, says what it passes, takes the money and shows the day", async () => {
    const { roomId, lengthIds } = await newRoom({ aheadDays: 2, mostDay: 1 });
    const who = await member("desk");
    const ask = { roomId, lengthId: lengthIds[0], personId: who.personId, startsAt: at(6, 9) };
    const warned = await call("roomFor", { ...ask, pays: "there" }, staff());
    expect(warned).toMatchObject({
      result: "ask",
      warnings: ["Customers can only book 2 days ahead."],
    });
    const booked = await call("roomFor", { ...ask, pays: "there", sure: true }, staff());
    expect(booked).toMatchObject({ result: "booked", owes: 30 });
    expect(
      await call("roomFor", { ...ask, pays: "there", sure: true, startsAt: at(6, 9.5) }, staff()),
    ).toMatchObject({ reason: "taken", message: expect.stringContaining("has the room then") });
    expect(
      await call("roomFor", { ...ask, startsAt: at(6, 12), sure: true }, staff()),
    ).toMatchObject({ reason: "nothing_pays", message: "Their plan does not include this room." });
    const own = { roomBookingId: booked.roomBookingId };
    expect(await call("roomPaid", own, staff())).toMatchObject({ result: "saved" });
    interface Day {
      rooms: { id: string; items: Record<string, unknown>[] }[];
    }
    const day = await call<Day>("roomDay", { date: at(6, 0).slice(0, 10), roomId }, staff());
    expect(day.rooms[0]?.items).toMatchObject([
      { kind: "booking", id: booked.roomBookingId, personId: who.personId, owes: null, paid: true },
    ]);
    const moved = await call("roomMoveFor", { ...own, startsAt: at(6, 15), sure: true }, staff());
    expect(moved).toMatchObject({ result: "booked", owes: null });
    expect(await call("roomCancelFor", { roomBookingId: moved.roomBookingId }, staff())).toEqual({
      result: "cancelled",
      roomBookingId: moved.roomBookingId,
      paid: true,
      refund: false,
    });
  });

  it("keeps a room for a party: shows who is booked, cancels them when told to, and opens it", async () => {
    const { roomId } = await newRoom();
    const who = await member("party");
    const booked = await book(who, roomId, at(6, 10));
    const block = { roomId, startsAt: at(6, 9), endsAt: at(6, 13), reason: "A private party" };
    const affected = await call("roomBlock", block, staff());
    expect(affected.bookings).toMatchObject([{ roomBookingId: booked.roomBookingId }]);
    expect((await get(BOOKING, booked.roomBookingId as string)).state).toBe("booked");
    // Cancelled by them, and booked by someone else, since: as many as shown, but not the one shown.
    const next = await member("since");
    const shown = [booked.roomBookingId];
    await call("cancelRoom", { roomBookingId: booked.roomBookingId }, as(who));
    const since = await book(next, roomId, at(6, 10));
    const again = await call("roomBlock", { ...block, cancel: shown }, staff());
    expect(again).toMatchObject({
      result: "affected",
      bookings: [{ roomBookingId: since.roomBookingId }],
    });
    expect((await get(BOOKING, since.roomBookingId as string)).state).toBe("booked");
    const cancel = [...shown, since.roomBookingId];
    const done = await call("roomBlock", { ...block, cancel }, staff());
    expect(done).toMatchObject({ result: "blocked", cancelled: 1 });
    expect(await get(BOOKING, since.roomBookingId as string)).toMatchObject({
      state: "cancelled_by_us",
      cancelledReason: "A private party",
    });
    expect(await book(who, roomId, at(6, 11))).toMatchObject({ reason: "taken" });
    await call("roomUnblock", { blockId: done.blockId }, staff());
    expect((await book(who, roomId, at(6, 11))).result).toBe("booked");
  });
});

describe("the door, for a room someone booked (ADR 2291)", () => {
  const CODE = "4827";
  const keys = personCodeKeys("test-auth-secret-for-the-door");
  const clock = (now: string) => ({ clock: () => new Date(now), personCodes: keys });
  interface Says {
    code: string | null;
    reason: { code: string; words: string; step: string } | null;
  }
  const door = (who: CustomerPrincipal, now: string) =>
    run<Says>("me.getIn.code", {}, { ...as(who), ...clock(now) });
  const checkIn = (personId: string, now: string, more: Record<string, unknown> = {}) =>
    run<{ result: string; reason: { code: string } | null; ticked: { id: string } | null }>(
      "visit.checkIn",
      { personId, ...more },
      staff(clock(now)),
    );
  const visits = (personId: string) =>
    rawSql.all<{ record_id: string | null; object_type: string | null }>(
      "SELECT record_id, object_type FROM core_visit WHERE person_id = ?",
      personId,
    );
  const state = async (id: string | undefined) => (await get(BOOKING, id as string)).state;

  beforeAll(async () => {
    await run("door.code.set", { code: CODE }, staff(clock(at(0, 0))));
    await run("door.settings.update", { way: "code", aloneAge: null }, staff(clock(at(0, 0))));
  });

  it("opens from 15 minutes before until it ends, for the person it is for and nobody else", async () => {
    const { roomId } = await newRoom({ lengths: [{ minutes: 60, price: 0, otherPrice: 0 }] });
    const [who, other] = [await member("door"), await member("not theirs")];
    // For two: the second person has no name on the booking, so no code of their own.
    expect(await book(who, roomId, at(4, 9), { people: 2 })).toMatchObject({ result: "booked" });
    expect((await door(who, at(4, 8.5))).code).toBeNull();
    expect((await door(who, at(4, 8.75))).code).toBe(CODE);
    expect((await door(who, at(4, 9.9))).code).toBe(CODE);
    expect((await door(who, at(4, 10))).code).toBeNull();
    expect(await door(other, at(4, 9))).toMatchObject({ code: null, reason: { code: "no_plan" } });
  });

  it("a parent who books for a child gets no code from it: it is the child's", async () => {
    const { roomId } = await newRoom({ lengths: [{ minutes: 60, price: 0, otherPrice: 0 }] });
    const [who, parent] = [await member("booked for"), await member("booker")];
    const made = await book(who, roomId, at(4, 9));
    await rawSql.run(
      "UPDATE x_bookings_roombooking SET made_by = ? WHERE id = ?",
      parent.personId,
      made.roomBookingId,
    );
    expect((await door(who, at(4, 9))).code).toBe(CODE);
    expect((await door(parent, at(4, 9))).code).toBeNull();
  });

  it("stays shut once it is cancelled, by them or by the business, or moved", async () => {
    const { roomId } = await newRoom({ lengths: [{ minutes: 60, price: 0, otherPrice: 0 }] });
    const who = await member("cancels");
    const first = await book(who, roomId, at(4, 9));
    await call("cancelRoom", { roomBookingId: first.roomBookingId }, as(who));
    expect(await door(who, at(4, 9))).toMatchObject({ code: null, reason: { code: "no_plan" } });
    const second = await book(who, roomId, at(4, 9));
    await call("roomCancelFor", { roomBookingId: second.roomBookingId }, staff());
    expect((await door(who, at(4, 9))).code).toBeNull();
    const third = await book(who, roomId, at(4, 9));
    await call("moveRoom", { roomBookingId: third.roomBookingId, startsAt: at(4, 14) }, as(who));
    expect((await door(who, at(4, 9))).code).toBeNull();
    expect((await door(who, at(4, 14))).code).toBe(CODE);
  });

  it("stays shut while there is money to pay, says so, and opens once the desk has it", async () => {
    const { roomId } = await newRoom();
    const who = await member("unpaid");
    const booked = await book(who, roomId, at(4, 9));
    expect(booked).toMatchObject({ result: "booked", owes: 30 });
    const said = await door(who, at(4, 9));
    expect(said).toMatchObject({ code: null, reason: { code: "owing", step: "message" } });
    expect(said.reason?.words).toMatch(/^Pay for Sauna .* at the desk to get in\.$/);
    // At the desk too, until someone on the staff takes it or lets them past.
    expect(await checkIn(who.personId, at(4, 9))).toMatchObject({
      result: "refused",
      reason: { code: "owing" },
    });
    expect(await visits(who.personId)).toEqual([]);
    await call("roomPaid", { roomBookingId: booked.roomBookingId }, staff());
    expect((await door(who, at(4, 9))).code).toBe(CODE);
    await call("roomPaid", { roomBookingId: booked.roomBookingId, paid: false }, staff());
    expect((await door(who, at(4, 9))).code).toBeNull();
  });

  it("extra people still to pay for keep it shut, though the plan includes the room", async () => {
    const { roomId } = await newRoom({
      lengths: [{ minutes: 60, price: 25, otherPrice: 40, extraPrice: 20 }],
    });
    const who = await member("extras");
    const { membership, plan } = await membershipOf(who.personId, [roomId], 5);
    const ask = { roomId, startsAt: at(4, 9), people: 2, holderId: membership, amount: 20 };
    expect(await call("bookRoom", ask, as(who))).toMatchObject({ result: "booked", owes: 20 });
    const only = { object: "memberships.plan", id: plan };
    await run(
      "door.settings.update",
      { plans: [{ ...only, getsIn: "bookings" }] },
      staff(clock(at(0, 0))),
    );
    expect((await door(who, at(4, 9))).reason).toMatchObject({ code: "owing" });
    expect((await door(who, at(4, 8))).reason).toMatchObject({
      code: "bookings_only",
      step: "message",
      words: expect.stringMatching(/^Pay for .* at the desk\. The door then opens for you from/),
    });
    // A plan that gets them in by itself still does.
    await run(
      "door.settings.update",
      { plans: [{ ...only, getsIn: "open", alone: true }] },
      staff(clock(at(0, 0))),
    );
    expect((await door(who, at(4, 9))).code).toBe(CODE);
  });

  it("checking in ticks it: one visit, the room still theirs, and it can be unticked", async () => {
    const { roomId } = await newRoom();
    const who = await member("comes");
    const { membership } = await membershipOf(who.personId, [roomId], 1);
    const booked = await call(
      "bookRoom",
      { roomId, startsAt: at(4, 9), holderId: membership },
      as(who),
    );
    const id = booked.roomBookingId as string;
    expect((await door(who, at(4, 8.8))).code).toBe(CODE);
    expect(await checkIn(who.personId, at(4, 8.9))).toMatchObject({
      result: "checked_in",
      ticked: { id },
    });
    expect(await state(id)).toBe("attended");
    expect(await visits(who.personId)).toEqual([{ record_id: id, object_type: BOOKING }]);
    expect((await door(who, at(4, 9.5))).code).toBe(CODE);
    expect(await visits(who.personId)).toHaveLength(1);
    // The room and the week's use stay theirs; it is not the member's, or a block's, to cancel.
    const next = await member("after them");
    expect(await book(next, roomId, at(4, 9))).toMatchObject({ reason: "taken" });
    expect(await call("roomCheck", { roomId, startsAt: at(4, 13) }, as(who))).toMatchObject({
      holders: [],
    });
    expect(await call("cancelRoom", { roomBookingId: id }, as(who))).toMatchObject({
      reason: "not_booked",
    });
    const block = { roomId, startsAt: at(4, 9), endsAt: at(4, 12), reason: "Cleaning" };
    expect(await call("roomBlock", { ...block, cancel: [id] }, staff())).toMatchObject({
      result: "refused",
      message: expect.stringContaining("is here for it"),
    });
    const values = { state: "booked" };
    await run("record.update", { object: BOOKING, id, values }, staff(clock(at(4, 9.5))));
    expect(await state(id)).toBe("booked");
  });

  it("is not ticked by staff before the door opens for it", async () => {
    const { roomId } = await newRoom({ lengths: [{ minutes: 60, price: 0, otherPrice: 0 }] });
    const who = await member("early");
    const booked = await book(who, roomId, at(4, 9));
    const ask = { object: BOOKING, id: booked.roomBookingId, values: { state: "attended" } };
    await expect(run("record.update", ask, staff(clock(at(4, 8))))).rejects.toThrow();
    await run("record.update", ask, staff(clock(at(4, 8.75))));
    expect(await visits(who.personId)).toEqual([
      { record_id: booked.roomBookingId, object_type: BOOKING },
    ]);
  });
});

describe("setting one up", () => {
  it("saves it again as it is, and says why a change does not fit what is booked", async () => {
    const { roomId } = await newRoom({ byPlace: true, most: 3 });
    interface Setup {
      rooms: (Record<string, unknown> & { id: string; soon: number })[];
    }
    const read = async () =>
      (await call<Setup>("roomSetup", {}, staff())).rooms.find((r) => r.id === roomId);
    const before = await read();
    const {
      id: _id,
      exclusive: _exclusive,
      soon: _soon,
      photo: _photo,
      ...as_is
    } = before as Record<string, unknown>;
    await call("roomSave", { ...as_is, roomId }, staff());
    expect(await read()).toEqual(before);
    const who = await member("three");
    expect((await book(who, roomId, at(3, 9), { people: 3 })).result).toBe("booked");
    expect((await read())?.soon).toBe(1);
    const small = await refusal(call("roomSave", { ...as_is, roomId, most: 2 }, staff()));
    expect(small.message).toContain("More people than that are booked");
    expect((await read())?.most).toBe(3);
    const machine = await refusal(
      call(
        "roomSave",
        { ...as_is, roomId },
        staff({ actor: "assistant", origin: { surface: "assistant" } }),
      ),
    );
    expect(machine.code).toBeTruthy();
  });
});

// Last: from here the business has two locations, and a class or a room must say which.
describe("more than one location (stage 168)", () => {
  it("is not in a plan that does not work where the room is", async () => {
    const { roomId } = await newRoom();
    const { items } = await run<{ items: { object: string; id: string }[] }>(
      "location.plans",
      {},
      staff(),
    );
    const { id: there } = await run<{ id: string }>(
      "location.create",
      {
        name: unique("Harbour Road "),
        plans: items.map((p) => ({ object: p.object, id: p.id, works: true })),
      },
      staff(),
    );
    await run(
      "record.update",
      { object: "bookings.room", id: roomId, values: { location: there } },
      staff(),
    );
    const [home, every] = [await member("home only"), await member("everywhere")];
    await membershipOf(home.personId, [roomId], null, null, "home");
    await membershipOf(every.personId, [roomId]);
    const ask = { roomId, startsAt: at(next(3), 9) };
    expect(await call("roomCheck", ask, as(home))).toMatchObject({ holders: [], alone: 20 });
    expect(await call("roomCheck", ask, as(every))).toMatchObject({ holders: [{ left: null }] });
  });
});

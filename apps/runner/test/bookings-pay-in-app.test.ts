// Stage 171 (ADRs 2310 to 2312) on the shipped packs: a room, a one to one and a class paid for by
// card in the phone app, in the real host and sandbox, with the real payments gatekeeper and its
// fake provider (never a real one):
//   - each is held while it is paid for, and booked once by the provider's verified payment, even
//     when the app closed on the payment page;
//   - it is the member's to see in their bookings, paid, with nothing owed at the desk;
//   - a plan that covers a room pays for them, and the card only for the people they bring;
//   - picking another time lets the first one go; not paid in time, it is open to everyone again;
//   - moved, its payment goes with it, and cancelled in time its money is owed back, once;
//   - a video one to one and an online place are never sold in the app;
//   - at another location it costs what that location charges, and a plan that works only at home
//     does not pay there; a level, an age and a parent's signature are asked before a place is held;
//   - the gear is on the one payment and goes back with it; the weeks after are never a payment;
//   - a parent pays for their child's.
import {
  type ActingUser,
  type CustomerPrincipal,
  type InvocationContext,
  MAIN_LOCATION_ID,
  type OutsideInvocationContext,
  refreshSchemaRegistry,
  runRepeatsDue,
} from "@composable-os/core";
import { env } from "@composable-os/db/testing/env";
import { beforeAll, describe, expect, it } from "vitest";
import { integrationRuntime } from "../src/integrations/runtime.ts";
import Runner from "../src/runner.ts";
import { setPreset } from "./automation-fixture.ts";
import { rawSql } from "./database.ts";
import { executionContext } from "./execution-context.ts";
import {
  createAdmin,
  createMonthlyPlan,
  db,
  newCustomer,
  refusal,
  run,
  unique,
} from "./helpers.ts";
import { waitDelivered } from "./jobs.ts";
import { levelsHost as shippedHost } from "./pack-files.ts";

const integrations = integrationRuntime(env);
const runner = new Runner(executionContext(), env as unknown as Env);
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const MINUTE = 60_000;
const ROOM_BOOKING = "bookings.roombooking";
const APPOINTMENT = "bookings.appointment";
const BOOKING = "bookings.booking";

let admin: ActingUser;
const staff = (extra: Partial<InvocationContext> = {}): InvocationContext => ({
  actor: "human",
  user: admin,
  origin: { surface: "ui" },
  db,
  integrations,
  extensionHost: shippedHost,
  ...extra,
});
const as = (principal: CustomerPrincipal): OutsideInvocationContext => ({
  principal,
  db,
  integrations,
  extensionHost: shippedHost,
});

interface Answer {
  result: string;
  reason?: string;
  orderId?: string;
  total?: number;
  expiresAt?: string | null;
  roomBookingId?: string;
  appointmentId?: string;
  bookingId?: string;
  owes?: number | null;
  paid?: number | null;
}
const call = <T = Answer>(
  name: string,
  input: Record<string, unknown>,
  ctx: InvocationContext | OutsideInvocationContext,
) => run<T>(`x.bookings.${name}`, input, ctx);
const create = async (object: string, values: Record<string, unknown>) =>
  (await run<{ id: string }>("record.create", { object, values }, staff())).id;
const get = async (object: string, id: string) =>
  (await run<{ values: Record<string, unknown> }>("record.get", { object, id }, staff())).values;
const member = async (label: string) =>
  (await newCustomer(staff(), label, { domain: "inapp.test" })).principal;
/** `hour` o'clock on the day `days` from today, UTC. */
const at = (days: number, hour: number) =>
  new Date(Math.floor(Date.now() / DAY) * DAY + days * DAY + hour * HOUR).toISOString();

async function newRoom(values: Record<string, unknown> = {}) {
  return (
    await call<{ roomId: string }>(
      "roomSave",
      {
        name: unique("Squash court "),
        bookable: true,
        most: 4,
        mostDay: null,
        backToBack: true,
        // Not at the desk: a card in the app is the only way for somebody with no plan.
        payThere: false,
        lengths: [{ minutes: 60, price: 20, otherPrice: 45 }],
        location: MAIN_LOCATION_ID,
        ...values,
      },
      staff(),
    )
  ).roomId;
}
const holdRoom = (who: CustomerPrincipal, roomId: string, startsAt: string, more: object = {}) =>
  call("bookRoom", { roomId, startsAt, payNow: true, ...more }, as(who));

/** Opens the payment page the app would, and pays on it (or leaves it, `cancel`). */
async function onThePage(who: CustomerPrincipal, orderId: string, outcome: "pay" | "cancel") {
  const opened = await run<{ next: string; url: string; amount: number }>(
    "order.payInApp",
    { id: orderId },
    as(who),
  );
  expect(opened.next).toBe("page");
  const answer = await runner.gatekeeperFetch(
    "payments",
    new Request(opened.url, {
      method: "POST",
      body: new URLSearchParams({ outcome }),
      redirect: "manual",
    }),
  );
  expect(answer.status).toBe(303);
  return opened.amount;
}
const stateOf = async (who: CustomerPrincipal, orderId: string) =>
  (await run<{ state: string }>("order.inAppState", { id: orderId }, as(who))).state;
const until = (object: string, id: string, state: string) =>
  waitDelivered(async () => expect((await get(object, id)).state).toBe(state), {
    timeout: 15_000,
  });
const owedBack = (orderId: string) =>
  rawSql.all<{ entered: string }>(
    "SELECT entered FROM core_sellable_refund_due WHERE order_id = ?",
    orderId,
  );
const expire = (minutes: number) =>
  run(
    "order.expireDue",
    {},
    staff({ actor: "automation", clock: () => new Date(Date.now() + minutes * MINUTE) }),
  );
const mine = async (who: CustomerPrincipal, id: string) =>
  (
    await call<{
      rooms: { id: string; state: string; owes: number | null; paid: number | null }[];
    }>("myRooms", {}, as(who))
  ).rooms.find((b) => b.id === id);

beforeAll(async () => {
  admin = await createAdmin();
  await setPreset("balanced");
  await refreshSchemaRegistry(db.query);
  for (const id of ["bookings", "memberships", "levels"]) {
    await run("extension.install", { id, shipped: true }, staff());
  }
  await refreshSchemaRegistry(db.query);
  await run(
    "order.settings.update",
    { currency: "AUD", returnOrigins: ["https://gym.test"] },
    staff(),
  );
  await run("integration.setVendor", { vendor: "payments", enabled: true }, staff());
  const payments = await run<{ connection: { id: string } }>(
    "connection.create",
    { vendor: "payments", scope: "org" },
    staff(),
  );
  await run(
    "connection.bindResource",
    { id: payments.connection.id, url: "payments://merchant/fake" },
    staff(),
  );
}, 120_000);

/** Their membership of a plan, as the pack gives one. */
const membership = (who: CustomerPrincipal, plan: string, more: object = {}) =>
  run(
    "record.create",
    {
      object: "memberships.membership",
      values: {
        title: "Unlimited",
        person: who.personId,
        plan,
        per: "week",
        from: at(-1, 0),
        ...more,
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

/** A one to one with one coach, on shift for 40 days. */
async function service(values: Record<string, unknown> = {}) {
  const user = await createAdmin();
  const coach = await create("bookings.staffmember", {
    name: unique("Tess Walker "),
    user: user.id,
  });
  await rawSql.run(
    "INSERT INTO core_staff_hours (id, account_id, kind, starts_at, ends_at, zone, set_by, set_at) VALUES (?, ?, 'extra', ?, ?, 'UTC', ?, ?)",
    unique("hrs_"),
    user.id,
    at(0, 0),
    at(40, 0),
    admin.id,
    new Date().toISOString(),
  );
  const saved = await call<{ serviceId: string }>(
    "oneToOneSave",
    {
      title: unique("Personal training "),
      lengths: [{ minutes: 30, price: 45 }],
      staff: [{ staffMemberId: coach }],
      payThere: false,
      online: true,
      ...values,
    },
    staff(),
  );
  return { serviceId: saved.serviceId, coach };
}

/** A yoga class at $24 with one place. */
async function klass(values: Record<string, unknown> = {}) {
  const type = await create("bookings.classtype", { name: unique("Yoga "), dropInPrice: 24 });
  return create("bookings.class", {
    classType: type,
    startsAt: at(2, 9),
    endsAt: at(2, 10),
    timezone: "UTC",
    places: 1,
    location: MAIN_LOCATION_ID,
    ...values,
  });
}
const pay = (who: CustomerPrincipal, classId: string, more: object = {}) =>
  call("book", { classId, payNow: true, ...more }, as(who));

describe("a room", () => {
  it("is held while it is paid for, booked once by the payment, and theirs to see", async () => {
    const priya = await member("priya");
    const court = await newRoom();
    const starts = at(3, 17);
    const held = await holdRoom(priya, court, starts, { amount: 45 });
    expect(held).toMatchObject({ result: "pending", total: 4_500 });
    const id = held.roomBookingId as string;
    const orderId = held.orderId as string;
    // Nobody else gets it meanwhile.
    expect(await holdRoom(await member("leo"), court, starts)).toMatchObject({
      result: "refused",
      reason: "taken",
    });
    expect(await mine(priya, id)).toMatchObject({ state: "pending", orderId });

    // They close the page without paying: still held, still to pay.
    await onThePage(priya, orderId, "cancel");
    expect(await stateOf(priya, orderId)).toBe("to_pay");
    expect((await get(ROOM_BOOKING, id)).state).toBe("pending");

    // Paid on the page with the app closed: the provider's word books it.
    expect(await onThePage(priya, orderId, "pay")).toBe(4_500);
    await until(ROOM_BOOKING, id, "booked");
    expect(await stateOf(priya, orderId)).toBe("paid");
    expect(await mine(priya, id)).toMatchObject({ state: "booked", paid: 45, owes: null });
    const row = await get(ROOM_BOOKING, id);
    expect(row.paidAt).toBeTruthy();
    expect(row.holder ?? null).toBeNull();
  });

  it("moved, its payment goes with it; cancelled in time, the money is owed back once", async () => {
    const priya = await member("mover");
    const court = await newRoom();
    const held = await holdRoom(priya, court, at(4, 10));
    const orderId = held.orderId as string;
    await onThePage(priya, orderId, "pay");
    await until(ROOM_BOOKING, held.roomBookingId as string, "booked");
    const moved = await call(
      "moveRoom",
      { roomBookingId: held.roomBookingId, startsAt: at(5, 11) },
      as(priya),
    );
    expect(moved.result).toBe("booked");
    const now = moved.roomBookingId as string;
    expect(await mine(priya, now)).toMatchObject({ state: "booked", paid: 45, owes: null });
    expect(await owedBack(orderId)).toEqual([]);
    expect((await call("cancelRoom", { roomBookingId: now }, as(priya))).result).toBe("cancelled");
    expect((await get(ROOM_BOOKING, now)).state).toBe("cancelled");
    expect(await owedBack(orderId)).toEqual([{ entered: "cancelled" }]);
  });

  it("another time lets the first go, and one not paid for in time is open again", async () => {
    const priya = await member("chooser");
    const court = await newRoom();
    const first = await holdRoom(priya, court, at(6, 9));
    const second = await holdRoom(priya, court, at(6, 12));
    expect(second.result).toBe("pending");
    expect((await get(ROOM_BOOKING, first.roomBookingId as string)).state).toBe("expired");
    expect(await stateOf(priya, first.orderId as string)).toBe("gone");
    await expire(11);
    expect((await get(ROOM_BOOKING, second.roomBookingId as string)).state).toBe("expired");
    expect((await holdRoom(await member("next"), court, at(6, 12))).result).toBe("pending");
  });

  it("is kept for as long as the gym says", async () => {
    await run(
      "extensionSettings.update",
      { extension: "bookings", values: { payHoldMinutes: 25 } },
      staff(),
    );
    try {
      const held = await holdRoom(await member("slow"), await newRoom(), at(7, 9));
      const minutes = (Date.parse(held.expiresAt as string) - Date.now()) / MINUTE;
      expect(minutes).toBeGreaterThan(24);
      expect(minutes).toBeLessThanOrEqual(25);
    } finally {
      await run(
        "extensionSettings.update",
        { extension: "bookings", values: { payHoldMinutes: 10 } },
        staff(),
      );
    }
  });

  it("covered by a plan: the card pays only for the people they bring", async () => {
    const priya = await member("plan");
    const court = await newRoom({
      lengths: [{ minutes: 60, price: 20, otherPrice: 45, extraPrice: 5 }],
    });
    const plan = await createMonthlyPlan(staff(), {
      title: unique("Unlimited "),
      price: 60,
      status: "on_sale",
    });
    await run(
      "x.memberships.roomPlansSave",
      { roomId: court, plans: [{ id: plan, uses: 2 }] },
      staff(),
    );
    await membership(priya, plan);
    const check = await call<{ holders: { id: string; left: number }[]; extras: number }>(
      "roomCheck",
      { roomId: court, startsAt: at(8, 9), people: 3 },
      as(priya),
    );
    const holderId = check.holders[0]?.id as string;
    expect(check).toMatchObject({ extras: 10, holders: [{ left: 2 }] });
    const held = await holdRoom(priya, court, at(8, 9), { people: 3, holderId, amount: 10 });
    expect(held).toMatchObject({ result: "pending", total: 1_000 });
    await onThePage(priya, held.orderId as string, "pay");
    await until(ROOM_BOOKING, held.roomBookingId as string, "booked");
    expect((await get(ROOM_BOOKING, held.roomBookingId as string)).holder).toBe(holderId);
    // By themselves there is nothing to pay: booked at once, on the plan's last use.
    const alone = await holdRoom(priya, court, at(8, 12), { holderId, amount: 0 });
    expect(alone.result).toBe("booked");
    // Given back when it was held and never paid for.
    const left = async () =>
      (
        await call<{ holders: { left: number }[] }>(
          "roomCheck",
          { roomId: court, startsAt: at(8, 15) },
          as(priya),
        )
      ).holders[0]?.left ?? 0;
    expect(await left()).toBe(0);
  });

  it("is refused when the price they were shown has changed", async () => {
    expect(
      await holdRoom(await member("stale"), await newRoom(), at(9, 9), { amount: 30 }),
    ).toMatchObject({ result: "refused", reason: "price_changed" });
  });
});

describe("the desk and a room paid for by card", () => {
  const paidRoom = async (label: string, room: string, startsAt: string) => {
    const who = await member(label);
    const held = await holdRoom(who, room, startsAt);
    const id = held.roomBookingId as string;
    await onThePage(who, held.orderId as string, "pay");
    await until(ROOM_BOOKING, id, "booked");
    return { who, id, orderId: held.orderId as string };
  };

  it("cannot mark it unpaid or paid, and cancelling says the refund waits, not to give it back", async () => {
    const court = await newRoom();
    const { id, orderId } = await paidRoom("card", court, at(10, 9));
    const { paidAt } = await get(ROOM_BOOKING, id);
    for (const paid of [false, true]) {
      expect(await call("roomPaid", { roomBookingId: id, paid }, staff())).toMatchObject({
        result: "refused",
        message: "This one was paid by card in the app. Cancel the booking to give the money back.",
      });
    }
    expect((await get(ROOM_BOOKING, id)).paidAt).toBe(paidAt);
    const day = await call<{ rooms: { items: object[] }[] }>(
      "roomDay",
      { date: at(10, 9).slice(0, 10), roomId: court },
      staff(),
    );
    expect(day.rooms[0]?.items).toMatchObject([{ id, paid: true, byCard: true, owes: null }]);
    expect(await call("roomCancelFor", { roomBookingId: id }, staff())).toEqual({
      result: "cancelled",
      roomBookingId: id,
      paid: false,
      refund: true,
    });
    expect(await owedBack(orderId)).toEqual([{ entered: "cancelled_by_us" }]);
  });

  it("while it is being paid for, it is not marked, moved or cancelled, and says who and until when", async () => {
    const priya = await member("busy");
    const held = await holdRoom(priya, await newRoom(), at(10, 12));
    const own = { roomBookingId: held.roomBookingId };
    for (const [tool, input] of [
      ["roomPaid", own],
      ["roomCancelFor", own],
      ["roomMoveFor", { ...own, startsAt: at(10, 15), sure: true }],
    ] as const) {
      expect(await call(tool, input, staff()), tool).toMatchObject({
        result: "refused",
        reason: "being_paid",
        message: expect.stringMatching(
          / is paying for it in the app now\. It is kept for them until /,
        ),
      });
    }
    expect((await get(ROOM_BOOKING, held.roomBookingId as string)).state).toBe("pending");
  });

  it("keeping the room for something else waits for whoever is paying, and cancels nobody before that", async () => {
    const court = await newRoom();
    const booked = await paidRoom("first", court, at(11, 9));
    const priya = await member("second");
    const held = await holdRoom(priya, court, at(11, 11));
    const block = {
      roomId: court,
      startsAt: at(11, 8),
      endsAt: at(11, 14),
      reason: "A private party",
    };
    const cancel = [booked.id, held.roomBookingId];
    for (const input of [block, { ...block, cancel }]) {
      expect(await call("roomBlock", input, staff())).toMatchObject({
        result: "refused",
        reason: "being_paid",
      });
    }
    expect((await get(ROOM_BOOKING, booked.id)).state).toBe("booked");
    expect((await get(ROOM_BOOKING, held.roomBookingId as string)).state).toBe("pending");
    // They gave it up: the one that is left is shown as paid by card, then cancelled and owed back.
    await run("order.letGo", { id: held.orderId }, as(priya));
    expect(await call("roomBlock", block, staff())).toMatchObject({
      result: "affected",
      bookings: [{ roomBookingId: booked.id, paid: true, byCard: true }],
    });
    expect(await call("roomBlock", { ...block, cancel: [booked.id] }, staff())).toMatchObject({
      result: "blocked",
      cancelled: 1,
    });
    expect(await owedBack(booked.orderId)).toEqual([{ entered: "cancelled_by_us" }]);
  });
});

describe("a one to one", () => {
  it("is held, paid for and booked with their coach, spending no session", async () => {
    const priya = await member("pt");
    const { serviceId, coach } = await service();
    const check = await call<{ now: { amount: number } | null; there: unknown }>(
      "oneToOneCheck",
      { serviceId, startsAt: at(3, 9) },
      as(priya),
    );
    expect(check).toMatchObject({ now: { amount: 45 }, there: null });
    const book = (who: CustomerPrincipal) =>
      call("bookOneToOne", { serviceId, startsAt: at(3, 9), payNow: true, amount: 45 }, as(who));
    const held = await book(priya);
    expect(held).toMatchObject({ result: "pending", total: 4_500 });
    expect((await book(await member("other"))).result).toBe("refused");
    await onThePage(priya, held.orderId as string, "pay");
    const id = held.appointmentId as string;
    await until(APPOINTMENT, id, "booked");
    const row = await get(APPOINTMENT, id);
    expect(row).toMatchObject({ staffMember: coach, amount: 45, paidOtherwise: true });
    expect(row.holder ?? null).toBeNull();
    // Not the desk's to mark: its money is the order's.
    expect(await call("oneToOnePaid", { appointmentId: id, paid: false }, staff())).toMatchObject({
      result: "refused",
      message: "This one is paid for by card in the app, not at the desk.",
    });
    await call("cancelOneToOne", { appointmentId: id, confirm: true }, as(priya));
    expect(await owedBack(held.orderId as string)).toHaveLength(1);
  });

  it("by video is not sold in the app", async () => {
    const priya = await member("video");
    const { serviceId } = await service({ video: true });
    const check = await call<{ now: unknown }>(
      "oneToOneCheck",
      { serviceId, startsAt: at(3, 9) },
      as(priya),
    );
    expect(check.now).toBeNull();
    expect(
      await call("bookOneToOne", { serviceId, startsAt: at(3, 9), payNow: true }, as(priya)),
    ).toMatchObject({ result: "refused" });
  });
});

describe("a class", () => {
  it("two people after the last place: one is booked, the other is told and never charged", async () => {
    const priya = await member("first");
    const leo = await member("second");
    const id = await klass();
    const tried = await Promise.all([pay(priya, id), pay(leo, id)]);
    const won = tried.findIndex((t) => t.result === "pending");
    expect(tried.filter((t) => t.result === "pending")).toHaveLength(1);
    const lost = tried[1 - won] as Answer;
    expect(lost).toMatchObject({ result: "refused" });
    expect(lost.orderId).toBeUndefined();
    const held = tried[won] as Answer;
    expect(held.total).toBe(2_400);
    await onThePage(won === 0 ? priya : leo, held.orderId as string, "pay");
    await until(BOOKING, held.bookingId as string, "booked");
    const theirs = await rawSql.all(
      "SELECT id FROM core_order WHERE person_id = ?",
      (won === 0 ? leo : priya).personId,
    );
    expect(theirs).toEqual([]);
  });

  it("joined online is not sold in the app", async () => {
    const id = await klass({ online: "only", places: 10 });
    expect(await pay(await member("remote"), id, { online: true })).toMatchObject({
      result: "refused",
    });
  });
});

describe("with the gym's other rules", { timeout: 60_000 }, () => {
  const nothingHeld = async (who: CustomerPrincipal) =>
    expect(await rawSql.all("SELECT id FROM core_order WHERE person_id = ?", who.personId)).toEqual(
      [],
    );
  const child = async (parent: CustomerPrincipal, years = 9) => {
    const { id } = await run<{ id: string }>(
      "person.create",
      { givenName: unique("Leo") },
      staff(),
    );
    const born = new Date();
    born.setUTCFullYear(born.getUTCFullYear() - years);
    born.setUTCDate(born.getUTCDate() - 30);
    const birthDate = born.toISOString().slice(0, 10);
    await run("person.birthDate.set", { personId: id, birthDate }, staff());
    await run("person.link.add", { guardianId: parent.personId, dependantId: id }, staff());
    return id;
  };
  const gear = async (kind: string, id: string, more: object = {}) => {
    const { gearId } = await run<{ gearId: string }>(
      "x.bookings.gearSave",
      { name: unique("Towel "), must: true, borrow: true, borrowPrice: 3.5, ...more },
      staff(),
    );
    await run(
      "x.bookings.bringSave",
      { kind, id, gearIds: [gearId], know: { lines: [] } },
      staff(),
    );
    return gearId;
  };
  const typeOf = async (classId: string) =>
    (await get("bookings.class", classId)).classType as string;

  describe("at another location", () => {
    let harbour: string;
    beforeAll(async () => {
      const { items } = await run<{ items: { object: string; id: string }[] }>(
        "location.plans",
        {},
        staff(),
      );
      const plans = items.map(({ object, id }) => ({ object, id, works: true }));
      harbour = (
        await run<{ id: string }>(
          "location.create",
          { name: unique("Harbour Road "), plans },
          staff(),
        )
      ).id;
    });
    const there = (object: string, id: string, field: string, value: number) =>
      run("location.values.set", { of: { object, id }, field, location: harbour, value }, staff());

    it("a class and a one to one cost what they cost there, shown and charged", async () => {
      const priya = await member("away");
      const id = await klass({ location: harbour });
      await there("bookings.classtype", await typeOf(id), "dropInPrice", 18);
      const offer = await run<{ price: number }>(
        "order.inApp",
        { of: { object: BOOKING, values: { class: id } } },
        as(priya),
      );
      expect(offer.price).toBe(1_800);
      expect(await pay(priya, id)).toMatchObject({ result: "pending", total: 1_800 });

      const { serviceId } = await service();
      await there("bookings.service", serviceId, "price", 40);
      const ask = { serviceId, startsAt: at(12, 9), location: harbour };
      expect(await call("oneToOneCheck", ask, as(priya))).toMatchObject({ now: { amount: 40 } });
      const book = { ...ask, payNow: true };
      expect(await call("bookOneToOne", { ...book, amount: 45 }, as(priya))).toMatchObject({
        result: "refused",
        reason: "price_changed",
      });
      const held = await call("bookOneToOne", { ...book, amount: 40 }, as(priya));
      expect(held).toMatchObject({ result: "pending", total: 4_000 });
      expect(await get(APPOINTMENT, held.appointmentId as string)).toMatchObject({
        location: harbour,
      });
    });

    it("a plan that works at home only is not a room's there: they pay the full price", async () => {
      const priya = await member("homebody");
      const [court, away] = [await newRoom(), await newRoom({ location: harbour })];
      const plan = await createMonthlyPlan(staff(), {
        title: unique("Home "),
        price: 60,
        status: "on_sale",
        worksAt: "home",
      });
      for (const roomId of [court, away]) {
        await run(
          "x.memberships.roomPlansSave",
          { roomId, plans: [{ id: plan, uses: 5 }] },
          staff(),
        );
      }
      await membership(priya, plan, { worksAt: "home" });
      const holders = async (roomId: string) =>
        (
          await call<{ holders: unknown[] }>(
            "roomCheck",
            { roomId, startsAt: at(12, 9) },
            as(priya),
          )
        ).holders;
      expect(await holders(court)).toHaveLength(1);
      expect(await holders(away)).toHaveLength(0);
      expect(await holdRoom(priya, away, at(12, 9))).toMatchObject({ result: "pending" });
    });
  });

  it("a level needed first is said before anything is held or paid for", async () => {
    const priya = await member("beginner");
    const set = await create("levels.set", { name: "Belts", kind: "levels", style: "belt" });
    const green = await create("levels.level", { name: "Green belt", set, order: 1 });
    const needs = { items: [{ of: "levels.level", id: green }] };
    const id = await klass();
    await run(
      "record.update",
      { object: "bookings.classtype", id: await typeOf(id), values: { needs } },
      staff(),
    );
    await gear("classType", await typeOf(id));
    const court = await newRoom({ needs });
    const { serviceId } = await service({ needs });
    const said = { result: "refused", reason: "needs" };
    // What they need first comes before what they bring.
    expect(await pay(priya, id)).toMatchObject(said);
    expect(await holdRoom(priya, court, at(13, 9))).toMatchObject(said);
    expect(
      await call("bookOneToOne", { serviceId, startsAt: at(13, 9), payNow: true }, as(priya)),
    ).toMatchObject(said);
    await nothingHeld(priya);
    await run("x.levels.move", { personId: priya.personId, levelId: green }, staff());
    expect(await holdRoom(priya, court, at(13, 9))).toMatchObject({ result: "pending" });
  });

  it("a parent pays for their child, once the child is old enough and they have signed", async () => {
    const parent = await member("parent");
    const leo = await child(parent);
    const theirs = { personId: leo };
    const sauna = await newRoom({ agesFrom: 16 });
    expect(await holdRoom(parent, sauna, at(14, 9), theirs)).toMatchObject({ reason: "ages" });
    const court = await newRoom();
    await run("ages.updateSettings", { parentSigns: true }, staff());
    try {
      const before = await refusal(holdRoom(parent, court, at(14, 9), theirs));
      expect(before).toMatchObject({
        details: { details: { rule: "guardian_signs", personId: leo, self: false } },
      });
      await nothingHeld(parent);
      await run(
        "me.family.sign",
        { personId: leo, typedName: "Fixture Parent", relationship: "Mother" },
        as(parent),
      );
      const held = await holdRoom(parent, court, at(14, 9), theirs);
      expect(held).toMatchObject({ result: "pending", total: 4_500 });
      // The parent's own card and page, and nobody else's.
      expect(
        await refusal(
          run("order.payInApp", { id: held.orderId }, as(await member("somebody-else"))),
        ),
      ).toMatchObject({ code: "not_found" });
      await onThePage(parent, held.orderId as string, "pay");
      const id = held.roomBookingId as string;
      await until(ROOM_BOOKING, id, "booked");
      expect(await get(ROOM_BOOKING, id)).toMatchObject({
        person: leo,
        madeBy: parent.personId,
        amount: 45,
      });
    } finally {
      await run("ages.updateSettings", { parentSigns: false }, staff());
    }
    // Somebody else's child is answered as nobody at all.
    const stranger = await member("stranger");
    const none = await holdRoom(stranger, court, at(14, 12), theirs).catch((e) => e);
    expect(none.result).not.toBe("pending");
  });

  it("the gear is on the one payment, stays with a move, and goes back with it", async () => {
    const priya = await member("towel");
    const court = await newRoom();
    const towel = await gear("room", court);
    expect(await holdRoom(priya, court, at(9, 9))).toMatchObject({
      result: "refused",
      reason: "gear",
    });
    await nothingHeld(priya);
    const held = await holdRoom(priya, court, at(9, 9), {
      amount: 45,
      gear: [{ item: towel, way: "borrow" }],
    });
    expect(held).toMatchObject({ result: "pending", total: 4_850 });
    const orderId = held.orderId as string;
    expect(await onThePage(priya, orderId, "pay")).toBe(4_850);
    const id = held.roomBookingId as string;
    await until(ROOM_BOOKING, id, "booked");
    expect(await get(ROOM_BOOKING, id)).toMatchObject({ gearDue: 3.5, gearPaid: "with_booking" });
    const moved = await call("moveRoom", { roomBookingId: id, startsAt: at(10, 9) }, as(priya));
    expect(moved.result).toBe("booked");
    const now = moved.roomBookingId as string;
    expect(await get(ROOM_BOOKING, now)).toMatchObject({ gearDue: 3.5, gearPaid: "with_booking" });
    expect(await mine(priya, now)).toMatchObject({ paid: 48.5, owes: null });
    expect((await call("cancelRoom", { roomBookingId: now }, as(priya))).result).toBe("cancelled");
    expect(await owedBack(orderId)).toHaveLength(1);
    const { total } = await run<{ total: number }>("order.get", { id: orderId }, staff());
    expect(total).toBe(4_850);
  });

  it("a one to one its customer paid for by card moves with its payment and its gear", async () => {
    const priya = await member("moves-pt");
    const { serviceId } = await service();
    const towel = await gear("service", serviceId);
    const held = await call(
      "bookOneToOne",
      {
        serviceId,
        startsAt: at(17, 9),
        payNow: true,
        gear: [{ item: towel, way: "borrow" }],
      },
      as(priya),
    );
    expect(held).toMatchObject({ result: "pending", total: 4_850 });
    await onThePage(priya, held.orderId as string, "pay");
    await until(APPOINTMENT, held.appointmentId as string, "booked");
    const moved = await call(
      "moveOneToOne",
      { appointmentId: held.appointmentId, startsAt: at(18, 9) },
      as(priya),
    );
    expect(moved).toMatchObject({ result: "booked" });
    expect(await get(APPOINTMENT, moved.appointmentId as string)).toMatchObject({
      paidOrder: held.orderId,
      amount: 48.5,
      gearPaid: "with_booking",
    });
    expect(await owedBack(held.orderId as string)).toEqual([]);
  });

  it("every week from a class paid for by card: the weeks after never ask for a payment", async () => {
    const priya = await member("weekly");
    const id = await klass({ places: 10 });
    const type = await typeOf(id);
    const towel = await gear("classType", type);
    const next = await create("bookings.class", {
      classType: type,
      startsAt: at(9, 9),
      endsAt: at(9, 10),
      timezone: "UTC",
      places: 10,
      location: MAIN_LOCATION_ID,
    });
    const picks = { gear: [{ item: towel, way: "borrow" }] };
    const held = await pay(priya, id, picks);
    expect(held).toMatchObject({ result: "pending", total: 2_750 });
    await onThePage(priya, held.orderId as string, "pay");
    await until(BOOKING, held.bookingId as string, "booked");
    const orders = () =>
      rawSql.all<{ id: string }>("SELECT id FROM core_order WHERE person_id = ?", priya.personId);
    expect(await orders()).toHaveLength(1);
    const set = await run<{ result: string; dates: { classId: string; result: string }[] }>(
      "x.bookings.repeatSet",
      { classId: id, ...picks },
      as(priya),
    );
    expect(set.result).toBe("set");
    // The one they paid for is left as it is, and nothing they hold pays for the next.
    expect(set.dates).not.toContainEqual(
      expect.objectContaining({ classId: next, result: "booked" }),
    );
    await runRepeatsDue(db, { clock: () => new Date(), max: 200 });
    expect(await orders()).toHaveLength(1);
    const { items } = await run<{ items: { values: Record<string, unknown> }[] }>(
      "record.list",
      { object: BOOKING, filter: { field: "person", op: "eq", value: priya.personId } },
      staff(),
    );
    expect(items.map((b) => [b.values.class, b.values.state])).toEqual([[id, "booked"]]);
  });
});

describe("the price for people on a plan (stage 183, ADR 2430)", () => {
  /** A plan that covers no class and no one to one, and somebody on it. */
  async function onPlan(label: string) {
    const plan = await createMonthlyPlan(staff(), {
      title: unique("Swim only "),
      price: 40,
      status: "on_sale",
    });
    const who = await member(label);
    await membership(who, plan);
    return { who, plan };
  }

  it("a class: theirs is less, for the plans it names", async () => {
    const { who, plan } = await onPlan("swimmer");
    const type = await create("bookings.classtype", {
      name: unique("Reformer "),
      dropInPrice: 24,
      memberPrice: 12,
      memberPlans: [plan],
    });
    const next = () => klass({ classType: type, places: 5 });
    const held = await pay(who, await next());
    expect(held).toMatchObject({ result: "pending", total: 1_200 });
    expect(await onThePage(who, held.orderId as string, "pay")).toBe(1_200);
    await until(BOOKING, held.bookingId as string, "booked");
    // Nobody else's price moves: not a customer's with no plan, nor one's on another plan.
    expect((await pay(await member("walk-in"), await next())).total).toBe(2_400);
    const other = await onPlan("elsewhere");
    expect((await pay(other.who, await next())).total).toBe(2_400);
  });

  it("a class free for people on a plan: nothing to pay, and the usual price for others", async () => {
    const { who } = await onPlan("free");
    const type = await create("bookings.classtype", {
      name: unique("Reformer "),
      dropInPrice: 24,
      memberPrice: 0,
    });
    const next = () => klass({ classType: type, places: 5 });
    const free = await pay(who, await next());
    expect(free.total).toBe(0);
    // The app opens it as any other, and there is nothing to pay.
    expect(await run("order.payInApp", { id: free.orderId }, as(who))).toMatchObject({
      next: "paid",
    });
    await until(BOOKING, free.bookingId as string, "booked");
    expect((await pay(await member("walk-in"), await next())).total).toBe(2_400);
  });

  it("a one to one: shown, checked and charged, with what somebody costs on top", async () => {
    const { who } = await onPlan("lifter");
    const { serviceId } = await service({
      lengths: [
        { minutes: 30, price: 45, memberPrice: 30 },
        { minutes: 60, price: 80 },
      ],
    });
    const prices = async (ctx: OutsideInvocationContext) =>
      (
        await call<{
          services: { id: string; lengths: { price: number; usual: number | null }[] }[];
        }>("oneToOnes", {}, ctx)
      ).services
        .find((one) => one.id === serviceId)
        ?.lengths.map((length) => [length.price, length.usual]);
    const walkIn = as(await member("walk-in"));
    expect(await prices(as(who))).toEqual([
      [30, 45],
      [80, null],
    ]);
    expect(await prices(walkIn)).toEqual([
      [45, null],
      [80, null],
    ]);
    const booking = { serviceId, startsAt: at(8, 9), payNow: true };
    expect(await call("bookOneToOne", { ...booking, amount: 45 }, as(who))).toMatchObject({
      reason: "price_changed",
    });
    const held = await call("bookOneToOne", { ...booking, amount: 30 }, as(who));
    expect(held).toMatchObject({ result: "pending", total: 3_000 });
    const usual = { ...booking, startsAt: at(9, 9) };
    expect((await call("bookOneToOne", usual, walkIn)).total).toBe(4_500);
  });
});

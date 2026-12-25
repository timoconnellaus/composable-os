// Stage 171 (ADRs 2310 to 2312) on the shipped packs: a room, a one to one and a class paid for by
// card in the phone app, in the real host and sandbox, with the real payments gatekeeper and its
// fake provider (never a real one):
//   - each is held while it is paid for, and booked once by the provider's verified payment, even
//     when the app closed on the payment page;
//   - it is the member's to see in their bookings, paid, with nothing owed at the desk;
//   - a plan that covers a room pays for them, and the card only for the people they bring;
//   - picking another time lets the first one go; not paid in time, it is open to everyone again;
//   - moved, its payment goes with it, and cancelled in time its money is owed back, once;
//   - a video one to one and an online place are never sold in the app.
import {
  type ActingUser,
  type CustomerPrincipal,
  type InvocationContext,
  type OutsideInvocationContext,
  refreshSchemaRegistry,
} from "@composable-os/core";
import { env } from "@composable-os/db/testing/env";
import { beforeAll, describe, expect, it } from "vitest";
import { integrationRuntime } from "../src/integrations/runtime.ts";
import Runner from "../src/runner.ts";
import { setPreset } from "./automation-fixture.ts";
import { rawSql } from "./database.ts";
import { executionContext } from "./execution-context.ts";
import { createAdmin, createMonthlyPlan, db, newCustomer, run, unique } from "./helpers.ts";
import { waitDelivered } from "./jobs.ts";
import { gymHost as shippedHost } from "./pack-files.ts";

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
  for (const id of ["bookings", "memberships"]) {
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
    await run(
      "record.create",
      {
        object: "memberships.membership",
        values: { title: "Unlimited", person: priya.personId, plan, per: "week", from: at(-1, 0) },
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
  async function klass(values: Record<string, unknown> = {}) {
    const type = await create("bookings.classtype", { name: unique("Yoga "), dropInPrice: 24 });
    return create("bookings.class", {
      classType: type,
      startsAt: at(2, 9),
      endsAt: at(2, 10),
      timezone: "UTC",
      places: 1,
      ...values,
    });
  }
  const pay = (who: CustomerPrincipal, classId: string, more: object = {}) =>
    call("book", { classId, payNow: true, ...more }, as(who));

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

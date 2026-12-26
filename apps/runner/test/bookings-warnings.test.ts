// Stage 180 (ADR 2401) on the shipped packs: what a suspension does to bookings, in the real host.
// Lost: the place is free and the use stays spent. Taken back: the use is given back, what still has
// a place is booked again under every rule staff meet, and what has not says so. A one-to-one
// session and a room go the same way; a place on a waitlist spent nothing; a suspended parent's
// child still trains. The rest is the host's: packages/core/test/warnings.test.ts.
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
import { setPreset } from "./automation-fixture.ts";
import { createAdmin, createMember, db, newCustomer, run, unique } from "./helpers.ts";
import { gymHost as shippedHost } from "./pack-files.ts";

const integrations = integrationRuntime(env);
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const BOOKING = "bookings.booking";
const PASS = "memberships.pass";

let admin: ActingUser;
let yoga: string;

const staff = (): InvocationContext => ({
  actor: "human",
  user: admin,
  origin: { surface: "ui" },
  db,
  integrations,
  extensionHost: shippedHost,
});
const as = (principal: CustomerPrincipal): OutsideInvocationContext => ({
  principal,
  db,
  integrations,
  extensionHost: shippedHost,
});
const create = async (object: string, values: Record<string, unknown>) =>
  (await run<{ id: string }>("record.create", { object, values }, staff())).id;
const get = async (object: string, id: string) =>
  (await run<{ values: Record<string, unknown> }>("record.get", { object, id }, staff())).values;
const member = async (label: string) =>
  (await newCustomer(staff(), label, { domain: "warnings.test" })).principal;

async function klass(extra: Record<string, unknown> = {}, startsIn = 2 * DAY): Promise<string> {
  const startsAt = new Date(Date.now() + startsIn).toISOString();
  return create("bookings.class", {
    classType: yoga,
    startsAt,
    endsAt: new Date(Date.parse(startsAt) + HOUR).toISOString(),
    timezone: "UTC",
    places: 1,
    ...extra,
  });
}
async function givePass(personId: string): Promise<string> {
  const type = await create("memberships.passtype", {
    title: unique("Pack "),
    price: 50,
    uses: 5,
    validDays: 60,
    status: "on_sale",
  });
  const given = await run<{ passId: string }>(
    "x.memberships.givePass",
    { personId, passTypeId: type, reason: "Integration test" },
    staff(),
  );
  return given.passId;
}
interface Out {
  result: string;
  bookingId: string;
  appointmentId?: string;
}
const book = (who: CustomerPrincipal, classId: string, extra: Record<string, unknown> = {}) =>
  run<Out>("x.bookings.book", { classId, ...extra }, as(who));

const until = new Date(Date.now() + 7 * DAY).toISOString().slice(0, 10);
interface Shown {
  bookings: { id: string }[];
  message: string;
}
/** Suspends somebody for a week, as a person who read the preview does. */
async function suspend(personId: string, bookings: "give_back" | "lose" | "keep") {
  const chosen = { personId, does: "suspend", until, bookings };
  const shown = await run<Shown>("warning.preview", chosen, staff());
  const given = await run<{ id: string; bookings: number }>(
    "warning.give",
    { ...chosen, bookingIds: shown.bookings.map((b) => b.id), message: shown.message },
    staff(),
  );
  return { ...given, shown };
}
interface Back {
  bookings: { object: string; id: string; title: string }[];
}
const takeBack = (id: string) => run<Back>("warning.takeBack", { id }, staff());
const giveBack = (id: string, booking: { object: string; id: string }) =>
  run<{ id: string }>(
    "warning.giveBack",
    { id, object: booking.object, bookingId: booking.id },
    staff(),
  );

beforeAll(async () => {
  admin = await createAdmin();
  await setPreset("balanced");
  await refreshSchemaRegistry(db.query);
  for (const id of ["bookings", "memberships"]) {
    await run("extension.install", { id, shipped: true }, staff());
  }
  await refreshSchemaRegistry(db.query);
  await run("settings.update", { timezone: "UTC" }, staff()).catch(() => undefined);
  await run("order.settings.update", { currency: "AUD" }, staff());
  yoga = await create("bookings.classtype", { name: unique("Yoga"), dropInPrice: 25 });
}, 120_000);

describe("bookings lost in a suspension", () => {
  it("free the place and keep the use; taken back, they are booked again where there is a place", async () => {
    const [who, other] = await Promise.all([member("priya"), member("sam")]);
    const [pass] = await Promise.all([givePass(who.personId), givePass(other.personId)]);
    const [first, second] = [await klass(), await klass({}, 3 * DAY)];
    const mine = [await book(who, first), await book(who, second)];
    expect(mine.map((b) => b.result)).toEqual(["booked", "booked"]);
    expect((await get(PASS, pass)).left).toBe(3);

    const given = await suspend(who.personId, "lose");
    expect(given.bookings).toBe(2);
    expect(given.shown.message).toContain(
      "The 2 bookings you had in that time are lost, and aren't paid back.",
    );
    for (const { bookingId } of mine) expect((await get(BOOKING, bookingId)).state).toBe("lost");
    expect((await get(PASS, pass)).left).toBe(3);
    expect((await get("bookings.class", first)).available).toBe(1);
    // Someone else takes one of the places meanwhile.
    expect((await book(other, second)).result).toBe("booked");

    const back = await takeBack(given.id);
    expect(back.bookings.map((b) => b.id)).toEqual(mine.map((b) => b.bookingId));
    for (const { bookingId } of mine) {
      expect((await get(BOOKING, bookingId)).state).toBe("cancelled_by_us");
    }
    expect((await get(PASS, pass)).left).toBe(5);

    const [one, two] = back.bookings as [Back["bookings"][0], Back["bookings"][0]];
    const again = await giveBack(given.id, one);
    expect(await get(BOOKING, again.id)).toMatchObject({
      state: "booked",
      class: first,
      person: who.personId,
    });
    // Asked twice, it is the same booking.
    expect(await giveBack(given.id, one)).toEqual(again);
    expect((await get(PASS, pass)).left).toBe(4);
    await expect(giveBack(given.id, two)).rejects.toThrow(/full|place/i);
    expect((await get(PASS, pass)).left).toBe(4);
  });

  it("are given back, or kept, when that is what staff choose", async () => {
    const who = await member("given");
    const pass = await givePass(who.personId);
    const made = await book(who, await klass());
    const kept = await suspend(who.personId, "keep");
    expect(kept.bookings).toBe(0);
    expect((await get(BOOKING, made.bookingId)).state).toBe("booked");
    await takeBack(kept.id);
    await suspend(who.personId, "give_back");
    expect((await get(BOOKING, made.bookingId)).state).toBe("cancelled_by_us");
    expect((await get(PASS, pass)).left).toBe(5);
  });

  it("have changed since they were shown: nothing happens", async () => {
    const who = await member("changed");
    await givePass(who.personId);
    await expect(
      book(who, await klass()).then(() =>
        run(
          "warning.give",
          {
            personId: who.personId,
            does: "suspend",
            until,
            bookings: "lose",
            bookingIds: [],
            message: "Told.",
          },
          staff(),
        ),
      ),
    ).rejects.toThrow("What they have booked has changed. Look again.");
    expect(await run("me.may", {}, as(who))).toMatchObject({ book: true });
  });

  it("on a waitlist spent nothing, and are cancelled as ever", async () => {
    const [who, other] = await Promise.all([member("waiting"), member("in")]);
    const pass = await givePass(who.personId);
    await givePass(other.personId);
    const id = await klass();
    await book(other, id);
    const waiting = await book(who, id, { waitlist: true });
    expect(waiting.result).toBe("waiting");
    const given = await suspend(who.personId, "lose");
    expect((await get(BOOKING, waiting.bookingId)).state).toBe("cancelled_by_us");
    expect((await get(PASS, pass)).left).toBe(5);
    expect((await takeBack(given.id)).bookings).toEqual([]);
  });

  it("of a one-to-one session go the same way", async () => {
    const who = await member("client");
    const user = await createMember();
    const service = await create("bookings.service", {
      title: unique("Personal training "),
      length: 60,
      step: 60,
    });
    const staffMemberId = await create("bookings.staffmember", {
      name: unique("Coach "),
      user: user.id,
    });
    const startsAt = new Date(Math.ceil(Date.now() / HOUR) * HOUR + 2 * DAY).toISOString();
    const made = await run<Out>(
      "x.bookings.bookAppointment",
      { serviceId: service, startsAt, personId: who.personId, staffMemberId, paidAtDesk: true },
      staff(),
    );
    const id = made.appointmentId as string;
    const given = await suspend(who.personId, "lose");
    expect((await get("bookings.appointment", id)).state).toBe("lost");
    const [booking] = (await takeBack(given.id)).bookings;
    expect(booking).toMatchObject({ object: "bookings.appointment", id });
    const again = await giveBack(given.id, booking as { object: string; id: string });
    expect(await get("bookings.appointment", again.id)).toMatchObject({
      state: "booked",
      startsAt,
      service,
      staffMember: staffMemberId,
      person: who.personId,
    });
  });
});

it("a suspended parent's child still trains", async () => {
  const [parent, child] = await Promise.all([member("parent"), member("child")]);
  await run(
    "person.link.add",
    { guardianId: parent.personId, dependantId: child.personId },
    staff(),
  );
  await Promise.all([givePass(parent.personId), givePass(child.personId)]);
  const [early, late] = [await klass({ places: 5 }), await klass({ places: 5 }, 3 * DAY)];
  const theirs = await book(parent, early, { forPersonId: child.personId });
  const own = await book(parent, early);
  await suspend(parent.personId, "lose");
  expect((await get(BOOKING, own.bookingId)).state).toBe("lost");
  expect((await get(BOOKING, theirs.bookingId)).state).toBe("booked");
  expect(await book(parent, late)).toMatchObject({ result: "refused" });
  expect(await book(parent, late, { forPersonId: child.personId })).toMatchObject({
    result: "booked",
  });
});

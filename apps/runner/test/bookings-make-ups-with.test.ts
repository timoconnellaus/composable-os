// Stage 182 (ADR 2422) on the shipped packs: a make-up class beside what else happens to a booking.
// An adult whose place goes back with a child's gets one of their own; a late cancel that costs a fee
// says the fee and the make-up together, before they confirm; a place someone else then takes never
// gives the class back as well; one pays for a place from the waitlist, by its hours at that moment;
// a weekly booking never takes one by itself; and what would cover a class is never a pass they lack
// the level for. The make-up itself is in bookings-make-ups.test.ts.
import {
  type ActingUser,
  type CustomerPrincipal,
  type InvocationContext,
  type OutsideInvocationContext,
  refreshSchemaRegistry,
  runMissesDue,
  runRepeatsDue,
  runWaitlistDue,
} from "@composable-os/core";
import { env } from "@composable-os/db/testing/env";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { integrationRuntime } from "../src/integrations/runtime.ts";
import { setPreset } from "./automation-fixture.ts";
import { createAdmin, db, newCustomer, run, unique } from "./helpers.ts";
import { levelsHost } from "./pack-files.ts";

const integrations = integrationRuntime(env);
const HOUR = 3_600_000;
const BOOKING = "bookings.booking";

let admin: ActingUser;
const staff = (): InvocationContext => ({
  actor: "human",
  user: admin,
  origin: { surface: "ui" },
  db,
  integrations,
  extensionHost: levelsHost,
});
const as = (principal: CustomerPrincipal): OutsideInvocationContext => ({
  principal,
  db,
  integrations,
  extensionHost: levelsHost,
});
const create = async (object: string, values: Record<string, unknown>) =>
  (await run<{ id: string }>("record.create", { object, values }, staff())).id;
const get = async (object: string, id: string) =>
  (await run<{ values: Record<string, unknown> }>("record.get", { object, id }, staff())).values;
const settings = (values: Record<string, unknown>) =>
  run("extensionSettings.update", { extension: "bookings", values }, staff());

const typeOf = (more: Record<string, unknown> = {}) =>
  create("bookings.classtype", { name: unique("Strength"), opensDays: 60, ...more });
const klass = (hours: number, type = strength, places = 10) => {
  const startsAt = new Date(Date.now() + hours * HOUR).toISOString();
  return create("bookings.class", {
    classType: type,
    startsAt,
    endsAt: new Date(Date.parse(startsAt) + HOUR).toISOString(),
    timezone: "UTC",
    places,
  });
};
const passType = (title: string, values: Record<string, unknown> = {}) =>
  create("memberships.passtype", {
    title: unique(title),
    price: 50,
    uses: 20,
    // Over before a make-up given now is, so a cancel in time gives a make-up.
    validDays: 20,
    status: "on_sale",
    ...values,
  });
const give = async (personId: string, passTypeId = pack) =>
  (
    await run<{ passId: string }>(
      "x.memberships.givePass",
      { personId, passTypeId, reason: "Integration test" },
      staff(),
    )
  ).passId;
const left = async (pass: string) => (await get("memberships.pass", pass)).left;

/** Someone who signs in, with a pass; `giveMakeUp` for one with a make-up class alone. */
async function member(label: string) {
  const who = (await newCustomer(staff(), label)).principal;
  return { who, pass: await give(who.personId) };
}
async function withMakeUp(label: string, type = strength) {
  const who = (await newCustomer(staff(), label)).principal;
  const { makeUpId } = await run<{ makeUpId: string }>(
    "x.bookings.makeUpGive",
    { personId: who.personId, classTypeIds: [type], lastDay: null, reason: "Flooded" },
    staff(),
  );
  return { who, makeUpId };
}

interface Out {
  result: string;
  bookingId: string;
  holderId?: string | null;
  reason?: string;
  message: string;
  cost?: string;
  fee?: number | null;
  adultToo?: boolean;
  makeUp?: { id: string | null } | null;
}
const book = (who: CustomerPrincipal, classId: string, more: Record<string, unknown> = {}) =>
  run<Out>("x.bookings.book", { classId, ...more }, as(who));
const cancel = (who: CustomerPrincipal, bookingId: string, more: Record<string, unknown> = {}) =>
  run<Out>("x.bookings.cancel", { bookingId, ...more }, as(who));
const makeUpsOf = async (who: CustomerPrincipal) =>
  (
    await run<{ people: { self: boolean; makeUps: { id: string }[] }[] }>(
      "x.bookings.makeUps",
      {},
      as(who),
    )
  ).people;

let strength: string;
let pack: string;

const ON = {
  makeUps: "all",
  makeUpMinutes: 120,
  makeUpMost: 4,
  makeUpOver: "at_once",
  makeUpUseBy: "next_month",
  makeUpWithinHours: null,
  lateMinutes: 60,
  lateFee: null,
  freeMisses: 0,
  exemptGivesBack: true,
  repeatAllowed: "everyone",
};

beforeAll(async () => {
  admin = await createAdmin();
  await setPreset("balanced");
  await refreshSchemaRegistry(db.query);
  for (const id of ["bookings", "memberships", "levels"]) {
    await run("extension.install", { id, shipped: true }, staff());
  }
  await refreshSchemaRegistry(db.query);
  await run("settings.update", { timezone: "UTC", baseCurrency: "AUD" }, staff());
  await run("order.settings.update", { currency: "AUD" }, staff());
  strength = await typeOf();
  pack = await passType("Pack ");
}, 180_000);
beforeEach(() => settings(ON));

describe("an adult who came with a child", () => {
  it("gets a make-up of their own when their place goes back with the child's, said first", async () => {
    const type = await typeOf({ adultUnder: 13, adultPlace: "place" });
    const { who: parent } = await member("priya");
    const leo = (await run<{ id: string }>("person.create", { givenName: "Leo" }, staff())).id;
    const born = `${new Date().getUTCFullYear() - 9}-01-01`;
    await run("person.birthDate.set", { personId: leo, birthDate: born }, staff());
    await run("person.link.add", { guardianId: parent.personId, dependantId: leo }, staff());
    await give(leo);
    const made = await book(parent, await klass(30, type), {
      forPersonId: leo,
      adult: { personId: parent.personId },
    });
    expect(made, JSON.stringify(made)).toMatchObject({ result: "booked" });
    const asked = await cancel(parent, made.bookingId);
    expect(asked).toMatchObject({ result: "preview", adultToo: true });
    expect(asked.message).toContain("Leo will get a make-up class.");
    expect(asked.message).toMatch(/Your place goes too,? and you get a make-up class/);
    expect(await cancel(parent, made.bookingId, { confirm: true })).toMatchObject({
      result: "cancelled",
      adultToo: true,
    });
    const people = await makeUpsOf(parent);
    expect(people.map((p) => [p.self, p.makeUps.length]).sort()).toEqual([
      [false, 1],
      [true, 1],
    ]);
  });
});

describe("a late cancel that costs a fee", () => {
  // Late for the class 12 hours before, in time for a make-up until 2.
  beforeEach(() => settings({ ...ON, lateMinutes: 720, lateFee: 10 }));

  it("says the fee and the make-up together before they confirm, and gives both", async () => {
    const { who, pass } = await member("both");
    const { bookingId } = await book(who, await klass(5));
    const asked = await cancel(who, bookingId);
    expect(asked).toMatchObject({ result: "preview", cost: "fee", fee: 1000 });
    expect(asked.message).toMatch(
      /^It's 5 hours before class\. You'll be charged \$10\.00\. You'll get a make-up class\. Use it by /,
    );
    const done = await cancel(who, bookingId, {
      confirm: true,
      expect: "late_cancelled",
      expectFee: 1000,
      expectMakeUp: true,
    });
    expect(done.message).toMatch(/^Cancelled\. You'll be charged \$10\.00\. You've got a make-up/);
    expect(done.makeUp?.id).toBeTruthy();
    // The class stays used: the make-up is in its place.
    expect(await left(pass)).toBe(19);
  });

  it("is refused when the make-up they were told of has gone since", async () => {
    const { who } = await member("gone");
    const { bookingId } = await book(who, await klass(5));
    expect((await cancel(who, bookingId)).message).toContain("You'll get a make-up class.");
    await settings({ makeUps: "off" });
    const sure = { confirm: true, expect: "late_cancelled", expectFee: 1000, expectMakeUp: true };
    expect(await cancel(who, bookingId, sure)).toMatchObject({
      result: "refused",
      reason: "changed",
      message: "What you get for cancelling has just changed. Look again.",
    });
    expect((await get(BOOKING, bookingId)).state).toBe("booked");
  });

  it("someone else takes the place: no fee, and the make-up stays, never the class as well", async () => {
    const { who, pass } = await member("taken");
    const { who: other } = await member("taker");
    const full = await klass(5, strength, 1);
    const { bookingId } = await book(who, full);
    await cancel(who, bookingId, { confirm: true, expect: "late_cancelled" });
    expect(await book(other, full)).toMatchObject({ result: "booked" });
    await runMissesDue(db, { clock: () => new Date(Date.now() + 6 * HOUR) });
    expect(await get(BOOKING, bookingId)).toMatchObject({
      state: "excused",
      missOutcome: "none",
      missWhy: "taken",
    });
    expect(await left(pass)).toBe(19);
    expect((await makeUpsOf(who))[0]?.makeUps).toHaveLength(1);
  });

  it("let off by staff: the fee goes, and the desk is told the class did not come back", async () => {
    const { who, pass } = await member("let-off");
    const { bookingId } = await book(who, await klass(5));
    await cancel(who, bookingId, { confirm: true, expect: "late_cancelled" });
    await runMissesDue(db, { clock: () => new Date(Date.now() + 6 * HOUR) });
    expect(
      await run("x.bookings.letOff", { bookingId, reason: "Car broke down" }, staff()),
    ).toMatchObject({ result: "let_off", fee: 10, classBack: false });
    expect(await left(pass)).toBe(19);
  });
});

describe("the desk", () => {
  it("is told a cancel gives a make-up in place of the class, early or late", async () => {
    await settings({ lateMinutes: 720 });
    const said = async (hours: number) => {
      const { who } = await member("desk");
      const classId = await klass(hours);
      await book(who, classId);
      const { bookings } = await run<{
        bookings: { makeUpIfCancelled: boolean; lateSays: string | null }[];
      }>("x.bookings.classList", { classId }, staff());
      return bookings[0];
    };
    expect(await said(30)).toMatchObject({ makeUpIfCancelled: true, lateSays: null });
    expect(await said(5)).toMatchObject({
      makeUpIfCancelled: true,
      lateSays: expect.stringContaining("They get a make-up class."),
    });
    expect(await said(1)).toMatchObject({
      makeUpIfCancelled: false,
      lateSays: expect.stringContaining("It uses the class."),
    });
    await settings({ makeUps: "off" });
    expect((await said(30))?.makeUpIfCancelled).toBe(false);
  });
});

describe("a make-up class", () => {
  it("pays for a place from the waitlist, by its hours when the place comes", async () => {
    const { who: first } = await member("first");
    const { who: second } = await member("second");
    const [near, far] = [await klass(20, strength, 1), await klass(72, strength, 1)];
    const held = [(await book(first, near)).bookingId, (await book(second, far)).bookingId];
    await settings({ makeUpWithinHours: 24 });
    const { who, makeUpId } = await withMakeUp("waits");
    const waits = [await book(who, near), await book(who, far)];
    expect(waits).toMatchObject([{ result: "waiting" }, { result: "waiting" }]);
    await cancel(first, held[0] as string, { confirm: true });
    await cancel(second, held[1] as string, { confirm: true });
    await runWaitlistDue(db);
    // The one 20 hours away is inside its 24; the one 3 days away is not yet.
    expect(await get(BOOKING, waits[0]?.bookingId as string)).toMatchObject({
      state: "booked",
      holder: makeUpId,
    });
    expect(await get(BOOKING, waits[1]?.bookingId as string)).toMatchObject({
      state: "waiting",
      passedOverReason: "no_uses_left",
    });
  });

  it("is not spent by a weekly booking on its own, only on a class they pick", async () => {
    const type = await typeOf({ opensDays: 10 });
    const at = (days: number) => 24 * days;
    const [now, next] = [await klass(at(2), type), await klass(at(9), type)];
    const { who, makeUpId } = await withMakeUp("weekly", type);
    // Enough for this week's class, and nothing for the next but the make-up.
    await give(who.personId, await passType("One class ", { uses: 1, classTypes: [type] }));
    await run("x.bookings.repeatSet", { classId: now }, as(who));
    await runRepeatsDue(db, { clock: () => new Date(), max: 200 });
    const { items } = await run<{ items: { values: Record<string, unknown> }[] }>(
      "record.list",
      { object: BOOKING, filter: { field: "person", op: "eq", value: who.personId } },
      staff(),
    );
    expect(items.map((one) => one.values.class)).toEqual([now]);
    expect(items[0]?.values.holder).not.toBe(makeUpId);
    expect(await book(who, next, { holderId: makeUpId })).toMatchObject({
      result: "booked",
      holderId: makeUpId,
    });
  });
});

describe("what would cover a class", () => {
  it("never names a pass that needs a level they do not have", async () => {
    const [only, other] = [await typeOf(), await typeOf()];
    const who = (await newCustomer(staff(), "level")).principal;
    await give(who.personId, await passType("Strength only ", { classTypes: [only] }));
    const set = await create("levels.set", {
      name: unique("Reformer"),
      kind: "levels",
      style: "mark",
    });
    const level = await create("levels.level", { set, name: unique("Reformer Intro"), order: 1 });
    const open = unique("Open pass");
    const levelled = unique("Reformer pass");
    await create("memberships.passtype", {
      title: levelled,
      price: 50,
      uses: 5,
      validDays: 30,
      status: "on_sale",
      classTypes: [other],
      needs: { match: "all", items: [{ of: "levels.level", id: level }] },
    });
    await create("memberships.passtype", {
      title: open,
      price: 50,
      uses: 5,
      validDays: 30,
      status: "on_sale",
      classTypes: [other],
    });
    const refused = await book(who, await klass(30, other));
    expect(refused).toMatchObject({ result: "refused", reason: "no_use" });
    expect(refused.message).toContain(open);
    expect(refused.message).not.toContain(levelled);
  });
});

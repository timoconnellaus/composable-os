// Stage 182 (ADRs 2420 to 2424) on the shipped packs: Bookings and Memberships in the real host and
// sandbox. A cancel in time gives a make-up in place of the class, a late one none, and says which;
// the most is said; the classes that take one, and one booked with it; never for a brother or sister;
// staff add and take off with a reason; a pass whose days start at the first visit; a pass for one
// class type, whose refusal names what does cover it; and what pays, changed by the member. The
// host's own part is in packages/core/test/passes-and-make-ups.test.ts.
import {
  type ActingUser,
  type CustomerPrincipal,
  type InvocationContext,
  type OutsideInvocationContext,
  refreshSchemaRegistry,
} from "@composable-os/core";
import { env } from "@composable-os/db/testing/env";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { integrationRuntime } from "../src/integrations/runtime.ts";
import { setPreset } from "./automation-fixture.ts";
import { createAdmin, db, newCustomer, run, unique } from "./helpers.ts";
import { gymHost as shippedHost } from "./pack-files.ts";

const integrations = integrationRuntime(env);
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

let admin: ActingUser;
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
const member = async (label: string) => (await newCustomer(staff(), label)).principal;
const settings = (values: Record<string, unknown>) =>
  run("extensionSettings.update", { extension: "bookings", values }, staff());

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

interface Answer {
  result: string;
  bookingId: string;
  holderId?: string | null;
  reason?: string;
  message: string;
  makeUp?: { id: string | null; until: string | null } | null;
}
const book = (who: CustomerPrincipal, classId: string, more: Record<string, unknown> = {}) =>
  run<Answer>("x.bookings.book", { classId, ...more }, as(who));
const cancel = (who: CustomerPrincipal, bookingId: string, confirm = true) =>
  run<Answer>("x.bookings.cancel", { bookingId, ...(confirm ? { confirm } : {}) }, as(who));

interface MakeUps {
  people: { self: boolean; makeUps: { id: string; lastDay: string | null }[] }[];
}
const makeUpsOf = async (who: CustomerPrincipal) =>
  (await run<MakeUps>("x.bookings.makeUps", {}, as(who))).people.flatMap((p) => p.makeUps);

async function passType(title: string, values: Record<string, unknown> = {}) {
  return create("memberships.passtype", {
    title,
    price: 50,
    uses: 20,
    validDays: 60,
    classTypes: [strength],
    status: "on_sale",
    ...values,
  });
}
const give = async (who: CustomerPrincipal, passTypeId: string) =>
  (
    await run<{ passId: string }>(
      "x.memberships.givePass",
      { personId: who.personId, passTypeId, reason: "Integration test" },
      staff(),
    )
  ).passId;

/** The last day of next month, as the organisation's zone (UTC here) has it. */
const endOfNextMonth = () => {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 2, 0))
    .toISOString()
    .slice(0, 10);
};

let strength: string;
let yoga: string;
let pack: string;

const ON = {
  makeUps: "all",
  makeUpMinutes: 240,
  makeUpMost: 2,
  makeUpOver: "at_once",
  makeUpUseBy: "next_month",
  makeUpWithinHours: null,
  lateMinutes: 60,
};

beforeAll(async () => {
  admin = await createAdmin();
  await setPreset("balanced");
  await refreshSchemaRegistry(db.query);
  for (const id of ["bookings", "memberships"]) {
    await run("extension.install", { id, shipped: true }, staff());
  }
  await refreshSchemaRegistry(db.query);
  await run("settings.update", { timezone: "UTC" }, staff());
  strength = await create("bookings.classtype", { name: unique("Strength") });
  yoga = await create("bookings.classtype", { name: unique("Yoga") });
  // Its classes end before a make-up given now does, so a cancel in time gives a make-up. One that
  // ends later gets the class back instead, which is worth more.
  pack = await passType(unique("Pack "), { validDays: 20 });
}, 120_000);

beforeEach(() => settings(ON));

describe("can't make it", () => {
  it("3 hours before gives none and says when to; 5 hours before gives one, with its last day", async () => {
    const who = await member("cant");
    const pass = await give(who, pack);
    const soon = await klass(3);
    const later = await klass(5);
    const late = await book(who, soon);
    expect(late).toMatchObject({ result: "booked", holderId: pass });

    const preview = await cancel(who, late.bookingId, false);
    expect(preview).toMatchObject({ result: "preview", makeUp: null });
    expect(preview.message).toContain("Say so at least 4 hours before a class to get a make-up.");
    expect((await cancel(who, late.bookingId)).makeUp).toBeNull();
    expect(await makeUpsOf(who)).toEqual([]);

    const inTime = await book(who, later);
    const asked = await cancel(who, inTime.bookingId, false);
    expect(asked.message).toMatch(/^You'll get a make-up class\. Use it by \w{3} \d+ \w{3}\.$/);
    const done = await cancel(who, inTime.bookingId);
    expect(done.message).toMatch(/^Cancelled\. You've got a make-up class\. Use it by /);
    expect(await makeUpsOf(who)).toEqual([
      expect.objectContaining({ id: done.makeUp?.id, lastDay: endOfNextMonth() }),
    ]);
    // Both places are free again.
    for (const id of [soon, later]) {
      const { classes } = await run<{ classes: { id: string; places: { available: number } }[] }>(
        "x.bookings.timetable",
        {},
        as(who),
      );
      expect(classes.find((c) => c.id === id)?.places.available).toBe(10);
    }
  });

  it("is told of it before they say so, where only chosen class types give one", async () => {
    // Which class types give one is staff's to read: the member is still told what they will get.
    await settings({ makeUps: "chosen" });
    const chosen = await create("bookings.classtype", { name: unique("Juniors "), makeUps: true });
    const who = await member("chosen");
    await give(
      who,
      await passType(unique("Two kinds "), { validDays: 20, classTypes: [chosen, yoga] }),
    );
    const gives = await book(who, await klass(8, chosen));
    expect((await cancel(who, gives.bookingId, false)).message).toMatch(
      /^You'll get a make-up class\./,
    );
    const none = await book(who, await klass(12, yoga));
    expect((await cancel(who, none.bookingId, false)).message).toBe(
      "Cancelling now is free: the class goes back on your membership or pass.",
    );
  });

  it("is told the most there is, and gets the class back instead", async () => {
    const who = await member("most");
    await give(who, pack);
    for (const hours of [30, 32]) {
      const { bookingId } = await book(who, await klass(hours));
      expect((await cancel(who, bookingId)).makeUp?.id).toBeTruthy();
    }
    const { bookingId } = await book(who, await klass(34), {
      holderId: (await run<{ holdings: { id: string }[] }>("x.memberships.mine", {}, as(who)))
        .holdings[0]?.id,
    });
    // Said before they cancel, which is when it can change their mind.
    const asked = await cancel(who, bookingId, false);
    expect(asked.message).toContain("2 make-ups is the most at once. You won't get one for this.");
    const third = await cancel(who, bookingId);
    expect(third.makeUp).toBeNull();
    expect(third.message).toBe("Cancelled. The class is back on your membership or pass.");
    expect(await makeUpsOf(who)).toHaveLength(2);
  });

  it("gives the class back instead where that lasts longer than a make-up would", async () => {
    const who = await member("longer");
    await give(who, await passType(unique("Long "), { validDays: 200 }));
    const { bookingId } = await book(who, await klass(30));
    expect(await cancel(who, bookingId)).toMatchObject({
      makeUp: null,
      message: "Cancelled. The class is back on your membership or pass.",
    });
  });

  it("off, a cancel says what it always has", async () => {
    await settings({ makeUps: "off" });
    const who = await member("off");
    await give(who, pack);
    const { bookingId } = await book(who, await klass(30));
    expect(await cancel(who, bookingId)).toMatchObject({
      makeUp: null,
      message: "Cancelled. The class is back on your membership or pass.",
    });
  });
});

describe("a make-up", () => {
  it("shows the classes that take it and books one; not another class type, nor a full class", async () => {
    const who = await member("use");
    await give(who, pack);
    const { bookingId } = await book(who, await klass(30));
    const makeUpId = (await cancel(who, bookingId)).makeUp?.id as string;
    const same = await klass(40);
    const other = await klass(41, yoga);
    const full = await klass(42, strength, 1);
    const else_ = await member("filler");
    await give(else_, pack);
    await book(else_, full);
    const { classes } = await run<{ classes: { id: string }[] }>(
      "x.bookings.makeUpClasses",
      { makeUpId },
      as(who),
    );
    const ids = classes.map((c) => c.id);
    expect(ids).toContain(same);
    expect(ids).not.toContain(other);
    expect(ids).not.toContain(full);
    expect(await book(who, other, { holderId: makeUpId })).toMatchObject({
      result: "refused",
      reason: "no_use",
    });
    expect(await book(who, same, { holderId: makeUpId })).toMatchObject({
      result: "booked",
      holderId: makeUpId,
    });
    expect(await makeUpsOf(who)).toEqual([]);
  });

  it("is only its own person's: a child's is not the parent's, and nobody else reads it", async () => {
    const parent = await member("parent");
    const child = await member("child");
    await run(
      "person.link.add",
      { guardianId: parent.personId, dependantId: child.personId },
      staff(),
    );
    const { makeUpId } = await run<{ makeUpId: string }>(
      "x.bookings.makeUpGive",
      {
        personId: child.personId,
        classTypeIds: [strength],
        lastDay: null,
        reason: "The room flooded",
      },
      staff(),
    );
    const { people } = await run<MakeUps>("x.bookings.makeUps", {}, as(parent));
    expect(people).toEqual([
      expect.objectContaining({
        self: false,
        makeUps: [expect.objectContaining({ id: makeUpId, lastDay: null })],
      }),
    ]);
    const id = await klass(44);
    const refused = await book(parent, id, { holderId: makeUpId });
    expect(refused).toMatchObject({ result: "refused", reason: "no_use" });
    expect(
      await book(parent, id, { holderId: makeUpId, forPersonId: child.personId }),
    ).toMatchObject({ result: "booked", holderId: makeUpId });
    const stranger = await member("stranger");
    expect(await makeUpsOf(stranger)).toEqual([]);
    await expect(run("x.bookings.makeUpClasses", { makeUpId }, as(stranger))).rejects.toThrow(
      "No bookings.makeup",
    );
    // Neither a make-up nor a term is read by its id: it answers as an id that does not exist.
    const term = await create("bookings.term", {
      name: unique("Term "),
      from: "2031-02-01",
      until: "2031-04-01",
    });
    const answer = (object: string, recordId: string) =>
      run("record.get", { object, id: recordId }, as(stranger)).then(
        () => "read",
        (error: Error) => error.message.replaceAll(recordId, "<id>"),
      );
    for (const [object, theirs] of [
      ["bookings.makeup", makeUpId],
      ["bookings.term", term],
    ] as const) {
      const missing = await answer(object, crypto.randomUUID());
      expect(await answer(object, theirs)).toBe(missing);
      expect(missing).not.toBe("read");
    }
  });

  it("a parent cancelling for a child gives the child one, and booking starts the child's pass", async () => {
    const parent = await member("for-a-child");
    const child = await member("theirs");
    await run(
      "person.link.add",
      { guardianId: parent.personId, dependantId: child.personId },
      staff(),
    );
    const pass = await give(
      child,
      await passType(unique("First booking "), { startsOn: "booking", validDays: 20 }),
    );
    const { bookingId } = await book(parent, await klass(30), { forPersonId: child.personId });
    expect((await get("memberships.pass", pass)).from).toBeTruthy();
    const done = await cancel(parent, bookingId);
    expect(done.makeUp?.id).toBeTruthy();
    expect((await get("bookings.makeup", String(done.makeUp?.id))).person).toBe(child.personId);
  });

  it("that paid for a class goes back by its own notice, and what is said names it", async () => {
    const paid = async (hoursAhead: number) => {
      const who = await member("paid");
      const { makeUpId } = await run<{ makeUpId: string }>(
        "x.bookings.makeUpGive",
        { personId: who.personId, classTypeIds: [strength], lastDay: null, reason: "Flooded" },
        staff(),
      );
      const booked = await book(who, await klass(hoursAhead), { holderId: makeUpId });
      expect(booked).toMatchObject({ result: "booked", holderId: makeUpId });
      const preview = await cancel(who, booked.bookingId, false);
      const done = await cancel(who, booked.bookingId);
      return { preview, done, left: (await makeUpsOf(who)).map((m) => m.id), makeUpId };
    };
    // Late for a pass (12 hours), in time for a make-up (4 hours).
    await settings({ ...ON, lateMinutes: 720 });
    const early = await paid(5);
    expect(early.preview.message).toBe(
      "It's 5 hours before class. Your make-up class goes back to you.",
    );
    expect(early.done).toMatchObject({
      result: "late_cancelled",
      makeUp: null,
      message: "Cancelled. Your make-up class is yours again.",
    });
    expect(early.left).toEqual([early.makeUpId]);
    // In time for a pass (1 hour), too late for a make-up.
    await settings(ON);
    const near = await paid(3);
    expect(near.preview.message).toBe(
      "Your make-up class will be used. You get it back up to 4 hours before.",
    );
    expect(near.done).toMatchObject({
      result: "cancelled",
      message: "Cancelled. Your make-up class is used.",
    });
    expect(near.left).toEqual([]);
  });

  it("staff take one off with a reason, and it pays for nothing more", async () => {
    const who = await member("off-by-staff");
    const { makeUpId } = await run<{ makeUpId: string }>(
      "x.bookings.makeUpGive",
      {
        personId: who.personId,
        classTypeIds: [strength],
        lastDay: endOfNextMonth(),
        reason: "Missed while ill",
      },
      staff(),
    );
    expect(await makeUpsOf(who)).toHaveLength(1);
    await run("x.bookings.makeUpTakeOff", { makeUpId, reason: "Added twice" }, staff());
    expect(await makeUpsOf(who)).toEqual([]);
    expect(await get("bookings.makeup", makeUpId)).toMatchObject({ state: "taken_off" });
    expect(await book(who, await klass(45), { holderId: makeUpId })).toMatchObject({
      result: "refused",
    });
  });
});

describe("a pass", () => {
  it("whose days start at the first visit waits for it, then counts whole days from it", async () => {
    const who = await member("visit");
    const pass = await give(
      who,
      await passType(unique("30 days "), { startsOn: "visit", validDays: 30 }),
    );
    const held = async () =>
      (
        await run<{ holdings: { id: string; waits: string | null; until: string | null }[] }>(
          "x.memberships.mine",
          {},
          as(who),
        )
      ).holdings.find((h) => h.id === pass);
    expect((await held())?.waits).toBe("visit");
    const { bookingId } = await book(who, await klass(1));
    await run("x.bookings.markAttended", { bookingId }, staff());
    const after = await held();
    expect(after?.waits).toBeNull();
    const today = new Date().toISOString().slice(0, 10);
    const last = new Date(Date.parse(`${today}T00:00:00Z`) + 30 * DAY - 1).toISOString();
    expect(after?.until).toBe(last);
  });

  it("for one class type never pays for another, and says what does", async () => {
    const who = await member("covers");
    const only = unique("Strength only ");
    await give(who, await passType(only, { classTypes: [strength] }));
    const wide = unique("Yoga pass ");
    await passType(wide, { classTypes: [yoga] });
    const refused = await book(who, await klass(46, yoga));
    expect(refused).toMatchObject({ result: "refused", reason: "no_use" });
    expect(refused.message).toContain(`Your ${only} doesn't cover this class.`);
    expect(refused.message).toContain(wide);
  });

  it("several that can pay: the one that ends first, unless they pick another", async () => {
    const who = await member("several");
    const long = await give(who, await passType(unique("Long "), { validDays: 90 }));
    const short = await give(who, await passType(unique("Short "), { validDays: 10 }));
    const id = await klass(47);
    const { options } = await run<{ options: { id: string }[] }>(
      "x.bookings.payWith",
      { classId: id },
      as(who),
    );
    expect(options.map((o) => o.id)).toEqual([short, long]);
    expect(await book(who, id, { holderId: long })).toMatchObject({ holderId: long });
    expect(await book(who, await klass(48))).toMatchObject({ holderId: short });
  });
});

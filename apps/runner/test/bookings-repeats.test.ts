// Stage 166 (ADRs 2260 and 2262) on the shipped packs: Bookings and Memberships in the real host and
// sandbox. A class booked every week: set from a class, booked as far as it is open, then by the
// host as each week opens; a week skipped and put back, stopped with or without what is booked,
// the next dates in one press, and a booking changed to another time, whole or not at all. Nobody
// reads or changes someone else's. The host's own part is in packages/core/test/repeats.test.ts.
import {
  type ActingUser,
  type CustomerPrincipal,
  type InvocationContext,
  type OutsideInvocationContext,
  refreshSchemaRegistry,
  runRepeatsDue,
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
const CLASS = "bookings.class";
const BOOKING = "bookings.booking";
const REPEAT = "bookings.repeat";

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
const create = async (object: string, values: Record<string, unknown>) =>
  (await run<{ id: string }>("record.create", { object, values }, staff())).id;
const member = async (label: string) => (await newCustomer(staff(), label)).principal;

/** Class settings, as a person who may change them sets them; null takes one away. */
const settings = (values: Record<string, unknown>) =>
  run("extensionSettings.update", { extension: "bookings", values }, staff());

/** 10:00 UTC, `days` days from now. */
const at = (days: number, hour = 10) => {
  const day = new Date(Date.now() + days * DAY).toISOString().slice(0, 10);
  return new Date(Date.parse(`${day}T00:00:00Z`) + hour * HOUR).toISOString();
};
const klass = (startsAt: string, { type = strength, places = 10 } = {}) =>
  create(CLASS, {
    classType: type,
    startsAt,
    endsAt: new Date(Date.parse(startsAt) + HOUR).toISOString(),
    timezone: "UTC",
    places,
  });
const classType = (more: Record<string, unknown> = {}) =>
  create("bookings.classtype", { name: unique("Strength"), ...more });

/** The same class on three weeks: two open now (booking opens 14 days before), the third in 2 days. */
async function weeks(type: string, { places = 10, days = [2, 9, 16] } = {}) {
  return Promise.all(days.map((day) => klass(at(day), { type, places })));
}

async function givePass(who: { personId: string }, uses = 20, values = {}): Promise<string> {
  const type = await create("memberships.passtype", {
    title: unique("Pack "),
    price: 50,
    uses,
    validDays: 60,
    status: "on_sale",
    ...values,
  });
  const given = await run<{ passId: string }>(
    "x.memberships.givePass",
    { personId: who.personId, passTypeId: type, reason: "Integration test" },
    staff(),
  );
  return given.passId;
}

interface Dated {
  classId: string;
  result: string;
  message: string | null;
}
interface SetAnswer {
  result: string;
  reason?: string;
  message?: string;
  repeatId: string;
  dates: Dated[];
}
const set = (who: CustomerPrincipal, classId: string, more = {}) =>
  run<SetAnswer>("x.bookings.repeatSet", { classId, ...more }, as(who));
interface Weekly {
  id: string;
  personId: string;
  state: string;
  weekday: number;
  minute: number;
  held: number;
  notBooked: { reason: string } | null;
  weeks: { date: string; classId: string; state: string; opensAt: string | null }[];
}
const repeats = async (who: CustomerPrincipal, more = {}) =>
  (await run<{ repeats: Weekly[] }>("x.bookings.repeats", more, as(who))).repeats;
/** Each week of someone's one weekly booking, as they are shown it. */
const statesOf = async (who: CustomerPrincipal) =>
  (await repeats(who))[0]?.weeks.map((week) => week.state);

/** The states of someone's bookings, soonest class first, as the database has them. */
const bookingsOf = async (personId: string) => {
  const { items } = await run<{ items: { id: string; values: Record<string, unknown> }[] }>(
    "record.list",
    { object: BOOKING, filter: { field: "person", op: "eq", value: personId }, limit: 100 },
    staff(),
  );
  return items.map((one) => ({ id: one.id, ...one.values })) as unknown as {
    id: string;
    class: string;
    state: string;
    repeat: string | null;
    movedFrom: string | null;
  }[];
};
const onClass = async (who: CustomerPrincipal, classId: string) =>
  (await bookingsOf(who.personId)).filter((one) => one.class === classId).map((one) => one.state);

/**
 * The minute cron's step: now, or some days on just after 10:00, when a class 14 days later opens,
 * whatever the time of day the test runs.
 */
const tick = (days = 0) =>
  runRepeatsDue(db, {
    clock: () => (days ? new Date(Date.parse(at(days)) + 60_000) : new Date()),
    max: 200,
  });

let strength: string;

beforeAll(async () => {
  admin = await createAdmin();
  await setPreset("balanced");
  await refreshSchemaRegistry(db.query);
  for (const id of ["bookings", "memberships"]) {
    await run("extension.install", { id, shipped: true }, staff());
  }
  await refreshSchemaRegistry(db.query);
  strength = await classType();
}, 120_000);

beforeEach(() =>
  settings({
    opensDays: 14,
    repeatAllowed: "everyone",
    changeAllowed: true,
    repeatPlaces: null,
    mostAtOnce: null,
  }),
);

describe("a class every week", () => {
  it("is booked as far as it is open, then by the host as each week opens", async () => {
    const [first, second, third] = await weeks(await classType());
    const who = await member("weekly");
    await givePass(who);
    const made = await set(who, first as string);
    expect(made).toMatchObject({
      result: "set",
      dates: [
        { classId: first, result: "booked" },
        { classId: second, result: "booked" },
      ],
    });
    expect(await repeats(who)).toMatchObject([
      { id: made.repeatId, state: "active", minute: 600, held: 2, notBooked: null },
    ]);
    expect(await statesOf(who)).toEqual(["booked", "booked", "opens"]);
    // The class it was set from is theirs too, though they booked it themselves.
    expect((await bookingsOf(who.personId)).map((one) => one.repeat).sort()).toEqual(
      [made.repeatId, null].sort(),
    );
    // Asked again: the one there is.
    expect(await set(who, second as string)).toMatchObject({ repeatId: made.repeatId, dates: [] });

    await tick();
    expect(await onClass(who, third as string)).toEqual([]);
    await tick(2);
    expect(await onClass(who, third as string)).toEqual(["booked"]);
  });

  it("goes on when this week is full, and joins the waitlist only if they asked to", async () => {
    const type = await classType();
    const [first, second] = await weeks(type);
    await run("record.update", { object: CLASS, id: first, values: { places: 1 } }, staff());
    const early = await member("early");
    await givePass(early);
    await run("x.bookings.book", { classId: first }, as(early));

    const waits = await member("waits");
    await givePass(waits);
    expect((await set(waits, first as string)).dates.map((d) => d.result)).toEqual([
      "waiting",
      "booked",
    ]);
    const not = await member("nowait");
    await givePass(not);
    const made = await set(not, first as string, { waitlist: false });
    expect(made.dates).toMatchObject([
      { result: "refused", message: "This class is full." },
      { classId: second, result: "booked" },
    ]);
  });

  it("pressed again after agreeing to something, books the dates the first press did not get to", async () => {
    const type = await classType();
    const [first, second, third] = await weeks(type);
    const who = await member("agrees");
    await givePass(who);
    await run("x.bookings.book", { classId: first }, as(who));
    const { id } = await run<{ id: string }>(
      "agreement.create",
      { title: unique("Fixture waiver"), kind: "waiver" },
      staff(),
    );
    const block = { type: "paragraph", content: [{ type: "text", text: "Fixture text." }] };
    const saved = await run<{ hash: string; rev: number }>(
      "agreement.draft.save",
      { id, body: { blocks: [block] }, tickLabel: "I have read this fixture" },
      staff(),
    );
    const { version } = await run<{ version: { id: string } }>(
      "agreement.publish",
      { documentId: id, draftHash: saved.hash, draftRev: saved.rev, number: 1, change: "small" },
      staff(),
    );
    await run("agreement.attach", { documentId: id, points: ["booking"] }, staff());
    try {
      // Theirs already, so the first class asks nothing; the next one does, once it is set.
      await expect(set(who, first as string)).rejects.toThrow();
      expect(await onClass(who, second as string)).toEqual([]);
      await run(
        "me.agreements.accept",
        { versionId: version.id, typedName: "Fixture Name" },
        as(who),
      );
      expect((await set(who, first as string)).dates).toMatchObject([
        { classId: second, result: "booked" },
      ]);
      // One they cancel is not booked again by pressing once more.
      const held = (await bookingsOf(who.personId)).find((one) => one.class === second);
      await run("x.bookings.cancel", { bookingId: held?.id, confirm: true }, as(who));
      expect((await set(who, first as string)).dates).toEqual([]);
      expect(await onClass(who, second as string)).toEqual(["cancelled"]);
      await tick(2);
      expect(await onClass(who, third as string)).toEqual(["booked"]);
    } finally {
      await run("agreement.retire", { documentId: id }, staff());
    }
  });

  it("is refused, with nothing set, when there is nothing to pay with", async () => {
    const [first] = await weeks(await classType());
    const who = await member("nothing");
    expect(await set(who, first as string)).toMatchObject({ result: "refused", reason: "no_use" });
    expect(await repeats(who)).toEqual([]);
    expect(await bookingsOf(who.personId)).toEqual([]);
  });

  it("never goes past what they hold: a pack of one books one week and says why the next was not", async () => {
    const [first, second] = await weeks(await classType());
    const who = await member("pack");
    await givePass(who, 1);
    const made = await set(who, first as string);
    expect(made.dates.map((d) => d.result)).toEqual(["booked", "refused"]);
    expect(await onClass(who, second as string)).toEqual([]);
    await tick(2);
    expect((await repeats(who))[0]?.notBooked).toMatchObject({ reason: "no_uses_left" });
  });

  it("is for everyone, for chosen plans or for nobody; staff may always set one", async () => {
    const type = await classType();
    const [first] = await weeks(type);
    const who = await member("allowed");
    await givePass(who);
    const may = () => run<{ may: boolean }>("x.bookings.repeatFor", { classId: first }, as(who));
    expect((await may()).may).toBe(true);
    await settings({ repeatAllowed: "nobody" });
    expect((await may()).may).toBe(false);
    expect(await set(who, first as string)).toMatchObject({ reason: "repeats_off" });
    await settings({ repeatAllowed: "plans" });
    expect(await set(who, first as string)).toMatchObject({ reason: "not_on_plan" });
    await givePass(who, 20, { repeatsClasses: true });
    expect((await may()).may).toBe(true);
    // Past the pack's tools, the host refuses it all the same.
    await settings({ repeatAllowed: "nobody" });
    await expect(
      run(
        "my.create",
        {
          object: REPEAT,
          values: { classType: type, weekday: 1, minute: 600 },
        },
        as(who),
      ),
    ).rejects.toThrow();

    const theirs = await run<{ result: string; repeatId: string }>(
      "x.bookings.repeatSetFor",
      { classId: first, personId: who.personId },
      staff(),
    );
    expect(theirs.result).toBe("set");
    await tick();
    expect(await onClass(who, first as string)).toEqual(["booked"]);
    const listed = await run<{ repeats: { id: string; byStaff: boolean; name: string }[] }>(
      "x.bookings.repeatsFor",
      { classId: first },
      staff(),
    );
    expect(listed.repeats).toMatchObject([{ id: theirs.repeatId, byStaff: true }]);
    expect(
      await run("x.bookings.repeatStopFor", { repeatId: theirs.repeatId, keep: false }, staff()),
    ).toEqual({ result: "stopped", cancelled: 2, kept: 0 });
  });
});

describe("skipping and stopping", () => {
  it("a week skipped gives its place back and is not booked again; put back, it is booked", async () => {
    const [, second, third] = await weeks(await classType());
    const who = await member("skips");
    await givePass(who);
    const made = await set(who, second as string);
    const skip = (date: string, on = true) =>
      run<{ result: string; reason?: string; booked: boolean }>(
        "x.bookings.repeatSkip",
        { repeatId: made.repeatId, date, skip: on },
        as(who),
      );
    const day = (days: number) => at(days).slice(0, 10);
    expect(await skip(day(9))).toMatchObject({ result: "skipped" });
    expect(await skip(day(16))).toMatchObject({ result: "skipped" });
    expect(await onClass(who, second as string)).toEqual(["cancelled"]);
    await tick(2);
    expect(await onClass(who, third as string)).toEqual([]);
    expect(await skip(day(9), false)).toMatchObject({ result: "put_back", booked: true });
    expect((await onClass(who, second as string)).sort()).toEqual(["booked", "cancelled"]);
  });

  it("a week whose cancel would be late is not skipped", async () => {
    const soon = await classType({ lateMinutes: 10_000 });
    const [first] = await weeks(soon);
    const who = await member("late");
    await givePass(who);
    const made = await set(who, first as string);
    expect(
      await run(
        "x.bookings.repeatSkip",
        { repeatId: made.repeatId, date: at(2).slice(0, 10) },
        as(who),
      ),
    ).toMatchObject({ result: "refused", reason: "too_late" });
    expect(await onClass(who, first as string)).toEqual(["booked"]);
    // Stopped, the one that would be late stays booked, and it says so.
    expect(
      await run("x.bookings.repeatStop", { repeatId: made.repeatId, keep: false }, as(who)),
    ).toEqual({ result: "stopped", cancelled: 1, kept: 1 });
    await tick(2);
    expect((await bookingsOf(who.personId)).length).toBe(2);
  });

  it("stopped with those booked kept, and nothing more is booked", async () => {
    const [first] = await weeks(await classType());
    const who = await member("keeps");
    await givePass(who);
    const made = await set(who, first as string);
    expect(
      await run("x.bookings.repeatStop", { repeatId: made.repeatId, keep: true }, as(who)),
    ).toEqual({ result: "stopped", cancelled: 0, kept: 2 });
    await tick(2);
    expect((await bookingsOf(who.personId)).map((one) => one.state)).toEqual(["booked", "booked"]);
    expect(await repeats(who)).toEqual([]);
  });
});

describe("the next dates in one go", () => {
  it("ten dates of the same class, each by the rules of one", async () => {
    await settings({ opensDays: 56 });
    const type = await classType({ opensDays: 80 });
    const ids = await weeks(type, { days: Array.from({ length: 11 }, (_, i) => 2 + i * 7) });
    const who = await member("ten");
    await givePass(who, 11, { validDays: 120 });
    await run("x.bookings.book", { classId: ids[0] }, as(who));
    const { dates } = await run<{ dates: { classId: string }[] }>(
      "x.bookings.repeatFor",
      { classId: ids[0] },
      as(who),
    );
    expect(dates.map((d) => d.classId)).toEqual(ids.slice(1));
    const booked = await run<{ dates: Dated[] }>(
      "x.bookings.bookDates",
      { classIds: dates.map((d) => d.classId) },
      as(who),
    );
    expect(booked.dates.map((d) => d.result)).toEqual(Array(10).fill("booked"));
    // The pack is used up: another is refused in words, and nothing is set every week.
    const more = await klass(at(3), { type });
    expect(await run("x.bookings.bookDates", { classIds: [more] }, as(who))).toMatchObject({
      dates: [{ result: "refused" }],
    });
    expect(await repeats(who)).toEqual([]);
  });
});

describe("changing to another time", () => {
  const options = (who: CustomerPrincipal, bookingId: string) =>
    run<{ result: string; reason?: string; until: string; classes: { id: string }[] }>(
      "x.bookings.changeOptions",
      { bookingId },
      as(who),
    );
  const change = (who: CustomerPrincipal, bookingId: string, toClassId: string) =>
    run<{ result: string; reason?: string; bookingId: string }>(
      "x.bookings.change",
      { bookingId, toClassId },
      as(who),
    );
  const booked = async (label: string, type: string, day = 3) => {
    const who = await member(label);
    const passId = await givePass(who, 2);
    const from = await klass(at(day), { type });
    const made = await run<{ bookingId: string }>("x.bookings.book", { classId: from }, as(who));
    return { who, passId, from, id: made.bookingId };
  };

  it("offers the same class where there is a place, and moves in one step", async () => {
    const type = await classType();
    const { who, from, id } = await booked("change", type);
    const other = await klass(at(4), { type });
    const full = await klass(at(5), { type, places: 1 });
    const someone = await member("taken");
    await givePass(someone);
    await run("x.bookings.book", { classId: full }, as(someone));
    await klass(at(20), { type });
    await klass(at(4), { type: await classType() });
    const offered = await options(who, id);
    expect(offered.classes.map((c) => c.id)).toEqual([other]);
    expect(offered.until).toBe(new Date(Date.parse(at(3)) - HOUR).toISOString());

    // To the full one: nothing changes, and it says so.
    expect(await change(who, id, full)).toMatchObject({ result: "refused", reason: "full" });
    expect(await onClass(who, from)).toEqual(["booked"]);

    const done = await change(who, id, other);
    expect(done).toMatchObject({ result: "changed" });
    expect(await onClass(who, from)).toEqual(["moved"]);
    expect(await onClass(who, other)).toEqual(["booked"]);
    expect(await change(who, id, other)).toMatchObject({ reason: "not_booked" });
  });

  it("not once a cancel would be late, nor where the gym has it off, nor to another class", async () => {
    const late = await booked("toolate", await classType({ lateMinutes: 10_000 }));
    expect(await options(late.who, late.id)).toMatchObject({ reason: "too_late" });

    const type = await classType();
    const { who, id } = await booked("off", type);
    const other = await klass(at(4), { type });
    expect(await change(who, id, await klass(at(4), { type: await classType() }))).toMatchObject({
      result: "refused",
      reason: "not_found",
    });
    await settings({ changeAllowed: false });
    expect(await options(who, id)).toMatchObject({ reason: "change_off" });
    expect(await change(who, id, other)).toMatchObject({ reason: "change_off" });
  });

  it("a week changed is not booked again, and the weekly booking goes on", async () => {
    const type = await classType();
    const [first, second] = await weeks(type);
    const other = await klass(at(4), { type });
    const who = await member("weekmoved");
    await givePass(who);
    await set(who, first as string);
    const held = (await bookingsOf(who.personId)).find((one) => one.class === first);
    expect(await change(who, held?.id as string, other)).toMatchObject({ result: "changed" });
    await tick();
    expect(await onClass(who, first as string)).toEqual(["moved"]);
    expect(await onClass(who, second as string)).toEqual(["booked"]);
  });
});

describe("whose it is", () => {
  it("a parent sets, reads, skips and stops one for a child, paid by the child's pass", async () => {
    const [first] = await weeks(await classType());
    const parent = await member("parent");
    const child = (
      await run<{ id: string }>("person.create", { givenName: unique("Leo") }, staff())
    ).id;
    await run("person.link.add", { guardianId: parent.personId, dependantId: child }, staff());
    await givePass({ personId: child });
    const made = await set(parent, first as string, { forPersonId: child });
    expect(made.dates.map((d) => d.result)).toEqual(["booked", "booked"]);
    expect(await repeats(parent)).toMatchObject([{ personId: child }]);
    expect((await bookingsOf(child)).length).toBe(2);
    expect(
      await run("x.bookings.repeatStop", { repeatId: made.repeatId, keep: false }, as(parent)),
    ).toMatchObject({ cancelled: 2 });
  });

  it("nobody reads, skips, stops or changes someone else's", async () => {
    const type = await classType();
    const [first, second] = await weeks(type);
    const who = await member("owner");
    await givePass(who);
    const made = await set(who, first as string);
    const [booking] = await bookingsOf(who.personId);
    const other = await member("other");
    await givePass(other);
    expect(await repeats(other)).toEqual([]);
    expect(await repeats(other, { personId: who.personId })).toEqual([]);
    const theirs = { repeatId: made.repeatId };
    for (const [tool, input] of [
      ["repeatSkip", { ...theirs, date: at(2).slice(0, 10) }],
      ["repeatStop", { ...theirs, keep: false }],
      ["repeatFollow", theirs],
      ["changeOptions", { bookingId: booking?.id }],
      ["change", { bookingId: booking?.id, toClassId: second }],
    ] as const) {
      expect(await run(`x.bookings.${tool}`, input, as(other)), tool).toMatchObject({
        result: "refused",
        reason: "not_found",
      });
    }
    await expect(
      run("x.bookings.repeatFor", { classId: first, forPersonId: who.personId }, as(other)),
    ).rejects.toThrow();
    expect(
      await set(other, first as string, { forPersonId: who.personId }).catch(() => null),
    ).toBeNull();
    for (const tool of ["repeatsFor", "repeatSetFor", "repeatStopFor"]) {
      await expect(
        run(`x.bookings.${tool}`, { personId: who.personId }, as(other)),
      ).rejects.toThrow();
    }
    expect(await statesOf(who)).toEqual(["booked", "booked", "opens"]);
  });
});

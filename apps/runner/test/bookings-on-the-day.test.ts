// The day of a class (stage 173, ADRs 2330 to 2333) on the shipped packs, in the real host: a place
// given away five minutes before the start and who can no longer check in to it; a class with too
// few people called off once, its visits back; places for each coach, one off sick removing nobody;
// younger children counted by their own number; and places kept for staff until they are let go.
//
// Clocks: a tool reads the real clock, so classes start at a time from now; the minute cron's steps
// are given theirs.
import {
  type ActingUser,
  type CustomerPrincipal,
  type InvocationContext,
  type OutsideInvocationContext,
  refreshSchemaRegistry,
  runKeepsDue,
  runTimedMovesDue,
  runWaitlistDue,
} from "@composable-os/core";
import { env } from "@composable-os/db/testing/env";
import { beforeAll, describe, expect, it } from "vitest";
import { racingDatabase } from "../../../packages/core/test/racing-database.ts";
import { integrationRuntime } from "../src/integrations/runtime.ts";
import { setPreset } from "./automation-fixture.ts";
import { rawSql } from "./database.ts";
import { createAdmin, db, newCustomer, run, unique } from "./helpers.ts";
import { gymHost as shippedHost } from "./pack-files.ts";

const integrations = integrationRuntime(env);
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const ZONE = "Australia/Sydney";
const CLASS = "bookings.class";
const BOOKING = "bookings.booking";
const COACH = "bookings.staffmember";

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
const update = (object: string, id: string, values: Record<string, unknown>) =>
  run("record.update", { object, id, values }, staff());
const get = async (object: string, id: string) =>
  (await run<{ values: Record<string, unknown> }>("record.get", { object, id }, staff())).values;
const member = async (label: string) => (await newCustomer(staff(), label)).principal;
const inMinutes = (n: number) => new Date(Date.now() + n * MINUTE).toISOString();

const classType = (values: Record<string, unknown> = {}) =>
  create("bookings.classtype", { name: unique("Type "), opensDays: 35, ...values });
const klass = (type: string, startsAt: string, values: Record<string, unknown> = {}) =>
  create(CLASS, {
    classType: type,
    startsAt,
    endsAt: new Date(Date.parse(startsAt) + HOUR).toISOString(),
    timezone: ZONE,
    places: 10,
    ...values,
  });

type BookOut = { result: string; bookingId: string; reason?: string; message?: string };
const book = (who: CustomerPrincipal, classId: string) =>
  run<BookOut>("x.bookings.book", { classId }, as(who));
const bookFor = (who: CustomerPrincipal, classId: string, extra: Record<string, unknown> = {}) =>
  run<BookOut>("x.bookings.bookFor", { classId, personId: who.personId, ...extra }, staff());
const counter = (id: string) =>
  rawSql.first(
    "SELECT places, held, taken FROM core_capacity WHERE object_type = ? AND record_id = ?",
    CLASS,
    id,
  );

let pack: Promise<string> | undefined;
async function givePass(who: CustomerPrincipal): Promise<string> {
  pack ??= create("memberships.passtype", {
    title: unique("Pack "),
    price: 50,
    uses: 5,
    validDays: 60,
    status: "on_sale",
  });
  const type = await pack;
  const given = await run<{ passId: string }>(
    "x.memberships.givePass",
    { personId: who.personId, passTypeId: type, reason: "Test" },
    staff(),
  );
  return given.passId;
}
const left = async (pass: string) => (await get("memberships.pass", pass)).left;

/** Members with a pass each. */
async function people(count: number): Promise<CustomerPrincipal[]> {
  const all = await Promise.all(Array.from({ length: count }, (_, i) => member(`day${i}`)));
  for (const one of all) await givePass(one);
  return all;
}
const child = async (years: number) => {
  const who = await member(`child${years}`);
  await givePass(who);
  const born = new Date();
  born.setUTCFullYear(born.getUTCFullYear() - years);
  born.setUTCDate(born.getUTCDate() - 7);
  await run(
    "person.birthDate.set",
    { personId: who.personId, birthDate: born.toISOString().slice(0, 10) },
    staff(),
  );
  return who;
};
const setting = (values: Record<string, unknown>) =>
  run("extensionSettings.update", { extension: "bookings", values }, staff());

beforeAll(async () => {
  admin = await createAdmin();
  await setPreset("balanced");
  await refreshSchemaRegistry(db.query);
  for (const id of ["bookings", "memberships"]) {
    await run("extension.install", { id, shipped: true }, staff());
  }
  await refreshSchemaRegistry(db.query);
}, 120_000);

describe("a place given away", () => {
  it("at exactly five minutes before, goes to the next person, and the first can't check in to it", async () => {
    const type = await classType({ giveAwayMinutes: 5, promotionMinutes: 0 });
    const start = inMinutes(30);
    const k = await klass(type, start, { places: 1 });
    const [first, next] = (await people(2)) as [CustomerPrincipal, CustomerPrincipal];
    const pass = await givePass(first);
    const { bookingId } = await book(first, k);
    const waits = await book(next, k);
    expect(waits.result).toBe("waiting");
    const at = (before: number) => () => new Date(Date.parse(start) - before);

    await runTimedMovesDue(db, { clock: at(5 * MINUTE + 1) });
    expect((await get(BOOKING, bookingId)).state).toBe("booked");
    await runTimedMovesDue(db, { clock: at(5 * MINUTE) });
    expect((await get(BOOKING, bookingId)).state).toBe("given_away");
    // Not a no-show here: nothing used, nothing to settle.
    expect((await get(BOOKING, bookingId)).missedAt).toBeNull();
    expect(await left(pass)).toBe(5);
    await runWaitlistDue(db, { clock: at(5 * MINUTE) });
    expect((await get(BOOKING, waits.bookingId)).state).toBe("booked");
    expect(await counter(k)).toEqual({ places: 1, held: 0, taken: 1 });

    // They walk in at four minutes before: the door does not tick them in to it.
    await run("visit.arrive", { personId: first.personId }, staff({ clock: at(4 * MINUTE) })).catch(
      () => undefined,
    );
    expect((await get(BOOKING, bookingId)).state).toBe("given_away");
    // Whoever got the place later keeps it, though they have not come either.
    await runTimedMovesDue(db, { clock: at(4 * MINUTE) });
    expect((await get(BOOKING, waits.bookingId)).state).toBe("booked");
  });

  it("counts as a no-show only where the business says so", async () => {
    await setting({ giveAwayCounts: true });
    try {
      const type = await classType({ giveAwayMinutes: 10 });
      const start = inMinutes(40);
      const k = await klass(type, start);
      const [who] = (await people(1)) as [CustomerPrincipal];
      const { bookingId } = await book(who, k);
      const pass = (await get(BOOKING, bookingId)).holder as string;
      await runTimedMovesDue(db, { clock: () => new Date(Date.parse(start) - 10 * MINUTE) });
      expect(await get(BOOKING, bookingId)).toMatchObject({ state: "no_show_given" });
      expect((await get(BOOKING, bookingId)).missedAt).not.toBeNull();
      expect(await left(pass)).toBe(4);
      expect(await counter(k)).toEqual({ places: 10, held: 0, taken: 0 });
    } finally {
      await setting({ giveAwayCounts: null });
    }
  });

  it("is never done for a class type that says 0, nor long after its moment", async () => {
    await setting({ giveAwayMinutes: 5 });
    try {
      const [a, b] = (await people(2)) as [CustomerPrincipal, CustomerPrincipal];
      const start = inMinutes(60);
      const never = await book(a, await klass(await classType({ giveAwayMinutes: 0 }), start));
      const late = await book(b, await klass(await classType(), start));
      // The cron was off for twenty minutes: the class has started, and nobody loses their place.
      await runTimedMovesDue(db, { clock: () => new Date(Date.parse(start) + 15 * MINUTE) });
      expect((await get(BOOKING, late.bookingId)).state).toBe("booked");
      await runTimedMovesDue(db, { clock: () => new Date(Date.parse(start) - 5 * MINUTE) });
      expect((await get(BOOKING, late.bookingId)).state).toBe("given_away");
      expect((await get(BOOKING, never.bookingId)).state).toBe("booked");
    } finally {
      await setting({ giveAwayMinutes: null });
    }
  });
});

describe("a place given away before anybody could check in", () => {
  it("waits until check-in has been open five minutes, and never is where it opens later than that", async () => {
    const start = inMinutes(150);
    const [a, b] = (await people(2)) as [CustomerPrincipal, CustomerPrincipal];
    const early = await classType({ checkInOpensMinutes: 60, giveAwayMinutes: 90 });
    const { bookingId } = await book(a, await klass(early, start));
    const shut = await classType({ checkInOpensMinutes: 5, giveAwayMinutes: 10 });
    const kept = await book(b, await klass(shut, start));
    const sweep = (before: number) =>
      runTimedMovesDue(db, { clock: () => new Date(Date.parse(start) - before * MINUTE) });
    for (const before of [90, 80, 60, 56]) await sweep(before);
    expect((await get(BOOKING, bookingId)).state).toBe("booked");
    // What people are told is when it happens.
    const { items } = await run<{ items: { at: string }[] }>(
      "state.ahead",
      { object: BOOKING, ids: [bookingId, kept.bookingId] },
      staff(),
    );
    expect(items.map((i) => Date.parse(i.at))).toEqual([Date.parse(start) - 55 * MINUTE]);
    await sweep(55);
    expect((await get(BOOKING, bookingId)).state).toBe("given_away");
    for (const before of [10, 5, 1]) await sweep(before);
    expect((await get(BOOKING, kept.bookingId)).state).toBe("booked");
  });
});

describe("a class with too few people", () => {
  const few = { smallClassFewer: 2, smallClassMinutes: 120, smallClassThen: "cancel" };

  it("with 1 booked and 2 needed is called off two hours before, once, with the visit back", async () => {
    const type = await classType(few);
    const start = inMinutes(180);
    const [one, two, three] = (await people(3)) as [
      CustomerPrincipal,
      CustomerPrincipal,
      CustomerPrincipal,
    ];
    const small = await klass(type, start);
    const enough = await klass(type, start);
    const { bookingId } = await book(one, small);
    const pass = (await get(BOOKING, bookingId)).holder as string;
    await book(two, enough);
    await book(three, enough);
    const at = (before: number) => () => new Date(Date.parse(start) - before);
    expect((await runTimedMovesDue(db, { clock: at(2 * HOUR + MINUTE) })).moved).toBe(0);
    expect((await runTimedMovesDue(db, { clock: at(2 * HOUR) })).moved).toBe(1);
    expect(await get(CLASS, small)).toMatchObject({
      state: "cancelled",
      membersReason: "Too few people booked",
    });
    expect((await get(CLASS, enough)).state).toBe("scheduled");
    expect((await get(BOOKING, bookingId)).state).toBe("cancelled_by_us");
    expect(await left(pass)).toBe(5);
    expect((await runTimedMovesDue(db, { clock: at(2 * HOUR - MINUTE) })).moved).toBe(0);
  });

  it("counts as it stood at the time: somebody cancelling minutes later calls nothing off", async () => {
    const type = await classType(few);
    // Looked at five minutes ago.
    const start = inMinutes(115);
    const [stays, small] = [await klass(type, start), await klass(type, start)];
    const [one, two, three] = (await people(3)) as [
      CustomerPrincipal,
      CustomerPrincipal,
      CustomerPrincipal,
    ];
    const both = [await bookFor(one, stays), await bookFor(two, stays)];
    const alone = await bookFor(three, small);
    for (const { bookingId } of [...both, alone]) {
      await rawSql.run(
        "UPDATE core_transition_history SET entered_at = ? WHERE object_type = ? AND record_id = ?",
        inMinutes(-60),
        BOOKING,
        bookingId,
      );
    }
    await run("x.bookings.cancelFor", { bookingId: both[1]?.bookingId, reason: "Unwell" }, staff());
    expect(await counter(stays)).toMatchObject({ taken: 1 });
    await runTimedMovesDue(db);
    expect((await get(CLASS, stays)).state).toBe("scheduled");
    expect((await get(CLASS, small)).state).toBe("cancelled");
  });

  it("goes on when staff say so, when staff are asked, and when people just turn up", async () => {
    const start = inMinutes(180);
    const at = { clock: () => new Date(Date.parse(start) - 2 * HOUR) };
    const kept = await klass(await classType(few), start, { keepOn: true });
    const asked = await klass(await classType({ ...few, smallClassThen: "ask" }), start);
    const open = await klass(await classType({ ...few, turnUp: true }), start);
    await runTimedMovesDue(db, at);
    for (const id of [kept, asked, open]) expect((await get(CLASS, id)).state).toBe("scheduled");
  });
});

describe("places for each coach", () => {
  const coach = async () => create(COACH, { name: unique("Coach ") });

  const kept = async (k: string) =>
    (
      await run<{ items: Record<string, unknown>[] }>(
        "capacity.kept",
        { object: CLASS, ids: [k] },
        staff(),
      )
    ).items[0];

  it("two coaches with 4 each give 8; one off shows 3 over and removes nobody", async () => {
    const type = await classType({ coachPlaces: 4 });
    const [mia, dev] = [await coach(), await coach()];
    const k = await klass(type, inMinutes(3 * 24 * 60), { staffMember: mia, places: 20 });
    const second = await create("bookings.classcoach", { class: k, staffMember: dev });
    const all = await Promise.all(Array.from({ length: 7 }, (_, i) => member(`each${i}`)));
    const got: BookOut[] = [];
    for (const who of all) got.push(await bookFor(who, k, { paidAtDesk: true }));
    expect(got.every((b) => b.result === "booked")).toBe(true);
    expect(await kept(k)).toMatchObject({ limit: 8, over: 0, each: 4, people: 2 });
    await update("bookings.classcoach", second, { state: "cancelled" });
    expect(await kept(k)).toMatchObject({ limit: 4, over: 3, people: 1 });
    const states = await Promise.all(got.map((b) => get(BOOKING, b.bookingId)));
    expect(states.every((b) => b.state === "booked")).toBe(true);
  }, 60_000);

  it("a coach added gives a place to whoever waits; over its number it takes nobody", async () => {
    const type = await classType({ coachPlaces: 1, promotionMinutes: 0 });
    const [mia, dev] = [await coach(), await coach()];
    const k = await klass(type, inMinutes(3 * 24 * 60), { staffMember: mia, places: 20 });
    const [a, b, c] = (await people(3)) as [
      CustomerPrincipal,
      CustomerPrincipal,
      CustomerPrincipal,
    ];
    expect((await book(a, k)).result).toBe("booked");
    const waits = await book(b, k);
    expect(waits.result).toBe("waiting");
    const second = await create("bookings.classcoach", { class: k, staffMember: dev });
    await runWaitlistDue(db);
    expect((await get(BOOKING, waits.bookingId)).state).toBe("booked");
    expect(await kept(k)).toMatchObject({ limit: 2, over: 0 });
    await update("bookings.classcoach", second, { state: "cancelled" });
    expect((await book(c, k)).result).toBe("waiting");
    expect(await kept(k)).toMatchObject({ limit: 1, over: 1 });
  });

  it("counts children under 3 four to a coach and the rest ten", async () => {
    const type = await classType({ coachPlaces: 10, youngUnder: 3, youngCoachPlaces: 4 });
    const k = await klass(type, inMinutes(3 * 24 * 60), { staffMember: await coach(), places: 30 });
    for (const one of [await child(2), await child(2), await child(2)]) {
      expect((await book(one, k)).result).toBe("booked");
    }
    // Three quarters of one coach is taken: two older children fit, and no third.
    expect((await book(await child(5), k)).result).toBe("booked");
    expect((await bookFor(await child(2), k)).result).toBe("refused");
    expect((await book(await child(5), k)).result).toBe("booked");
    expect((await book(await child(5), k)).result).not.toBe("booked");
  }, 60_000);
});

describe("two young children at once for the last place of their age", () => {
  it("counts the one that landed while the other was being worked out", async () => {
    const type = await classType({ coachPlaces: 10, youngUnder: 3, youngCoachPlaces: 2 });
    const who = await create(COACH, { name: unique("Coach ") });
    const k = await klass(type, inMinutes(3 * 24 * 60), { staffMember: who, places: 30 });
    const [first, second, third] = [await child(2), await child(2), await child(2)];
    expect((await bookFor(first, k)).result).toBe("booked");
    // The other lands just after this one has read whose places are taken.
    const race = racingDatabase(db, {
      afterRead: {
        matches: (sql, parameters) =>
          parameters.includes(JSON.stringify([k])) && /^select .*"booked_by"/i.test(sql),
        run: async () => expect((await bookFor(second, k)).result).toBe("booked"),
      },
    });
    // As a tool makes it: a tool's own calls read through its host's handle, not this one.
    const made = run(
      "record.create",
      { object: BOOKING, values: { class: k, person: third.personId, state: "booked" } },
      staff({ db: race.db }),
    );
    await expect(made).rejects.toMatchObject({ code: expect.any(String) });
    expect(race.fired).toBe(true);
    expect(await counter(k)).toMatchObject({ taken: 2 });
  });
});

describe("places kept for staff", () => {
  it("only staff book them until they are let go", async () => {
    const type = await classType({ staffPlaces: 1, staffPlacesMinutes: 60 });
    const start = inMinutes(6 * 60);
    const k = await klass(type, start, { places: 2 });
    const [a, b, c] = (await people(3)) as [
      CustomerPrincipal,
      CustomerPrincipal,
      CustomerPrincipal,
    ];
    expect((await book(a, k)).result).toBe("booked");
    expect((await book(b, k)).result).toBe("waiting");
    expect((await bookFor(c, k)).result).toBe("booked");
    expect(await counter(k)).toEqual({ places: 2, held: 0, taken: 2 });
  });

  it("goes to whoever waits when it is let go", async () => {
    const type = await classType({ staffPlaces: 1, staffPlacesMinutes: 60, promotionMinutes: 0 });
    const start = inMinutes(6 * 60);
    const k = await klass(type, start, { places: 1 });
    const [a] = (await people(1)) as [CustomerPrincipal];
    const waits = await book(a, k);
    expect(waits.result).toBe("waiting");
    const clock = () => new Date(Date.parse(start) - HOUR);
    await runKeepsDue(db, { clock });
    await runWaitlistDue(db, { clock });
    expect((await get(BOOKING, waits.bookingId)).state).toBe("booked");
  });
});

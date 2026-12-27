// Stage 31a, build step 3: the Bookings pack (packs/bookings) in the real host, on its own (its
// class types are its own since stage 78, ADR 0980), installed as shipped, with real Postgres and the sandbox. The holders that pay for a booking are the
// Memberships pack's; here a fixture holder stands in for them (`bkfixture.pass`, a runtime
// extension, never the real pack's id, so both can share a database), and this file installs a
// test variant of the pack whose `paidBy` also names the fixture (the shipped declaration names
// only `memberships.membership`, `memberships.pass` and its own `bookings.makeup`). So the spender's declaration (`paidBy`,
// `at` the class's start, the class type copied, the local weekday and minute) is proved against
// the host's allowance behaviour on its own; bookings-memberships.test.ts proves it with the real
// holder. `cos ext test`'s harness does not simulate allowances (ADR 0493), hence this file.
//
// What it shows: Bookings installs without Programs, and Programs is refused before Bookings (a
// domain pack requires a general one, never the reverse); a series makes its classes in local time,
// titled after their class type, and far enough ahead for a class type that opens booking 70 days
// before; a member books on the web's tool with their pass, which spends a use counted at the
// class's time with its class type and local time copied; before booking opens, after it closes,
// a class type booked by staff only and a class that is not scheduled are refused to the member
// (with the class type's own rules over the organisation's, and the organisation's setting when
// the class type has none); one booking per person per class; the places; a cancel more than the
// late-cancel time before is in time and gives the use back, later is late and keeps it, after
// the start is refused and gives nothing back; staff book a walk-in into a staff-only class, paid
// at the desk, spending nothing; and members see places left and their own bookings, never
// anyone else's.
//
// Clocks: the host reads `ctx.clock` in the record operations, which the staff calls here set.
// A pack's tool's own operation calls are made by the runner's executor, which reads the real
// clock, so the classes a member books through a tool are placed hours from the real now, far
// from any boundary; the boundaries to the second are proved by packages/core/test/claimants.test.ts.
import {
  type ActingUser,
  type CustomerPrincipal,
  type ExtensionHost,
  getObject,
  type InvocationContext,
  type OutsideInvocationContext,
  refreshSchemaRegistry,
} from "@composable-os/core";
import { beforeAll, describe, expect, it } from "vitest";
import { setPreset } from "./automation-fixture.ts";
import { createAdmin, db, host, newCustomer, refusal, run, source, unique } from "./helpers.ts";
import { packFiles } from "./pack-files.ts";

const files = {
  programs: packFiles("programs"),
  bookings: testVariant(packFiles("bookings")),
};

/** The pack as shipped, with the fixture holder added to `paidBy` (tests only). */
function testVariant(pack: Record<string, string>): Record<string, string> {
  const shipped = 'paidBy: ["memberships.membership", "memberships.pass", "bookings.makeup"]';
  const index = pack["index.ts"] ?? "";
  if (!index.includes(shipped)) throw new Error("the Bookings pack's paidBy changed");
  return {
    ...pack,
    "index.ts": index.replace(
      shipped,
      'paidBy: ["memberships.membership", "memberships.pass", "bookings.makeup", "bkfixture.pass"]',
    ),
  };
}

/** The extension host of a deployment whose product lists Programs and Bookings. */
const shippedHost: ExtensionHost = {
  ...host,
  shipped: async () => [
    ...(await host.shipped()),
    { id: "bookings", version: "0.1.0" },
    { id: "programs", version: "0.1.0" },
  ],
  commitShipped: (id) =>
    id === "programs" || id === "bookings"
      ? host.commit({
          id,
          files: files[id],
          message: `Shipped ${id} 0.1.0`,
          author: { name: "Composable OS", email: "release@composableos.dev" },
        })
      : host.commitShipped(id),
};

const CLASS = "bookings.class";
const BOOKING = "bookings.booking";
const SERIES = "bookings.series";
const CLASS_TYPE = "bookings.classtype";
const PASS = "bkfixture.pass";
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

let admin: ActingUser;

const staff = (extra: Partial<InvocationContext> = {}): InvocationContext => ({
  actor: "human",
  user: admin,
  origin: { surface: "ui" },
  db,
  extensionHost: shippedHost,
  ...extra,
});
const guest: OutsideInvocationContext = {
  principal: { kind: "public" },
  db,
  extensionHost: shippedHost,
};
const as = (principal: CustomerPrincipal): OutsideInvocationContext => ({
  principal,
  db,
  extensionHost: shippedHost,
});

const create = async (object: string, values: Record<string, unknown>) =>
  (await run<{ id: string }>("record.create", { object, values }, staff())).id;
const get = (object: string, id: string) =>
  run<{ id: string; values: Record<string, unknown> }>("record.get", { object, id }, staff());

const member = async (label: string) => (await newCustomer(staff(), label)).principal;

/** A pass (the fixture holder) for `who`: uses per week, for the class types listed (empty: any). */
const pass = (who: CustomerPrincipal, uses = 3, classTypes: string[] = []) =>
  create(PASS, {
    name: unique("Pass"),
    person: who.personId,
    uses,
    per: "total",
    ...(classTypes.length ? { classTypes } : {}),
  });

let classType: string;
let staffOnlyType: string;
let lateType: string;
let farType: string;

/** A one-off class `startsIn` ms from now, in Sydney, of `type`, with `places`. */
const klass = (startsIn: number, type = classType, places = 10) =>
  create(CLASS, {
    classType: type,
    startsAt: new Date(Date.now() + startsIn).toISOString(),
    endsAt: new Date(Date.now() + startsIn + HOUR).toISOString(),
    timezone: "Australia/Sydney",
    places,
  });

interface Booked {
  result: string;
  bookingId?: string;
  reason?: string;
  opensAt?: string | null;
  holderId?: string | null;
}
const book = (who: CustomerPrincipal, classId: string, extra: Record<string, unknown> = {}) =>
  run<Booked>("x.bookings.book", { classId, ...extra }, as(who));

const left = async (passId: string) => Number((await get(PASS, passId)).values.left);

beforeAll(async () => {
  admin = await createAdmin();
  // The default policy: an AI's destructive call waits for a person.
  await setPreset("balanced");
  // Programs requires Bookings (stage 78, ADR 0980): installed first, it is refused and says so.
  await refreshSchemaRegistry(db.query);
  const early = await refusal(run("extension.install", { id: "programs", shipped: true }, staff()));
  expect(JSON.stringify(early)).toContain("requires the bookings extension");
  // Bookings installs on its own, with its class types, and nothing of Programs'.
  await run("extension.install", { id: "bookings", shipped: true }, staff());
  await refreshSchemaRegistry(db.query);
  expect(getObject("bookings.classtype")?.fields.map((f) => f.name)).toContain("opensDays");
  expect(getObject("programs.assignment")).toBeUndefined();
  await run("extension.install", { id: "programs", shipped: true }, staff());
  // The fixture holder: what the Memberships pack's pass will be.
  await run(
    "extension.install",
    {
      id: "bkfixture",
      files: source(
        "bkfixture",
        `objects: {
          pass: {
            label: "Pass", plural: "Passes", titleField: "name",
            fields: {
              name: { type: "text", label: "Name" },
              person: { type: "relation", label: "Person", to: "person", required: true },
              uses: { type: "number", label: "Uses" },
              per: { type: "select", label: "Per", options: [
                { value: "total", label: "Total" }, { value: "week", label: "Week" },
              ] },
              classTypes: { type: "relation", label: "Class types", to: "bookings.classtype", many: true },
            },
            allowance: {
              holds: {
                person: "person",
                uses: "uses",
                per: { field: "per" },
                spendsOn: { object: "bookings.booking", when: [{ field: "classType", in: "classTypes" }] },
              },
            },
          },
        },
        permissions: { modules: [] },`,
      ),
    },
    staff(),
  );
  await refreshSchemaRegistry(db.query);
  expect(getObject(BOOKING)?.allowance).toMatchObject({
    kind: "spender",
    paidBy: ["memberships.membership", "memberships.pass", "bookings.makeup", "bkfixture.pass"],
    waived: "paidOtherwise",
  });
  classType = await create(CLASS_TYPE, { name: unique("Strength") });
  staffOnlyType = await create(CLASS_TYPE, {
    name: unique("Kids"),
    staffOnly: true,
  });
  // Its own rules: late from 4 hours before, booking closes 2 hours before.
  lateType = await create(CLASS_TYPE, {
    name: unique("Yoga"),
    lateMinutes: 240,
    closesMinutes: 120,
  });
  // Booking opens 70 days ahead: the timetable must reach that far.
  farType = await create(CLASS_TYPE, { name: unique("Camp"), opensDays: 70 });
});

describe("the timetable", () => {
  it("a series makes its classes at the local time, titled after their class type, far enough ahead", async () => {
    const now = "2026-03-30T00:00:00.000Z";
    const seriesId = await run<{ id: string }>(
      "record.create",
      {
        object: SERIES,
        values: {
          classType: farType,
          weekdays: ["tue", "thu"],
          time: "06:00",
          length: 60,
          places: 12,
          firstDate: "2026-03-31",
          timezone: "Australia/Sydney",
        },
      },
      staff({ clock: () => new Date(now) }),
    ).then((r) => r.id);
    // The minute cron runs the series as the host, a batch at a time.
    for (let i = 0; i < 6; i++) {
      const out = await run<{ more: boolean }>(
        "recurring.generate",
        { object: SERIES, id: seriesId },
        staff({ actor: "automation", clock: () => new Date(now) }),
      );
      if (!out.more) break;
    }
    const made = await run<{ items: { values: Record<string, unknown> }[] }>(
      "record.list",
      {
        object: CLASS,
        filter: { field: "series", op: "eq", value: seriesId },
        sort: { field: "startsAt", direction: "asc" },
        limit: 100,
      },
      staff(),
    );
    const starts = made.items.map((c) => String(c.values.startsAt));
    // 06:00 in Sydney: 19:00 UTC the day before in summer time (to 5 April), 20:00 after.
    expect(starts[0]).toBe("2026-03-30T19:00:00.000Z");
    expect(starts).toContain("2026-04-06T20:00:00.000Z");
    // The class type opens 70 days ahead, so the horizon reaches past the default 56.
    expect((starts.at(-1) ?? "").slice(0, 10) >= "2026-06-04").toBe(true);
    const type = await get(CLASS_TYPE, farType);
    expect(made.items[0]?.values).toMatchObject({
      title: type.values.name,
      classType: farType,
      places: 12,
      state: "scheduled",
    });
  });

  it("the public reads the timetable with places left, and never who is booked", async () => {
    const id = await klass(5 * HOUR, classType, 8);
    const who = await member("pub");
    await pass(who);
    expect((await book(who, id)).result).toBe("booked");
    const out = await run<{ classes: Record<string, unknown>[] }>(
      "x.bookings.timetable",
      { from: new Date(Date.now()).toISOString() },
      guest,
    );
    const shown = out.classes.find((c) => c.id === id);
    expect(shown).toMatchObject({ places: { status: "available", available: 7 } });
    expect(JSON.stringify(out)).not.toContain(who.personId);
    // The public cannot read bookings at all.
    expect(await refusal(run("x.bookings.mine", {}, guest))).toMatchObject({
      code: expect.any(String),
    });
  });
});

describe("a member books and cancels", () => {
  it("books with their pass: a use is spent at the class's time, its type and local time copied", async () => {
    const who = await member("book");
    const passId = await pass(who, 3);
    const id = await klass(3 * HOUR);
    const done = await book(who, id);
    expect(done).toMatchObject({ result: "booked", holderId: passId });
    expect(await left(passId)).toBe(2);
    const booking = await get(BOOKING, done.bookingId as string);
    const start = new Date((await get(CLASS, id)).values.startsAt as string);
    const local = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Australia/Sydney",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .format(start)
      .split(":")
      .map(Number) as [number, number];
    expect(booking.values).toMatchObject({
      person: who.personId,
      state: "booked",
      holder: passId,
      classType,
      minute: local[0] * 60 + local[1],
    });
    // One booking per person per class: a second is refused, and spends nothing.
    expect(await book(who, id)).toMatchObject({ result: "refused", reason: "already_booked" });
    expect(await left(passId)).toBe(2);
    // Their own bookings, with the class.
    const mine = await run<{ bookings: { id: string; classId: string }[] }>(
      "x.bookings.mine",
      {},
      as(who),
    );
    expect(mine.bookings.map((b) => b.id)).toEqual([done.bookingId]);
  });

  it("cancels in time (the use comes back), late (it is kept), and not at all after the start", async () => {
    const who = await member("cancel");
    const passId = await pass(who, 5);
    // In time: 3 hours before, late from the organisation's 60 minutes.
    const early = await book(who, await klass(3 * HOUR));
    expect(await left(passId)).toBe(4);
    const preview = await run<{ result: string; state: string }>(
      "x.bookings.cancel",
      { bookingId: early.bookingId },
      as(who),
    );
    expect(preview).toMatchObject({ result: "preview", state: "cancelled" });
    expect((await get(BOOKING, early.bookingId as string)).values.state).toBe("booked");
    expect(
      await run(
        "x.bookings.cancel",
        { bookingId: early.bookingId, confirm: true, expect: "cancelled" },
        as(who),
      ),
    ).toMatchObject({ result: "cancelled", late: false });
    expect(await left(passId)).toBe(5);

    // Late: the class type's own rule (late from 4 hours) over the organisation's.
    const late = await book(who, await klass(3 * HOUR, lateType));
    expect(late.result).toBe("booked");
    expect(await left(passId)).toBe(4);
    expect(await run("x.bookings.cancel", { bookingId: late.bookingId }, as(who))).toMatchObject({
      result: "preview",
      state: "late_cancelled",
      late: true,
    });
    // Asking to cancel "in time" is refused: it is late, and the use is not given back.
    expect(
      await run(
        "x.bookings.cancel",
        { bookingId: late.bookingId, confirm: true, expect: "cancelled" },
        as(who),
      ),
    ).toMatchObject({ result: "refused", reason: "changed" });
    expect(
      await run(
        "x.bookings.cancel",
        { bookingId: late.bookingId, confirm: true, expect: "late_cancelled" },
        as(who),
      ),
    ).toMatchObject({ result: "late_cancelled" });
    expect(await left(passId)).toBe(4);

    // After the start: staff booked them in (not bound), and the member cannot cancel at all,
    // so a cancel after the class never returns a use (ADR 0493's warning).
    const startedId = await klass(-10 * MINUTE);
    const started = await run<Booked>(
      "x.bookings.bookFor",
      { classId: startedId, personId: who.personId },
      staff(),
    );
    expect(started.result).toBe("booked");
    expect(await left(passId)).toBe(3);
    expect(await run("x.bookings.cancel", { bookingId: started.bookingId }, as(who))).toMatchObject(
      { result: "refused", reason: "too_late" },
    );
    for (const expect_ of ["cancelled", "late_cancelled"]) {
      expect(
        await run(
          "x.bookings.cancel",
          { bookingId: started.bookingId, confirm: true, expect: expect_ },
          as(who),
        ),
      ).toMatchObject({ result: "refused" });
    }
    expect((await get(BOOKING, started.bookingId as string)).values.state).toBe("booked");
    expect(await left(passId)).toBe(3);
  });

  it("the organisation's setting applies where the class type has none", async () => {
    const who = await member("setting");
    await pass(who, 5);
    const id = await klass(45 * MINUTE);
    const booked = await book(who, id);
    // Late from 60 minutes (the default): 45 minutes before is late.
    expect(await run("x.bookings.cancel", { bookingId: booked.bookingId }, as(who))).toMatchObject({
      state: "late_cancelled",
    });
    // The organisation moves it to 30 minutes: now in time.
    await run(
      "extensionSettings.update",
      { extension: "bookings", values: { lateMinutes: 30 } },
      staff(),
    );
    try {
      expect(
        await run("x.bookings.cancel", { bookingId: booked.bookingId }, as(who)),
      ).toMatchObject({ state: "cancelled" });
    } finally {
      await run(
        "extensionSettings.update",
        { extension: "bookings", values: { lateMinutes: null } },
        staff(),
      );
    }
  });

  it("is refused before booking opens, after it closes, for a staff-only class type and with nothing to pay", async () => {
    const who = await member("rules");
    const passId = await pass(who, 5);
    // Opens 7 days before (the organisation's default): 10 days ahead is not open yet.
    const notYet = await book(who, await klass(10 * DAY));
    expect(notYet).toMatchObject({ result: "refused", reason: "not_open" });
    expect(Date.parse(notYet.opensAt as string)).toBeGreaterThan(Date.now() + 2 * DAY);
    // Closes 2 hours before (the class type's own): an hour ahead is closed.
    expect(await book(who, await klass(HOUR, lateType))).toMatchObject({
      result: "refused",
      reason: "closed",
    });
    // Booked by the gym only.
    expect(await book(who, await klass(3 * HOUR, staffOnlyType))).toMatchObject({
      result: "refused",
      reason: "staff_only",
    });
    expect(await left(passId)).toBe(5);
    // Nothing to pay with: a member with no pass, and a pass for other class types only.
    const none = await member("nopass");
    expect(await book(none, await klass(3 * HOUR))).toMatchObject({
      result: "refused",
      reason: "no_use",
    });
    const other = await member("other");
    await pass(other, 5, [lateType]);
    expect(await book(other, await klass(3 * HOUR))).toMatchObject({
      result: "refused",
      reason: "no_use",
      detail: "not_covered",
    });
  });

  it("the places are the database's: a class of 2 takes exactly 2 of 6 members at once", async () => {
    const id = await klass(4 * HOUR, classType, 2);
    const members = await Promise.all([1, 2, 3, 4, 5, 6].map((n) => member(`race${n}`)));
    await Promise.all(members.map((who) => pass(who, 3)));
    // Refused when full rather than waiting (step 5's waitlist: bookings-waitlist.test.ts).
    const results = await Promise.all(members.map((who) => book(who, id, { waitlist: false })));
    expect(results.filter((r) => r.result === "booked")).toHaveLength(2);
    expect(results.filter((r) => r.result === "refused").map((r) => r.reason)).toEqual(
      expect.arrayContaining(["full"]),
    );
    expect((await get(CLASS, id)).values).toMatchObject({ taken: 2, available: 0 });
  });

  it("a class the host cancels cancels its bookings, gives every use back, and cannot be booked", async () => {
    const who = await member("closed");
    const whoPass = await pass(who, 5);
    const other = await member("closed2");
    const otherPass = await pass(other, 5);
    // Six days ahead: a date no other class of this file is on.
    const id = await klass(6 * DAY);
    const first = await book(who, id);
    expect(first.result).toBe("booked");
    await run(
      "x.bookings.cancel",
      { bookingId: first.bookingId, confirm: true, expect: "cancelled" },
      as(who),
    );
    const kept = await book(other, id);
    expect(kept.result).toBe("booked");
    expect(await left(otherPass)).toBe(4);
    // A closure over its date: refused until a person confirms the count, which names the
    // bookings it cancels with it (ADR 0507).
    const date = new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(
      new Date(Date.now() + 6 * DAY),
    );
    const closure = { name: "Flood", fromDate: date, untilDate: date };
    expect(
      await refusal(run("record.create", { object: "bookings.closure", values: closure }, staff())),
    ).toMatchObject({
      code: "conflict",
      details: { rule: "recurring_confirm", count: 1, followers: 1 },
    });
    await run(
      "recurring.close",
      { object: "bookings.closure", values: closure, confirm: 1 },
      staff(),
    );
    expect((await get(CLASS, id)).values).toMatchObject({ state: "cancelled", taken: 0 });
    // In the closure's batch: the live booking is cancelled by the gym and its use is back.
    expect((await get(BOOKING, kept.bookingId as string)).values.state).toBe("cancelled_by_us");
    expect(await left(otherPass)).toBe(5);
    expect(await left(whoPass)).toBe(5);
    const mine = await run<{ bookings: { id: string; state: string; classState: string }[] }>(
      "x.bookings.mine",
      {},
      as(other),
    );
    expect(mine.bookings.find((b) => b.id === kept.bookingId)).toMatchObject({
      state: "cancelled_by_us",
      classState: "cancelled",
    });
    // The member who still reads it through an old booking cannot book it; nor can staff.
    expect(await book(who, id)).toMatchObject({ result: "refused", reason: "not_running" });
    expect(
      await run(
        "x.bookings.bookFor",
        { classId: id, personId: who.personId, paidAtDesk: true },
        staff(),
      ),
    ).toMatchObject({ result: "refused", reason: "not_running" });
  });

  it("a series ended cancels its booked classes and their bookings, uses given back", async () => {
    const now = new Date();
    const tomorrow = new Date(now.getTime() + DAY);
    const days = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
    const seriesId = (
      await run<{ id: string }>(
        "record.create",
        {
          object: SERIES,
          values: {
            classType,
            weekdays: [days[tomorrow.getUTCDay()]],
            time: "12:00",
            length: 60,
            places: 8,
            firstDate: tomorrow.toISOString().slice(0, 10),
            lastDate: tomorrow.toISOString().slice(0, 10),
            timezone: "UTC",
          },
        },
        staff(),
      )
    ).id;
    await run(
      "recurring.generate",
      { object: SERIES, id: seriesId },
      staff({ actor: "automation" }),
    );
    const made = await run<{ items: { id: string }[] }>(
      "record.list",
      { object: CLASS, filter: { field: "series", op: "eq", value: seriesId } },
      staff(),
    );
    const classId = made.items[0]?.id as string;
    expect(classId).toBeTruthy();
    const who = await member("ended");
    const whoPass = await pass(who, 3);
    const done = await book(who, classId);
    expect(done.result).toBe("booked");
    expect(await left(whoPass)).toBe(2);
    expect(
      await refusal(
        run("record.update", { object: SERIES, id: seriesId, values: { state: "ended" } }, staff()),
      ),
    ).toMatchObject({ details: { rule: "recurring_confirm", count: 1, followers: 1 } });
    await run(
      "recurring.change",
      { object: SERIES, id: seriesId, values: { state: "ended" }, confirm: 1 },
      staff(),
    );
    expect((await get(CLASS, classId)).values.state).toBe("cancelled");
    expect((await get(BOOKING, done.bookingId as string)).values.state).toBe("cancelled_by_us");
    expect(await left(whoPass)).toBe(3);
  });
});

describe("staff and privacy", () => {
  it("staff book a walk-in into a staff-only class, paid at the desk, spending nothing", async () => {
    const id = await klass(2 * HOUR, staffOnlyType, 4);
    const done = await run<Booked & { personId: string }>(
      "x.bookings.bookFor",
      { classId: id, newPerson: { givenName: unique("Walk") }, paidAtDesk: true },
      staff(),
    );
    expect(done).toMatchObject({ result: "booked", holderId: null });
    const booking = await get(BOOKING, done.bookingId as string);
    expect(booking.values).toMatchObject({
      person: done.personId,
      state: "booked",
      paidOtherwise: true,
      bookedBy: admin.id,
    });
    expect((await get(CLASS, id)).values.taken).toBe(1);
    // Whether it spends is decided when it is made: staff cannot turn it off afterwards.
    expect(
      await refusal(
        run(
          "record.update",
          { object: BOOKING, id: done.bookingId, values: { paidOtherwise: false } },
          staff(),
        ),
      ),
    ).toMatchObject({ code: "invalid_input" });
    // Without paidAtDesk, a walk-in with nothing to spend is refused, and nobody is left on file:
    // the person and the booking are one batch.
    const nobody = unique("Nobody");
    expect(
      await run("x.bookings.bookFor", { classId: id, newPerson: { givenName: nobody } }, staff()),
    ).toMatchObject({ result: "refused", reason: "no_use" });
    const named = await run<{ items: unknown[] }>(
      "person.list",
      { filter: { field: "displayName", op: "contains", value: nobody } },
      staff(),
    );
    expect(named.items).toEqual([]);
    // The class's list, for staff.
    const list = await run<{ bookings: { person: { id: string } | null; paidAtDesk: boolean }[] }>(
      "x.bookings.classList",
      { classId: id },
      staff(),
    );
    expect(list.bookings).toEqual([
      expect.objectContaining({
        person: expect.objectContaining({ id: done.personId }),
        paidAtDesk: true,
      }),
    ]);
  });

  it("a member reads and cancels only their own bookings", async () => {
    const ann = await member("ann");
    const bob = await member("bob");
    await pass(ann, 3);
    await pass(bob, 3);
    const id = await klass(5 * HOUR);
    const hers = await book(ann, id);
    await book(bob, id);
    const bobs = await run<{ bookings: { id: string }[] }>("x.bookings.mine", {}, as(bob));
    expect(bobs.bookings.map((b) => b.id)).not.toContain(hers.bookingId);
    expect(await run("x.bookings.cancel", { bookingId: hers.bookingId }, as(bob))).toMatchObject({
      result: "refused",
      reason: "not_found",
    });
    expect(
      await run(
        "x.bookings.cancel",
        { bookingId: hers.bookingId, confirm: true, expect: "cancelled" },
        as(bob),
      ),
    ).toMatchObject({ result: "refused", reason: "not_found" });
    expect((await get(BOOKING, hers.bookingId as string)).values.state).toBe("booked");
  });
});

describe("the desk: who is booked, and who may give a use back", () => {
  it("a walk-in already on file is offered, not made twice", async () => {
    const id = await klass(3 * HOUR, classType, 5);
    const email = `${unique("taken").toLowerCase()}@members.test`;
    const name = unique("Same");
    const onFile = await run<{ id: string }>(
      "person.create",
      { givenName: name, emails: [{ email }] },
      staff(),
    );
    // The same email: refused, naming who has it.
    expect(
      await run(
        "x.bookings.bookFor",
        { classId: id, newPerson: { givenName: "Other", email }, paidAtDesk: true },
        staff(),
      ),
    ).toMatchObject({
      result: "refused",
      reason: "person_exists",
      people: [expect.objectContaining({ id: onFile.id })],
    });
    // The same name: a possible duplicate, listed; then booked once staff confirm.
    const asked = await run<Booked & { people?: { id: string }[] }>(
      "x.bookings.bookFor",
      { classId: id, newPerson: { givenName: name }, paidAtDesk: true },
      staff(),
    );
    expect(asked).toMatchObject({ result: "refused", reason: "possible_duplicates" });
    expect(asked.people?.map((p) => p.id)).toContain(onFile.id);
    expect(
      await run(
        "x.bookings.bookFor",
        { classId: id, newPerson: { givenName: name }, paidAtDesk: true, confirmNew: true },
        staff(),
      ),
    ).toMatchObject({ result: "booked" });
    // Or the one on file, found and booked by id.
    const found = await run<{ people: { id: string }[] }>(
      "x.bookings.findPeople",
      { query: name },
      staff(),
    );
    expect(found.people.map((p) => p.id)).toContain(onFile.id);
  });

  it("staff's cancel is decided by the clock; giving a use back after the late point is a person's, destructive", async () => {
    const who = await member("desk");
    const whoPass = await pass(who, 5);
    // Thirty minutes before: late (from an hour before).
    const late = await book(who, await klass(30 * MINUTE));
    expect(await left(whoPass)).toBe(4);
    expect(await run("x.bookings.cancelFor", { bookingId: late.bookingId }, staff())).toMatchObject(
      { result: "late_cancelled", late: true },
    );
    expect(await left(whoPass)).toBe(4);
    // Three hours before: in time.
    const early = await book(who, await klass(3 * HOUR));
    expect(
      await run("x.bookings.cancelFor", { bookingId: early.bookingId }, staff()),
    ).toMatchObject({ result: "cancelled", late: false });
    expect(await left(whoPass)).toBe(4);
    // Giving a use back late is a person's own act through returnUse (ADR 0513): the assistant
    // is refused, and no other staff write may (the in-time window binds staff, `bindsStaff`).
    const again = await book(who, await klass(20 * MINUTE));
    expect(await left(whoPass)).toBe(3);
    expect(
      await refusal(
        run(
          "x.bookings.returnUse",
          { bookingId: again.bookingId, reason: "Coach was ill" },
          staff({ actor: "assistant" }),
        ),
      ),
    ).toMatchObject({ code: expect.stringMatching(/forbidden|actor/) });
    for (const state of ["cancelled", "excused"]) {
      expect(
        await refusal(
          run(
            "record.update",
            { object: BOOKING, id: again.bookingId, values: { state } },
            staff(),
          ),
        ),
      ).toMatchObject({ code: "invalid_input" });
    }
    expect((await get(BOOKING, again.bookingId as string)).values.state).toBe("booked");
    expect(
      await run(
        "x.bookings.returnUse",
        { bookingId: again.bookingId, reason: "Coach was ill" },
        staff(),
      ),
    ).toMatchObject({ result: "excused" });
    expect((await get(BOOKING, again.bookingId as string)).values.state).toBe("excused");
    expect(await left(whoPass)).toBe(4);
    expect((await get(BOOKING, again.bookingId as string)).values.note).toBe(
      "Use given back: Coach was ill",
    );
  });

  it("the booking rules are a person's: the assistant's change waits for one", async () => {
    const type = await create(CLASS_TYPE, { name: unique("Rules") });
    expect(
      await refusal(
        run(
          "record.update",
          { object: CLASS_TYPE, id: type, values: { lateMinutes: 5 } },
          staff({ actor: "assistant" }),
        ),
      ),
    ).toMatchObject({ code: "pending_approval" });
    expect(
      await refusal(
        run(
          "extensionSettings.update",
          { extension: "bookings", values: { lateMinutes: 5 } },
          staff({ actor: "mcp" }),
        ),
      ),
    ).toMatchObject({ code: "pending_approval" });
    await run(
      "record.update",
      { object: CLASS_TYPE, id: type, values: { lateMinutes: 90 } },
      staff(),
    );
    expect((await get(CLASS_TYPE, type)).values.lateMinutes).toBe(90);
  });

  it("a trashed class type does not open its classes to members", async () => {
    const who = await member("trashed");
    await pass(who, 5);
    const type = await create(CLASS_TYPE, { name: unique("Gone") });
    const id = await klass(3 * HOUR, type);
    await run("record.delete", { object: CLASS_TYPE, id: type }, staff());
    expect(await book(who, id)).toMatchObject({ result: "refused", reason: "staff_only" });
  });

  it("a one-off class needs its places", async () => {
    expect(
      await refusal(
        run(
          "record.create",
          {
            object: CLASS,
            values: { classType, startsAt: new Date(Date.now() + DAY).toISOString() },
          },
          staff(),
        ),
      ),
    ).toMatchObject({ code: "invalid_input" });
  });
});

// Stage 49 step 2 (ADR 0765): a room marked "one booking at a time" is taken by a class while it
// is on, refused by the database for every writer; a shared room is never claimed.
describe("a private room", () => {
  const ROOM = "bookings.room";
  /** A one-off class in `room`, `startsIn` ms from now for `length` ms. */
  const inRoom = (room: string, startsIn: number, length = HOUR) =>
    create(CLASS, {
      classType,
      room,
      startsAt: new Date(Date.now() + startsIn).toISOString(),
      endsAt: new Date(Date.now() + startsIn + length).toISOString(),
      timezone: "Australia/Sydney",
      places: 4,
    });

  it("refuses a second class in it at once; back-to-back and a shared room are fine", async () => {
    const studio = await create(ROOM, { name: unique("Studio"), exclusive: true });
    expect((await get(ROOM, studio)).values.exclusive).toBe(true);
    await inRoom(studio, 10 * DAY);
    expect(await refusal(inRoom(studio, 10 * DAY + 30 * MINUTE))).toMatchObject({
      code: "conflict",
      details: { rule: "room_taken" },
    });
    await inRoom(studio, 10 * DAY + HOUR);
    // A new room is shared until marked: classes at once are fine there.
    const floor = await create(ROOM, { name: unique("Floor") });
    expect((await get(ROOM, floor)).values.exclusive).toBe(false);
    await inRoom(floor, 10 * DAY);
    const second = await inRoom(floor, 10 * DAY);
    // Marking it "one booking at a time" while two classes to come overlap in it is refused.
    expect(
      await refusal(
        run("record.update", { object: ROOM, id: floor, values: { exclusive: true } }, staff()),
      ),
    ).toMatchObject({ code: "conflict", details: { rule: "room_taken" } });
    await run("record.delete", { object: CLASS, id: second }, staff());
    await run("record.update", { object: ROOM, id: floor, values: { exclusive: true } }, staff());
  });
});

// Stage 102 (ADR 1350): streams, and a class added inside one.
describe("streams", () => {
  const STREAM = "bookings.stream";
  interface StreamsOut {
    streams: {
      id: string;
      name: string | null;
      colour: string | null;
      classes: { id: string; name: string | null; times: { weekdays: string[]; time: string }[] }[];
    }[];
    unstreamed: { id: string; name: string | null }[];
  }
  const streamsView = () => run<StreamsOut>("x.bookings.streams", {}, staff());
  const firstDate = new Date(Date.now() + DAY).toISOString().slice(0, 10);
  const add = (input: Record<string, unknown>, ctx: InvocationContext = staff()) =>
    run<{ result: string; classTypeId: string; seriesIds: string[] }>(
      "x.bookings.classAdd",
      { places: 14, firstDate, ...input },
      ctx,
    );

  it("a class is added in its stream with a weekly class for each time, and its stream is read with it", async () => {
    const stream = await create(STREAM, {
      name: unique("Gymnastics"),
      colour: "sky",
      icon: "person",
    });
    const name = unique("Ring skills");
    const out = await add({
      name,
      streamId: stream,
      times: [
        { weekdays: ["mon", "wed", "fri", "sun"], time: "06:00", length: 60 },
        { weekdays: ["tue", "thu", "sat"], time: "18:00", length: 45 },
      ],
    });
    expect(out.result).toBe("added");
    expect(out.seriesIds).toHaveLength(2);
    expect((await get(CLASS_TYPE, out.classTypeId)).values).toMatchObject({ name, stream });
    // Each time is its own weekly class, on, with no coach, in the organisation's zone.
    const first = await get(SERIES, out.seriesIds[0] as string);
    expect(first.values).toMatchObject({
      title: name,
      classType: out.classTypeId,
      weekdays: ["mon", "wed", "fri", "sun"],
      time: "06:00",
      length: 60,
      places: 14,
      firstDate,
      state: "active",
    });
    expect(first.values.staffMember ?? null).toBeNull();
    // The set-up view: the stream with the class and both its times, earliest first.
    const view = await streamsView();
    const mine = view.streams.find((s) => s.id === stream);
    expect(mine).toMatchObject({ colour: "sky" });
    expect(mine?.classes).toMatchObject([
      {
        id: out.classTypeId,
        name,
        times: [
          { weekdays: ["mon", "wed", "fri", "sun"], time: "06:00" },
          { weekdays: ["tue", "thu", "sat"], time: "18:00" },
        ],
      },
    ]);
    // The host makes its classes; the public reads each with its stream's name and look.
    for (const id of out.seriesIds) {
      await run("recurring.generate", { object: SERIES, id }, staff({ actor: "automation" }));
    }
    const shown = await run<{ classes: { classType: string; stream: unknown }[] }>(
      "x.bookings.timetable",
      { from: new Date().toISOString(), classType: out.classTypeId, limit: 5 },
      guest,
    );
    expect(shown.classes.length).toBeGreaterThan(0);
    expect(shown.classes[0]?.stream).toMatchObject({ id: stream, colour: "sky", icon: "person" });
    // The same name again is refused and makes nothing.
    expect(
      await refusal(add({ name, times: [{ weekdays: ["mon"], time: "07:00", length: 60 }] })),
    ).toMatchObject({ inner: "invalid_input", details: { details: { reason: "name_taken" } } });
    // A stream removed leaves its class on, in no stream, for staff and the public.
    await run("record.delete", { object: STREAM, id: stream }, staff());
    const after = await streamsView();
    expect(after.streams.some((s) => s.id === stream)).toBe(false);
    expect(after.unstreamed.some((c) => c.id === out.classTypeId)).toBe(true);
    const plain = await run<{ classes: { stream: unknown }[] }>(
      "x.bookings.timetable",
      { from: new Date().toISOString(), classType: out.classTypeId, limit: 5 },
      guest,
    );
    expect(plain.classes[0]?.stream).toBeNull();
  });

  it("two streams cannot share a name, and neither a member nor the public sets classes up", async () => {
    const name = unique("Strength stream");
    await create(STREAM, { name });
    expect(await refusal(create(STREAM, { name }))).toMatchObject({ code: expect.any(String) });
    const who = await member("streams");
    const times = [{ weekdays: ["mon"], time: "06:00", length: 60 }];
    for (const outside of [as(who), guest]) {
      expect(
        await refusal(
          run("x.bookings.classAdd", { name: "Nope", times, places: 1, firstDate }, outside),
        ),
      ).toMatchObject({ code: expect.any(String) });
      expect(await refusal(run("x.bookings.streams", {}, outside))).toMatchObject({
        code: expect.any(String),
      });
    }
  });

  it("a class's times change from a date: asked first when someone is booked, then the class moves day with its booking", async () => {
    const WEEKDAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;
    // Its day is 3 days out, inside the week booking is open for; the change swaps it for the day
    // after. Sunday to Monday crosses into the next week, where nothing pairs: from Saturday then.
    const inThree = new Date(Date.now() + 3 * DAY);
    const day = inThree.getUTCDay() === 0 ? new Date(inThree.getTime() - DAY) : inThree;
    const from = day.toISOString().slice(0, 10);
    const was = WEEKDAYS[day.getUTCDay()] as string;
    const to = WEEKDAYS[(day.getUTCDay() + 1) % 7] as string;
    const name = unique("Handstands");
    const out = await add({
      name,
      times: [
        { weekdays: [was], time: "12:00", length: 60 },
        { weekdays: [was], time: "17:00", length: 60 },
      ],
    });
    const [noon, evening] = out.seriesIds as [string, string];
    await run("record.update", { object: SERIES, id: noon, values: { timezone: "UTC" } }, staff());
    await run(
      "record.update",
      { object: SERIES, id: evening, values: { timezone: "UTC" } },
      staff(),
    );
    for (const id of out.seriesIds) {
      await run("recurring.generate", { object: SERIES, id }, staff({ actor: "automation" }));
    }
    const classesOf = async (series: string) =>
      (
        await run<{ items: { id: string; values: Record<string, unknown> }[] }>(
          "record.list",
          {
            object: CLASS,
            filter: { field: "series", op: "eq", value: series },
            sort: { field: "startsAt", direction: "asc" },
            limit: 50,
          },
          staff(),
        )
      ).items;
    const target = (await classesOf(noon)).find(
      (c) => String(c.values.startsAt).slice(0, 10) >= from,
    );
    if (!target) throw new Error("expected a class after the date");
    const who = await member("Mover");
    await pass(who);
    const booked = await book(who, target.id);
    expect(booked.result).toBe("booked");
    const change = (extra: Record<string, unknown> = {}) =>
      run<Record<string, unknown>>(
        "x.bookings.classTimes",
        {
          classTypeId: out.classTypeId,
          from,
          // Noon moves to the next day; the evening time is left out, so it ends.
          times: [{ id: noon, weekdays: [to], time: "12:00", length: 60 }],
          ...extra,
        },
        staff(),
      );
    // Someone is booked: nothing changes, and the answer says what would.
    expect(await change()).toEqual({
      result: "confirm",
      classes: 1,
      moved: { classes: 1, bookings: 1 },
      cancelled: { classes: 0, bookings: 0 },
    });
    expect((await get(SERIES, noon)).values.weekdays).toEqual([was]);
    expect((await get(CLASS, target.id)).values.startsAt).toBe(target.values.startsAt);
    // Confirmed: the booked class is the same record a day later, its booking still on it.
    expect(await change({ confirm: 1 })).toMatchObject({ result: "changed", changed: 1, ended: 1 });
    const moved = await get(CLASS, target.id);
    expect(moved.values.state).toBe("scheduled");
    expect(Date.parse(String(moved.values.startsAt))).toBe(
      Date.parse(String(target.values.startsAt)) + DAY,
    );
    expect((await get(BOOKING, booked.bookingId as string)).values).toMatchObject({
      class: target.id,
      state: "booked",
    });
    expect((await get(SERIES, noon)).values.weekdays).toEqual([to]);
    // The time left out ends the day before the date: nothing of it from the date on.
    const dayBefore = new Date(Date.parse(`${from}T00:00:00Z`) - DAY).toISOString().slice(0, 10);
    expect((await get(SERIES, evening)).values.lastDate).toBe(dayBefore);
    expect(
      (await classesOf(evening)).filter(
        (c) => c.values.state === "scheduled" && String(c.values.startsAt).slice(0, 10) >= from,
      ),
    ).toEqual([]);
    // A member changes nothing here.
    expect(
      await refusal(
        run("x.bookings.classTimes", { classTypeId: out.classTypeId, from, times: [] }, as(who)),
      ),
    ).toMatchObject({ code: expect.any(String) });
  });

  // Moving a class: three tests, as one of them took most of a test's time on a slow machine.
  const move = (
    input: Record<string, unknown>,
    ctx: InvocationContext | OutsideInvocationContext = staff(),
  ) => run<Record<string, unknown>>("x.bookings.classMove", input, ctx);
  const local = (instant: unknown) => {
    const at = new Date(String(instant));
    return {
      date: at.toISOString().slice(0, 10),
      time: at.toISOString().slice(11, 16),
    };
  };
  const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;
  /** The weekly classes below are on this day. */
  const day = new Date(Date.now() + 4 * DAY);
  /** Someone with a pass, to book the class that is moved. */
  const dragged = async () => {
    const who = await member("Dragged");
    await pass(who, 5);
    return who;
  };

  it("a class is moved alone: a booked one asks first and keeps its booking", async () => {
    // One class, in UTC so the test reads its date and time plainly.
    const once = await create(CLASS, {
      classType,
      startsAt: new Date(Date.now() + 5 * DAY).toISOString(),
      endsAt: new Date(Date.now() + 5 * DAY + HOUR).toISOString(),
      timezone: "UTC",
      places: 10,
    });
    const who = await dragged();
    const booked = await book(who, once);
    expect(booked.result).toBe("booked");
    const target = local(new Date(Date.now() + 6 * DAY));
    const input = { classId: once, date: target.date, time: "13:00", length: 90, every: false };
    expect(await move(input)).toEqual({
      result: "confirm",
      classes: 1,
      moved: { classes: 1, bookings: 1 },
      cancelled: { classes: 0, bookings: 0 },
      clashes: [],
    });
    expect(await move({ ...input, confirm: 1 })).toMatchObject({ result: "changed" });
    const after = await get(CLASS, once);
    expect(local(after.values.startsAt)).toEqual({ date: target.date, time: "13:00" });
    expect(
      Date.parse(String(after.values.endsAt)) - Date.parse(String(after.values.startsAt)),
    ).toBe(90 * 60_000);
    expect((await get(BOOKING, booked.bookingId as string)).values.state).toBe("booked");
    // Every week needs a weekly class.
    expect(await refusal(move({ ...input, every: true }))).toMatchObject({
      details: { details: { reason: "not_weekly" } },
    });
    // Not a member's.
    expect(await refusal(move(input, as(who)))).toMatchObject({ code: expect.any(String) });
  });

  it("a weekly class on one day moves every week from its date, a day on and an hour later, with its booking", async () => {
    const who = await dragged();
    const sunday = day.getUTCDay() === 0;
    // Kept inside one week (Monday first): from a Sunday it goes a day back, not on.
    const step = sunday ? -DAY : DAY;
    const out = await add({
      name: unique("Flow"),
      times: [{ weekdays: [DAYS[day.getUTCDay()]], time: "12:00", length: 60 }],
    });
    const series = out.seriesIds[0] as string;
    await run(
      "record.update",
      { object: SERIES, id: series, values: { timezone: "UTC" } },
      staff(),
    );
    await run("recurring.generate", { object: SERIES, id: series }, staff({ actor: "automation" }));
    const classes = (
      await run<{ items: { id: string; values: Record<string, unknown> }[] }>(
        "record.list",
        {
          object: CLASS,
          filter: { field: "series", op: "eq", value: series },
          sort: { field: "startsAt", direction: "asc" },
          limit: 50,
        },
        staff(),
      )
    ).items;
    const mine = classes.find((c) => local(c.values.startsAt).date === local(day).date);
    const later = classes.find(
      (c) => Date.parse(String(c.values.startsAt)) > day.getTime() + 6 * DAY,
    );
    if (!mine || !later) throw new Error("expected this week's class and a later one");
    const second = await book(who, mine.id);
    expect(second.result).toBe("booked");
    const to = local(new Date(Date.parse(String(mine.values.startsAt)) + step));
    const weekly = { classId: mine.id, date: to.date, time: "13:00", length: 60, every: true };
    expect(await move(weekly)).toMatchObject({ result: "confirm", classes: 1 });
    expect(await move({ ...weekly, confirm: 1 })).toMatchObject({ result: "changed", added: [] });
    expect(local((await get(CLASS, mine.id)).values.startsAt)).toEqual({
      date: to.date,
      time: "13:00",
    });
    expect((await get(BOOKING, second.bookingId as string)).values).toMatchObject({
      class: mine.id,
      state: "booked",
    });
    // The weeks after it moved too: the same records.
    expect(Date.parse(String((await get(CLASS, later.id)).values.startsAt))).toBe(
      Date.parse(String(later.values.startsAt)) + step + HOUR,
    );
  });

  it("one day of a weekly class on two is retimed every week: it becomes its own, its booking kept, and can go back", async () => {
    const who = await dragged();
    const other = new Date(day.getTime() + (day.getUTCDay() === 6 ? -DAY : DAY) * 2);
    const pair = await add({
      name: unique("Pair"),
      times: [
        {
          weekdays: [DAYS[day.getUTCDay()], DAYS[other.getUTCDay()]],
          time: "12:00",
          length: 60,
        },
      ],
    });
    const both = pair.seriesIds[0] as string;
    await run("record.update", { object: SERIES, id: both, values: { timezone: "UTC" } }, staff());
    await run("recurring.generate", { object: SERIES, id: both }, staff({ actor: "automation" }));
    const ofPair = (
      await run<{ items: { id: string; values: Record<string, unknown> }[] }>(
        "record.list",
        {
          object: CLASS,
          filter: { field: "series", op: "eq", value: both },
          sort: { field: "startsAt", direction: "asc" },
          limit: 50,
        },
        staff(),
      )
    ).items;
    const one = ofPair.find((c) => local(c.values.startsAt).date === local(day).date);
    if (!one) throw new Error("expected the pair's class on the day");
    const third = await book(who, one.id);
    expect(third.result).toBe("booked");
    const retime = {
      classId: one.id,
      date: local(day).date,
      time: "15:00",
      length: 60,
      every: true,
    };
    expect(await move(retime)).toEqual({
      result: "confirm",
      classes: 1,
      moved: { classes: 1, bookings: 1 },
      cancelled: { classes: 0, bookings: 0 },
    });
    const apart = await move({ ...retime, confirm: 1 });
    expect(apart).toMatchObject({ result: "changed", cancelled: { classes: 0, bookings: 0 } });
    const own = (apart.added as string[])[0];
    expect(own).toEqual(expect.any(String));
    const moved = await get(CLASS, one.id);
    expect(moved.values).toMatchObject({ series: own, state: "scheduled" });
    expect(local(moved.values.startsAt)).toEqual({ date: local(day).date, time: "15:00" });
    expect((await get(BOOKING, third.bookingId as string)).values).toMatchObject({
      class: one.id,
      state: "booked",
    });
    // Undo: the same move back, every week. Its time is as it was and the booking is kept.
    const undo = { ...retime, time: "12:00" };
    expect(await move(undo)).toMatchObject({
      result: "confirm",
      classes: 1,
      cancelled: { classes: 0, bookings: 0 },
    });
    expect(await move({ ...undo, confirm: 1 })).toMatchObject({ result: "changed", added: [] });
    expect(local((await get(CLASS, one.id)).values.startsAt)).toEqual({
      date: local(day).date,
      time: "12:00",
    });
    expect((await get(BOOKING, third.bookingId as string)).values).toMatchObject({
      class: one.id,
      state: "booked",
    });
    // The day is not made a second time for its new weekly class.
    await run("recurring.generate", { object: SERIES, id: own }, staff({ actor: "automation" }));
    const ofOwn = (
      await run<{ items: { id: string; values: Record<string, unknown> }[] }>(
        "record.list",
        { object: CLASS, filter: { field: "series", op: "eq", value: own }, limit: 50 },
        staff(),
      )
    ).items.map((c) => local(c.values.startsAt).date);
    expect(new Set(ofOwn).size).toBe(ofOwn.length);
    expect(ofOwn).toContain(local(day).date);
  });

  it("the gym is closed for a day: asked first when someone is booked, the class cancelled, the day says so, and it opens again", async () => {
    const close = (
      input: Record<string, unknown>,
      ctx: InvocationContext | OutsideInvocationContext = staff(),
    ) => run<Record<string, unknown>>("x.bookings.closeGym", input, ctx);
    const today = new Date().toISOString().slice(0, 10);
    // Five days ahead, in UTC so the test reads its date plainly: inside the booking window, and
    // clear of the closure another test here makes six days ahead by Sydney's date (UTC's sixth
    // or seventh day).
    const starts = Date.now() + 5 * DAY;
    const date = new Date(starts).toISOString().slice(0, 10);
    const klass = await create(CLASS, {
      classType,
      startsAt: new Date(starts).toISOString(),
      endsAt: new Date(starts + HOUR).toISOString(),
      timezone: "UTC",
      places: 10,
    });
    const who = await member("Holiday");
    await pass(who, 5);
    const booked = await book(who, klass);
    expect(booked.result).toBe("booked");
    const input = { from: date, until: date, today, reason: "Floor resurfaced" };
    const asked = await close(input);
    expect(asked).toMatchObject({ result: "confirm" });
    expect((asked.cancelled as { bookings: number }).bookings).toBeGreaterThanOrEqual(1);
    // Nothing changed yet.
    expect((await get(CLASS, klass)).values.state).toBe("scheduled");
    const closed = await close({ ...input, confirm: asked.classes });
    expect(closed).toMatchObject({ result: "closed" });
    expect((await get(CLASS, klass)).values.state).toBe("cancelled");
    expect((await get(BOOKING, booked.bookingId as string)).values.state).toBe("cancelled_by_us");
    const day = () =>
      run<{ closed: { id: string; reason: string | null } | null }>(
        "x.bookings.day",
        { date, timeZone: "UTC" },
        staff(),
      );
    expect((await day()).closed).toMatchObject({ id: closed.id, reason: "Floor resurfaced" });
    // Days the wrong way round are refused before anything is asked of the host.
    expect(await close({ ...input, until: today, from: date })).toEqual({
      result: "refused",
      reason: "dates",
    });
    // Not a member's.
    expect(await refusal(close(input, as(who)))).toMatchObject({ code: expect.any(String) });
    expect(await run("x.bookings.openGym", { closureId: closed.id }, staff())).toEqual({
      result: "opened",
    });
    expect((await day()).closed).toBeNull();
    // What it cancelled stays cancelled.
    expect((await get(CLASS, klass)).values.state).toBe("cancelled");
  });
});

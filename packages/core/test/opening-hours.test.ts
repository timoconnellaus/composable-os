// Stage 145 (ADRs 2050 to 2053): opening hours, staffed hours and special days through their
// operations. A fixture gym with a timetable, closures and rooms: its hours are kept and answered;
// the public reads them without signing in and nothing else; Good Friday stops its classes only
// once the counts are confirmed; a closure on the timetable and a special day are one thing; and
// a business that has said nothing is told nothing. Every clock is injected.
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { type ActingUser, invoke, MAIN_LOCATION_ID, runRecurringDue } from "../src/index.ts";
import type { Weekly } from "../src/opening/hours.ts";
import { call, createCustomer, installShop, outside, PUBLIC } from "./customer-fixtures.ts";
import { rawSql } from "./database.ts";
import { extId, manifest, reconcile } from "./extension-helpers.ts";
import { auditChanges, context, createUser, db, refusal } from "./helpers.ts";

const ext = extId("hours");
const SERIES = `${ext}.series`;
const KLASS = `${ext}.klass`;
const CLOSURE = `${ext}.closure`;
const ROOM = `${ext}.room`;
const options = (...values: string[]) => values.map((value) => ({ value, label: value }));

const gym = manifest(ext, {
  objects: {
    series: {
      label: "Series",
      plural: "Series",
      titleField: "name",
      fields: {
        name: { type: "text", label: "Name", required: true },
        weekdays: {
          type: "multiSelect",
          label: "Weekdays",
          options: options("mon", "tue", "wed", "thu", "fri", "sat", "sun"),
        },
        time: { type: "text", label: "Time" },
        length: { type: "number", label: "Length" },
        firstDate: { type: "date", label: "First date" },
        places: { type: "number", label: "Places" },
        state: { type: "select", label: "State", options: options("active", "ended") },
      },
      recurring: {
        generates: "klass",
        link: "series",
        rule: { weekdays: "weekdays", time: "time", length: "length", from: "firstDate" },
        into: { starts: "startsAt", ends: "endsAt", changed: "changed" },
        copy: { places: "places" },
        cancel: "cancelled",
        ended: { field: "state", in: ["ended"] },
        closures: { object: "closure", from: "from", until: "until" },
        horizonDays: 14,
      },
    },
    klass: {
      label: "Class",
      plural: "Classes",
      titleField: "name",
      titleDefault: { from: ["series"] },
      fields: {
        name: { type: "text", label: "Name" },
        series: { type: "relation", label: "Series", to: SERIES, readOnly: true },
        startsAt: { type: "datetime", label: "Starts at" },
        endsAt: { type: "datetime", label: "Ends at" },
        places: { type: "number", label: "Places" },
        changed: { type: "boolean", label: "Changed", readOnly: true },
        state: { type: "select", label: "State", options: options("scheduled", "cancelled") },
      },
      states: {
        field: "state",
        initial: "scheduled",
        moves: [{ from: "scheduled", to: "cancelled", by: ["staff", "host"], final: true }],
      },
      capacity: { places: "places" },
    },
    booking: {
      label: "Booking",
      plural: "Bookings",
      titleField: "name",
      fields: {
        name: { type: "text", label: "Name" },
        klass: { type: "relation", label: "Class", to: KLASS },
        state: { type: "select", label: "State", options: options("booked", "cancelled") },
      },
      states: {
        field: "state",
        initial: "booked",
        moves: [{ from: "booked", to: "cancelled", by: ["staff", "host"], final: true }],
        follows: { relation: "klass", when: { cancelled: "cancelled" }, from: ["booked"] },
      },
      claims: { on: "klass", confirmed: ["booked"] },
    },
    closure: {
      label: "Closure",
      plural: "Closures",
      titleField: "name",
      fields: {
        name: { type: "text", label: "Reason", required: true },
        from: { type: "date", label: "From" },
        until: { type: "date", label: "Until" },
      },
    },
    room: {
      label: "Room",
      plural: "Rooms",
      titleField: "name",
      fields: {
        name: { type: "text", label: "Name", required: true },
        hours: { type: "select", label: "Open", options: options("business", "staffed", "own") },
        notes: { type: "text", label: "Notes" },
      },
      keepsHours: { field: "hours" },
      public: { read: ["name", "hours"] },
    },
  },
});

const ZONE = "Australia/Sydney";
const GOOD_FRIDAY = "2027-03-26";
/** Monday 15 March 2027, 11:00 am in Sydney. */
const MONDAY_11 = "2027-03-15T00:00:00.000Z";
const FRIDAY_11 = "2027-03-26T00:00:00.000Z";
const ALWAYS: Weekly = [
  { days: ["mon", "tue", "wed", "thu", "fri", "sat", "sun"], from: "00:00", to: "00:00" },
];
const WEEK = ["mon", "tue", "wed", "thu", "fri"];
const STAFFED = [
  { days: WEEK, from: "06:00", to: "12:00" },
  { days: WEEK, from: "15:30", to: "19:30" },
];

let admin: ActingUser;
let member: ActingUser;
const as = (now: string, user = admin) => context(user, { clock: () => new Date(now) });
// biome-ignore lint/suspicious/noExplicitAny: each test reads the part of an answer it checks.
type Any = any;
const run = (name: string, input: unknown, now = MONDAY_11, user?: ActingUser): Promise<Any> =>
  invoke(name as Any, input as Any, as(now, user)) as Promise<Any>;
const publicNow = async (now: string, input: unknown = {}) =>
  call("openingHours.now", input, outside(PUBLIC, { clock: () => new Date(now) }));
const usual = { as: "usual" };
const closed = { as: "closed" };
const goodFriday = (more: Record<string, unknown> = {}) => ({
  date: GOOD_FRIDAY,
  name: "Good Friday",
  open: usual,
  staffed: closed,
  ...more,
});

const rooms: Record<string, string> = {};

beforeAll(async () => {
  admin = await createUser("admin");
  member = await createUser("member");
  await invoke("settings.update", { timezone: ZONE, country: "AU" }, context(admin));
  await installShop();
  await reconcile(gym);
  for (const [name, hours] of [
    ["Boxing area", "staffed"],
    ["Creche", "own"],
    ["Weights floor", null],
  ] as const) {
    const made = await run("record.create", {
      object: ROOM,
      values: { name, notes: "Key under the mat", ...(hours ? { hours } : {}) },
    });
    rooms[name] = made.id;
  }
}, 60_000);

beforeEach(async () => {
  for (const table of ["core_location_hours", "core_special_day", "core_own_hours"]) {
    await rawSql.run(`DELETE FROM ${table}`);
  }
  for (const object of [CLOSURE, SERIES]) {
    const { items } = await run("record.list", { object, limit: 200 });
    for (const item of items) await run("record.delete", { object, id: item.id });
  }
});

const setHours = () =>
  run("openingHours.set", {
    open: ALWAYS,
    staffed: STAFFED,
    region: "AU-NSW",
    things: [
      {
        object: ROOM,
        id: rooms.Creche,
        as: "own",
        own: [{ days: [...WEEK, "sat"], from: "08:45", to: "13:00" }],
      },
    ],
  });

async function timetable(now = MONDAY_11) {
  await run(
    "record.create",
    {
      object: SERIES,
      values: {
        name: "Early class",
        weekdays: ["thu", "fri"],
        time: "06:00",
        length: 45,
        firstDate: "2027-03-15",
        places: 10,
        state: "active",
      },
    },
    now,
  );
  for (let i = 0; i < 5; i++) await runRecurringDue(db, { clock: () => new Date(now) });
}
const classesOn = async (date: string) =>
  (await run("record.list", { object: KLASS, limit: 200 })).items.filter(
    (c: Any) =>
      new Date(c.values.startsAt).toLocaleDateString("en-CA", { timeZone: ZONE }) === date,
  );

describe("a business that has said nothing", () => {
  it("is told nothing, and nothing is refused", async () => {
    const now = await run("openingHours.now", {});
    expect(now.open).toEqual({ now: null, changesAt: null, always: false });
    expect(now.staffed.now).toBeNull();
    expect(now.week).toEqual({ open: null, staffed: null });
    expect(now.things.map((t: Any) => [t.name, t.now])).toEqual([
      ["Boxing area", null],
      ["Creche", null],
      ["Weights floor", null],
    ]);
    const page = await run("openingHours.get", {});
    expect(page).toMatchObject({ open: null, staffed: null, region: null });
  });
});

describe("the week", () => {
  it("keeps two stretches on one day; 24 hours with staff until 12:00 pm at 11 am", async () => {
    await setHours();
    const page = await run("openingHours.get", {});
    expect(page.staffed).toEqual(STAFFED);
    const now = await run("openingHours.now", {});
    expect(now.open).toEqual({ now: true, changesAt: null, always: true });
    expect(now.staffed).toEqual({
      now: true,
      changesAt: "2027-03-15T01:00:00.000Z",
      always: false,
    });
    expect(now.today.staffed).toEqual([
      { from: "06:00", to: "12:00" },
      { from: "15:30", to: "19:30" },
    ]);
  });

  it("a room open only while staffed is shut when nobody is on, and says why", async () => {
    await setHours();
    const at1pm = await run("openingHours.now", {}, "2027-03-15T02:30:00.000Z");
    const byName = Object.fromEntries(at1pm.things.map((t: Any) => [t.name, t]));
    expect(byName["Boxing area"]).toMatchObject({
      now: false,
      why: "staffed",
      changesAt: "2027-03-15T04:30:00.000Z",
    });
    expect(byName["Weights floor"]).toMatchObject({ as: "business", now: true, why: null });
    expect(byName.Creche).toMatchObject({ now: false, why: "closed" });
  });

  it("refuses times that overlap on a day, and only what is given changes", async () => {
    await setHours();
    const error = await refusal(
      run("openingHours.set", {
        staffed: [
          { days: ["mon"], from: "06:00", to: "12:00" },
          { days: ["mon", "tue"], from: "11:00", to: "13:00" },
        ],
      }),
    );
    expect(error).toMatchObject({ details: { rule: "hours_overlap", day: "mon" } });
    expect(error.message).toBe("Monday has two times that overlap. Change one of them.");
    await run("openingHours.set", { open: null });
    expect(await run("openingHours.get", {})).toMatchObject({ open: null, staffed: STAFFED });
    const changes = await auditChanges(MAIN_LOCATION_ID);
    expect(JSON.stringify(changes)).toContain("staffedHours");
  });

  it("is a manager's to set: staff read it, an AI's change waits for a person", async () => {
    expect(
      await refusal(run("openingHours.set", { open: ALWAYS }, MONDAY_11, member)),
    ).toMatchObject({ code: "forbidden" });
    expect(
      await refusal(run("openingHours.day.set", goodFriday(), MONDAY_11, member)),
    ).toMatchObject({ code: "forbidden" });
    await run("openingHours.get", {}, MONDAY_11, member);
    expect(
      await refusal(
        invoke("openingHours.set", { open: ALWAYS }, { ...as(MONDAY_11), actor: "assistant" }),
      ),
    ).toMatchObject({ code: "pending_approval" });
  });
});

describe("special days", () => {
  it("lists the state's public holidays on the usual hours, until one is changed", async () => {
    await setHours();
    const friday = (await run("openingHours.get", {})).days.find(
      (d: Any) => d.date === GOOD_FRIDAY,
    );
    expect(friday).toMatchObject({ name: "Good Friday", holiday: true, usual: true });
    expect((await run("openingHours.now", {})).comingUp).toEqual([]);
    await run("openingHours.day.set", goodFriday());
    const now = await run("openingHours.now", {});
    expect(now.comingUp).toEqual([
      expect.objectContaining({ date: GOOD_FRIDAY, name: "Good Friday", classes: true }),
    ]);
    const onDay = await run("openingHours.now", {}, FRIDAY_11);
    expect(onDay.today).toMatchObject({ name: "Good Friday", staffed: [] });
    expect(onDay.open.now).toBe(true);
    expect(onDay.staffed.now).toBe(false);
    expect(onDay.things.map((t: Any) => t.now)).toEqual([false, false, true]);
  });

  it("everything usual again puts the day back", async () => {
    await setHours();
    await run("openingHours.day.set", goodFriday());
    const back = await run("openingHours.day.set", goodFriday({ staffed: usual }));
    expect(back.day).toMatchObject({ usual: true, holiday: true });
    expect((await run("openingHours.now", {})).comingUp).toEqual([]);
  });

  it("refuses a day that has passed, and other hours with no times", async () => {
    expect(
      await refusal(run("openingHours.day.set", goodFriday({ date: "2027-03-14" }))),
    ).toMatchObject({ details: { rule: "special_day_past" } });
    expect(
      await refusal(run("openingHours.day.set", goodFriday({ open: { as: "hours" } }))),
    ).toMatchObject({ details: { rule: "hours_missing" } });
  });
});

describe("a special day and the timetable", () => {
  it("cancels Good Friday's classes only after the counts, and the bookings with them", async () => {
    await setHours();
    await timetable();
    const [klass] = await classesOn(GOOD_FRIDAY);
    const booking = await run("record.create", {
      object: `${ext}.booking`,
      values: { klass: klass.id },
    });
    const preview = await run("openingHours.day.get", { date: GOOD_FRIDAY });
    expect(preview.classes).toEqual({ count: 1, people: 1, one: "Class", many: "Classes" });

    const stop = goodFriday({ open: closed, classes: "cancel" });
    const asked = await refusal(run("openingHours.day.set", stop));
    expect(asked).toMatchObject({
      code: "conflict",
      details: { rule: "special_day_confirm", count: 1, people: 1 },
    });
    expect((await classesOn(GOOD_FRIDAY))[0].values.state).toBe("scheduled");
    // The counts somebody saw no longer hold.
    expect(
      await refusal(run("openingHours.day.set", { ...stop, confirm: { classes: 1, people: 0 } })),
    ).toMatchObject({ details: { rule: "special_day_confirm" } });

    const done = await run("openingHours.day.set", { ...stop, confirm: { classes: 1, people: 1 } });
    expect(done.cancelled).toEqual({ classes: 1, people: 1 });
    expect((await classesOn(GOOD_FRIDAY))[0].values.state).toBe("cancelled");
    expect(
      (await run("record.get", { object: `${ext}.booking`, id: booking.id })).values.state,
    ).toBe("cancelled");
    // The timetable shows the same day closed, by the same name.
    const closures = (await run("record.list", { object: CLOSURE })).items;
    expect(closures.map((c: Any) => c.values)).toEqual([
      expect.objectContaining({ name: "Good Friday", from: GOOD_FRIDAY, until: GOOD_FRIDAY }),
    ]);
    // Its classes stay cancelled while its hours change; nothing is asked or made twice.
    await run("openingHours.day.set", {
      ...stop,
      open: { as: "hours", hours: [{ from: "10:00", to: "16:00" }] },
    });
    expect((await run("record.list", { object: CLOSURE })).items).toHaveLength(1);
    expect((await run("openingHours.now", {}, FRIDAY_11)).open).toMatchObject({
      now: true,
      changesAt: "2027-03-26T05:00:00.000Z",
    });
  });

  it("counts classes not made yet, months ahead, and stops them from being made", async () => {
    await setHours();
    await timetable();
    const later = "2027-06-25";
    expect((await run("openingHours.day.get", { date: later })).classes).toMatchObject({
      count: 1,
      people: 0,
    });
    await run("openingHours.day.set", {
      ...goodFriday({ date: later, name: "Staff day", classes: "cancel" }),
      confirm: { classes: 1, people: 0 },
    });
    expect((await run("openingHours.day.get", { date: later })).classes.count).toBe(0);
  });

  it("a day closed on the timetable is a special day, and reopening it there undoes both", async () => {
    await setHours();
    const made = await run("record.create", {
      object: CLOSURE,
      values: { name: "Boiler broke, ring Sam", from: "2027-03-18", until: "2027-03-18" },
    });
    const day = (await run("openingHours.get", {})).days.find((d: Any) => d.date === "2027-03-18");
    // Staff read the reason; nothing offers it as the name customers read.
    expect(day).toMatchObject({
      name: "Boiler broke, ring Sam",
      publicName: null,
      open: { as: "closed" },
    });
    expect((await run("openingHours.now", {}, "2027-03-18T00:00:00.000Z")).open.now).toBe(false);
    // Given hours of its own in Settings, the day's hours win, and its classes stay off.
    await run("openingHours.day.set", {
      date: "2027-03-18",
      name: "Short day",
      open: { as: "hours", hours: [{ from: "10:00", to: "12:00" }] },
      staffed: usual,
      classes: "cancel",
    });
    expect((await run("record.get", { object: CLOSURE, id: made.id })).values.name).toBe(
      "Boiler broke, ring Sam",
    );
    expect((await run("openingHours.now", {}, "2027-03-18T00:00:00.000Z")).open.now).toBe(true);
    // Reopened on the timetable: back to usual in Settings too.
    await run("record.delete", { object: CLOSURE, id: made.id });
    const after = await run("openingHours.get", {});
    expect(after.days.some((d: Any) => d.date === "2027-03-18")).toBe(false);
  });

  it("a day named first and closed on the timetable after keeps the name customers read", async () => {
    await setHours();
    const day = { date: "2027-03-18", name: "Staff day", open: closed, classes: "keep" };
    await run("openingHours.day.set", goodFriday(day));
    await run("record.create", {
      object: CLOSURE,
      values: { name: "Closed", from: "2027-03-18", until: "2027-03-18" },
    });
    const read = async () =>
      (await run("openingHours.get", {})).days.find((d: Any) => d.date === "2027-03-18");
    expect(await read()).toMatchObject({
      name: "Staff day",
      publicName: "Staff day",
      open: { as: "closed" },
    });
    expect((await read()).closures).toHaveLength(1);
  });

  it("keeping the classes undoes a one-day closure, and leaves a longer one to the timetable", async () => {
    await setHours();
    await run("record.create", {
      object: CLOSURE,
      values: { name: "Closed", from: "2027-03-18", until: "2027-03-18" },
    });
    const unsaid = { ...goodFriday({ date: "2027-03-18", name: "Closed" }), staffed: usual };
    // Nothing said about the classes: the timetable stays closed.
    const left = await run("openingHours.day.set", unsaid);
    expect(left.day.closures).toHaveLength(1);
    expect((await run("record.list", { object: CLOSURE })).items).toHaveLength(1);
    const keep = { ...unsaid, classes: "keep" };
    await run("openingHours.day.set", keep);
    expect((await run("record.list", { object: CLOSURE })).items).toHaveLength(0);
    await run("record.create", {
      object: CLOSURE,
      values: { name: "Winter break", from: "2027-06-01", until: "2027-06-07" },
    });
    expect(
      await refusal(run("openingHours.day.set", { ...keep, date: "2027-06-03" })),
    ).toMatchObject({ code: "conflict", details: { rule: "special_day_in_closure" } });
    const entries = (await run("openingHours.get", {})).days;
    expect(entries.find((d: Any) => d.name === "Winter break")).toMatchObject({
      date: "2027-06-01",
      until: "2027-06-07",
    });
  });

  it("neither closes nor reopens every location's timetable from one location's day", async () => {
    await setHours();
    const boiler = await run("record.create", {
      object: CLOSURE,
      values: { name: "Boiler", from: "2027-03-18", until: "2027-03-18" },
    });
    expect((await run("openingHours.day.get", { date: GOOD_FRIDAY })).canCloseTimetable).toBe(true);
    const other = await run("location.create", { name: `Second ${ext}` });
    expect(
      await refusal(run("openingHours.day.set", goodFriday({ classes: "cancel" }))),
    ).toMatchObject({ details: { rule: "special_day_locations" } });
    expect((await run("openingHours.day.get", { date: GOOD_FRIDAY })).canCloseTimetable).toBe(
      false,
    );
    // Its hours still change, a closed day included.
    const shut = await run("openingHours.day.set", goodFriday({ open: closed, classes: "keep" }));
    expect(shut.day).toMatchObject({ open: { as: "closed" }, closures: [] });
    // A day closed on the timetable stays closed there, asked from either location.
    for (const location of [undefined, other.id]) {
      const reopen = goodFriday({ date: "2027-03-18", staffed: usual, classes: "keep", location });
      expect(await refusal(run("openingHours.day.set", reopen))).toMatchObject({
        details: { rule: "special_day_locations" },
      });
    }
    expect((await run("record.list", { object: CLOSURE })).items.map((c: Any) => c.id)).toEqual([
      boiler.id,
    ]);
    // The second location has said nothing of its own, and has none of the main one's rooms.
    const there = await run("openingHours.now", { location: other.id });
    expect(there.open.now).toBeNull();
    expect(there.things).toEqual([]);
    await run("location.close", { id: other.id });
  });
});

describe("the public", () => {
  it("reads the hours, the rooms' names and the special days, and nothing else", async () => {
    await setHours();
    await run("record.create", {
      object: CLOSURE,
      values: { name: "Boiler broke, ring Sam", from: "2027-03-18", until: "2027-03-19" },
    });
    await run("openingHours.day.set", goodFriday());
    const answer = await publicNow(MONDAY_11);
    expect(answer.ok).toBe(true);
    const value = (answer as Any).value;
    expect(value.staffed.now).toBe(true);
    expect(value.things.map((t: Any) => t.name)).toEqual([
      "Boxing area",
      "Creche",
      "Weights floor",
    ]);
    expect(value.comingUp).toEqual([
      expect.objectContaining({ date: "2027-03-18", until: "2027-03-19", name: null }),
      expect.objectContaining({ date: GOOD_FRIDAY, name: "Good Friday" }),
    ]);
    const said = JSON.stringify(value);
    for (const hidden of ["Boiler", "Sam", "mat", admin.name, admin.email, admin.id]) {
      expect(said).not.toContain(hidden);
    }
    const customer = await createCustomer(admin, "hours");
    const theirs = await call(
      "openingHours.now",
      {},
      outside(customer.principal, { clock: () => new Date(MONDAY_11) }),
    );
    expect((theirs as Any).value).toEqual(value);
  });

  it("cannot read a location that is not shown to it, nor the settings", async () => {
    const hidden = await run("location.create", { name: `Hidden ${ext}`, public: false });
    expect(await publicNow(MONDAY_11, { location: hidden.id })).toMatchObject({
      ok: false,
      error: { code: "not_found" },
    });
    await run("location.close", { id: hidden.id });
    for (const name of ["openingHours.get", "openingHours.day.get", "openingHours.set"]) {
      const answer = await call(name, { date: GOOD_FRIDAY }, outside(PUBLIC));
      expect(answer.ok).toBe(false);
    }
  });
});

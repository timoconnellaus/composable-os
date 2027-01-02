// More than one location (stage 168) on the real Bookings and Memberships packs, in the real host
// and sandbox: what differs at a location differs only there, a plan works where it says by every
// way in, a home location prices what is bought, a copied location holds no people, bookings or
// payments, and a closure shuts only the locations it names.
//
// The database is shared with the other files, so every test makes its own locations, and clears
// what it set for the whole business.
import {
  type ActingUser,
  type CustomerPrincipal,
  type ExtensionHost,
  extensionDashboardId,
  type InvocationContext,
  type OutsideInvocationContext,
  refreshSchemaRegistry,
  runRepeatsDue,
} from "@composable-os/core";
import { beforeAll, describe, expect, it } from "vitest";
import { setPreset } from "./automation-fixture.ts";
import { rawSql } from "./database.ts";
import { createAdmin, createMember, db, host, newCustomer, run, unique } from "./helpers.ts";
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

/** The main location (migration 1390), whose id is the same on every host. */
const MAIN_LOCATION_ID = "loc_00000000000000000000000001";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
let admin: ActingUser;
let harbour: string;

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
const PUBLIC: OutsideInvocationContext = {
  principal: { kind: "public" },
  db,
  extensionHost: shippedHost,
};
interface Shape {
  id: string;
  values: Record<string, unknown>;
}
const create = async (object: string, values: Record<string, unknown>) =>
  (await run<Shape>("record.create", { object, values }, staff())).id;
const read = (object: string, id: string) => run<Shape>("record.get", { object, id }, staff());
const member = async (label: string) => (await newCustomer(staff(), label)).principal;

/** Every plan and pass answered the same for a new location. */
async function open(name: string, works: boolean, extra: Record<string, unknown> = {}) {
  const { items } = await run<{ items: { object: string; id: string }[] }>(
    "location.plans",
    {},
    staff(),
  );
  return run<{ id: string; timezone: string; copied: { object: string; count: number }[] }>(
    "location.create",
    {
      name: unique(name),
      plans: items.map(({ object, id }) => ({ object, id, works })),
      ...extra,
    },
    staff(),
  );
}

const klass = (type: string, location: string, startsIn = 3 * HOUR, extra = {}) =>
  create("bookings.class", {
    classType: type,
    startsAt: new Date(Date.now() + startsIn).toISOString(),
    endsAt: new Date(Date.now() + startsIn + HOUR).toISOString(),
    timezone: "Australia/Sydney",
    location,
    places: 10,
    ...extra,
  });

const passType = (extra: Record<string, unknown>) =>
  create("memberships.passtype", {
    title: unique("Pass "),
    price: 100,
    uses: 10,
    validDays: 60,
    status: "on_sale",
    ...extra,
  });
const give = async (personId: string, passTypeId: string) =>
  (
    await run<{ passId: string }>(
      "x.memberships.givePass",
      { personId, passTypeId, reason: "Test" },
      staff(),
    )
  ).passId;

interface Answer {
  result: string;
  reason?: string;
  message?: string;
  bookingId?: string;
  plans?: { id: string; name: string }[];
}
const refusal = async (work: Promise<unknown>) => {
  try {
    await work;
  } catch (error) {
    return error as { code: string; message: string; details?: Record<string, unknown> };
  }
  throw new Error("expected a refusal");
};

beforeAll(async () => {
  admin = await createAdmin();
  await setPreset("balanced");
  await refreshSchemaRegistry(db.query);
  for (const id of ["bookings", "memberships"]) {
    await run("extension.install", { id, shipped: true }, staff());
  }
  await refreshSchemaRegistry(db.query);
  await run("order.settings.update", { currency: "AUD" }, staff());
  harbour = (await open("Harbour Road ", true, { timezone: "Australia/Perth" })).id;
});

describe("different at a location", () => {
  it("a cancel rule moved to 12 hours at one location changes only that location", async () => {
    await run(
      "location.values.set",
      { of: { extension: "bookings" }, field: "lateMinutes", location: harbour, value: 720 },
      staff(),
    );
    const type = await create("bookings.classtype", { name: unique("Strength ") });
    const who = await member("cancel");
    await give(who.personId, await passType({}));
    const states: string[] = [];
    for (const location of [MAIN_LOCATION_ID, harbour]) {
      const booked = await run<Answer>(
        "x.bookings.book",
        { classId: await klass(type, location, 5 * HOUR + (states.length * HOUR) / 2) },
        as(who),
      );
      expect(booked.result).toBe("booked");
      const preview = await run<{ state: string }>(
        "x.bookings.cancel",
        { bookingId: booked.bookingId },
        as(who),
      );
      states.push(preview.state);
    }
    expect(states).toEqual(["cancelled", "late_cancelled"]);
    const { items } = await run<{ items: { field: string; location: string }[] }>(
      "location.values.list",
      { of: { extension: "bookings" } },
      staff(),
    );
    expect(items).toMatchObject([{ field: "lateMinutes", location: harbour, value: 720 }]);
    // A house rule that states it says the one where the class is (ADR 2392).
    const rule = await create("bookings.houserule", {
      rule: "Cancel {free cancel time} before",
      classType: type,
    });
    const said = async (location: string) =>
      (
        await run<{ rules: { rule: string }[] }>(
          "x.bookings.whatToBring",
          { classId: await klass(type, location, 8 * HOUR) },
          as(who),
        )
      ).rules.map((r) => r.rule);
    expect(await said(harbour)).toEqual(["Cancel 12 hours before"]);
    expect(await said(MAIN_LOCATION_ID)).not.toEqual(["Cancel 12 hours before"]);
    await run("record.delete", { object: "bookings.houserule", id: rule }, staff());
    // Put back: the same at every location.
    await run(
      "location.values.set",
      { of: { extension: "bookings" }, field: "lateMinutes", location: harbour, value: null },
      staff(),
    );
  });
});

describe("a place nobody named (stage 191)", () => {
  it("is the main location, for a class, a weekly class and a one to one", async () => {
    const day = new Date(Date.now() + 9 * DAY).toISOString().slice(0, 10);
    const zone = { timeZone: "Australia/Sydney" };
    const once = await run<{ classId: string }>(
      "x.bookings.classOnce",
      { name: unique("Open day "), date: day, time: "10:00", length: 60, places: 8, ...zone },
      staff(),
    );
    expect((await read("bookings.class", once.classId)).values.location).toBe(MAIN_LOCATION_ID);
    const weekly = await run<{ seriesIds: string[] }>(
      "x.bookings.classAdd",
      {
        name: unique("Early "),
        times: [{ weekdays: ["mon"], time: "06:00", length: 45 }],
        places: 8,
        firstDate: day,
      },
      staff(),
    );
    const [series] = weekly.seriesIds;
    expect((await read("bookings.series", series as string)).values.location).toBe(
      MAIN_LOCATION_ID,
    );
    const coach = await createMember();
    const appointment = await run<{ result: string; appointmentId: string }>(
      "x.bookings.bookAppointment",
      {
        serviceId: await create("bookings.service", { title: unique("Coaching "), length: 60 }),
        startsAt: new Date(Date.now() + 3 * DAY).toISOString(),
        personId: (await member("private")).personId,
        staffMemberId: await create("bookings.staffmember", {
          name: unique("Coach "),
          user: coach.id,
        }),
        paidAtDesk: true,
      },
      staff(),
    );
    expect(appointment).toMatchObject({ result: "booked" });
    const made = await read("bookings.appointment", appointment.appointmentId);
    expect(made.values.location).toBe(MAIN_LOCATION_ID);
  });
});

describe("when booking opens", () => {
  interface Listed {
    classes: { id: string; opensAt: string | null }[];
  }
  const opening = async (who: CustomerPrincipal, ids: string[]) => {
    const { classes } = await run<Listed>(
      "x.bookings.timetable",
      { from: new Date().toISOString(), to: new Date(Date.now() + 40 * DAY).toISOString() },
      as(who),
    );
    return ids.map((id) => {
      const klass = classes.find((c) => c.id === id);
      return Date.parse(klass?.opensAt ?? "");
    });
  };

  it("on one page, each class opens as its own location says", async () => {
    const type = await create("bookings.classtype", { name: unique("Rowing ") });
    // One start for both: made a moment apart, they would open a moment apart too.
    const starts = Date.now() + 30 * DAY;
    const times = {
      startsAt: new Date(starts).toISOString(),
      endsAt: new Date(starts + HOUR).toISOString(),
    };
    const main = await klass(type, MAIN_LOCATION_ID, undefined, times);
    const there = await klass(type, harbour, undefined, times);
    const who = await member("opens");
    const [usual, same] = await opening(who, [main, there]);
    expect(same).toBe(usual);
    const set = (value: number | null) =>
      run(
        "location.values.set",
        { of: { extension: "bookings" }, field: "opensDays", location: harbour, value },
        staff(),
      );
    await set(14);
    const [before, earlier] = await opening(who, [main, there]);
    expect(before).toBe(usual);
    // Seven more whole days, give or take a clock change.
    expect(Math.round(((usual ?? 0) - (earlier ?? 0)) / DAY)).toBe(7);
    await set(null);
    expect((await opening(who, [there]))[0]).toBe(usual);
  });

  it("a plan's longer window holds only where the plan works", async () => {
    const type = await create("bookings.classtype", { name: unique("Climbing ") });
    const who = await member("window");
    await give(
      who.personId,
      await passType({ worksAt: "home", classTypes: [type], opensDays: 28 }),
    );
    const home = await klass(type, MAIN_LOCATION_ID, 30 * DAY);
    const there = await klass(type, harbour, 30 * DAY);
    const [mine, other] = await opening(who, [home, there]);
    expect(Math.round(((other ?? 0) - (mine ?? 0)) / DAY)).toBe(21);
  });
});

describe("where a plan works", () => {
  it("a home-only member is refused elsewhere by every way in, and shown what covers it", async () => {
    const type = await create("bookings.classtype", { name: unique("Yoga ") });
    const home = await passType({ worksAt: "home", classTypes: [type] });
    const everywhere = await passType({ title: "All locations", classTypes: [type] });
    const who = await member("home");
    const passId = await give(who.personId, home);
    expect((await read("memberships.pass", passId)).values).toMatchObject({ worksAt: "home" });

    const there = await klass(type, harbour);
    // The member's app.
    const app = await run<Answer>("x.bookings.book", { classId: there }, as(who));
    expect(app).toMatchObject({ result: "refused", reason: "not_in_plan" });
    expect(app.message).toContain("Not in your plan");
    expect(app.plans?.map((p) => p.id)).toContain(everywhere);
    // Naming the pass, staff at the desk, and staff's own record form.
    expect(
      await run<Answer>("x.bookings.book", { classId: there, holderId: passId }, as(who)),
    ).toMatchObject({ result: "refused", reason: "not_in_plan" });
    expect(
      await run<Answer>("x.bookings.bookFor", { classId: there, personId: who.personId }, staff()),
    ).toMatchObject({ result: "refused", reason: "not_in_plan" });
    const error = await refusal(
      run(
        "record.create",
        { object: "bookings.booking", values: { class: there, person: who.personId } },
        staff(),
      ),
    );
    expect(error.details).toMatchObject({ rule: "allowance", reason: "not_at_location" });

    // At home it pays.
    expect(
      await run<Answer>(
        "x.bookings.book",
        { classId: await klass(type, MAIN_LOCATION_ID) },
        as(who),
      ),
    ).toMatchObject({ result: "booked" });
    // And at the new home once it moves there.
    await run("person.location.set", { personId: who.personId, location: harbour }, staff());
    expect(await run<Answer>("x.bookings.book", { classId: there }, as(who))).toMatchObject({
      result: "booked",
    });
  });

  it("chosen locations: three share a pass and a fourth is not in it", async () => {
    const type = await create("bookings.classtype", { name: unique("Pilates ") });
    const fourth = (await open("Fourth ", false)).id;
    const third = (await open("Third ", false)).id;
    const shared = await passType({
      worksAt: "chosen",
      locations: [MAIN_LOCATION_ID, harbour, third],
    });
    const who = await member("chosen");
    await give(who.personId, shared);
    const results = [];
    for (const [i, location] of [MAIN_LOCATION_ID, harbour, third, fourth].entries()) {
      const answer = await run<Answer>(
        "x.bookings.book",
        { classId: await klass(type, location, (3 + 2 * i) * HOUR) },
        as(who),
      );
      results.push(answer.reason ?? answer.result);
    }
    expect(results).toEqual(["booked", "booked", "booked", "not_in_plan"]);
  });
});

describe("weekly bookings and changes across locations (stage 166)", () => {
  /** 10:00 UTC, `days` days from now: one weekday and time, whatever the hour the test runs. */
  const at = (days: number) =>
    `${new Date(Date.now() + days * DAY).toISOString().slice(0, 10)}T10:00:00.000Z`;
  const onDay = (type: string, location: string, days: number, extra = {}) =>
    create("bookings.class", {
      classType: type,
      startsAt: at(days),
      endsAt: at(days).replace("T10", "T11"),
      timezone: "UTC",
      location,
      places: 10,
      ...extra,
    });
  const classesOf = async (who: CustomerPrincipal) =>
    (
      await run<{ items: Shape[] }>(
        "record.list",
        {
          object: "bookings.booking",
          filter: { field: "person", op: "eq", value: who.personId },
          limit: 100,
        },
        staff(),
      )
    ).items
      .filter((one) => one.values.state === "booked")
      .map((one) => one.values.class);
  const set = (who: CustomerPrincipal, classId: string) =>
    run<Answer & { repeatId: string; dates: { classId: string; result: string }[] }>(
      "x.bookings.repeatSet",
      { classId },
      as(who),
    );
  const type = () => create("bookings.classtype", { name: unique("Weekly ") });

  it("one at the second location is booked there each week, by a plan that works there", async () => {
    const t = await type();
    const [first, second, other] = [
      await onDay(t, harbour, 2),
      await onDay(t, harbour, 9),
      await onDay(t, MAIN_LOCATION_ID, 9),
    ];
    const who = await member("weekly-there");
    await give(who.personId, await passType({ worksAt: "chosen", locations: [harbour] }));
    await run(
      "extensionSettings.update",
      { extension: "bookings", values: { opensDays: 14 } },
      staff(),
    );
    const made = await set(who, first);
    expect(made).toMatchObject({ result: "set" });
    expect((await read("bookings.repeat", made.repeatId)).values).toMatchObject({
      location: harbour,
    });
    await runRepeatsDue(db, { clock: () => new Date(), max: 200 });
    const mine = await classesOf(who);
    expect(mine.sort()).toEqual([first, second].sort());
    expect(mine).not.toContain(other);
  });

  it("one the plan does not work at is not booked by the host either", async () => {
    const t = await type();
    const [home, there] = [await onDay(t, MAIN_LOCATION_ID, 2), await onDay(t, harbour, 2)];
    const later = await onDay(t, harbour, 9);
    const who = await member("weekly-home");
    await give(who.personId, await passType({ worksAt: "home" }));
    // Staff set it for them, past what the plan covers: no week of it is booked.
    await run(
      "record.create",
      {
        object: "bookings.repeat",
        values: {
          person: who.personId,
          classType: t,
          weekday: new Date(at(2)).getUTCDay() || 7,
          minute: 600,
          location: harbour,
        },
      },
      staff(),
    );
    await runRepeatsDue(db, { clock: () => new Date(), max: 200 });
    const mine = await classesOf(who);
    for (const id of [home, there, later]) expect(mine).not.toContain(id);
    const { repeats } = await run<{ repeats: { notBooked: { reason: string } | null }[] }>(
      "x.bookings.repeats",
      {},
      as(who),
    );
    expect(repeats[0]?.notBooked?.reason).toBe("not_at_location");
  });

  it("changing offers only where the plan works, and the host refuses the rest", async () => {
    const t = await type();
    const [mine, home, there] = [
      await onDay(t, MAIN_LOCATION_ID, 3),
      await onDay(t, MAIN_LOCATION_ID, 4),
      await onDay(t, harbour, 4),
    ];
    const options = async (who: CustomerPrincipal, bookingId: string) =>
      (
        await run<{ classes: { id: string }[] }>("x.bookings.changeOptions", { bookingId }, as(who))
      ).classes.map((c) => c.id);
    const booked = async (label: string, works: Record<string, unknown>) => {
      const who = await member(label);
      await give(who.personId, await passType(works));
      const made = await run<Answer>("x.bookings.book", { classId: mine }, as(who));
      return { who, bookingId: made.bookingId as string };
    };
    const a = await booked("change-home", { worksAt: "home" });
    expect(await options(a.who, a.bookingId)).toEqual([home]);
    expect(
      await run<Answer>(
        "x.bookings.change",
        { bookingId: a.bookingId, toClassId: there },
        as(a.who),
      ),
    ).toMatchObject({ result: "refused", reason: "not_in_plan" });
    expect(await classesOf(a.who)).toEqual([mine]);

    const b = await booked("change-anywhere", { worksAt: "every" });
    expect((await options(b.who, b.bookingId)).sort()).toEqual([home, there].sort());
    expect(
      await run<Answer>(
        "x.bookings.change",
        { bookingId: b.bookingId, toClassId: there },
        as(b.who),
      ),
    ).toMatchObject({ result: "changed" });
    expect(await classesOf(b.who)).toEqual([there]);
  });
});

describe("where staff work", () => {
  it("somebody at one location changes its classes, and no other location's", async () => {
    const type = await create("bookings.classtype", { name: unique("Limits ") });
    const [home, there] = [
      await klass(type, MAIN_LOCATION_ID, 6 * HOUR),
      await klass(type, harbour, 6 * HOUR),
    ];
    const coach = await createMember();
    await run("user.setManager", { id: coach.id, manager: true }, staff());
    await run("user.setLocations", { id: coach.id, locations: [harbour] }, staff());
    const mine = () => staff({ user: coach });
    const change = (id: string, values: Record<string, unknown>) =>
      run("record.update", { object: "bookings.class", id, values }, mine());
    await change(there, { places: 12 });
    const refused = { code: "forbidden", details: { rule: "works_at" } };
    expect(await refusal(change(home, { places: 12 }))).toMatchObject(refused);
    expect(await refusal(change(there, { location: MAIN_LOCATION_ID }))).toMatchObject(refused);
    // A booking is where its class is.
    const who = await member("limits");
    await give(who.personId, await passType({}));
    expect(
      await refusal(
        run(
          "record.create",
          { object: "bookings.booking", values: { class: home, person: who.personId } },
          mine(),
        ),
      ),
    ).toMatchObject(refused);
  });
});

describe("opening a location", () => {
  it("copies rooms, hours and what differs; no people, bookings or payments", async () => {
    const from = (await open("Copied from ", true)).id;
    const room = unique("Studio ");
    const roomId = await create("bookings.room", { name: room, places: 14, location: from });
    const type = await create("bookings.classtype", { name: unique("Spin ") });
    await run(
      "location.values.set",
      {
        of: { object: "bookings.classtype", id: type },
        field: "agesFrom",
        location: from,
        value: 16,
      },
      staff(),
    );
    await klass(type, from, 5 * HOUR, { room: roomId });
    const who = await member("resident");
    await run("person.location.set", { personId: who.personId, location: from }, staff());
    const coach = await createMember();
    await run("user.setLocations", { id: coach.id, locations: [from] }, staff());

    const made = await open("Copied to ", true, { copyFrom: from });
    expect(made.copied).toEqual(expect.arrayContaining([{ object: "bookings.room", count: 1 }]));
    const at = async (object: string) =>
      (
        await run<{ items: Shape[] }>(
          "record.list",
          { object, filter: { field: "location", op: "eq", value: made.id }, limit: 10 },
          staff(),
        )
      ).items;
    expect((await at("bookings.room")).map((r) => r.values)).toMatchObject([
      { name: room, places: 14 },
    ]);
    expect(await at("bookings.class")).toEqual([]);
    expect(await at("bookings.booking")).toEqual([]);
    const { items } = await run<{ items: unknown[] }>(
      "location.values.list",
      { location: made.id },
      staff(),
    );
    expect(items).toMatchObject([{ of: { id: type }, field: "agesFrom", value: 16 }]);
    const home = await run<{ location: string }>(
      "person.location.get",
      { personId: who.personId },
      staff(),
    );
    expect(home.location).toBe(from);
    // Who works there is said again for the new one, never carried over.
    const { places } = await run<{ places: { user: string; locations: string[] }[] }>(
      "user.places",
      {},
      staff(),
    );
    expect(places.find((p) => p.user === coach.id)?.locations).toEqual([from]);
    expect(places.filter((p) => p.locations.includes(made.id))).toEqual([]);
  });

  it("every plan needs an answer, and no keeps it, and what members hold of it, out", async () => {
    const type = await create("bookings.classtype", { name: unique("Boxing ") });
    const every = await passType({});
    const who = await member("holder");
    const passId = await give(who.personId, every);
    const error = await refusal(run("location.create", { name: unique("Asked ") }, staff()));
    expect(error.details).toMatchObject({ rule: "location_plans" });

    const without = await open("Without ", false);
    for (const [object, id] of [
      ["memberships.passtype", every],
      ["memberships.pass", passId],
    ] as const) {
      const { values } = await read(object, id);
      expect(values.worksAt).toBe("chosen");
      expect(values.locations).toContain(MAIN_LOCATION_ID);
      expect(values.locations).not.toContain(without.id);
    }
    expect(
      await run<Answer>("x.bookings.book", { classId: await klass(type, without.id) }, as(who)),
    ).toMatchObject({ result: "refused", reason: "not_in_plan" });
  });
});

describe("home location", () => {
  it("prices a pass at the buyer's home, and shows the same before they buy", async () => {
    const pass = await passType({ price: 100 });
    await run(
      "location.values.set",
      {
        of: { object: "memberships.passtype", id: pass },
        field: "price",
        location: harbour,
        value: 80,
      },
      staff(),
    );
    const who = await member("priced");
    const shown = async (context: OutsideInvocationContext, input = {}) =>
      (
        await run<{ passTypes: { id: string; price: number }[] }>(
          "x.memberships.passTypes",
          input,
          context,
        )
      ).passTypes.find((p) => p.id === pass)?.price;
    const total = async () =>
      (
        await run<{ total: number }>(
          "order.quote",
          { lines: [{ object: "memberships.passtype", id: pass, quantity: 1 }] },
          as(who),
        )
      ).total;
    expect([await shown(as(who)), await total()]).toEqual([100, 10_000]);
    expect(await shown(PUBLIC, { location: harbour })).toBe(80);
    await run("me.location.set", { location: harbour }, as(who));
    expect([await shown(as(who)), await total()]).toEqual([80, 8_000]);
  });

  it("members move it as the business lets them", async () => {
    const who = await member("mover");
    try {
      await run("location.settings.set", { weeksBetween: 8 }, staff());
      await run("me.location.set", { location: harbour }, as(who));
      const soon = await refusal(run("me.location.set", { location: MAIN_LOCATION_ID }, as(who)));
      expect(soon.details).toMatchObject({ rule: "home_too_soon" });
      await run("location.settings.set", { membersCanMove: false, weeksBetween: 0 }, staff());
      const never = await refusal(run("me.location.set", { location: MAIN_LOCATION_ID }, as(who)));
      expect(never.code).toBe("forbidden");
      // Staff still can.
      await run(
        "person.location.set",
        { personId: who.personId, location: MAIN_LOCATION_ID },
        staff(),
      );
    } finally {
      await run("location.settings.set", { membersCanMove: true, weeksBetween: 0 }, staff());
    }
  });
});

const BOOKINGS_REPORT = extensionDashboardId("bookings", "bookings");
const MEMBERS_REPORT = extensionDashboardId("memberships", "memberships");

describe("reports for one location", () => {
  const count = async (dashboardId: string, widgetId: string, location: string | null) => {
    const { rows } = await run<{ rows: { value: number }[] }>(
      "widget.run",
      { dashboardId, widgetId, filters: { location, dates: "all_time" }, refresh: true },
      staff(),
    );
    return Number(rows[0]?.value);
  };

  it("a class counts where it was, a member at their home, and all is both", async () => {
    const quiet = (await open("Quiet ", true)).id;
    const type = await create("bookings.classtype", { name: unique("Barre ") });
    const who = await member("counted");
    await give(who.personId, await passType({}));
    await run<Answer>("x.bookings.book", { classId: await klass(type, quiet, 10 * HOUR) }, as(who));
    const title = (await read("bookings.classtype", type)).values.name;
    const booked = async (location: string | null) => {
      const { rows } = await run<{ rows: { type: string; booked: number }[] }>(
        "widget.run",
        {
          dashboardId: BOOKINGS_REPORT,
          widgetId: "by-type",
          filters: { location, dates: "all_time" },
          refresh: true,
        },
        staff(),
      );
      return rows.filter((r) => r.type === title).map((r) => Number(r.booked));
    };
    expect([await booked(quiet), await booked(harbour)]).toEqual([[1], []]);
    expect(await booked(null)).toEqual([1]);
    // The class it took is counted at the member's home, wherever the class was.
    expect(await count(MEMBERS_REPORT, "uses", quiet)).toBe(0);
    await run("me.location.set", { location: quiet }, as(who));
    expect(await count(MEMBERS_REPORT, "uses", quiet)).toBe(1);
  });

  it("every widget of both dashboards reads one location", async () => {
    for (const id of [BOOKINGS_REPORT, MEMBERS_REPORT]) {
      const { widgets } = await run<{ widgets: { id: string }[] }>(
        "dashboard.get",
        { id },
        staff(),
      );
      expect(widgets.length).toBeGreaterThan(5);
      for (const widget of widgets) {
        await run(
          "widget.run",
          { dashboardId: id, widgetId: widget.id, filters: { location: harbour }, refresh: true },
          staff(),
        );
      }
    }
  });

  it("a coach picks between the open locations for the day's classes, and reads nothing else of them", async () => {
    const other = await createMember();
    await run("user.setPackRole", { id: other.id, role: "bookings.staffmember" }, staff());
    const coach = staff({ user: { ...other, role: "viewer" } });
    const { items } = await run<{ items: Record<string, unknown>[] }>(
      "x.bookings.dayLocations",
      {},
      coach,
    );
    expect(items.map((l) => l.id)).toEqual(expect.arrayContaining([MAIN_LOCATION_ID, harbour]));
    expect(Object.keys(items[0] ?? {}).sort()).toEqual(["id", "name", "timezone"]);
    for (const name of ["location.list", "location.shown"]) {
      expect((await refusal(run(name, {}, coach))).code).toBe("forbidden");
    }
  });

  it("a location that is not there is not found, never everything", async () => {
    const gone = await refusal(count(BOOKINGS_REPORT, "attended", "loc_none"));
    expect(gone.code).toBe("not_found");
  });
});

describe("closing one location", () => {
  it("cancels its classes and nothing at the others", async () => {
    const type = await create("bookings.classtype", { name: unique("Row ") });
    // Eight days on, clear of what the other tests book.
    const day = new Date(Date.now() + 8 * DAY);
    const date = day.toISOString().slice(0, 10);
    const weekly = async (location: string) => {
      const id = await create("bookings.series", {
        classType: type,
        weekdays: [["sun", "mon", "tue", "wed", "thu", "fri", "sat"][day.getUTCDay()]],
        time: "12:00",
        length: 60,
        places: 8,
        firstDate: date,
        lastDate: date,
        timezone: "UTC",
        location,
      });
      await run(
        "recurring.generate",
        { object: "bookings.series", id },
        staff({ actor: "automation" }),
      );
      return id;
    };
    const [here, there] = [await weekly(MAIN_LOCATION_ID), await weekly(harbour)];
    const on = async (series: string) =>
      (
        await run<{ items: Shape[] }>(
          "record.list",
          {
            object: "bookings.class",
            filter: {
              and: [
                { field: "series", op: "eq", value: series },
                { field: "state", op: "eq", value: "scheduled" },
              ],
            },
            limit: 5,
          },
          staff(),
        )
      ).items.length;
    expect([await on(here), await on(there)]).toEqual([1, 1]);
    const closed = await run<{ result: string }>(
      "x.bookings.closeGym",
      { from: date, until: date, today: date, locations: [harbour] },
      staff(),
    );
    expect(closed.result).toBe("closed");
    expect([await on(here), await on(there)]).toEqual([1, 0]);
    const shut = async (location: string) =>
      (
        await run<{ closed: unknown }>(
          "x.bookings.day",
          { date, timeZone: "UTC", location },
          staff(),
        )
      ).closed !== null;
    expect([await shut(MAIN_LOCATION_ID), await shut(harbour)]).toEqual([false, true]);
  });
});

describe("a one to one at a location", () => {
  interface OneToOne extends Answer {
    appointmentId?: string;
    owes?: number | null;
    there?: { amount: number } | null;
    location?: { id: string } | null;
    holders?: { id: string }[];
    cannot?: { reason: string }[];
    freeUntil?: string | null;
    timeZone?: string;
  }
  const at = (days: number, hours = 0) =>
    new Date(Math.ceil(Date.now() / HOUR) * HOUR + days * DAY + hours * HOUR).toISOString();
  const call = <T = OneToOne>(
    name: string,
    input: Record<string, unknown>,
    ctx: InvocationContext | OutsideInvocationContext,
  ) => run<T>(`x.bookings.${name}`, input, ctx);
  let coach: { id: string; user: ActingUser };
  let serviceId: string;
  let hour: string;
  const differs = (object: string, id: string, field: string, value: number | boolean | null) =>
    run("location.values.set", { of: { object, id }, field, location: harbour, value }, staff());

  beforeAll(async () => {
    const user = await createMember();
    coach = {
      user,
      id: await create("bookings.staffmember", { name: unique("Coach "), user: user.id }),
    };
    await rawSql.run(
      "INSERT INTO core_staff_hours (id, account_id, kind, starts_at, ends_at, zone, set_by, set_at) VALUES (?, ?, 'extra', ?, ?, 'UTC', ?, ?)",
      unique("hrs_"),
      user.id,
      new Date(Date.now() - DAY).toISOString(),
      new Date(Date.now() + 40 * DAY).toISOString(),
      admin.id,
      new Date().toISOString(),
    );
    const saved = await call<{ serviceId: string; lengthIds: (string | null)[] }>(
      "oneToOneSave",
      {
        title: unique("Personal training "),
        lengths: [
          { minutes: 30, price: 45 },
          { minutes: 60, price: 80 },
        ],
        staff: [{ staffMemberId: coach.id }],
        payThere: true,
        online: true,
      },
      staff(),
    );
    serviceId = saved.serviceId;
    hour = saved.lengthIds[1] as string;
    await differs("bookings.service", serviceId, "price", 40);
    await differs("bookings.servicelength", hour, "price", 70);
  });

  it("costs what the location charges, and is booked, moved and shown there", async () => {
    const who = await member("onetoone");
    const pricesAt = async (location?: string) => {
      const { services } = await call<{
        services: { id: string; lengths: { price: number }[] }[];
      }>("oneToOnes", location ? { location } : {}, as(who));
      return services.find((s) => s.id === serviceId)?.lengths.map((l) => l.price);
    };
    expect(await pricesAt()).toEqual([45, 80]);
    expect(await pricesAt(harbour)).toEqual([40, 70]);

    const ask = { serviceId, lengthId: hour, startsAt: at(3), location: harbour };
    const check = await call("oneToOneCheck", ask, as(who));
    expect(check).toMatchObject({
      result: "check",
      there: { amount: 70 },
      location: { id: harbour },
      timeZone: "Australia/Perth",
    });
    // The other location's price is not this one's.
    expect(
      await call("bookOneToOne", { ...ask, payThere: true, amount: 80 }, as(who)),
    ).toMatchObject({ result: "refused", reason: "price_changed" });
    const booked = await call("bookOneToOne", { ...ask, payThere: true, amount: 70 }, as(who));
    expect(booked).toMatchObject({ result: "booked", owes: 70 });
    const moved = await call(
      "moveOneToOne",
      { appointmentId: booked.appointmentId, startsAt: at(4) },
      as(who),
    );
    expect(moved).toMatchObject({ result: "booked", owes: 70 });
    const { oneToOnes } = await call<{ oneToOnes: { id: string; location: { id: string } }[] }>(
      "myOneToOnes",
      {},
      as(who),
    );
    expect(oneToOnes).toMatchObject([{ id: moved.appointmentId, location: { id: harbour } }]);

    // The coach books the next where this one is, at what it costs there.
    const next = await call(
      "coachBookNext",
      { appointmentId: moved.appointmentId, startsAt: at(11) },
      staff({ user: coach.user }),
    );
    expect(next).toMatchObject({ result: "booked", owes: 70 });
    const made = await read("bookings.appointment", next.appointmentId as string);
    expect(made.values).toMatchObject({ location: harbour, timezone: "Australia/Perth" });
  });

  it("is at the member's home when no location is named", async () => {
    const who = await member("athome");
    const ask = { serviceId, startsAt: at(5), payThere: true, amount: 45 };
    const booked = await call("bookOneToOne", ask, as(who));
    expect(booked).toMatchObject({ result: "booked", owes: 45 });
    const made = await read("bookings.appointment", booked.appointmentId as string);
    expect(made.values.location).toBe(MAIN_LOCATION_ID);
  });

  it("a home-only pass does not pay for one elsewhere, and says so before booking", async () => {
    const who = await member("homepass");
    const pass = await give(
      who.personId,
      await passType({ worksAt: "home", covers: ["sessions"] }),
    );
    // Well clear of the week ahead, where a day above is closed at Harbour Road.
    const ask = { serviceId, startsAt: at(16) };
    expect(await call("oneToOneCheck", ask, as(who))).toMatchObject({ holders: [{ id: pass }] });
    expect(await call("oneToOneCheck", { ...ask, location: harbour }, as(who))).toMatchObject({
      holders: [],
      cannot: [{ reason: "not_at_location" }],
    });
    expect(
      await call("bookOneToOne", { ...ask, location: harbour, holderId: pass }, as(who)),
    ).toMatchObject({ result: "refused", reason: "nothing_pays" });
  });

  it("how late is free to cancel is the location's own, told before booking", async () => {
    const who = await member("late");
    const startsAt = at(14);
    await differs("bookings.service", serviceId, "lateMinutes", 120);
    const until = async (location: string) => {
      const check = await call("oneToOneCheck", { serviceId, startsAt, location }, as(who));
      expect(check).toMatchObject({ result: "check" });
      return check.freeUntil;
    };
    expect(await until(MAIN_LOCATION_ID)).toBe(at(13));
    expect(await until(harbour)).toBe(at(14, -2));
    await differs("bookings.service", serviceId, "lateMinutes", null);
  });

  it("one not offered at a location is left out there, and cannot be booked there", async () => {
    await differs("bookings.service", serviceId, "notHere", true);
    const who = await member("nothere");
    const listed = async (location: string) =>
      (
        await call<{ services: { id: string }[] }>("oneToOnes", { location }, as(who))
      ).services.some((s) => s.id === serviceId);
    expect([await listed(MAIN_LOCATION_ID), await listed(harbour)]).toEqual([true, false]);
    expect(
      await call(
        "bookOneToOne",
        { serviceId, startsAt: at(18), location: harbour, payThere: true },
        as(who),
      ),
    ).toMatchObject({ result: "refused", reason: "not_offered" });
    await differs("bookings.service", serviceId, "notHere", null);
  });
});

describe("getting in at a location", () => {
  interface May {
    comeIn: boolean;
    reason: { code: string } | null;
    location: { id: string };
  }
  const may = async (personId: string, location?: string) => {
    const answer = await run<May>(
      "door.may",
      { personId, ...(location ? { location } : {}) },
      staff(),
    );
    return answer.comeIn ? "in" : answer.reason?.code;
  };
  /** A pass that gets its holder in at any time, at both locations' doors. */
  const doorPass = async (extra: Record<string, unknown>) => {
    const id = await passType(extra);
    for (const location of [MAIN_LOCATION_ID, harbour]) {
      await run(
        "door.settings.update",
        { location, plans: [{ object: "memberships.passtype", id, getsIn: "open", alone: true }] },
        staff(),
      );
    }
    return id;
  };

  it("a pass opens only the doors of the locations it works at", async () => {
    const home = await member("door-home");
    await give(home.personId, await doorPass({ worksAt: "home" }));
    expect(await may(home.personId, MAIN_LOCATION_ID)).toBe("in");
    expect(await may(home.personId, harbour)).toBe("not_here");
    const chosen = await member("door-chosen");
    await give(chosen.personId, await doorPass({ worksAt: "chosen", locations: [harbour] }));
    expect(await may(chosen.personId, MAIN_LOCATION_ID)).toBe("not_here");
    expect(await may(chosen.personId, harbour)).toBe("in");
    const every = await member("door-every");
    await give(every.personId, await doorPass({}));
    expect(await may(every.personId, MAIN_LOCATION_ID)).toBe("in");
    expect(await may(every.personId, harbour)).toBe("in");

    // With no location named, it is the member's own; the pass follows their home.
    await run("person.location.set", { personId: home.personId, location: harbour }, staff());
    expect(await may(home.personId)).toBe("in");
    expect(await may(home.personId, MAIN_LOCATION_ID)).toBe("not_here");
    const mine = await run<{ location: { id: string } }>("me.getIn", {}, as(home));
    expect(mine.location.id).toBe(harbour);
  });

  it("a booking opens the door where it is, and a check-in is kept there", async () => {
    const who = await member("door-booked");
    // Bought once, a pass gets its holder in for what they booked.
    await give(who.personId, await passType({}));
    const type = await create("bookings.classtype", { name: unique("Barre "), closesMinutes: 0 });
    const classId = await klass(type, harbour, 10 * 60_000);
    expect(
      await run<Answer>("x.bookings.bookFor", { classId, personId: who.personId }, staff()),
    ).toMatchObject({ result: "booked" });
    expect(await may(who.personId, MAIN_LOCATION_ID)).toBe("bookings_only");
    expect(await may(who.personId, harbour)).toBe("in");

    const checkedIn = await run<{ result: string }>(
      "visit.checkIn",
      { personId: who.personId, location: harbour },
      staff(),
    );
    expect(checkedIn.result).toBe("checked_in");
    const cameTo = async (location: string) => {
      const { items } = await run<{ items: { personId: string }[] }>(
        "visit.list",
        { location },
        staff(),
      );
      return items.some((v) => v.personId === who.personId);
    };
    expect([await cameTo(MAIN_LOCATION_ID), await cameTo(harbour)]).toEqual([false, true]);
  });
});

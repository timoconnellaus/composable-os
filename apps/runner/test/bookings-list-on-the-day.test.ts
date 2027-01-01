// What staff do on the day of a class (stage 173, ADR 2334), on the shipped packs in the real host:
// walk-ins, ticks from a phone that had no signal, letting somebody back in, groups, who else gives
// a class, a small class staff are asked about, what a coach is told beside a name, and somebody
// who stopped coming.
import {
  type ActingUser,
  type CustomerPrincipal,
  type InvocationContext,
  type OutsideInvocationContext,
  photoLinks,
  refreshSchemaRegistry,
  runRecurringDue,
  runTimedMovesDue,
} from "@composable-os/core";
import { env } from "@composable-os/db/testing/env";
import { beforeAll, describe, expect, it } from "vitest";
import { integrationRuntime } from "../src/integrations/runtime.ts";
import { setPreset } from "./automation-fixture.ts";
import { rawSql } from "./database.ts";
import { createAdmin, createMember, db, newCustomer, run, unique } from "./helpers.ts";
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

async function givePass(who: CustomerPrincipal, uses = 5): Promise<string> {
  const type = await create("memberships.passtype", {
    title: unique("Pack "),
    price: 50,
    uses,
    validDays: 60,
    status: "on_sale",
  });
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

const orgZone = async () =>
  (await run<{ timezone: string }>("settings.get", {}, staff())).timezone || "UTC";
/** A running plan, begun then. */
const plan = (personId: string, since: string) =>
  rawSql.run(
    `INSERT INTO core_subscription (id, holder_person_id, placed_as, plan_object, plan_id,
       plan_title, amount, currency, interval, provider, provider_ref, state, observed_at,
       created_at, updated_at)
     VALUES (?, ?, 'staff', 'memberships.plan', 'plan_day', 'Unlimited', 4500, 'AUD', 'week',
       'stripe', ?, 'active', ?, ?, ?)`,
    unique("sub_"),
    personId,
    unique("ref_"),
    since,
    since,
    since,
  );
const visit = (personId: string, at: string) =>
  rawSql.run(
    `INSERT INTO core_visit (id, person_id, location_id, at, how, created_at)
     SELECT ?, ?, id, ?, 'staff', ? FROM core_location ORDER BY id LIMIT 1`,
    unique("vis_"),
    personId,
    at,
    at,
  );

const tool = <T = Record<string, unknown>>(
  name: string,
  input: Record<string, unknown>,
  ctx: InvocationContext = staff(),
) => run<T>(`x.bookings.${name}`, input, ctx);
type Row = {
  id: string;
  state: string;
  markedAt: string | null;
  person: { id: string };
  group: string | null;
  marks: { firstTime: boolean; birthday: boolean; owes: boolean };
};
const roll = async (classId: string) =>
  (await tool<{ bookings: Row[] }>("roster", { classId })).bookings;

describe("a walk-in", () => {
  it("who is new is added with their phone, booked and ticked in one press", async () => {
    const k = await klass(await classType(), inMinutes(20));
    const made = await tool<BookOut & { personId: string; ticked: boolean }>("bookFor", {
      classId: k,
      newPerson: { givenName: unique("Walk"), phone: "+61 491 570 006" },
      paidAtDesk: true,
      walkIn: true,
    });
    expect(made).toMatchObject({ result: "booked", ticked: true });
    expect((await get(BOOKING, made.bookingId)).state).toBe("attended");
    const person = await run<{ phones: { number: string }[] }>(
      "person.get",
      { id: made.personId },
      staff(),
    );
    expect(person.phones).toHaveLength(1);
  });

  it("is refused where walk-ins are off, but not to a class people just turn up to", async () => {
    const [who] = (await people(1)) as [CustomerPrincipal];
    await setting({ walkIns: false });
    try {
      const k = await klass(await classType(), inMinutes(20));
      expect(await bookFor(who, k, { walkIn: true })).toMatchObject({
        result: "refused",
        reason: "no_walk_ins",
      });
      expect(await roll(k)).toEqual([]);
      const open = await klass(await classType({ turnUp: true }), inMinutes(20));
      expect((await book(who, open)).result).toBe("refused");
      // Their own timetable says so, so nothing offers to book it.
      const { class: shown } = await run<{ class: { turnUp: boolean; opensAt: string | null } }>(
        "x.bookings.classGet",
        { classId: open },
        as(who),
      );
      expect(shown).toMatchObject({ turnUp: true, opensAt: null });
      expect(await bookFor(who, open, { walkIn: true })).toMatchObject({
        result: "booked",
        ticked: true,
      });
    } finally {
      await setting({ walkIns: true });
    }
  });
});

describe("a list ticked with no signal", () => {
  it("joins up later without undoing somebody else's tick", async () => {
    const k = await klass(await classType(), inMinutes(30));
    const [a, b] = (await people(2)) as [CustomerPrincipal, CustomerPrincipal];
    const first = (await book(a, k)).bookingId;
    const second = (await book(b, k)).bookingId;
    // Ticked on the phone six minutes ago, sent now.
    const at = inMinutes(-6);
    expect(await tool("markAttended", { bookingId: first, at })).toMatchObject({
      result: "attended",
    });
    expect(Date.parse(String((await get(BOOKING, first)).markedAt))).toBe(Date.parse(at));
    // The phone saw one tick and undid it; meanwhile the desk had ticked them again.
    await tool("undoAttended", { bookingId: first });
    await tool("markAttended", { bookingId: first });
    expect(await tool("undoAttended", { bookingId: first, markedAt: at })).toMatchObject({
      result: "already",
      state: "attended",
    });
    expect((await get(BOOKING, first)).state).toBe("attended");
    // The same tick sent twice is one tick.
    await tool("markAttended", { bookingId: second, at });
    expect(await tool("markAttended", { bookingId: second, at })).toMatchObject({
      result: "already",
    });
    // A time ahead of the host's clock, or days old, is now.
    const [c] = (await people(1)) as [CustomerPrincipal];
    const third = (await book(c, k)).bookingId;
    await tool("markAttended", { bookingId: third, at: inMinutes(600) });
    expect(Date.parse(String((await get(BOOKING, third)).markedAt))).toBeLessThan(
      Date.now() + MINUTE,
    );
  });
});

describe("somebody whose place was given away", () => {
  it("is let in while there is a place, spending the class again, and not once it is full", async () => {
    const start = inMinutes(20);
    const k = await klass(await classType({ giveAwayMinutes: 5 }), start, { places: 1 });
    const [late, other] = (await people(2)) as [CustomerPrincipal, CustomerPrincipal];
    const { bookingId } = await book(late, k);
    const pass = (await get(BOOKING, bookingId)).holder as string;
    await runTimedMovesDue(db, { clock: () => new Date(Date.parse(start) - 5 * MINUTE) });
    expect(await left(pass)).toBe(5);
    expect(await tool("markAttended", { bookingId })).toMatchObject({
      result: "refused",
      reason: "not_booked",
    });
    expect(await tool("letBackIn", { bookingId })).toMatchObject({ result: "in" });
    expect((await get(BOOKING, bookingId)).state).toBe("attended");
    expect(await left(pass)).toBe(4);
    expect(await tool("letBackIn", { bookingId })).toMatchObject({ reason: "changed" });

    const full = await klass(await classType({ giveAwayMinutes: 5 }), start, { places: 1 });
    const gone = (await book(other, full)).bookingId;
    await runTimedMovesDue(db, { clock: () => new Date(Date.parse(start) - 5 * MINUTE) });
    expect((await bookFor(late, full, { paidAtDesk: true })).result).toBe("booked");
    expect(await tool("letBackIn", { bookingId: gone })).toMatchObject({ reason: "full" });
    expect((await get(BOOKING, gone)).state).toBe("given_away");
  });

  it("is asked what any booking asks: suspended, or with something to sign, they wait", async () => {
    const start = inMinutes(20);
    const k = await klass(await classType({ giveAwayMinutes: 5 }), start);
    const [away, unsigned] = (await people(2)) as [CustomerPrincipal, CustomerPrincipal];
    const first = (await book(away, k)).bookingId;
    const second = (await book(unsigned, k)).bookingId;
    await runTimedMovesDue(db, { clock: () => new Date(Date.parse(start) - 5 * MINUTE) });

    const { id: warning } = await run<{ id: string }>(
      "warning.give",
      { personId: away.personId, does: "suspend", bookings: "keep", message: "Told." },
      staff(),
    );
    const refused = await tool("letBackIn", { bookingId: first });
    expect(refused).toMatchObject({ result: "refused", reason: "rules" });
    expect(String(refused.message)).toContain("on hold");
    expect((await get(BOOKING, first)).state).toBe("given_away");
    await run("warning.takeBack", { id: warning }, staff());
    expect(await tool("letBackIn", { bookingId: first })).toMatchObject({ result: "in" });

    const { id: documentId } = await run<{ id: string }>(
      "agreement.create",
      { title: unique("Fixture waiver"), kind: "waiver" },
      staff(),
    );
    const block = { type: "paragraph", content: [{ type: "text", text: "Fixture text." }] };
    const saved = await run<{ hash: string; rev: number }>(
      "agreement.draft.save",
      { id: documentId, body: { blocks: [block] }, tickLabel: "I have read this fixture" },
      staff(),
    );
    await run(
      "agreement.publish",
      { documentId, draftHash: saved.hash, draftRev: saved.rev, number: 1, change: "small" },
      staff(),
    );
    await run("agreement.attach", { documentId, points: ["booking"] }, staff());
    try {
      expect(await tool("letBackIn", { bookingId: second })).toMatchObject({ reason: "sign" });
      expect((await get(BOOKING, second)).state).toBe("given_away");
    } finally {
      await run("agreement.retire", { documentId }, staff());
    }
    expect(await tool("letBackIn", { bookingId: second })).toMatchObject({ result: "in" });
  });
});

describe("a class's list", () => {
  it("puts people into groups for that class only", async () => {
    const type = await classType();
    const [k, other] = [await klass(type, inMinutes(30)), await klass(type, inMinutes(90))];
    const [a, b] = (await people(2)) as [CustomerPrincipal, CustomerPrincipal];
    const ids = [(await book(a, k)).bookingId, (await book(b, k)).bookingId];
    expect(await tool("setGroup", { classId: k, bookingIds: ids, group: "Lane 1" })).toMatchObject({
      changed: 2,
    });
    await tool("setGroup", { classId: k, bookingIds: [ids[1]], group: null });
    const groups = new Map((await roll(k)).map((r) => [r.id, r.group]));
    expect([groups.get(ids[0] as string), groups.get(ids[1] as string)]).toEqual(["Lane 1", null]);
    await expect(
      tool("setGroup", { classId: other, bookingIds: ids, group: "Lane 1" }),
    ).rejects.toThrow();
  });

  it("says who is new and whose birthday it is, and never a child's birthday", async () => {
    const [k, before] = [
      await klass(await classType(), inMinutes(30)),
      await klass(await classType(), inMinutes(10)),
    ];
    const [old, fresh] = (await people(2)) as [CustomerPrincipal, CustomerPrincipal];
    const { format } = new Intl.DateTimeFormat("en-CA", {
      timeZone: await orgZone(),
      dateStyle: "short",
    });
    const today = format(new Date(inMinutes(30)));
    const born = (years: number) => `${Number(today.slice(0, 4)) - years}${today.slice(4)}`;
    const kid = await member("kid");
    await givePass(kid);
    for (const [who, years] of [
      [fresh, 30],
      [kid, 8],
    ] as const) {
      await run(
        "person.birthDate.set",
        { personId: who.personId, birthDate: born(years) },
        staff(),
      );
    }
    // They have been: ticked in to another class.
    await tool("markAttended", { bookingId: (await book(old, before)).bookingId });
    for (const who of [old, fresh, kid]) await bookFor(who, k, { paidAtDesk: true });
    const marks = new Map((await roll(k)).map((r) => [r.person.id, r.marks]));
    expect(marks.get(old.personId)).toMatchObject({ firstTime: false, birthday: false });
    expect(marks.get(fresh.personId)).toEqual({
      firstTime: true,
      birthday: true,
      owes: false,
      visits: null,
    });
    expect(marks.get(kid.personId)).toMatchObject({ firstTime: true, birthday: false });
    // A milestone the business marks is beside the name before they are in (stage 189).
    const one = { id: "one", unit: "visits", at: 1, shoutOut: false, give: { what: "nothing" } };
    await run("reward.updateSettings", { milestonesOn: true, milestones: [one] }, staff());
    const marked = new Map((await roll(k)).map((r) => [r.person.id, r.marks]));
    // A class after midnight is on a day to come, which says nothing yet: they may come before it.
    const visits = format(new Date()) === today ? 1 : null;
    expect(marked.get(fresh.personId)).toMatchObject({ visits });
    await run("reward.updateSettings", { milestonesOn: false }, staff());
    await expect(
      run("person.listMarks", { records: BOOKING, value: k, at: inMinutes(30) }, staff()),
    ).rejects.toThrow();
  });
});

describe("who else gives a class", () => {
  it("is put on this class or every later one, and never on two at once", async () => {
    const [mia, dev] = [
      await create(COACH, { name: unique("Mia ") }),
      await create(COACH, { name: unique("Dev ") }),
    ];
    const type = await classType({ coachPlaces: 4 });
    const k = await klass(type, inMinutes(300), { staffMember: mia });
    expect(await tool("classCoachAdd", { classId: k, staffMemberId: mia })).toMatchObject({
      reason: "takes_it",
    });
    expect(await tool("classCoachAdd", { classId: k, staffMemberId: dev })).toMatchObject({
      result: "added",
      classes: 1,
    });
    expect(await tool("classCoachAdd", { classId: k, staffMemberId: dev })).toMatchObject({
      reason: "on_it",
    });
    const seen = async () =>
      (
        await tool<{ class: { day: { limit: number; over: number; also: { id: string }[] } } }>(
          "roster",
          { classId: k },
        )
      ).class.day;
    const day = await seen();
    expect(day).toMatchObject({ limit: 8, over: 0, also: [{ staffMemberId: dev }] });
    expect(await tool("classCoachRemove", { id: day.also[0]?.id })).toEqual({
      result: "removed",
      classes: 1,
    });
    expect(await seen()).toMatchObject({ limit: 4, also: [] });
  });

  it("every week, is on each class as it is made, until taken off every week", async () => {
    const dev = await create(COACH, { name: unique("Dev ") });
    const day = (n: number) => new Date(Date.now() + n * 24 * HOUR).toISOString().slice(0, 10);
    const series = await create("bookings.series", {
      title: unique("Creche "),
      classType: await classType({ coachPlaces: 4 }),
      weekdays: [
        ["sun", "mon", "tue", "wed", "thu", "fri", "sat"][new Date(`${day(2)}T00:00Z`).getUTCDay()],
      ],
      time: "09:30",
      length: 60,
      places: 20,
      firstDate: day(2),
      timezone: ZONE,
    });
    const tick = (days: number) =>
      runRecurringDue(db, {
        clock: () => new Date(Date.now() + days * 24 * HOUR),
        maxSeries: 100,
        maxRecords: 500,
      });
    const classes = async () =>
      (
        await run<{ items: { id: string }[] }>(
          "record.list",
          {
            object: CLASS,
            filter: { field: "series", op: "eq", value: series },
            sort: { field: "startsAt", direction: "asc" },
            limit: 200,
          },
          staff(),
        )
      ).items.map((c) => c.id);
    const on = async () => {
      const { items } = await run<{ items: { values: Record<string, unknown> }[] }>(
        "record.list",
        {
          object: "bookings.classcoach",
          filter: {
            and: [
              { field: "staffMember", op: "eq", value: dev },
              { field: "state", op: "eq", value: "booked" },
            ],
          },
          limit: 200,
        },
        staff(),
      );
      return new Set(items.map((i) => i.values.class));
    };
    await tick(0);
    const made = await classes();
    expect(made.length).toBeGreaterThan(6);
    const third = made[2] as string;
    const added = await tool("classCoachAdd", {
      classId: third,
      staffMemberId: dev,
      everyWeek: true,
    });
    expect(added).toMatchObject({ result: "added", classes: made.length - 2, skipped: 0 });
    // Off the last one only: the next one made still has them.
    const row = (
      await tool<{ class: { day: { also: { id: string }[] } } }>("roster", {
        classId: made.at(-1),
      })
    ).class.day.also[0]?.id;
    await tool("classCoachRemove", { id: row });
    await tick(7);
    const next = (await classes()).filter((id) => !made.includes(id));
    expect(next.length).toBeGreaterThan(0);
    expect((await on()).has(next[0])).toBe(true);
    expect((await on()).has(made.at(-1))).toBe(false);
    // Off every week from the fourth: nothing made later has them, and the third still does.
    const fourth = (
      await tool<{ class: { day: { also: { id: string }[] } } }>("roster", { classId: made[3] })
    ).class.day.also[0]?.id;
    await tool("classCoachRemove", { id: fourth, everyWeek: true });
    await tick(21);
    expect([...(await on())]).toEqual([third]);
  });
});

describe("two coaches every week, and one busy for a week", () => {
  it("has both again the week after, with somebody else put on for that one week", async () => {
    const [ana, ben, kit] = [
      await create(COACH, { name: unique("Ana "), user: (await createMember()).id }),
      await create(COACH, { name: unique("Ben "), user: (await createMember()).id }),
      await create(COACH, { name: unique("Kit "), user: (await createMember()).id }),
    ] as const;
    const type = await classType();
    const day = new Date(Date.now() + 2 * 24 * HOUR).toISOString().slice(0, 10);
    const series = await create("bookings.series", {
      title: unique("Creche "),
      classType: type,
      weekdays: [
        ["sun", "mon", "tue", "wed", "thu", "fri", "sat"][new Date(`${day}T00:00Z`).getUTCDay()],
      ],
      time: "11:30",
      length: 60,
      places: 20,
      firstDate: day,
      timezone: ZONE,
    });
    const tick = (days: number) =>
      runRecurringDue(db, {
        clock: () => new Date(Date.now() + days * 24 * HOUR),
        maxSeries: 100,
        maxRecords: 500,
      });
    const classes = async () =>
      (
        await run<{ items: { id: string; values: Record<string, unknown> }[] }>(
          "record.list",
          {
            object: CLASS,
            filter: { field: "series", op: "eq", value: series },
            sort: { field: "startsAt", direction: "asc" },
            limit: 200,
          },
          staff(),
        )
      ).items;
    const on = async (classId: string | undefined) =>
      (
        await tool<{ class: { day: { also: { staffMemberId: string }[] } } }>("roster", { classId })
      ).class.day.also.map((a) => a.staffMemberId);
    /** Makes the next week's class and answers it. */
    const next = async (days: number) => {
      const before = new Set((await classes()).map((c) => c.id));
      await tick(days);
      const made = (await classes()).filter((c) => !before.has(c.id));
      expect(made).toHaveLength(1);
      return made[0]?.id;
    };
    /** Something else at the time of the class that is made next. */
    const busy = async (who: string) => {
      const last = Date.parse(String((await classes()).at(-1)?.values.startsAt));
      const starts = new Date(last + 7 * 24 * HOUR - 90 * MINUTE).toISOString();
      await klass(type, starts, {
        endsAt: new Date(Date.parse(starts) + 4 * HOUR).toISOString(),
        staffMember: who,
      });
    };
    await tick(0);
    const made = await classes();
    for (const staffMemberId of [ana, ben]) {
      await tool("classCoachAdd", { classId: made.at(-2)?.id, staffMemberId, everyWeek: true });
    }
    await busy(ana);
    const short = await next(7);
    expect(await on(short)).toEqual([ben]);
    // Ben is off this one, and Kit on it: for this week only.
    const row = (
      await tool<{ class: { day: { also: { id: string }[] } } }>("roster", { classId: short })
    ).class.day.also[0]?.id;
    await tool("classCoachRemove", { id: row });
    await tool("classCoachAdd", { classId: short, staffMemberId: kit });
    expect((await on(await next(14))).sort()).toEqual([ana, ben].sort());
    // Taken off every week, Ben stays off, also where he was off that one week before.
    const bens = (
      await tool<{ class: { day: { also: { id: string; staffMemberId: string }[] } } }>("roster", {
        classId: made.at(-1)?.id,
      })
    ).class.day.also.find((a) => a.staffMemberId === ben)?.id;
    await tool("classCoachRemove", { id: bens, everyWeek: true });
    expect(await on(await next(21))).toEqual([ana]);
  }, 60_000);
});

describe("the faces on a coach's list", () => {
  const links = photoLinks({ secret: "a-test-secret-that-is-long-enough", client: "" });
  /** A file of theirs as it is kept, its bytes aside. */
  const file = async (personId: string, use: "profile" | "private") => {
    const id = unique("mfl_").replaceAll(/[^A-Za-z0-9_]/g, "");
    await rawSql.run(
      `INSERT INTO core_member_file (id, use, person_id, user_id, type, key, bytes, width, height,
         small_key, small_bytes, attached_at, created_at)
       VALUES (?, ?, ?, ?, 'image/jpeg', ?, 10, 8, 8, ?, 5, ?, ?)`,
      id,
      use,
      personId,
      admin.id,
      `photos/${id}.jpg`,
      `photos/${id}-small.jpg`,
      use === "profile" ? inMinutes(-5) : null,
      inMinutes(-5),
    );
    return id;
  };
  type Faces = { items: { person: string; id: string; url: string }[] };
  const facesFor = (user: ActingUser, asked: string[]) =>
    run<Faces>("photo.profile.get", { people: asked }, staff({ user, photoLinks: links }));
  const serve = (user: ActingUser, address: string) => {
    const url = new URL(address, "https://gym.test");
    return run<{ key: string }>(
      "photo.serve",
      {
        id: url.pathname.split("/").at(-1),
        size: url.searchParams.get("size"),
        until: Number(url.searchParams.get("until")),
        signature: url.searchParams.get("signature"),
      },
      staff({ user, photoLinks: links }),
    );
  };

  it("are those of who is on today's classes, and nobody else's", async () => {
    const made = await createMember();
    await run("user.setPackRole", { id: made.id, role: COACH }, staff());
    const coach: ActingUser = { ...made, role: "viewer" };
    const type = await classType();
    // Running now, so today's in any zone; and one never today's.
    const now = await klass(type, inMinutes(-10));
    const ahead = await klass(type, inMinutes(4 * 24 * 60));
    const [here, later, none] = (await people(3)) as [
      CustomerPrincipal,
      CustomerPrincipal,
      CustomerPrincipal,
    ];
    expect(await bookFor(here, now, { paidAtDesk: true })).toMatchObject({ result: "booked" });
    expect(await bookFor(later, ahead)).toMatchObject({ result: "booked" });
    const asked = [here, later, none].map((p) => p.personId);
    const ids = await Promise.all(asked.map((id) => file(id, "profile")));

    const shown = await facesFor(coach, asked);
    expect(shown.items.map((i) => i.person)).toEqual([here.personId]);
    // Somebody who cancelled is not on it any more.
    const [gone] = (await people(1)) as [CustomerPrincipal];
    const left = await bookFor(gone, now, { paidAtDesk: true });
    expect(left).toMatchObject({ result: "booked" });
    await file(gone.personId, "profile");
    expect((await facesFor(coach, [gone.personId])).items).toHaveLength(1);
    await rawSql.run(
      "UPDATE x_bookings_booking SET state = 'cancelled' WHERE id = ?",
      left.bookingId,
    );
    expect((await facesFor(coach, [gone.personId])).items).toEqual([]);
    const url = String(shown.items[0]?.url);
    expect((await serve(coach, url)).key).toBe(`photos/${ids[0]}.jpg`);

    // Staff who read everybody still see everybody; an address is only ever its own account's.
    const all = await facesFor(admin, asked);
    expect(all.items.map((i) => i.person).sort()).toEqual([...asked].sort());
    await expect(serve(coach, String(all.items[0]?.url))).rejects.toMatchObject({
      code: "not_found",
    });

    // Even an address that was the coach's own opens nobody else's picture, and no private file.
    const until = Date.now() + 60_000;
    const other = await file(here.personId, "private");
    for (const id of [ids[1], ids[2], other] as string[]) {
      const signature = await links.sign({ id, size: "large", until }, `staff:${coach.id}`);
      await expect(
        serve(coach, `/${id}?size=large&until=${until}&signature=${signature}`),
      ).rejects.toMatchObject({ code: "not_found" });
    }
    // Nor may a coach open files, or take a picture down.
    for (const [name, input] of [
      ["photo.open", { ids: [ids[0]] }],
      ["photo.profile.remove", { person: here.personId }],
    ] as const) {
      await expect(run(name, input, staff({ user: coach }))).rejects.toMatchObject({
        code: "forbidden",
      });
    }
  });
});

describe("a small class staff are asked about", () => {
  it("is on Today from its time until they keep it, and off the list once it is", async () => {
    const type = await classType({
      smallClassFewer: 2,
      smallClassMinutes: 120,
      smallClassThen: "ask",
    });
    const [soon, later] = [await klass(type, inMinutes(100)), await klass(type, inMinutes(200))];
    const [who] = (await people(1)) as [CustomerPrincipal];
    await book(who, soon);
    const asked = async () =>
      (
        await tool<{ classes: { id: string; has: number; needs: number }[] }>("smallClasses", {})
      ).classes.filter((c) => c.id === soon || c.id === later);
    expect(await asked()).toEqual([expect.objectContaining({ id: soon, has: 1, needs: 2 })]);
    const short = async (id: string) =>
      (await tool<{ class: { day: { short: unknown } } }>("roster", { classId: id })).class.day
        .short;
    expect(await short(later)).toMatchObject({ has: 0, needs: 2, byItself: false });
    await tool("keepClass", { classId: soon });
    expect(await asked()).toEqual([]);
    expect(await short(soon)).toBeNull();
  });
});

describe("somebody who stopped coming", () => {
  it("is said once, until staff are done with it or they come in again", async () => {
    await setting({ stoppedDays: 10 });
    try {
      const who = await member("away");
      const paused = await member("paused");
      const daysAgo = (n: number) => new Date(Date.now() - n * 24 * HOUR).toISOString();
      for (const one of [who, paused]) await plan(one.personId, daysAgo(60));
      await visit(who.personId, daysAgo(12));
      await visit(paused.personId, daysAgo(12));
      await run("person.hold.set", { personId: paused.personId, words: "Away" }, staff()).catch(
        () => undefined,
      );
      const said = async () =>
        (
          await tool<{ people: { personId: string; days: number; since: string }[] }>(
            "stoppedComing",
            {},
          )
        ).people.filter((p) => p.personId === who.personId);
      const [row] = await said();
      expect(row).toMatchObject({ days: 12, never: false });
      await tool("stoppedDone", { personId: who.personId, since: row?.since });
      await tool("stoppedDone", { personId: who.personId, since: row?.since });
      expect(await said()).toEqual([]);
      // Back once, then away again: said again.
      await visit(who.personId, daysAgo(11));
      expect(await said()).toHaveLength(1);
      await visit(who.personId, daysAgo(1));
      expect(await said()).toEqual([]);
    } finally {
      await setting({ stoppedDays: null });
    }
  });

  it("is counted from the end of time away they asked for or were given", async () => {
    await setting({ stoppedDays: 10 });
    try {
      const daysAgo = (n: number) => new Date(Date.now() - n * 24 * HOUR).toISOString();
      const [longBack, justBack, suspended, served, soon] = await Promise.all(
        ["longBack", "justBack", "suspended", "served", "soon"].map(member),
      );
      const people = [longBack, justBack, suspended, served, soon] as CustomerPrincipal[];
      for (const one of people) {
        await plan(one.personId, daysAgo(90));
        if (one !== soon) await visit(one.personId, daysAgo(60));
      }
      const paused = (who: CustomerPrincipal | undefined, until: string) =>
        rawSql.run(
          `INSERT INTO core_subscription_change (id, subscription_id, kind, state, from_plan_id,
             from_plan_title, from_amount, pause_from, pause_until, reason, requested_by,
             requested_at, updated_at, expires_at)
           SELECT ?, id, 'pause', 'applied', 'plan_day', 'Unlimited', 4500, ?, ?, 'Away',
             'customer:x', ?, ?, ? FROM core_subscription WHERE holder_person_id = ?`,
          unique("sch_"),
          daysAgo(50),
          until,
          daysAgo(50),
          daysAgo(50),
          until,
          who?.personId,
        );
      await paused(longBack, daysAgo(12));
      await paused(justBack, daysAgo(3));
      const suspend = (who: CustomerPrincipal | undefined) =>
        run<{ id: string }>(
          "warning.give",
          { personId: who?.personId, does: "suspend", bookings: "keep", message: "Told." },
          staff(),
        );
      await suspend(suspended);
      const { id } = await suspend(served);
      await run("warning.takeBack", { id }, staff());
      // Paid for already, and it has not started.
      await rawSql.run(
        "UPDATE core_subscription SET starts_at = ? WHERE holder_person_id = ?",
        daysAgo(-3),
        soon?.personId,
      );
      const { people: said } = await tool<{ people: { personId: string; days: number }[] }>(
        "stoppedComing",
        {},
      );
      const ids = new Set(people.map((p) => p.personId));
      expect(said.filter((p) => ids.has(p.personId))).toEqual([
        expect.objectContaining({ personId: longBack?.personId, days: 12 }),
      ]);
    } finally {
      await setting({ stoppedDays: null });
    }
  });
});

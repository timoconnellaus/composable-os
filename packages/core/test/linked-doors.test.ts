// Doors that open by themselves (stage 190, ADRs 2500 to 2504), on a fixture gym and the made-up
// lock company, whose doors go by their own list and clock: every reason in "may they come in" closes
// them within a minute and paying opens them again; the link down for an hour stops nobody and what
// happened arrives once, in order; a booking opens a door for its time; no AI opens one; a card's
// number and a code are in no answer and no audit row. Every clock is injected.
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { fakeDoors } from "../../gatekeeper-doors/src/fake.ts";
import { cardLabel, easyToGuess } from "../src/door/keys.ts";
import {
  type ActingUser,
  coreRegistry,
  type IntegrationRuntime,
  invoke,
  invokeByName,
  MAIN_LOCATION_ID,
  personCodeKeys,
  purgeDoorEvents,
  runDoorsDue,
} from "../src/index.ts";
import { metresBetween } from "../src/operations/doors.ts";
import { publishAgreement } from "./agreement-fixtures.ts";
import { meterDatabase, rawSql } from "./database.ts";
import { doorGym } from "./door-fixtures.ts";
import { extId, reconcile } from "./extension-helpers.ts";
import { context, createUser, db } from "./helpers.ts";
import { type Buyer, createBuyer, outside, refusal } from "./order-fixtures.ts";

const ZONE = "Australia/Sydney";
/** Wednesday 17 March 2027, 10:00 am in Sydney (UTC+11): staff are on. */
const AT_10 = "2027-03-16T23:00:00.000Z";
const HOUR = 60;
const DAY = 24 * HOUR;
const minutes = (at: string, n: number) => new Date(Date.parse(at) + n * 60_000).toISOString();
const WEEK = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
const HERE = { lat: -33.9, lng: 151.2, accuracy: 10 };

const EXT = extId("linked");
const PLAN = `${EXT}.plan`;
const MEMBERSHIP = `${EXT}.membership`;
const PASS = `${EXT}.pass`;
const HIRE = `${EXT}.hire`;
const KLASS = `${EXT}.klass`;
const BOOKING = `${EXT}.booking`;
const ROOM = `${EXT}.room`;

// biome-ignore lint/suspicious/noExplicitAny: each test reads the part of an answer it checks.
type Any = any;
const keys = personCodeKeys("test-auth-secret-for-the-doors");
const doors = fakeDoors();
/** What the connection keeps: each key's number, sealed there and nowhere else. */
const held = new Map<string, string>();
/** The newest entry the connection took of each person, as its own state keeps it. */
const revs = new Map<string, number>();
/** What a test breaks at the lock company, by method: it runs before the call, and may answer it. */
const broken: Record<string, ((input: Any) => unknown) | undefined> = {};
/** The step's own time, in milliseconds, and how much of it a look at the clock takes. */
let ticks = 0;
let lookTakes = 0;

/** The doors gatekeeper as the runner has it (its own tests: apps/runner). */
const integrations = {
  availableVendors: async () => ["doors"],
  callAsHost: async ({ method, args, purpose }: Any) => {
    if (purpose !== "doors") throw new Error("Only the host's own queue");
    const { provider } = doors;
    const [input] = args;
    const run: Record<string, () => Promise<unknown>> = {
      doors: () => provider.state(),
      keepKey: async () => held.set(input.id, input.value),
      dropKey: async () => {
        held.delete(input.id);
        await provider.dropKey(input.id);
      },
      open: () => provider.open(input.door, input.ref),
      events: () => provider.events(input.after),
      put: async () => {
        const missing: string[] = [];
        const older = input
          .filter((e: Any) => (revs.get(e.person) ?? 0) > e.rev)
          .map((e: Any) => ({ person: e.person, rev: revs.get(e.person) }));
        const taken = input.filter((e: Any) => !older.some((o: Any) => o.person === e.person));
        for (const e of taken) {
          if (e.keys.length || e.doors.length) revs.set(e.person, e.rev);
          else revs.delete(e.person);
        }
        await provider.put(
          taken.map((e: Any) => ({
            ...e,
            keys: e.keys.flatMap((k: Any) => {
              const value = held.get(k.id);
              if (!value) missing.push(k.id);
              return value ? [{ ...k, value }] : [];
            }),
          })),
        );
        return { taken: taken.length, older, missing };
      },
    };
    const answer = await broken[method]?.(input);
    const value = answer ?? (await (run[method] as () => Promise<unknown>)());
    return { value, pending: [], applied: [] };
  },
} as unknown as IntegrationRuntime;

let now = AT_10;
let admin: ActingUser;
let plan: string;
let front: string;
let studio: string;

const staff = (name: string, input: unknown, user = admin): Promise<Any> =>
  invokeByName(
    name,
    input,
    context(user, { clock: () => new Date(now), personCodes: keys, integrations }),
  );
const own = (who: Buyer, name: string, input: unknown = {}): Promise<Any> =>
  invokeByName(
    name,
    input,
    outside(who.principal, { clock: () => new Date(now), personCodes: keys, integrations }),
  );
/** The host's minute: a moment later, as after any change. */
async function minute(after = 1) {
  now = minutes(now, after);
  return runDoorsDue({
    db,
    integrations,
    clock: () => new Date(now),
    tick: () => (ticks += lookTakes),
  });
}
const settings = (input: Record<string, unknown>) => staff("door.settings.update", input);
const door = (id: string, input: Record<string, unknown>) =>
  staff("door.linked.update", { id, ...input });
const create = async (object: string, values: Record<string, unknown>) =>
  (await staff("record.create", { object, values })).id as string;

async function someone(birthDate = "1990-01-01"): Promise<Buyer> {
  const who = await createBuyer(admin, "linked");
  await staff("person.birthDate.set", { personId: who.principal.personId, birthDate });
  return who;
}
let cards = 0;
async function gives(who: Buyer, more: Record<string, unknown> = {}) {
  const number = `CARD${String(++cards).padStart(4, "0")}`;
  const given = await staff("door.key.give", {
    personId: who.principal.personId,
    number,
    charge: false,
    ...more,
  });
  return { ...given, number } as { id: string; label: string; number: string; charged: number };
}
const joins = (who: Buyer, on = plan, more: Record<string, unknown> = {}) =>
  create(MEMBERSHIP, {
    title: "Plan",
    person: who.principal.personId,
    plan: on,
    from: "2027-01-01T00:00:00.000Z",
    ...more,
  });
async function member(birthDate?: string) {
  const who = await someone(birthDate);
  const membership = await joins(who);
  const card = await gives(who);
  await minute();
  return { who, membership, card, id: who.principal.personId };
}
const events = (person: string) =>
  rawSql.all<{ what: string; how: string; reason: string | null; at: string }>(
    "SELECT what, how, reason, at FROM core_linked_door_event WHERE person_id = ? ORDER BY at",
    person,
  );
const visits = (person: string) =>
  rawSql.all<{ how: string; record_id: string | null; at: string }>(
    "SELECT how, record_id, at FROM core_visit WHERE person_id = ? ORDER BY at",
    person,
  );

beforeAll(async () => {
  admin = await createUser("admin");
  await invoke("settings.update", { timezone: ZONE, country: "AU" }, context(admin));
  await reconcile(doorGym(EXT));
  plan = await create(PLAN, { title: "All in", price: 4500 });
  await rawSql.run(
    `INSERT INTO core_integration_connection (id, title, vendor, scope, status, owner_user_id, resources, created_at, updated_at)
     VALUES ('con_doors', 'Doors', 'doors', 'org', 'active', ?, '[{"key":"site","pattern":"doors://site"}]', ?, ?)`,
    admin.id,
    AT_10,
    AT_10,
  );
}, 60_000);

const openingAllDay = () =>
  staff("openingHours.set", {
    open: [{ days: WEEK, from: "00:00", to: "00:00" }],
    staffed: [{ days: WEEK, from: "00:00", to: "00:00" }],
  });

beforeEach(async () => {
  now = AT_10;
  doors.reset();
  doors.clock = () => new Date(now);
  held.clear();
  revs.clear();
  for (const method of Object.keys(broken)) delete broken[method];
  ticks = 0;
  lookTakes = 0;
  for (const table of [
    "core_location_hours",
    "core_special_day",
    "core_linked_door_event",
    "core_linked_door",
    "core_door_link",
    "core_door_entry",
    "core_door_key",
    "core_door",
    "core_door_plan",
  ]) {
    await rawSql.run(`DELETE FROM ${table}`);
  }
  await staff("openingHours.set", {
    // 5 am to 11 pm; staff from 9 am to midday and from 4 to 7 pm.
    open: [{ days: WEEK, from: "05:00", to: "23:00" }],
    staffed: [
      { days: WEEK, from: "09:00", to: "12:00" },
      { days: WEEK, from: "16:00", to: "19:00" },
    ],
  });
  expect(await staff("door.linked.find", {})).toEqual({
    company: "Made-up doors",
    added: ["Front door", "Studio door", "Lockers"],
    waysOut: ["Back way out"],
  });
  const { doors: found } = await staff("door.linked.list", {});
  const named = (name: string) => found.find((d: Any) => d.name === name).id as string;
  front = named("Front door");
  studio = named("Studio door");
  await door(front, { live: true, exitChecked: true, position: { lat: HERE.lat, lng: HERE.lng } });
  await settings({ way: "door", byCard: true, byCode: true });
});

describe("setting doors up", () => {
  it("a door is off until someone has checked that people can always get out", async () => {
    expect(await refusal(door(studio, { live: true }))).toMatchObject({
      details: { rule: "exit_not_checked" },
    });
    await door(studio, { live: true, exitChecked: true });
    const { doors: list } = await staff("door.linked.list", {});
    expect(list.find((d: Any) => d.id === studio)).toMatchObject({
      live: true,
      opens: true,
      exitChecked: { by: admin.name },
    });
    // Asked again, the company adds nothing twice; a way out is never one of ours.
    expect((await staff("door.linked.find", {})).added).toEqual([]);
    expect(list).toHaveLength(3);
  });

  it("doors are the way in only once one is on, and going back leaves the code as it was", async () => {
    await door(front, { live: false });
    await settings({ way: "staff" });
    expect(await refusal(settings({ way: "door" }))).toMatchObject({
      details: { rule: "no_door_on" },
    });
    await staff("door.code.set", { code: "4417#" });
    await settings({ way: "code" });
    await door(front, { live: true });
    await settings({ way: "door" });
    // What a release from before this stage reads.
    expect(await rawSql.first("SELECT way FROM core_door")).toEqual({ way: "code" });
    expect(await staff("door.settings.get", {})).toMatchObject({ way: "door" });
  });

  it("a door for some says for whom", async () => {
    for (const [who, rule] of [
      ["plans", "door_nobody"],
      ["people", "door_nobody"],
      ["booked", "door_room"],
    ]) {
      expect(await refusal(door(studio, { who }))).toMatchObject({ details: { rule } });
    }
  });
});

describe("the list closes and opens within a minute", () => {
  it("someone with a plan is in while it is open, and not once it has closed", async () => {
    const { card } = await member();
    expect(doors.use("front", card.number)).toBe(true);
    expect(doors.use("studio", card.number)).toBe(false);
    now = "2027-03-17T11:59:00.000Z";
    expect(doors.use("front", card.number)).toBe(true);
    now = "2027-03-17T12:00:00.000Z";
    expect(doors.use("front", card.number)).toBe(false);
  });

  it("each reason, and what puts it right", async () => {
    const { who, membership, card, id } = await member();
    const opens = () => doors.use("front", card.number);
    expect(opens()).toBe(true);
    const closed = async (change: () => Promise<unknown>, right: () => Promise<unknown>) => {
      await change();
      await minute();
      expect(opens()).toBe(false);
      await right();
      await minute();
      expect(opens()).toBe(true);
    };

    // On hold.
    let hold: Any;
    await closed(
      async () => {
        hold = await staff("person.hold.start", {
          personId: id,
          covers: "door",
          words: "See us first.",
        });
      },
      () => staff("person.hold.end", { id: hold.id }),
    );
    // Money owed: paying opens it again.
    await closed(
      () =>
        rawSql.run(
          `INSERT INTO core_order (id, person_id, currency, total, paid, state, balance_due_at, placed_as, created_at, updated_at)
           VALUES ('ord_door_late', ?, 'AUD', 6400, 0, 'pending', ?, 'staff', ?, ?)`,
          id,
          minutes(now, -8 * DAY),
          now,
          now,
        ),
      () =>
        rawSql.run(
          "UPDATE core_order SET state = 'paid', paid = 6400, version = version + 1, updated_at = ? WHERE id = 'ord_door_late'",
          now,
        ),
    );
    // Closed for the day.
    await closed(
      () =>
        staff("openingHours.day.set", {
          date: "2027-03-17",
          name: "Floor works",
          open: { as: "closed" },
          staffed: { as: "closed" },
        }),
      () => rawSql.run("DELETE FROM core_special_day"),
    );
    // The plan is not for this location; only at set times; only for what is booked.
    for (const set of [
      { getsIn: "never" },
      { getsIn: "hours", hours: [{ days: WEEK, from: "13:00", to: "15:00" }] },
      { getsIn: "bookings" },
    ]) {
      await closed(
        () => settings({ plans: [{ object: PLAN, id: plan, ...set }] }),
        () => settings({ plans: [{ object: PLAN, id: plan, getsIn: "open" }] }),
      );
    }
    // Something to sign.
    let waiver = "";
    await closed(
      async () => {
        const made = await publishAgreement(staff, "waiver", {
          title: "Safety waiver",
          points: ["door"],
        });
        waiver = made.id;
      },
      () => staff("agreement.detach", { documentId: waiver, points: ["door"] }),
    );
    // The plan ends.
    await staff("record.update", {
      object: MEMBERSHIP,
      id: membership,
      values: { status: "ended" },
    });
    await minute();
    expect(opens()).toBe(false);
    await joins(who);
    await minute();
    expect(opens()).toBe(true);
  });

  it("someone gone from the business, and a plan taken away, open nothing", async () => {
    const a = await member();
    await staff("record.update", {
      object: MEMBERSHIP,
      id: a.membership,
      values: { status: "ended" },
    });
    await staff("record.delete", { object: MEMBERSHIP, id: a.membership });
    await minute();
    expect(doors.use("front", a.card.number)).toBe(false);
    const b = await member();
    await staff("person.delete", { id: b.id });
    await minute();
    expect(doors.use("front", b.card.number)).toBe(false);
  });

  it("a 16 year old is in at 10 am with staff on, and not at 10 pm", async () => {
    const { card } = await member("2010-06-01");
    expect(doors.use("front", card.number)).toBe(true);
    // The list was made this morning: the door knows it by itself.
    now = "2027-03-17T11:00:00.000Z";
    expect(doors.use("front", card.number)).toBe(false);
    // The next morning at 10 again, with no call from us since.
    now = minutes(AT_10, DAY);
    expect(doors.use("front", card.number)).toBe(true);
  });

  it("a debt gets old enough, a plan ends and a hold starts by the door's own clock", async () => {
    const { card, id } = await member();
    await rawSql.run(
      `INSERT INTO core_order (id, person_id, currency, total, paid, state, balance_due_at, placed_as, created_at, updated_at)
       VALUES ('ord_door_soon', ?, 'AUD', 6400, 0, 'pending', ?, 'staff', ?, ?)`,
      id,
      minutes(now, -7 * DAY + 30),
      now,
      now,
    );
    await minute();
    expect(doors.use("front", card.number)).toBe(true);
    now = minutes(now, 30);
    expect(doors.use("front", card.number)).toBe(false);

    const later = await someone();
    await joins(later, plan, { until: minutes(now, 90) });
    const other = await gives(later);
    await minute();
    expect(doors.use("front", other.number)).toBe(true);
    now = minutes(now, 90);
    expect(doors.use("front", other.number)).toBe(false);
  });

  it("what was sent covers two days at the least", async () => {
    const { card, id } = await member();
    // Every hour for a day, nothing of theirs changing.
    for (let i = 0; i < 24; i++) await minute(HOUR);
    const until = doors
      .has("front", id)
      ?.doors.flatMap((d) => d.times.map((t) => Date.parse(t.until)))
      .sort()
      .at(-1);
    expect((until ?? 0) - Date.parse(now)).toBeGreaterThan(48 * 3_600_000);
    expect(doors.use("front", card.number)).toBe(true);
  });

  it("a person costs a set number of reads, however many moments there are", async () => {
    await member();
    await member();
    const meter = meterDatabase();
    const all = async () => {
      now = minutes(now, 7 * HOUR);
      meter.reset();
      await runDoorsDue({ db: meter.db, integrations, clock: () => new Date(now) });
      return meter.statements;
    };
    const two = await all();
    await member();
    await member();
    // Some are asked as at each moment (what is owed, whose parent they are): about 60 in all.
    expect(((await all()) - two) / 2).toBeLessThan(75);
  });

  it("with nothing changed, a minute tells the doors nothing", async () => {
    await member();
    await minute(3);
    expect(await minute()).toEqual({ reached: true, heard: 0, told: 0, left: 0 });
  });
});

describe("what else keeps people out", () => {
  const opens = (card: { number: string }) => doors.use("front", card.number);

  it("a health hold: staff read it and it opens; days off end by the clock; nothing says why", async () => {
    await staff("health.settings.set", { on: true });
    try {
      const { who, id, card } = await member();
      await staff("health.hurt.start", { personId: id, wants: "words", note: "Private words" });
      await minute();
      expect(opens(card)).toBe(false);
      // Staff who may not read health answers, and the doors, hear only that it is a hold.
      expect((await events(id)).map((e) => e.reason)).not.toContain("health");
      expect((await own(who, "me.getIn")).reason).toMatchObject({
        code: "on_hold",
        step: "health",
      });
      const [check] = (await staff("health.check.list", { personId: id })).items;
      const { rev } = await staff("health.check.get", { id: check.id });
      const until = "2027-03-18";
      await staff("health.decide", { id: check.id, rev, what: "ok", goodUntil: until });
      await minute();
      expect(opens(card)).toBe(true);
      // Good until then, and held again after it, with no call from us.
      now = "2027-03-19T23:30:00.000Z";
      expect(opens(card)).toBe(false);

      now = AT_10;
      const b = await member();
      await staff("health.hurt.start", { personId: b.id, wants: "days", days: 1 });
      await minute();
      expect(opens(b.card)).toBe(false);
      now = minutes(now, DAY);
      expect(opens(b.card)).toBe(true);
      // Turned off, it holds nobody.
      const c = await member();
      await staff("health.hurt.start", { personId: c.id, wants: "words" });
      await minute();
      expect(opens(c.card)).toBe(false);
      await staff("health.settings.set", { on: false });
      await minute();
      expect(opens(c.card)).toBe(true);
    } finally {
      await staff("health.settings.set", { on: false });
    }
  });

  it("a suspension: from its day to its last, and taken back it opens at once", async () => {
    const { card, id } = await member();
    const given = await staff("warning.give", {
      personId: id,
      does: "suspend",
      note: "A fixture",
      message: "Told.",
      until: "2027-03-18",
    });
    await minute();
    expect(opens(card)).toBe(false);
    now = "2027-03-19T00:00:00.000Z";
    expect(opens(card)).toBe(true);
    now = minutes(AT_10, 5);
    await staff("warning.takeBack", { id: given.id });
    await minute();
    expect(opens(card)).toBe(true);
  });

  it("a child: once the adult who is booked with them is in, for as long as that visit", async () => {
    await settings({ aloneAge: null });
    const leo = await member("2018-06-01");
    const priya = await member();
    const kids = await create(KLASS, {
      name: "Kids",
      startsAt: minutes(now, 5),
      endsAt: minutes(now, 4 * HOUR),
      adultUnder: 13,
    });
    // Named on the booking and linked to nobody.
    await create(BOOKING, { klass: kids, person: leo.id, adult: priya.id });
    await minute();
    expect(opens(leo.card)).toBe(false);
    // She uses her own card, and the doors hear of it.
    expect(opens(priya.card)).toBe(true);
    await minute();
    await minute();
    expect(opens(leo.card)).toBe(true);
    now = minutes(now, 3 * HOUR);
    expect(opens(leo.card)).toBe(false);
  });

  it("a child under the business's age with nothing booked, and an adult's check-in taken back", async () => {
    await settings({ aloneAge: null });
    const leo = await member("2018-06-01");
    const priya = await member();
    await staff("person.link.add", { guardianId: priya.id, dependantId: leo.id });
    await minute();
    expect(opens(leo.card)).toBe(true);
    await staff("ages.updateSettings", { adultUnder: 13 });
    try {
      await minute();
      expect(opens(leo.card)).toBe(false);
      await staff("visit.checkIn", { personId: priya.id });
      await minute();
      expect(opens(leo.card)).toBe(true);
      const visit = await rawSql.first<{ id: string }>(
        "SELECT id FROM core_visit WHERE person_id = ?",
        priya.id,
      );
      await staff("visit.undo", { id: visit?.id });
      await minute();
      expect(opens(leo.card)).toBe(false);
    } finally {
      await staff("ages.updateSettings", { adultUnder: null });
    }
  });

  it("what they signed runs out at the business's midnight, and may wait for a witness", async () => {
    const doc = await publishAgreement(staff, "waiver", { title: "Waiver", points: ["door"] });
    const rules = (change: Record<string, unknown>) =>
      staff("agreement.rules.save", { documentId: doc.id, ...change });
    try {
      await rules({ lastsMonths: 1 });
      const { who, card } = await member();
      expect(opens(card)).toBe(false);
      const sign = () =>
        own(who, "me.agreements.accept", { versionId: doc.versionId, typedName: "Fixture Name" });
      await sign();
      await minute();
      expect(opens(card)).toBe(true);
      // Its last day is 17 April: in until the end of it, and not after, by the door's own clock.
      now = "2027-04-15T23:00:00.000Z";
      await minute();
      now = "2027-04-17T13:55:00.000Z";
      const midnight = "2027-04-17T14:00:00.000Z";
      await openingAllDay();
      await minute();
      expect(opens(card)).toBe(true);
      now = midnight;
      expect(opens(card)).toBe(false);

      // Signed again, now that staff witness it.
      now = "2027-04-17T23:00:00.000Z";
      await rules({ witness: true });
      const { id } = await sign();
      await minute();
      expect(opens(card)).toBe(false);
      await staff("agreement.witness", { acceptanceId: id, typedName: "Priya Nair" });
      await minute();
      expect(opens(card)).toBe(true);

      // Asked only of visitors, a member who never signed gets in.
      const b = await member();
      expect(opens(b.card)).toBe(false);
      await rules({ asks: ["visitors"] });
      await minute();
      expect(opens(b.card)).toBe(true);
    } finally {
      await staff("agreement.retire", { documentId: doc.id });
    }
  });

  it("a pause they asked for starts on its minute, before the payment provider says so", async () => {
    const { who, card, id, membership } = await member();
    const subscription = `sub_pause_${id}`;
    await rawSql.run(
      `INSERT INTO core_subscription (id, payer_person_id, holder_person_id, email, placed_as,
         plan_object, plan_id, plan_title, amount, currency, interval, state, provider, provider_ref,
         cancel_at_period_end, observed_at, created_at, updated_at, version)
       VALUES (?, ?, ?, 'p@example.com', 'customer', ?, ?, 'All in', 4500, 'AUD', 'month', 'active',
         'fake', ?, false, ?, ?, ?, 0)`,
      subscription,
      id,
      id,
      PLAN,
      plan,
      `ref_${id}`,
      now,
      now,
      now,
    );
    await rawSql.run(
      "INSERT INTO core_subscription_grant (subscription_id, object_type, record_id, created_at) VALUES (?, ?, ?, ?)",
      subscription,
      MEMBERSHIP,
      membership,
      now,
    );
    await rawSql.run(
      `INSERT INTO core_subscription_change (id, subscription_id, kind, state, from_plan_id,
         from_plan_title, from_amount, pause_from, pause_until, expires_at, reason, requested_by,
         requested_at, updated_at)
       VALUES (?, ?, 'pause', 'requested', ?, 'All in', 4500, ?, ?, ?, 'Away', 'customer:x', ?, ?)`,
      `sch_${id}`,
      subscription,
      plan,
      minutes(now, 60),
      minutes(now, DAY),
      minutes(now, DAY + 60),
      now,
      now,
    );
    await minute();
    expect(opens(card)).toBe(true);
    now = minutes(now, 60);
    expect(opens(card)).toBe(false);
    expect((await own(who, "me.getIn")).reason).toMatchObject({ code: "paused" });
    // Taken back before the provider had it.
    await rawSql.run(
      "UPDATE core_subscription_change SET state = 'withdrawn', updated_at = ? WHERE id = ?",
      now,
      `sch_${id}`,
    );
    await minute();
    expect(opens(card)).toBe(true);
  });

  it("a pass whose days begin at the first visit begins at the door, by card and from the app", async () => {
    const type = await create(`${EXT}.passtype`, { title: "One day", price: 2500, uses: 10 });
    await settings({ plans: [{ object: `${EXT}.passtype`, id: type, getsIn: "open" }] });
    const begins = async () => {
      const who = await someone();
      const id = who.principal.personId;
      const pass = await create(PASS, {
        title: "One day",
        person: id,
        plan: type,
        uses: 10,
        starts: "visit",
        days: 1,
      });
      const until = async () =>
        (await staff("record.get", { object: PASS, id: pass })).values.until;
      return { who, id, until, card: await gives(who) };
    };
    const a = await begins();
    await minute();
    expect(await a.until()).toBeFalsy();
    // Twice within a minute: it begins once.
    expect(opens(a.card)).toBe(true);
    now = minutes(now, 0.5);
    expect(opens(a.card)).toBe(true);
    await minute();
    expect(await a.until()).toBe("2027-03-17T12:59:59.999Z");
    expect(await visits(a.id)).toHaveLength(1);

    const b = await begins();
    expect(await own(b.who, "me.door.open", { door: front, at: HERE })).toMatchObject({
      result: "open",
    });
    expect(await b.until()).toBe("2027-03-17T12:59:59.999Z");
  });
});

describe("who a door is for", () => {
  it("one plan and not another", async () => {
    const other = await create(PLAN, { title: "Lockers too", price: 5500 });
    await door(studio, {
      live: true,
      exitChecked: true,
      who: "plans",
      named: [{ object: PLAN, id: other }],
    });
    const a = await member();
    const b = await someone();
    await joins(b, other);
    const card = await gives(b);
    await minute();
    expect([doors.use("studio", a.card.number), doors.use("studio", card.number)]).toEqual([
      false,
      true,
    ]);
    expect(doors.use("front", card.number)).toBe(true);
  });

  it("people staff add, with no plan; a hold and the hours still stop them", async () => {
    const a = await someone();
    await door(studio, {
      live: true,
      exitChecked: true,
      who: "people",
      named: [{ object: "person", id: a.principal.personId }],
    });
    const card = await gives(a);
    await minute();
    expect(doors.use("studio", card.number)).toBe(true);
    expect(doors.use("front", card.number)).toBe(false);
    await staff("person.hold.start", {
      personId: a.principal.personId,
      covers: "door",
      words: "See us first.",
    });
    await minute();
    expect(doors.use("studio", card.number)).toBe(false);
  });

  it("someone booked from 5 to 6 is in the room from 4:45 and not at 6:01", async () => {
    const room = await create(ROOM, { name: "Studio" });
    await door(studio, {
      live: true,
      exitChecked: true,
      who: "booked",
      room: { object: ROOM, id: room },
    });
    const who = await someone();
    const card = await gives(who);
    const five = "2027-03-17T06:00:00.000Z";
    const hire = await create(HIRE, {
      name: "Hire",
      person: who.principal.personId,
      room,
      startsAt: five,
      endsAt: minutes(five, 60),
    });
    // Somebody with a plan and no booking: the front door, not the room.
    const { card: other } = await member();
    const tries = (minute: number) => {
      now = minutes(five, minute);
      return ["studio", "front"].map((d) => doors.use(d, card.number));
    };
    expect(tries(-16)).toEqual([false, false]);
    expect(tries(-15)).toEqual([true, true]);
    expect(doors.use("studio", other.number)).toBe(false);
    expect(tries(59)).toEqual([true, true]);
    expect(tries(61)).toEqual([false, false]);
    // The entry is a visit, for that booking.
    await minute();
    expect(await visits(who.principal.personId)).toMatchObject([{ how: "door", record_id: hire }]);
  });

  it("a room with money to pay opens once it is paid; one cancelled does not open", async () => {
    const room = await create(ROOM, { name: "Studio" });
    await door(studio, {
      live: true,
      exitChecked: true,
      who: "booked",
      room: { object: ROOM, id: room },
    });
    const who = await someone();
    const card = await gives(who);
    const hire = await create(HIRE, {
      name: "Hire",
      person: who.principal.personId,
      room,
      startsAt: now,
      endsAt: minutes(now, 60),
      amount: 3000,
    });
    await minute();
    expect(doors.use("studio", card.number)).toBe(false);
    await staff("record.update", { object: HIRE, id: hire, values: { paidAt: now } });
    await minute();
    expect(doors.use("studio", card.number)).toBe(true);
    await staff("record.update", { object: HIRE, id: hire, values: { state: "cancelled" } });
    await minute();
    expect(doors.use("studio", card.number)).toBe(false);
  });

  it("a class moved to another time moves the door with it", async () => {
    await settings({ plans: [{ object: PLAN, id: plan, getsIn: "bookings" }] });
    const { who, card } = await member();
    const klass = await create(KLASS, {
      name: "Boxing",
      startsAt: minutes(now, 60),
      endsAt: minutes(now, 120),
    });
    await create(BOOKING, { name: "B", klass, person: who.principal.personId });
    await minute();
    expect(doors.use("front", card.number)).toBe(false);
    await staff("record.update", {
      object: KLASS,
      id: klass,
      values: { startsAt: minutes(now, 10), endsAt: minutes(now, 70) },
    });
    await minute();
    expect(doors.use("front", card.number)).toBe(true);
  });

  it("a class's check-in closing shuts it to who is late, and not to who came in time", async () => {
    await settings({ plans: [{ object: PLAN, id: plan, getsIn: "bookings" }] });
    const [late, early] = [await member(), await member()];
    const klass = await create(KLASS, {
      name: "Boxing",
      startsAt: minutes(now, 10),
      endsAt: minutes(now, 70),
      closesAfter: 5,
    });
    const starts = minutes(now, 10);
    for (const { id } of [late, early]) {
      await create(BOOKING, { name: "B", klass, person: id });
    }
    await minute();
    expect(doors.use("front", early.card.number)).toBe(true);
    await minute();
    // The door's own clock closes it, whether or not the host is heard from again.
    now = minutes(starts, 5);
    expect(doors.use("front", late.card.number)).toBe(false);
    expect((await own(late.who, "me.getIn")).reason).not.toBeNull();
    // Out to the car and back: they came in time.
    expect(doors.use("front", early.card.number)).toBe(true);
    // The time changed, and everybody booked is told to the doors again.
    const closesAfter = (value: number | null) =>
      staff("record.update", { object: KLASS, id: klass, values: { closesAfter: value } });
    await closesAfter(20);
    await minute();
    expect(doors.use("front", late.card.number)).toBe(true);
  });
});

describe("a door that can't be reached", () => {
  it("lets people in for the hour it is down, and what happened arrives once, in order", async () => {
    const a = await member();
    const b = await member();
    doors.link(false);
    await minute();
    const { doors: list } = await staff("door.linked.list", {});
    expect(list.find((d: Any) => d.id === front).unreachedSince).toBe(now);
    const tries: string[] = [];
    for (const { card } of [a, b]) {
      now = minutes(now, 20);
      tries.push(now);
      expect(doors.use("front", card.number)).toBe(true);
    }
    now = minutes(now, 5);
    expect(doors.use("front", "NOBODYS")).toBe(false);
    // Admins hear of it once, after a quarter of an hour.
    await minute();
    await minute();
    const told = await rawSql.all(
      "SELECT title FROM core_notifications WHERE title = 'Front door can''t be reached'",
    );
    expect(new Set(told.map((t: Any) => t.title)).size).toBe(1);
    expect(await events(a.id)).toEqual([]);
    now = minutes(now, 15);
    doors.link(true);
    expect(await minute()).toMatchObject({ reached: true, heard: 3 });
    expect((await minute()).heard).toBe(0);
    const { items } = await staff("door.linked.events", { door: front });
    expect(items.map((e: Any) => [e.what, e.person?.id ?? null, e.at]).reverse()).toEqual([
      ["opened", a.id, tries[0]],
      ["opened", b.id, tries[1]],
      ["refused", null, minutes(tries[1] as string, 5)],
    ]);
    expect(await visits(a.id)).toMatchObject([{ how: "door", at: tries[0] }]);
    const back = await staff("door.linked.list", {});
    expect(back.doors.find((d: Any) => d.id === front).unreachedSince).toBeNull();
  });

  it("someone stopped meanwhile keeps getting in until it hears, and is known to have tried", async () => {
    const { card, id } = await member();
    doors.link(false);
    await staff("person.hold.start", { personId: id, covers: "door", words: "See us first." });
    await minute();
    expect(doors.use("front", card.number)).toBe(true);
    doors.link(true);
    await minute();
    expect(doors.use("front", card.number)).toBe(false);
    await minute();
    expect((await events(id)).at(-1)).toMatchObject({ what: "refused", reason: "on_hold" });
    expect(await staff("door.log", { personId: id, what: "stopped" })).toMatchObject({
      items: [{ reason: "On hold" }],
    });
  });

  it("the lock company itself down: nothing is lost, and people can always get out", async () => {
    const { card } = await member();
    doors.down(true);
    const late = await someone();
    await joins(late);
    // Their number is kept here, and told to the doors once they answer.
    const card2 = await gives(late);
    expect(await minute()).toMatchObject({ reached: false });
    expect(doors.use("front", card.number)).toBe(true);
    expect(doors.leave("front")).toBe(true);
    doors.down(false);
    expect(await minute()).toMatchObject({ reached: true, heard: 1 });
    expect(doors.use("front", card2.number)).toBe(true);
  });

  it("a list started again at the lock company is sent whole", async () => {
    const { card } = await member();
    doors.reset();
    doors.clock = () => new Date(now);
    expect(doors.use("front", card.number)).toBe(false);
    await minute();
    expect(doors.use("front", card.number)).toBe(true);
  });
});

describe("one fault holds nobody else up", () => {
  /** Someone is put on hold, and the next minute is the one they stop getting in. */
  async function stopped({ id, card }: { id: string; card: { number: string } }) {
    await staff("person.hold.start", { personId: id, covers: "door", words: "See us first." });
    const result = await minute();
    expect(doors.use("front", card.number)).toBe(false);
    return result;
  }
  const failedAt = (id: string) =>
    rawSql.first<{ failed_at: string | null }>(
      "SELECT failed_at FROM core_door_entry WHERE person_id = ?",
      id,
    );
  const notices = (title: string) =>
    rawSql.all("SELECT id FROM core_notifications WHERE title LIKE ?", `${title}%`);

  it("twenty cards and a code, and two people's cards after a merge, are all told", async () => {
    const [a, b, other] = [await member(), await member(), await member()];
    const last = [];
    for (const { who } of [a, b]) {
      let card: Any;
      for (let i = 1; i < 20; i++) card = await gives(who);
      last.push(card);
      expect(await refusal(gives(who))).toMatchObject({ details: { rule: "too_many_cards" } });
      await own(who, "me.door.code");
    }
    await stopped(other);
    expect(doors.has("front", a.id)?.keys).toHaveLength(21);
    await staff("customer.disable", { id: b.who.principal.customerId });
    await staff("person.merge", { survivorId: a.id, mergedId: b.id });
    await minute();
    expect(doors.has("front", a.id)?.keys).toHaveLength(41);
    for (const card of last) expect(doors.use("front", card.number)).toBe(true);
  });

  it("one person the gatekeeper refuses waits behind the others, and admins hear of it once", async () => {
    const [bad, other] = [await member(), await member()];
    broken.put = (input) => {
      if (input.some((e: Any) => e.person === bad.id)) throw new Error("Not a list of keys");
    };
    await gives(bad.who);
    expect(await stopped(other)).toMatchObject({ reached: true, told: 1, left: 1 });
    expect((await failedAt(bad.id))?.failed_at).not.toBeNull();
    expect(await notices("The doors can't be told about")).toHaveLength(0);
    await minute(16);
    await minute();
    expect(await notices("The doors can't be told about")).toHaveLength(1);
    broken.put = undefined;
    expect(await minute()).toMatchObject({ left: 0 });
    expect((await failedAt(bad.id))?.failed_at).toBeNull();
    expect(doors.has("front", bad.id)?.keys).toHaveLength(2);
  });

  it("the company going quiet half way is nobody's own failure", async () => {
    const some = await member();
    await gives(some.who);
    broken.put = () => doors.down(true);
    expect(await minute()).toMatchObject({ reached: false, told: 0 });
    expect((await failedAt(some.id))?.failed_at).toBeNull();
    broken.put = undefined;
    doors.down(false);
    expect(await minute()).toMatchObject({ reached: true, told: 1, left: 0 });
  });

  it("a key that can't be dropped is tried again, and holds up only its person", async () => {
    const [bad, other] = [await member(), await member()];
    broken.dropKey = (input) => {
      if (input.id === bad.card.id) throw new Error("Try later");
    };
    await staff("door.key.stop", { id: bad.card.id, why: "lost" });
    await stopped(other);
    // The doors take the card no more all the same: they were told of its person first.
    expect(doors.use("front", bad.card.number)).toBe(false);
    expect(held.has(bad.card.id)).toBe(true);
    broken.dropKey = undefined;
    await minute();
    expect(held.has(bad.card.id)).toBe(false);
  });

  it("what happened can't be read, or is not as an event is: the doors are told all the same", async () => {
    const [a, b, c] = [await member(), await member(), await member()];
    broken.events = () => {
      throw new Error("Not a place in the list");
    };
    doors.use("front", c.card.number);
    expect(await stopped(a)).toMatchObject({ reached: true, heard: 0 });
    const good = {
      door: "front",
      at: now,
      what: "opened",
      person: c.id,
      key: c.card.id,
      ref: null,
    };
    broken.events = ({ after }) =>
      after === "a=/+"
        ? { events: [], after }
        : {
            events: [
              { ...good, id: "x".repeat(201), people: 1 },
              { ...good, id: "when", at: "yesterday", people: 1 },
              { ...good, id: "good", people: -1 },
            ],
            after: "a=/+",
          };
    expect(await stopped(b)).toMatchObject({ reached: true, heard: 1 });
    expect(await events(c.id)).toMatchObject([{ what: "opened", how: "card" }]);
    expect(await rawSql.first("SELECT events_after FROM core_door_link")).toEqual({
      events_after: "a=/+",
    });
  });

  it("after an outage, hearing of it all leaves time to stop people, and each entry is taken once", async () => {
    const [busy, other] = [await member(), await member()];
    for (let i = 0; i < 130; i++) doors.use("studio", busy.card.number);
    // Every look at the clock finds it three seconds later: ten are soon gone.
    lookTakes = 3_000;
    expect(await stopped(other)).toMatchObject({ reached: true, heard: 40, told: 1 });
    lookTakes = 0;
    await minute();
    expect((await events(busy.id)).filter((e) => e.what === "refused")).toHaveLength(130);
  });

  it("past its time, the step still tells of whoever something of their own changed for", async () => {
    const [a, b] = [await member(), await member()];
    // Nothing of their own changed lately.
    await minute(5);
    await minute(5);
    await rawSql.run("UPDATE core_door_entry SET due_at = ? WHERE person_id = ?", now, b.id);
    broken.doors = () => {
      ticks += 45_000;
    };
    expect(await stopped(a)).toMatchObject({ told: 1, left: 1 });
  });

  it("an entry the connection has a newer one of is sent again, and not kept as told", async () => {
    const some = await member();
    // As after a database put back: the connection counts further.
    revs.set(some.id, 900);
    await stopped(some);
    expect(revs.get(some.id)).toBeGreaterThan(900);
  });

  it("a key with no number is marked, and given out again", async () => {
    const { who, id, card } = await member();
    const { code } = await own(who, "me.door.code");
    held.clear();
    doors.reset();
    doors.clock = () => new Date(now);
    await minute();
    const list = async () => (await staff("door.key.list", { personId: id })).items;
    expect((await list()).map((k: Any) => k.missing)).toEqual([true, true]);
    expect(await notices("Some cards or codes")).toHaveLength(1);
    // A code is made again as its person asks for it; a card is stopped and given again.
    const again = await own(who, "me.door.code");
    expect(again.code).not.toBe(code);
    const next = await gives(who, { number: card.number, stops: [] }).catch((e) => e);
    expect(next.details).toMatchObject({ rule: "card_taken" });
    await staff("door.key.stop", { id: card.id, why: "stopped" });
    await gives(who, { number: card.number });
    await minute();
    expect(doors.use("front", card.number)).toBe(true);
    expect(doors.use("front", again.code)).toBe(true);
    expect((await list()).filter((k: Any) => k.missing)).toEqual([]);
  });

  it("a door the company calls a way out later is sent nobody, and can't be turned on", async () => {
    const { card } = await member();
    expect(doors.use("front", card.number)).toBe(true);
    broken.doors = async () => {
      const state = await doors.provider.state();
      return { ...state, doors: state.doors.map((d) => ({ ...d, out: true })) };
    };
    await minute();
    expect(doors.use("front", card.number)).toBe(false);
    expect(await refusal(door(studio, { live: true, exitChecked: true }))).toMatchObject({
      details: { rule: "way_out" },
    });
  });
});

describe("cards, fobs and codes", () => {
  it("a short number is never shown whole", () => {
    expect(["1234", "12345", "123456", "12345678"].map(cardLabel)).toEqual([
      "34",
      "45",
      "456",
      "5678",
    ]);
  });

  it("a lost card stops at once, a new one can stop the old, and one number is one person's", async () => {
    const { who, card, id } = await member();
    const second = await gives(who);
    await minute();
    expect(doors.use("front", card.number)).toBe(true);
    expect(await staff("door.key.stop", { id: card.id, why: "lost" })).toEqual({ reached: true });
    // With no minute gone by.
    expect(doors.use("front", card.number)).toBe(false);
    expect(doors.use("front", second.number)).toBe(true);
    expect((await own(who, "me.getIn")).stopped).toMatchObject([{ label: card.label }]);
    const third = await gives(who, { stops: [second.id] });
    await minute();
    expect(doors.use("front", second.number)).toBe(false);
    expect(doors.use("front", third.number)).toBe(true);
    const other = await someone();
    expect(
      await refusal(
        staff("door.key.give", { personId: other.principal.personId, number: third.number }),
      ),
    ).toMatchObject({ details: { rule: "card_taken" } });
    const { items } = await staff("door.key.list", { personId: id });
    expect(items.map((k: Any) => k.stoppedWhy)).toEqual([null, "replaced", "lost"]);
    expect([...held.keys()]).toEqual([third.id]);
  });

  it("someone whose home has no doors is given a card and a code for where there are", async () => {
    const { id: other } = await staff("location.create", { name: "Second place", timezone: ZONE });
    const who = await someone();
    await joins(who);
    await staff("person.location.set", { personId: who.principal.personId, location: other });
    expect(await staff("door.key.list", { personId: who.principal.personId })).toMatchObject({
      cards: true,
      codes: true,
    });
    const card = await gives(who);
    expect((await own(who, "me.door.code")).code).toMatch(/^\d{6}$/);
    await minute();
    expect(doors.use("front", card.number)).toBe(true);
  });

  it("the first is free and the next $25 on their next payment, unless staff leave it off", async () => {
    await rawSql.run(
      "INSERT INTO core_settings (key, value, updated_at) VALUES ('order_currency', '\"AUD\"', ?) ON CONFLICT DO NOTHING",
      now,
    );
    const who = await someone();
    const personId = who.principal.personId;
    const price = async () => (await staff("door.key.list", { personId })).price?.amount;
    expect(await price()).toBe(0);
    expect((await gives(who, { charge: true })).charged).toBe(0);
    expect(await price()).toBe(2500);
    expect((await gives(who, { charge: true })).charged).toBe(2500);
    expect((await gives(who)).charged).toBe(0);
    expect(
      await rawSql.all("SELECT amount FROM core_pending_charge WHERE person_id = ?", personId),
    ).toEqual([{ amount: 2500 }]);
  });

  it("a code of their own: six figures, only theirs to read, and a new one stops the old", async () => {
    const who = await someone();
    await joins(who);
    const first = await own(who, "me.door.code");
    expect(first).toMatchObject({ code: expect.stringMatching(/^\d{6}$/), fresh: true });
    await minute();
    expect(doors.use("front", first.code)).toBe(true);
    expect(await own(who, "me.door.code")).toMatchObject({ code: first.code });
    const next = await own(who, "me.door.code", { another: true });
    expect(next.code).not.toBe(first.code);
    await minute();
    expect([doors.use("front", first.code), doors.use("front", next.code)]).toEqual([false, true]);
    // Off again, a code opens nothing; a card still does.
    const card = await gives(who);
    await settings({ byCode: false });
    await minute();
    expect([doors.use("front", next.code), doors.use("front", card.number)]).toEqual([false, true]);
    // Somebody with no plan has none.
    expect(await refusal(own(await someone(), "me.door.code"))).toMatchObject({
      details: { rule: "codes_off" },
    });
    await settings({ byCode: true });
    expect(await own(await someone(), "me.door.code")).toMatchObject({
      code: null,
      reason: { code: "no_plan" },
    });
  });

  it("no code is one of the first anybody would try", () => {
    for (const code of ["111111", "123456", "987654", "121212", "123123", "010190", "778877"]) {
      expect(easyToGuess(code)).toBe(true);
    }
    expect(easyToGuess("604829")).toBe(false);
  });

  it("no number and no code is in an audit row, a table or another answer", async () => {
    const { who, card, id } = await member();
    const { code } = await own(who, "me.door.code");
    await minute();
    doors.use("front", card.number);
    await minute();
    const rows = await rawSql.all(
      "SELECT CAST(input AS text) AS input, CAST(result AS text) AS result FROM core_audit",
    );
    const seen = JSON.stringify([
      rows,
      await rawSql.all("SELECT * FROM core_audit_changes"),
      await rawSql.all("SELECT * FROM core_door_key"),
      await rawSql.all("SELECT * FROM core_door_entry"),
      await staff("door.key.list", { personId: id }),
      await staff("door.linked.events", {}),
      await staff("door.linked.list", {}),
      await own(who, "me.getIn"),
    ]);
    expect(seen).not.toContain(card.number);
    expect(seen).not.toContain(code);
  });
});

describe("opening a door", () => {
  it("from the app at the door: a visit, once; further away, move closer", async () => {
    const { who, id } = await member();
    const says = await own(who, "me.getIn");
    expect(says).toMatchObject({
      way: "door",
      button: true,
      comeIn: true,
      ownCode: true,
      doors: [{ id: front, name: "Front door" }],
    });
    const far = { ...HERE, lat: HERE.lat + 0.01 };
    expect(await own(who, "me.door.open", { door: front, at: far })).toEqual({
      result: "far",
      reason: null,
    });
    // A phone that says it is unsure by a kilometre is not let in from one.
    expect(
      await own(who, "me.door.open", { door: front, at: { ...far, accuracy: 5000 } }),
    ).toMatchObject({ result: "far" });
    expect(await own(who, "me.door.open", { door: front, at: HERE })).toMatchObject({
      result: "open",
    });
    expect(doors.light("front")).toBe("green");
    await minute();
    expect(await events(id)).toMatchObject([{ what: "opened", how: "app" }]);
    expect(await visits(id)).toMatchObject([{ how: "door" }]);
    // Where the phone was is nowhere.
    const audit = await rawSql.all(
      "SELECT CAST(input AS text) AS input FROM core_audit WHERE operation = 'me.door.open'",
    );
    expect(JSON.stringify(audit)).not.toContain(String(HERE.lng));
  });

  it("someone who may not come in is told why, whatever a phone says of where it is", async () => {
    const { who, id } = await member();
    await staff("person.hold.start", { personId: id, covers: "door", words: "See us first." });
    expect(await own(who, "me.door.open", { door: front, at: HERE })).toMatchObject({
      result: "no",
      reason: { code: "on_hold", words: expect.stringContaining("See us first.") },
    });
    expect(doors.light("front")).toBe("none");
    // Pressed again and again, it is one line for staff.
    await own(who, "me.door.open", { door: front, at: HERE });
    expect(await events(id)).toHaveLength(1);
    expect(await own(who, "me.getIn")).toMatchObject({ comeIn: false, doors: [] });
    // Another business's idea of a door, one that is off, one with no position.
    expect(await refusal(own(who, "me.door.open", { door: studio, at: HERE }))).toMatchObject({
      details: { rule: "door_off" },
    });
    await door(front, { position: null });
    expect(await refusal(own(who, "me.door.open", { door: front, at: HERE }))).toMatchObject({
      details: { rule: "door_not_app" },
    });
  });

  it("staff open one from their phone, on record with their name and no visit", async () => {
    await staff("door.open", { id: front });
    await minute();
    const { items } = await staff("door.linked.events", {});
    expect(items).toMatchObject([{ what: "opened", how: "staff", by: admin.name, person: null }]);
    doors.link(false, "front");
    expect(await refusal(staff("door.open", { id: front }))).toMatchObject({
      details: { rule: "door_not_reached" },
    });
  });

  it("no AI, automation, extension or connected app opens a door, gives a key or turns one on", async () => {
    const names = [
      "door.open",
      "door.linked.find",
      "door.linked.update",
      "door.linked.looked",
      "door.key.give",
      "door.key.stop",
      "me.door.open",
      "me.door.code",
    ];
    for (const name of names) {
      const op = coreRegistry.get(name);
      expect(op?.mcp?.expose, name).toBe(false);
      if (!name.startsWith("me.")) expect(op?.actors, name).toEqual(["human"]);
    }
    for (const actor of ["assistant", "mcp", "automation", "extension"] as const) {
      await expect(
        invokeByName(
          "door.open",
          { id: front },
          context(admin, { actor, clock: () => new Date(now), integrations } as never),
        ),
        actor,
      ).rejects.toThrow();
    }
    // The host's own step is nobody else's.
    await expect(
      invokeByName(
        "door.list.work",
        { people: [] },
        context(admin, { actor: "automation" } as never),
      ),
    ).rejects.toThrow();
    // An AI drafts how people get in, and never the doors.
    expect(
      await refusal(
        invokeByName(
          "door.settings.update",
          { byCode: false },
          context(admin, { actor: "assistant", clock: () => new Date(now) } as never),
        ),
      ),
    ).toBeTruthy();
    expect(doors.light("front")).toBe("none");
  });

  it("two people for one entry are for staff to look at, and nobody is warned", async () => {
    const { card, id } = await member();
    doors.use("front", card.number, { people: 2 });
    await minute();
    const several = () => staff("door.linked.events", { several: true });
    const { items } = await several();
    expect(items).toMatchObject([{ people: 2, person: { id }, door: { name: "Front door" } }]);
    // On Today, with the time, until someone has looked.
    const today = async () =>
      (await staff("today.get", {})).items.find((i: Any) => i.key === "host.doorEntries");
    expect(await today()).toMatchObject({ value: 1, state: "attention" });
    expect((await staff("today.rows", { key: "host.doorEntries" })).items).toMatchObject([
      { detail: expect.stringMatching(/^Front door, .*10:01/), record: { object: "person", id } },
    ]);
    await staff("door.linked.looked", { id: items[0].id });
    expect((await several()).items).toEqual([]);
    expect(await today()).toBeUndefined();
    expect(await rawSql.all("SELECT id FROM core_person_stop WHERE person_id = ?", id)).toEqual([]);
  });
});

describe("people merged and erased", () => {
  it("a merge keeps the cards and one code; an erase takes them off the doors", async () => {
    const a = await member();
    const b = await member();
    await staff("customer.disable", { id: b.who.principal.customerId });
    await staff("person.merge", { survivorId: a.id, mergedId: b.id });
    await minute();
    expect(doors.use("front", b.card.number)).toBe(true);
    expect(doors.has("front", b.id)).toBeNull();
    expect(held.size).toBe(2);
    await staff("person.erase", { id: a.id });
    await minute();
    expect([a, b].map(({ card }) => doors.use("front", card.number))).toEqual([false, false]);
    expect(held.size).toBe(0);
    expect(await rawSql.all("SELECT person_id FROM core_door_entry")).toEqual([]);
  });

  it("what happened is kept 90 days", async () => {
    const { card, id } = await member();
    doors.use("front", card.number);
    await minute();
    await purgeDoorEvents(db.query, minutes(now, 89 * DAY));
    expect(await events(id)).toHaveLength(1);
    await purgeDoorEvents(db.query, minutes(now, 91 * DAY));
    expect(await events(id)).toEqual([]);
  });
});

it("metres on the ground", () => {
  expect(metresBetween({ lat: 0, lng: 0 }, { lat: 0, lng: 0.001 })).toBeCloseTo(111.2, 0);
  expect(MAIN_LOCATION_ID).toBeTruthy();
});

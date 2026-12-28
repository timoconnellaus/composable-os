// Stage 167 (ADR 2271) beside the rules that came after it, on the shipped packs in the real host and
// sandbox: an adult who needs a place with a child is asked everything their own booking would be
// (what the class needs, a hold, their gear), however the two are booked; and a late cancel of the
// two is one late cancel, with one fee. The adult's place itself is in bookings-adults.test.ts.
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
import { beforeAll, describe, expect, it } from "vitest";
import { integrationRuntime } from "../src/integrations/runtime.ts";
import { setPreset } from "./automation-fixture.ts";
import { rawSql } from "./database.ts";
import { createAdmin, db, newCustomer, run, unique } from "./helpers.ts";
import { hostWith } from "./pack-files.ts";

const packs = hostWith("bookings", "memberships", "programs", "levels", "shop");
const integrations = integrationRuntime(env);
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const BOOKING = "bookings.booking";

let admin: ActingUser;
const staff = (): InvocationContext => ({
  actor: "human",
  user: admin,
  origin: { surface: "ui" },
  db,
  integrations,
  extensionHost: packs,
});
const as = (principal: CustomerPrincipal): OutsideInvocationContext => ({
  principal,
  db,
  integrations,
  extensionHost: packs,
});
const create = async (object: string, values: Record<string, unknown>) =>
  (await run<{ id: string }>("record.create", { object, values }, staff())).id;
const settings = (values: Record<string, unknown>) =>
  run("extensionSettings.update", { extension: "bookings", values }, staff());

interface Out {
  result: string;
  bookingId?: string;
  reason?: string;
  message?: string;
  adult?: { personId: string | null };
  adultToo?: boolean;
  fee?: number | null;
  total?: number;
  repeatId?: string;
}
interface Booked {
  id: string;
  person: string;
  state: string;
  adult: string | null;
  withChild: boolean | null;
  gearDue: number | null;
  gear: { items?: { item: string; way: string }[] } | null;
  missOutcome: string | null;
  missFee: number | null;
}
const bookingsOn = async (classId: string) =>
  (
    await run<{ items: { id: string; values: Record<string, unknown> }[] }>(
      "record.list",
      { object: BOOKING, filter: { field: "class", op: "eq", value: classId }, limit: 50 },
      staff(),
    )
  ).items.map(({ id, values }) => ({ id, ...values }) as unknown as Booked);
const of = async (classId: string, who: string) =>
  (await bookingsOn(classId)).find((b) => b.person === who);

const bornFor = (years: number) => {
  const at = new Date();
  at.setUTCFullYear(at.getUTCFullYear() - years);
  return at.toISOString().slice(0, 10);
};
let anyPass: string;
const give = (personId: string) =>
  run(
    "x.memberships.givePass",
    { personId, passTypeId: anyPass, reason: "Integration test" },
    staff(),
  );
async function parentOf(name: string, children: readonly string[], pass = true) {
  const { principal } = await newCustomer(staff(), name.toLowerCase(), { domain: "asked.test" });
  await run("person.update", { id: principal.personId, givenName: name }, staff());
  await run(
    "person.birthDate.set",
    { personId: principal.personId, birthDate: bornFor(40) },
    staff(),
  );
  if (pass) await give(principal.personId);
  for (const child of children) {
    await run("person.link.add", { guardianId: principal.personId, dependantId: child }, staff());
  }
  return principal;
}
async function childOf9(givenName: string): Promise<string> {
  const { id } = await run<{ id: string }>(
    "person.create",
    { givenName, displayName: `${givenName} ${unique("Nair")}` },
    staff(),
  );
  await run("person.birthDate.set", { personId: id, birthDate: bornFor(9) }, staff());
  await give(id);
  return id;
}
async function family(pass = true) {
  const leo = await childOf9("Leo");
  return { leo, priya: await parentOf("Priya", [leo], pass) };
}

/** A class type under 13s need an adult with a place of their own for. */
const typeOf = (more: Record<string, unknown> = {}) =>
  create("bookings.classtype", {
    name: unique("Kids "),
    opensDays: 60,
    adultUnder: 13,
    adultPlace: "place",
    dropInPrice: 20,
    ...more,
  });
async function klass(classType: string, inHours = 26, places = 10): Promise<string> {
  const startsAt = Date.now() + inHours * HOUR;
  return create("bookings.class", {
    classType,
    startsAt: new Date(startsAt).toISOString(),
    endsAt: new Date(startsAt + HOUR).toISOString(),
    timezone: "UTC",
    places,
  });
}
/** Leo's booking by Priya, who comes with him. */
const both = (
  priya: CustomerPrincipal,
  leo: string,
  classId: string,
  more: { gear?: unknown; adultGear?: unknown } = {},
  tool = "x.bookings.book",
) =>
  run<Out>(
    tool,
    {
      classId,
      forPersonId: leo,
      adult: {
        personId: priya.personId,
        ...(more.adultGear ? { gear: more.adultGear } : {}),
      },
      ...(more.gear ? { gear: more.gear } : {}),
    },
    as(priya),
  );
const atDesk = (priya: CustomerPrincipal, leo: string, classId: string) =>
  run<Out>(
    "x.bookings.bookFor",
    { classId, personId: leo, paidAtDesk: true, adult: { personId: priya.personId } },
    staff(),
  );

beforeAll(async () => {
  admin = await createAdmin();
  await setPreset("balanced");
  await refreshSchemaRegistry(db.query);
  for (const id of ["bookings", "memberships", "levels", "shop"]) {
    await run("extension.install", { id, shipped: true }, staff());
  }
  await refreshSchemaRegistry(db.query);
  await run("settings.update", { timezone: "UTC", baseCurrency: "AUD" }, staff());
  await run(
    "order.settings.update",
    { currency: "AUD", returnOrigins: ["https://gym.test"] },
    staff(),
  );
  await run("integration.setVendor", { vendor: "payments", enabled: true }, staff());
  const payments = await run<{ connection: { id: string } }>(
    "connection.create",
    { vendor: "payments", scope: "org" },
    staff(),
  );
  await run(
    "connection.bindResource",
    { id: payments.connection.id, url: "payments://merchant/fake" },
    staff(),
  );
  anyPass = await create("memberships.passtype", {
    title: "Twenty classes",
    price: 50,
    uses: 20,
    validDays: 120,
    status: "on_sale",
  });
}, 180_000);

describe("the adult's own place asks what a booking of theirs would", { timeout: 60_000 }, () => {
  /** Two classes of a type a week apart, at 10:00. */
  const everyWeek = (classType: string) =>
    Promise.all(
      [2, 9].map((days) => {
        const startsAt = `${new Date(Date.now() + days * DAY).toISOString().slice(0, 10)}T10:00:00.000Z`;
        return create("bookings.class", {
          classType,
          startsAt,
          endsAt: startsAt.replace("T10", "T11"),
          timezone: "UTC",
          places: 10,
        });
      }),
    ) as Promise<[string, string]>;
  const tick = (days: number) =>
    runRepeatsDue(db, { clock: () => new Date(Date.now() + days * DAY), max: 200 });

  it("what the class needs first: with a pass, at the desk and paid for on the website", async () => {
    const set = await create("levels.set", { name: "Induction", kind: "skill", style: "mark" });
    const skill = await create("levels.skill", { name: "Induction", set, order: 0 });
    const done = (personId: string) =>
      run("x.levels.tickSkill", { personId, skillId: skill }, staff());
    const kind = await typeOf({ needs: { items: [{ of: "levels.skill", id: skill }] } });
    const { priya, leo } = await family();
    const id = await klass(kind);
    await done(leo);
    const said = {
      result: "refused",
      reason: "adult_place",
      message: expect.stringMatching(
        /^Priya needs a place too\. .* needs Induction first\. .*Neither is booked\.$/,
      ),
    };
    expect(await both(priya, leo, id)).toMatchObject(said);
    expect(await both(priya, leo, id, {}, "x.bookings.buy")).toMatchObject(said);
    expect(await atDesk(priya, leo, id)).toMatchObject(said);
    expect(await bookingsOn(id)).toEqual([]);
    await done(priya.personId);
    expect(await both(priya, leo, id)).toMatchObject({ result: "booked" });
    expect(await bookingsOn(id)).toHaveLength(2);
  });

  it("whom to call in an emergency, with a pass and paid for on the website", async () => {
    const { priya, leo } = await family();
    const contact = { firstName: "Sam", relation: "Brother", phone: "0400 000 000" };
    const tell = (personId?: string) =>
      run("me.care.update", { ...(personId ? { personId } : {}), contact }, as(priya));
    await run("care.updateSettings", { emergency: "needed" }, staff());
    try {
      const id = await klass(await typeOf());
      await tell(leo);
      for (const tool of ["x.bookings.book", "x.bookings.buy"]) {
        await expect(both(priya, leo, id, {}, tool), tool).rejects.toMatchObject({
          details: {
            details: {
              rule: "emergency_contact_needed",
              self: true,
              forAdult: { personId: priya.personId },
            },
          },
        });
      }
      expect(await bookingsOn(id)).toEqual([]);
      await tell();
      expect(await both(priya, leo, id)).toMatchObject({ result: "booked" });
    } finally {
      await run("care.updateSettings", { emergency: "off" }, staff());
    }
  });

  it("a hold on them, each week as well, and the week says why", async () => {
    const { priya, leo } = await family();
    const [first, second] = await everyWeek(await typeOf({ opensDays: 3 }));
    const set = await both(priya, leo, first, {}, "x.bookings.repeatSet");
    expect(set, JSON.stringify(set)).toMatchObject({ result: "set" });
    expect(await bookingsOn(first)).toHaveLength(2);
    await run("person.hold.start", { personId: priya.personId }, staff());
    const held = await both(priya, leo, await klass(await typeOf()));
    expect(held).toMatchObject({ result: "refused", reason: "adult_place" });
    expect(held.message).toMatch(/^Priya needs a place too\. .* Neither is booked\.$/);
    await tick(7);
    expect(await bookingsOn(second)).toEqual([]);
    const { values } = await run<{ values: Record<string, unknown> }>(
      "record.get",
      { object: "bookings.repeat", id: set.repeatId },
      staff(),
    );
    expect(values.lastReason).toBe("person_on_hold");
  });

  describe("their gear", () => {
    let socks: string;
    let kind: string;
    beforeAll(async () => {
      const item = await create("shop.item", {
        name: "Grip socks",
        whereSold: "in_person",
        category: "Clothing",
      });
      const pair = await create("shop.variant", { item, name: "One size", price: 15 });
      await run("record.publish", { object: "shop.item", id: item }, staff());
      socks = (
        await run<{ gearId: string }>(
          "x.bookings.gearSave",
          { name: "Grip socks", must: true, borrow: true, borrowPrice: 3.5, buyId: pair },
          staff(),
        )
      ).gearId;
      kind = await typeOf({ opensDays: 3 });
      await run(
        "x.bookings.bringSave",
        { kind: "classType", id: kind, gearIds: [socks], know: { lines: [] } },
        staff(),
      );
    });
    const way = (how: string) => [{ item: socks, way: how }];

    it("is asked after the child's, and each has their own", async () => {
      const { priya, leo } = await family();
      const id = await klass(kind);
      expect(await both(priya, leo, id)).toMatchObject({ reason: "gear" });
      expect(await both(priya, leo, id, { gear: way("own") })).toMatchObject({
        reason: "adult_gear",
        message: "Choose an option for grip socks first.",
        adult: { personId: priya.personId },
      });
      expect(await bookingsOn(id)).toEqual([]);
      const out = await both(priya, leo, id, { gear: way("own"), adultGear: way("borrow") });
      expect(out, JSON.stringify(out)).toMatchObject({ result: "booked" });
      expect(await of(id, leo)).toMatchObject({ gearDue: 0 });
      expect(await of(id, priya.personId)).toMatchObject({ gearDue: 3.5, withChild: true });
      // The desk is never stopped for it: it is on the list as not said.
      const other = await family();
      const desk = await klass(kind);
      expect(await atDesk(other.priya, other.leo, desk)).toMatchObject({ result: "booked" });
    });

    it("is paid for with the two places, in one order", async () => {
      const { priya, leo } = await family(false);
      const id = await klass(kind);
      const buy = (more: object) => both(priya, leo, id, more, "x.bookings.buy");
      expect(await buy({ gear: way("own") })).toMatchObject({ reason: "adult_gear" });
      expect(await buy({ gear: way("own"), adultGear: way("borrow") })).toMatchObject({
        result: "pending",
        total: 4350,
      });
    });

    it("is said once for every week, and what is bought is bought once", async () => {
      const { priya, leo } = await family();
      const [first, second] = await everyWeek(kind);
      const set = await both(
        priya,
        leo,
        first,
        { gear: way("own"), adultGear: way("buy") },
        "x.bookings.repeatSet",
      );
      expect(set, JSON.stringify(set)).toMatchObject({ result: "set" });
      expect(await of(first, priya.personId)).toMatchObject({ gearDue: 15 });
      await tick(7);
      expect(await of(second, leo)).toMatchObject({ state: "booked" });
      expect(await of(second, priya.personId)).toMatchObject({ gearDue: 0 });
    });

    it("goes with them to another time, still to be handed over and paid for", async () => {
      for (const [how, due] of [
        ["buy", 15],
        ["borrow", 3.5],
      ] as const) {
        const { priya, leo } = await family();
        const [from, to] = [await klass(kind), await klass(kind, 50)];
        const { bookingId } = await both(priya, leo, from, {
          gear: way("own"),
          adultGear: way(how),
        });
        const had = await of(from, priya.personId);
        expect(had).toMatchObject({ gearDue: due });
        const moved = await run<Out>("x.bookings.change", { bookingId, toClassId: to }, as(priya));
        expect(moved, JSON.stringify(moved)).toMatchObject({ result: "changed" });
        expect(await of(to, leo)).toMatchObject({ state: "booked", gearDue: 0 });
        expect(await of(to, priya.personId)).toMatchObject({
          state: "booked",
          withChild: true,
          gearDue: due,
          gear: had?.gear,
        });
      }
    });
  });

  it("a yes to a place that came free keeps who comes with the child", async () => {
    await settings({ askQuietFrom: 0, askQuietUntil: 0 });
    const id = await klass(await typeOf({ waitlistWay: "ask" }), 72, 2);
    const { priya, leo } = await family();
    const other = await parentOf("Noor", []);
    const book = (who: CustomerPrincipal) => run<Out>("x.bookings.book", { classId: id }, as(who));
    await book(priya);
    const theirs = await book(other);
    const waits = await both(priya, leo, id);
    expect(waits, JSON.stringify(waits)).toMatchObject({ result: "waiting" });
    await run("x.bookings.cancel", { bookingId: theirs.bookingId, confirm: true }, as(other));
    await runWaitlistDue(db);
    const yes = await run<Out>(
      "x.bookings.answerFreePlace",
      { bookingId: waits.bookingId, yes: true },
      as(priya),
    );
    expect(yes, JSON.stringify(yes)).toMatchObject({ result: "booked" });
    expect(await of(id, leo)).toMatchObject({ state: "booked", adult: priya.personId });
    expect(await of(id, priya.personId)).toMatchObject({ state: "booked" });
  });
});

describe("a late cancel of a child and the adult made a place for them", {
  timeout: 60_000,
}, () => {
  const sweep = () => runMissesDue(db, { clock: () => new Date(Date.now() + 5 * HOUR) });
  const charges = (...people: string[]) =>
    rawSql.all<{ amount: number }>(
      `SELECT amount FROM core_pending_charge WHERE person_id IN (${people.map(() => "?").join(",")})`,
      ...people,
    );
  beforeAll(() => settings({ lateMinutes: 240, lateFee: 10, noShowFee: 20, freeMisses: 0 }));

  it("is one fee, said first, whoever cancels", async () => {
    const { priya, leo } = await family();
    const sam = await parentOf("Sam", [leo]);
    const kind = await typeOf();
    for (const [who, whose] of [
      [priya, "Your"],
      [sam, "Priya's"],
    ] as const) {
      const id = await klass(kind, 2);
      const { bookingId } = await both(priya, leo, id);
      const asked = await run<Out>("x.bookings.cancel", { bookingId }, as(who));
      expect(asked, JSON.stringify(asked)).toMatchObject({ fee: 1000, adultToo: true });
      expect(asked.message).toBe(
        `It's 2 hours before class. There's a fee of $10.00, and it uses the class. ${whose} place goes too, with no fee of its own.`,
      );
      expect(
        await run<Out>(
          "x.bookings.cancel",
          { bookingId, confirm: true, expect: "late_cancelled", expectFee: 1000 },
          as(who),
        ),
      ).toMatchObject({ result: "late_cancelled" });
      await sweep();
      expect(await of(id, leo)).toMatchObject({ missOutcome: "fee", missFee: 10 });
      expect((await of(id, priya.personId))?.missFee ?? 0).toBe(0);
    }
    expect((await charges(priya.personId, sam.personId, leo)).map((c) => c.amount)).toEqual([
      1000, 1000,
    ]);
  });

  it("two children and the adult: two fees, as one amount to say yes to", async () => {
    const { priya, leo } = await family();
    const ava = await childOf9("Ava");
    await run("person.link.add", { guardianId: priya.personId, dependantId: ava }, staff());
    const id = await klass(await typeOf(), 2);
    await both(priya, leo, id);
    await both(priya, ava, id);
    const { id: bookingId } = (await of(id, priya.personId)) as Booked;
    const cancel = (more: object) =>
      run<Out>("x.bookings.cancel", { bookingId, withChildren: true, ...more }, as(priya));
    const asked = await cancel({});
    expect(asked).toMatchObject({ result: "preview", fee: 2000 });
    expect(asked.message).toContain("The fees come to $20.00 in all, and it uses every class.");
    const yes = { confirm: true, expect: "late_cancelled" };
    expect(await cancel({ ...yes, expectFee: 1000 })).toMatchObject({ reason: "changed" });
    expect(await cancel({ ...yes, expectFee: 2000 })).toMatchObject({ result: "late_cancelled" });
    await sweep();
    expect(await charges(priya.personId, leo, ava)).toHaveLength(2);
  });
});

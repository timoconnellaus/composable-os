// Bringing a guest (stage 181, ADRs 2410 to 2413), on a fixture gym with plans, passes, classes and
// rooms: both places or neither, one rule for how often anybody comes whoever brings them, the free
// ones a plan gives, the guest's own link, the door while the member is there, and what happens to the
// guest's place when the member's goes. The shipped Bookings pack: apps/runner. Every clock is the
// test's own; the email is a double and nothing is charged.
import { validateManifest } from "@composable-os/sdk";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  type ActingUser,
  createInvoker,
  createRegistry,
  personCodeKeys,
  runGuestsDue,
  sendGuestMail,
} from "../src/index.ts";
import { publishAgreement } from "./agreement-fixtures.ts";
import { connectMail, mailDouble } from "./agreement-mail-double.ts";
import { fixtureOperations } from "./customer-fixtures.ts";
import { rawSql } from "./database.ts";
import { extId, reconcile } from "./extension-helpers.ts";
import { guestGym } from "./guest-fixtures.ts";
import { context, createUser, db, unique } from "./helpers.ts";
import { type Buyer, createBuyer, orderRegistry, outside, refusal } from "./order-fixtures.ts";
import { paymentsDouble } from "./payments-double.ts";

// biome-ignore lint/suspicious/noExplicitAny: each test reads the part of an answer it checks.
type Any = any;
const invoker = createInvoker(createRegistry([...orderRegistry.list(), ...fixtureOperations]));
const run = (name: string, input: unknown, ctx: Any): Promise<Any> =>
  invoker.invokeByName(name, input, ctx);

const ZONE = "Australia/Sydney";
/** Wednesday 17 March 2027, 10:00 am in Sydney (UTC+11). */
const NOW = "2027-03-16T23:00:00.000Z";
const HOUR = 60;
const DAY = 24 * HOUR;
const later = (at: string, minutes: number) =>
  new Date(Date.parse(at) + minutes * 60_000).toISOString();
const EXT = extId("gst");
const [PLAN, MEMBERSHIP, PASSTYPE, PASS, KIND, KLASS, BOOKING, ROOM, HIRE] = [
  "plan",
  "membership",
  "passtype",
  "pass",
  "kind",
  "klass",
  "booking",
  "room",
  "hire",
].map((name) => `${EXT}.${name}`) as [
  string,
  string,
  string,
  string,
  string,
  string,
  string,
  string,
  string,
];
const keys = personCodeKeys("test-auth-secret-for-guests");
const mail = mailDouble(paymentsDouble(() => ({ emit() {} }) as Any).runtime);
const integrations = { ...mail.runtime, appOrigin: async () => "https://gym.example.com" };

let admin: ActingUser;
let plan: string;
let passtype: string;
let kind: string;
let room: string;

const at = (now: string) => ({ integrations, personCodes: keys, clock: () => new Date(now) });
const staff = (name: string, input: unknown, now = NOW, user = admin) =>
  run(name, input, context(user, at(now) as Any));
const own = (who: Buyer, name: string, input: unknown = {}, now = NOW) =>
  run(name, input, outside(who.principal, at(now) as Any));
const visitor = (name: string, input: unknown, now = NOW) =>
  run(name, input, outside({ kind: "public" }, at(now) as Any));
const minute = (now: string) => runGuestsDue(db, { clock: () => new Date(now) });
const create = async (object: string, values: Record<string, unknown>, now = NOW) =>
  (await staff("record.create", { object, values }, now)).id as string;
const personOf = (who: Buyer) => who.principal.personId;

const RULES = {
  on: true,
  atOnce: 1,
  same: { month: null, year: 3, ever: null },
  memberThere: true,
  price: "none",
  amount: null,
  passes: [],
  youngest: 16,
  visits: true,
  plans: [],
  things: [],
};
const rules = (change: Record<string, unknown> = {}) =>
  staff("guest.updateSettings", { ...RULES, ...change });

async function member(on = plan): Promise<Buyer> {
  const who = await createBuyer(admin, "member");
  await create(MEMBERSHIP, {
    title: "Plan",
    person: personOf(who),
    plan: on,
    from: "2026-01-01T00:00:00.000Z",
  });
  return who;
}
const klass = (startsAt: string, more: Record<string, unknown> = {}) =>
  create(KLASS, {
    name: "Boxing",
    kind,
    places: 10,
    startsAt,
    endsAt: later(startsAt, HOUR),
    ...more,
  });
let friends = 0;
/** Somebody new: nobody has their name, address or mobile. */
const friend = (more: Record<string, unknown> = {}) => {
  friends += 1;
  return {
    firstName: `Tom${friends}`,
    lastName: unique("Fixture"),
    mobile: `+614${String(Date.now() + friends).slice(-8)}`,
    ...more,
  };
};
const none = { pay: "none", amount: null };
const bring = (who: Buyer, to: unknown, guest: unknown, now = NOW, expect: unknown = none) =>
  own(who, "me.guests.bring", { to, guest, expect }, now);
const toClass = (id: string) => ({ object: KLASS, id });
const visitRow = async (id: string): Promise<Any> =>
  rawSql.first("SELECT * FROM core_guest_visit WHERE id = ?", id);
const bookingsOf = (k: string) =>
  rawSql.all<{ person: string; state: string; guest: string | null }>(
    `SELECT person, state, guest_of AS guest FROM x_${EXT}_booking WHERE klass = ? ORDER BY created_at, id`,
    k,
  );
/** The id and token in a page's address. */
const linkOf = (url: string) => {
  const at = new URL(url);
  return { id: at.pathname.split("/").at(-1) as string, token: at.searchParams.get("token") ?? "" };
};
const confirm = (url: string, more: Record<string, unknown> = {}, now = NOW) =>
  visitor(
    "guest.visit.confirm",
    {
      ...linkOf(url),
      firstName: "Tom",
      lastName: unique("Fixture"),
      email: `${unique("tom").toLowerCase()}@guests.example`,
      birthDate: "1990-02-03",
      ...more,
    },
    now,
  );
const door = (personId: string, now: string, asked = "desk") =>
  staff("door.may", { personId, asked }, now);
const checkIn = (personId: string, now: string, anyway?: unknown) =>
  staff("visit.checkIn", { personId, ...(anyway ? { anyway } : {}) }, now);

beforeAll(async () => {
  admin = await createUser("admin");
  await staff("settings.update", { timezone: ZONE, country: "AU" });
  await staff("order.settings.update", { currency: "AUD" });
  await connectMail(admin);
  await reconcile(guestGym(EXT));
  plan = await create(PLAN, { title: "Unlimited", price: 4500 });
  passtype = await create(PASSTYPE, { title: "Ten classes", price: 15000, uses: 10 });
  kind = await create(KIND, { name: "Boxing" });
  room = await create(ROOM, { name: "Recovery room" });
}, 60_000);

beforeEach(async () => {
  await rules();
});

describe("the declaration", () => {
  it("passes the contract, and its mistakes are named", () => {
    expect(validateManifest(guestGym("okguest", true)).issues).toEqual([]);
    const broken = guestGym("badguest", true);
    broken.objects.booking.guests.mark = "klass";
    delete broken.objects.booking.allowance.spends.waived;
    broken.objects.hire.guests.people = "name";
    const paths = validateManifest(broken).issues.map((i) => i.path);
    expect(paths).toContain("objects.booking.guests.mark");
    expect(paths).toContain("objects.booking.guests");
    expect(paths).toContain("objects.hire.guests.people");
  });
});

describe("the rules", () => {
  it("are off until an admin turns them on, and only a person can", async () => {
    await rawSql.run("DELETE FROM core_settings WHERE key = 'guests'");
    const who = await member();
    expect((await own(who, "me.guests")).on).toBe(false);
    const k = await klass(later(NOW, DAY));
    expect(await refusal(bring(who, toClass(k), friend()))).toMatchObject({
      details: { rule: "guests_off" },
    });
    expect(await bookingsOf(k)).toEqual([]);
    const plain = await createUser("member");
    expect((await refusal(staff("guest.updateSettings", { on: true }, NOW, plain))).code).toBe(
      "forbidden",
    );
    const ai = context(admin, { ...at(NOW), actor: "assistant" } as Any);
    expect((await refusal(run("guest.updateSettings", { on: true }, ai))).code).toBe("forbidden");
    await staff("guest.updateSettings", { on: true });
    const now = await staff("guest.settings", {});
    expect(now).toMatchObject({ on: true, atOnce: 1, same: { year: 3 }, youngest: 16 });
    expect(now.choices.plans).toContainEqual({
      plan: `${PLAN}:${plan}`,
      name: "Unlimited",
      kind: "Plan",
      pass: false,
    });
    expect(now.choices.things.map((t: Any) => t.name)).toEqual(
      expect.arrayContaining(["Boxing", "Recovery room"]),
    );
    expect(
      await refusal(staff("guest.updateSettings", { price: "amount", amount: null })),
    ).toMatchObject({ details: { rule: "guest_amount" } });
    expect(
      (await refusal(staff("guest.updateSettings", { passes: [`${PASSTYPE}:nope`] }))).code,
    ).toBe("not_found");
  });
});

describe("a class", () => {
  it("books both places, or neither when only one is left", async () => {
    const who = await member();
    const k = await klass(later(NOW, DAY));
    const check = await own(who, "me.guests.check", { to: toClass(k) });
    expect(check).toMatchObject({ title: "Boxing", bookBoth: true, cost: { pay: "none" } });
    const done = await bring(who, toClass(k), friend({ firstName: "Nia" }));
    expect(done).toMatchObject({ name: "Nia", bookedBoth: true, link: { sent: "member" } });
    const places = await bookingsOf(k);
    expect(places).toHaveLength(2);
    expect(places.find((b) => b.person === personOf(who))?.guest).toBe(null);
    expect(places.find((b) => b.person !== personOf(who))?.guest).toBe(personOf(who));

    const small = await klass(later(NOW, 2 * DAY), { places: 1 });
    await refusal(bring(who, toClass(small), friend()));
    expect(await bookingsOf(small)).toEqual([]);
    const { rows } = {
      rows: await rawSql.all("SELECT 1 FROM core_guest_visit WHERE record_id = ?", small),
    };
    expect(rows).toEqual([]);
  });

  it("is for somebody with a plan that may, on nobody's hold, and one at a time", async () => {
    const k = await klass(later(NOW, DAY));
    const visitorOnly = await createBuyer(admin, "noplan");
    expect(await refusal(bring(visitorOnly, toClass(k), friend()))).toMatchObject({
      details: { rule: "guest_plan" },
    });
    const who = await member();
    await rules({
      plans: [{ plan: `${PLAN}:${plan}`, may: false, free: 0, per: "month", atOnce: null }],
    });
    expect(await refusal(bring(who, toClass(k), friend()))).toMatchObject({
      message: "Your plan doesn't let you bring a guest.",
    });
    await rules();
    await bring(who, toClass(k), friend());
    expect(await refusal(bring(who, toClass(k), friend()))).toMatchObject({
      message: "You can bring one guest at a time.",
    });
    await rules({ atOnce: 3 });
    await bring(who, toClass(k), friend());
    await staff("person.hold.start", {
      personId: personOf(who),
      covers: "both",
      note: "Owes",
    });
    expect(await refusal(bring(who, toClass(k), friend()))).toMatchObject({
      details: { rule: "on_hold" },
    });
  });
});

describe("the same person", () => {
  it("is stopped the fourth time in a year at booking, desk and door, whoever brings them", async () => {
    const [one, two] = [await member(), await member()];
    const email = `${unique("nia").toLowerCase()}@guests.example`;
    const nia = { firstName: "Nia", lastName: "Roberts", email };
    const first = await bring(one, toClass(await klass(later(NOW, DAY))), nia);
    await bring(two, toClass(await klass(later(NOW, 2 * DAY))), nia);
    await bring(one, toClass(await klass(later(NOW, 3 * DAY))), { visitId: first.id });
    const fourth = await klass(later(NOW, 4 * DAY));
    expect(await refusal(bring(two, toClass(fourth), nia))).toMatchObject({
      message: "Nia has been 3 times this year. Nia can join, or buy a visit.",
      details: { rule: "guest_times", most: 3, period: "year" },
    });
    // The desk hears the same, and may book them with a reason.
    await staff("record.create", {
      object: BOOKING,
      values: { klass: fourth, person: personOf(two), state: "booked" },
    });
    const atDesk = { memberId: personOf(two), to: toClass(fourth), guest: nia };
    expect(await refusal(staff("guest.bring", atDesk))).toMatchObject({
      details: { rule: "guest_times" },
    });
    // A limit made tighter since they were booked is held at the door.
    await rules({ same: { month: null, year: 2, ever: null }, memberThere: false, youngest: null });
    const third = (await visitRow(first.id)).person_id;
    const when = later(NOW, 3 * DAY - 10);
    expect((await door(third, when)).reason).toMatchObject({
      code: "guest_limit",
      words: "You have been twice this year. You can join, or buy a visit.",
    });
    expect((await checkIn(third, when)).result).toBe("refused");
    // The first two were within it.
    expect((await door(third, later(NOW, DAY - 10))).comeIn).toBe(true);
    await rules();
    const anyway = { rules: ["guest_times"], reason: "Joining next week" };
    const past = await staff("guest.bring", { ...atDesk, anyway });
    expect(await visitRow(past.id)).toMatchObject({ reason: "Joining next week" });
    expect((await visitRow(past.id)).passed).toEqual(["guest_times"]);
    const seen = (await staff("guest.list", { personId: third })).items;
    expect(seen).toHaveLength(4);
  });

  it("is found by the name and date of birth given on the link", async () => {
    await rules({ same: { month: null, year: 1, ever: null }, atOnce: 5 });
    const [one, two] = [await member(), await member()];
    const lastName = unique("Roberts");
    const a = await bring(one, toClass(await klass(later(NOW, DAY))), friend({ lastName }));
    const b = await bring(two, toClass(await klass(later(NOW, 2 * DAY))), friend({ lastName }));
    const as = { firstName: "Nia", lastName, birthDate: "1991-04-05" };
    await confirm(a.link.url, as);
    expect(await refusal(confirm(b.link.url, as))).toMatchObject({
      message: "You have been once this year. You can join, or buy a visit.",
    });
    expect((await visitRow(b.id)).ready_at).toBe(null);
    // Somebody else with that name is somebody else.
    await confirm(b.link.url, { ...as, birthDate: "1985-04-05" });
  });

  it("comes once at a time, whoever brings them", async () => {
    await rules({ atOnce: 5 });
    const [one, two] = [await member(), await member()];
    const day = "2027-03-20";
    const tom = friend();
    await bring(one, { day }, tom);
    expect(await refusal(bring(one, { day }, tom))).toMatchObject({
      message: `You're already bringing ${tom.firstName} then.`,
      details: { rule: "guest_booked" },
    });
    // Another member is not told that he is coming with somebody.
    expect((await refusal(bring(two, { day }, tom))).message).toBe(
      `${tom.firstName} can't come as a guest then. Pick another time, or ask us.`,
    );
    await bring(two, { day: "2027-03-21" }, tom);
    const nia = friend();
    const both = await Promise.allSettled([
      bring(one, { day: "2027-03-22" }, nia),
      bring(two, { day: "2027-03-22" }, nia),
    ]);
    expect(both.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
    // Found to be one person only on their links: the second is told there.
    const lastName = unique("Roberts");
    const [a, b] = [
      await bring(one, { day: "2027-03-23" }, friend({ lastName })),
      await bring(two, { day: "2027-03-23" }, friend({ lastName })),
    ];
    const as = { firstName: "Ava", lastName, birthDate: "1991-04-05" };
    await confirm(a.link.url, as);
    expect((await refusal(confirm(b.link.url, as))).details).toMatchObject({
      rule: "guest_booked",
    });
  });

  it("is brought by one of two members on their last visit, never both", async () => {
    await rules({ same: { month: null, year: 1, ever: null } });
    const [one, two] = [await member(), await member()];
    const nia = { firstName: "Nia", email: `${unique("nia").toLowerCase()}@guests.example` };
    const [k, l] = [await klass(later(NOW, DAY)), await klass(later(NOW, 2 * DAY))];
    // The address is on file, so both find the one person.
    await staff("person.create", { givenName: "Nia", emails: [{ email: nia.email }] });
    const both = await Promise.allSettled([
      bring(one, toClass(k), nia),
      bring(two, toClass(l), nia),
    ]);
    expect(both.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
    const lost = both.find((r) => r.status === "rejected") as PromiseRejectedResult;
    expect(lost.reason.message).toBe("Nia has been once this year. Nia can join, or buy a visit.");
    expect([...(await bookingsOf(k)), ...(await bookingsOf(l))]).toHaveLength(2);
  });

  it("counts a month and a year together, and a month again from the 1st", async () => {
    await rules({ same: { month: 2, year: 6, ever: null }, atOnce: 3 });
    const who = await member();
    const nia = { firstName: "Nia", email: `${unique("nia").toLowerCase()}@guests.example` };
    for (const days of [1, 2]) await bring(who, toClass(await klass(later(NOW, days * DAY))), nia);
    expect(await refusal(bring(who, toClass(await klass(later(NOW, 3 * DAY))), nia))).toMatchObject(
      {
        message: "Nia has been twice this month. Nia can join, or buy a visit.",
      },
    );
    // 31 March is this month in Sydney, and 1 April is not.
    const last = "2027-03-31T12:00:00.000Z";
    expect((await refusal(bring(who, toClass(await klass(last)), nia))).details).toMatchObject({
      period: "month",
    });
    await bring(who, toClass(await klass("2027-03-31T14:00:00.000Z")), nia);
  });
});

describe("a room", () => {
  const hire = (who: Buyer, startsAt: string, people = 2) =>
    create(HIRE, {
      name: "Hire",
      person: personOf(who),
      room,
      startsAt,
      endsAt: later(startsAt, HOUR),
      people,
    });

  it("takes the same person once ever, and says how to buy their own", async () => {
    await rules({
      things: [{ object: ROOM, id: room, may: true, same: { month: null, year: null, ever: 1 } }],
    });
    const [one, two] = [await member(), await member()];
    const nia = { firstName: "Nia", email: `${unique("nia").toLowerCase()}@guests.example` };
    const h = await hire(one, later(NOW, DAY));
    const check = await own(one, "me.guests.check", { to: { object: HIRE, id: h } });
    expect(check).toMatchObject({ title: "Recovery room", bookBoth: false, cost: { pay: "room" } });
    const room1 = { pay: "room", amount: null };
    await bring(one, { object: HIRE, id: h }, nia, NOW, room1);
    const again = await hire(two, later(NOW, 2 * DAY));
    expect(await refusal(bring(two, { object: HIRE, id: again }, nia, NOW, room1))).toMatchObject({
      message: "Nia has been to Recovery room once as a guest. Nia can join, or buy a visit.",
    });
    // A class is another matter: only the room is once ever.
    await bring(two, toClass(await klass(later(NOW, 3 * DAY))), nia);
  });

  it("has room for no more than it is booked for, and is nobody else's to bring to", async () => {
    await rules({ atOnce: 5 });
    const [who, other] = [await member(), await member()];
    const alone = await hire(who, later(NOW, 5 * DAY), 1);
    const room1 = { pay: "room", amount: null };
    expect(
      await refusal(bring(who, { object: HIRE, id: alone }, friend(), NOW, room1)),
    ).toMatchObject({ message: "This booking is for 1. Book it for 2 to bring somebody." });
    const two = await hire(who, later(NOW, 6 * DAY));
    expect(
      (await refusal(bring(other, { object: HIRE, id: two }, friend(), NOW, room1))).code,
    ).toBe("not_found");
    await bring(who, { object: HIRE, id: two }, friend(), NOW, room1);
    expect(
      await refusal(bring(who, { object: HIRE, id: two }, friend(), NOW, room1)),
    ).toMatchObject({ details: { rule: "guest_room" } });
  });
});

describe("the door", () => {
  it("opens for a guest only while who brings them is there", async () => {
    const who = await member();
    const starts = later(NOW, DAY);
    const k = await klass(starts, { endsAt: later(starts, 5 * HOUR) });
    const done = await bring(who, toClass(k), friend());
    const guest = (await visitRow(done.id)).person_id as string;
    await confirm(done.link.url);
    const early = later(starts, -10);
    const name = (await staff("person.get", { id: personOf(who) })).givenName;
    expect((await door(guest, early)).reason).toMatchObject({
      code: "guest_member",
      words: `${name} checks in first, then you can.`,
    });
    expect((await checkIn(guest, early)).result).toBe("refused");
    expect((await checkIn(personOf(who), early)).result).toBe("checked_in");
    expect((await door(guest, early)).comeIn).toBe(true);
    // Three hours after the member checked in, they are taken to have left.
    expect((await door(guest, later(starts, 3 * HOUR))).reason).toMatchObject({
      code: "guest_member",
    });
    expect((await checkIn(guest, early)).result).toBe("checked_in");
    expect((await visitRow(done.id)).state).toBe("came");
    // Days before, or once it is over, they have nothing that lets them in.
    expect((await door(guest, NOW)).reason.code).toBe("no_plan");
    // A business that lets a guest come alone.
    await rules({ memberThere: false });
    expect((await door(guest, later(starts, 3 * HOUR))).comeIn).toBe(true);
  });

  it("lets in by their own plan somebody who has joined since", async () => {
    const who = await member();
    const starts = later(NOW, DAY);
    const done = await bring(who, toClass(await klass(starts)), friend());
    const guest = (await visitRow(done.id)).person_id as string;
    await create(MEMBERSHIP, {
      title: "Plan",
      person: guest,
      plan,
      from: "2027-01-01T00:00:00.000Z",
    });
    expect((await door(guest, later(starts, -10))).comeIn).toBe(true);
    expect((await staff("guest.list", { personId: guest })).items).toHaveLength(1);
  });

  it("shows the code on the guest's own page, and never to a wrong link", async () => {
    await staff("door.code.set", { code: "4417#" });
    await staff("door.settings.update", { way: "code" });
    const who = await member();
    const starts = later(NOW, DAY);
    const done = await bring(who, toClass(await klass(starts)), friend());
    const link = linkOf(done.link.url);
    expect(await refusal(visitor("guest.visit.code", link, later(starts, -5)))).toMatchObject({
      details: { rule: "guest_not_ready" },
    });
    await confirm(done.link.url);
    expect((await visitor("guest.visit.code", link, NOW)).code).toBe(null);
    const early = later(starts, -5);
    expect((await visitor("guest.visit.code", link, early)).reason).toMatch(/checks in first/);
    await checkIn(personOf(who), early);
    expect((await visitor("guest.visit.code", link, early)).code).toBe("4417#");
    const wrong = { ...link, token: "0".repeat(64) };
    expect((await refusal(visitor("guest.visit.code", wrong, early))).code).toBe("not_found");
    // The link ends with the visit.
    expect((await refusal(visitor("guest.visit", link, later(starts, 61)))).code).toBe("not_found");
    const kept = await rawSql.all(
      "SELECT 1 FROM core_audit WHERE operation LIKE 'guest.visit%' AND (CAST(input AS text) LIKE ? OR CAST(result AS text) LIKE '%4417%')",
      `%${link.token}%`,
    );
    expect(kept).toEqual([]);
    await staff("door.settings.update", { way: "staff" });
  });
});

describe("their age", () => {
  it("refuses a 13-year-old where the youngest is 14, on the link and at the desk", async () => {
    await rules({ youngest: 14 });
    const who = await member();
    const starts = later(NOW, DAY);
    const done = await bring(who, toClass(await klass(starts)), friend());
    expect(await refusal(confirm(done.link.url, { birthDate: "2013-06-01" }))).toMatchObject({
      message: "Guests are 14 and over.",
    });
    const guest = (await visitRow(done.id)).person_id as string;
    await checkIn(personOf(who), later(starts, -10));
    expect((await door(guest, later(starts, -10))).reason.code).toBe("birth_date_needed");
    await staff("person.birthDate.set", { personId: guest, birthDate: "2013-06-01" });
    expect((await door(guest, later(starts, -10))).reason).toMatchObject({
      code: "guest_age",
      words: "Guests are 14 and over.",
    });
    // Brought again, they are refused as they are booked.
    const next = await klass(later(NOW, 2 * DAY));
    expect(await refusal(bring(who, toClass(next), { visitId: done.id }))).toMatchObject({
      details: { rule: "guest_age" },
    });
  });
});

describe("what it costs", () => {
  const free = (n: number, per = "month") => ({
    plans: [{ plan: `${PLAN}:${plan}`, may: true, free: n, per, atOnce: null }],
  });
  const FREE = { pay: "free", amount: null };

  it("uses the free ones of a month, which start again on the 1st and don't add up", async () => {
    await rules({ ...free(2), price: "no" });
    const who = await member();
    expect((await own(who, "me.guests")).free).toEqual([
      { plan: "Unlimited", left: 2, of: 2, per: "month", again: "2027-04-01" },
    ]);
    const first = await bring(who, toClass(await klass(later(NOW, DAY))), friend(), NOW, FREE);
    expect(first.cost).toMatchObject({ pay: "free", free: { left: 1, of: 2 } });
    await bring(who, toClass(await klass(later(NOW, 2 * DAY))), friend(), NOW, FREE);
    const third = await klass(later(NOW, 3 * DAY));
    expect(await refusal(bring(who, toClass(third), friend(), NOW, FREE))).toMatchObject({
      message: "The free guest visits are used up.",
    });
    expect((await own(who, "me.guests")).free[0].left).toBe(0);
    // One taken back can be used again.
    await own(who, "me.guests.cancel", { id: first.id });
    await bring(who, toClass(third), friend(), NOW, FREE);
    // April has its own two.
    await bring(who, toClass(await klass("2027-04-10T02:00:00.000Z")), friend(), NOW, FREE);
    const april = "2027-04-02T00:00:00.000Z";
    expect((await own(who, "me.guests", {}, april)).free[0]).toMatchObject({
      left: 1,
      again: "2027-05-01",
    });
  });

  it("gives the last free one once, to two made together", async () => {
    await rules({ ...free(1), price: "no" });
    const who = await member();
    const [k, l] = [await klass(later(NOW, DAY)), await klass(later(NOW, 2 * DAY))];
    const both = await Promise.allSettled(
      [k, l].map((id) => bring(who, toClass(id), friend(), NOW, FREE)),
    );
    expect(both.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
  });

  it("takes a visit from a pass that may pay, and gives it back", async () => {
    const who = await createBuyer(admin, "pass");
    const pass = await create(PASS, {
      title: "Ten classes",
      person: personOf(who),
      plan: passtype,
      uses: 3,
      from: "2027-01-01T00:00:00.000Z",
    });
    await rules({ passes: [`${PASSTYPE}:${passtype}`], price: "no" });
    const used = async () =>
      Number(
        (
          await rawSql.first<{ used: number }>(
            "SELECT used FROM core_allowance_period WHERE record_id = ?",
            pass,
          )
        )?.used,
      );
    const PASSED = { pay: "pass", amount: null };
    const k = await klass(later(NOW, DAY));
    expect(await refusal(bring(who, toClass(k), friend(), NOW, none))).toMatchObject({
      details: { rule: "guest_cost_changed", pay: "pass" },
    });
    const done = await bring(who, toClass(k), friend(), NOW, PASSED);
    expect(await used()).toBe(2);
    await own(who, "me.guests.cancel", { id: done.id });
    expect(await used()).toBe(1);
    expect((await bookingsOf(k)).map((b) => b.state).sort()).toEqual(["booked", "cancelled"]);
  });

  it("brings nobody on a day with nothing booked, where the member could not come in either", async () => {
    await rules();
    const who = await createBuyer(admin, "pass");
    await create(PASS, {
      title: "Ten classes",
      person: personOf(who),
      plan: passtype,
      uses: 10,
      from: "2027-01-01T00:00:00.000Z",
    });
    const starts = later(NOW, DAY);
    const day = { day: new Date(starts).toLocaleDateString("en-CA", { timeZone: ZONE }) };
    expect((await own(who, "me.guests", {})).visits).toBe(false);
    expect(await refusal(bring(who, day, friend()))).toMatchObject({
      message:
        "Your plan gets you in for what you have booked. Book something first, then bring somebody to it.",
      details: { rule: "guest_plan" },
    });
    // With a class that day, they are there: the guest may come with them.
    await bring(who, toClass(await klass(starts)), friend());
    await rules({ atOnce: 2 });
    expect((await bring(who, day, friend())).id).toBeTruthy();
    expect((await own(await member(), "me.guests", {})).visits).toBe(true);
  });

  it("asks for a price once they came, once, and nothing for one who never did", async () => {
    await rules({ price: "amount", amount: 2500, atOnce: 3, memberThere: false });
    const who = await member();
    const starts = later(NOW, DAY);
    const price = { pay: "price", amount: 2500 };
    const k = await klass(starts);
    const [came, missed] = [
      await bring(who, toClass(k), friend(), NOW, price),
      await bring(who, toClass(k), friend(), NOW, price),
    ];
    const row = await visitRow(missed.id);
    await staff(
      "record.update",
      { object: BOOKING, id: row.booking_id, values: { state: "no_show" } },
      later(starts, 5),
    );
    const owed = () =>
      rawSql.all<{ amount: number; occasion: string }>(
        "SELECT amount, occasion FROM core_pending_charge WHERE person_id = ?",
        personOf(who),
      );
    await minute(later(starts, 2 * HOUR));
    expect(await owed()).toEqual([]);
    await minute(later(starts, 3 * HOUR));
    await minute(later(starts, 4 * HOUR));
    expect((await owed()).map((o) => [Number(o.amount), o.occasion])).toEqual([
      [2500, `guest:${came.id}`],
    ]);
    expect([(await visitRow(came.id)).state, (await visitRow(missed.id)).state]).toEqual([
      "came",
      "missed",
    ]);
  });
});

describe("a visit with nothing booked", () => {
  it("is booked by day, counted when they check in, and missed when they don't", async () => {
    await rules({ atOnce: 2 });
    const who = await member();
    const day = "2027-03-18";
    const [a, b] = [await bring(who, { day }, friend()), await bring(who, { day }, friend())];
    const noon = "2027-03-18T01:00:00.000Z";
    const guest = (await visitRow(a.id)).person_id as string;
    await confirm(a.link.url);
    await checkIn(personOf(who), noon);
    expect((await checkIn(guest, later(noon, 5))).result).toBe("checked_in");
    expect((await visitRow(a.id)).state).toBe("came");
    await minute("2027-03-19T00:00:00.000Z");
    expect((await visitRow(b.id)).state).toBe("missed");
    await rules({ visits: false });
    expect(await refusal(bring(who, { day }, friend()))).toMatchObject({
      details: { rule: "guest_thing" },
    });
  });
});

describe("when a place goes", () => {
  const mailed = (to: string) =>
    mail.delivered.filter((m: Any) => m.to.includes(to)).map((m: Any) => m.subject as string);
  const emailed = () => ({
    firstName: "Nia",
    email: `${unique("nia").toLowerCase()}@guests.example`,
  });
  const send = (now = NOW) =>
    sendGuestMail({ db: db.query, integrations, clock: () => new Date(now) });

  it("takes the guest's with the member's own cancel, and tells both", async () => {
    const who = await member();
    const k = await klass(later(NOW, DAY));
    const nia = emailed();
    const done = await bring(who, toClass(k), nia);
    expect(done.link).toEqual({ sent: "email", url: null });
    expect(mailed(nia.email)[0]).toMatch(/is bringing you to/);
    const [mine] = await rawSql.all<{ id: string }>(
      `SELECT id FROM x_${EXT}_booking WHERE klass = ? AND person = ?`,
      k,
      personOf(who),
    );
    await own(who, "fixture.myUpdate", {
      object: BOOKING,
      id: mine?.id,
      values: { state: "cancel" },
    });
    expect((await bookingsOf(k)).map((b) => b.state)).toEqual(["cancelled", "cancelled"]);
    expect(await visitRow(done.id)).toMatchObject({ state: "cancelled", cancelled_why: "booking" });
    await send();
    expect(mailed(nia.email).at(-1)).toMatch(/is cancelled/);
    expect(mailed(who.email).at(-1)).toBe("Your guest's place is cancelled");
  });

  it("follows a class that is called off, in the minute after", async () => {
    const who = await member();
    const k = await klass(later(NOW, DAY));
    const done = await bring(who, toClass(k), emailed());
    await staff("record.update", { object: KLASS, id: k, values: { state: "off" } });
    await minute(NOW);
    expect((await bookingsOf(k)).map((b) => b.state)).toEqual(["called_off", "called_off"]);
    expect((await visitRow(done.id)).state).toBe("cancelled");
  });

  it("goes with a class that is moved: the door, the link, the limits and the charge", async () => {
    await rules({ price: "amount", amount: 1000 });
    const who = await member();
    const starts = later(NOW, DAY);
    const k = await klass(starts);
    const PRICE = { pay: "price", amount: 1000 };
    const done = await bring(who, toClass(k), friend(), NOW, PRICE);
    const guest = (await visitRow(done.id)).person_id as string;
    await confirm(done.link.url);
    const moved = later(starts, 5 * HOUR);
    const move = (to: string) =>
      staff("record.update", {
        object: KLASS,
        id: k,
        values: { startsAt: to, endsAt: later(to, HOUR) },
      });
    await move(moved);
    // Before the minute step has seen it, too: still a guest, who waits for the member.
    const early = later(moved, -10);
    const WAITS = { comeIn: false, reason: { code: "guest_member" } };
    expect(await door(guest, early)).toMatchObject(WAITS);
    const { startsAt } = await visitor("guest.visit", linkOf(done.link.url), early);
    expect(startsAt).toBe(moved);
    await minute(NOW);
    expect(await visitRow(done.id)).toMatchObject({
      state: "coming",
      starts_at: moved,
      ends_at: later(moved, HOUR),
      token_until: later(moved, HOUR),
    });
    expect(await door(guest, early)).toMatchObject(WAITS);
    await checkIn(personOf(who), early);
    expect(await door(guest, early)).toMatchObject({ comeIn: true });
    const owed = () =>
      rawSql.all("SELECT id FROM core_pending_charge WHERE occasion = ?", `guest:${done.id}`);
    // Two hours after it was to end nothing is asked for: it has only just begun.
    await minute(later(starts, 4 * HOUR));
    expect(await owed()).toEqual([]);
    await minute(later(moved, 4 * HOUR));
    expect(await owed()).toHaveLength(1);
    // Another day is counted on that day.
    const next = await klass(later(NOW, 2 * DAY));
    const later2 = await bring(who, toClass(next), friend(), NOW, PRICE);
    const away = later(NOW, 9 * DAY);
    await staff("record.update", {
      object: KLASS,
      id: next,
      values: { startsAt: away, endsAt: later(away, HOUR) },
    });
    await minute(NOW);
    expect((await visitRow(later2.id)).day).toBe("2027-03-26");
  });

  it("goes with a room booking that is moved", async () => {
    const who = await member();
    const starts = later(NOW, DAY);
    const hire = await create(HIRE, {
      name: "Recovery",
      room: await create(ROOM, { name: "Sauna" }),
      person: personOf(who),
      startsAt: starts,
      endsAt: later(starts, HOUR),
      people: 2,
    });
    const ROOMED = { pay: "room", amount: null };
    const done = await bring(who, { object: HIRE, id: hire }, friend(), NOW, ROOMED);
    const moved = later(starts, 3 * HOUR);
    await staff("record.update", {
      object: HIRE,
      id: hire,
      values: { startsAt: moved, endsAt: later(moved, HOUR) },
    });
    const guest = (await visitRow(done.id)).person_id as string;
    await confirm(done.link.url);
    expect(await door(guest, later(moved, -10))).toMatchObject({
      reason: { code: "guest_member" },
    });
    await minute(NOW);
    expect((await visitRow(done.id)).starts_at).toBe(moved);
  });

  it("goes alone when staff cancel the guest, and the member stays", async () => {
    const who = await member();
    const k = await klass(later(NOW, DAY));
    const done = await bring(who, toClass(k), emailed());
    await staff("guest.cancel", { id: done.id });
    expect((await bookingsOf(k)).find((b) => b.person === personOf(who))?.state).toBe("booked");
    expect((await bookingsOf(k)).find((b) => b.guest)?.state).toBe("cancelled");
    expect((await refusal(staff("guest.cancel", { id: done.id }))).code).toBe("conflict");
  });
});

describe("their link", () => {
  it("asks for what is missing, signs the waiver, and gives no yes to news by itself", async () => {
    const doc = await publishAgreement(
      (name, input) => staff(name, input, "2027-01-01T00:00:00.000Z"),
      "waiver",
      { points: ["door"] },
    );
    const who = await member();
    const starts = later(NOW, DAY);
    const done = await bring(who, toClass(await klass(starts)), friend());
    const link = linkOf(done.link.url);
    const page = await visitor("guest.visit", link);
    expect(page).toMatchObject({
      ready: false,
      title: "Boxing",
      asks: { email: true, birthDate: true, news: true, contact: null },
      parentSigns: false,
    });
    expect(page.documents.map((d: Any) => d.id)).toEqual([doc.versionId]);
    expect(await refusal(confirm(done.link.url))).toMatchObject({
      details: { rule: "agreements_due" },
    });
    const list = async () => (await staff("guest.list", { personId: personOf(who) })).items[0];
    expect(await list()).toMatchObject({ signed: false, ready: false, photo: false });
    await confirm(done.link.url, {
      typedName: "Tom Fixture",
      agreements: [{ versionId: doc.versionId }],
      news: { yes: false, wording: "News and offers by text?" },
    });
    expect(await list()).toMatchObject({ signed: true, ready: true });
    const guest = (await visitRow(done.id)).person_id;
    expect(
      await rawSql.all("SELECT 1 FROM core_contact_choice WHERE person_id = ?", guest),
    ).toEqual([]);
    expect((await refusal(confirm(done.link.url))).details).toMatchObject({ rule: "guest_ready" });
    await staff("agreement.retire", { documentId: doc.id });
  });

  it("asks whom to call as the business asks its members, and keeps it with them", async () => {
    const care = (emergency: string) =>
      staff("care.updateSettings", { photos: false, emergency, accidentKind: null, places: false });
    const contact = {
      firstName: "Leo",
      lastName: "Fixture",
      relation: "Brother",
      phone: "0400 000 000",
    };
    const [who, other] = [await member(), await member()];
    for (const one of [who, other]) {
      await care("asked");
      await staff("person.care.update", { personId: personOf(one), contact });
    }
    const [k, next] = [await klass(later(NOW, DAY)), await klass(later(NOW, 2 * DAY))];
    try {
      await care("needed");
      const done = await bring(who, toClass(k), friend());
      const link = linkOf(done.link.url);
      expect((await visitor("guest.visit", link)).asks.contact).toBe("needed");
      expect((await refusal(confirm(done.link.url))).details).toMatchObject({
        rule: "emergency_contact_needed",
        field: "contact",
      });
      await confirm(done.link.url, { contact });
      const guest = (await visitRow(done.id)).person_id as string;
      expect((await staff("person.care", { personId: guest })).contact).toMatchObject(contact);
      expect(JSON.stringify(await rawSql.all("SELECT * FROM core_audit"))).not.toContain(
        "0400 000 000",
      );
      // Known now, so the next visit asks for nothing and says nothing of whom.
      const again = await bring(who, toClass(next), { visitId: done.id });
      expect(again.link).toEqual({ sent: "email", url: null });
      await care("asked");
      const theirs = await bring(other, toClass(k), friend());
      expect((await visitor("guest.visit", linkOf(theirs.link.url))).asks.contact).toBe("asked");
      await confirm(theirs.link.url);
    } finally {
      await care("off");
    }
  });

  it("is emailed to an address on file, and tells the member nothing of whose it is", async () => {
    const [who, held] = [await member(), await createBuyer(admin, "known")];
    await staff("person.hold.start", {
      personId: personOf(held),
      covers: "both",
      note: "A private matter",
    });
    const k = await klass(later(NOW, DAY));
    const said = await refusal(bring(who, toClass(k), { firstName: "Tom", email: held.email }));
    expect(said.message).toBe("Tom can't be booked as a guest. Ask us.");
    const free = await createBuyer(admin, "known");
    const done = await bring(who, toClass(k), { firstName: "Tom", email: free.email });
    expect(done.link).toEqual({ sent: "email", url: null });
    expect(JSON.stringify(done)).not.toContain(personOf(free));
    expect((await visitRow(done.id)).person_id).toBe(personOf(free));
    expect((await staff("person.get", { id: personOf(free) })).displayName).not.toContain("Tom");
  });

  it("is another member's to nobody, and ends when they are merged with somebody else", async () => {
    const [who, other] = [await member(), await member()];
    const done = await bring(who, toClass(await klass(later(NOW, DAY))), friend());
    for (const name of ["me.guests.link", "me.guests.cancel"]) {
      expect((await refusal(own(other, name, { id: done.id }))).code).toBe("not_found");
    }
    const again = await own(who, "me.guests.link", { id: done.id });
    expect((await refusal(visitor("guest.visit", linkOf(done.link.url)))).code).toBe("not_found");
    await visitor("guest.visit", linkOf(again.url));
    const known = await createBuyer(admin, "known");
    const guest = (await visitRow(done.id)).person_id;
    await staff("person.merge", { survivorId: personOf(known), mergedId: guest });
    expect((await refusal(visitor("guest.visit", linkOf(again.url)))).code).toBe("not_found");
    expect(await own(who, "me.guests.link", { id: done.id })).toEqual({ sent: "none", url: null });
    expect((await visitRow(done.id)).person_id).toBe(personOf(known));
  });

  it("goes to a guest themselves once their record has an address, and no longer to the member", async () => {
    await rules({ atOnce: 2 });
    const who = await member();
    const done = await bring(who, toClass(await klass(later(NOW, DAY))), friend());
    await visitor("guest.visit", linkOf(done.link.url));
    const guest = (await visitRow(done.id)).person_id as string;
    const email = `${unique("joined").toLowerCase()}@guests.example`;
    await staff("person.update", { id: guest, emails: [{ email, primary: true }] });
    // They have joined, say: the link the member was given opens nothing of theirs.
    expect((await refusal(visitor("guest.visit", linkOf(done.link.url)))).code).toBe("not_found");
    const EMAILED = { sent: "email", url: null };
    expect(await own(who, "me.guests.link", { id: done.id })).toEqual(EMAILED);
    const next = await bring(who, toClass(await klass(later(NOW, 2 * DAY))), { visitId: done.id });
    expect(next.link).toEqual(EMAILED);
    expect((await visitRow(next.id)).email).toBe(email);
  });

  it("ends once more than visits is on their record, so nobody else puts an address on it", async () => {
    const who = await member();
    const [k, next] = [await klass(later(NOW, DAY)), await klass(later(NOW, 2 * DAY))];
    const done = await bring(who, toClass(k), friend());
    const guest = (await visitRow(done.id)).person_id as string;
    await visitor("guest.visit", linkOf(done.link.url));
    // Given a plan at the desk, with no email on file.
    await create(MEMBERSHIP, {
      title: "Plan",
      person: guest,
      plan,
      from: "2026-01-01T00:00:00.000Z",
    });
    expect((await refusal(confirm(done.link.url))).code).toBe("not_found");
    const NOBODY = { sent: "none", url: null };
    expect(await own(who, "me.guests.link", { id: done.id })).toEqual(NOBODY);
    expect((await bring(who, toClass(next), { visitId: done.id })).link).toEqual(NOBODY);
    expect((await staff("person.get", { id: guest })).emails).toEqual([]);
    expect(
      await rawSql.first("SELECT 1 FROM core_person_birth_date WHERE person_id = ?", guest),
    ).toBeFalsy();
  });

  it("ends for the one who is kept in a merge as well", async () => {
    const who = await member();
    const [a, b] = [
      await bring(who, toClass(await klass(later(NOW, DAY))), friend()),
      await bring(who, toClass(await klass(later(NOW, 2 * DAY))), friend()),
    ];
    const [kept, merged] = [await visitRow(a.id), await visitRow(b.id)];
    await staff("person.merge", { survivorId: kept.person_id, mergedId: merged.person_id });
    for (const { link } of [a, b]) {
      expect((await refusal(visitor("guest.visit", linkOf(link.url)))).code).toBe("not_found");
    }
  });

  it("goes with somebody who is erased, and with who brought them their name", async () => {
    const who = await member();
    const [a, b] = [
      await bring(who, toClass(await klass(later(NOW, DAY))), friend()),
      await bring(who, toClass(await klass(later(NOW, 2 * DAY))), friend()),
    ];
    const guest = (await visitRow(a.id)).person_id;
    await staff("person.erase", { id: guest, confirm: true });
    expect(await visitRow(a.id)).toBeFalsy();
    await staff("person.erase", { id: personOf(who), confirm: true });
    expect((await visitRow(b.id)).member_id).toBe(null);
  });
});

describe("what staff and the member are shown", () => {
  it("says whose guest they are, to look at their ID, and who comes with the member", async () => {
    const who = await member();
    const starts = later(NOW, DAY);
    const k = await klass(starts);
    const done = await bring(who, toClass(k), friend({ firstName: "Nia" }));
    const guest = (await visitRow(done.id)).person_id as string;
    await confirm(done.link.url, { firstName: "Nia" });
    const early = later(starts, -10);
    const name = (await staff("person.get", { id: personOf(who) })).givenName;
    const first = await checkIn(personOf(who), early);
    expect(first).toMatchObject({ checkId: false, guestOf: null, guests: ["Nia"] });
    const then = await checkIn(guest, early);
    expect(then).toMatchObject({ result: "checked_in", checkId: true, guestOf: name, guests: [] });
    const { items } = await staff("visit.list", {}, early);
    expect(items.find((v: Any) => v.personId === guest).guestOf).toBe(name);
    expect(items.find((v: Any) => v.personId === personOf(who)).guestOf).toBeNull();
  });

  it("offers what the member has booked, to them and to staff, and nothing while it is off", async () => {
    const who = await member();
    const starts = later(NOW, DAY);
    const k = await klass(starts);
    await create(BOOKING, { person: personOf(who), klass: k, state: "booked" });
    const other = await member();
    const mine = await own(who, "me.guests");
    expect(mine.to).toEqual([
      { to: toClass(k), title: "Boxing", startsAt: starts, timezone: ZONE },
    ]);
    expect((await own(other, "me.guests")).to).toEqual([]);
    const seen = await staff("guest.options", { memberId: personOf(who) });
    expect(seen).toMatchObject({ on: true, visits: true, to: mine.to, before: [] });
    const portal = async () =>
      (await own(who, "me.portal")).sections.map((s: { key: string }) => s.key);
    expect(await portal()).toContain("guests");
    await rules({ on: false });
    expect(await portal()).not.toContain("guests");
    expect((await staff("guest.options", { memberId: personOf(who) })).to).toEqual([]);
  });
});

describe("a change to a class they are brought to (stage 188)", () => {
  const tell = async (k: string, channels = ["app", "text"]) => {
    const { id } = await staff("notice.send", {
      what: "class",
      title: "A change to your class",
      words: "Boxing is in the big room.",
      startsOn: null,
      audience: { kind: "booked", object: BOOKING, id: k },
      sendAt: null,
      channels,
    });
    return rawSql.all<Any>(
      `SELECT p.id, p.person_id AS person, p.about_id AS about, p.app_state AS app, p.text_state AS text, m.to_address AS email
       FROM core_notice_person p LEFT JOIN core_notice_mail m ON m.recipient_id = p.id
       WHERE p.notice_id = ?`,
      id,
    );
  };
  const rowFor = (rows: Any[], person: string) => rows.find((r) => r.person === person);

  it("tells a guest by email alone, and who brings them when they gave none", async () => {
    await rules({ atOnce: 3 });
    const who = await member();
    const k = await klass(later(NOW, DAY));
    const email = `${unique("nia").toLowerCase()}@guests.example`;
    const [nia, tom] = [
      await bring(who, toClass(k), friend({ firstName: "Nia", email })),
      await bring(who, toClass(k), friend()),
    ];
    const rows = await tell(k);
    expect(rowFor(rows, (await visitRow(nia.id)).person_id)).toMatchObject({
      app: null,
      text: null,
      email,
    });
    // Tom gave a mobile only. The member hears once, for themselves.
    expect(rowFor(rows, (await visitRow(tom.id)).person_id)).toBeUndefined();
    expect(rowFor(rows, personOf(who))).toMatchObject({
      about: null,
      app: "queued",
      text: "queued",
      email: null,
    });
    expect(rows).toHaveLength(2);
  });

  it("tells who brings a child, about them, and never the child", async () => {
    await rules({ youngest: null });
    const who = await member();
    const k = await klass(later(NOW, DAY));
    const email = `${unique("leo").toLowerCase()}@guests.example`;
    const done = await bring(who, toClass(k), friend({ firstName: "Leo", email }));
    const leo = (await visitRow(done.id)).person_id as string;
    await staff("person.birthDate.set", { personId: leo, birthDate: "2016-05-01" });
    // The member's own place is gone; the guest's was kept by the desk.
    await rawSql.run(
      `UPDATE x_${EXT}_booking SET state = 'cancelled' WHERE klass = ? AND person = ?`,
      k,
      personOf(who),
    );
    const rows = await tell(k, ["email"]);
    expect(rows).toHaveLength(1);
    expect(rowFor(rows, personOf(who))).toMatchObject({ about: leo });
  });

  it("tells the adult who comes with a child", async () => {
    const [dana, sam] = [await member(), await member()];
    const { id: ava } = await staff("person.create", {
      givenName: "Ava",
      familyName: unique("Whitlock"),
    });
    await staff("person.birthDate.set", { personId: ava, birthDate: "2017-05-01" });
    const k = await klass(later(NOW, DAY));
    const booking = await create(BOOKING, { person: personOf(sam), klass: k, state: "booked" });
    await rawSql.run(
      `UPDATE x_${EXT}_booking SET person = ?, adult = ? WHERE id = ?`,
      ava,
      personOf(dana),
      booking,
    );
    const rows = await tell(k, ["email"]);
    expect(rowFor(rows, personOf(dana))).toMatchObject({ about: null });
    expect(rowFor(rows, ava)).not.toMatchObject({ email: expect.any(String) });
  });
});

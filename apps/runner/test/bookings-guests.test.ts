// Bringing a guest (stage 181, ADRs 2410 to 2413) in the real host and sandbox, with the shipped
// Bookings and Memberships packs: what the spec's "Done when" asks of a class, a room and the door.
// The rule alone, with its counting by the database, is packages/core/test/guests.test.ts.
//
// Clocks: a tool's own calls read the real clock, so the classes are placed from now; the desk and
// the door are asked at the class's own time. The host's zone is UTC here.
import {
  type ActingUser,
  type CustomerPrincipal,
  type InvocationContext,
  type OutsideInvocationContext,
  personCodeKeys,
  refreshSchemaRegistry,
  runGuestsDue,
  runTimedMovesDue,
} from "@composable-os/core";
import { env } from "@composable-os/db/testing/env";
import { beforeAll, describe, expect, it } from "vitest";
import { integrationRuntime } from "../src/integrations/runtime.ts";
import { setPreset } from "./automation-fixture.ts";
import { rawSql } from "./database.ts";
import {
  createAdmin,
  createMonthlyPlan,
  db,
  newCustomer,
  refusal,
  run,
  unique,
} from "./helpers.ts";
import { gymHost } from "./pack-files.ts";

// biome-ignore lint/suspicious/noExplicitAny: each test reads the part of an answer it checks.
type Any = any;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const CLASS = "bookings.class";
const TYPE = "bookings.classtype";
const ROOM = "bookings.room";
const ROOM_BOOKING = "bookings.roombooking";
const MAIN_LOCATION_ID = "loc_00000000000000000000000001";
const integrations = {
  ...integrationRuntime(env),
  appOrigin: async () => "https://gym.example.com",
};
const personCodes = personCodeKeys("the-guests-test-secret");

let admin: ActingUser;
let boxing: string;
let plan: string;

const clock = (now?: string) => (now ? { clock: () => new Date(now) } : {});
const context = (now?: string): InvocationContext => ({
  actor: "human",
  user: admin,
  origin: { surface: "ui" },
  db,
  extensionHost: gymHost,
  personCodes,
  integrations,
  ...clock(now),
});
const outside = (
  principal: OutsideInvocationContext["principal"],
  now?: string,
): OutsideInvocationContext => ({
  principal,
  db,
  extensionHost: gymHost,
  personCodes,
  integrations,
  ...clock(now),
});
const staff = (name: string, input: unknown = {}, now?: string): Promise<Any> =>
  run(name, input, context(now));
const own = (
  who: CustomerPrincipal,
  name: string,
  input: unknown = {},
  now?: string,
): Promise<Any> => run(name, input, outside(who, now));
const create = async (object: string, values: Record<string, unknown>) =>
  (await staff("record.create", { object, values })).id as string;
const valuesOf = async (object: string, id: string) =>
  (await staff("record.get", { object, id })).values;

/** `hour` o'clock on the day `days` from today, UTC. */
const at = (days: number, hour: number) =>
  new Date(Math.floor(Date.now() / DAY) * DAY + days * DAY + hour * HOUR).toISOString();
const later = (when: string, ms: number) => new Date(Date.parse(when) + ms).toISOString();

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
  plans: [] as unknown[],
  things: [] as unknown[],
};
const rules = (change: Partial<Record<keyof typeof RULES, unknown>> = {}) =>
  staff("guest.updateSettings", { ...RULES, ...change });

/** Somebody with a plan, as a subscription gives it. */
async function member(label = "priya"): Promise<CustomerPrincipal> {
  const { principal } = await newCustomer(context(), label);
  await run(
    "record.create",
    {
      object: "memberships.membership",
      values: { title: "Unlimited", person: principal.personId, plan, from: at(-1, 0) },
    },
    {
      ...context(),
      actor: "extension",
      extension: {
        id: "memberships",
        tool: {
          name: "give",
          humanOnly: true,
          permission: "memberships:plans",
          calledBy: { account: admin.id, actor: "human" },
        },
        permissions: { operations: [], objects: { "memberships.membership": ["read", "write"] } },
      } as never,
    },
  );
  return principal;
}
const klass = (startsAt: string, more: Record<string, unknown> = {}) =>
  create(CLASS, {
    classType: boxing,
    startsAt,
    endsAt: later(startsAt, HOUR),
    timezone: "UTC",
    places: 10,
    ...more,
  });
let friends = 0;
/** Somebody new: nobody has their name or their mobile. */
const friend = (firstName = "Tom") => {
  friends += 1;
  return {
    firstName,
    lastName: unique("Fixture"),
    mobile: `+614${String(Date.now() + friends).slice(-8)}`,
  };
};
const NONE = { pay: "none", amount: null };
const bring = (
  who: CustomerPrincipal,
  to: unknown,
  guest: unknown,
  expects: unknown = NONE,
  now?: string,
) => own(who, "me.guests.bring", { to, guest, expect: expects }, now);
const toClass = (id: string) => ({ object: CLASS, id });
const visitOf = (id: string): Promise<Any> =>
  rawSql.first("SELECT * FROM core_guest_visit WHERE id = ?", id);
const placesOn = async (id: string) =>
  (await staff("record.list", {
    object: "bookings.booking",
    filter: { field: "class", op: "eq", value: id },
  }).then((page: Any) =>
    page.items.map((b: Any) => ({
      id: b.id,
      person: b.values.person,
      state: b.values.state,
      guestOf: b.values.guestOf ?? null,
    })),
  )) as { id: string; person: string; state: string; guestOf: string | null }[];
const linkOf = (url: string) => {
  const link = new URL(url);
  return { id: link.pathname.split("/").at(-1), token: link.searchParams.get("token") };
};
const confirm = (url: string, birthDate: string, more: Record<string, unknown> = {}) =>
  run<Any>(
    "guest.visit.confirm",
    {
      ...linkOf(url),
      firstName: "Tom",
      lastName: unique("Fixture"),
      email: `${unique("tom")}@guests.test`.toLowerCase(),
      birthDate,
      ...more,
    },
    outside({ kind: "public" }),
  );
/** Born so many years ago today. */
const aged = (years: number) => {
  const born = new Date();
  born.setUTCFullYear(born.getUTCFullYear() - years);
  return born.toISOString().slice(0, 10);
};
const mayCome = (personId: string, now: string) =>
  staff("door.may", { personId, asked: "desk" }, now);

beforeAll(async () => {
  admin = await createAdmin();
  await setPreset("balanced");
  await refreshSchemaRegistry(db.query);
  for (const id of ["bookings", "memberships"]) {
    await staff("extension.install", { id, shipped: true });
  }
  await refreshSchemaRegistry(db.query);
  await staff("order.settings.update", { currency: "AUD" });
  boxing = await create(TYPE, { name: unique("Boxing"), dropInPrice: 25 });
  plan = await createMonthlyPlan(context(), {
    title: unique("Unlimited "),
    price: 60,
    status: "on_sale",
    covers: ["classes"],
  });
}, 120_000);

describe("a class", () => {
  it("books both places or neither, and gives both up together", async () => {
    await rules();
    const priya = await member();
    const one = await klass(at(3, 9), { places: 1 });
    expect(await refusal(bring(priya, toClass(one), friend()))).toMatchObject({
      message: "There are not enough places left",
    });
    expect(await placesOn(one)).toEqual([]);

    const two = await klass(at(3, 11), { places: 2 });
    const done = await bring(priya, toClass(two), friend());
    const tom = (await visitOf(done.id)).person_id as string;
    const places = await placesOn(two);
    expect(places).toHaveLength(2);
    expect(places).toContainEqual(
      expect.objectContaining({ person: tom, state: "booked", guestOf: priya.personId }),
    );
    expect(await valuesOf(CLASS, two)).toMatchObject({ taken: 2, available: 0 });

    const hers = places.find((p) => p.person === priya.personId)?.id;
    expect(await own(priya, "x.bookings.cancel", { bookingId: hers })).toMatchObject({
      result: "preview",
      message: expect.stringContaining("Tom's place goes too"),
    });
    await own(priya, "x.bookings.cancel", { bookingId: hers, confirm: true });
    await runGuestsDue(db, {});
    expect((await placesOn(two)).map((p) => p.state)).toEqual(["cancelled", "cancelled"]);
    expect((await visitOf(done.id)).state).toBe("cancelled");
  });

  it("refuses a fourth visit in a year, whoever brings them, and at the door", async () => {
    await rules();
    const tom = friend();
    const members = [await member(), await member("leo"), await member("ava"), await member("nia")];
    const starts = [at(3, 7), at(4, 7), at(5, 7), at(6, 7)];
    const visits: Any[] = [];
    for (const [i, who] of members.slice(0, 3).entries()) {
      visits.push(await bring(who, toClass(await klass(starts[i] as string)), tom));
    }
    const last = await klass(starts[3] as string);
    expect(await refusal(bring(members[3] as CustomerPrincipal, toClass(last), tom))).toMatchObject(
      {
        message: "Tom has been 3 times this year. Tom can join, or buy a visit.",
        details: { rule: "guest_times", times: 3 },
      },
    );
    expect(await placesOn(last)).toEqual([]);
    // Staff are told the same, and may let them past it.
    expect(
      await own(members[3] as CustomerPrincipal, "x.bookings.book", { classId: last }),
    ).toMatchObject({ result: "booked" });
    const desk = { memberId: members[3]?.personId, to: toClass(last), guest: tom };
    expect((await refusal(staff("guest.bring", desk))).details).toMatchObject({
      rule: "guest_times",
    });
    const past = await staff("guest.bring", {
      ...desk,
      anyway: { rules: ["guest_times"], reason: "Coming with a tour" },
    });
    expect((await visitOf(past.id)).passed).toEqual(["guest_times"]);
    // The limit is made smaller: the third they had booked is stopped at the door.
    await rules({ same: { month: null, year: 2, ever: null } });
    const third = (await visitOf(visits[2].id)).person_id as string;
    const now = later(starts[2] as string, -5 * 60_000);
    await staff("visit.checkIn", { personId: members[2]?.personId }, now);
    expect(await mayCome(third, now)).toMatchObject({
      comeIn: false,
      reason: { code: "guest_limit" },
    });
  });

  it("holds two limits at once: 2 a month and 6 a year", async () => {
    await rules({ same: { month: 2, year: 6, ever: null }, memberThere: false });
    const [tom, priya] = [friend(), await member()];
    // Three days of one calendar month, in the next 60 days.
    const first = new Date();
    const day = (n: number) =>
      new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, n, 9)).toISOString();
    // Each is booked the day before: classes open for booking a week ahead.
    const onDay = async (n: number) =>
      bring(priya, toClass(await klass(day(n))), tom, NONE, later(day(n), -DAY));
    await onDay(3);
    await onDay(4);
    expect((await refusal(onDay(5))).details).toMatchObject({
      rule: "guest_times",
      period: "month",
      times: 2,
    });
  });

  it("gives one friend's last visit to one of two members who ask at once", async () => {
    await rules({ same: { month: null, year: 1, ever: null } });
    const [priya, nia] = [await member(), await member("nia")];
    const [a, b] = [await klass(at(4, 12)), await klass(at(5, 12))];
    const tom = friend();
    const both = await Promise.allSettled([
      bring(priya, toClass(a), tom),
      bring(nia, toClass(b), tom),
    ]);
    expect(both.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
    expect([...(await placesOn(a)), ...(await placesOn(b))]).toHaveLength(2);
  });

  it("is not for a member on hold", async () => {
    await rules();
    const priya = await member();
    await staff("person.hold.start", { personId: priya.personId });
    const id = await klass(at(4, 14));
    expect((await refusal(bring(priya, toClass(id), friend()))).details).toMatchObject({
      rule: "on_hold",
    });
    expect(await placesOn(id)).toEqual([]);
  });

  it("charges the class's casual price once they came", async () => {
    await rules({ price: "casual" });
    const priya = await member();
    const starts = at(4, 16);
    const id = await klass(starts);
    const check = await own(priya, "me.guests.check", { to: toClass(id) });
    expect(check).toMatchObject({ cost: { pay: "price", amount: 2500, currency: "AUD" } });
    const done = await bring(priya, toClass(id), friend(), { pay: "price", amount: 2500 });
    const owed = () =>
      rawSql.all("SELECT amount FROM core_pending_charge WHERE occasion = ?", `guest:${done.id}`);
    await runGuestsDue(db, clock(later(starts, 2 * HOUR)));
    expect(await owed()).toEqual([]);
    await runGuestsDue(db, clock(later(starts, 4 * HOUR)));
    expect((await owed()).map((o: Any) => Number(o.amount))).toEqual([2500]);
  });
});

describe("a class that changes, or the member's place on it", () => {
  it("says the guest's place goes too before the member changes to another class, and then it does", async () => {
    await rules();
    const priya = await member();
    const [one, other] = [await klass(at(3, 6)), await klass(at(4, 6))];
    const done = await bring(priya, toClass(one), friend());
    const hers = (await placesOn(one)).find((p) => p.person === priya.personId)?.id;
    expect(await own(priya, "x.bookings.changeOptions", { bookingId: hers })).toMatchObject({
      result: "options",
      guests: ["Tom"],
    });
    await own(priya, "x.bookings.change", { bookingId: hers, toClassId: other });
    await runGuestsDue(db, {});
    expect((await placesOn(one)).map((p) => p.state).sort()).toEqual(["cancelled", "moved"]);
    expect(await placesOn(other)).toHaveLength(1);
    expect((await visitOf(done.id)).state).toBe("cancelled");
  });

  it("takes the visit to the class's new time, at the door too", async () => {
    await rules();
    const [priya, was, now] = [await member(), at(3, 5), at(4, 5)];
    const one = await klass(was);
    const done = await bring(priya, toClass(one), friend());
    const tom = (await visitOf(done.id)).person_id as string;
    await confirm(done.link.url, aged(30));
    await staff("record.update", {
      object: CLASS,
      id: one,
      values: { startsAt: now, endsAt: later(now, HOUR) },
    });
    // At the old time there is no visit; at the new one it waits only for the member.
    expect(await mayCome(tom, was)).toMatchObject({ comeIn: false });
    expect((await mayCome(tom, was)).reason.code).not.toBe("guest_member");
    expect(await mayCome(tom, now)).toMatchObject({ reason: { code: "guest_member" } });
    await staff("visit.checkIn", { personId: priya.personId }, now);
    expect(await mayCome(tom, now)).toMatchObject({ comeIn: true });
    await runGuestsDue(db, {});
    expect(Date.parse((await visitOf(done.id)).starts_at)).toBe(Date.parse(now));
  });

  it("does not let staff move a guest's place on its own", async () => {
    await rules();
    const priya = await member();
    const [one, other] = [await klass(at(5, 6)), await klass(at(6, 6))];
    await bring(priya, toClass(one), friend());
    const toms = (await placesOn(one)).find((p) => p.guestOf)?.id;
    expect(await staff("x.bookings.move", { bookingId: toms, toClassId: other })).toMatchObject({
      result: "refused",
      reason: "guest",
    });
    expect(await placesOn(other)).toEqual([]);
  });
});

describe("a place given away, a suspension and a pause", () => {
  const MINUTE = 60_000;
  const soon = () => new Date(Date.now() + 30 * MINUTE).toISOString();
  /** A class whose places go five minutes before it starts. */
  const strict = async (startsAt: string) =>
    klass(startsAt, {
      classType: await create(TYPE, {
        name: unique("Strict"),
        dropInPrice: 25,
        giveAwayMinutes: 5,
      }),
    });
  const atFive = (startsAt: string) => clock(later(startsAt, -5 * MINUTE));
  const offMail = (visit: string) =>
    rawSql.all("SELECT what FROM core_guest_mail WHERE visit_id = ? AND what <> 'link'", visit);

  it("goes for a late guest as for anybody, and is theirs again when staff let them in", async () => {
    await rules();
    const [priya, starts] = [await member(), soon()];
    const id = await strict(starts);
    const done = await bring(priya, toClass(id), friend());
    await runTimedMovesDue(db, atFive(starts));
    await runGuestsDue(db, atFive(starts));
    expect((await placesOn(id)).map((p) => p.state)).toEqual(["given_away", "given_away"]);
    expect(await visitOf(done.id)).toMatchObject({ state: "cancelled", cancelled_why: "late" });
    expect(await offMail(done.id)).toEqual([{ what: "off_member" }]);

    const toms = (await placesOn(id)).find((p) => p.guestOf)?.id;
    expect(await staff("x.bookings.letBackIn", { bookingId: toms })).toMatchObject({
      result: "in",
    });
    expect(await visitOf(done.id)).toMatchObject({
      state: "came",
      cancelled_at: null,
      settled_at: null,
    });
    // Nobody ticked the member in, and the guest who is there keeps their place.
    await runGuestsDue(db, atFive(starts));
    expect((await visitOf(done.id)).state).toBe("came");
  });

  it("gives back the pass's visit with the place, and takes it again when they are let in", async () => {
    const passTypeId = await create("memberships.passtype", {
      title: unique("Pack "),
      price: 50,
      uses: 5,
      validDays: 60,
      status: "on_sale",
    });
    await rules({ price: "no", passes: [`memberships.passtype:${passTypeId}`] });
    const { principal: nia } = await newCustomer(context(), "nia");
    const { passId } = await staff("x.memberships.givePass", {
      personId: nia.personId,
      passTypeId,
      reason: "Test",
    });
    const left = async () => (await valuesOf("memberships.pass", passId)).left;
    const starts = soon();
    const id = await strict(starts);
    const done = await bring(nia, toClass(id), friend(), { pay: "pass", amount: null });
    expect(await left()).toBe(3);
    await runTimedMovesDue(db, atFive(starts));
    expect(await left()).toBe(5);
    const toms = (await placesOn(id)).find((p) => p.guestOf)?.id;
    await staff("x.bookings.letBackIn", { bookingId: toms });
    expect(await left()).toBe(4);
    expect((await visitOf(done.id)).state).toBe("came");
  });

  it("stays with a guest who is in when the member's own place goes", async () => {
    await rules({ memberThere: false });
    const [priya, starts] = [await member(), soon()];
    const id = await strict(starts);
    const done = await bring(priya, toClass(id), friend());
    const toms = (await placesOn(id)).find((p) => p.guestOf)?.id;
    await staff("record.update", {
      object: "bookings.booking",
      id: toms,
      values: { state: "attended" },
    });
    await runTimedMovesDue(db, atFive(starts));
    await runGuestsDue(db, atFive(starts));
    const places = await placesOn(id);
    expect(places.find((p) => p.guestOf)?.state).toBe("attended");
    expect(places.find((p) => !p.guestOf)?.state).toBe("given_away");
    expect((await visitOf(done.id)).state).toBe("came");
  });

  it("goes with a booking lost in a suspension, and nobody suspended brings anyone", async () => {
    await rules({ memberThere: false });
    const priya = await member();
    const [one, other] = [await klass(at(3, 7)), await klass(at(4, 7))];
    const done = await bring(priya, toClass(one), friend());
    const tom = (await visitOf(done.id)).person_id as string;
    await confirm(done.link.url, aged(30));
    const chosen = {
      personId: priya.personId,
      does: "suspend",
      until: at(8, 0).slice(0, 10),
      bookings: "lose",
    };
    const shown = await staff("warning.preview", chosen);
    await staff("warning.give", {
      ...chosen,
      bookingIds: shown.bookings.map((b: Any) => b.id),
      message: shown.message,
    });
    // Until the minute step has followed it, the door stops the guest too.
    expect((await mayCome(tom, at(3, 7))).reason.code).toBe("guest_member");
    await runGuestsDue(db, {});
    expect((await placesOn(one)).map((p) => p.state).sort()).toEqual(["cancelled", "lost"]);
    expect((await visitOf(done.id)).state).toBe("cancelled");
    expect((await refusal(bring(priya, toClass(other), friend()))).details).toMatchObject({
      rule: "on_hold",
    });
  });
});

describe("the door", () => {
  it("opens for a guest only while the member is there", async () => {
    await rules();
    const [priya, starts] = [await member(), at(3, 15)];
    const done = await bring(priya, toClass(await klass(starts)), friend());
    const tom = (await visitOf(done.id)).person_id as string;
    const now = later(starts, -5 * 60_000);
    // They say who they are first, on their own link.
    expect(await mayCome(tom, now)).toMatchObject({ reason: { code: "birth_date_needed" } });
    await confirm(done.link.url, aged(30));
    expect(await mayCome(tom, now)).toMatchObject({
      comeIn: false,
      reason: { code: "guest_member" },
    });
    await staff("visit.checkIn", { personId: priya.personId }, now);
    expect(await mayCome(tom, now)).toMatchObject({ comeIn: true });
    expect(await mayCome(tom, later(now, 4 * HOUR))).toMatchObject({ comeIn: false });
  });

  it("refuses a 13-year-old where the youngest is 14, on their own link", async () => {
    await rules({ youngest: 14 });
    const priya = await member();
    const done = await bring(priya, toClass(await klass(at(3, 17))), friend());
    expect(await refusal(confirm(done.link.url, aged(13)))).toMatchObject({
      message: "Guests are 14 and over.",
      details: { rule: "guest_age" },
    });
    expect((await visitOf(done.id)).ready_at).toBeNull();
    await confirm(done.link.url, aged(30));
    expect((await visitOf(done.id)).ready_at).not.toBeNull();
  });
});

describe("a room set to once ever", () => {
  it("takes somebody once, inside the member's booking, and says they can buy their own", async () => {
    const { roomId } = await staff("x.bookings.roomSave", {
      name: "Recovery room",
      location: MAIN_LOCATION_ID,
      bookable: true,
      most: 4,
      mostDay: null,
      backToBack: true,
      lengths: [{ minutes: 60, price: 20, otherPrice: 30 }],
    });
    await rules({
      same: { month: null, year: null, ever: null },
      things: [{ object: ROOM, id: roomId, may: true, same: { month: null, year: null, ever: 1 } }],
    });
    const priya = await member();
    const book = async (startsAt: string, people: number) =>
      (await own(priya, "x.bookings.bookRoom", { roomId, startsAt, people, payThere: true }))
        .roomBookingId as string;
    const tom = friend();
    const alone = await book(at(3, 10), 1);
    const ROOMS = { pay: "room", amount: null };
    expect(
      (await refusal(bring(priya, { object: ROOM_BOOKING, id: alone }, tom, ROOMS))).details,
    ).toMatchObject({ rule: "guest_room" });
    const first = await book(at(4, 10), 2);
    await bring(priya, { object: ROOM_BOOKING, id: first }, tom, ROOMS);
    // Whose place goes if it is cancelled or moved, said with the booking itself.
    const { rooms } = await own(priya, "x.bookings.myRooms", {});
    expect(rooms.map((r: Any) => [r.id, r.guests])).toEqual([
      [alone, []],
      [first, ["Tom"]],
    ]);
    const second = await book(at(5, 10), 2);
    expect(
      await refusal(bring(priya, { object: ROOM_BOOKING, id: second }, tom, ROOMS)),
    ).toMatchObject({
      message: "Tom has been to Recovery room once as a guest. Tom can join, or buy a visit.",
      details: { rule: "guest_times", period: "ever" },
    });
    // Their own class is another matter: the room's limit is the room's.
    await bring(priya, toClass(await klass(at(6, 10))), tom);
  });
});

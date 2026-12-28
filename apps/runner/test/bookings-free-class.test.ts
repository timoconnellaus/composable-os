// Stage 187 (ADR 2470) on the shipped Bookings pack, real Postgres and the real sandbox: a free
// first class booked on the website. Cloudflare's Turnstile is a stand-in.
//   - off until the business turns it on; then only the class types it chose, so many a class;
//   - no card: the booking is real, holds a place, spends nothing and is marked free;
//   - once a person: a new address with the same mobile, or the same name and birthday, is refused
//     without saying what matched, and two forms at once give one;
//   - somebody who has been is not new; a cancel in time gives it back;
//   - under 18, a parent or guardian books; it can be for people nearby only;
//   - somebody on hold or suspended is refused in the same words, whichever detail finds them;
//   - on the day it is a booking like any other: it opens the door, its place can go to somebody
//     else, and staff can let them in;
//   - what they said about offers is on the register, and they may sign in.
import {
  type ActingUser,
  type CustomerPrincipal,
  type InvocationContext,
  type OutsideInvocationContext,
  refreshSchemaRegistry,
  runTimedMovesDue,
  TURNSTILE_VERIFY_URL,
} from "@composable-os/core";
import { env } from "@composable-os/db/testing/env";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { setPreset } from "./automation-fixture.ts";
import { rawSql } from "./database.ts";
import { createAdmin, db, newCustomer, run, unique } from "./helpers.ts";
import { gymHost as shippedHost } from "./pack-files.ts";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const CLASS = "bookings.class";
const BOOKING = "bookings.booking";
const FIRST_VISIT = /It is for a first visit/;

let admin: ActingUser;
const staff = (): InvocationContext => ({
  actor: "human",
  user: admin,
  origin: { surface: "ui" },
  db,
  extensionHost: shippedHost,
});
const guest: OutsideInvocationContext = {
  principal: { kind: "public" },
  db,
  extensionHost: shippedHost,
};
const as = (principal: CustomerPrincipal): OutsideInvocationContext => ({ ...guest, principal });
const create = async (object: string, values: Record<string, unknown>) =>
  (await run<{ id: string }>("record.create", { object, values }, staff())).id;
const settings = (values: Record<string, unknown>) =>
  run("extensionSettings.update", { extension: "bookings", values }, staff());
async function klass(type: string, startsIn = 2 * DAY, places = 10): Promise<string> {
  const startsAt = new Date(Date.now() + startsIn).toISOString();
  return create(CLASS, {
    classType: type,
    startsAt,
    endsAt: new Date(Date.parse(startsAt) + HOUR).toISOString(),
    timezone: "UTC",
    places,
  });
}

let mobiles = 0;
const mobile = () => `0491 57${String(++mobiles).padStart(1, "0")} ${String(100 + mobiles)}`;
interface Typed {
  name: string;
  email: string;
  mobile: string;
  birthDate: string;
}
const someone = (over: Partial<Typed> = {}): Typed => ({
  name: `${unique("Mia")} Reid`,
  email: `${unique("mia")}@free.test`.toLowerCase(),
  mobile: mobile(),
  birthDate: "1994-03-02",
  ...over,
});
interface Listed {
  on: boolean;
  mine: boolean;
  classes: { id: string }[];
  asks: { postcode: boolean; birthDate: boolean };
  offers: string;
  shown: string | null;
}
const listed = (ctx: OutsideInvocationContext = guest) =>
  run<Listed>("x.bookings.freeClasses", {}, ctx);
let shown: string;
interface Answer {
  result: "booked" | "refused";
  reason?: string;
  field?: string | null;
  message?: string;
}
const book = (classId: string, typed: Partial<Typed>, more: Record<string, unknown> = {}) =>
  run<Answer>(
    "x.bookings.bookFree",
    { classId, ...typed, offers: false, shown, turnstileToken: unique("token"), ...more },
    guest,
  );
const bookingsOf = async (classId: string) =>
  (
    await run<{ items: { id: string; values: Record<string, unknown> }[] }>(
      "record.list",
      { object: BOOKING, filter: { field: "class", op: "eq", value: classId } },
      staff(),
    )
  ).items;

const runnerEnv = env as unknown as { TURNSTILE_SECRET_KEY?: string };
const realFetch = globalThis.fetch;
let intro: string;
let strength: string;

beforeAll(async () => {
  runnerEnv.TURNSTILE_SECRET_KEY = "a-stand-in-secret";
  const seen = new Set<string>();
  // As Cloudflare: a token passes once.
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    if (String(input instanceof Request ? input.url : input) !== TURNSTILE_VERIFY_URL) {
      return realFetch(input, init);
    }
    const body =
      init?.body instanceof FormData ? init.body : new URLSearchParams(String(init?.body));
    const token = String(body.get("response"));
    const success = !seen.has(token);
    seen.add(token);
    return Response.json({ success });
  }) as typeof fetch;
  admin = await createAdmin();
  await setPreset("balanced");
  await refreshSchemaRegistry(db.query);
  await run("extension.install", { id: "bookings", shipped: true }, staff());
  await refreshSchemaRegistry(db.query);
  intro = await create("bookings.classtype", { name: unique("Intro"), freeFirst: true });
  strength = await create("bookings.classtype", { name: unique("Strength") });
}, 180_000);
afterAll(() => {
  runnerEnv.TURNSTILE_SECRET_KEY = "";
  globalThis.fetch = realFetch;
});

describe("a free first class", () => {
  it("is off until the business turns it on, and then only what it chose", async () => {
    const [chosen, other] = [await klass(intro), await klass(strength)];
    expect(await listed()).toMatchObject({ on: false, classes: [], shown: null });
    await settings({ freeClass: "chosen" });
    const open = await listed();
    expect(open.on).toBe(true);
    const ids = open.classes.map((c) => c.id);
    expect(ids).toContain(chosen);
    expect(ids).not.toContain(other);
    shown = open.shown as string;
    // Sent at once, it was not filled in by a person: asked to press again, and nothing is booked.
    expect(await book(chosen, someone())).toMatchObject({ reason: "intake_again" });
    await new Promise((resolve) => setTimeout(resolve, 3_100));
    expect(await book(other, someone())).toMatchObject({ reason: "none_left" });
  });

  it("books a real place for a new person, with nothing owed", async () => {
    const id = await klass(intro);
    const typed = someone();
    expect(await book(id, typed, { offers: true })).toEqual({ result: "booked" });
    const [made, ...more] = await bookingsOf(id);
    expect(more).toEqual([]);
    expect(made?.values).toMatchObject({ state: "booked", free: true, paidOtherwise: true });
    const person = await rawSql.first<Record<string, unknown>>(
      `SELECT p.id, p.display_name, b.birth_date::text AS birth_date,
        (SELECT count(*)::int FROM core_customer_invite i WHERE i.email = e.email) AS invited
       FROM core_person_emails e JOIN core_person p ON p.id = e.person_id
       LEFT JOIN core_person_birth_date b ON b.person_id = p.id WHERE e.email = ?`,
      typed.email,
    );
    expect(person).toMatchObject({
      id: made?.values.person,
      display_name: typed.name,
      birth_date: typed.birthDate,
      invited: 1,
    });
    const offers = await run<{ items: Record<string, unknown>[] }>(
      "contact.offers",
      { personIds: [person?.id] },
      staff(),
    );
    expect(offers.items).toEqual([
      expect.objectContaining({ answer: "yes", from: "“Free class” form" }),
    ]);
  });

  it("is once a person, whoever they say they are the second time", async () => {
    const [first, second] = [await klass(intro), await klass(intro)];
    const typed = someone();
    await book(first, typed);
    for (const again of [
      someone({ email: typed.email.replace("@", "+again@") }),
      someone({ mobile: typed.mobile }),
      someone({ name: typed.name.toUpperCase() }),
    ]) {
      const refused = await book(second, again);
      expect(refused).toMatchObject({ result: "refused", reason: "first_visit", field: null });
      expect(refused.message).toMatch(FIRST_VISIT);
    }
    expect(await bookingsOf(second)).toEqual([]);
    // The same mobile, and another date of birth where one is held: a family's, so not the same.
    expect(await book(second, someone({ mobile: typed.mobile, birthDate: "1961-07-09" }))).toEqual({
      result: "booked",
    });
  });

  it("gives one when two forms are sent at once, and holds the places in a class that go free", async () => {
    const [a, b] = [await klass(intro), await klass(intro)];
    const typed = someone();
    const both = await Promise.all([book(a, typed), book(b, someone({ mobile: typed.mobile }))]);
    expect(both.map((one) => one.result).filter((r) => r === "booked")).toHaveLength(1);
    const full = await klass(intro);
    const three = await Promise.all([1, 2, 3].map(() => book(full, someone())));
    expect(three.filter((one) => one.result === "booked")).toHaveLength(2);
    expect(await bookingsOf(full)).toHaveLength(2);
    expect((await listed()).classes.map((c) => c.id)).not.toContain(full);
  });

  it("isn't for someone who has been, and is theirs again when cancelled in time", async () => {
    const id = await klass(intro);
    const member = await newCustomer(staff(), "Ava", { domain: "free.test" });
    const me = as(member.principal);
    expect(await listed(me)).toMatchObject({ on: true, mine: true, asks: { birthDate: true } });
    await run("x.bookings.bookFree", { classId: id, birthDate: "1990-01-01" }, me);
    expect(await listed(me)).toMatchObject({ mine: false, classes: [] });
    const [mine] = await bookingsOf(id);
    expect(
      await run(
        "x.bookings.cancel",
        { bookingId: mine?.id, confirm: true, expect: "cancelled" },
        me,
      ),
    ).toMatchObject({ result: "cancelled" });
    expect(await listed(me)).toMatchObject({ mine: true, asks: { birthDate: false } });

    // They came to one as anybody does: they are not new any more.
    const past = await klass(strength, 30 * 60_000);
    const desk = await run<{ bookingId: string }>(
      "x.bookings.bookFor",
      { classId: past, personId: member.principal.personId, paidAtDesk: true },
      staff(),
    );
    await run(
      "record.update",
      { object: BOOKING, id: desk.bookingId, values: { state: "attended" } },
      staff(),
    );
    expect(await run("x.bookings.bookFree", { classId: id }, me)).toMatchObject({
      reason: "had",
      message: "You've had your free class. Here's what's next.",
    });
  });

  it("counts what was typed, for somebody the gym knows only by an email", async () => {
    const [first, second] = [await klass(intro), await klass(intro)];
    const typed = someone();
    const personId = (
      await run<{ id: string }>(
        "person.create",
        { displayName: "Newsletter reader", emails: [{ email: typed.email, primary: true }] },
        staff(),
      )
    ).id;
    expect(await book(first, typed)).toEqual({ result: "booked" });
    const [made] = await bookingsOf(first);
    expect(made?.values.person).toBe(personId);
    // Kept as codes, and nothing a stranger typed is on the person.
    expect(made?.values.freeGiven).toMatch(/^[0-9a-f]{64}( [0-9a-f]{64}){2}$/);
    const held = await rawSql.first<Record<string, unknown>>(
      `SELECT p.display_name, (SELECT count(*)::int FROM core_person_phones n WHERE n.person_id = p.id) AS phones,
        (SELECT count(*)::int FROM core_person_birth_date b WHERE b.person_id = p.id) AS born
       FROM core_person p WHERE p.id = ?`,
      personId,
    );
    expect(held).toEqual({ display_name: "Newsletter reader", phones: 0, born: 0 });
    for (const again of [
      someone({ mobile: typed.mobile }),
      someone({ mobile: `+61 ${typed.mobile.slice(1)}` }),
      someone({ name: typed.name }),
    ]) {
      expect(await book(second, again)).toMatchObject({ reason: "first_visit", field: null });
    }
    expect(await bookingsOf(second)).toEqual([]);
  });

  it("goes by the date of birth on file, and says nothing of it", async () => {
    const id = await klass(intro);
    const child = await newCustomer(staff(), "Leo", { domain: "free.test" });
    const born = `${new Date().getUTCFullYear() - 15}-01-01`;
    await run(
      "person.birthDate.set",
      { personId: child.principal.personId, birthDate: born },
      staff(),
    );
    const refused = await book(id, someone({ email: child.email }));
    expect(refused).toMatchObject({ reason: "first_visit", field: null });
    expect(refused.message).toMatch(FIRST_VISIT);
    expect(await bookingsOf(id)).toEqual([]);
  });

  it("isn't had for a class whoever asks can't see", async () => {
    const hidden = await create("bookings.classtype", {
      name: unique("Off the website"),
      freeFirst: true,
      offWebsite: true,
    });
    expect(await book(await klass(hidden), someone())).toMatchObject({ reason: "closed" });
    const id = await klass(intro);
    await settings({ timetableFor: "members" });
    expect(await book(id, someone())).toMatchObject({ reason: "closed" });
    await settings({ timetableFor: "everyone" });
    expect(await book(id, someone())).toEqual({ result: "booked" });
  });

  it("never says that somebody is booked in it already", async () => {
    const id = await klass(intro);
    const member = await newCustomer(staff(), "Priya", { domain: "free.test" });
    await run(
      "x.bookings.bookFor",
      { classId: id, personId: member.principal.personId, paidAtDesk: true },
      staff(),
    );
    const refused = await book(id, someone({ email: member.email }));
    expect(refused).toMatchObject({ reason: "first_visit", field: null });
    expect(refused.message).toMatch(FIRST_VISIT);
  });

  it("isn't for somebody on hold or suspended, whichever detail finds them, and says only that it is for a first visit", async () => {
    const id = await klass(intro);
    const week = () => new Date(Date.now() + 7 * DAY).toISOString().slice(0, 10);
    const stop = {
      hold: (personId: string) =>
        run("person.hold.start", { personId, words: "Talk to us first", until: week() }, staff()),
      suspend: async (personId: string) => {
        const chosen = { personId, does: "suspend", until: week(), bookings: "keep" };
        const { message } = await run<{ message: string }>("warning.preview", chosen, staff());
        await run("warning.give", { ...chosen, bookingIds: [], message }, staff());
      },
    };
    for (const how of [stop.hold, stop.suspend]) {
      const who = await newCustomer(staff(), "Sol", { domain: "free.test" });
      const phone = mobile();
      await run(
        "person.update",
        { id: who.principal.personId, phones: [{ number: phone, primary: true }] },
        staff(),
      );
      await how(who.principal.personId);
      for (const typed of [someone({ email: who.email }), someone({ mobile: phone })]) {
        const refused = await book(id, typed);
        expect(refused).toMatchObject({ result: "refused", reason: "first_visit", field: null });
        expect(refused.message).toMatch(FIRST_VISIT);
      }
      // Signed in, they are told as they are for any class.
      const mine = await run<Answer>(
        "x.bookings.bookFree",
        { classId: id, birthDate: "1990-01-01" },
        as(who.principal),
      );
      expect(mine.result).toBe("refused");
      expect(mine.message).not.toMatch(FIRST_VISIT);
    }
    expect(await bookingsOf(id)).toEqual([]);
  });

  it("isn't listed or booked for a class people just turn up to", async () => {
    const drop = await create("bookings.classtype", {
      name: unique("Open mat"),
      freeFirst: true,
      turnUp: true,
    });
    const id = await klass(drop);
    expect((await listed()).classes.map((c) => c.id)).not.toContain(id);
    expect((await book(id, someone())).result).toBe("refused");
    expect(await bookingsOf(id)).toEqual([]);
  });

  it("opens the door, can be given away, and staff can let them in", async () => {
    const soon = await create("bookings.classtype", {
      name: unique("Soon"),
      freeFirst: true,
      checkInOpensMinutes: 60,
      giveAwayMinutes: 10,
    });
    const id = await klass(soon, 0.4 * HOUR);
    const typed = someone();
    expect(await book(id, typed)).toEqual({ result: "booked" });
    const [made] = await bookingsOf(id);
    const personId = made?.values.person as string;
    const start = Date.now() + 0.4 * HOUR;
    const may = await run(
      "door.may",
      { personId },
      { ...staff(), clock: () => new Date(start - 5 * 60_000) },
    );
    expect(may).toMatchObject({ comeIn: true, booked: [{ id: made?.id }] });
    const giveAway = () => runTimedMovesDue(db, { clock: () => new Date(start - 9 * 60_000) });
    await giveAway();
    expect((await bookingsOf(id))[0]?.values.state).toBe("given_away");
    // Given away before the start, it wasn't had: they may have another.
    const next = await klass(intro);
    expect(await book(next, typed)).toEqual({ result: "booked" });
    expect(await run("x.bookings.letBackIn", { bookingId: made?.id }, staff())).toMatchObject({
      result: "in",
    });

    // Where the business counts it as missed, it was.
    await settings({ giveAwayCounts: true });
    try {
      const late = await klass(soon, 0.4 * HOUR);
      const other = someone();
      expect(await book(late, other)).toEqual({ result: "booked" });
      await giveAway();
      expect((await bookingsOf(late))[0]?.values.state).toBe("no_show_given");
      expect(await book(next, other)).toMatchObject({ reason: "first_visit" });
    } finally {
      await settings({ giveAwayCounts: null });
    }
  });

  it("is booked by a parent or guardian for anyone under 18, and can be for people nearby", async () => {
    const id = await klass(intro);
    const young = `${new Date().getUTCFullYear() - 12}-01-01`;
    expect(await book(id, someone({ birthDate: young }))).toMatchObject({
      reason: "adult",
      field: "birthDate",
    });
    await settings({ freeClassWho: "locals", freeClassPostcodes: "2500, 2519" });
    expect((await listed()).asks.postcode).toBe(true);
    expect(await book(id, someone(), { postcode: "3000" })).toMatchObject({
      reason: "locals",
      field: "postcode",
    });
    expect(await book(id, someone(), { postcode: " 2519 " })).toEqual({ result: "booked" });
    await settings({ freeClassWho: "new" });
  });

  it("tells a script that filled the hidden field it worked, and books nothing", async () => {
    const id = await klass(intro);
    expect(await book(id, someone(), { website: "https://spam.test" })).toEqual({
      result: "booked",
    });
    expect(await bookingsOf(id)).toEqual([]);
  });
});

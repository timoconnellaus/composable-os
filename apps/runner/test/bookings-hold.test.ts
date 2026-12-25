// Stage 146 (ADRs 2060 to 2063) on the shipped packs: Programs, Bookings and Memberships in the real
// host and sandbox. A person on hold is refused by every tool that books them, with the host's own
// sentence (book, buy, a parent, the desk, a one-to-one session, the assistant); staff book them
// anyway with a reason; a hold that cancels gives back the use and the place; a class list marks
// them, never why; what one person can book reads the class's type and its own hours.
import {
  type ActingUser,
  type CustomerPrincipal,
  type InvocationContext,
  type OutsideInvocationContext,
  refreshSchemaRegistry,
} from "@composable-os/core";
import { env } from "@composable-os/db/testing/env";
import { beforeAll, describe, expect, it } from "vitest";
import { integrationRuntime } from "../src/integrations/runtime.ts";
import { setPreset } from "./automation-fixture.ts";
import { rawSql } from "./database.ts";
import { createAdmin, createMember, db, newCustomer, run, unique } from "./helpers.ts";
import { gymHost as shippedHost } from "./pack-files.ts";

const integrations = integrationRuntime(env);
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const CLASS = "bookings.class";
const BOOKING = "bookings.booking";
const WHY = "Your last two payments failed";
const NOTE = "Fixture private note 9b1c";

let admin: ActingUser;
let yoga: string;
let boxing: string;

const staff = (extra: Partial<InvocationContext> = {}): InvocationContext => ({
  actor: "human",
  user: admin,
  origin: { surface: "ui" },
  db,
  integrations,
  extensionHost: shippedHost,
  ...extra,
});
const as = (principal: CustomerPrincipal | { kind: "public" }): OutsideInvocationContext => ({
  principal,
  db,
  integrations,
  extensionHost: shippedHost,
});
const create = async (object: string, values: Record<string, unknown>) =>
  (await run<{ id: string }>("record.create", { object, values }, staff())).id;
const get = async (object: string, id: string) =>
  (await run<{ values: Record<string, unknown> }>("record.get", { object, id }, staff())).values;
const member = async (label: string) =>
  (await newCustomer(staff(), label, { domain: "hold.test" })).principal;

async function klass(extra: Record<string, unknown> = {}, startsIn = 2 * DAY): Promise<string> {
  const startsAt = new Date(Date.now() + startsIn).toISOString();
  return create(CLASS, {
    classType: yoga,
    startsAt,
    endsAt: new Date(Date.parse(startsAt) + HOUR).toISOString(),
    timezone: "UTC",
    places: 10,
    ...extra,
  });
}
async function givePass(personId: string): Promise<string> {
  const type = await create("memberships.passtype", {
    title: unique("Pack "),
    price: 50,
    uses: 5,
    validDays: 60,
    status: "on_sale",
  });
  const given = await run<{ passId: string }>(
    "x.memberships.givePass",
    { personId, passTypeId: type, reason: "Integration test" },
    staff(),
  );
  return given.passId;
}

interface Out {
  result: string;
  bookingId?: string;
  appointmentId?: string;
  reason?: string;
  message?: string;
  until?: string | null;
  anyway?: string | null;
}
const book = (who: CustomerPrincipal, classId: string, extra: Record<string, unknown> = {}) =>
  run<Out>("x.bookings.book", { classId, ...extra }, as(who));
const bookFor = (
  personId: string,
  classId: string,
  extra: Record<string, unknown> = {},
  ctx = staff(),
) => run<Out>("x.bookings.bookFor", { classId, personId, paidAtDesk: true, ...extra }, ctx);
/** On hold for a week: every class here is inside it. */
const until = new Date(Date.now() + 7 * DAY).toISOString().slice(0, 10);
const hold = (personId: string, extra: Record<string, unknown> = {}) =>
  run<{ id: string; cancelled: number }>(
    "person.hold.start",
    { personId, until, words: WHY, note: NOTE, ...extra },
    staff(),
  );

beforeAll(async () => {
  admin = await createAdmin();
  await setPreset("balanced");
  await refreshSchemaRegistry(db.query);
  for (const id of ["bookings", "memberships"]) {
    await run("extension.install", { id, shipped: true }, staff());
  }
  await refreshSchemaRegistry(db.query);
  await run("settings.update", { timezone: "UTC" }, staff()).catch(() => undefined);
  await run(
    "order.settings.update",
    { currency: "AUD", returnOrigins: ["https://gym.test"] },
    staff(),
  );
  yoga = await create("bookings.classtype", { name: unique("Yoga"), dropInPrice: 25 });
  boxing = await create("bookings.classtype", { name: unique("Boxing") });
}, 120_000);

describe("a member on hold", () => {
  it("is refused by every tool that books them, with the one sentence", async () => {
    const [who, parent] = await Promise.all([member("held"), member("parent")]);
    await run(
      "person.link.add",
      { guardianId: parent.personId, dependantId: who.personId },
      staff(),
    );
    await Promise.all([givePass(who.personId), givePass(parent.personId)]);
    await hold(who.personId);
    const { message } = await run<{ message: string }>("me.may", {}, as(who));
    expect(message).toMatch(
      /^Bookings are on hold until \w{3} \d+ \w{3}( \d{4})?\. Your last two payments failed\. Message the/,
    );
    const id = await klass();
    const refused = { result: "refused", reason: "on_hold", message };
    expect(await book(who, id)).toMatchObject(refused);
    expect(await book(who, id, { waitlist: true })).toMatchObject(refused);
    expect(await run<Out>("x.bookings.buy", { classId: id }, as(who))).toMatchObject(refused);
    expect(await book(parent, id, { forPersonId: who.personId })).toMatchObject(refused);
    // The parent's own booking is not stopped.
    expect(await book(parent, id)).toMatchObject({ result: "booked" });
    // The desk reads that they are on hold, and that it may go past it. A pack never learns why:
    // that is on the person's page, for who may see it.
    const desk = await bookFor(who.personId, id);
    expect(desk).toMatchObject({ result: "refused", reason: "on_hold", anyway: "person_on_hold" });
    expect(message.startsWith(String(desk.message))).toBe(true);
    expect(desk.message).not.toContain(WHY);
    // Nor does the audit keep it, which an admin's AI may read.
    const kept = await rawSql.all<{ row: string }>(
      "SELECT CAST(to_jsonb(a) AS text) AS row FROM core_audit a",
    );
    expect(kept.length).toBeGreaterThan(5);
    expect(JSON.stringify(kept)).not.toContain(WHY);
  });

  it("is booked anyway by staff with a reason, never by the assistant, who is not told why", async () => {
    const who = await member("anyway");
    await hold(who.personId);
    const id = await klass();
    const ai = staff({ actor: "mcp", origin: { surface: "mcp" } });
    const told = await bookFor(who.personId, id, {}, ai);
    expect(told).toMatchObject({ result: "refused", reason: "on_hold", anyway: null });
    expect(told.message).not.toContain(WHY);
    await expect(
      bookFor(
        who.personId,
        id,
        { anyway: { rules: ["person_on_hold"], reason: "They asked" } },
        ai,
      ),
    ).rejects.toThrow("Only a person on the staff may go ahead anyway");
    await expect(
      bookFor(who.personId, id, { anyway: { rules: ["person_on_hold"] } }),
    ).rejects.toThrow("Say why you are booking them anyway");
    const made = await bookFor(who.personId, id, {
      anyway: { rules: ["person_on_hold"], reason: "Agreed at the desk" },
    });
    expect(made.result).toBe("booked");
    expect(await get(BOOKING, made.bookingId as string)).toMatchObject({
      anywayReason: "Agreed at the desk",
      anywayRules: ["person_on_hold"],
    });
    // Moving them asks again.
    const other = await klass({}, 3 * DAY);
    const moved = await run<Out>(
      "x.bookings.move",
      { bookingId: made.bookingId, toClassId: other },
      staff(),
    );
    expect(moved).toMatchObject({ result: "refused", reason: "on_hold", anyway: "person_on_hold" });
    expect(
      await run<Out>(
        "x.bookings.move",
        {
          bookingId: made.bookingId,
          toClassId: other,
          anyway: { rules: ["person_on_hold"], reason: "Still agreed" },
        },
        staff(),
      ),
    ).toMatchObject({ result: "moved" });
  });

  it("is refused a one-to-one session, and booked one anyway", async () => {
    const who = (await member("client")).personId;
    const user = await createMember();
    const service = await create("bookings.service", {
      title: unique("Personal training "),
      length: 60,
      step: 60,
    });
    const staffMemberId = await create("bookings.staffmember", {
      name: unique("Coach "),
      user: user.id,
    });
    await hold(who);
    const startsAt = new Date(Math.ceil(Date.now() / HOUR) * HOUR + 2 * DAY).toISOString();
    const input = { serviceId: service, startsAt, personId: who, staffMemberId, paidAtDesk: true };
    expect(await run<Out>("x.bookings.bookAppointment", input, staff())).toMatchObject({
      result: "refused",
      reason: "on_hold",
      anyway: "person_on_hold",
    });
    const made = await run<Out>(
      "x.bookings.bookAppointment",
      { ...input, anyway: { rules: ["person_on_hold"], reason: "A last session" } },
      staff(),
    );
    expect(made.result).toBe("booked");
    expect(await get("bookings.appointment", made.appointmentId as string)).toMatchObject({
      anywayReason: "A last session",
    });
  });

  it("whose bookings are cancelled gets the use back, and frees the place", async () => {
    const who = await member("cancelled");
    const pass = await givePass(who.personId);
    const id = await klass({ places: 1 });
    const made = await book(who, id);
    expect(made.result).toBe("booked");
    expect((await get("memberships.pass", pass)).left).toBe(4);
    const preview = await run<{ bookings: { id: string }[]; message: string }>(
      "person.hold.preview",
      { personId: who.personId, until, cancel: true },
      staff(),
    );
    expect(preview.bookings.map((b) => b.id)).toEqual([made.bookingId]);
    await hold(who.personId, { cancelBookings: [made.bookingId] });
    expect((await get(BOOKING, made.bookingId as string)).state).toBe("cancelled_by_us");
    expect((await get("memberships.pass", pass)).left).toBe(5);
    expect((await get(CLASS, id)).available).toBe(1);
  });

  it("who paid as a visitor keeps the place, and staff are told", async () => {
    const { principal, email } = await newCustomer(staff(), "visitor", { domain: "hold.test" });
    await hold(principal.personId);
    const bought = await run<{ result: string; bookingId: string; orderId: string }>(
      "x.bookings.buy",
      { classId: await klass(), email },
      as({ kind: "public" }),
    );
    // Nothing said here gives away whose address it is.
    expect(bought.result).toBe("pending");
    await run(
      "order.recordPayment",
      {
        id: bought.orderId,
        amount: 2500,
        kind: "cash",
        receivedOn: new Date().toISOString().slice(0, 10),
      },
      staff(),
    );
    expect(await get(BOOKING, bought.bookingId)).toMatchObject({
      state: "booked",
      person: principal.personId,
    });
    const told = await rawSql.first<{ n: number }>(
      "SELECT count(*) AS n FROM core_notifications WHERE title = 'Someone on hold paid as a visitor' AND body LIKE ?",
      `%${bought.orderId}%`,
    );
    expect(Number(told?.n)).toBeGreaterThan(0);
  });
});

describe("a class list", () => {
  it("marks who is on hold, never why", async () => {
    const [held, free] = await Promise.all([member("onlist"), member("fine")]);
    const id = await klass();
    await bookFor(held.personId, id);
    await bookFor(free.personId, id);
    await hold(held.personId);
    for (const name of ["classList", "roster"]) {
      const list = await run<{ bookings: { person: { id: string }; onHold: boolean | null }[] }>(
        `x.bookings.${name}`,
        { classId: id },
        staff(),
      );
      const marks = new Map(list.bookings.map((b) => [b.person.id, b.onHold]));
      expect(marks.get(held.personId)).toBe(true);
      expect(marks.get(free.personId)).toBe(false);
      expect(JSON.stringify(list)).not.toContain(WHY);
      expect(JSON.stringify(list)).not.toContain(NOTE);
    }
  });
});

describe("what one person can book", () => {
  it("only the class types staff chose, out of class types, rooms and services; anything else is one to talk to the desk about", async () => {
    const who = await member("limited");
    await givePass(who.personId);
    const { choices } = await run<{ choices: { object: string; items: { id: string }[] }[] }>(
      "person.limit.get",
      { personId: who.personId },
      staff(),
    );
    expect(choices.map((c) => c.object).sort()).toEqual([
      "bookings.classtype",
      "bookings.room",
      "bookings.service",
    ]);
    await run(
      "person.limit.set",
      { personId: who.personId, only: [{ object: "bookings.classtype", id: yoga }] },
      staff(),
    );
    expect(await book(who, await klass())).toMatchObject({ result: "booked" });
    const box = await klass({ classType: boxing }, 3 * DAY);
    expect(await book(who, box)).toMatchObject({
      result: "refused",
      reason: "limited",
      message: "Talk to the desk before you book this one.",
    });
    expect(await bookFor(who.personId, box)).toMatchObject({
      reason: "limited",
      anyway: "person_limited",
    });
    expect(
      await bookFor(who.personId, box, {
        anyway: { rules: ["person_limited"], reason: "A trial" },
      }),
    ).toMatchObject({
      result: "booked",
    });
  });

  it("on hold and under age: staff pass only the rule they were shown, one at a time", async () => {
    const who = await member("both");
    const born = `${new Date().getUTCFullYear() - 10}-01-01`;
    await run("person.birthDate.set", { personId: who.personId, birthDate: born }, staff());
    const adults = await create("bookings.classtype", { name: unique("Adults"), agesFrom: 16 });
    const id = await klass({ classType: adults });
    await hold(who.personId);
    const first = await bookFor(who.personId, id);
    expect(first).toMatchObject({ reason: "on_hold", anyway: "person_on_hold" });
    // Past the hold, the age is said, and nobody is booked yet.
    const reason = "Agreed at the desk";
    const second = await bookFor(who.personId, id, {
      anyway: { rules: ["person_on_hold"], reason },
    });
    expect(second).toMatchObject({ result: "refused", reason: "ages" });
    const made = await bookFor(who.personId, id, {
      anyway: { rules: ["person_on_hold", "ages"], reason },
    });
    expect(await get(BOOKING, made.bookingId as string)).toMatchObject({
      state: "booked",
      anywayRules: ["person_on_hold", "ages"],
      anywayReason: reason,
    });
  });
});

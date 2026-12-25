// Stage 153 (ADRs 2130 and 2131) on the shipped packs: Bookings and Memberships in the real host
// and sandbox. When booking opens for the person asking (their plan's days, or a drop-in's), each
// limit's own code and sentence, the next plan when a week's classes are used up, and that no two
// bookings at once pass a limit: two phones, a paid drop-in and a move in from a waitlist. A gym
// already running keeps two classes at the same time until it turns that off. The host's own part
// is in packages/core/test/booking-rules.test.ts.
import {
  type ActingUser,
  type CustomerPrincipal,
  type InvocationContext,
  type OutsideInvocationContext,
  refreshSchemaRegistry,
  runWaitlistDue,
} from "@composable-os/core";
import { env } from "@composable-os/db/testing/env";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { integrationRuntime } from "../src/integrations/runtime.ts";
import Runner from "../src/runner.ts";
import { setPreset } from "./automation-fixture.ts";
import { executionContext } from "./execution-context.ts";
import { createAdmin, createMonthlyPlan, db, newCustomer, run, unique } from "./helpers.ts";
import { waitDelivered } from "./jobs.ts";
import { gymHost as shippedHost } from "./pack-files.ts";

const integrations = integrationRuntime(env);
const runner = new Runner(executionContext(), env as unknown as Env);
const RETURN = "https://gym.test/account";
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const CLASS = "bookings.class";
const BOOKING = "bookings.booking";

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

/** Class settings, as a person who may change them sets them; null takes a rule away. */
const settings = (values: Record<string, unknown>) =>
  run("extensionSettings.update", { extension: "bookings", values }, staff());
const LIMITS = { mostAtOnce: null, mostInDay: null, inRowMinutes: null, overlapAllowed: true };

/** 10:00 UTC, `days` days from now: every class here is hours from a day's edge. */
const at = (days: number, hour = 10) => {
  const day = new Date(Date.now() + days * DAY).toISOString().slice(0, 10);
  return new Date(Date.parse(`${day}T00:00:00Z`) + hour * HOUR).toISOString();
};
const klass = (startsAt: string, { type = strength, places = 10 } = {}) =>
  create(CLASS, {
    classType: type,
    startsAt,
    endsAt: new Date(Date.parse(startsAt) + HOUR).toISOString(),
    timezone: "UTC",
    places,
  });

interface Booked {
  result: string;
  bookingId: string;
  reason?: string;
  message?: string;
  opensAt?: string | null;
  offer?: { planId: string; title: string };
  rules?: { code: string; message: string }[];
}
const book = (who: CustomerPrincipal, classId: string) =>
  run<Booked>("x.bookings.book", { classId }, as(who));
const buy = (who: CustomerPrincipal, classId: string) =>
  run<Booked>("x.bookings.buy", { classId, returnUrl: RETURN }, as(who));

/** The class as the timetable shows it to `who`. */
const shown = async (who: CustomerPrincipal, startsAt: string, classId: string) =>
  (
    await run<{ classes: { id: string; opensAt: string | null }[] }>(
      "x.bookings.timetable",
      { from: startsAt, to: new Date(Date.parse(startsAt) + DAY).toISOString() },
      as(who),
    )
  ).classes.find((c) => c.id === classId);

/** How many places they hold (paid for or still paying) or wait for, as the database has it. */
const live = async (who: CustomerPrincipal) => {
  const { items } = await run<{ items: { values: { state: string } }[] }>(
    "record.list",
    { object: BOOKING, filter: { field: "person", op: "eq", value: who.personId }, limit: 100 },
    staff(),
  );
  return items.filter((b) => ["booked", "waiting", "pending"].includes(b.values.state)).length;
};

/** The fake provider's page: pay. */
async function pay(url: string) {
  const paid = await runner.gatekeeperFetch(
    "payments",
    new Request(url, {
      method: "POST",
      body: new URLSearchParams({ outcome: "pay" }),
      redirect: "manual",
    }),
  );
  expect(paid.status).toBe(303);
}

type Holding = { id: string; kind: string; status: string; live: boolean };
const holdings = async (who: CustomerPrincipal) =>
  (await run<{ holdings: Holding[] }>("x.memberships.mine", {}, as(who))).holdings;

/** A member subscribed to `plan` through the fake provider; their membership's id. */
async function subscribe(who: CustomerPrincipal, plan: string): Promise<string> {
  const started = await run<{ url: string }>(
    "subscription.start",
    { plan: { object: "memberships.plan", id: plan }, returnUrl: RETURN },
    as(who),
  );
  await pay(started.url);
  await waitDelivered(
    async () => expect((await holdings(who)).find((h) => h.kind === "membership")?.live).toBe(true),
    { timeout: 20_000 },
  );
  return ((await holdings(who)).find((h) => h.kind === "membership") as Holding).id;
}

/** A pass of 20 classes, given by staff; `opensDays` is how early it books. */
async function givePass(who: CustomerPrincipal, opensDays?: number): Promise<string> {
  const type = await create("memberships.passtype", {
    title: unique("Pack "),
    price: 50,
    uses: 20,
    validDays: 60,
    status: "on_sale",
    ...(opensDays === undefined ? {} : { opensDays }),
  });
  const given = await run<{ passId: string }>(
    "x.memberships.givePass",
    { personId: who.personId, passTypeId: type, reason: "Integration test" },
    staff(),
  );
  return given.passId;
}

let strength: string;

beforeAll(async () => {
  admin = await createAdmin();
  await setPreset("balanced");
  await refreshSchemaRegistry(db.query);
  for (const id of ["bookings", "memberships"]) {
    await run("extension.install", { id, shipped: true }, staff());
  }
  await refreshSchemaRegistry(db.query);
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
  strength = await create("bookings.classtype", { name: unique("Strength"), dropInPrice: 20 });
}, 120_000);

beforeEach(() => settings(LIMITS));

describe("when booking opens for whoever asks", () => {
  it("someone on a 14 day plan books 10 days out; someone paying per class is told when it opens for them", async () => {
    const plan = await createMonthlyPlan(staff(), {
      title: unique("Unlimited "),
      price: 80,
      per: "week",
      opensDays: 14,
      trialDays: 7,
      status: "on_sale",
    });
    const holder = await member("fourteen");
    await subscribe(holder, plan);
    const dropIn = await member("perclass");
    const startsAt = at(10);
    const id = await klass(startsAt);
    const opens = new Date(Date.parse(startsAt) - 7 * DAY).toISOString();

    // On the timetable, before either presses anything.
    const theirs = Date.parse(startsAt) - 14 * DAY;
    expect((await shown(holder, startsAt, id))?.opensAt).toBe(new Date(theirs).toISOString());
    expect((await shown(dropIn, startsAt, id))?.opensAt).toBe(opens);

    for (const asked of [await book(dropIn, id), await buy(dropIn, id)]) {
      expect(asked).toMatchObject({ result: "refused", reason: "not_open", opensAt: opens });
      expect(asked.message).toMatch(/^Booking opens \w{3} \d+ \w+, 10:00 am\./);
    }
    expect(await book(holder, id)).toMatchObject({ result: "booked" });
  });

  it("at 8:00 am when a gym says so, and paying per class has its own days", async () => {
    await settings({ opensMinute: 480, payPerClassOpensDays: 3 });
    const who = await member("eight");
    const startsAt = at(5);
    const id = await klass(startsAt);
    expect((await shown(who, startsAt, id))?.opensAt).toBe(at(2, 8));
    await givePass(who);
    expect(await book(who, id)).toMatchObject({ result: "booked" });
    await settings({ opensMinute: null, payPerClassOpensDays: null });
  });
});

describe("how many", () => {
  it("each limit is refused with its own code and sentence, and staff go on past it", async () => {
    const who = await member("limits");
    await givePass(who);
    const first = await klass(at(2));
    expect((await book(who, first)).result).toBe("booked");

    await settings({ overlapAllowed: false });
    const same = await klass(at(2));
    const name = String((await get("bookings.classtype", strength)).name);
    expect(await book(who, same)).toMatchObject({
      result: "refused",
      reason: "overlap",
      message: `You're in ${name} at the same time.`,
    });

    await settings({ inRowMinutes: 15 });
    expect(await book(who, await klass(at(2, 11)))).toMatchObject({ reason: "in_row" });

    await settings({ inRowMinutes: null, mostInDay: 1 });
    expect(await book(who, await klass(at(2, 15)))).toMatchObject({
      reason: "most_in_day",
      message: "You have 1 class that day, the most in a day. Cancel one to book this.",
    });

    await settings({ mostInDay: null, mostAtOnce: 1 });
    expect(await book(who, await klass(at(3)))).toMatchObject({
      reason: "most_at_once",
      message: "You have 1 class booked, the most at once. Cancel one to book this.",
    });
    expect(await live(who)).toBe(1);

    // Staff read every rule it passes, then go on; the booking keeps which and why.
    const input = { classId: same, personId: who.personId, paidAtDesk: true };
    const asked = await run<Booked>("x.bookings.bookFor", input, staff());
    expect(asked.result).toBe("confirm");
    expect(asked.rules?.map((r) => r.code).sort()).toEqual(["most_at_once", "overlap"]);
    expect(await live(who)).toBe(1);
    const done = await run<Booked>(
      "x.bookings.bookFor",
      { ...input, anyway: { rules: ["overlap", "most_at_once"], reason: "Asked by the coach" } },
      staff(),
    );
    expect(done.result).toBe("booked");
    const kept = await get(BOOKING, done.bookingId);
    expect(kept.anywayReason).toBe("Asked by the coach");
    expect(JSON.stringify(kept.anywayRules)).toMatch(/most_at_once.*overlap|overlap.*most_at_once/);
  });

  it("a gym already running keeps two classes at the same time", async () => {
    // Nothing set: the shipped start value, which a product's setup turns off for a new gym.
    await settings({ overlapAllowed: null });
    const who = await member("running");
    await givePass(who);
    expect((await book(who, await klass(at(2)))).result).toBe("booked");
    expect((await book(who, await klass(at(2)))).result).toBe("booked");
  });

  it("two phones, and a phone beside a paid drop-in, never pass the most at once", async () => {
    await settings({ mostAtOnce: 1 });
    for (let n = 0; n < 3; n += 1) {
      const who = await member(`phones${n}`);
      await givePass(who);
      const [a, b] = [await klass(at(2)), await klass(at(3))];
      const both = await Promise.all([book(who, a), n === 2 ? buy(who, b) : book(who, b)]);
      const refusals = both.filter((r) => r.result === "refused");
      expect(refusals.map((r) => r.reason)).toEqual(["most_at_once"]);
      expect(await live(who)).toBe(1);
    }
  });

  it("a place on a waitlist counts, and moving in from it beside a new booking never passes the limit", async () => {
    await settings({ mostAtOnce: 2 });
    const [ahead, who] = [await member("ahead"), await member("waits")];
    await givePass(ahead);
    await givePass(who);
    const full = await klass(at(2), { places: 1 });
    const theirs = await book(ahead, full);
    expect(await book(who, full)).toMatchObject({ result: "waiting" });
    await run(
      "x.bookings.cancel",
      { bookingId: theirs.bookingId, confirm: true, expect: "cancelled" },
      as(ahead),
    );
    // The move in, and two more bookings, all at once: one more fits beside the place waited for.
    const [b, c] = [await klass(at(3)), await klass(at(4))];
    const [, ...asked] = await Promise.all([runWaitlistDue(db), book(who, b), book(who, c)]);
    expect(asked.map((r) => r.result).sort()).toEqual(["booked", "refused"]);
    expect(asked.find((r) => r.result === "refused")?.reason).toBe("most_at_once");
    // Whoever lost a moment's race is moved in by the next run.
    await runWaitlistDue(db);
    const { items } = await run<{ items: { values: { state: string } }[] }>(
      "record.list",
      {
        object: BOOKING,
        filter: {
          and: [
            { field: "person", op: "eq", value: who.personId },
            { field: "class", op: "eq", value: full },
          ],
        },
      },
      staff(),
    );
    expect(items.map((i) => i.values.state)).toEqual(["booked"]);
    expect(await live(who)).toBe(2);
  });
});

describe("a plan's classes used up", () => {
  it("a 2 a week member is told so and offered the plan that covers the next most", async () => {
    // A class type of its own: the plans on sale elsewhere in this file do not cover it alone.
    const type = await create("bookings.classtype", { name: unique("Boxing") });
    const plan = (title: string, uses?: number) =>
      createMonthlyPlan(staff(), {
        title,
        price: 40,
        ...(uses ? { uses } : {}),
        per: "week",
        classTypes: [type],
        trialDays: 7,
        opensDays: 21,
        status: "on_sale",
      });
    const two = await plan(unique("Two a week "), 2);
    const threeTitle = unique("Three a week ");
    const three = await plan(threeTitle, 3);
    const who = await member("two");
    await subscribe(who, two);
    // One week, whatever today is: Tuesday to Thursday of the week after next.
    const monday = 7 - ((new Date().getUTCDay() + 6) % 7) + 7;
    for (const day of [1, 2]) {
      expect((await book(who, await klass(at(monday + day), { type }))).result).toBe("booked");
    }
    expect(await book(who, await klass(at(monday + 3), { type }))).toMatchObject({
      result: "refused",
      reason: "used_up",
      message: `Your plan covers 2 a week. You've used them. See ${threeTitle}.`,
      offer: { planId: three, title: threeTitle },
    });
  });
});

describe("a class moved over another booking", () => {
  it("keeps both and tells staff who is in two at once", async () => {
    await settings({ overlapAllowed: false });
    const who = await member("moved");
    await givePass(who);
    const [a, b] = [await klass(at(2)), await klass(at(2, 14))];
    await book(who, a);
    await book(who, b);
    const move = { classId: b, date: at(2).slice(0, 10), time: "10:00", length: 60, every: false };
    type Moved = { result: string; clashes?: { personId: string }[] };
    const asked = await run<Moved>("x.bookings.classMove", move, staff());
    expect(asked).toMatchObject({ result: "confirm", clashes: [{ personId: who.personId }] });
    const done = await run<Moved>("x.bookings.classMove", { ...move, confirm: 1 }, staff());
    expect(done).toMatchObject({ result: "changed", clashes: [{ personId: who.personId }] });
    expect(await live(who)).toBe(2);
  });
});

describe("on hold, and past the gym's booking rules", () => {
  it("staff read the hold first, then the rules, and pass only what they were shown", async () => {
    await settings({ ...LIMITS, overlapAllowed: false });
    const who = await member("held");
    const first = await klass(at(2));
    const input = { classId: await klass(at(2)), personId: who.personId, paidAtDesk: true };
    await run("x.bookings.bookFor", { ...input, classId: first }, staff());
    await run(
      "person.hold.start",
      { personId: who.personId, until: at(9).slice(0, 10), words: "Ask the desk." },
      staff(),
    );
    const bookFor = (anyway?: { rules: string[]; reason?: string }, ctx = staff()) =>
      run<Booked & { anyway?: string }>(
        "x.bookings.bookFor",
        { ...input, ...(anyway ? { anyway } : {}) },
        ctx,
      );
    expect(await bookFor()).toMatchObject({
      result: "refused",
      reason: "on_hold",
      anyway: "person_on_hold",
    });
    const reason = "Agreed at the desk";
    const asked = await bookFor({ rules: ["person_on_hold"], reason });
    expect(asked.result).toBe("confirm");
    expect(asked.rules?.map((rule) => rule.code)).toEqual(["overlap"]);
    // The rules shown do not pass the hold, which was not.
    expect(await bookFor({ rules: ["overlap"] })).toMatchObject({ reason: "on_hold" });
    expect(await live(who)).toBe(1);

    const both = { rules: ["person_on_hold", "overlap"], reason };
    await expect(bookFor(both, staff({ actor: "assistant" }))).rejects.toThrow(
      "Only a person on the staff may go ahead anyway",
    );
    const done = await bookFor(both);
    expect(done.result).toBe("booked");
    const kept = await get(BOOKING, done.bookingId);
    expect(kept.anywayReason).toBe(reason);
    expect([...(kept.anywayRules as string[])].sort()).toEqual(["overlap", "person_on_hold"]);
    await settings(LIMITS);
  });
});

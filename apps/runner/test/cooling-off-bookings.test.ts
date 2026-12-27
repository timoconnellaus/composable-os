// Stage 44 step 7 (ADR 0647, the owner's decision 1) on the shipped packs: Programs, Bookings and
// Memberships in the real host, with the real payments gatekeeper and its fake provider (never a
// real one). A member cools off a membership that paid for bookings ahead: each is cancelled as the
// business's (`cancelled_by_us`), its place freed so the waiting list moves people in as usual, and
// the member's own place on a waiting list it would pay for goes too (one naming it, or naming
// nothing when they hold nothing else live). The end's own batch releases none (ADR 0647, rule F):
// the minute cron's steps do, 15 at a time and one step a minute tick, every batch well under the
// 1,000 statements. Every name and figure is invented.

import {
  type ActingUser,
  type CustomerPrincipal,
  type InvocationContext,
  type OutsideInvocationContext,
  refreshSchemaRegistry,
  runCoolOffSweep,
  runWaitlistDue,
} from "@composable-os/core";
import { flag } from "@composable-os/db";
import { env } from "@composable-os/db/testing/env";
import { beforeAll, describe, expect, it } from "vitest";
import { integrationRuntime } from "../src/integrations/runtime.ts";
import Runner, { minuteTick } from "../src/runner.ts";
import { setPreset } from "./automation-fixture.ts";
import { rawSql } from "./database.ts";
import { executionContext } from "./execution-context.ts";
import { createAdmin, createMonthlyPlan, db, newCustomer, run, unique } from "./helpers.ts";
import { waitDelivered } from "./jobs.ts";
import { gymHost as shippedHost } from "./pack-files.ts";
import { meterStatements } from "./statement-meter.ts";

const integrations = integrationRuntime(env);
const runner = new Runner(executionContext(), env as unknown as Env);
const RETURN = "https://gym.test/account";
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const ZONE = "Australia/Sydney";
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

/** The instant of a wall-clock time on a local date in ZONE. */
function local(date: string, hour: number, minute = 0): string {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  const guess = Date.UTC(y, m - 1, d, hour, minute);
  const offsetAt = (instant: number) => {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: ZONE,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    }).formatToParts(new Date(instant));
    const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
    return (
      Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute")) - instant
    );
  };
  const first = guess - offsetAt(guess);
  return new Date(guess - offsetAt(first)).toISOString();
}

/** A local date (YYYY-MM-DD) `days` after another. */
const addDays = (date: string, days: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);

/** The Monday (local date) of the week `weeks` after this one in ZONE. */
function monday(weeks: number): string {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: ZONE }).format(new Date());
  const dow = new Date(`${today}T00:00:00Z`).getUTCDay(); // 0 Sunday
  return addDays(today, -((dow + 6) % 7) + 7 * weeks);
}

async function klass(type: string, startsAt: string, places = 10): Promise<string> {
  return create(CLASS, {
    classType: type,
    startsAt,
    endsAt: new Date(Date.parse(startsAt) + HOUR).toISOString(),
    timezone: ZONE,
    places,
  });
}

type BookOut = {
  result: string;
  bookingId?: string;
  holderId?: string | null;
  position?: number | null;
  waiting?: number | null;
  reason?: string;
  detail?: string | null;
};
const book = (who: CustomerPrincipal, classId: string, extra: Record<string, unknown> = {}) =>
  run<BookOut>("x.bookings.book", { classId, ...extra }, as(who));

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

/** A pass of `uses` given by staff (a person) to a member; its id. */
async function givePass(who: CustomerPrincipal, uses = 5, validDays = 60): Promise<string> {
  const type = await create("memberships.passtype", {
    title: unique("Pack "),
    price: 50,
    uses,
    validDays,
    status: "on_sale",
  });
  const given = await run<{ passId: string }>(
    "x.memberships.givePass",
    { personId: who.personId, passTypeId: type, reason: "Integration test" },
    staff(),
  );
  return given.passId;
}

let yoga: string;
let unlimited: string;

// Every database batch the Worker sends, by size, while a probe watches.
const batches: number[] = [];
const failures: string[] = [];
let watching = false;

beforeAll(async () => {
  admin = await createAdmin();
  await setPreset("balanced");
  await refreshSchemaRegistry(db.query);
  for (const id of ["bookings", "memberships"]) {
    await run("extension.install", { id, shipped: true }, staff());
  }
  await refreshSchemaRegistry(db.query);
  await run("settings.update", { timezone: ZONE }, staff()).catch(() => undefined);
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
  yoga = await create("bookings.classtype", { name: unique("Yoga"), opensDays: 35 });
  unlimited = await createMonthlyPlan(staff(), {
    title: unique("Unlimited "),
    price: 70,
    per: "week",
    status: "on_sale",
  });
  await run(
    "extensionSettings.update",
    { extension: "memberships", values: { coolingOffDays: 14 } },
    staff(),
  );
  const original = env.DB.batch.bind(env.DB);
  // biome-ignore lint/suspicious/noExplicitAny: a probe's instrument.
  (env.DB as any).batch = async (statements: Parameters<typeof original>[0]) => {
    if (watching) batches.push(statements.length);
    try {
      return await original(statements);
    } catch (e) {
      if (watching) failures.push(`${statements.length}: ${(e as Error).message.slice(0, 200)}`);
      throw e;
    }
  };
}, 120_000);

async function subscriptionOf(personId: string) {
  return rawSql.first<{ id: string; state: string }>(
    "SELECT id, state FROM core_subscription WHERE holder_person_id = ? ORDER BY created_at DESC",
    personId,
  );
}

async function coolOffWith(n: number, extras = false) {
  const who = await member(`cool${n}`);
  await subscribe(who, unlimited);
  const sub = await subscriptionOf(who.personId);
  const week = monday(1);
  const bookings: string[] = [];
  for (let i = 0; i < n; i += 1) {
    const c = await klass(yoga, local(addDays(week, Math.floor(i / 12)), 6 + (i % 12)), 10);
    const b = await book(who, c);
    if (b.result !== "booked") throw new Error(`booking ${i}: ${JSON.stringify(b)}`);
    bookings.push(b.bookingId as string);
  }
  let full = "";
  let waitingOwn = "";
  let otherBooking = "";
  if (extras) {
    // A class of one place the member holds, and another member waiting for it with a pass.
    full = await klass(yoga, local(addDays(week, 3), 19), 1);
    bookings.push((await book(who, full)).bookingId as string);
    const other = await member("waiter");
    await givePass(other, 5);
    otherBooking = (await book(other, full)).bookingId as string;
    // The member waiting on another full class, which the membership would pay for.
    const full2 = await klass(yoga, local(addDays(week, 3), 20), 1);
    const someone = await member("someone");
    await givePass(someone, 5);
    await book(someone, full2);
    waitingOwn = (await book(who, full2)).bookingId as string;
  }
  batches.length = 0;
  failures.length = 0;
  watching = true;
  await run("subscription.coolOff", { id: sub?.id }, as(who));
  await waitDelivered(
    async () => expect((await subscriptionOf(who.personId))?.state).toBe("ended"),
    {
      timeout: 30_000,
    },
  );
  await waitDelivered(
    async () =>
      expect(
        (
          await rawSql.first<{ state: string }>(
            "SELECT state FROM core_subscription_cool_off WHERE subscription_id = ?",
            sub?.id,
          )
        )?.state,
      ).toBe("ended"),
    { timeout: 30_000 },
  );
  const endBatch = Math.max(0, ...batches);
  // The minute cron's follow-ups, until nothing is left to release.
  for (let i = 0; i < 10; i += 1) {
    const left = await rawSql.first<{ release_left: number }>(
      "SELECT release_left FROM core_subscription_cool_off WHERE subscription_id = ?",
      sub?.id,
    );
    if (!left?.release_left) break;
    await runCoolOffSweep(db, { integrations });
  }
  watching = false;
  const states = await Promise.all(bookings.map(async (b) => (await get(BOOKING, b)).state));
  const dues = await rawSql.first<{ n: number }>(
    "SELECT count(*) AS n FROM core_sellable_refund_due d JOIN core_order o ON o.id = d.order_id WHERE o.subscription_id = ?",
    sub?.id,
  );
  return {
    sub: sub?.id as string,
    states,
    dues: dues?.n ?? 0,
    endBatch,
    largest: Math.max(0, ...batches),
    failures: [...failures],
    full,
    otherBooking,
    waitingOwn,
  };
}

describe("cooling off releases the bookings ahead (the real Bookings pack)", () => {
  it("each ahead is cancelled as the business's, the waiter moves in, the member's own waiting place goes", async () => {
    const out = await coolOffWith(3, true);
    expect(out.failures).toEqual([]);
    expect(out.states).toEqual([
      "cancelled_by_us",
      "cancelled_by_us",
      "cancelled_by_us",
      "cancelled_by_us",
    ]);
    expect((await get(BOOKING, out.waitingOwn)).state).toBe("cancelled_by_us");
    expect(out.dues).toBe(1);
    // The place freed: the waiting list moves its first waiter in through the usual promotion.
    await runWaitlistDue(db, {});
    expect((await get(BOOKING, out.otherBooking)).state).toBe("booked");
    expect(out.endBatch).toBeLessThan(500);
  }, 180_000);

  it("60 ahead: none in the end's batch, all by the steps after; every batch well under the limit", async () => {
    const out = await coolOffWith(60);
    expect(out.failures).toEqual([]);
    expect(out.states.every((s) => s === "cancelled_by_us")).toBe(true);
    expect(out.dues).toBe(1);
    console.log("cooling off batches", { end: out.endBatch, largest: out.largest });
    expect(out.largest).toBeLessThan(700);
  }, 600_000);

  it("a member who holds a pass too: the waiting place naming nothing and the one naming the pass are kept; the one naming the membership goes", async () => {
    const who = await member("withpass");
    const membership = await subscribe(who, unlimited);
    const pass = await givePass(who, 5);
    const sub = await subscriptionOf(who.personId);
    const week = monday(1);
    const waitOn = async (hour: number, holderId?: string) => {
      const c = await klass(yoga, local(addDays(week, 4), hour), 1);
      const someone = await member("full");
      await givePass(someone, 5);
      await book(someone, c);
      const w = await book(who, c, holderId ? { holderId } : {});
      expect(w.result).toBe("waiting");
      return w.bookingId as string;
    };
    const unnamed = await waitOn(9);
    const namedPass = await waitOn(10, pass);
    const namedMembership = await waitOn(11, membership);
    await run("subscription.coolOff", { id: sub?.id }, as(who));
    await waitDelivered(
      async () =>
        expect(
          (
            await rawSql.first<{ state: string }>(
              "SELECT state FROM core_subscription_cool_off WHERE subscription_id = ?",
              sub?.id,
            )
          )?.state,
        ).toBe("ended"),
      { timeout: 30_000 },
    );
    for (let i = 0; i < 3; i += 1) await runCoolOffSweep(db, { integrations });
    expect((await get(BOOKING, namedMembership)).state).toBe("cancelled_by_us");
    expect((await get(BOOKING, unnamed)).state).toBe("waiting");
    expect((await get(BOOKING, namedPass)).state).toBe("waiting");
  }, 180_000);

  it("four members cooling off at once, 31 ahead each: every whole minute tick stays under 1,000 statements", async () => {
    const subs: string[] = [];
    for (let m = 0; m < 4; m += 1) {
      const who = await member(`tick${m}`);
      await subscribe(who, unlimited);
      const sub = await subscriptionOf(who.personId);
      const week = monday(1);
      for (let i = 0; i < 31; i += 1) {
        const c = await klass(yoga, local(addDays(week, Math.floor(i / 12)), 6 + (i % 12)), 10);
        const b = await book(who, c);
        if (b.result !== "booked") throw new Error(`booking ${i}: ${JSON.stringify(b)}`);
      }
      await run("subscription.coolOff", { id: sub?.id }, as(who));
      subs.push(sub?.id as string);
    }
    const states = async () =>
      await rawSql.all<{
        state: string;
        release_left: number | boolean;
        mail_state: string | null;
      }>(
        `SELECT state, release_left, mail_state FROM core_subscription_cool_off WHERE subscription_id IN (${subs.map(() => "?").join(", ")})`,
        ...subs,
      );
    await waitDelivered(
      async () => expect((await states()).every((r) => r.state === "ended")).toBe(true),
      { timeout: 60_000 },
    );
    // Every statement the scheduled invocation sends, batch statements included.
    const meter = meterStatements();
    const ticks: number[] = [];
    for (let n = 0; n < 20; n += 1) {
      meter.reset();
      const out = await minuteTick({ ...env, DB: meter.db }, new Date());
      ticks.push(meter.statements.length);
      expect(out.orders?.coolingOff?.releases ?? 0).toBeLessThanOrEqual(1);
      const rows = await states();
      if (rows.every((r) => !flag(r.release_left) && r.mail_state !== "due")) break;
    }
    const left = await states();
    expect(left.every((r) => !flag(r.release_left))).toBe(true);
    console.log("cooling off: statements a whole minute tick", { ticks, max: Math.max(...ticks) });
    // Measured 499 (ADR 0647): kept well under 1,000, so a busy minute has room.
    expect(Math.max(...ticks)).toBeLessThan(700);
  }, 600_000);
});

// A member who leaves (stage 162) loses what their plan paid for after its last day. Make-up classes
// (stage 182, ADR 2422) stand for classes they missed and paid for, so those stay.
describe("leaving, with make-up classes on", () => {
  it("what the plan paid for after the last day goes, with no make-up for it; one they have stays", async () => {
    await run(
      "extensionSettings.update",
      {
        extension: "bookings",
        values: { makeUps: "all", makeUpMinutes: 60, makeUpUseBy: "never", makeUpMost: null },
      },
      staff(),
    );
    const who = await member("leaves");
    const twice = await createMonthlyPlan(staff(), {
      title: unique("Two a week "),
      price: 50,
      uses: 2,
      per: "week",
      status: "on_sale",
    });
    await subscribe(who, twice);
    // The membership's own period is a month, so 33 days ahead is always after it.
    const day = (n: number) => new Date(Date.now() + n * DAY).toISOString();
    const missed = await book(who, await klass(yoga, day(2)));
    const { makeUp } = await run<{ makeUp: { id: string } | null }>(
      "x.bookings.cancel",
      { bookingId: missed.bookingId, confirm: true },
      as(who),
    );
    expect(makeUp?.id).toBeTruthy();
    const after = await book(who, await klass(yoga, day(33)));
    const holderId = makeUp?.id;
    const made = await book(who, await klass(yoga, day(34)), { holderId });
    expect([after.result, made.result]).toEqual(["booked", "booked"]);
    const sub = await subscriptionOf(who.personId);
    await run("subscription.cancel", { id: sub?.id }, staff());
    expect((await get(BOOKING, after.bookingId as string)).state).toBe("cancelled_by_us");
    expect(await get(BOOKING, made.bookingId as string)).toMatchObject({
      state: "booked",
      holder: holderId,
    });
    const { items } = await run<{ items: { id: string }[] }>(
      "record.list",
      { object: "bookings.makeup", filter: { field: "person", op: "eq", value: who.personId } },
      staff(),
    );
    expect(items.map((one) => one.id)).toEqual([holderId]);
  }, 60_000);
});

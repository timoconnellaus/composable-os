// Stage 164 (ADRs 2240 to 2242) on the shipped packs: Bookings and Memberships in the real host
// and sandbox. What a member reads before they cancel late and once they have, the fee on their
// next payment, their free one, a class nobody may cancel any more, the night before, the desk's
// list and letting someone off, and that a business that sets nothing keeps what it had. The
// host's own part is in packages/core/test/misses.test.ts.
import {
  type ActingUser,
  type CustomerPrincipal,
  type InvocationContext,
  type OutsideInvocationContext,
  refreshSchemaRegistry,
  runMissesDue,
  runWaitlistDue,
} from "@composable-os/core";
import { env } from "@composable-os/db/testing/env";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { integrationRuntime } from "../src/integrations/runtime.ts";
import { setPreset } from "./automation-fixture.ts";
import { rawSql } from "./database.ts";
import { createAdmin, db, newCustomer, run, unique } from "./helpers.ts";
import { gymHost as shippedHost } from "./pack-files.ts";

const integrations = integrationRuntime(env);
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const CLASS = "bookings.class";
const BOOKING = "bookings.booking";
const ZONE = "Australia/Sydney";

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

/** Class settings, as a person who may change them sets them; null takes a rule away. */
const settings = (values: Record<string, unknown>) =>
  run("extensionSettings.update", { extension: "bookings", values }, staff());
const NONE = {
  lateMinutes: 60,
  nightBeforeMinute: null,
  nightCutoffMinute: null,
  afterFree: "uses",
  payPerClassAfterFree: null,
  payPerClassCredit: null,
  lateFee: null,
  noShowFee: null,
  feesFor: "everyone",
  freeMisses: null,
  freeMissesEach: false,
  missedMost: null,
  exemptGivesBack: true,
  dropFreeMinutes: null,
};

async function member(label: string, uses = 5) {
  const who = (await newCustomer(staff(), label)).principal;
  const type = await create("memberships.passtype", {
    title: unique("Pack "),
    price: 50,
    uses,
    validDays: 60,
    status: "on_sale",
  });
  const { passId } = await run<{ passId: string }>(
    "x.memberships.givePass",
    { personId: who.personId, passTypeId: type, reason: "Integration test" },
    staff(),
  );
  return { who, left: async () => (await get("memberships.pass", passId)).left };
}

let type: string;
async function klass(inMs: number, kind = type, places = 10) {
  const startsAt = new Date(Date.now() + inMs).toISOString();
  return create(CLASS, {
    classType: kind,
    startsAt,
    endsAt: new Date(Date.parse(startsAt) + HOUR).toISOString(),
    timezone: ZONE,
    places,
  });
}

type Out = Record<string, unknown> & { result: string; bookingId?: string; message?: string };
async function booked(who: CustomerPrincipal, classId: string): Promise<string> {
  const out = await run<Out>("x.bookings.book", { classId }, as(who));
  if (out.result !== "booked") throw new Error(`Not booked: ${JSON.stringify(out)}`);
  return out.bookingId as string;
}
const cancel = (who: CustomerPrincipal, bookingId: string, extra: Record<string, unknown> = {}) =>
  run<Out>("x.bookings.cancel", { bookingId, ...extra }, as(who));
const YES = { confirm: true, expect: "late_cancelled" };
/** The minute cron's step, as it runs `inMs` from now. */
const sweep = (inMs: number) => runMissesDue(db, { clock: () => new Date(Date.now() + inMs) });
const charges = (who: CustomerPrincipal) =>
  rawSql.all<{ amount: number; state: string; title: string }>(
    "SELECT amount, state, title FROM core_pending_charge WHERE person_id = ? ORDER BY created_at",
    who.personId,
  );

beforeAll(async () => {
  admin = await createAdmin();
  await setPreset("balanced");
  await refreshSchemaRegistry(db.query);
  for (const id of ["bookings", "memberships"]) {
    await run("extension.install", { id, shipped: true }, staff());
  }
  await refreshSchemaRegistry(db.query);
  await run("settings.update", { timezone: ZONE, baseCurrency: "AUD" }, staff());
  await run("order.settings.update", { currency: "AUD" }, staff());
  type = await create("bookings.classtype", { name: unique("Strength") });
}, 180_000);
beforeEach(() => settings(NONE));

describe("a business that has set nothing", () => {
  it("a late cancel uses the class, as before: no fee, nothing counted", async () => {
    const { who, left } = await member("plain");
    const id = await booked(who, await klass(30 * MINUTE));
    const asked = await cancel(who, id);
    expect(asked).toMatchObject({ result: "preview", state: "late_cancelled", cost: "used" });
    expect(asked.message).toBe("It's 30 minutes before class. It still uses the class.");
    expect(await cancel(who, id, YES)).toMatchObject({ message: "Cancelled. It used one class." });
    await sweep(HOUR);
    expect(await get(BOOKING, id)).toMatchObject({ state: "late_cancelled", missOutcome: "used" });
    expect(await left()).toBe(4);
    expect(await charges(who)).toEqual([]);
    expect(await run("x.bookings.myMisses", {}, as(who))).toEqual({
      late: null,
      missed: null,
      tooMany: null,
    });
  });
});

describe("with a fee and a free one", () => {
  beforeEach(() => settings({ ...NONE, lateMinutes: 240, lateFee: 10, noShowFee: 20 }));

  it("says what it costs before they confirm: the free one, then $10.00, charged once", async () => {
    const { who, left } = await member("fees");
    const year = new Intl.DateTimeFormat("en", { timeZone: ZONE, year: "numeric" }).format();
    const first = await booked(who, await klass(3 * HOUR));
    expect((await cancel(who, first)).message).toBe(
      `It's 3 hours before class. This is your free one for ${year}, so there's nothing to pay. The next one is $10.00.`,
    );
    expect((await cancel(who, first, { ...YES, expectFee: 0 })).message).toBe(
      "Cancelled. Free one used.",
    );
    // Counted from the moment they cancel, before the class has started.
    const second = await booked(who, await klass(2 * HOUR));
    const asked = await cancel(who, second);
    expect(asked).toMatchObject({ cost: "fee", fee: 1000 });
    expect(asked.message).toBe(
      "It's 2 hours before class. You'll be charged $10.00, and it uses the class.",
    );
    expect((await cancel(who, second, { ...YES, expectFee: 1000 })).message).toBe(
      "Cancelled. You'll be charged $10.00.",
    );
    await sweep(4 * HOUR);
    await sweep(4 * HOUR);
    expect(await get(BOOKING, first)).toMatchObject({ state: "excused", missOutcome: "free" });
    expect(await get(BOOKING, second)).toMatchObject({ missOutcome: "fee", missFee: 10 });
    expect((await charges(who)).map((c) => Number(c.amount))).toEqual([1000]);
    expect(await left()).toBe(4);
    expect(await run("x.bookings.myMisses", {}, as(who))).toMatchObject({
      late: { allowed: 1, used: 1, year },
    });
  });

  it("never charges more than they were told", async () => {
    await settings({ freeMisses: 0 });
    const { who } = await member("told");
    const id = await booked(who, await klass(2 * HOUR));
    await cancel(who, id);
    await settings({ lateFee: 25 });
    expect(await cancel(who, id, { ...YES, expectFee: 1000 })).toMatchObject({
      result: "refused",
      reason: "changed",
    });
    expect((await get(BOOKING, id)).state).toBe("booked");
  });

  it("only members pay a fee where the business says so: a pass loses the class", async () => {
    await settings({ feesFor: "memberships", freeMisses: 0 });
    const { who } = await member("pass");
    const id = await booked(who, await klass(2 * HOUR));
    expect(await cancel(who, id)).toMatchObject({ cost: "used", fee: null });
  });

  it("a class type's own fee, and its own time before", async () => {
    const own = await create("bookings.classtype", {
      name: unique("Reformer"),
      lateMinutes: 720,
      lateFee: 0,
    });
    await settings({ freeMisses: 0 });
    const { who } = await member("own");
    const id = await booked(who, await klass(10 * HOUR, own));
    expect(await cancel(who, id)).toMatchObject({ state: "late_cancelled", cost: "used" });
  });

  it("the desk sees what was missed and lets someone off, with a reason; nobody else can", async () => {
    await settings({ freeMisses: 0 });
    const { who, left } = await member("off");
    const classId = await klass(2 * HOUR);
    const id = await booked(who, classId);
    const list = () =>
      run<{ bookings: { id: string; miss: unknown; lateSays: string | null }[] }>(
        "x.bookings.classList",
        { classId },
        staff(),
      );
    expect((await list()).bookings[0]?.lateSays).toMatch(
      /^Free cancelling ended .*\. It uses the class and charges them \$10\.00\.$/,
    );
    await cancel(who, id, YES);
    await sweep(3 * HOUR);
    const missed = await run<{ currency: string; items: Record<string, unknown>[] }>(
      "x.bookings.missed",
      { personId: who.personId },
      staff(),
    );
    expect(missed).toMatchObject({
      currency: "AUD",
      items: [{ bookingId: id, miss: { kind: "late", outcome: "fee", fee: 10 } }],
    });
    const ask = { bookingId: id, reason: "Car broke down" };
    await expect(run("x.bookings.letOff", ask, staff({ actor: "assistant" }))).rejects.toThrow();
    await expect(run("x.bookings.letOff", ask, as(who))).rejects.toThrow();
    expect(await run("x.bookings.letOff", ask, staff())).toMatchObject({
      result: "let_off",
      fee: 10,
      classBack: true,
    });
    // On a pass, with no payment coming: the order they were to pay is cancelled.
    const orders = await rawSql.all<{ state: string }>(
      "SELECT state FROM core_order WHERE person_id = ?",
      who.personId,
    );
    expect(orders.map((o) => o.state)).toEqual(["cancelled"]);
    expect(await left()).toBe(5);
    expect((await list()).bookings[0]?.miss).toMatchObject({ outcome: "let_off" });
    expect(await run("x.bookings.letOff", ask, staff())).toMatchObject({ result: "refused" });
  });
});

describe("until when", () => {
  it("nobody may cancel after it where the business says so; the desk still can", async () => {
    await settings({ lateMinutes: 240, afterFree: "no" });
    const { who } = await member("closed");
    const id = await booked(who, await klass(2 * HOUR));
    const said = await cancel(who, id);
    expect(said).toMatchObject({ result: "refused", reason: "too_late" });
    expect(said.message).toMatch(/^It can't be cancelled any more\. Cancelling closed /);
    const mine = await run<{ bookings: Record<string, unknown>[] }>("x.bookings.mine", {}, as(who));
    expect(mine.bookings[0]).toMatchObject({ cancelBy: null, cannotCancel: true });
    expect(mine.bookings[0]?.freeEnded).toBeTruthy();
    expect(await run<Out>("x.bookings.cancelFor", { bookingId: id }, staff())).toMatchObject({
      result: "late_cancelled",
    });
  });

  it("the night before, for early classes: on the timetable and on their booking alike", async () => {
    await settings({ nightBeforeMinute: 540, nightCutoffMinute: 1260 });
    const { who } = await member("night");
    // Three days on, 6:00 am in Sydney: free until 9:00 pm the night before.
    const day = new Date(Date.now() + 3 * 24 * HOUR);
    const date = new Intl.DateTimeFormat("en-CA", { timeZone: ZONE }).format(day);
    const offset =
      new Intl.DateTimeFormat("en", { timeZone: ZONE, timeZoneName: "longOffset" })
        .formatToParts(day)
        .find((p) => p.type === "timeZoneName")
        ?.value.slice(3) ?? "+10:00";
    const startsAt = new Date(`${date}T06:00:00${offset}`);
    const id = await create(CLASS, {
      classType: type,
      startsAt: startsAt.toISOString(),
      endsAt: new Date(startsAt.getTime() + HOUR).toISOString(),
      timezone: ZONE,
      places: 10,
    });
    const until = new Date(startsAt.getTime() - 9 * HOUR).toISOString();
    const shown = await run<{ class: { cancelBy: string } }>(
      "x.bookings.classGet",
      { classId: id },
      as(who),
    );
    expect(shown.class.cancelBy).toBe(until);
    await booked(who, id);
    const mine = await run<{ bookings: Record<string, unknown>[] }>("x.bookings.mine", {}, as(who));
    expect(mine.bookings[0]).toMatchObject({ cancelBy: until });
  });
});

describe("a place that came from the waitlist after free cancelling ended", {
  timeout: 60_000,
}, () => {
  /** Somebody moved in from the waitlist two hours before, who is told of a $10 fee. */
  async function movedIn(label: string) {
    const holder = await member("holds");
    const { who, left } = await member(label);
    const classId = await klass(4 * HOUR, type, 1);
    const held = await booked(holder.who, classId);
    const joined = await run<Out>("x.bookings.book", { classId }, as(who));
    expect(joined.result).toBe("waiting");
    await cancel(holder.who, held, YES);
    await runWaitlistDue(db);
    const id = joined.bookingId as string;
    const values = await get(BOOKING, id);
    expect(values.state).toBe("booked");
    return { who, left, id, classId, freeUntil: values.freeUntil as string | null };
  }
  const rules = { ...NONE, lateMinutes: 300, lateFee: 10, freeMisses: 0 };

  it("is free to give back in the time they are given, and late after it", async () => {
    await settings({ ...rules, dropFreeMinutes: 30 });
    const inTime = await movedIn("intime");
    const minutes = (Date.parse(String(inTime.freeUntil)) - Date.now()) / MINUTE;
    expect(minutes).toBeGreaterThan(28);
    expect(minutes).toBeLessThanOrEqual(30);
    const mine = await run<{ bookings: Record<string, unknown>[] }>(
      "x.bookings.mine",
      {},
      as(inTime.who),
    );
    expect(mine.bookings[0]).toMatchObject({ cancelBy: inTime.freeUntil });
    const asked = await cancel(inTime.who, inTime.id);
    expect(asked).toMatchObject({ state: "cancelled", late: false });
    expect(asked.fee ?? null).toBeNull();
    await cancel(inTime.who, inTime.id, { confirm: true, expect: "cancelled" });
    await sweep(5 * HOUR);
    expect((await get(BOOKING, inTime.id)).state).toBe("cancelled");
    expect(await inTime.left()).toBe(5);
    expect(await charges(inTime.who)).toEqual([]);

    const after = await movedIn("after");
    // As if they got in 31 minutes ago.
    await rawSql.run(
      "UPDATE x_bookings_booking SET promoted_at = ?, free_until = ? WHERE id = ?",
      new Date(Date.now() - 31 * MINUTE).toISOString(),
      new Date(Date.now() - MINUTE).toISOString(),
      after.id,
    );
    expect(await cancel(after.who, after.id)).toMatchObject({
      state: "late_cancelled",
      cost: "fee",
      fee: 1000,
    });
  });

  it("costs nothing at all where the business gives them no time of their own", async () => {
    await settings(rules);
    const { who, left, id, freeUntil } = await movedIn("notime");
    expect(freeUntil).toBeNull();
    const asked = await cancel(who, id);
    expect(asked.fee ?? null).toBeNull();
    await cancel(who, id, { confirm: true, expect: asked.state });
    await sweep(5 * HOUR);
    expect(await left()).toBe(5);
    expect(await charges(who)).toEqual([]);
  });
});

describe("too many", () => {
  it("says so before the one that stops them, then stops booking ahead", async () => {
    await settings({ lateMinutes: 240, missedMost: 2 });
    const { who } = await member("many");
    const first = await booked(who, await klass(2 * HOUR));
    await cancel(who, first, YES);
    await sweep(3 * HOUR);
    const second = await booked(who, await klass(3 * HOUR));
    expect((await cancel(who, second)).message).toContain(
      "It makes 2 missed in 30 days, so you won't be able to book ahead for 7 days.",
    );
    await cancel(who, second, YES);
    await sweep(4 * HOUR);
    // The sweep's clock ran ahead of the one their booking reads.
    await rawSql.run(
      "UPDATE core_person_stop SET starts_at = ? WHERE person_id = ?",
      new Date(Date.now() - MINUTE).toISOString(),
      who.personId,
    );
    const ahead = await run<Out>(
      "x.bookings.book",
      { classId: await klass(3 * 24 * HOUR) },
      as(who),
    );
    expect(ahead).toMatchObject({ result: "refused", reason: "on_hold" });
    expect(ahead.message).toMatch(/^2 missed in 30 days\. .*You can book ahead again on /);
  });
});

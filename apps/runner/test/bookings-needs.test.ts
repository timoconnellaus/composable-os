// Stage 157 (ADRs 2170 to 2173) on the shipped packs: Bookings, Memberships and Levels in the real
// host and sandbox. A Yellow belt can't book a Green belt class on any surface and is told what is
// needed; done, they can within the moment; a class up to Orange turns a Green belt away; a 16
// year old needs the Induction and a 30 year old does not; a class staff answer for is asked for,
// and yes books it. Without the levels pack nothing is asked, and Bookings is as it was.
import {
  type ActingUser,
  type CustomerPrincipal,
  type InvocationContext,
  type OutsideInvocationContext,
  refreshSchemaRegistry,
  runRepeatsDue,
  runWaitlistDue,
} from "@composable-os/core";
import { env } from "@composable-os/db/testing/env";
import { beforeAll, describe, expect, it } from "vitest";
import { integrationRuntime } from "../src/integrations/runtime.ts";
import { setPreset } from "./automation-fixture.ts";
import { createAdmin, createMonthlyPlan, db, newCustomer, run, unique } from "./helpers.ts";
import { levelsHost } from "./pack-files.ts";

const integrations = integrationRuntime(env);
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

let admin: ActingUser;
const base = { db, integrations, extensionHost: levelsHost };
const staff = (extra: Partial<InvocationContext> = {}): InvocationContext => ({
  actor: "human",
  user: admin,
  origin: { surface: "ui" },
  ...base,
  ...extra,
});
const as = (principal: CustomerPrincipal): OutsideInvocationContext => ({ principal, ...base });
const visitor: OutsideInvocationContext = { principal: { kind: "public" }, ...base };
const create = async (object: string, values: Record<string, unknown>) =>
  (await run<{ id: string }>("record.create", { object, values }, staff())).id;
const values = async (object: string, id: string) =>
  (await run<{ values: Record<string, unknown> }>("record.get", { object, id }, staff())).values;
const failure = async (promise: Promise<unknown>) => {
  try {
    await promise;
  } catch (error) {
    return error as { code?: string; message: string; details?: Record<string, unknown> };
  }
  throw new Error("expected a refusal");
};

const bornFor = (years: number) => {
  const at = new Date();
  at.setUTCFullYear(at.getUTCFullYear() - years);
  at.setUTCDate(at.getUTCDate() - 30);
  return at.toISOString().slice(0, 10);
};
async function person(givenName: string, years?: number): Promise<string> {
  const { id } = await run<{ id: string }>("person.create", { givenName }, staff());
  if (years) {
    await run("person.birthDate.set", { personId: id, birthDate: bornFor(years) }, staff());
  }
  return id;
}
let anyPass: string;
const give = (personId: string, passTypeId = anyPass, extra: Record<string, unknown> = {}) =>
  run<{ passId: string }>(
    "x.memberships.givePass",
    { personId, passTypeId, reason: "Integration test", ...extra },
    staff(),
  );
async function member(label: string, years?: number): Promise<CustomerPrincipal> {
  const { principal } = await newCustomer(staff(), label, { domain: "needs.test" });
  if (years) {
    const birthDate = bornFor(years);
    await run("person.birthDate.set", { personId: principal.personId, birthDate }, staff());
  }
  await give(principal.personId);
  return principal;
}

interface Out {
  result: string;
  bookingId?: string;
  reason?: string;
  message?: string;
  needs?: { from?: unknown[] };
}
const bookFor = (input: Record<string, unknown>, ctx = staff()) =>
  run<Out>("x.bookings.bookFor", input, ctx);
const book = (who: CustomerPrincipal, classId: string, extra: Record<string, unknown> = {}) =>
  run<Out>("x.bookings.book", { classId, ...extra }, as(who));
async function klass(classType: string, places = 10): Promise<string> {
  const startsAt = Date.now() + DAY + 2 * HOUR;
  return create("bookings.class", {
    classType,
    startsAt: new Date(startsAt).toISOString(),
    endsAt: new Date(startsAt + HOUR).toISOString(),
    timezone: "UTC",
    places,
  });
}

const LEVEL = "levels.level";
const SKILL = "levels.skill";
const belts: Record<string, string> = {};
let sparring: string;
let juniors: string;
let floor: string;
let induction: string;
let inductionClass: string;
let invited: string;

const atBelt = (personId: string, belt: string) =>
  run("x.levels.move", { personId, levelId: belts[belt] }, staff());
const done = (personId: string, skillId: string) =>
  run("x.levels.tickSkill", { personId, skillId }, staff());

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
  anyPass = await create("memberships.passtype", {
    title: "Twenty classes",
    price: 50,
    uses: 20,
    validDays: 120,
    status: "on_sale",
  });
}, 120_000);

it("with the levels pack left out, nothing can be needed and booking is as it was", async () => {
  expect(await run("needs.choices", {}, staff())).toEqual({ lists: [] });
  const plain = await create("bookings.classtype", { name: "Open Gym" });
  const id = await klass(plain);
  expect(await book(await member("plain"), id)).toMatchObject({ result: "booked" });
  const { class: shown } = await run<{ class: { needs: unknown } }>(
    "x.bookings.classGet",
    { classId: id },
    visitor,
  );
  expect(shown.needs).toBeNull();
});

describe("with levels", { timeout: 60_000 }, () => {
  beforeAll(async () => {
    await run("extension.install", { id: "levels", shipped: true }, staff());
    await refreshSchemaRegistry(db.query);
    const set = await create("levels.set", { name: "Belts", kind: "levels", style: "belt" });
    for (const [order, name] of ["White", "Yellow", "Orange", "Green"].entries()) {
      belts[name] = await create(LEVEL, { name: `${name} belt`, set, order });
    }
    inductionClass = await create("bookings.classtype", { name: "Gym induction" });
    const skills = await create("levels.set", { name: "Induction", kind: "skill", style: "mark" });
    induction = await create(SKILL, {
      name: "Induction",
      set: skills,
      order: 0,
      fromClass: inductionClass,
    });
    sparring = await create("bookings.classtype", {
      name: "Sparring",
      dropInPrice: 25,
      needs: { items: [{ of: LEVEL, id: belts.Green }] },
    });
    juniors = await create("bookings.classtype", {
      name: "Colours",
      needs: { items: [{ of: LEVEL, id: belts.White, upTo: belts.Orange }] },
    });
    floor = await create("bookings.classtype", {
      name: "Gym floor",
      needs: { under: 17, items: [{ of: SKILL, id: induction }] },
    });
    invited = await create("bookings.classtype", { name: "Masters", askFirst: true });
  }, 120_000);

  it("a Yellow belt can't book a Green belt class on any surface, and is told what is needed", async () => {
    const leo = await member("leo");
    await atBelt(leo.personId, "Yellow");
    const id = await klass(sparring);
    const said = {
      result: "refused",
      reason: "needs",
      message: expect.stringContaining("Sparring needs Green belt first."),
    };
    // The website and the app; the desk, which may go ahead; an assistant, which may not.
    expect(await book(leo, id)).toMatchObject(said);
    const desk = { classId: id, personId: leo.personId, paidAtDesk: true };
    expect(await bookFor(desk)).toMatchObject(said);
    const assistant = staff({ actor: "assistant", origin: { surface: "assistant" } as never });
    expect(await bookFor(desk, assistant)).toMatchObject(said);
    const tried = await failure(
      bookFor({ ...desk, anyway: { rules: ["needs"], reason: "Asked to" } }, assistant),
    );
    expect(tried.message).toBe("Only a person on the staff may go ahead anyway");
    // The record itself, past every tool.
    const raw = await failure(
      run(
        "record.create",
        { object: "bookings.booking", values: { class: id, person: leo.personId } },
        staff(),
      ),
    );
    expect(raw.message).toContain("Sparring needs Green belt first.");
    // Nor the waitlist, nor paying for the one class.
    const full = await klass(sparring, 1);
    await bookFor({
      classId: full,
      personId: await person("Sam"),
      paidAtDesk: true,
      anyway: { rules: ["needs"] },
    });
    expect(await book(leo, full)).toMatchObject(said);
    expect(await run<Out>("x.bookings.buy", { classId: id }, as(leo))).toMatchObject(said);

    const booked = await bookFor({ ...desk, anyway: { rules: ["needs"], reason: "Grading soon" } });
    expect(booked).toMatchObject({ result: "booked" });
    expect(await values("bookings.booking", booked.bookingId as string)).toMatchObject({
      anywayRules: ["needs"],
      anywayReason: "Grading soon",
    });
    // Moved up, they book the next one themselves.
    await atBelt(leo.personId, "Green");
    expect(await book(leo, await klass(sparring))).toMatchObject({ result: "booked" });
  });

  it("what they need first is asked before the gear, which is asked once they have it", async () => {
    const type = await create("bookings.classtype", {
      name: "Rounds",
      needs: { items: [{ of: LEVEL, id: belts.Green }] },
    });
    const { gearId } = await run<{ gearId: string }>(
      "x.bookings.gearSave",
      { name: "Mouthguard", must: true, borrow: false },
      staff(),
    );
    await run(
      "x.bookings.bringSave",
      { kind: "classType", id: type, gearIds: [gearId], know: { lines: [] } },
      staff(),
    );
    const who = await member("rounds");
    await atBelt(who.personId, "Yellow");
    const id = await klass(type);
    expect(await book(who, id)).toMatchObject({ result: "refused", reason: "needs" });
    await atBelt(who.personId, "Green");
    expect(await book(who, id)).toMatchObject({ result: "refused", reason: "gear" });
  });

  it("yes to a place that came free asks for it again, as it stands then", async () => {
    await run(
      "extensionSettings.update",
      { extension: "bookings", values: { askQuietFrom: 0, askQuietUntil: 0 } },
      staff(),
    );
    const kind = await create("bookings.classtype", {
      name: "Sparring by asking",
      waitlistWay: "ask",
      needs: { items: [{ of: LEVEL, id: belts.Green }] },
    });
    const id = await klass(kind, 1);
    const [holder, waits] = [await member("greenholds"), await member("greenwaits")];
    await atBelt(holder.personId, "Green");
    await atBelt(waits.personId, "Green");
    const held = await book(holder, id);
    const { bookingId } = await book(waits, id);
    await run("x.bookings.cancel", { bookingId: held.bookingId, confirm: true }, as(holder));
    await runWaitlistDue(db);
    const yes = () => run<Out>("x.bookings.answerFreePlace", { bookingId, yes: true }, as(waits));
    await atBelt(waits.personId, "Yellow");
    expect(await yes()).toMatchObject({ result: "refused", reason: "needs" });
    await atBelt(waits.personId, "Green");
    // And for somebody to call in an emergency, needed since they joined the list (ADR 2383).
    await run("care.updateSettings", { emergency: "needed" }, staff());
    try {
      await expect(yes()).rejects.toMatchObject({
        details: { details: { rule: "emergency_contact_needed", self: true } },
      });
      const contact = { firstName: "Sam", relation: "Brother", phone: "0400 000 000" };
      await run("me.care.update", { contact }, as(waits));
      expect(await yes()).toMatchObject({ result: "booked" });
    } finally {
      await run("care.updateSettings", { emergency: "off" }, staff());
    }
  });

  it("a White to Orange class turns a Green belt away politely", async () => {
    const [noah, zara] = [await member("noah"), await member("zara")];
    await atBelt(noah.personId, "Green");
    await atBelt(zara.personId, "Orange");
    const id = await klass(juniors);
    const told = await book(noah, id);
    expect(told).toMatchObject({ result: "refused", reason: "needs" });
    expect(told.message).toContain("Colours is for White belt to Orange belt.");
    expect(await book(zara, id)).toMatchObject({ result: "booked" });
  });

  it("a 16 year old needs the Induction and a 30 year old doesn't, until it is done", async () => {
    const [young, grown] = [await member("young", 16), await member("grown", 30)];
    const id = await klass(floor);
    const told = await book(young, id);
    expect(told).toMatchObject({
      reason: "needs",
      message: expect.stringContaining("Under 17, Gym floor needs Induction first."),
      needs: {
        from: [{ object: "bookings.classtype", id: inductionClass, title: "Gym induction" }],
      },
    });
    expect(await book(grown, id)).toMatchObject({ result: "booked" });
    // Shown before they press Book, to them and to a visitor.
    const seen = await run<{ class: { needs: { words: string; met: boolean | null } } }>(
      "x.bookings.classGet",
      { classId: id },
      as(young),
    );
    expect(seen.class.needs).toMatchObject({ words: "Under 17 needs Induction", met: false });
    await done(young.personId, induction);
    const booked = await book(young, id);
    expect(booked).toMatchObject({ result: "booked" });

    // Undone, the booking stays and staff see it on the class.
    const { items } = await run<{ items: { id: string }[] }>(
      "record.list",
      {
        object: "levels.done",
        filter: { field: "person", op: "eq", value: young.personId },
      },
      staff(),
    );
    await run(
      "record.update",
      { object: "levels.done", id: items[0]?.id, values: { state: "undone" } },
      staff(),
    );
    const list = await run<{ people?: unknown[]; roster?: unknown[] }>(
      "x.bookings.roster",
      { classId: id },
      staff(),
    );
    expect(JSON.stringify(list)).toMatch(/"missing":true/);
    expect((await values("bookings.booking", booked.bookingId as string)).state).toBe("booked");
  });

  it("a room needs it too: refused with what to do, open once done, and staff may go ahead", async () => {
    const room = {
      name: unique("Rig room "),
      bookable: true,
      most: 4,
      mostDay: null,
      backToBack: true,
      lengths: [{ minutes: 60, price: 0, otherPrice: 0 }],
      needs: { match: "all", items: [{ of: SKILL, id: induction }] },
    };
    const { roomId } = await run<{ roomId: string }>("x.bookings.roomSave", room, staff());
    const ella = await member("ella");
    const noon = Math.floor(Date.now() / DAY) * DAY + 2 * DAY + 12 * HOUR;
    const at = (hour: number) => new Date(noon + hour * HOUR).toISOString();
    const take = (hour: number) =>
      run<Out>("x.bookings.bookRoom", { roomId, startsAt: at(hour), payThere: true }, as(ella));
    const shown = async (ctx: OutsideInvocationContext) => {
      const { rooms } = await run<{ rooms: { id: string; needs: unknown }[] }>(
        "x.bookings.rooms",
        {},
        ctx,
      );
      return rooms.find((r) => r.id === roomId)?.needs;
    };
    // On its page before they pick a time, and to a visitor.
    expect(await shown(visitor)).toMatchObject({ words: "Needs Induction", met: null });
    expect(await shown(as(ella))).toMatchObject({ words: "Needs Induction", met: false });
    const said = {
      result: "refused",
      reason: "needs",
      message: expect.stringContaining(`${room.name} needs Induction first.`),
    };
    expect(await take(0)).toMatchObject(said);
    const desk = {
      roomId,
      personId: ella.personId,
      startsAt: at(0),
      minutes: 60,
      pays: "there",
      sure: true,
    };
    expect(await run<Out>("x.bookings.roomFor", desk, staff())).toMatchObject(said);
    const past = { ...desk, anyway: { rules: ["needs"], reason: "With their coach" } };
    expect(await run<Out>("x.bookings.roomFor", past, staff())).toMatchObject({
      result: "booked",
    });
    await done(ella.personId, induction);
    expect(await take(3)).toMatchObject({ result: "booked" });
    expect(await shown(as(ella))).toMatchObject({ met: true });

    // Saved again from a screen that says nothing of it, it keeps it; taken off, nothing is asked.
    const kept = { ...room, roomId, needs: undefined };
    await run("x.bookings.roomSave", kept, staff());
    expect(await shown(visitor)).toMatchObject({ words: "Needs Induction" });
    await run("x.bookings.roomSave", { ...kept, needs: null }, staff());
    expect(await shown(visitor)).toBeNull();
  });

  it("a plan and a pass ask for it too, of who will hold them", async () => {
    const needs = { items: [{ of: SKILL, id: induction }] };
    const plan = await createMonthlyPlan(staff(), {
      title: "Anytime",
      price: 90,
      per: "week",
      status: "on_sale",
      needs,
    });
    const pass = await create("memberships.passtype", {
      title: "Gym floor pass",
      price: 30,
      uses: 5,
      validDays: 60,
      status: "on_sale",
      needs,
    });
    const priya = await member("priya", 38);
    const start = () =>
      run(
        "subscription.start",
        {
          plan: { object: "memberships.plan", id: plan },
          returnUrl: "https://gym.test/back",
          email: `${unique("payer")}@needs.test`,
          holderPersonId: priya.personId,
        },
        staff(),
      );
    expect((await failure(start())).message).toContain("Anytime needs Induction first.");
    const buy = () => run("x.memberships.buy", { passTypeId: pass }, as(priya));
    expect((await failure(buy())).message).toContain("Gym floor pass needs Induction first.");
    expect((await failure(give(priya.personId, pass))).message).toContain("needs Induction first.");
    const { passId } = await give(priya.personId, pass, {
      anyway: { rules: ["needs"], reason: "Shown around" },
    });
    expect(await values("memberships.pass", passId)).toMatchObject({ anywayRules: ["needs"] });
    await done(priya.personId, induction);
    expect(await start()).toBeTruthy();
    expect(await buy()).toBeTruthy();
  });

  it("who can have it is asked first; a parent buying for a child is asked what the child has", async () => {
    const pass = await create("memberships.passtype", {
      title: "Local kids pass",
      price: 20,
      uses: 5,
      validDays: 60,
      status: "on_sale",
      whoCan: ["locals"],
      whoPostcodes: "2261",
      needs: { items: [{ of: SKILL, id: induction }] },
    });
    const parent = await member("parent");
    const child = await person("Ava", 6);
    await run("person.link.add", { guardianId: parent.personId, dependantId: child }, staff());
    // The parent has it; the child does not.
    await done(parent.personId, induction);
    const buy = () =>
      run("x.memberships.buy", { passTypeId: pass, forPersonId: child }, as(parent));
    expect((await failure(buy())).details).toMatchObject({ details: { rule: "who_can" } });
    await run(
      "record.update",
      { object: "memberships.passtype", id: pass, values: { whoCan: [] } },
      staff(),
    );
    const refused = await failure(buy());
    expect(refused.details).toMatchObject({ details: { rule: "needs" } });
    expect(refused.message).toContain("Local kids pass needs Induction first.");
    const shown = await run<{ passTypes: { id: string; needs: { met: boolean } | null }[] }>(
      "x.memberships.passTypes",
      { personId: child },
      as(parent),
    );
    expect(shown.passTypes.find((one) => one.id === pass)?.needs).toMatchObject({ met: false });

    // The same for a class booked for the child, on its page and when it is pressed.
    const id = await klass(floor);
    await give(child);
    const line = async (extra: Record<string, unknown>) =>
      (
        await run<{ classes: { id: string; needs: { met: boolean } }[] }>(
          "x.bookings.timetable",
          { classTypes: [floor], ...extra },
          as(parent),
        )
      ).classes.find((one) => one.id === id)?.needs.met;
    expect(await line({ forPersonId: child })).toBe(false);
    expect(await line({})).toBe(true);
    expect(await book(parent, id, { forPersonId: child })).toMatchObject({ reason: "needs" });
    await done(child, induction);
    expect(await book(parent, id, { forPersonId: child })).toMatchObject({ result: "booked" });
    expect(await buy()).toBeTruthy();
  }, 60_000);

  it("a class booked every week asks again each week, and says why when it is not booked", async () => {
    const day = (days: number, hour: number) =>
      new Date(Math.floor(Date.now() / DAY + days) * DAY + hour * HOUR).toISOString();
    const on = (days: number) =>
      create("bookings.class", {
        classType: sparring,
        startsAt: day(days, 10),
        endsAt: day(days, 11),
        timezone: "UTC",
        places: 10,
      });
    await run(
      "extensionSettings.update",
      { extension: "bookings", values: { opensDays: 14, repeatAllowed: "everyone" } },
      staff(),
    );
    const [first] = [await on(2), await on(9), await on(16), await on(23)];
    const theo = await member("theo");
    const set = () => run<Out>("x.bookings.repeatSet", { classId: first }, as(theo));
    await atBelt(theo.personId, "Yellow");
    expect(await set()).toMatchObject({ result: "refused", reason: "needs" });
    await atBelt(theo.personId, "Green");
    expect(await set()).toMatchObject({ result: "set" });
    const tick = (days: number) =>
      runRepeatsDue(db, { clock: () => new Date(Date.parse(day(days, 10)) + 60_000), max: 200 });
    const booked = async () =>
      (
        await run<{ items: unknown[] }>(
          "record.list",
          {
            object: "bookings.booking",
            filter: { field: "person", op: "eq", value: theo.personId },
          },
          staff(),
        )
      ).items.length;
    const repeat = async () =>
      (
        await run<{ repeats: { notBooked: { reason: string } | null }[] }>(
          "x.bookings.repeats",
          {},
          as(theo),
        )
      ).repeats[0];
    expect(await booked()).toBe(2);
    await atBelt(theo.personId, "Yellow");
    await tick(2);
    expect(await booked()).toBe(2);
    expect((await repeat())?.notBooked).toMatchObject({ reason: "needs" });
    await atBelt(theo.personId, "Green");
    await tick(9);
    expect(await booked()).toBe(3);
    expect((await repeat())?.notBooked).toBeNull();
  }, 60_000);

  it("staff booking somebody with nothing that pays, or nothing left, are told why", async () => {
    const open = await create("bookings.classtype", { name: "Open floor" });
    const first = await klass(open);
    const nobody = await person("Tomas", 40);
    const told = await bookFor({ classId: first, personId: nobody });
    expect(told).toMatchObject({ result: "refused", reason: "no_use" });
    expect(told.message).toBeTruthy();
    const one = await create("memberships.passtype", {
      title: "One class",
      price: 10,
      uses: 1,
      validDays: 30,
      status: "on_sale",
    });
    await give(nobody, one);
    expect(await bookFor({ classId: first, personId: nobody })).toMatchObject({ result: "booked" });
    const second = await bookFor({ classId: await klass(open), personId: nobody });
    expect(second).toMatchObject({ result: "refused" });
    expect(second.message).toBeTruthy();
  });

  it("a class staff answer for: nobody books it, they ask, and yes books them", async () => {
    const [mia, finn] = [await member("mia"), await member("finn")];
    const id = await klass(invited);
    expect(await book(mia, id)).toMatchObject({ result: "refused" });
    expect(await book(mia, id)).not.toHaveProperty("bookingId");
    const asked: Record<string, string> = {};
    for (const who of [mia, finn]) {
      const answer = await run<{ result: string; askId: string }>(
        "x.bookings.askPlace",
        { classId: id },
        as(who),
      );
      expect(answer.result).toBe("asked");
      asked[who.personId] = answer.askId;
    }
    const waiting = async () =>
      (
        await run<{ asks: { id: string; classId: string }[] }>("x.bookings.placeAsks", {}, staff())
      ).asks.filter((ask) => ask.classId === id);
    expect(await waiting()).toHaveLength(2);
    const answer = (askId: string | undefined, said: "yes" | "no") =>
      run<{ result: string; booking: { bookingId: string } | null }>(
        "x.bookings.answerPlace",
        { askId, answer: said },
        staff(),
      );
    const yes = await answer(asked[mia.personId], "yes");
    expect(yes).toMatchObject({ result: "answered", booking: { result: "booked" } });
    expect(await answer(asked[finn.personId], "no")).toMatchObject({ booking: null });
    expect(await waiting()).toEqual([]);
    expect(await answer(asked[mia.personId], "yes")).toMatchObject({ reason: "changed" });
    // Told no, they are not asked for again.
    expect(await run<Out>("x.bookings.askPlace", { classId: id }, as(finn))).toMatchObject({
      reason: "said_no",
    });
  }, 60_000);

  it("the levels pack turned off opens nothing: staff take the need off the class", async () => {
    await run("extension.disable", { id: "levels" }, staff());
    await refreshSchemaRegistry(db.query);
    const who = await member("after");
    const id = await klass(sparring);
    expect(await book(who, id)).toMatchObject({ reason: "needs" });
    await run(
      "record.update",
      { object: "bookings.classtype", id: sparring, values: { needs: null } },
      staff(),
    );
    expect(await book(who, id)).toMatchObject({ result: "booked" });
  });
});

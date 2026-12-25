// Stage 144 (ADRs 2040 and 2041) on the shipped packs: Bookings and Memberships in the real host and
// sandbox. A class type, a one to one, a plan and a pass type with ages, wherever someone books or
// buys: a member, a parent for their child, the desk, the waitlist, an assistant. A 15 year old is
// refused a class for 16 and over and told the age; staff let one person past, and the booking says
// so; an assistant cannot. Someone who turns 16 the day before the class books it a month ahead.
//
// Clocks: a tool's own calls read the real clock, so ages here are counted from today.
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
import { createAdmin, createMonthlyPlan, db, newCustomer, run, unique } from "./helpers.ts";
import { gymHost } from "./pack-files.ts";

const integrations = integrationRuntime(env);
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const BOOKING = "bookings.booking";

let admin: ActingUser;
const staff = (extra: Partial<InvocationContext> = {}): InvocationContext => ({
  actor: "human",
  user: admin,
  origin: { surface: "ui" },
  db,
  integrations,
  extensionHost: gymHost,
  ...extra,
});
const as = (principal: CustomerPrincipal): OutsideInvocationContext => ({
  principal,
  db,
  integrations,
  extensionHost: gymHost,
});
const create = async (object: string, values: Record<string, unknown>) =>
  (await run<{ id: string }>("record.create", { object, values }, staff())).id;
const values = async (object: string, id: string) =>
  (await run<{ values: Record<string, unknown> }>("record.get", { object, id }, staff())).values;

/** The date (UTC) `years` before the day `days` from now. */
function bornFor(years: number, days = 0): string {
  const at = new Date(Date.now() + days * DAY);
  at.setUTCFullYear(at.getUTCFullYear() - years);
  return at.toISOString().slice(0, 10);
}
const setBirth = (personId: string, birthDate: string) =>
  run("person.birthDate.set", { personId, birthDate }, staff());

async function person(givenName: string, birthDate?: string): Promise<string> {
  const { id } = await run<{ id: string }>(
    "person.create",
    { givenName, displayName: unique(givenName) },
    staff(),
  );
  if (birthDate) await setBirth(id, birthDate);
  return id;
}

/** A member who can sign in, with a pass that pays for classes. */
async function member(label: string, birthDate?: string): Promise<CustomerPrincipal> {
  const { principal } = await newCustomer(staff(), label, { domain: "ages.test" });
  if (birthDate) await setBirth(principal.personId, birthDate);
  await give(principal.personId);
  return principal;
}

let anyPass: string;
const give = (personId: string, passTypeId = anyPass, extra: Record<string, unknown> = {}) =>
  run<{ passId: string }>(
    "x.memberships.givePass",
    { personId, passTypeId, reason: "Integration test", ...extra },
    staff(),
  );

interface Out {
  result: string;
  bookingId?: string;
  reason?: string;
  message?: string;
  ages?: Record<string, unknown>;
}
const bookFor = (input: Record<string, unknown>, ctx = staff()) =>
  run<Out>("x.bookings.bookFor", input, ctx);
const book = (who: CustomerPrincipal, classId: string, extra: Record<string, unknown> = {}) =>
  run<Out>("x.bookings.book", { classId, ...extra }, as(who));

async function klass(classType: string, startsInDays = 1, places = 10): Promise<string> {
  const startsAt = Date.now() + startsInDays * DAY + 2 * HOUR;
  return create("bookings.class", {
    classType,
    startsAt: new Date(startsAt).toISOString(),
    endsAt: new Date(startsAt + HOUR).toISOString(),
    timezone: "UTC",
    places,
  });
}

const failure = async (promise: Promise<unknown>) => {
  try {
    await promise;
  } catch (error) {
    return error as { code?: string; message: string; details?: Record<string, unknown> };
  }
  throw new Error("expected a refusal");
};

let barbell: string;
let everyone: string;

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
  barbell = await create("bookings.classtype", {
    name: "Barbell Basics",
    agesFrom: 16,
    opensDays: 60,
  });
  everyone = await create("bookings.classtype", { name: "Open Gym" });
  anyPass = await create("memberships.passtype", {
    title: "Twenty classes",
    price: 50,
    uses: 20,
    validDays: 120,
    status: "on_sale",
  });
}, 120_000);

describe("a class for 16 and over", () => {
  it("nobody is asked their age where nothing has ages", async () => {
    expect(await book(await member("plain"), await klass(everyone))).toMatchObject({
      result: "booked",
    });
  });

  it("shows its ages on the timetable, to anyone", async () => {
    const id = await klass(barbell);
    const { class: shown } = await run<{ class: { ages: string | null } }>(
      "x.bookings.classGet",
      { classId: id },
      { principal: { kind: "public" }, db, integrations, extensionHost: gymHost },
    );
    expect(shown.ages).toBe("16 and over");
  });

  it("refuses a 15 year old member, tells them the age, and does not put them on the waitlist", async () => {
    const zoe = await member("zoe", bornFor(15));
    const id = await klass(barbell);
    const said = {
      result: "refused",
      reason: "ages",
      message: "You are 15. Barbell Basics is for 16 and over.",
    };
    expect(await book(zoe, id)).toMatchObject(said);
    const full = await klass(barbell, 1, 1);
    await bookFor({ classId: full, personId: await person("Sam", bornFor(30)), paidAtDesk: true });
    expect(await book(zoe, full)).toMatchObject(said);
    // Paying for one class on the website is refused before any order is started.
    expect(await run<Out>("x.bookings.buy", { classId: id }, as(zoe))).not.toMatchObject({
      result: "pending",
    });
  });

  it("books someone who turns 16 the day before the class, a month ahead", async () => {
    const soon = await member("soon", bornFor(16, 29));
    expect(await book(soon, await klass(barbell, 30))).toMatchObject({ result: "booked" });
    expect(await book(soon, await klass(barbell, 20))).toMatchObject({ reason: "ages" });
  });

  it("asks a member with no date of birth once, in place, and then books them", async () => {
    const new_ = await member("newcomer");
    const id = await klass(barbell);
    expect(await book(new_, id)).toMatchObject({
      result: "refused",
      reason: "birth_date_needed",
      ages: { personId: new_.personId, self: true, words: "16 and over", signIn: false },
    });
    await run("me.birthDate.set", { birthDate: bornFor(40) }, as(new_));
    expect(await book(new_, id)).toMatchObject({ result: "booked" });
  });

  it("goes by the child's age when a parent books, and names the child", async () => {
    const parent = await member("parent", bornFor(40));
    const leo = await person("Leo", bornFor(9));
    await give(leo);
    await run("person.link.add", { guardianId: parent.personId, dependantId: leo }, staff());
    expect(await book(parent, await klass(barbell), { forPersonId: leo })).toMatchObject({
      reason: "ages",
      message: "Leo is 9. Barbell Basics is for 16 and over.",
    });
  });
});

describe("the desk", () => {
  it("is warned, and a person on the staff books them anyway, kept on the booking", async () => {
    const zoe = await person("Zoe", bornFor(15));
    const classId = await klass(barbell);
    const input = { classId, personId: zoe, paidAtDesk: true };
    expect(await bookFor(input)).toMatchObject({
      reason: "ages",
      message: "Zoe is 15. Barbell Basics is for 16 and over.",
      ages: { personId: zoe, name: "Zoe", self: false },
    });
    const booked = await bookFor({
      ...input,
      anyway: { rules: ["ages"], reason: "Her coach is there" },
    });
    expect(booked).toMatchObject({ result: "booked" });
    expect(await values(BOOKING, booked.bookingId as string)).toMatchObject({
      anywayRules: ["ages"],
      anywayReason: "Her coach is there",
    });
    // Moved to another class for 16 and over, they are warned again.
    const to = { bookingId: booked.bookingId, toClassId: await klass(barbell, 2) };
    expect(await run<Out>("x.bookings.move", to, staff())).toMatchObject({ reason: "ages" });
    const moved = await run<Out>(
      "x.bookings.move",
      { ...to, anyway: { rules: ["ages"] } },
      staff(),
    );
    expect(moved).toMatchObject({ result: "moved" });
  });

  it("keeps only the rule that was in the way, and nothing when none was", async () => {
    const classId = await klass(barbell);
    const noDate = await bookFor({
      classId,
      personId: await person("Kit"),
      paidAtDesk: true,
      anyway: { rules: ["ages", "birth_date_needed"] },
    });
    expect((await values(BOOKING, noDate.bookingId as string)).anywayRules).toEqual([
      "birth_date_needed",
    ]);
    const fine = await bookFor({
      classId,
      personId: await person("Ana", bornFor(30)),
      paidAtDesk: true,
      anyway: { rules: ["ages"], reason: "Not needed" },
    });
    const kept = await values(BOOKING, fine.bookingId as string);
    expect(kept.anywayRules ?? []).toEqual([]);
    expect(kept.anywayReason ?? null).toBeNull();
  });

  it("lets one person past, never the next one the booking is given to", async () => {
    const [zoe, kit, ana] = [
      await person("Zoe", bornFor(15)),
      await person("Kit", bornFor(14)),
      await person("Ana", bornFor(30)),
    ];
    const booked = await bookFor({
      classId: await klass(barbell),
      personId: zoe,
      paidAtDesk: true,
      anyway: { rules: ["ages"], reason: "Her coach is there" },
    });
    const id = booked.bookingId as string;
    const give = (personId: string, over = {}) =>
      run("record.update", { object: BOOKING, id, values: { person: personId } }, staff(over));
    const assistant = { actor: "assistant", origin: { surface: "assistant" } as never };
    for (const over of [{}, assistant]) {
      expect((await failure(give(kit, over))).message).toBe(
        "Kit is 14. Barbell Basics is for 16 and over.",
      );
    }
    expect((await values(BOOKING, id)).anywayReason).toBe("Her coach is there");
    // Someone the class is for takes it, and nothing says they were let past.
    await give(ana);
    const now = await values(BOOKING, id);
    expect(now.anywayRules ?? []).toEqual([]);
    expect(now.anywayReason ?? null).toBeNull();
    expect((await failure(give(zoe))).message).toBe(
      "Zoe is 15. Barbell Basics is for 16 and over.",
    );
  });

  it("asks a walk-in's date of nobody, as they are not saved yet, and may book them anyway", async () => {
    const walkIn = {
      classId: await klass(barbell),
      newPerson: { givenName: unique("Walk-in") },
      paidAtDesk: true,
    };
    const refused = await bookFor(walkIn);
    expect(refused).toMatchObject({
      reason: "birth_date_needed",
      message:
        "Barbell Basics is for 16 and over. We don't have their date of birth: add them as a " +
        "person first, or go ahead anyway.",
      ages: { personId: null, name: null },
    });
    const booked = await bookFor({
      ...walkIn,
      anyway: { rules: ["birth_date_needed"], reason: "Shown ID" },
    });
    expect(booked).toMatchObject({ result: "booked" });
    expect(await values(BOOKING, booked.bookingId as string)).toMatchObject({
      anywayRules: ["birth_date_needed"],
      anywayReason: "Shown ID",
    });
  });

  it("does not take it from an assistant, which is told the age like anyone", async () => {
    const zoe = await person("Zoe", bornFor(15));
    const input = { classId: await klass(barbell), personId: zoe, paidAtDesk: true };
    const assistant = staff({ actor: "assistant", origin: { surface: "assistant" } as never });
    expect(await bookFor(input, assistant)).toMatchObject({
      reason: "ages",
      message: "Zoe is 15. Barbell Basics is for 16 and over.",
    });
    const tried = await failure(
      bookFor({ ...input, anyway: { rules: ["ages"], reason: "Asked to" } }, assistant),
    );
    expect(tried.message).toBe("Only a person on the staff may go ahead anyway");
    const { items } = await run<{ items: unknown[] }>(
      "record.list",
      { object: BOOKING, filter: { field: "person", op: "eq", value: zoe } },
      staff(),
    );
    expect(items).toEqual([]);
  });
});

describe("plans and passes", () => {
  it("go by the age of the person who will hold them, and the parent sees which fit", async () => {
    const [kids, adults] = [
      await createMonthlyPlan(staff(), {
        title: "Kids Unlimited",
        price: 60,
        per: "week",
        agesFrom: 6,
        agesTo: 12,
        status: "on_sale",
      }),
      await createMonthlyPlan(staff(), {
        title: "Full Gym",
        price: 90,
        per: "week",
        agesFrom: 18,
        status: "on_sale",
      }),
    ];
    const parent = await member("priya", bornFor(38));
    const mia = await person("Mia", bornFor(13));
    const leo = await person("Leo", bornFor(9));
    for (const dependantId of [mia, leo]) {
      await run("person.link.add", { guardianId: parent.personId, dependantId }, staff());
    }
    const start = (planId: string, holderPersonId: string) =>
      run<{ url: string }>(
        "subscription.start",
        {
          plan: { object: "memberships.plan", id: planId },
          returnUrl: "https://gym.test/back",
          email: `${unique("payer")}@ages.test`,
          holderPersonId,
        },
        staff(),
      );
    expect((await failure(start(kids, mia))).message).toBe(
      "Mia is 13. Kids Unlimited is for ages 6 to 12.",
    );
    expect((await failure(start(adults, leo))).message).toBe(
      "Leo is 9. Full Gym is for 18 and over.",
    );
    // The parent pays; it is the child's age that counts, and Leo is not refused for it.
    expect(await start(kids, leo)).toBeTruthy();

    const plans = await run<{
      plans: { id: string; ages: string | null; fits: boolean | null }[];
      for: unknown;
    }>("x.memberships.plans", { personId: leo }, as(parent));
    expect(plans.for).toMatchObject({ personId: leo, name: "Leo", self: false, age: 9 });
    expect(plans.plans.find((p) => p.id === kids)).toMatchObject({
      ages: "Ages 6 to 12",
      fits: true,
    });
    expect(plans.plans.find((p) => p.id === adults)).toMatchObject({
      ages: "18 and over",
      fits: false,
    });
  });

  it("a pass bought or given is held to its ages, and staff may give it anyway", async () => {
    const senior = await create("memberships.passtype", {
      title: "Senior pass",
      price: 30,
      uses: 5,
      validDays: 60,
      agesFrom: 60,
      status: "on_sale",
    });
    const young = await member("young", bornFor(30));
    const bought = await failure(run("x.memberships.buy", { passTypeId: senior }, as(young)));
    expect(bought.message).toContain("Senior pass is for 60 and over.");
    const given = await failure(give(young.personId, senior));
    expect(given.message).toContain("Senior pass is for 60 and over.");
    const { passId } = await give(young.personId, senior, {
      anyway: { rules: ["ages"], reason: "Family rate" },
    });
    expect(await values("memberships.pass", passId)).toMatchObject({
      anywayRules: ["ages"],
      anywayReason: "Family rate",
    });
  });
});

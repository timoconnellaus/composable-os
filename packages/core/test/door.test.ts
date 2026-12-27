// Getting in (stage 169, ADRs 2290 to 2293), on a fixture gym with plans, passes, classes and
// bookings: each reason stops the code showing with its own sentence, and the tablet says only to
// see the desk; the code is in no audit row and in no answer but two; hours by location, plan and
// age; a class ticked and the tablet passed are one visit; staff let someone past with a reason.
// The shipped Bookings pack: apps/runner. Every clock is injected.
import {
  AGES_ADULT,
  adultFields,
  adultWithFields,
  ageFields,
  anywayFields,
  validateManifest,
} from "@composable-os/sdk";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  type ActingUser,
  coreRegistry,
  type DeviceInvocationContext,
  invoke,
  invokeByName,
  MAIN_LOCATION_ID,
  newId,
  personCodeKeys,
  purgeDoorEvents,
  remindDoorCodes,
  runTimedMovesDue,
} from "../src/index.ts";
import { CHECKIN_ROLE } from "../src/pack-roles.ts";
import { publishAgreement } from "./agreement-fixtures.ts";
import { rawSql } from "./database.ts";
import { extId, manifest, reconcile } from "./extension-helpers.ts";
import { context, createUser, db, unique } from "./helpers.ts";
import { type Buyer, createBuyer, outside, refusal } from "./order-fixtures.ts";

const ZONE = "Australia/Sydney";
/** Wednesday 17 March 2027, 10:00 am in Sydney (UTC+11): staff are on. */
const AT_10 = "2027-03-16T23:00:00.000Z";
/** The same day, 10:00 pm: open, nobody on. */
const AT_22 = "2027-03-17T11:00:00.000Z";
const minutes = (at: string, n: number) => new Date(Date.parse(at) + n * 60_000).toISOString();
const DAY = 24 * 60;
const CODE = "4417#";
const WEEK = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
const SECRET = "fixture-desk-secret-fixture-desk-secret";
const DESK = { secret: SECRET, origin: "https://desk.crm.example.test" };

const EXT = extId("door");
const PLAN = `${EXT}.plan`;
const MEMBERSHIP = `${EXT}.membership`;
const PASSTYPE = `${EXT}.passtype`;
const PASS = `${EXT}.pass`;
const KLASS = `${EXT}.klass`;
const BOOKING = `${EXT}.booking`;
const SESSION = `${EXT}.session`;
const options = (...values: string[]) => values.map((value) => ({ value, label: value }));
const text = (label: string) => ({ type: "text" as const, label });
const at = (label: string) => ({ type: "datetime" as const, label });
const relation = (label: string, to: string) => ({ type: "relation" as const, label, to });
const sold = (label: string, sellable: Record<string, unknown>) => ({
  label,
  plural: `${label}s`,
  titleField: "title",
  fields: {
    title: { type: "text", label: "Title", required: true },
    price: { type: "currency", label: "Price", currency: "AUD" },
    uses: { type: "number", label: "Uses" },
  },
  public: { read: ["title", "price", "uses"] },
  sellable: { price: "price", ...sellable },
});
const held = (
  label: string,
  plan: string,
  live: string[],
  per: "total" | null,
  readOnly: boolean,
) => ({
  label,
  plural: `${label}s`,
  titleField: "title",
  fields: {
    title: text("Title"),
    person: { ...relation("Member", "person"), readOnly },
    plan: { ...relation("Plan", plan), readOnly },
    uses: { type: "number", label: "Uses", readOnly },
    from: { ...at("From"), readOnly },
    until: { ...at("Until"), readOnly },
    status: { type: "select", label: "Status", options: options(...live, "ended") },
  },
  states: {
    field: "status",
    initial: live[0],
    moves: [
      ...live.flatMap((from) =>
        live.filter((to) => to !== from).map((to) => ({ from, to, by: ["host"] })),
      ),
      { from: live, to: "ended", by: ["host", "staff"], final: true },
    ],
  },
  customer: { field: "person", read: ["title", "until", "status"], write: [] },
  allowance: {
    holds: {
      person: "person",
      uses: "uses",
      per: per ?? "week",
      from: "from",
      until: "until",
      live: live.filter((s) => s !== "paused"),
      ...(per ? {} : { emptyIsUnlimited: true }),
      spendsOn: { object: "booking" },
    },
  },
});

/** `granted`: as the contract has it, what is held written by the host alone; tests write it. */
const fixture = (id: string, granted = false) =>
  manifest(id, {
    objects: {
      plan: sold("Plan", {
        recurring: {
          interval: "month",
          grants: {
            object: "membership",
            set: { person: "subscription.holder", plan: "item", title: "item.title" },
            from: "from",
            until: "until",
            states: {
              trialing: "active",
              active: "active",
              past_due: "active",
              unpaid: "paused",
              paused: "paused",
              ended: "ended",
            },
          },
        },
      }),
      membership: held("Membership", `${id}.plan`, ["active", "paused"], null, granted),
      passtype: sold("Pass type", {
        grants: {
          object: "pass",
          set: { person: "order.person", plan: "item", title: "item.title", uses: "item.uses" },
          void: "ended",
        },
      }),
      pass: held("Pass", `${id}.passtype`, ["active"], "total", granted),
      klass: {
        label: "Class",
        plural: "Classes",
        titleField: "name",
        fields: {
          name: { type: "text", label: "Name", required: true },
          startsAt: at("Starts at"),
          endsAt: at("Ends at"),
          ...ageFields(),
          ...adultFields(),
        },
        ages: AGES_ADULT,
        public: { read: ["name", "startsAt"] },
      },
      // One to ones: marked only from their start, and by the host once over if nobody did.
      session: {
        label: "Session",
        plural: "Sessions",
        titleField: "name",
        fields: {
          name: text("Name"),
          person: relation("Person", "person"),
          startsAt: at("Starts at"),
          endsAt: at("Ends at"),
          state: {
            type: "select",
            label: "State",
            options: options("booked", "attended", "no_show"),
          },
          markedAt: at("Marked at"),
          amount: { type: "currency", label: "To pay" },
          paidAt: at("Paid on"),
          ...anywayFields(),
        },
        states: {
          field: "state",
          initial: "booked",
          moves: [
            {
              from: "booked",
              to: "attended",
              by: ["staff", "host"],
              window: { from: "startsAt" },
              bindsStaff: true,
            },
            { from: "attended", to: "no_show", by: ["staff"] },
            { from: "no_show", to: "attended", by: ["staff"] },
          ],
          after: [{ from: "booked", to: "attended", at: "endsAt", minutesAfter: 30 }],
        },
        customer: { field: "person", read: ["name", "state"], write: [] },
        personRules: {
          person: "person",
          enter: ["booked"],
          at: "startsAt",
          anyway: "anywayRules",
          came: {
            state: "attended",
            ends: "endsAt",
            at: "markedAt",
            paid: { amount: "amount", at: "paidAt" },
          },
        },
      },
      booking: {
        label: "Booking",
        plural: "Bookings",
        titleField: "name",
        fields: {
          name: text("Name"),
          klass: relation("Class", `${id}.klass`),
          person: relation("Person", "person"),
          holder: text("Paid by"),
          state: {
            type: "select",
            label: "State",
            options: options("booked", "attended", "cancelled"),
          },
          markedAt: at("Marked at"),
          ...adultWithFields(),
          withChild: { type: "boolean", label: "There with a child", readOnly: true },
          ...anywayFields(),
        },
        agesOf: {
          person: "person",
          of: "klass",
          on: "klass.startsAt",
          enter: ["booked"],
          anyway: "anywayRules",
          adult: {
            with: "adult",
            name: "adultName",
            states: ["booked", "attended"],
            same: "klass",
            as: "withChild",
            release: "cancelled",
          },
        },
        states: {
          field: "state",
          initial: "booked",
          moves: [
            { from: "booked", to: "attended", by: ["staff", "host"] },
            { from: "attended", to: "booked", by: ["staff"] },
            { from: ["booked", "attended"], to: "cancelled", by: ["staff", "host"], final: true },
          ],
        },
        allowance: {
          spends: {
            person: "person",
            holder: "holder",
            spendIn: ["booked", "attended"],
            returnIn: ["cancelled"],
          },
        },
        customer: { field: "person", read: ["klass", "state"], write: [] },
        personRules: {
          person: "person",
          enter: ["booked"],
          at: "klass.startsAt",
          what: ["klass"],
          cancel: "cancelled",
          anyway: "anywayRules",
          came: { state: "attended", ends: "klass.endsAt", at: "markedAt" },
        },
      },
    },
  } as never);

/** A pack whose skills can be needed first, as the levels pack's can (stage 157). */
const SKILLS = extId("doorskills");
const SKILL = `${SKILLS}.skill`;
const DONE = `${SKILLS}.done`;
const skills = manifest(SKILLS, {
  objects: {
    skill: {
      label: "Skill",
      plural: "Skills",
      titleField: "name",
      fields: { name: text("Name"), klass: relation("Class", `${SKILLS}.klass`) },
      needed: { by: DONE, as: "skill", person: "person", states: ["given"] },
    },
    klass: {
      label: "Class type",
      plural: "Class types",
      titleField: "name",
      fields: { name: text("Name") },
      public: { read: ["name"] },
    },
    done: {
      label: "Done",
      plural: "Done",
      titleField: "name",
      fields: {
        name: text("Name"),
        person: relation("Person", "person"),
        skill: relation("Skill", SKILL),
        state: { type: "select", label: "State", options: options("given", "removed") },
      },
      states: {
        field: "state",
        initial: "given",
        moves: [{ from: "given", to: "removed", by: ["staff"], final: true }],
      },
      customer: { field: "person", read: ["name", "skill", "state"], write: [] },
    },
  },
} as never);

const keys = personCodeKeys("test-auth-secret-for-the-door");
let admin: ActingUser;
let member: ActingUser;
let plan: string;
let pass: string;

// biome-ignore lint/suspicious/noExplicitAny: each test reads the part of an answer it checks.
type Any = any;
const as = (now: string, user = admin, extra: Record<string, unknown> = {}) =>
  context(user, { clock: () => new Date(now), personCodes: keys, ...extra });
const staff = (name: string, input: unknown, now = AT_10, user = admin): Promise<Any> =>
  invokeByName(name, input, as(now, user));
const own = (who: Buyer, name: string, input: unknown = {}, now = AT_10): Promise<Any> =>
  invokeByName(
    name,
    input,
    outside(who.principal, { clock: () => new Date(now), personCodes: keys }),
  );
const settings = (input: Record<string, unknown>) => staff("door.settings.update", input);
const planSet = (id: string, more: Record<string, unknown>, object = PLAN) =>
  settings({ plans: [{ object, id, ...more }] });

const create = async (object: string, values: Record<string, unknown>, now = AT_10) =>
  (await staff("record.create", { object, values }, now)).id as string;

async function someone(birthDate: string | null = "1990-01-01"): Promise<Buyer> {
  const who = await createBuyer(admin, "door");
  if (birthDate) {
    await staff("person.birthDate.set", { personId: who.principal.personId, birthDate });
  }
  return who;
}
const joins = (who: Buyer, on = plan) =>
  create(MEMBERSHIP, {
    title: "Plan",
    person: who.principal.personId,
    plan: on,
    from: "2027-01-01T00:00:00.000Z",
  });
async function onPlan(birthDate?: string | null): Promise<Buyer> {
  const who = await someone(birthDate);
  await joins(who);
  return who;
}
const klass = (startsAt: string, name = "Boxing", length = 60) =>
  create(KLASS, { name, startsAt, endsAt: minutes(startsAt, length) });
const book = async (who: Buyer, startsAt: string, name?: string) =>
  create(BOOKING, {
    name: "B",
    klass: await klass(startsAt, name),
    person: who.principal.personId,
  });
const visits = (who: Buyer) =>
  rawSql.all<{ how: string; record_id: string | null; at: string; passed: unknown }>(
    "SELECT how, record_id, at, passed, reason FROM core_visit WHERE person_id = ? ORDER BY at",
    who.principal.personId,
  );
/** What their phone says: the code, or the reason it is not shown. */
async function asks(who: Buyer, now = AT_10) {
  const [says, code] = [
    await own(who, "me.getIn", {}, now),
    await own(who, "me.getIn.code", {}, now),
  ];
  // The two never disagree.
  expect(says.comeIn).toBe(code.code !== null);
  expect(says.reason).toEqual(code.reason);
  return { ...says, code: code.code as string | null };
}

beforeAll(async () => {
  admin = await createUser("admin");
  member = await createUser("member");
  await invoke("settings.update", { timezone: ZONE, country: "AU" }, context(admin));
  await reconcile(fixture(EXT));
  await reconcile(skills);
  plan = await create(PLAN, { title: "All in", price: 4500 });
  pass = await create(PASSTYPE, {
    title: "Ten classes",
    price: 15000,
    uses: 10,
  });
}, 60_000);

beforeEach(async () => {
  for (const table of ["core_location_hours", "core_special_day", "core_door", "core_door_plan"]) {
    await rawSql.run(`DELETE FROM ${table}`);
  }
  await rawSql.run("DELETE FROM core_settings WHERE key LIKE 'door_needs:%'");
  await staff("openingHours.set", {
    // 5 am to 11 pm; staff from 9 am to midday and from 4 to 7 pm.
    open: [{ days: WEEK, from: "05:00", to: "23:00" }],
    staffed: [
      { days: WEEK, from: "09:00", to: "12:00" },
      { days: WEEK, from: "16:00", to: "19:00" },
    ],
  });
  await staff("door.code.set", { code: CODE });
  await settings({ way: "code", helpPhone: "02 5550 0100", defibrillator: "By the front desk" });
});

it("the declaration passes the contract, and its mistakes are named", () => {
  expect(validateManifest(fixture("okdoor", true)).issues).toEqual([]);
  const broken = fixture("baddoor", true) as Any;
  broken.objects.booking.personRules.came = { state: "cancelled", ends: "klass.name", at: "name" };
  const paths = validateManifest(broken).issues.map((i) => i.path);
  expect(paths).toContain("objects.booking.personRules.came.ends");
  expect(paths).toContain("objects.booking.personRules.came.at");
  broken.objects.session.personRules.came.paid = { amount: "name", at: "name" };
  const paid = validateManifest(broken).issues.filter((i) => i.path.endsWith("came.paid"));
  expect(paid).toHaveLength(2);
  broken.objects.booking.personRules.came = { state: "nope", ends: "klass.endsAt" };
  expect(validateManifest(broken).issues.map((i) => i.path)).toContain(
    "objects.booking.personRules.came",
  );
});

describe("each reason stops the code with its own sentence", () => {
  it("someone with a plan sees the code while it is open, and what to know when nobody is on", async () => {
    const who = await onPlan();
    expect(await asks(who)).toMatchObject({
      way: "code",
      button: true,
      code: CODE,
      nobodyOn: false,
      help: null,
    });
    expect(await asks(who, AT_22)).toMatchObject({
      code: CODE,
      nobodyOn: true,
      help: {
        emergency: "000",
        phone: "02 5550 0100",
        defibrillator: "By the front desk",
        firstAid: null,
      },
    });
  });

  it("no plan; a plan that is paused; one that does not open here", async () => {
    const none = await someone();
    expect(await asks(none)).toMatchObject({
      button: false,
      code: null,
      reason: {
        code: "no_plan",
        step: "plans",
        words: "You need a plan or a pass to get in.",
      },
    });
    const elsewhere = await create(PLAN, { title: "Other site" });
    await planSet(elsewhere, { getsIn: "never" });
    await joins(none, elsewhere);
    expect((await asks(none)).reason).toMatchObject({ code: "not_here", step: "message" });
  });

  it("closed, and when it opens", async () => {
    const who = await onPlan();
    // 11:30 pm.
    expect(await asks(who, "2027-03-17T12:30:00.000Z")).toMatchObject({
      button: true,
      reason: { code: "closed", words: "We open from 5:00 am tomorrow.", step: "wait" },
    });
  });

  it("off-peak: two stretches on a weekday, all day at the weekend, by plan", async () => {
    const offPeak = await create(PLAN, { title: "Off-peak" });
    const weekdays = ["mon", "tue", "wed", "thu", "fri"];
    await planSet(offPeak, {
      getsIn: "hours",
      hours: [
        { days: weekdays, from: "00:00", to: "15:30" },
        { days: weekdays, from: "20:30", to: "23:59" },
        { days: ["sat", "sun"], from: "00:00", to: "00:00" },
      ],
    });
    const who = await someone();
    await joins(who, offPeak);
    expect((await asks(who)).code).toBe(CODE);
    // Wednesday 4:00 pm, then 9:00 pm; Saturday 5:00 pm.
    expect((await asks(who, "2027-03-17T05:00:00.000Z")).reason).toMatchObject({
      code: "plan_hours",
      words: "Your plan gets you in from 8:30 pm.",
      from: "2027-03-17T09:30:00.000Z",
    });
    expect((await asks(who, "2027-03-17T10:00:00.000Z")).code).toBe(CODE);
    expect((await asks(who, "2027-03-20T06:00:00.000Z")).code).toBe(CODE);
    // A second plan that gets in now is enough.
    await joins(who);
    expect((await asks(who, "2027-03-17T05:00:00.000Z")).code).toBe(CODE);
  });

  it("staffed hours only, by plan", async () => {
    const daytime = await create(PLAN, { title: "Staffed" });
    await planSet(daytime, { getsIn: "staffed" });
    const who = await someone();
    await joins(who, daytime);
    expect((await asks(who)).code).toBe(CODE);
    expect((await asks(who, AT_22)).reason).toMatchObject({
      code: "staffed_only",
      words: "Your plan gets you in while staff are here. Staff are here from 9:00 am tomorrow.",
    });
    // Open any time, but not when nobody is on.
    await planSet(daytime, { getsIn: "open", alone: false });
    expect((await asks(who, AT_22)).reason?.code).toBe("staffed_only");
  });

  it("a 16 year old sees the code at 10 am and not at 10 pm; the age is a setting", async () => {
    const who = await onPlan("2010-06-01");
    expect((await asks(who)).code).toBe(CODE);
    expect((await asks(who, AT_22)).reason).toMatchObject({
      code: "too_young",
      words:
        "Getting in when nobody is on is for 18 and over. Staff are here from 9:00 am tomorrow.",
    });
    await settings({ aloneAge: 16 });
    expect((await asks(who, AT_22)).code).toBe(CODE);
    // No date of birth is asked for; any age asks for none.
    const unknown = await onPlan(null);
    expect((await asks(unknown, AT_22)).reason).toMatchObject({
      code: "birth_date_needed",
      step: "birth_date",
    });
    await settings({ aloneAge: null });
    expect((await asks(unknown, AT_22)).code).toBe(CODE);
  });

  it("a child waits for the adult they are booked with, and then comes in", async () => {
    await settings({ aloneAge: null });
    const [leo, priya] = [await onPlan("2018-06-01"), await onPlan()];
    await staff("person.update", { id: priya.principal.personId, givenName: "Priya" });
    const on = await create(KLASS, {
      name: "Kids",
      startsAt: minutes(AT_10, 5),
      endsAt: minutes(AT_10, 65),
      adultUnder: 13,
    });
    const booked = (values: Record<string, unknown>) =>
      create(BOOKING, { klass: on, person: leo.principal.personId, ...values });
    const first = await booked({ adult: priya.principal.personId });
    expect((await asks(leo)).reason).toMatchObject({
      code: "with_adult",
      words: "Priya checks in first, then you can.",
      step: "wait",
    });
    await staff("visit.checkIn", { personId: priya.principal.personId });
    expect((await asks(leo)).code).toBe(CODE);
    // Four hours on, that visit is over.
    const later = minutes(AT_10, 240);
    const next = await create(KLASS, {
      name: "Kids",
      startsAt: later,
      endsAt: minutes(later, 60),
      adultUnder: 13,
    });
    await staff(
      "record.create",
      {
        object: BOOKING,
        values: { klass: next, person: leo.principal.personId, adultName: "Grandma Jo" },
      },
      AT_10,
    );
    expect((await asks(leo, later)).reason).toMatchObject({
      code: "with_adult",
      words: "Come to the desk with Grandma Jo to get in.",
      step: "message",
    });
    await staff("visit.checkIn", { personId: leo.principal.personId, past: ["with_adult"] }, later);
    expect(first).toBeTruthy();
  });

  it("with nothing booked, the business's own age holds, and any adult linked to them", async () => {
    const [leo, priya] = [await onPlan("2018-06-01"), await onPlan()];
    const link = { guardianId: priya.principal.personId, dependantId: leo.principal.personId };
    await staff("ages.updateSettings", { adultUnder: 13 });
    try {
      expect((await asks(leo)).reason).toMatchObject({
        code: "with_adult",
        words: "An adult must be with you. They check in first, then you can.",
      });
      await staff("person.link.add", link);
      await staff("visit.checkIn", { personId: priya.principal.personId });
      expect((await asks(leo)).code).toBe(CODE);
      // Somebody old enough is asked nothing.
      expect((await asks(await onPlan("2010-01-01"))).code).toBe(CODE);
    } finally {
      await staff("ages.updateSettings", { adultUnder: null });
    }
  });

  it("something they need first, for people under an age or everyone, until they have it", async () => {
    const skill = await create(SKILL, { name: "Gym induction" });
    const items = [{ of: SKILL, id: skill }];
    const who = await onPlan("2010-06-01");
    const grown = await onPlan();
    await settings({ needs: { under: 17, items } });
    expect((await staff("door.settings.get", {})).needs).toEqual({
      match: "all",
      under: 17,
      items,
    });
    // It is asked at 16, and not of a grown up.
    expect((await asks(who)).reason).toMatchObject({
      code: "needs",
      step: "message",
      words: "Under 17, getting in needs Gym induction first. Ask us how to get it.",
    });
    expect((await asks(grown)).code).toBe(CODE);
    const unknown = await onPlan(null);
    expect((await asks(unknown)).reason).toMatchObject({
      code: "birth_date_needed",
      step: "birth_date",
      words: "Under 17, getting in needs Gym induction first. Add your date of birth to carry on.",
    });
    // What they are booked into lets them in, or nobody could come to their induction.
    const booked = await onPlan("2010-06-01");
    await book(booked, minutes(AT_10, 10), "Gym induction");
    expect((await asks(booked)).code).toBe(CODE);
    // Staff read the person's sentence, and let them in with a reason.
    const may = await staff("door.may", { personId: who.principal.personId });
    expect(may.reason).toMatchObject({ code: "needs", label: "Something they need first" });

    // Done: the next time they ask.
    await create(DONE, { name: "Done", person: who.principal.personId, skill });
    expect((await asks(who)).code).toBe(CODE);

    await settings({ needs: { items } });
    expect((await asks(grown)).reason?.words).toBe(
      "Getting in needs Gym induction first. Ask us how to get it.",
    );
    // Held by the door: not to the Trash, and what is not there cannot be asked for.
    const held = await refusal(staff("record.delete", { object: SKILL, id: skill }));
    expect(held.message).toMatch(/in use by 1 location/i);
    const wrong = await refusal(settings({ needs: { items: [{ of: SKILL, id: "nope" }] } }));
    expect(wrong.code).toBe("invalid_input");
    await settings({ needs: null });
    expect((await asks(grown)).code).toBe(CODE);
    await staff("record.delete", { object: SKILL, id: skill });
  });

  it("a document to sign, and an extra one when nobody is on", async () => {
    const who = await onPlan();
    const docs = await Promise.all(
      [
        ["door", "Gym rules"],
        ["door_alone", "Training alone"],
      ].map(([point, title]) =>
        publishAgreement((name, input) => staff(name, input), "waiver", {
          points: [point as string],
          title: title as string,
        }),
      ),
    );
    try {
      expect((await asks(who)).reason).toMatchObject({
        code: "sign",
        step: "sign",
        words: "Read and sign Gym rules first.",
        documentIds: [docs[0]?.id],
      });
      await staff("agreement.detach", { documentId: docs[0]?.id, points: ["door"] });
      expect((await asks(who)).code).toBe(CODE);
      expect((await asks(who, AT_22)).reason).toMatchObject({
        code: "sign_alone",
        words: "Read and sign Training alone to get in when nobody is on.",
      });
    } finally {
      await rawSql.run(
        "DELETE FROM core_agreement_point WHERE document_id IN (?, ?)",
        docs[0]?.id,
        docs[1]?.id,
      );
    }
  });

  it("money owed for longer than the business said, until it is paid", async () => {
    const who = await onPlan();
    const id = newId("order");
    const due = minutes(AT_10, -21 * DAY);
    await rawSql.run(
      `INSERT INTO core_order (id, person_id, state, currency, total, paid, placed_as, balance_due_at, created_at, updated_at)
       VALUES (?, ?, 'part_paid', 'AUD', 6900, 500, 'staff', ?, ?, ?)`,
      id,
      who.principal.personId,
      due,
      due,
      due,
    );
    expect((await asks(who)).reason).toMatchObject({
      code: "owing",
      step: "pay",
      words: "You owe $64.00. Pay it to get in.",
    });
    await settings({ owingDays: 30 });
    expect((await asks(who)).code).toBe(CODE);
    await settings({ owingDays: 14 });
    expect((await asks(who)).reason?.code).toBe("owing");
    await rawSql.run(
      "UPDATE core_order SET state = 'paid', paid = total, version = version + 1 WHERE id = ?",
      id,
    );
    expect((await asks(who)).code).toBe(CODE);
  });

  it("a parent's debt stops their child here only when the business holds children too", async () => {
    const parent = await onPlan();
    const child = await onPlan("2013-05-01");
    const due = minutes(AT_10, -21 * DAY);
    await rawSql.run(
      `INSERT INTO core_person_link (id, guardian_id, dependant_id, kind, created_by, created_at)
       VALUES (?, ?, ?, 'guardian', 'usr_x', ?)`,
      newId("personLink"),
      parent.principal.personId,
      child.principal.personId,
      due,
    );
    await rawSql.run(
      `INSERT INTO core_order (id, person_id, state, currency, total, paid, placed_as, balance_due_at, created_at, updated_at)
       VALUES (?, ?, 'part_paid', 'AUD', 6900, 500, 'staff', ?, ?, ?)`,
      newId("order"),
      parent.principal.personId,
      due,
      due,
      due,
    );
    expect((await asks(parent)).reason?.code).toBe("owing");
    expect((await asks(child)).code).toBe(CODE);
    await staff("person.hold.settings.update", { owingChildren: true });
    try {
      // How much, and that it is their parent's, is not theirs to read.
      expect((await asks(child)).reason).toMatchObject({
        code: "owing",
        step: "message",
        words: expect.not.stringContaining("64.00"),
      });
    } finally {
      await staff("person.hold.settings.update", { owingChildren: false });
    }
  });

  it("someone put on hold a minute ago loses a code already on the screen", async () => {
    const who = await onPlan();
    const shown = await own(who, "me.getIn.code");
    expect(shown).toMatchObject({
      code: CODE,
      warning: "Coming in with someone who isn't a customer counts as a warning.",
    });
    expect(shown.showFor).toBe(30);
    const next = minutes(AT_10, 1);
    await staff(
      "person.hold.start",
      { personId: who.principal.personId, note: "Private words 81cc", words: "Come and see us" },
      next,
    );
    const again = await own(who, "me.getIn.code", {}, next);
    expect(again).toMatchObject({ code: null, showFor: null, reason: { code: "on_hold" } });
    expect(again.reason.words).toContain("Come and see us");
    expect(JSON.stringify(again)).not.toContain("81cc");
  });
});

describe("only for what they have booked", () => {
  it("the button shows from 15 minutes before, until it ends", async () => {
    const who = await someone();
    await create(PASS, {
      title: "Ten",
      person: who.principal.personId,
      plan: pass,
      uses: 10,
      from: "2027-01-01T00:00:00.000Z",
    });
    expect(await asks(who)).toMatchObject({
      button: false,
      reason: { code: "bookings_only", step: "book" },
    });
    await book(who, minutes(AT_10, 16), "Yoga");
    expect(await asks(who)).toMatchObject({
      button: false,
      reason: {
        code: "bookings_only",
        step: "wait",
        words: "You are booked into Yoga. The door opens for you from 10:01 am.",
      },
    });
    expect(await asks(who, minutes(AT_10, 1))).toMatchObject({ button: true, code: CODE });
    expect((await asks(who, minutes(AT_10, 75))).code).toBe(CODE);
    expect((await asks(who, minutes(AT_10, 76))).code).toBeNull();
    await settings({ opensBefore: 30 });
    expect((await asks(who)).code).toBe(CODE);
  });
});

describe("something booked with money still to pay", () => {
  it("opens nothing by itself, and a plan that opens the door still does", async () => {
    const who = await someone();
    const session = (values: Record<string, unknown>) =>
      create(`${EXT}.session`, {
        name: "S",
        person: who.principal.personId,
        startsAt: AT_10,
        endsAt: minutes(AT_10, 60),
        ...values,
      });
    const owed = await session({ amount: 3000 });
    const words = "Pay for Session at the desk to get in.";
    expect((await asks(who)).reason).toMatchObject({ code: "owing", step: "message", words });
    expect((await asks(who, AT_22)).reason?.code).toBe("no_plan");
    await staff("record.update", {
      object: `${EXT}.session`,
      id: owed,
      values: { paidAt: AT_10 },
    });
    expect((await asks(who)).code).toBe(CODE);
    // Something paid for lets them in, whatever else is still to pay; so does a plan.
    await session({ amount: 3000 });
    expect((await asks(who)).code).toBe(CODE);
    const planned = await onPlan();
    await create(`${EXT}.session`, {
      name: "S",
      person: planned.principal.personId,
      startsAt: AT_10,
      endsAt: minutes(AT_10, 60),
      amount: 3000,
    });
    expect((await asks(planned)).code).toBe(CODE);
  });

  it("is no way round what the door needs first, for somebody a plan lets in", async () => {
    const who = await onPlan();
    const skill = await create(SKILL, { name: "Induction" });
    await settings({ needs: { items: [{ of: SKILL, id: skill }] } });
    expect((await asks(who)).reason?.code).toBe("needs");
    await create(`${EXT}.session`, {
      name: "S",
      person: who.principal.personId,
      startsAt: AT_10,
      endsAt: minutes(AT_10, 60),
      amount: 3000,
    });
    expect((await asks(who)).reason?.code).toBe("needs");
    await settings({ needs: null });
    expect((await asks(who)).code).toBe(CODE);
  });
});

describe("the code", () => {
  it("is in no audit row, no other answer, and is given to people only", async () => {
    const who = await onPlan();
    await own(who, "me.getIn.code");
    expect(await staff("door.code.get", {})).toEqual({ code: CODE });
    const got = await staff("door.settings.get", {});
    expect(got).toMatchObject({ way: "code", code: { setAt: AT_10 }, helpPhone: "02 5550 0100" });
    const answers = [
      got,
      await staff("door.log", {}),
      await staff("visit.list", {}),
      await staff("door.may", { personId: who.principal.personId }),
      await own(who, "me.getIn"),
      await rawSql.all(
        "SELECT * FROM core_audit WHERE operation LIKE 'door.%' OR operation LIKE 'me.%'",
      ),
      await rawSql.all("SELECT * FROM core_door"),
      await rawSql.all("SELECT * FROM core_door_event"),
      await rawSql.all("SELECT * FROM core_activity"),
    ];
    expect(JSON.stringify(answers)).not.toContain(CODE);
    for (const actor of ["assistant", "mcp", "automation"] as const) {
      for (const [name, input] of [
        ["door.code.get", {}],
        ["door.code.set", { code: "9999" }],
      ] as const) {
        const said = await refusal(invokeByName(name, input, as(AT_10, admin, { actor })));
        expect(said.code).toBe("forbidden");
      }
    }
    expect((await refusal(staff("door.code.get", {}, AT_10, member))).code).toBe("forbidden");
    // An AI's change to who gets in waits for a person.
    const queued = (await invokeByName(
      "door.settings.update",
      { aloneAge: null },
      as(AT_10, admin, { actor: "assistant" }),
    ).catch((e: Any) => e)) as Any;
    expect(JSON.stringify(queued)).toMatch(/approval|review|queued/i);
    expect((await staff("door.settings.get", {})).aloneAge).toBe(18);
  });

  it("a new code shows at once; letters are kept as the keypad has them", async () => {
    const who = await onPlan();
    await staff("door.code.set", { code: "77a*" });
    expect((await asks(who)).code).toBe("77A*");
    expect((await refusal(staff("door.code.set", { code: "12 34" }))).code).toBe("invalid_input");
  });

  it("a way of one code needs a code; without it staff let people in and there is no button", async () => {
    await rawSql.run("DELETE FROM core_door");
    expect((await refusal(settings({ way: "code" }))).details).toMatchObject({
      rule: "no_door_code",
    });
    const who = await onPlan();
    expect(await own(who, "me.getIn")).toMatchObject({ way: null, button: false });
    expect((await refusal(own(who, "me.getIn.code"))).details).toMatchObject({
      rule: "no_door_code",
    });
  });

  it("each showing is written down once, and admins are told when it is old", async () => {
    const who = await onPlan();
    await own(who, "me.getIn.code");
    await own(who, "me.getIn.code", {}, minutes(AT_10, 1));
    expect((await own(who, "me.getIn.code", {}, minutes(AT_10, 30))).warning).toBeNull();
    const { items } = await staff("door.log", { personId: who.principal.personId });
    expect(items.map((i: Any) => [i.what, i.at, i.until])).toEqual([
      ["shown", minutes(AT_10, 30), minutes(AT_10, 30)],
      ["shown", AT_10, minutes(AT_10, 1)],
    ]);
    const weeks = (n: number) => minutes(AT_10, n * 7 * DAY);
    expect(await remindDoorCodes(db.query, minutes(weeks(8), -1))).toBe(0);
    expect(await remindDoorCodes(db.query, weeks(8))).toBe(1);
    await remindDoorCodes(db.query, weeks(9));
    await remindDoorCodes(db.query, weeks(16));
    const told = await rawSql.all<{ body: string }>(
      "SELECT body FROM core_notifications WHERE title = 'Time to change the door code' AND user_id = ?",
      admin.id,
    );
    expect(told.map((t) => t.body.match(/for \d+ weeks/)?.[0]).sort()).toEqual([
      "for 16 weeks",
      "for 8 weeks",
    ]);
    expect(told.some((t) => t.body.includes(CODE))).toBe(false);
    expect(await purgeDoorEvents(db.query, minutes(AT_10, 89 * DAY))).toBe(0);
    expect(await purgeDoorEvents(db.query, minutes(AT_10, 91 * DAY))).toBeGreaterThan(0);
  });
});

describe("the check-in tablet", () => {
  async function tablet() {
    let credential: string | null = null;
    const desk = (now: string) => ({
      desk: {
        ...DESK,
        request: {
          credential,
          token: null,
          userAgent: "Fixture tablet browser",
          address: "192.0.2.20",
          issue: (cookies: { credential?: string }) => {
            if (cookies.credential !== undefined) credential = cookies.credential;
          },
        },
      },
      clock: () => new Date(now),
      personCodes: keys,
    });
    const made = (await invokeByName(
      "device.enrol",
      { name: unique("Front desk"), use: "role", role: CHECKIN_ROLE },
      as(AT_10, admin, { desk: DESK }),
    )) as Any;
    await invokeByName(
      "device.claim",
      { code: made.code },
      outside({ kind: "public" } as never, desk(AT_10) as never),
    );
    const deviceCtx = (now: string): DeviceInvocationContext =>
      ({ principal: { kind: "device" }, db, ...desk(now) }) as DeviceInvocationContext;
    return {
      id: made.device.id as string,
      call: (name: string, input: unknown, now = AT_10): Promise<Any> =>
        invokeByName(name, input, deviceCtx(now)),
    };
  }
  let card = 0;
  async function cardOf(who: Buyer) {
    const code = `CARD-${unique("x").toUpperCase()}-${++card}`;
    await staff("personCode.issueCard", {
      personId: who.principal.personId,
      code,
      label: "Fob",
    });
    return code;
  }

  it("lets them in with a first name and their class, and ticks it: one visit", async () => {
    const device = await tablet();
    const who = await onPlan();
    const booking = await book(who, minutes(AT_10, 20), "Boxing");
    const code = await cardOf(who);
    const said = await device.call("visit.arrive", { code });
    expect(said).toMatchObject({
      result: "welcome",
      booked: { title: "Boxing", startsAt: minutes(AT_10, 20) },
      timezone: ZONE,
    });
    expect(said.firstName).toMatch(/^Given-/);
    const got = await staff("record.get", { object: BOOKING, id: booking });
    expect(got.values).toMatchObject({ state: "attended", markedAt: AT_10 });
    // Held up again, and ticked again by the coach: still one.
    await device.call("visit.arrive", { code }, minutes(AT_10, 2));
    expect(await visits(who)).toMatchObject([{ how: "tablet", record_id: booking }]);
    const log = JSON.stringify(
      await rawSql.all("SELECT * FROM core_audit WHERE operation = 'visit.arrive'"),
    );
    expect(log).not.toContain(code);
    expect(log).not.toContain(said.firstName);
  });

  it("says only to see the desk for every reason; why is in the staff's list", async () => {
    const device = await tablet();
    const [none, owes] = [await someone(), await onPlan()];
    await staff("person.hold.start", {
      personId: owes.principal.personId,
      words: "Secret words",
      note: "Secret note",
    });
    const stopped: Any[] = [];
    for (const who of [none, owes]) {
      expect(await device.call("visit.arrive", { code: await cardOf(who) })).toEqual({
        result: "desk",
        firstName: null,
        booked: null,
        timezone: ZONE,
        locked: null,
      });
      expect(await visits(who)).toEqual([]);
      const { items } = await staff("door.log", { personId: who.principal.personId });
      stopped.push(...items);
    }
    expect(stopped.map((i) => [i.what, i.reason, i.tablet])).toEqual([
      ["stopped", "No plan or pass", true],
      ["stopped", "On hold", true],
    ]);
    expect(JSON.stringify(stopped)).not.toContain("Secret");
    expect(await device.call("visit.arrive", { code: "NOT-A-CARD" })).toMatchObject({
      result: "not_found",
    });
  });

  it("reaches its own call and nothing else, and no one else reaches it", async () => {
    const device = await tablet();
    for (const name of [
      "visit.list",
      "door.may",
      "door.code.get",
      "me.getIn.code",
      "person.list",
    ]) {
      expect((await refusal(device.call(name, {}))).code).toBe("unknown_operation");
    }
    const who = await onPlan();
    await expect(own(who, "visit.arrive", { code: "x" })).rejects.toThrow();
    await expect(staff("visit.arrive", { code: "x" })).rejects.toThrow();
    // With a tablet on, a member at a place with no code holds up their own.
    await settings({ way: "staff" });
    expect(await own(who, "me.getIn")).toMatchObject({ way: "tablet", button: true });
    await staff("device.revoke", { deviceId: device.id });
  });
});

describe("visits", () => {
  it("staff check someone in with no class; twice in three hours is one", async () => {
    const who = await onPlan();
    const personId = who.principal.personId;
    expect(await staff("visit.checkIn", { personId })).toMatchObject({
      result: "checked_in",
      ticked: null,
      at: AT_10,
    });
    expect(await staff("visit.checkIn", { personId }, minutes(AT_10, 179))).toMatchObject({
      result: "already",
      at: AT_10,
    });
    expect((await staff("visit.checkIn", { personId }, minutes(AT_10, 181))).result).toBe(
      "checked_in",
    );
    expect(await visits(who)).toHaveLength(2);
    const now = await staff("visit.list", {}, minutes(AT_10, 181));
    expect(now.items[0]).toMatchObject({ personId, how: "staff", by: admin.name });
    await staff("visit.undo", { id: now.items[0].id }, minutes(AT_10, 182));
    expect(await visits(who)).toHaveLength(1);
    const theirs = await staff("visit.list", { personId, hours: 24 }, minutes(AT_10, 200));
    expect(theirs).toMatchObject({ total: 1 });
  });

  it("two check-ins at the same moment are one", async () => {
    const who = await onPlan();
    const personId = who.principal.personId;
    await Promise.all([1, 2, 3].map(() => staff("visit.checkIn", { personId })));
    expect(await visits(who)).toHaveLength(1);
  });

  it("someone stopped is let past with a reason, for the reasons staff were shown", async () => {
    const who = await someone();
    const personId = who.principal.personId;
    await staff("person.hold.start", { personId, covers: "door" });
    const refused = await staff("visit.checkIn", { personId });
    expect(refused).toMatchObject({
      result: "refused",
      reason: { code: "on_hold", label: "On hold" },
    });
    const anyway = (rules: string[]) => ({
      personId,
      anyway: { rules, reason: "Came to talk it over" },
    });
    // Another reason stands behind the first: it is said, not passed unseen.
    expect(await staff("visit.checkIn", anyway(["on_hold"]))).toMatchObject({
      result: "refused",
      reason: { code: "no_plan" },
    });
    expect(await visits(who)).toEqual([]);
    expect(await staff("visit.checkIn", anyway(["on_hold", "no_plan"]))).toMatchObject({
      result: "checked_in",
    });
    const { items } = await staff("visit.list", { personId });
    expect(items[0]).toMatchObject({
      passed: "On hold, No plan or pass",
      reason: "Came to talk it over",
    });
  });

  it("a reason given for someone already in is kept on that visit", async () => {
    const who = await onPlan();
    const personId = who.principal.personId;
    await staff("visit.checkIn", { personId });
    await staff("person.hold.start", { personId, covers: "door" });
    const anyway = { rules: ["on_hold"], reason: "Came back for a bag" };
    await staff("visit.checkIn", { personId, anyway }, minutes(AT_10, 20));
    const { items } = await staff("visit.list", { personId });
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ passed: "On hold", reason: "Came back for a bag" });
  });

  it("a class ticked is a visit, and unticked is not, unless they came in another way", async () => {
    const who = await onPlan();
    const id = await book(who, minutes(AT_10, 5));
    const mark = (state: string, now: string) =>
      staff("record.update", { object: BOOKING, id, values: { state } }, now);
    await mark("attended", minutes(AT_10, 6));
    expect(await visits(who)).toMatchObject([{ how: "class", record_id: id }]);
    await mark("booked", minutes(AT_10, 7));
    expect(await visits(who)).toEqual([]);
    await mark("attended", minutes(AT_10, 8));
    await own(who, "me.getIn.code", {}, minutes(AT_10, 9));
    expect(await visits(who)).toMatchObject([{ how: "code", record_id: id }]);
    await mark("booked", minutes(AT_10, 10));
    expect(await visits(who)).toMatchObject([{ how: "code", record_id: null }]);
    // Ticked the next day, the visit is when the class was on.
    const late = await someone();
    await joins(late);
    const other = await book(late, minutes(AT_10, 5));
    await staff(
      "record.update",
      { object: BOOKING, id: other, values: { state: "attended" } },
      minutes(AT_10, DAY),
    );
    expect((await visits(late))[0]?.at).toBe(minutes(AT_10, 5));
  });

  const session = (who: Buyer, startsAt: string) =>
    create(SESSION, {
      name: "One to one",
      person: who.principal.personId,
      startsAt,
      endsAt: minutes(startsAt, 60),
    });
  const stateOf = async (id: string) =>
    (await staff("record.get", { object: SESSION, id })).values.state;

  it("one the host marks by itself is no visit; marked by staff later, it is", async () => {
    const who = await onPlan();
    const id = await session(who, AT_10);
    const later = minutes(AT_10, 95);
    await runTimedMovesDue(db, { clock: () => new Date(later) });
    expect(await stateOf(id)).toBe("attended");
    expect(await visits(who)).toEqual([]);
    const mark = (state: string) =>
      staff("record.update", { object: SESSION, id, values: { state } }, minutes(AT_10, DAY));
    await mark("no_show");
    await mark("attended");
    expect(await visits(who)).toMatchObject([{ how: "class", record_id: id, at: AT_10 }]);
  });

  it("coming early keeps the visit with its booking, and ticks it only once it may be", async () => {
    const who = await onPlan();
    const { personId } = who.principal;
    const id = await session(who, minutes(AT_10, 50));
    expect(await staff("visit.checkIn", { personId })).toMatchObject({
      result: "checked_in",
      ticked: null,
    });
    expect(await stateOf(id)).toBe("booked");
    expect(await visits(who)).toMatchObject([{ how: "staff", record_id: id }]);
    expect((await staff("visit.checkIn", { personId }, minutes(AT_10, 5))).result).toBe("already");
    expect(await staff("visit.checkIn", { personId }, minutes(AT_10, 51))).toMatchObject({
      result: "checked_in",
      ticked: { id },
    });
    expect(await stateOf(id)).toBe("attended");
    expect(await visits(who)).toHaveLength(1);
  });

  it("a merge keeps both people's visits as one, and an erase removes them", async () => {
    const [keep, goes] = [await onPlan(), await onPlan()];
    for (const who of [keep, goes]) {
      await staff("visit.checkIn", { personId: who.principal.personId });
    }
    await staff("visit.checkIn", { personId: goes.principal.personId }, minutes(AT_10, DAY));
    await rawSql.run("DELETE FROM core_customer WHERE id = ?", goes.principal.customerId);
    await staff("person.merge", {
      survivorId: keep.principal.personId,
      mergedId: goes.principal.personId,
    });
    expect(await visits(keep)).toHaveLength(2);
    await staff("person.erase", { id: keep.principal.personId });
    expect(await visits(keep)).toEqual([]);
  });

  it("a member is told nothing of how busy it is, and a coach's settings stay theirs", async () => {
    const who = await onPlan();
    for (const name of ["visit.list", "door.log", "door.may", "door.settings.get"]) {
      await expect(own(who, name, {})).rejects.toThrow();
    }
    expect(
      (await refusal(staff("door.settings.update", { aloneAge: 1 }, AT_10, member))).code,
    ).toBe("forbidden");
    const hidden = coreRegistry
      .list()
      .filter((op) => /^(door\.code|visit\.arrive|me\.getIn)/.test(op.name));
    expect(hidden.map((op) => op.mcp?.expose)).toEqual(hidden.map(() => false));
    expect(MAIN_LOCATION_ID).toBeTruthy();
  });
});

// Stage 187: what brings somebody in and carries them through their first weeks, on the shipped
// Bookings, Memberships and Levels in the real host, with real Postgres and the fake payment
// provider: a free pass taken by its holder with no card, once each or once every so many months;
// a starter course that opens the group classes the moment it is finished; a first assessment
// that people already here do not need; what comes with a plan; and the gym's own messages, which
// stop when somebody joins or leaves.
import {
  type ActingUser,
  beginProductSetup,
  type CustomerPrincipal,
  type InvocationContext,
  type OutsideInvocationContext,
  refreshSchemaRegistry,
  runProductSetup,
} from "@composable-os/core";
import { env } from "@composable-os/db/testing/env";
import { beforeAll, describe, expect, it } from "vitest";
import { setup } from "../../../products/gym/setup.ts";
import { integrationRuntime } from "../src/integrations/runtime.ts";
import Runner from "../src/runner.ts";
import { dispatch, runWorkflows, setPreset, withEvents } from "./automation-fixture.ts";
import { rawSql } from "./database.ts";
import { executionContext } from "./execution-context.ts";
import {
  createAdmin,
  createMember,
  createMonthlyPlan,
  db,
  newCustomer,
  refusal,
  run,
  unique,
} from "./helpers.ts";
import { waitDelivered } from "./jobs.ts";
import { hostWith } from "./pack-files.ts";

const PACKS = ["bookings", "memberships", "levels", "pipelines"];
const gymWithPipelines = hostWith(...PACKS);
const integrations = integrationRuntime(env);
const runner = new Runner(executionContext(), env as unknown as Env);
const RETURN = "https://gym.test/account";
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const PLAN = "memberships.plan";
const PASSTYPE = "memberships.passtype";
const PASS = "memberships.pass";
const SKILL = "levels.skill";

let admin: ActingUser;
const base = { db, integrations, extensionHost: gymWithPipelines };
const staff = (extra: Partial<InvocationContext> = {}): InvocationContext => ({
  actor: "human",
  user: admin,
  origin: { surface: "ui" },
  ...base,
  ...extra,
});
const as = (principal: CustomerPrincipal): OutsideInvocationContext => ({ principal, ...base });
const create = async (object: string, values: Record<string, unknown>) =>
  (await run<{ id: string }>("record.create", { object, values }, staff())).id;
const member = async (label: string) =>
  (await newCustomer(staff(), label, { domain: "first-weeks.test" })).principal;

interface Held {
  id: string;
  kind: string;
  title: string | null;
  live: boolean;
  period: { left: number | null } | null;
}
const holds = async (who: CustomerPrincipal) =>
  (await run<{ holdings: Held[] }>("x.memberships.mine", {}, as(who))).holdings;
const take = (who: CustomerPrincipal, passTypeId: string, more: Record<string, unknown> = {}) =>
  run<{ passId: string; title: string }>(
    "x.memberships.takePass",
    { passTypeId, ...more },
    as(who),
  );

/** As staff, with every automation it sets off run to its end. */
async function heard(name: string, input: unknown): Promise<void> {
  const { messages } = await withEvents(admin, name, input, { extensionHost: gymWithPipelines });
  await runWorkflows(() => dispatch(messages));
}

let passes = 0;
const passType = (values: Record<string, unknown>) => {
  passes += 1;
  return create(PASSTYPE, {
    title: `Pass ${passes}`,
    price: 0,
    uses: 1,
    validDays: 14,
    onePerPerson: true,
    status: "on_sale",
    ...values,
  });
};

async function klass(classType: string, inMs = DAY + 2 * HOUR): Promise<string> {
  const startsAt = Date.now() + inMs;
  return create("bookings.class", {
    classType,
    startsAt: new Date(startsAt).toISOString(),
    endsAt: new Date(startsAt + HOUR).toISOString(),
    timezone: "UTC",
    places: 10,
  });
}
const book = (who: CustomerPrincipal, classId: string) =>
  run<{ result: string; reason?: string; message?: string; bookingId?: string }>(
    "x.bookings.book",
    { classId },
    as(who),
  );

/** The fake provider's page: pay. */
async function join(who: CustomerPrincipal, plan: string) {
  const { url } = await run<{ url: string }>(
    "subscription.start",
    { plan: { object: PLAN, id: plan }, returnUrl: RETURN },
    as(who),
  );
  const paid = await runner.gatekeeperFetch(
    "payments",
    new Request(url, {
      method: "POST",
      body: new URLSearchParams({ outcome: "pay" }),
      redirect: "manual",
    }),
  );
  expect(paid.status).toBe(303);
  await waitDelivered(
    async () => expect((await holds(who)).some((h) => h.kind === "membership")).toBe(true),
    { timeout: 20_000 },
  );
}

beforeAll(async () => {
  admin = await createAdmin();
  await setPreset("balanced");
  await refreshSchemaRegistry(db.query);
  for (const id of PACKS) {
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
  // The gym's own moves and pipelines to start from, as a new gym gets them.
  const product = { id: "first-weeks", setup: setup.filter((e) => e.key.startsWith("pipelines:")) };
  await beginProductSetup(db, product.id, { as: "new" });
  const made = await runProductSetup({ db, product, extensionHost: gymWithPipelines });
  expect(made.results.filter((r) => r.outcome !== "applied")).toEqual([]);
}, 180_000);

describe("a free pass, taken by its holder", { timeout: 60_000 }, () => {
  it("is theirs at once with no order, and a second is refused kindly", async () => {
    const visit = await passType({ title: "Free first visit" });
    const priya = await member("free");
    const got = await take(priya, visit);
    expect(got.title).toBe("Free first visit");
    expect(await holds(priya)).toEqual([
      expect.objectContaining({ id: got.passId, kind: "pass", live: true }),
    ]);
    const orders = await rawSql.first<{ n: number }>(
      "SELECT count(*)::int AS n FROM core_order WHERE person_id = ?",
      priya.personId,
    );
    expect(orders?.n).toBe(0);
    const again = await refusal(take(priya, visit));
    expect(JSON.stringify(again)).toContain("once_per_person");
    expect(JSON.stringify(again)).toContain("it's one for each person");
  });

  it("two asked for at the same moment give one", async () => {
    const visit = await passType({});
    const who = await member("race");
    const both = await Promise.allSettled([take(who, visit), take(who, visit)]);
    expect(both.filter((one) => one.status === "fulfilled")).toHaveLength(1);
    expect(await holds(who)).toHaveLength(1);
  });

  it("only what costs nothing, is one each and is on sale; and never a member", async () => {
    const who = await member("rules");
    const paid = await passType({ price: 49 });
    expect(JSON.stringify(await refusal(take(who, paid)))).toContain("not_free");
    const endless = await passType({ onePerPerson: false });
    expect(JSON.stringify(await refusal(take(who, endless)))).toContain("not_free");
    expect((await refusal(take(who, await passType({ status: "draft" })))).code).toBeDefined();
    // New people only: somebody who had anything here is not one.
    const forNew = await passType({ whoCan: ["new"] });
    const held = await member("heldone");
    await run(
      "x.memberships.givePass",
      { personId: held.personId, passTypeId: paid, reason: "Was a member" },
      staff(),
    );
    expect(JSON.stringify(await refusal(take(held, forNew)))).toContain("who");
    expect(await take(who, forNew)).toMatchObject({ passId: expect.any(String) });
  });

  it("no other caller reaches the host's part: only a pack's tool does", async () => {
    const who = await member("direct");
    const visit = await passType({});
    const refused = await refusal(run("order.takeFree", { object: PASSTYPE, id: visit }, as(who)));
    expect(refused.code).toBeDefined();
    expect(await holds(who)).toHaveLength(0);
  });

  it("once every 12 months: refused with the day, then open again after it", async () => {
    const trial = await passType({ title: "Two weeks free", onceEveryMonths: 12 });
    const who = await member("yearly");
    await take(who, trial);
    const early = JSON.stringify(await refusal(take(who, trial)));
    expect(early).toContain("once every 12 months");
    expect(early).toMatch(/from \d{4}-\d{2}-\d{2}/);
    // Over a year ago: the note of it, and the pass itself.
    const yearAgo = new Date(Date.now() - 370 * DAY).toISOString();
    for (const [table, whose] of [
      ["core_sellable_once", "person_id"],
      ["x_memberships_pass", "person"],
    ]) {
      await rawSql.run(
        `UPDATE ${table} SET created_at = ? WHERE ${whose} = ?`,
        yearAgo,
        who.personId,
      );
    }
    await take(who, trial);
    expect((await holds(who)).filter((h) => h.kind === "pass")).toHaveLength(2);
    // One sold once for good still counts the one they had a year ago.
    const intro = await passType({ price: 20 });
    expect(
      JSON.stringify(await refusal(run("x.memberships.buy", { passTypeId: intro }, as(who)))),
    ).toContain("once_per_person");
  });

  it("staff void one nobody paid for", async () => {
    const who = await member("voided");
    const { passId } = await take(who, await passType({}));
    await run("x.memberships.voidPass", { passId, reason: "Given in error" }, staff());
    const { values } = await run<{ values: { status: string } }>(
      "record.get",
      { object: PASS, id: passId },
      staff(),
    );
    expect(values.status).toBe("void");
  });
});

describe("a starter course and a first assessment", { timeout: 90_000 }, () => {
  let set: string;
  let group: string;
  let starter: string;
  let done: string;

  beforeAll(async () => {
    set = await create("levels.set", { name: "First steps", kind: "skill", style: "mark" });
    starter = await create("bookings.classtype", { name: "Starter session" });
    done = await create(SKILL, {
      name: "Starter course",
      set,
      order: 0,
      fromClass: starter,
      autoClasses: 3,
    });
    group = await create("bookings.classtype", {
      name: "Group class",
      needs: { items: [{ of: SKILL, id: done }] },
    });
  });

  it("finishing its three sessions opens the group classes the same minute", async () => {
    const course = await passType({
      title: "Starter course",
      price: 220,
      uses: 3,
      onePerPerson: false,
      classTypes: [starter],
    });
    const who = await member("starter");
    await run(
      "x.memberships.givePass",
      { personId: who.personId, passTypeId: course, reason: "Paid at the desk" },
      staff(),
    );
    const next = await klass(group);
    const told = await book(who, next);
    expect(told).toMatchObject({ result: "refused", reason: "needs" });
    expect(told.message).toContain("Group class needs Starter course first.");
    const any = await passType({ price: 10, uses: 10, onePerPerson: false });
    await run(
      "x.memberships.givePass",
      { personId: who.personId, passTypeId: any, reason: "Test" },
      staff(),
    );
    for (let session = 1; session <= 3; session += 1) {
      expect(await book(who, next)).toMatchObject({ result: "refused", reason: "needs" });
      // Booked at the desk half an hour before, then ticked in.
      const { bookingId } = await run<{ bookingId: string }>(
        "x.bookings.bookFor",
        { classId: await klass(starter, 30 * 60_000), personId: who.personId },
        staff(),
      );
      await heard("record.update", {
        object: "bookings.booking",
        id: bookingId,
        values: { state: "attended" },
      });
    }
    expect(await book(who, next)).toMatchObject({ result: "booked" });
  });

  it("staff marking somebody who trained elsewhere opens them too", async () => {
    const who = await member("elsewhere");
    await run(
      "x.memberships.givePass",
      {
        personId: who.personId,
        passTypeId: await passType({ price: 10, onePerPerson: false }),
        reason: "Test",
      },
      staff(),
    );
    const id = await klass(group);
    expect(await book(who, id)).toMatchObject({ result: "refused", reason: "needs" });
    await run("x.levels.tickSkill", { personId: who.personId, skillId: done }, staff());
    expect(await book(who, id)).toMatchObject({ result: "booked" });
  });

  it("an assessment is asked only of people new since a day", async () => {
    const service = await create("bookings.service", {
      title: "Assessment",
      length: 30,
      step: 30,
    });
    const assessed = await create(SKILL, {
      name: "Assessment",
      set,
      order: 1,
      fromOneToOne: service,
      autoOneToOne: true,
    });
    const today = new Date().toISOString().slice(0, 10);
    const type = await create("bookings.classtype", {
      name: "Strength",
      needs: { since: today, items: [{ of: SKILL, id: assessed }] },
    });
    const id = await klass(type);
    const fresh = await member("fresh");
    const plain = await passType({ price: 10, uses: 5, onePerPerson: false });
    await run(
      "x.memberships.givePass",
      { personId: fresh.personId, passTypeId: plain, reason: "Test" },
      staff(),
    );
    expect(await book(fresh, id)).toMatchObject({ result: "refused", reason: "needs" });
    // Asked only of people who start from tomorrow, somebody here today is let past.
    const tomorrow = new Date(Date.now() + 2 * DAY).toISOString().slice(0, 10);
    const later = await create("bookings.classtype", {
      name: "Power",
      needs: { since: tomorrow, items: [{ of: SKILL, id: assessed }] },
    });
    const power = await klass(later);
    expect(await book(fresh, power)).toMatchObject({ result: "booked" });
    // Somebody who has never been here is not.
    const stranger = await member("stranger");
    const desk = { classId: power, personId: stranger.personId, paidAtDesk: true };
    expect(await run("x.bookings.bookFor", desk, staff())).toMatchObject({
      result: "refused",
      reason: "needs",
    });

    // Come to it, the class is open to them, with nobody ticking anything.
    const user = await createMember();
    const coach = await create("bookings.staffmember", { name: unique("Coach "), user: user.id });
    const made = await run<{ result: string; appointmentId: string }>(
      "x.bookings.bookAppointment",
      {
        serviceId: service,
        startsAt: new Date(Date.now() - 10 * 60_000).toISOString(),
        personId: fresh.personId,
        staffMemberId: coach,
        paidAtDesk: true,
      },
      staff(),
    );
    expect(made.result).toBe("booked");
    await heard("x.bookings.markAppointment", {
      appointmentId: made.appointmentId,
      mark: "attended",
    });
    expect(await book(fresh, id)).toMatchObject({ result: "booked" });
  });
});

describe("what comes with a plan", { timeout: 60_000 }, () => {
  it("is given as they join, once each, said on the plan, and staff are asked to hand over the rest", async () => {
    const assessment = await passType({
      title: "Free assessment",
      onePerPerson: false,
      covers: ["sessions"],
    });
    const plan = await createMonthlyPlan(staff(), {
      title: unique("Everything "),
      price: 60,
      status: "on_sale",
      comesWith: [assessment],
      comesWithThing: "A T-shirt",
    });
    const who = await member("joins");
    await join(who, plan);
    const free = (await holds(who)).filter((h) => h.kind === "pass");
    expect(free).toEqual([expect.objectContaining({ title: "Free assessment", live: true })]);
    await waitDelivered(
      async () => {
        const task = await rawSql.first<{ title: string }>(
          "SELECT t.title FROM core_task t JOIN core_task_links l ON l.task_id = t.id WHERE l.record_id = ?",
          who.personId,
        );
        expect(task?.title).toBe("Give a new member: A T-shirt");
      },
      { timeout: 20_000 },
    );
  });

  it("what a plan gave can't be taken free as well", async () => {
    const assessment = await passType({ title: "Free assessment", covers: ["sessions"] });
    const plan = await createMonthlyPlan(staff(), {
      title: unique("Given "),
      price: 60,
      status: "on_sale",
      comesWith: [assessment],
    });
    const who = await member("gives");
    await join(who, plan);
    expect(JSON.stringify(await refusal(take(who, assessment)))).toContain("one for each person");
    expect((await holds(who)).filter((h) => h.kind === "pass")).toHaveLength(1);
  });

  it("saving the plan writes what members read of it", async () => {
    const assessment = await passType({ title: "Free assessment", covers: ["sessions"] });
    const { planId } = await run<{ planId: string }>(
      "x.memberships.savePlan",
      {
        title: unique("Said "),
        status: "on_sale",
        comesWith: [assessment],
        comesWithThing: "a gym T-shirt",
        prices: [{ amount: 60, unit: "month" }],
      },
      staff(),
    );
    const { plans } = await run<{ plans: { id: string; comesWith: string | null }[] }>(
      "x.memberships.plans",
      {},
      { principal: { kind: "public" }, ...base },
    );
    expect(plans.find((p) => p.id === planId)?.comesWith).toBe("Free assessment and a gym T-shirt");
  });
});

/** A pipeline made from one of the gym's templates, as the setup page makes it. */
async function fromTemplate(name: string) {
  type Step = {
    name: string;
    move?: string;
    ownMatter?: boolean;
    followUps?: { after: number; kind: "text" | "task"; words: string }[];
  };
  const [{ items: templates }, { items: moves }] = await Promise.all([
    run<{ items: { name: string; steps: Step[]; ends: (Step & { type: "won" | "lost" })[] }[] }>(
      "x.pipelines.templates",
      {},
      staff(),
    ),
    run<{ items: { id: string; key: string | null }[] }>("x.pipelines.moves", {}, staff()),
  ]);
  const template = templates.find((t) => t.name === name);
  if (!template) throw new Error(`No template ${name}`);
  const movesOn = (step: Step) => {
    const id = moves.find((m) => m.key === step.move)?.id;
    return step.move && id ? { movesOn: id } : {};
  };
  const made = await run<{ id: string; steps: { id: string; name: string }[] }>(
    "x.pipelines.pipelineSave",
    {
      name: unique(name),
      steps: template.steps.map((s) => ({ name: s.name, ...movesOn(s) })),
      ends: template.ends.map((e) => ({ name: e.name, type: e.type, ...movesOn(e) })),
    },
    staff(),
  );
  const stepId = (step: string) => made.steps.find((s) => s.name === step)?.id as string;
  for (const step of template.steps) {
    if (!step.followUps) continue;
    await run(
      "followUp.plan.save",
      {
        key: `pipelines.step:${stepId(step.name)}`,
        items: step.followUps.map((f, i) => ({ id: `f${i}`, ...f })),
        ...(step.ownMatter ? { marketing: false } : {}),
      },
      staff(),
    );
  }
  return { stepId };
}

/** Every message and task lined up for a person, on any of their cards, by days from now. */
const linedUp = async (personId: string) =>
  (
    await rawSql.all<{ words: string; status: string; due_at: string }>(
      `SELECT words, status, due_at FROM core_follow_up WHERE person_id = ? ORDER BY due_at, seq`,
      personId,
    )
  ).map((f) => ({
    words: f.words,
    status: f.status,
    days: Math.round((Date.parse(f.due_at) - Date.now()) / DAY),
  }));

describe("the messages of the first weeks", { timeout: 90_000 }, () => {
  it("somebody who joins on day 3 is not asked on day 7 if they are ready to join", async () => {
    const enquiries = await fromTemplate("Enquiries");
    await fromTemplate("First weeks");
    const who = await member("dayThree");
    await run(
      "x.pipelines.cardAdd",
      { personId: who.personId, stepId: enquiries.stepId("Came to trial") },
      staff(),
    );
    const ready = (await linedUp(who.personId)).filter((f) => f.words.startsWith("Ready to join"));
    expect(ready).toEqual([expect.objectContaining({ status: "due", days: 7 })]);

    // They join. Everything still due on the enquiry stops, and their first weeks begin.
    const plan = await createMonthlyPlan(staff(), {
      title: unique("Everything "),
      price: 60,
      status: "on_sale",
    });
    await join(who, plan);
    await waitDelivered(
      async () => {
        const due = (await linedUp(who.personId)).filter((f) => f.status === "due");
        expect(due.map((f) => [f.days, f.words.slice(0, 40)])).toEqual([
          [1, "Hi {first name}, it's good to have you w"],
          [7, "Hi {first name}, how was your first week"],
          [30, "Hi {first name}, that's a month with us."],
          [30, "Ask {first name} how their first month w"],
        ]);
      },
      { timeout: 30_000 },
    );
  });

  it("a free pass moves nobody to Joined", async () => {
    const enquiries = await fromTemplate("Enquiries");
    const who = await member("stillNew");
    await run(
      "x.pipelines.cardAdd",
      { personId: who.personId, stepId: enquiries.stepId("Came to trial") },
      staff(),
    );
    await take(who, await passType({ title: "Free first visit" }));
    const said = await rawSql.all<{ signal: string }>(
      "SELECT signal FROM core_person_signal WHERE person_id = ?",
      who.personId,
    );
    expect(said.map((s) => s.signal)).not.toContain("memberships.passStarted");
    expect((await linedUp(who.personId)).some((f) => f.status === "due")).toBe(true);
  });
});

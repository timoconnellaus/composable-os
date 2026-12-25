// Stage 170 (ADRs 2300 to 2303): who can have what, proof, and offers on memberships, in the host,
// with the plan prices fixture (`who: true`) and its small provider.
//
// What is checked, by the spec's "Done when":
//   1  an intro is refused to a past member on the web, at the desk, and under a second address with
//      the same name and birthday; staff can let them past
//   2  a student price is not theirs before proof is approved, and moves on the right day after it
//      ends, once they were told
//   3  of two offers that fit, the member pays the lower, and the order names that one
//   4  the money off a second child is right after the first child leaves
//   5  what each payment was charged is what the member was shown
import { jsonColumn } from "@composable-os/db";
import { type ExtensionManifest, validateManifest } from "@composable-os/sdk";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { type ActingUser, memoryEventSink, runPlanPriceSweep } from "../src/index.ts";
import { rawSql } from "./database.ts";
import { extId, reconcile } from "./extension-helpers.ts";
import { context, createUser, db, unique } from "./helpers.ts";
import { type Buyer, CURRENCY, createBuyer, outside, refusal, run } from "./order-fixtures.ts";
import { paymentsDouble } from "./payments-double.ts";
import { planPricesFixture } from "./plan-prices-fixture.ts";
import { plusDays, Schedule } from "./plan-schedule.ts";

const GYM = extId("whocan");
const PLAN = `${GYM}.plan`;
const PRICE = `${GYM}.price`;
const PASS_TYPE = `${GYM}.passtype`;
const PASS = `${GYM}.pass`;
const OFFER = `${GYM}.offer`;
const RETURN = "https://gym.example.com/account";
const START = "2027-02-01T00:00:00.000Z";

let events: ReturnType<typeof memoryEventSink>;
const payments = paymentsDouble(() => events);
const { runtime, gw } = payments;
let admin: ActingUser;
let student: string;

let now = START;
const clock = () => new Date(now);
const time = {
  get now() {
    return now;
  },
  set now(at: string) {
    now = at;
  },
  minute: () => runPlanPriceSweep(db, { integrations: runtime, events, clock }),
};
/** The host's minute steps of a few minutes, one after another. */
const minutes = async (schedule?: Schedule) => {
  for (let n = 0; n < 3; n += 1) {
    await time.minute();
    await schedule?.asked();
    now = plusDays(now, 1 / 1440);
  }
};

const staff = () => context(admin, { integrations: runtime, events, clock });
const as = (buyer: Buyer) => outside(buyer.principal, { integrations: runtime, events, clock });
const idOf = (buyer: Buyer) => buyer.principal.personId;

const create = async (object: string, values: Record<string, unknown>) =>
  ((await run("record.create", { object, values }, staff())) as { id: string }).id;

async function plan(title: string, amount: number, values: Record<string, unknown> = {}) {
  const id = await create(PLAN, { title, status: "on_sale", uses: 3, ...values });
  return { id, price: await price(id, amount) };
}
const price = (planId: string, amount: number, values: Record<string, unknown> = {}) =>
  create(PRICE, {
    title: `${amount}`,
    plan: planId,
    amount,
    unit: "week",
    count: 2,
    lengthUnit: "none",
    shown: "shown",
    ...values,
  });

/** An offer that is on. */
async function offer(name: string, values: Record<string, unknown>) {
  const id = await create(OFFER, { name, automatic: true, ...values });
  await run("record.update", { object: OFFER, id, values: { state: "active" } }, staff());
  return id;
}
const end = (id: string) =>
  run("record.update", { object: OFFER, id, values: { state: "ended" } }, staff());

interface Start {
  subscriptionId: string;
  amount: number;
  today: number;
}
const start = (
  ctx: ReturnType<typeof as> | ReturnType<typeof staff>,
  planId: string,
  priceId: string,
  more: Record<string, unknown> = {},
) =>
  run<Start>(
    "subscription.start",
    { plan: { object: PLAN, id: planId }, priceId, returnUrl: RETURN, ...more },
    ctx,
  );
async function join(buyer: Buyer, planId: string, priceId: string, more = {}) {
  const started = await start(as(buyer), planId, priceId, more);
  return { started, schedule: await new Schedule(started.subscriptionId, payments, time).paid() };
}

interface Quote {
  today: number;
  amount: number;
  freeUntil: string | null;
  payments: { amount: number; from: string; every: unknown; times: number | null }[];
  offer: {
    title: string;
    usual: number;
    gift: string | null;
    standing: { until: string | null; after: { amount: number } } | null;
  } | null;
  code: string | null;
}
const quote = (buyer: Buyer, planId: string, priceId: string, more = {}) =>
  run<Quote>(
    "subscription.quote",
    { plan: { object: PLAN, id: planId }, priceId, ...more },
    as(buyer),
  );

/** Each payment of a subscription as its order has it, oldest first. */
async function paid(subscriptionId: string) {
  const rows = await rawSql.all<{ id: string; total: number; period_flag: string | null }>(
    "SELECT id, total, period_flag FROM core_order WHERE subscription_id = ? ORDER BY period_start, created_at",
    subscriptionId,
  );
  return rows.map((row) => {
    expect(row.period_flag).toBeNull();
    return Number(row.total);
  });
}
const offersOn = (subscriptionId: string) =>
  rawSql.all<{ source_id: string; amount: number }>(
    `SELECT a.source_id, a.amount FROM core_order_adjustment a JOIN core_order o ON o.id = a.order_id
     WHERE o.subscription_id = ? ORDER BY o.period_start`,
    subscriptionId,
  );
const mailOf = (personId: string, what: string) =>
  rawSql.all<{ to_address: string; detail: Record<string, unknown> | null; state: string }>(
    "SELECT to_address, detail, state FROM core_offer_mail WHERE person_id = ? AND what = ? ORDER BY created_at",
    personId,
    what,
  );

async function child(parent: Buyer, name: string, birthDate = "2018-03-10") {
  const buyer = await createBuyer(admin, unique(name));
  await run("person.birthDate.set", { personId: idOf(buyer), birthDate }, staff());
  await run("person.link.add", { guardianId: idOf(parent), dependantId: idOf(buyer) }, staff());
  return buyer;
}
/** At the desk: a parent pays for a child's plan. */
async function buyFor(parent: Buyer, kid: Buyer, planId: string, priceId: string) {
  const started = await start(staff(), planId, priceId, {
    email: parent.email,
    holderPersonId: idOf(kid),
  });
  return { started, schedule: await new Schedule(started.subscriptionId, payments, time).paid() };
}

const WHO = "who_can";
const buyPass = (ctx: Parameters<typeof run>[2], id: string, more = {}) =>
  run<{ id: string; total: number }>(
    "order.start",
    { lines: [{ object: PASS_TYPE, id, quantity: 1 }], ...more },
    ctx,
  );
async function payFor(order: { id: string }, ctx: Parameters<typeof run>[2]) {
  await run("order.checkout", { id: order.id, returnUrl: RETURN }, ctx);
  await payments.providerPays(order.id);
}
const passesOf = (buyer: Buyer) =>
  run<{ items: { values: Record<string, unknown> }[] }>(
    "record.list",
    { object: PASS, filter: { field: "person", op: "eq", value: idOf(buyer) } },
    staff(),
  ).then((page) => page.items.map((item) => item.values));

beforeAll(async () => {
  admin = await createUser("admin");
  const m: ExtensionManifest = planPricesFixture(GYM, { who: true });
  expect(validateManifest(m).issues).toEqual([]);
  await reconcile(m);
  const at = new Date().toISOString();
  await rawSql.run(
    "INSERT INTO core_extensions (id, source, status, version, commit_oid, manifest, user_id, installed_at, updated_at) VALUES (?, 'runtime', 'active', '1.0.0', 'c1', ?, ?, ?, ?)",
    GYM,
    jsonColumn(m),
    admin.id,
    at,
    at,
  );
  await run(
    "order.settings.update",
    { currency: CURRENCY, returnOrigins: ["https://gym.example.com"] },
    context(admin),
  );
  await payments.connect(admin.id);
  student = (
    await run<{ id: string }>(
      "proof.kind.save",
      { name: "Student", ask: "Your student card", months: 12 },
      staff(),
    )
  ).id;
});

let ana: Buyer;
beforeEach(async () => {
  events = memoryEventSink();
  now = START;
  ana = await createBuyer(admin, unique("ana"));
});

describe("something for new people (criterion 1)", () => {
  it("is refused to a past member however they buy, and staff can let them past", async () => {
    const intro = await create(PASS_TYPE, { title: "Intro", price: 30, uses: 3, whoCan: ["new"] });
    const { id: weekly, price: usual } = await plan("Unlimited", 50);
    const first = await buyPass(as(ana), intro);
    await payFor(first, as(ana));
    expect(await passesOf(ana)).toHaveLength(1);

    // On the web and in the app, one door: the customer's own.
    const refused = await refusal(buyPass(as(ana), intro));
    expect(refused).toMatchObject({
      code: "invalid_input",
      message: "Intro is for new people. Have a look at what else fits you.",
      details: { rule: WHO, needs: null, self: true },
    });
    // At the desk.
    expect(await refusal(buyPass(staff(), intro, { email: ana.email }))).toMatchObject({
      details: { rule: WHO, self: false },
    });
    // A visitor who only typed an address signs in first.
    const visitor = outside({ kind: "public" }, { integrations: runtime, events, clock });
    expect(await refusal(buyPass(visitor, intro, { email: "someone@else.example" }))).toMatchObject(
      { details: { rule: WHO, needs: "sign_in" } },
    );
    // Staff who were shown it, with why.
    const past = await buyPass(staff(), intro, {
      email: ana.email,
      anyway: { rules: [WHO], reason: "Moved house in the middle of it" },
    });
    expect(past.total).toBe(3000);

    // The same rule on a plan, at its start.
    await run("record.update", { object: PLAN, id: weekly, values: { whoCan: ["new"] } }, staff());
    expect(await refusal(start(as(ana), weekly, usual))).toMatchObject({
      details: { rule: WHO, title: "Unlimited" },
    });
  });

  it("knows a second address by the same name and birthday", async () => {
    const intro = await create(PASS_TYPE, { title: "Trial", price: 30, uses: 3, whoCan: ["new"] });
    const second = await createBuyer(admin, unique("ana2"));
    const same = { displayName: `Priya ${unique("Nair")}` };
    for (const buyer of [ana, second]) {
      await run("person.update", { id: idOf(buyer), ...same }, staff());
      await run(
        "person.birthDate.set",
        { personId: idOf(buyer), birthDate: "1990-04-02" },
        staff(),
      );
    }
    await payFor(await buyPass(as(ana), intro), as(ana));
    expect(await refusal(buyPass(as(second), intro))).toMatchObject({ details: { rule: WHO } });
    // Somebody else with the name, born another day, is new.
    const other = await createBuyer(admin, unique("ana3"));
    await run("person.update", { id: idOf(other), ...same }, staff());
    await run("person.birthDate.set", { personId: idOf(other), birthDate: "1991-04-02" }, staff());
    expect((await buyPass(as(other), intro)).total).toBe(3000);
  });

  it("is for people coming back once they have been away long enough", async () => {
    const back = await create(PASS_TYPE, {
      title: "Welcome back",
      price: 20,
      uses: 5,
      whoCan: ["returning"],
      whoAway: 3,
    });
    const short = await create(PASS_TYPE, { title: "Drop-in", price: 25, uses: 1, days: 30 });
    expect(await refusal(buyPass(as(ana), back))).toMatchObject({
      message:
        "Welcome back is for people back after 3 months or more away. Have a look at what else fits you.",
    });
    await payFor(await buyPass(as(ana), short), as(ana));
    now = plusDays(START, 60);
    expect(await refusal(buyPass(as(ana), back))).toMatchObject({ details: { rule: WHO } });
    now = plusDays(START, 130);
    expect((await buyPass(as(ana), back)).total).toBe(2000);
  });

  it("asks a local for their postcode, given once", async () => {
    const local = await create(PASS_TYPE, {
      title: "Locals",
      price: 20,
      uses: 5,
      whoCan: ["locals"],
      whoPostcodes: "2261, 2260",
    });
    expect(await refusal(buyPass(as(ana), local))).toMatchObject({
      message: "Locals is for locals. Add your postcode to carry on.",
      details: { needs: "postcode" },
    });
    await run("me.postcode.set", { postcode: "2000" }, as(ana));
    expect(await refusal(buyPass(as(ana), local))).toMatchObject({ details: { needs: null } });
    expect(await refusal(run("me.postcode.set", { postcode: "2261" }, as(ana)))).toMatchObject({
      details: { rule: "postcode_held" },
    });
    await run("person.postcode.set", { personId: idOf(ana), postcode: "2261" }, staff());
    expect((await buyPass(as(ana), local)).total).toBe(2000);
  });
});

describe("a price that needs proof (criterion 2)", () => {
  async function studentPlan() {
    const { id, price: usual } = await plan("Unlimited", 50);
    const cheap = await price(id, 38, { whoCan: ["proof"], whoProofs: [student], after: usual });
    return { id, usual, cheap };
  }
  const send = (buyer: Buyer) =>
    run<{ id: string }>("me.proof.send", { kindId: student }, as(buyer));

  it("is theirs only after a yes, and moves on the right day once they were told", async () => {
    const { id, cheap } = await studentPlan();
    expect(await refusal(start(as(ana), id, cheap))).toMatchObject({
      details: { rule: WHO, needs: "proof", proofs: [{ id: student, name: "Student" }] },
    });
    const sent = await send(ana);
    expect(await refusal(start(as(ana), id, cheap))).toMatchObject({
      details: { needs: "proof_waiting" },
    });
    expect(await refusal(send(ana))).toMatchObject({ details: { rule: "proof_waiting" } });
    // Good until a day in the middle of a period: 5 payments from the start, on 29 March.
    await run("proof.decide", { id: sent.id, yes: true, goodUntil: "2027-03-31" }, staff());
    expect(await mailOf(idOf(ana), "proof_approved")).toHaveLength(1);

    const shown = await quote(ana, id, cheap);
    expect(shown).toMatchObject({
      today: 3800,
      offer: { usual: 5000, standing: { until: "2027-03-31", after: { amount: 5000 } } },
    });
    const { started, schedule } = await join(ana, id, cheap);
    expect(started.amount).toBe(3800);
    // Payments on 1 and 15 February, 1, 15 and 29 March, 12 April.
    await schedule.renew();
    expect(await mailOf(idOf(ana), "proof_ending")).toHaveLength(0);
    now = "2027-03-01T00:00:00.000Z";
    await minutes(schedule);
    await schedule.renew();
    now = "2027-03-05T00:00:00.000Z";
    await minutes(schedule);
    expect(await mailOf(idOf(ana), "proof_ending")).toHaveLength(1);
    await schedule.renew();
    await schedule.renew();
    // The payment of 12 April is after the last day: moved, and said before.
    now = "2027-04-01T00:00:00.000Z";
    await minutes(schedule);
    expect(await mailOf(idOf(ana), "price_changing")).toMatchObject([
      { detail: { from: { amount: 3800 }, to: { amount: 5000 }, on: "2027-04-12T00:00:00.000Z" } },
    ]);
    now = "2027-04-11T00:00:00.000Z";
    await minutes(schedule);
    await schedule.renew();
    expect(await paid(started.subscriptionId)).toEqual([3800, 3800, 3800, 3800, 3800, 5000]);
  });

  it("goes on when a new card is accepted in time", async () => {
    const { id, cheap } = await studentPlan();
    await run(
      "proof.give",
      { personId: idOf(ana), kindId: student, goodUntil: "2027-02-20" },
      staff(),
    );
    const { started, schedule } = await join(ana, id, cheap);
    await minutes(schedule);
    await run("proof.give", { personId: idOf(ana), kindId: student }, staff());
    now = "2027-02-14T00:00:00.000Z";
    await minutes(schedule);
    await schedule.renew();
    now = "2027-02-28T00:00:00.000Z";
    await minutes(schedule);
    await schedule.renew();
    expect(await paid(started.subscriptionId)).toEqual([3800, 3800, 3800]);
  });

  it("moves at the next payment they can be told of when staff end the proof", async () => {
    const { id, cheap } = await studentPlan();
    const { id: proof } = await run<{ id: string }>(
      "proof.give",
      { personId: idOf(ana), kindId: student },
      staff(),
    );
    const { started, schedule } = await join(ana, id, cheap);
    // The day before a payment: too late to say so for that one.
    now = "2027-02-14T00:00:00.000Z";
    await run("proof.end", { id: proof }, staff());
    await minutes(schedule);
    await schedule.renew();
    now = plusDays(now, 1);
    await minutes(schedule);
    expect(await mailOf(idOf(ana), "price_changing")).toHaveLength(1);
    now = "2027-02-28T00:00:00.000Z";
    await minutes(schedule);
    await schedule.renew();
    expect(await paid(started.subscriptionId)).toEqual([3800, 3800, 5000]);
  });
});

describe("an offer on a plan (criteria 3 and 5)", () => {
  /** What the quote said for the first `count` payments. */
  const firstOf = (shown: Quote, count: number) =>
    shown.payments
      .flatMap((p) => Array.from({ length: Math.min(p.times ?? count, count) }, () => p.amount))
      .slice(0, count);

  it("takes the better of two, names that one, and charges what was shown", async () => {
    const { id, price: usual } = await plan("Unlimited", 50);
    const small = await offer("Two dollars off", { kind: "amount", amount: 2, plans: [id] });
    const half = await offer("Half price start", {
      kind: "percent",
      percent: 50,
      payments: 3,
      plans: [id],
    });
    const shown = await quote(ana, id, usual);
    expect(shown.offer).toMatchObject({ title: "Half price start", usual: 5000 });
    const { started, schedule } = await join(ana, id, usual);
    await schedule.run(4);
    const charged = await paid(started.subscriptionId);
    expect(charged).toEqual([2500, 2500, 2500, 5000, 5000]);
    expect(firstOf(shown, 5)).toEqual(charged);
    expect(await offersOn(started.subscriptionId)).toMatchObject(
      Array.from({ length: 3 }, () => ({ source_id: half, amount: 2500 })),
    );
    await end(small);
  });

  it("gives free first payments as free time, and says what follows", async () => {
    const { id, price: usual } = await plan("Fight club", 60);
    await offer("Two free", {
      kind: "percent",
      percent: 100,
      payments: 2,
      plans: [id],
      whoCan: ["new"],
    });
    const shown = await quote(ana, id, usual);
    expect(shown).toMatchObject({
      today: 0,
      freeUntil: "2027-03-01T00:00:00.000Z",
      payments: [{ amount: 6000, from: "2027-03-01T00:00:00.000Z", times: null }],
    });
    const { started, schedule } = await join(ana, id, usual);
    expect(started.today).toBe(0);
    await schedule.renew();
    expect(now).toBe("2027-03-01T00:00:00.000Z");
    expect(await paid(started.subscriptionId)).toEqual([6000]);
  });

  it("takes a code once each, and a wrong one is refused with one answer", async () => {
    const { id, price: usual } = await plan("Strength", 40);
    const code = unique("FRIEND")
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "");
    await offer("Friends", {
      kind: "amount",
      amount: 10,
      automatic: false,
      code,
      perPerson: 1,
      plans: [id],
    });
    expect((await quote(ana, id, usual)).offer).toBeNull();
    expect(await quote(ana, id, usual, { code })).toMatchObject({ code: "applied", today: 3000 });
    expect(await quote(ana, id, usual, { code: "NOTACODE" })).toMatchObject({ code: "not_valid" });
    expect(await refusal(start(as(ana), id, usual, { code: "NOTACODE" }))).toMatchObject({
      details: { rule: "code_not_valid" },
    });
    // Opened twice: the page left behind gives the code back.
    gw.nextExpiresAt = plusDays(now, 1);
    await start(as(ana), id, usual, { code });
    const { started, schedule } = await join(ana, id, usual, { code });
    await schedule.run(1);
    expect(await paid(started.subscriptionId)).toEqual([3000, 4000]);
    const { id: other, price: also } = await plan("Boxing", 40);
    await run(
      "record.update",
      { object: OFFER, id: await offerBy(code), values: { plans: [id, other] } },
      staff(),
    );
    expect(await refusal(start(as(ana), other, also, { code }))).toMatchObject({
      details: { rule: "code_not_valid" },
    });
  });
  const offerBy = async (code: string) =>
    (
      (await run(
        "record.list",
        { object: OFFER, filter: { field: "code", op: "eq", value: code } },
        staff(),
      )) as { items: { id: string }[] }
    ).items[0]?.id ?? "";

  it("gives something free with a plan once it is paid for", async () => {
    const { id, price: usual } = await plan("Semi private", 90);
    const pt = await create(PASS_TYPE, { title: "One to one", price: 80, uses: 1, days: 30 });
    await offer("A free one to one", { kind: "free", giftPass: pt, plans: [id] });
    const shown = await quote(ana, id, usual);
    expect(shown).toMatchObject({ today: 9000, offer: { gift: "One to one" } });
    const started = await start(as(ana), id, usual);
    expect(await passesOf(ana)).toHaveLength(0);
    await new Schedule(started.subscriptionId, payments, time).paid();
    expect(await passesOf(ana)).toMatchObject([{ title: "One to one", uses: 1 }]);
    expect(await paid(started.subscriptionId)).toEqual([9000]);
  });

  it("sells only so many", async () => {
    const { id, price: usual } = await plan("Founders", 50);
    await offer("First in", {
      kind: "percent",
      percent: 20,
      payments: 1,
      totalUses: 1,
      plans: [id],
    });
    await join(ana, id, usual);
    const ben = await createBuyer(admin, unique("ben"));
    expect(await quote(ben, id, usual)).toMatchObject({ today: 5000, offer: null });
  });
});

describe("a family (criterion 4)", () => {
  it("takes more off the second child, and puts it right after the first one leaves", async () => {
    const { id, price: usual } = await plan("Kids", 40);
    await offer("Family", { kind: "percent", second: 30, third: 50, later: 50, plans: [id] });
    const parent = await createBuyer(admin, unique("priya"));
    const leo = await child(parent, "leo", "2017-06-01");
    const ava = await child(parent, "ava", "2020-09-01");
    const first = await buyFor(parent, leo, id, usual);
    expect(first.started.amount).toBe(4000);
    now = plusDays(START, 1);
    const second = await buyFor(parent, ava, id, usual);
    expect(second.started.amount).toBe(2800);
    await minutes(second.schedule);

    // Leo leaves at the end of what is paid: 15 February. Ava is the first child from her next one.
    await run(
      "subscription.cancel",
      { id: first.started.subscriptionId, when: "period_end", reason: "Moving to football" },
      staff(),
    );
    await endSchedule(first.schedule);
    await minutes(second.schedule);
    expect(await mailOf(idOf(parent), "price_changing")).toHaveLength(0);
    // 16 February is a day away: too late to say so, so from the payment after.
    await second.schedule.renew();
    now = plusDays(now, 1);
    await minutes(second.schedule);
    expect(await mailOf(idOf(parent), "price_changing")).toMatchObject([
      { detail: { from: { amount: 2800 }, to: { amount: 4000 }, holderId: idOf(ava) } },
    ]);
    now = plusDays(now, 11.5);
    await minutes(second.schedule);
    await second.schedule.renew();
    expect(await paid(second.started.subscriptionId)).toEqual([2800, 2800, 4000]);
  });

  async function endSchedule(schedule: Schedule) {
    now = "2027-02-15T00:00:00.000Z";
    await schedule.ended();
  }
});

describe("what is shown before anyone buys", () => {
  const visitor = () => outside({ kind: "public" }, { integrations: runtime, events, clock });
  interface Fits {
    personId: string | null;
    items: { id: string; words: string | null; fits: boolean; needs: string | null }[];
  }
  interface OnSale {
    items: { id: string; priceId: string | null; title: string; usual: number; amount: number }[];
  }
  const fits = (ctx: ReturnType<typeof visitor>, object: string, ids: string[], more = {}) =>
    run<Fits>("person.whoFits", { object, ids, ...more }, ctx);
  const onSale = (ctx: ReturnType<typeof visitor>, ids: string[], more = {}) =>
    run<OnSale>("discount.onSale", { object: PLAN, ids, ...more }, ctx);

  it("tells a visitor who each price is for, and never one the gym keeps to itself", async () => {
    const { id, price: usual } = await plan("Unlimited", 50);
    const cheap = await price(id, 38, { whoCan: ["proof"], whoProofs: [student], after: usual });
    const hidden = await price(id, 20, {
      whoCan: ["proof"],
      whoProofs: [student],
      shown: "hidden",
    });
    const asked = await fits(visitor(), PRICE, [usual, cheap, hidden]);
    expect(asked.personId).toBeNull();
    expect(asked.items).toMatchObject([
      { id: usual, words: null, fits: true },
      { id: cheap, words: expect.stringContaining("Student"), fits: false },
    ]);
    expect((await fits(as(ana), PRICE, [cheap])).items).toMatchObject([
      { fits: false, needs: "proof" },
    ]);
  });

  it("shows a visitor the offers for anyone, and a member the ones for them", async () => {
    const { id, price: usual } = await plan("Unlimited", 50);
    const draft = await plan("Not yet", 60, { status: "draft" });
    await offer("Spring", { kind: "percent", percent: 10, plans: [id, draft.id] });
    await offer("New here", { kind: "percent", percent: 40, whoCan: ["new"], plans: [id] });
    expect((await onSale(visitor(), [id, draft.id])).items).toMatchObject([
      { id, priceId: usual, title: "Spring", usual: 5000, amount: 4500 },
    ]);
    expect((await onSale(as(ana), [id])).items).toMatchObject([
      { title: "New here", amount: 3000 },
    ]);
  });

  it("answers nobody about a person who is not theirs", async () => {
    const { id } = await plan("Unlimited", 50);
    const other = await createBuyer(admin, unique("other"));
    const about = { personId: idOf(other) };
    expect(await refusal(onSale(as(ana), [id], about))).toBeTruthy();
    expect(await refusal(fits(as(ana), PLAN, [id], about))).toBeTruthy();
    // A visitor who names somebody is answered as a visitor.
    expect((await fits(visitor(), PLAN, [id], about)).personId).toBeNull();
  });
});

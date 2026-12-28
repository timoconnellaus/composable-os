// Stage 183 (ADRs 2430 and 2431): what members pay, and an order of what is free, in the host, with
// the plan prices fixture's pass (its member price is free for members at most).
//
//   1  a member price needs a live plan on the day, on one of the plans it names
//   2  what members pay is for the one who holds it: a second one is at the usual price
//   3  a free one is an order with no payment: it is given, and no money is reported
//   4  nothing else may come to $0.00
//   5  members may buy before everybody
import { jsonColumn } from "@composable-os/db";
import { type ExtensionManifest, validateManifest } from "@composable-os/sdk";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { type ActingUser, loadOrderRow, memoryEventSink } from "../src/index.ts";
import { rawSql } from "./database.ts";
import { extId, reconcile } from "./extension-helpers.ts";
import { context, createUser, db, unique } from "./helpers.ts";
import {
  type Buyer,
  CURRENCY,
  createBuyer,
  outside,
  PUBLIC,
  refusal,
  run,
} from "./order-fixtures.ts";
import { paymentsDouble } from "./payments-double.ts";
import { planPricesFixture } from "./plan-prices-fixture.ts";
import { schedules } from "./plan-schedule.ts";

const GYM = extId("memprice");
const PLAN = `${GYM}.plan`;
const PRICE = `${GYM}.price`;
const PASS_TYPE = `${GYM}.passtype`;
const PASS = `${GYM}.pass`;
const RETURN = "https://gym.example.com/account";

let events: ReturnType<typeof memoryEventSink>;
let now = "2027-02-01T00:00:00.000Z";
const clock = () => new Date(now);
const payments = paymentsDouble(() => events);
const { runtime } = payments;
const Schedule = schedules({
  get now() {
    return now;
  },
  set now(at) {
    now = at;
  },
  payments,
  events: () => events,
});
let admin: ActingUser;
let member: Buyer;
let other: Buyer;
let weekly: string;
let weeklyPrice: string;
let yearly: string;

const staff = () => context(admin, { integrations: runtime, events, clock });
const as = (buyer: Buyer) => outside(buyer.principal, { integrations: runtime, events, clock });
const guest = () => outside(PUBLIC, { integrations: runtime, events, clock });
const create = async (object: string, values: Record<string, unknown>) =>
  ((await run("record.create", { object, values }, staff())) as { id: string }).id;
const passType = (values: Record<string, unknown>) =>
  create(PASS_TYPE, { title: unique("Clinic"), price: 40, ...values });

interface Started {
  id: string;
  total: number;
  token?: string | null;
}
const buy = (ctx: Parameters<typeof run>[2], id: string, quantity = 1, more = {}) =>
  run<Started>("order.start", { lines: [{ object: PASS_TYPE, id, quantity }], ...more }, ctx);
const pay = (ctx: Parameters<typeof run>[2], order: Started) =>
  run<{ url: string; amount: number }>(
    "order.checkout",
    { id: order.id, returnUrl: RETURN, ...(order.token ? { token: order.token } : {}) },
    ctx,
  );
const passes = async (orderId: string) =>
  Number(
    (
      await rawSql.first<{ n: number }>(
        "SELECT count(*) AS n FROM core_order_grant WHERE order_id = ?",
        orderId,
      )
    )?.n,
  );
const price = async (ctx: Parameters<typeof run>[2], id: string, more = {}) =>
  (
    await run<{ items: { price: number; member: number | null; yours: number }[] }>(
      "order.prices",
      { object: PASS_TYPE, ids: [id], ...more },
      ctx,
    )
  ).items[0];

async function plan(title: string) {
  const id = await create(PLAN, { title, status: "on_sale", uses: 3 });
  const priceId = await create(PRICE, {
    title,
    plan: id,
    amount: 50,
    unit: "week",
    count: 2,
    lengthUnit: "none",
    shown: "shown",
  });
  return { id, priceId };
}

/** Somebody new on the weekly plan. */
async function joined(name: string) {
  const person = await createBuyer(admin, unique(name));
  const started = await run<{ subscriptionId: string }>(
    "subscription.start",
    { plan: { object: PLAN, id: weekly }, priceId: weeklyPrice, returnUrl: RETURN },
    as(person),
  );
  return { person, schedule: await new Schedule(started.subscriptionId).paid() };
}

beforeAll(async () => {
  events = memoryEventSink();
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
  const first = await plan("Weekly");
  weekly = first.id;
  weeklyPrice = first.priceId;
  yearly = (await plan("Yearly")).id;
  other = await createBuyer(admin, unique("other"));
  member = (await joined("member")).person;
});

beforeEach(() => {
  events = memoryEventSink();
});

describe("what members pay", () => {
  it("is for somebody on a plan, one of those it names, and never a visitor", async () => {
    const any = await passType({ memberPrice: 19 });
    expect(await price(as(member), any)).toMatchObject({ price: 4000, member: 1900, yours: 1900 });
    expect(await price(as(other), any)).toMatchObject({ member: 1900, yours: 4000 });
    expect(await price(guest(), any)).toMatchObject({ member: 1900, yours: 4000 });
    expect(await price(staff(), any, { personId: member.principal.personId })).toMatchObject({
      yours: 1900,
    });
    expect((await buy(as(member), any)).total).toBe(1900);
    expect((await buy(as(other), any)).total).toBe(4000);
    // A visitor who types a member's address proved nothing.
    expect((await buy(guest(), any, 1, { email: member.email })).total).toBe(4000);

    const some = await passType({ memberPrice: 19, memberPlans: [yearly] });
    expect((await buy(as(member), some)).total).toBe(4000);
    const mine = await passType({ memberPrice: 19, memberPlans: [yearly, weekly] });
    expect((await buy(as(member), mine)).total).toBe(1900);
  });

  it("is for the one they hold: the friend they bring pays the usual price", async () => {
    const id = await passType({ memberPrice: 0 });
    const quote = await run<{ total: number; ready: boolean }>(
      "order.quote",
      { lines: [{ object: PASS_TYPE, id, quantity: 2 }] },
      as(member),
    );
    expect(quote).toMatchObject({ total: 4000, ready: true });
    const order = await buy(as(member), id, 2);
    expect(order.total).toBe(4000);
    await pay(as(member), order);
    await payments.providerPays(order.id);
    expect(await passes(order.id)).toBe(2);
  });

  it("needs the plan on the day", async () => {
    const id = await passType({ memberPrice: 19 });
    const { person, schedule } = await joined("leaving");
    expect((await buy(as(person), id)).total).toBe(1900);
    await schedule.ended();
    expect(await price(as(person), id)).toMatchObject({ yours: 4000 });
    expect((await buy(as(person), id)).total).toBe(4000);
  });
});

describe("free for members", () => {
  it("is an order with no payment: given at once, and no money is reported", async () => {
    const id = await passType({ memberPrice: 0 });
    const order = await buy(as(member), id);
    expect(order.total).toBe(0);
    expect(await passes(order.id)).toBe(0);
    expect(await pay(as(member), order)).toMatchObject({ url: RETURN, amount: 0 });
    expect(await loadOrderRow(db.query, order.id)).toMatchObject({ state: "paid", paid: 0 });
    expect(await passes(order.id)).toBe(1);
    const money = await rawSql.first<{ n: number }>(
      "SELECT count(*) AS n FROM core_order_payment WHERE order_id = ?",
      order.id,
    );
    expect(Number(money?.n)).toBe(0);
  });

  it("nobody else has it for nothing, and a usual price of nothing is not for sale", async () => {
    const id = await passType({ memberPrice: 0 });
    expect((await buy(as(other), id)).total).toBe(4000);
    const nothing = await passType({ price: 0 });
    expect(await refusal(buy(as(other), nothing))).toMatchObject({ details: { rule: "total" } });
  });
});

describe("members may buy sooner", () => {
  it("from their own date, and everybody from theirs", async () => {
    const id = await passType({
      saleFrom: "2027-06-04T00:00:00.000Z",
      membersFrom: "2027-01-01T00:00:00.000Z",
    });
    expect((await buy(as(member), id)).total).toBe(4000);
    expect(await refusal(buy(as(other), id))).toMatchObject({ details: { rule: "sale_window" } });
    expect(await refusal(buy(guest(), id, 1, { email: "someone@visitors.example" }))).toMatchObject(
      { details: { rule: "sale_window" } },
    );
  });
});

describe("the pass", () => {
  it("is the member's own", async () => {
    const id = await passType({ memberPrice: 0 });
    const order = await buy(as(member), id);
    await pay(as(member), order);
    const page = await run<{ items: { values: Record<string, unknown> }[] }>(
      "record.list",
      { object: PASS, filter: { field: "order", op: "eq", value: order.id } },
      staff(),
    );
    expect(page.items.map((item) => item.values.person)).toEqual([member.principal.personId]);
  });
});

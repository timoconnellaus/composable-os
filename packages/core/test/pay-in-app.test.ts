// Stage 171 (ADRs 2310 to 2312): paying by card in the phone app. Against the real host and the
// payments gatekeeper's test double:
// - only what is used in person can be paid for in the app, by every path; the rest is refused;
// - a place is held for the pack's own minutes, and goes back only once nothing can be paid for it;
// - one payment is open at a time, so nobody pays twice, whoever closes the app and when;
// - two people paying for the last place: one has it, the other is never charged;
// - a card somebody already has here is charged once, for exactly the amount they were shown;
// - the setting that turns it off is the host's, whatever a phone still shows.
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { type ActingUser, type InvocationContext, memoryEventSink } from "../src/index.ts";
import { rawSql } from "./database.ts";
import { extId, manifest, reconcile } from "./extension-helpers.ts";
import { context, createUser, setPreset, unique } from "./helpers.ts";
import {
  type Buyer,
  CURRENCY,
  createBuyer,
  orderRow,
  outside,
  PUBLIC,
  paymentsOf,
  refusal,
  run,
} from "./order-fixtures.ts";
import { paymentsDouble } from "./payments-double.ts";

const GYM = extId("inapp");
const KLASS = `${GYM}.class`;
const BOOKING = `${GYM}.booking`;
const PASS = `${GYM}.pass`;
const COURSE = `${GYM}.course`;
const PLAN = `${GYM}.plan`;
const MINUTE = 60_000;

const gym = () =>
  manifest(GYM, {
    permissions: { operations: ["order.startHeld"] },
    settings: {
      price: { type: "number", label: "Price" },
      payMinutes: { type: "number", label: "Minutes a place is kept", default: 10 },
    },
    objects: {
      class: {
        label: "Class",
        plural: "Classes",
        titleField: "name",
        fields: {
          name: { type: "text", label: "Name", required: true },
          price: { type: "number", label: "Price" },
          places: { type: "number", label: "Places", required: true },
          online: { type: "boolean", label: "Online too" },
        },
        capacity: { places: "places" },
        public: { read: ["name", "online"] },
      },
      booking: {
        label: "Booking",
        plural: "Bookings",
        titleField: "title",
        fields: {
          title: { type: "text", label: "Title" },
          class: { type: "relation", label: "Class", to: KLASS, required: true },
          person: { type: "relation", label: "Person", to: "person" },
          where: {
            type: "select",
            label: "Where",
            options: ["here", "online"].map((value) => ({ value, label: value })),
          },
          state: {
            type: "select",
            label: "State",
            options: ["booked", "pending", "expired", "cancelled"].map((value) => ({
              value,
              label: value,
            })),
          },
          paid: { type: "number", label: "Paid", readOnly: true },
          order: { type: "text", label: "Order", readOnly: true },
        },
        states: {
          field: "state",
          initial: "booked",
          create: { in: { pending: ["host"] } },
          moves: [
            { from: "pending", to: "booked", by: ["host"] },
            { from: "pending", to: "expired", by: ["host"], final: true },
            { from: "booked", to: "cancelled", by: ["customer", "staff"], final: true },
          ],
        },
        claims: { on: "class", held: ["pending"], confirmed: ["booked"] },
        customer: { field: "person", read: ["class", "state", "where"], write: ["class", "where"] },
        sellable: {
          price: "paid",
          // A class online too is in person when the person picks "here" (ADR 2310).
          usedIn: { online: [{ first: ["where", "class.online"], in: ["online", true] }] },
          moves: {
            held: "pending",
            paid: "booked",
            expired: "expired",
            refund: ["cancelled"],
            price: { field: "class.price", setting: "price" },
            title: "class.name",
            order: "order",
            hold: { setting: "payMinutes" },
          },
        },
      },
      pass: {
        label: "Pass",
        plural: "Passes",
        titleField: "name",
        fields: {
          name: { type: "text", label: "Name", required: true },
          price: { type: "currency", label: "Price", currency: CURRENCY },
        },
        sellable: { price: "price", usedIn: "in_person" },
        public: { read: ["name", "price"] },
      },
      // Declares nothing, so it is online: a new kind of thing is never sold in the app by accident.
      course: {
        label: "Course",
        plural: "Courses",
        titleField: "name",
        fields: {
          name: { type: "text", label: "Name", required: true },
          price: { type: "currency", label: "Price", currency: CURRENCY },
        },
        sellable: { price: "price" },
        public: { read: ["name", "price"] },
      },
      plan: {
        label: "Plan",
        plural: "Plans",
        titleField: "name",
        fields: {
          name: { type: "text", label: "Name", required: true },
          price: { type: "currency", label: "Price", currency: CURRENCY },
          online: { type: "boolean", label: "Has online courses" },
        },
        sellable: {
          price: "price",
          usedIn: { online: [{ first: ["online"], in: [true] }] },
          recurring: { interval: "month" },
        },
        public: { read: ["name", "price", "online"] },
      },
    },
  } as never);

let events: ReturnType<typeof memoryEventSink>;
const payments = paymentsDouble(() => events);
const { gw, runtime, providerPays } = payments;
let admin: ActingUser;

interface Order {
  id: string;
  recordId: string;
  total: number;
  state: string;
  expiresAt: string;
}
interface Pay {
  next: "page" | "card" | "paying" | "paid";
  url: string | null;
  amount: number;
  credit: number;
  expiresAt: string | null;
}

const later = (minutes: number) => () => new Date(Date.now() + minutes * MINUTE);
const as = (buyer: Buyer, extra: object = {}) =>
  outside(buyer.principal, { integrations: runtime, events, ...extra });
/** The pack's own tool, called by the member: how a held booking is made. */
const viaTool = (buyer: Buyer, extra: object = {}) =>
  as(buyer, { tool: { extension: GYM, tool: "book" }, ...extra });
const staff = (extra: Partial<InvocationContext> = {}) =>
  context(admin, { integrations: runtime, events, ...extra });

const create = async (object: string, values: Record<string, unknown>) =>
  (await run<{ id: string }>("record.create", { object, values }, context(admin))).id;
const klass = (values: Record<string, unknown> = {}) =>
  create(KLASS, { name: unique("Yoga"), price: 24, places: 10, ...values });

const hold = (buyer: Buyer, id: string, values: object = {}, extra: object = {}) =>
  run<Order>(
    "order.startHeld",
    { object: BOOKING, values: { class: id, ...values }, inApp: true },
    viaTool(buyer, extra),
  );
const pay = (buyer: Buyer, id: string, input: object = {}, extra: object = {}) =>
  run<Pay>("order.payInApp", { id, ...input }, as(buyer, extra));
const stateOf = async (buyer: Buyer, id: string, extra: object = {}) =>
  (await run<{ state: string }>("order.inAppState", { id }, as(buyer, extra))).state;
const expire = (minutes: number) =>
  run("order.expireDue", {}, staff({ actor: "automation", clock: later(minutes) }));
const booking = async (id: string) =>
  (await run<{ values: { state: string } }>("record.get", { object: BOOKING, id }, staff())).values
    .state;
const places = (id: string) =>
  rawSql.first<{ held: number; taken: number }>(
    "SELECT held, taken FROM core_capacity WHERE object_type = ? AND record_id = ?",
    KLASS,
    id,
  );
const pagesOf = (orderId: string) =>
  gw.checkouts.filter((c) => c.orderId === orderId).map((c) => gw.pages.get(c.ref));

/** A plan this person pays for by card, as the provider's confirmation makes it. */
async function paysForPlan(buyer: Buyer) {
  const id = `sbs_${unique("m")}`;
  const now = new Date().toISOString();
  await rawSql.run(
    `INSERT INTO core_subscription (id, payer_person_id, holder_person_id, email, placed_as,
       plan_object, plan_id, plan_title, amount, currency, interval, state, provider, provider_ref,
       customer_ref, cancel_at_period_end, observed_at, created_at, updated_at, version)
     VALUES (?, ?, ?, ?, 'customer', ?, ?, 'Monthly', 4000, ?, 'month', 'active', 'fake', ?, ?, false, ?, ?, ?, 0)`,
    id,
    buyer.principal.personId,
    buyer.principal.personId,
    buyer.email,
    PLAN,
    unique("plan"),
    CURRENCY,
    `fsub_${id}`,
    `fcus_${id}`,
    now,
    now,
    now,
  );
  return `fcus_${id}`;
}

beforeAll(async () => {
  admin = await createUser("admin");
  await reconcile(gym());
  const now = new Date().toISOString();
  // Installed as a shipped pack, so its own tool may hold a place for a member.
  await rawSql.run(
    "INSERT INTO core_extensions (id, source, status, version, commit_oid, manifest, user_id, installed_at, updated_at) VALUES (?, 'shipped', 'active', '1.0.0', 'c1', ?, ?, ?, ?)",
    GYM,
    JSON.stringify({
      id: GYM,
      permissions: gym().permissions,
      tools: { book: { description: "Book", risk: "write", audiences: ["customer"] } },
    }),
    admin.id,
    now,
    now,
  );
  await run(
    "order.settings.update",
    { currency: CURRENCY, returnOrigins: ["https://shop.example.com"] },
    context(admin),
  );
  await payments.connect(admin.id);
}, 60_000);

beforeEach(async () => {
  events = memoryEventSink();
  gw.card = null;
  gw.nextCardCharge = "paid";
  await setPreset("balanced");
});

describe("what the app may sell (ADR 2310)", () => {
  it("sells what is used in person, and refuses everything else by every path", async () => {
    const priya = await createBuyer(admin, "priya");
    const pass = await create(PASS, { name: "10 classes", price: 150 });
    const course = await create(COURSE, { name: "Handstands at home", price: 60 });
    const line = (object: string, id: string) => ({ lines: [{ object, id, quantity: 1 }] });

    const sold = await run<Order>("order.startInApp", line(PASS, pass), as(priya));
    expect(sold).toMatchObject({ total: 15_000, state: "pending" });

    const online = { code: "invalid_input", details: { rule: "online_only" } };
    // Started in the app.
    expect(await refusal(run("order.startInApp", line(COURSE, course), as(priya)))).toMatchObject(
      online,
    );
    // Beside something that is allowed.
    expect(
      await refusal(
        run(
          "order.startInApp",
          { lines: [...line(PASS, pass).lines, ...line(COURSE, course).lines] },
          as(priya),
        ),
      ),
    ).toMatchObject(online);
    // Started on the website, then paid in the app.
    const web = await run<Order>(
      "order.start",
      { ...line(COURSE, course), pay: "full" },
      as(priya),
    );
    expect(await refusal(pay(priya, web.id))).toMatchObject(online);
    await paysForPlan(priya);
    gw.card = { brand: "visa", last4: "4242" };
    expect(await refusal(pay(priya, web.id, { savedCard: true }))).toMatchObject(online);
    expect(gw.checkouts.filter((c) => c.orderId === web.id)).toEqual([]);
  });

  it("sells a plan used in person, and sends one with online courses to the website", async () => {
    const priya = await createBuyer(admin, "priya");
    const inPerson = await create(PLAN, { name: "Unlimited", price: 40 });
    const withCourses = await create(PLAN, { name: "All of it", price: 60, online: true });
    const started = await run<{ subscriptionId: string; url: string }>(
      "subscription.startInApp",
      { plan: { object: PLAN, id: inPerson } },
      as(priya),
    );
    expect(started.url).toMatch(/^https:/);
    const mine = { id: started.subscriptionId };
    const state = async (buyer: Buyer) =>
      run<{ state: string }>("subscription.inAppState", mine, as(buyer));
    expect((await state(priya)).state).toBe("to_pay");
    const ref = gw.subscriptions.at(-1)?.ref as string;
    gw.pages.set(ref, "complete");
    expect((await state(priya)).state).toBe("paying");
    gw.pages.set(ref, "expired");
    expect((await state(priya)).state).toBe("gone");
    expect((await refusal(state(await createBuyer(admin, "leo")))).code).toBe("not_found");
    expect(
      await refusal(
        run(
          "subscription.startInApp",
          { plan: { object: PLAN, id: withCourses } },
          as(await createBuyer(admin, "ava")),
        ),
      ),
    ).toMatchObject({ details: { rule: "online_only" } });
  });

  it("a class that is online too is sold in the app only to somebody coming in", async () => {
    const priya = await createBuyer(admin, "priya");
    const both = await klass({ online: true });
    const price = async (where: string) =>
      (
        await run<{ price: number | null }>(
          "order.inApp",
          { of: { object: BOOKING, values: { class: both, where } } },
          as(priya),
        )
      ).price;
    expect(await price("here")).toBe(2_400);
    expect(await price("online")).toBeNull();
    expect(await refusal(hold(priya, both, { where: "online" }))).toMatchObject({
      details: { rule: "online_only" },
    });
    expect((await hold(priya, both, { where: "here" })).total).toBe(2_400);
  });

  it("is off when the business turns it off, whatever a phone still shows", async () => {
    const priya = await createBuyer(admin, "priya");
    const id = await klass();
    const order = await hold(priya, id);
    expect(await run("order.inApp", {}, as(priya))).toMatchObject({ on: true, card: null });
    await run("order.settings.update", { inApp: false }, context(admin));
    try {
      expect(await run("order.inApp", {}, as(priya))).toMatchObject({ on: false, card: null });
      const off = { code: "conflict", details: { rule: "in_app_off" } };
      expect(await refusal(pay(priya, order.id))).toMatchObject(off);
      expect(await refusal(hold(await createBuyer(admin, "leo"), id))).toMatchObject(off);
      const pass = await create(PASS, { name: "One class", price: 20 });
      expect(
        await refusal(
          run("order.startInApp", { lines: [{ object: PASS, id: pass, quantity: 1 }] }, as(priya)),
        ),
      ).toMatchObject(off);
    } finally {
      await run("order.settings.update", { inApp: true }, context(admin));
    }
  });

  it("belongs to the signed-in customer: nobody else reads, pays or gives up their order", async () => {
    const priya = await createBuyer(admin, "priya");
    const leo = await createBuyer(admin, "leo");
    const order = await hold(priya, await klass());
    expect((await refusal(pay(leo, order.id))).code).toBe("not_found");
    expect((await refusal(stateOf(leo, order.id))).code).toBe("not_found");
    expect((await refusal(run("order.letGo", { id: order.id }, as(leo)))).code).toBe("not_found");
    expect(
      (await refusal(run("order.chargeSavedCard", { id: order.id, amount: 2_400 }, as(leo)))).code,
    ).toBe("not_found");
    for (const ctx of [outside(PUBLIC, { integrations: runtime, events }), staff()]) {
      expect(await refusal(run("order.payInApp", { id: order.id }, ctx))).toBeTruthy();
    }
    expect(await booking(order.recordId)).toBe("pending");
  });
});

describe("whom to call in an emergency (ADR 2383)", () => {
  it("is asked of a member paying for a place too, where the business needs it", async () => {
    const priya = await createBuyer(admin, "priya");
    const id = await klass();
    await run("care.updateSettings", { emergency: "needed" }, staff());
    try {
      expect(await refusal(hold(priya, id))).toMatchObject({
        details: { rule: "emergency_contact_needed", self: true },
      });
      expect(await places(id)).toEqual({ held: 0, taken: 0 });
      await run(
        "me.care.update",
        { contact: { firstName: "Dev", relation: "Brother", phone: "0400 000 000" } },
        as(priya),
      );
      expect((await hold(priya, id)).state).toBe("pending");
    } finally {
      await run("care.updateSettings", { emergency: "off" }, staff());
    }
  });
});

describe("the price (ADR 0560)", () => {
  it("is the host's: a tool sends one only where its object lets it", async () => {
    const priya = await createBuyer(admin, "priya");
    const started = refusal(
      run(
        "order.startHeld",
        { object: BOOKING, values: { class: await klass() }, inApp: true, price: 1 },
        viaTool(priya),
      ),
    );
    expect(await started).toMatchObject({ code: "invalid_input", details: { field: "price" } });
  });
});

describe("a place kept while it is paid for (ADR 2311)", () => {
  it("is kept for the pack's own minutes, then goes back, and paying is refused with why", async () => {
    const priya = await createBuyer(admin, "priya");
    const id = await klass({ places: 1 });
    const before = Date.now();
    const order = await hold(priya, id);
    const minutes = (Date.parse(order.expiresAt) - before) / MINUTE;
    expect(minutes).toBeGreaterThan(9.9);
    expect(minutes).toBeLessThan(10.5);
    expect((await pay(priya, order.id)).next).toBe("page");
    expect(await places(id)).toEqual({ held: 1, taken: 0 });

    await expire(9);
    expect(await booking(order.recordId)).toBe("pending");
    await expire(11);
    expect(await booking(order.recordId)).toBe("expired");
    expect(await places(id)).toEqual({ held: 0, taken: 0 });
    // The page can no longer be paid on, so nobody pays for a place that has gone.
    expect(pagesOf(order.id)).toEqual(["expired"]);
    expect(await stateOf(priya, order.id)).toBe("gone");
    expect(await refusal(pay(priya, order.id))).toMatchObject({ details: { rule: "hold_gone" } });
    // The place is free for them again.
    expect((await hold(priya, id)).state).toBe("pending");
  });

  it("is refused once the minutes are over, before the sweep has run", async () => {
    const priya = await createBuyer(admin, "priya");
    const order = await hold(priya, await klass());
    expect(await refusal(pay(priya, order.id, {}, { clock: later(11) }))).toMatchObject({
      details: { rule: "hold_gone" },
    });
    expect(await stateOf(priya, order.id, { clock: later(11) })).toBe("gone");
  });

  it("books once when the app closes on the payment page and the bank answers late", async () => {
    const priya = await createBuyer(admin, "priya");
    const id = await klass({ places: 1 });
    const order = await hold(priya, id);
    await pay(priya, order.id);
    const ref = gw.checkouts.at(-1)?.ref as string;
    // Paid on the page as the time runs out; the app is closed and the event has not come.
    gw.pages.set(ref, "complete");
    await expire(11);
    expect(await booking(order.recordId)).toBe("pending");
    expect(await stateOf(priya, order.id, { clock: later(11) })).toBe("paying");
    // Nobody else gets the place, and they are not asked for the money again.
    expect(await refusal(hold(await createBuyer(admin, "leo"), id))).toMatchObject({
      details: { rule: "capacity" },
    });
    expect((await pay(priya, order.id, {}, { clock: later(11) })).next).toBe("paying");
    expect(gw.checkouts.filter((c) => c.orderId === order.id)).toHaveLength(1);

    const { event } = await providerPays(order.id);
    await payments.deliver(event);
    expect(await booking(order.recordId)).toBe("booked");
    expect(await places(id)).toEqual({ held: 0, taken: 1 });
    expect(await stateOf(priya, order.id)).toBe("paid");
    expect(await paymentsOf(order.id)).toMatchObject([{ amount: 2_400, outcome: "applied" }]);
    expect((await pay(priya, order.id)).next).toBe("paid");
  });

  it("waits for a provider that does not answer, but not for ever", async () => {
    const priya = await createBuyer(admin, "priya");
    const order = await hold(priya, await klass());
    await pay(priya, order.id);
    gw.pages.set(gw.checkouts.at(-1)?.ref as string, "error");
    await expire(20);
    expect(await booking(order.recordId)).toBe("pending");
    await expire(45);
    expect(await booking(order.recordId)).toBe("expired");
    // Paid after all: never booked by itself, and staff are asked to refund it.
    await providerPays(order.id);
    expect(await booking(order.recordId)).toBe("expired");
    expect(await paymentsOf(order.id)).toMatchObject([{ outcome: "late" }]);
  });

  it("two people after the last place: one has it, the other is never charged", async () => {
    const priya = await createBuyer(admin, "priya");
    const leo = await createBuyer(admin, "leo");
    const id = await klass({ places: 1 });
    const tried = await Promise.allSettled([hold(priya, id), hold(leo, id)]);
    const got = tried.filter((t) => t.status === "fulfilled");
    expect(got).toHaveLength(1);
    const order = (got[0] as PromiseFulfilledResult<Order>).value;
    const lost = (tried.find((t) => t.status === "rejected") as PromiseRejectedResult).reason;
    expect(lost.details).toMatchObject({ rule: "capacity" });
    expect(await places(id)).toEqual({ held: 1, taken: 0 });
    const winner = tried[0]?.status === "fulfilled" ? priya : leo;
    const loser = winner === priya ? leo : priya;
    await pay(winner, order.id);
    await providerPays(order.id);
    expect(await booking(order.recordId)).toBe("booked");
    // Nothing was ever opened for the other to pay.
    const theirs = await rawSql.all(
      "SELECT id FROM core_order WHERE person_id = ?",
      loser.principal.personId,
    );
    expect(theirs).toEqual([]);
  });

  it("is given up when they pick something else, but not while a payment is going through", async () => {
    const priya = await createBuyer(admin, "priya");
    const id = await klass({ places: 1 });
    const order = await hold(priya, id);
    await pay(priya, order.id);
    await run("order.letGo", { id: order.id }, as(priya));
    expect(pagesOf(order.id)).toEqual(["expired"]);
    expect(await places(id)).toEqual({ held: 0, taken: 0 });
    // Again changes nothing.
    await run("order.letGo", { id: order.id }, as(priya));

    const second = await hold(priya, id);
    await pay(priya, second.id);
    gw.pages.set(gw.checkouts.at(-1)?.ref as string, "complete");
    expect(await refusal(run("order.letGo", { id: second.id }, as(priya)))).toMatchObject({
      details: { rule: "being_paid" },
    });
    expect(await places(id)).toEqual({ held: 1, taken: 0 });
  });
});

describe("one payment at a time (ADR 2311)", () => {
  it("closes the page before when they come back and pay again", async () => {
    const priya = await createBuyer(admin, "priya");
    const order = await hold(priya, await klass());
    const first = await pay(priya, order.id);
    const second = await pay(priya, order.id);
    expect(second.next).toBe("page");
    expect(second.url).not.toBe(first.url);
    expect(pagesOf(order.id)).toEqual(["expired", "open"]);
    expect(await stateOf(priya, order.id)).toBe("to_pay");
    await providerPays(order.id);
    expect((await orderRow(order.id)).state).toBe("paid");
  });

  it("names each payment apart at the provider, however many times they come back", async () => {
    const priya = await createBuyer(admin, "priya");
    const order = await hold(priya, await klass());
    for (let i = 0; i < 23; i += 1) await pay(priya, order.id);
    const keys = gw.checkouts
      .filter((c) => c.orderId === order.id)
      .map((c) => (c as { idempotencyKey?: string }).idempotencyKey);
    expect(keys[0]).toBeTruthy();
    expect(new Set(keys).size).toBe(23);
  });
});

describe("a card they already have here (ADR 2312)", () => {
  it("is offered only to somebody who pays for a plan by card, as theirs", async () => {
    gw.card = { brand: "visa", last4: "4242" };
    const priya = await createBuyer(admin, "priya");
    const leo = await createBuyer(admin, "leo");
    const customer = await paysForPlan(priya);
    expect(await run("order.inApp", {}, as(priya))).toMatchObject({ on: true, card: gw.card });
    expect(gw.cardAsks.at(-1)).toMatchObject({ customerRef: customer });
    const asked = gw.cardAsks.length;
    expect(await run("order.inApp", {}, as(leo))).toMatchObject({ on: true, card: null });
    expect(gw.cardAsks).toHaveLength(asked);
    const order = await hold(leo, await klass());
    expect(await refusal(pay(leo, order.id, { savedCard: true }))).toMatchObject({
      details: { rule: "no_saved_card" },
    });
  });

  it("is charged once, for exactly the amount they were shown", async () => {
    gw.card = { brand: "visa", last4: "4242" };
    const priya = await createBuyer(admin, "priya");
    await paysForPlan(priya);
    const order = await hold(priya, await klass());
    const ready = await pay(priya, order.id, { savedCard: true });
    expect(ready).toMatchObject({ next: "card", url: null, amount: 2_400 });
    // Preparing takes nothing.
    expect(gw.cardCharged).toEqual([]);
    const charge = (amount: number) =>
      run<{ status: string }>("order.chargeSavedCard", { id: order.id, amount }, as(priya));
    expect(await refusal(charge(2_000))).toMatchObject({ details: { rule: "price_changed" } });
    expect(gw.cardCharged).toEqual([]);
    expect((await charge(2_400)).status).toBe("paid");
    expect((await charge(2_400)).status).toBe("paid");
    expect(gw.cardCharged).toHaveLength(1);
    // The provider's word books it, not the charge's answer.
    expect(await booking(order.recordId)).toBe("pending");
    expect(await stateOf(priya, order.id)).toBe("paying");
    await providerPays(order.id);
    expect(await booking(order.recordId)).toBe("booked");
    expect((await charge(2_400)).status).toBe("paid");
    expect(gw.cardCharged).toHaveLength(1);
  });

  it("declined takes nothing and keeps the place, and another card can be used", async () => {
    gw.card = { brand: "visa", last4: "4242" };
    gw.nextCardCharge = "declined";
    const priya = await createBuyer(admin, "priya");
    await paysForPlan(priya);
    const order = await hold(priya, await klass());
    const ready = await pay(priya, order.id, { savedCard: true });
    const answer = await run<{ status: string }>(
      "order.chargeSavedCard",
      { id: order.id, amount: ready.amount },
      as(priya),
    );
    expect(answer.status).toBe("declined");
    expect(await stateOf(priya, order.id)).toBe("to_pay");
    expect(await booking(order.recordId)).toBe("pending");
    expect((await pay(priya, order.id)).next).toBe("page");
    expect(pagesOf(order.id)).toEqual(["expired", "open"]);
  });

  it("is not charged once the time to pay is over", async () => {
    gw.card = { brand: "visa", last4: "4242" };
    gw.cardCharged = [];
    const priya = await createBuyer(admin, "priya");
    await paysForPlan(priya);
    const order = await hold(priya, await klass());
    await pay(priya, order.id, { savedCard: true });
    expect(
      await refusal(
        run(
          "order.chargeSavedCard",
          { id: order.id, amount: 2_400 },
          as(priya, { clock: later(11) }),
        ),
      ),
    ).toMatchObject({ details: { rule: "hold_gone" } });
    expect(gw.cardCharged).toEqual([]);
  });
});

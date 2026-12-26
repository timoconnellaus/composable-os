// Stage 160 (ADRs 2200 to 2203): joining fees, amounts for someone's next payment, and what
// happens when a payment fails, in the host, against a small provider that keeps a subscription's
// schedule and its waiting charges (`Schedule`). The clock is each test's own.
//
// What is checked, by the write-up's "done when":
//   - $75 to join and $62 a fortnight takes $137.00 first, then $62.00
//   - a $10 fee added on Tuesday is on Thursday's payment once, however often it is reported
//   - a fee taken off on Wednesday is not taken
//   - someone eight days behind cannot book, is told what is owed, pays, and can book at once
//   - an order's lines add up to its total to the cent, with the tax
import { jsonColumn } from "@composable-os/db";
import { validateManifest } from "@composable-os/sdk";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  type ActingUser,
  addPeriods,
  memoryEventSink,
  newId,
  type PaymentsEvent,
  type ProviderInvoice,
  type ProviderSubscription,
  runOwingDue,
  runOwingHour,
} from "../src/index.ts";
import { heldWordsNow, personMay } from "../src/person-stops/may.ts";
import { rawSql } from "./database.ts";
import { extId, reconcile } from "./extension-helpers.ts";
import { context, createUser, db, unique } from "./helpers.ts";
import { type Buyer, CURRENCY, createBuyer, outside, refusal, run } from "./order-fixtures.ts";
import { paymentsDouble } from "./payments-double.ts";
import { planPricesFixture } from "./plan-prices-fixture.ts";

const GYM = extId("feesowing");
const PLAN = `${GYM}.plan`;
const RETURN = "https://gym.example.com/account";
const DAY = 86_400_000;
// A Tuesday.
const TUESDAY = "2027-02-02T09:00:00.000Z";

let events: ReturnType<typeof memoryEventSink>;
const payments = paymentsDouble(() => events);
const { runtime, gw } = payments;
let admin: ActingUser;
let priya: Buyer;
let now = TUESDAY;
const clock = () => new Date(now);
const plusDays = (iso: string, days: number) =>
  new Date(Date.parse(iso) + days * DAY).toISOString();

const staff = () => context(admin, { integrations: runtime, events, clock });
const as = (buyer: Buyer) => outside(buyer.principal, { integrations: runtime, events, clock });
const deps = () => ({ crm: db, integrations: runtime, events, clock });
const minute = () => runOwingDue(deps());

async function create(object: string, values: Record<string, unknown>): Promise<string> {
  return (
    (await run("record.create", { object: `${GYM}.${object}`, values }, staff())) as { id: string }
  ).id;
}

const newChild = async () =>
  (
    await run<{ id: string }>(
      "person.create",
      { givenName: "Leo", familyName: unique("Nair"), birthDate: "2017-05-01" },
      staff(),
    )
  ).id;

/** A plan at `amount` (in dollars) every fortnight, with these joining fees. */
async function newPlan(amount: number, fees: [string, number][] = [], every = {}) {
  const plan = await create("plan", { title: unique("Unlimited"), status: "on_sale", uses: 3 });
  const price = await create("price", {
    title: `${amount}`,
    plan,
    amount,
    unit: "week",
    count: 2,
    lengthUnit: "none",
    shown: "shown",
    ...every,
  });
  for (const [i, [name, fee]] of fees.entries()) {
    await create("fee", { name, plan, amount: fee, position: i });
  }
  return { plan, price };
}

type Trigger = Extract<PaymentsEvent, { kind: "subscription" }>["trigger"];

/** The provider's subscription: its schedule, what waits for its next invoice, and its failures. */
class Schedule {
  sub: ProviderSubscription;
  private seen = 0;
  open: ProviderInvoice | null = null;
  constructor(readonly id: string) {
    const page = this.page();
    const free = page.trialDays ? plusDays(now, page.trialDays) : null;
    this.sub = {
      provider: "fake",
      ref: `fsub_${id}`,
      customerRef: `fcus_${id}`,
      subscriptionId: id,
      status: free ? "trialing" : "active",
      amount: page.amount,
      currency: CURRENCY,
      interval: page.interval,
      intervalCount: page.intervalCount,
      cancelAtPeriodEnd: false,
      cancelAt: null,
      trialEnd: free,
      currentPeriodStart: now,
      currentPeriodEnd: free ?? addPeriods(now, page.interval, page.intervalCount),
      canceledAt: null,
      endedAt: null,
      endReason: null,
      observedAt: now,
    };
  }
  page() {
    return gw.subscriptions.find((s) => s.subscriptionId === this.id) as unknown as {
      amount: number;
      interval: "week";
      intervalCount: number;
      trialDays?: number;
      fees?: { ref: string; amount: number; description: string }[];
    };
  }
  event(trigger: Trigger, invoice?: ProviderInvoice): PaymentsEvent {
    this.seen += 1;
    this.sub = { ...this.sub, observedAt: new Date(Date.parse(now) + this.seen).toISOString() };
    return {
      kind: "subscription",
      provider: "fake",
      eventId: `fevt_${unique("s")}`,
      trigger,
      subscription: this.sub,
      ...(invoice ? { invoice } : {}),
      occurredAt: now,
    };
  }
  deliver(trigger: Trigger, invoice?: ProviderInvoice) {
    return payments.deliver(this.event(trigger, invoice), clock);
  }
  invoice(amount: number, billingReason: string, more: Partial<ProviderInvoice> = {}) {
    return {
      ref: `fin_${unique("i")}`,
      status: "paid",
      amountPaid: amount,
      amountDue: amount,
      currency: CURRENCY,
      paymentRef: `fpi_${unique("p")}`,
      periodStart: this.sub.currentPeriodStart ?? now,
      periodEnd: this.sub.currentPeriodEnd ?? now,
      billingReason,
      attemptCount: 1,
      nextAttemptAt: null,
      hostedUrl: null,
      ...more,
    } as ProviderInvoice;
  }
  /** The page is paid: the first invoice is the plan (unless it starts free) and its fees. */
  async paid(more: Partial<ProviderInvoice> = {}) {
    await this.deliver("checkout_completed");
    const { fees = [], amount, trialDays } = this.page();
    const total = (trialDays ? 0 : amount) + fees.reduce((sum, f) => sum + f.amount, 0);
    const invoice = this.invoice(total, "subscription_create", more);
    await this.deliver("invoice_paid", invoice);
    return this;
  }
  /** The next invoice: the plan's price and every charge waiting for it. */
  next(): ProviderInvoice {
    now = this.sub.currentPeriodEnd as string;
    this.sub = {
      ...this.sub,
      status: "active",
      currentPeriodStart: now,
      currentPeriodEnd: addPeriods(now, this.sub.interval as "week", this.sub.intervalCount),
    };
    const charges = [...gw.charges].filter(
      ([ref, c]) => c.subscriptionRef === this.sub.ref && !gw.charged.has(ref),
    );
    for (const [ref] of charges) gw.charged.add(ref);
    const total = this.sub.amount + charges.reduce((sum, [, c]) => sum + c.amount, 0);
    return this.invoice(total, "subscription_cycle", {
      charges: charges.map(([ref, c]) => ({ chargeId: c.chargeId, ref, amount: c.amount })),
    });
  }
  async renew() {
    const invoice = this.next();
    await this.deliver("invoice_paid", invoice);
    return invoice;
  }
  /** The next payment is declined: an open invoice, tried again in three days. */
  async fail() {
    const invoice = this.next();
    this.open = {
      ...invoice,
      status: "open",
      amountPaid: 0,
      paymentRef: null,
      nextAttemptAt: plusDays(now, 3),
      hostedUrl: `https://pay.example/${invoice.ref}`,
    } as ProviderInvoice;
    this.sub = { ...this.sub, status: "past_due" };
    await this.deliver("invoice_payment_failed", this.open);
    return this.open;
  }
  async failAgain() {
    this.open = {
      ...(this.open as ProviderInvoice),
      attemptCount: (this.open?.attemptCount ?? 0) + 1,
    };
    await this.deliver("invoice_payment_failed", this.open);
  }
  async payOpen() {
    const open = this.open as ProviderInvoice;
    this.sub = { ...this.sub, status: "active" };
    await this.deliver("invoice_paid", {
      ...open,
      status: "paid",
      amountPaid: open.amountDue,
      paymentRef: `fpi_${unique("p")}`,
      nextAttemptAt: null,
    });
  }
}

interface Started {
  subscriptionId: string;
  today: number;
  fees: { name: string; amount: number }[];
}
async function join(buyer: Buyer, bought: { plan: string; price: string }, more = {}) {
  const started = await run<Started>(
    "subscription.start",
    {
      plan: { object: PLAN, id: bought.plan },
      priceId: bought.price,
      returnUrl: RETURN,
      ...more,
    },
    as(buyer),
  );
  return { started, schedule: await new Schedule(started.subscriptionId).paid() };
}

/** Each order of a subscription: what it took, its lines, and whether it was flagged. */
async function orders(subscriptionId: string) {
  const rows = await rawSql.all<{ id: string; total: number; period_flag: string | null }>(
    "SELECT id, total, period_flag FROM core_order WHERE subscription_id = ? ORDER BY created_at, id",
    subscriptionId,
  );
  return Promise.all(
    rows.map(async (order) => {
      const lines = await rawSql.all<{ title: string; line_total: number; tax_amount: number }>(
        "SELECT title, line_total, tax_amount FROM core_order_line WHERE order_id = ? ORDER BY position",
        order.id,
      );
      const total = Number(order.total);
      expect(lines.reduce((sum, l) => sum + Number(l.line_total), 0)).toBe(total);
      return {
        total,
        flag: order.period_flag,
        lines: lines.map((l) => [l.title, Number(l.line_total)]),
        tax: lines.map((l) => Number(l.tax_amount ?? 0)),
      };
    }),
  );
}

const charge = (id: string) =>
  rawSql.first<{ state: string; order_id: string | null; invoice_ref: string | null }>(
    "SELECT state, order_id, invoice_ref FROM core_pending_charge WHERE id = ?",
    id,
  );
const addCharge = (buyer: Buyer, amount = 1000, title = "Late cancel (Spin, Tue 2 Feb)") =>
  run<{ id: string; state: string; orderId: string | null }>(
    "charge.add",
    { personId: buyer.principal.personId, amount, title },
    staff(),
  );
interface Owing {
  owed: { id: string; amount: number; attempts: number; payUrl: string | null }[];
  total: { amount: number }[];
  next: { plan: number; total: number; charges: { title: string; amount: number }[] }[];
}
const owing = (buyer: Buyer) => run<Owing>("owing.get", {}, as(buyer));
const attention = async (buyer: Buyer) =>
  (await run<{ items: Record<string, unknown>[] }>("me.attention", {}, as(buyer))).items;
const may = (buyer: Buyer) => personMay(db.query, buyer.principal.personId, now);
const mails = (buyer: Buyer) =>
  gw.emails.filter((m) => m.to.includes(buyer.email) && /payment/i.test(m.subject));

beforeAll(async () => {
  admin = await createUser("admin");
  const m = planPricesFixture(GYM, { fees: true });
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
  const connection = newId("connection");
  await rawSql.run(
    "INSERT INTO core_integration_connection (id, vendor, scope, owner_user_id, title, status, resources, created_at, updated_at) VALUES (?, 'email-send', 'org', ?, 'Mail', 'active', ?, ?, ?)",
    connection,
    admin.id,
    JSON.stringify([
      {
        key: "k1",
        url: "email-send://sender/gym%40example.com",
        pattern: "email-send://sender/:address",
        title: "Mail",
        tsType: "X",
        bindingName: "X",
      },
    ]),
    at,
    at,
  );
  await run("notification.updateDeliverySettings", { email: connection }, context(admin));
});

beforeEach(async () => {
  events = memoryEventSink();
  now = TUESDAY;
  priya = await createBuyer(admin, unique("priya"));
  await run("person.hold.settings.update", { owingDays: null }, context(admin));
  await run("owing.settings.update", { failedFee: null, tellStaffDays: null }, context(admin));
});

describe("joining fees", () => {
  it("$75 to join and $62 a fortnight takes $137 first, then $62", async () => {
    const bought = await newPlan(62, [["Joining fee", 75]]);
    const quote = await run<{ today: number; fees: { name: string; amount: number }[] }>(
      "subscription.quote",
      { plan: { object: PLAN, id: bought.plan }, priceId: bought.price },
      as(priya),
    );
    expect(quote.fees).toMatchObject([{ name: "Joining fee", amount: 7500 }]);
    expect(quote.today).toBe(13_700);
    const { started, schedule } = await join(priya, bought);
    expect(started.today).toBe(13_700);
    await schedule.renew();
    const made = await orders(started.subscriptionId);
    expect(made.map((o) => o.total)).toEqual([13_700, 6200]);
    expect(made[0]?.lines[1]).toEqual(["Joining fee", 7500]);
    expect(made[0]?.lines[0]?.[1]).toBe(6200);
    expect(made.map((o) => o.flag)).toEqual([null, null]);
  });

  it("two fees at once are two lines, and a plan that starts free takes them alone", async () => {
    const bought = await newPlan(24.95, [
      ["Joining fee", 99],
      ["Key fee", 89],
    ]);
    const { started } = await join(priya, bought);
    const [first] = await orders(started.subscriptionId);
    expect(first?.lines.slice(1)).toEqual([
      ["Joining fee", 9900],
      ["Key fee", 8900],
    ]);
    expect(first?.total).toBe(2495 + 9900 + 8900);
  });

  it("is not charged again to someone who changes plan without a break, and is after one", async () => {
    const first = await newPlan(50, [["Joining fee", 90]]);
    const second = await newPlan(62, [["Joining fee", 90]]);
    const quote = () =>
      run<{ fees: unknown[] }>(
        "subscription.quote",
        { plan: { object: PLAN, id: second.plan }, priceId: second.price },
        as(priya),
      );
    const { schedule } = await join(priya, first);
    expect((await quote()).fees).toEqual([]);
    schedule.sub = { ...schedule.sub, status: "canceled", endedAt: now, endReason: "requested" };
    await schedule.deliver("deleted");
    now = plusDays(now, 0.5);
    expect((await quote()).fees).toEqual([]);
    now = plusDays(now, 2);
    expect((await quote()).fees).toHaveLength(1);
  });

  it("a year paid at once for a child makes the child a member, and not who paid", async () => {
    const year = await newPlan(1200, [["Joining fee", 90]], {
      unit: "once",
      count: null,
      lengthUnit: "months",
      length: 12,
    });
    const leo = await newChild();
    await run(
      "person.link.add",
      { guardianId: priya.principal.personId, dependantId: leo },
      staff(),
    );
    const buy = (forPersonId?: string) =>
      run<{ id: string; total: number }>(
        "order.start",
        {
          lines: [{ object: PLAN, id: year.plan, quantity: 1, priceId: year.price }],
          ...(forPersonId ? { forPersonId } : {}),
        },
        as(priya),
      );
    const paid = async (order: { id: string }) => {
      await run("order.checkout", { id: order.id, returnUrl: RETURN }, as(priya));
      await payments.providerPays(order.id);
    };
    const quoted = async (by: ReturnType<typeof as>, personId?: string) =>
      (
        await run<{ today: number }>(
          "subscription.quote",
          {
            plan: { object: PLAN, id: year.plan },
            priceId: year.price,
            once: true,
            ...(personId ? { personId } : {}),
          },
          by,
        )
      ).today;
    const first = await buy(leo);
    expect(first.total).toBe(129_000);
    await paid(first);
    // What each is told before they pay is what the order comes to.
    expect((await buy(leo)).total).toBe(120_000);
    expect(await quoted(as(priya), leo)).toBe(120_000);
    expect(await quoted(as(priya))).toBe(129_000);
    expect(await refusal(quoted(as(priya), await newChild()))).toMatchObject({
      code: "not_found",
    });
    const own = await buy();
    expect(own.total).toBe(129_000);
    await paid(own);
    expect((await buy()).total).toBe(120_000);
  });

  it("staff leave one out for a person; the person cannot", async () => {
    const bought = await newPlan(62, [["Joining fee", 75]]);
    const fees = await run<{ items: { id: string }[] }>(
      "record.list",
      { object: `${GYM}.fee`, filter: { field: "plan", op: "eq", value: bought.plan } },
      staff(),
    );
    const leaveOutFees = fees.items.map((fee) => fee.id);
    await refusal(join(priya, bought, { leaveOutFees }));
    const started = await run<Started>(
      "subscription.start",
      {
        plan: { object: PLAN, id: bought.plan },
        priceId: bought.price,
        returnUrl: RETURN,
        email: priya.email,
        leaveOutFees,
      },
      staff(),
    );
    expect(started).toMatchObject({ today: 6200, fees: [] });
  });

  it("the tax is split over every line, to the cent", async () => {
    const bought = await newPlan(62, [["Joining fee", 75]]);
    const { started } = await join(priya, bought);
    await rawSql.run(
      "UPDATE core_subscription SET tax_code = 'txcd_10000000' WHERE id = ?",
      started.subscriptionId,
    );
    const schedule = new Schedule(started.subscriptionId);
    await addCharge(priya, 1000);
    await minute();
    const invoice = schedule.next();
    await schedule.deliver("invoice_paid", { ...invoice, tax: { amount: 655, country: "AU" } });
    const last = (await orders(started.subscriptionId)).at(-1);
    expect(last?.lines.map(([, amount]) => amount)).toEqual([6200, 1000]);
    expect(last?.tax).toEqual([564, 91]);
  });
});

describe("an amount for the next payment", () => {
  it("added on Tuesday is on the next payment once, however often it is reported", async () => {
    const { started, schedule } = await join(priya, await newPlan(64));
    const { id, state } = await addCharge(priya);
    expect(state).toBe("waiting");
    // They see it first, on the payment it will be on.
    expect((await owing(priya)).next).toMatchObject([
      {
        plan: 6400,
        total: 7400,
        charges: [{ title: "Late cancel (Spin, Tue 2 Feb)", amount: 1000 }],
      },
    ]);
    await minute();
    await minute();
    expect([...gw.charges.values()].filter((c) => c.chargeId === id)).toHaveLength(1);
    const invoice = schedule.next();
    const event = schedule.event("invoice_paid", invoice);
    await payments.deliver(event, clock);
    await schedule.deliver("invoice_paid", invoice);
    await schedule.deliver("invoice_paid", invoice);
    const made = await orders(started.subscriptionId);
    expect(made).toHaveLength(2);
    expect(made[1]).toMatchObject({ total: 7400, flag: null });
    expect(made[1]?.lines[1]).toEqual(["Late cancel (Spin, Tue 2 Feb)", 1000]);
    expect(await charge(id)).toMatchObject({ state: "taken", invoice_ref: invoice.ref });
    await schedule.renew();
    expect((await orders(started.subscriptionId)).at(-1)?.total).toBe(6400);
    const late = await refusal(run("charge.remove", { id }, staff()));
    expect(late.details).toMatchObject({ rule: "charge_on_payment" });
  });

  it("taken off on Wednesday is not taken", async () => {
    const { started, schedule } = await join(priya, await newPlan(64));
    const { id } = await addCharge(priya);
    await minute();
    now = plusDays(now, 1);
    await run("charge.remove", { id }, staff());
    expect((await owing(priya)).next[0]).toMatchObject({ total: 6400, charges: [] });
    await schedule.renew();
    expect((await orders(started.subscriptionId)).at(-1)?.total).toBe(6400);
  });

  it("one whose answer was lost is given once, and not taken off until it is known", async () => {
    const { schedule } = await join(priya, await newPlan(64));
    const { id } = await addCharge(priya);
    gw.nextCharge = "lost";
    await minute();
    const busy = await refusal(run("charge.remove", { id }, staff()));
    expect(busy.details).toMatchObject({ rule: "charge_busy" });
    now = plusDays(now, 0.01);
    await minute();
    expect((await schedule.renew()).amountPaid).toBe(7400);
  });

  it("already on a payment the provider made, it cannot be taken off", async () => {
    const { schedule } = await join(priya, await newPlan(64));
    const { id } = await addCharge(priya);
    await minute();
    schedule.next();
    const error = await refusal(run("charge.remove", { id }, staff()));
    expect(error.details).toMatchObject({ rule: "charge_on_payment" });
  });

  it("someone with no payment coming gets an order to pay", async () => {
    const { state, orderId } = await addCharge(priya, 2500, "Lost key");
    expect(state).toBe("ordered");
    now = plusDays(now, 1);
    expect(await owing(priya)).toMatchObject({
      owed: [{ kind: "order", id: orderId, title: "Lost key", amount: 2500 }],
      total: [{ amount: 2500 }],
      next: [],
    });
    expect(await attention(priya)).toMatchObject([
      { kind: "to_pay", record: { object: "order", id: orderId }, amount: 2500 },
    ]);
  });

  it("left waiting when the plan ends, it becomes an order to pay", async () => {
    const { schedule } = await join(priya, await newPlan(64));
    const { id } = await addCharge(priya);
    await minute();
    schedule.sub = { ...schedule.sub, status: "canceled", endedAt: now, endReason: "requested" };
    await schedule.deliver("deleted");
    expect(await runOwingHour(deps())).toMatchObject({ moved: 1 });
    expect(await charge(id)).toMatchObject({ state: "ordered" });
    expect(await runOwingHour(deps())).toMatchObject({ moved: 0 });
  });

  it("nobody reads or adds one for someone else", async () => {
    const other = await createBuyer(admin, unique("other"));
    await refusal(run("owing.get", { personId: other.principal.personId }, as(priya)));
    await refusal(
      run("charge.add", { personId: priya.principal.personId, amount: 100, title: "x" }, as(priya)),
    );
    const coach = await createUser("member");
    const asCoach = context(coach, { integrations: runtime, events, clock });
    await refusal(run("owing.list", {}, asCoach));
    await refusal(run("owing.get", { personId: priya.principal.personId }, asCoach));
  });
});

describe("a payment that fails", () => {
  const on = async (fee: number | null = 1500) => {
    await run("person.hold.settings.update", { owingDays: 7, owingEntry: true }, staff());
    await run("owing.settings.update", { failedFee: fee, tellStaffDays: 14 }, staff());
  };

  it("does nothing new until the business sets something", async () => {
    const { schedule } = await join(priya, await newPlan(64));
    await schedule.fail();
    await minute();
    expect(mails(priya)).toEqual([]);
    now = plusDays(now, 30);
    expect((await may(priya)).book).toBe(true);
  });

  it("tells the person at once, with the fee and what comes next, and once only", async () => {
    await on();
    const { schedule } = await join(priya, await newPlan(64));
    const invoice = await schedule.fail();
    await schedule.failAgain();
    await minute();
    await minute();
    expect(mails(priya)).toHaveLength(1);
    const { subject, text } = mails(priya)[0] as { subject: string; text: string };
    expect(subject).toBe("Your payment didn't go through");
    expect(text).toContain("$64.00");
    expect(text).toContain(String(invoice.hostedUrl));
    expect(text).toContain("$15.00 is added to your next payment");
    expect(text).toContain("your bookings go on hold");
    // The fee waits for the next payment, once, however often this one is tried.
    expect(await owing(priya)).toMatchObject({
      owed: [{ amount: 6400, attempts: 2, payUrl: invoice.hostedUrl }],
      next: [{ total: 7900, charges: [{ amount: 1500 }] }],
    });
  });

  it("8 days behind they can't book, are told what is owed, pay, and can book at once", async () => {
    await on();
    const { schedule } = await join(priya, await newPlan(64));
    await schedule.fail();
    now = plusDays(now, 6);
    expect((await may(priya)).book).toBe(true);
    now = plusDays(now, 2);
    const held = await may(priya);
    expect(held).toMatchObject({ book: false, comeIn: false });
    expect(await heldWordsNow(db.query, held, now, { why: true })).toBe(
      "Bookings are on hold. $64.00 is owed. Pay it in your account and you can book again.",
    );
    // What they owe, and paying it, stays open.
    expect((await owing(priya)).owed[0]?.payUrl).toMatch(/^https:/);
    expect(await attention(priya)).toMatchObject([
      {
        kind: "card_failing",
        amount: 6400,
        payUrl: expect.stringMatching(/^https:/),
        stopsBookings: true,
      },
    ]);
    await schedule.payOpen();
    expect(await attention(priya)).toEqual([]);
    expect(await may(priya)).toMatchObject({ book: true, comeIn: true });
    expect((await owing(priya)).owed).toEqual([]);
    // Paid before the email went: it says nothing.
    await minute();
    expect(mails(priya)).toEqual([]);
  });

  it("the children of who owes are held only when the business says so", async () => {
    await on(null);
    const child = await newChild();
    await run(
      "person.link.add",
      { guardianId: priya.principal.personId, dependantId: child },
      staff(),
    );
    const { schedule } = await join(priya, await newPlan(64));
    await schedule.fail();
    now = plusDays(now, 8);
    const childMay = async () => (await personMay(db.query, child, now)).book;
    expect(await childMay()).toBe(true);
    await run("person.hold.settings.update", { owingChildren: true }, staff());
    expect(await childMay()).toBe(false);
    // Grown up, and nobody was asked to stay linked: a parent's debt is not theirs any more.
    const birthDate = async (value: string) =>
      run("person.birthDate.set", { personId: child, birthDate: value }, staff());
    await birthDate("2000-05-01");
    expect(await childMay()).toBe(true);
    await birthDate("2017-05-01");
    expect(await childMay()).toBe(false);
    await run("person.hold.settings.update", { owingChildren: false }, staff());
  });

  it("is on the list with how much, how long and how often, and staff can write or let it go", async () => {
    await on();
    const { schedule } = await join(priya, await newPlan(64));
    await schedule.fail();
    await schedule.failAgain();
    await minute();
    now = plusDays(now, 14);
    const list = async () =>
      (
        await run<{
          people: {
            personId: string;
            total: unknown;
            attempts: number;
            messagedAt: string | null;
          }[];
        }>("owing.list", {}, staff())
      ).people.find((p) => p.personId === priya.principal.personId);
    expect(await list()).toMatchObject({ total: [{ amount: 6400 }], attempts: 2 });
    expect((await list())?.messagedAt).not.toBeNull();
    // Staff are told once, after 14 days.
    expect((await runOwingHour(deps())).told).toBeGreaterThan(0);
    expect((await runOwingHour(deps())).told).toBe(0);
    const { words, link } = await run<{ words: string; link: boolean }>(
      "owing.message",
      { personId: priya.principal.personId },
      staff(),
    );
    expect(words).toContain("$64.00 has been owed");
    expect(link).toBe(true);
    await run("owing.send", { personId: priya.principal.personId, words: "Call us" }, staff());
    await minute();
    expect(mails(priya).at(-1)?.text).toMatch(/^Call us\n\nPay here:\nhttps:/);
    const [owed] = (await owing(priya)).owed;
    await run("owing.writeOff", { id: owed?.id, reason: "Moved away" }, staff());
    expect(await list()).toBeUndefined();
    expect((await may(priya)).book).toBe(true);
    const none = await refusal(
      run("owing.send", { personId: priya.principal.personId, words: "Again" }, staff()),
    );
    expect(none.details).toMatchObject({ rule: "nothing_owed" });
  });

  it("the payment that arrives before its failure owes nothing", async () => {
    await on();
    const { schedule } = await join(priya, await newPlan(64));
    const invoice = schedule.next();
    await schedule.deliver("invoice_paid", invoice);
    await schedule.deliver("invoice_payment_failed", { ...invoice, status: "open" });
    expect((await owing(priya)).owed).toEqual([]);
  });
});

describe("two people who are one, and one who is erased", () => {
  it("what is owed follows the merge, and goes with the erase", async () => {
    const twin = await createBuyer(admin, unique("twin"));
    const { schedule } = await join(priya, await newPlan(64));
    await addCharge(priya);
    await schedule.fail();
    const count = async (person: string) =>
      Number(
        (
          await rawSql.first<{ n: number }>(
            "SELECT (SELECT count(*) FROM core_pending_charge WHERE person_id = ?) + (SELECT count(*) FROM core_owed_payment WHERE person_id = ?) AS n",
            person,
            person,
          )
        )?.n,
      );
    const [survivorId, mergedId] = [twin.principal.personId, priya.principal.personId];
    await run("customer.disable", { id: priya.principal.customerId }, staff());
    await run("person.merge", { survivorId, mergedId }, staff());
    expect(await count(survivorId)).toBe(2);
    expect(await count(mergedId)).toBe(0);
    await run("person.erase", { id: survivorId }, staff());
    expect(await count(survivorId)).toBe(0);
  });
});

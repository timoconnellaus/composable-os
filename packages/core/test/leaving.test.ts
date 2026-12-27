// Stage 161 (ADRs 2210 to 2215): notice, contracts and leaving, in the host, against a small
// provider that keeps a subscription's schedule (`Schedule`) and does what it was asked. The same
// rules over the real gatekeeper and its test provider are in apps/runner/test/leaving.test.ts.
//
// What is checked, by the write-up's "done when":
//   - five months into 12, two more payments and $200: the screen shows both payments, the fee and
//     the last day, and exactly that is asked of the provider and taken
//   - notice the day before a payment: that payment is on the screen
//   - editing the plan afterwards changes nothing for anybody on it
//   - somebody on a contract is told 30 days before it ends what they pay next
//   - an end the provider did not hear is asked for again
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
  runPlanPriceSweep,
  sendSubscriptionMail,
} from "../src/index.ts";
import { publishAgreement } from "./agreement-fixtures.ts";
import { rawSql } from "./database.ts";
import { extId, reconcile } from "./extension-helpers.ts";
import { context, createUser, db, unique } from "./helpers.ts";
import {
  type Buyer,
  CURRENCY,
  createBuyer,
  outside,
  refusal,
  run,
  signedInJustNow,
} from "./order-fixtures.ts";
import { paymentsDouble } from "./payments-double.ts";
import { planPricesFixture } from "./plan-prices-fixture.ts";

const GYM = extId("leaving");
const POINT = `lv${Date.now().toString(36)}`;
const PLAN = `${GYM}.plan`;
const RETURN = "https://gym.example.com/account";
const DAY = 86_400_000;
const JOINED = "2027-02-02T09:00:00.000Z";

let events: ReturnType<typeof memoryEventSink>;
const payments = paymentsDouble(() => events);
const { runtime, gw } = payments;
let admin: ActingUser;
let priya: Buyer;
let now = JOINED;
const clock = () => new Date(now);
const plusDays = (iso: string, days: number) =>
  new Date(Date.parse(iso) + days * DAY).toISOString();

const staff = () => context(admin, { integrations: runtime, events, clock });
const as = (buyer: Buyer) => outside(buyer.principal, { integrations: runtime, events, clock });
const deps = () => ({ crm: db, integrations: runtime, events, clock });
const sweep = () => runPlanPriceSweep(db, { integrations: runtime, events, clock });
const mail = () => sendSubscriptionMail({ db: db.query, integrations: runtime, clock });

async function create(object: string, values: Record<string, unknown>): Promise<string> {
  return (
    (await run("record.create", { object: `${GYM}.${object}`, values }, staff())) as { id: string }
  ).id;
}
const update = (object: string, id: string, values: Record<string, unknown>) =>
  run("record.update", { object: `${GYM}.${object}`, id, values }, staff());
const settings = (values: Record<string, unknown>) =>
  run("extensionSettings.update", { extension: GYM, values }, context(admin));

interface Bought {
  plan: string;
  price: string;
}
/** A plan at $59 a month with a 12 month contract unless `price` says otherwise. */
async function newPlan(
  plan: Record<string, unknown> = {},
  price: Record<string, unknown> = {},
): Promise<Bought> {
  const id = await create("plan", {
    title: unique("Unlimited"),
    status: "on_sale",
    uses: 3,
    ...plan,
  });
  return {
    plan: id,
    price: await create("price", {
      title: "Contract",
      plan: id,
      amount: 59,
      unit: "month",
      count: 1,
      lengthUnit: "months",
      length: 12,
      contract: true,
      shown: "shown",
      ...price,
    }),
  };
}
/** The write-up's plan: two more payments and $200 to leave inside the contract. */
const TWO_AND_200 = {
  noticeCount: 2,
  noticeUnit: "payments",
  leaveEarly: "amount",
  leaveAmount: 200,
  leaveReasons: "Medical, Moving away",
};

type Trigger = Extract<PaymentsEvent, { kind: "subscription" }>["trigger"];
const partOf = (amount: number, from: string, until: string, to: string) =>
  Math.round(
    (amount * (Date.parse(until) - Date.parse(from))) / (Date.parse(to) - Date.parse(from)),
  );

/** The provider's subscription: it ends when it was asked to, its last payment by the time used. */
class Schedule {
  sub: ProviderSubscription;
  private seen = 0;
  private asked = 0;
  taken: number[] = [];
  constructor(readonly id: string) {
    const page = this.page();
    const free = page.trialEnd ?? null;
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
      interval: "week" | "month";
      intervalCount: number;
      trialEnd?: string;
      fees?: { amount: number }[];
    };
  }
  deliver(trigger: Trigger, invoice?: ProviderInvoice) {
    this.seen += 1;
    this.sub = { ...this.sub, observedAt: new Date(Date.parse(now) + this.seen).toISOString() };
    return payments.deliver(
      {
        kind: "subscription",
        provider: "fake",
        eventId: `fevt_${unique("s")}`,
        trigger,
        subscription: this.sub,
        ...(invoice ? { invoice } : {}),
        occurredAt: now,
      },
      clock,
    );
  }
  invoice(amount: number, billingReason: string, more: Partial<ProviderInvoice> = {}) {
    this.taken.push(amount);
    return {
      ref: `fin_${unique("i")}`,
      status: "paid",
      amountPaid: amount,
      amountDue: amount,
      currency: CURRENCY,
      paymentRef: amount ? `fpi_${unique("p")}` : null,
      periodStart: this.sub.currentPeriodStart ?? now,
      periodEnd: this.sub.currentPeriodEnd ?? now,
      billingReason,
      attemptCount: 1,
      nextAttemptAt: null,
      hostedUrl: null,
      ...more,
    } as ProviderInvoice;
  }
  async paid() {
    await this.deliver("checkout_completed");
    const { fees = [], amount, trialEnd } = this.page();
    const total = (trialEnd ? 0 : amount) + fees.reduce((sum, f) => sum + f.amount, 0);
    if (total) await this.deliver("invoice_paid", this.invoice(total, "subscription_create"));
    return this;
  }
  /** Every ask of the host's since the last look, done and told back. */
  async hear() {
    const asks = gw.changes.filter((c) => c.request.subscriptionId === this.id).slice(this.asked);
    this.asked += asks.length;
    for (const { method, request } of asks) {
      if (method === "cancelSubscription") {
        this.sub =
          request.when === "period_end"
            ? { ...this.sub, cancelAtPeriodEnd: true }
            : request.when === "at"
              ? { ...this.sub, cancelAt: String(request.at) }
              : { ...this.sub, status: "canceled", endedAt: now, endReason: "requested" };
        await this.deliver(request.when === "now" ? "deleted" : "updated");
      }
      if (method === "resumeSubscription") {
        this.sub = { ...this.sub, cancelAtPeriodEnd: false, cancelAt: null };
        await this.deliver("updated");
      }
    }
    return asks.map((a) => a.request);
  }
  /** On to the next payment, or the end. False when it ended. */
  async renew(): Promise<boolean> {
    await this.hear();
    now = this.sub.currentPeriodEnd as string;
    const { cancelAt } = this.sub;
    if (this.sub.cancelAtPeriodEnd || (cancelAt && cancelAt <= now)) {
      this.sub = { ...this.sub, status: "canceled", endedAt: now, endReason: "requested" };
      await this.deliver("deleted");
      return false;
    }
    const whole = addPeriods(now, this.sub.interval as "month", this.sub.intervalCount);
    const end = cancelAt && cancelAt < whole ? cancelAt : whole;
    this.sub = {
      ...this.sub,
      status: "active",
      currentPeriodStart: now,
      currentPeriodEnd: end,
    };
    const charges = [...gw.charges].filter(
      ([ref, c]) => c.subscriptionRef === this.sub.ref && !gw.charged.has(ref),
    );
    for (const [ref] of charges) gw.charged.add(ref);
    const total =
      partOf(this.sub.amount, now, end, whole) + charges.reduce((sum, [, c]) => sum + c.amount, 0);
    await this.deliver(
      "invoice_paid",
      this.invoice(total, "subscription_cycle", {
        charges: charges.map(([ref, c]) => ({ chargeId: c.chargeId, ref, amount: c.amount })),
      }),
    );
    return true;
  }
}

async function join(buyer: Buyer, bought: Bought, more = {}) {
  const started = await run<{ subscriptionId: string; startsOn: string | null; today: number }>(
    "subscription.start",
    { plan: { object: PLAN, id: bought.plan }, priceId: bought.price, returnUrl: RETURN, ...more },
    as(buyer),
  );
  return {
    started,
    id: started.subscriptionId,
    schedule: await new Schedule(started.subscriptionId).paid(),
  };
}

interface Option {
  how: string;
  lastDay: string;
  endsAt: string;
  payments: { at: string; amount: number; part: boolean }[];
  fee: number;
  total: number;
  needsStaff: boolean;
}
interface Leaving {
  options: Option[];
  left: { payments: number; of: number | null } | null;
  terms: { notice: { unit: string; count: number } | null; reasons: string[] } | null;
  leaving: {
    id: string;
    state: string;
    lastDay: string | null;
    fee: number;
    payments: { amount: number }[];
    stayingCosts: number;
    asked: string | null;
  } | null;
  answered: { answer: string | null } | null;
}
const read = async (buyer: Buyer, id: string) =>
  (await run<{ items: Leaving[] }>("subscription.leaving", { ids: [id] }, as(buyer)))
    .items[0] as Leaving;
const cancel = (buyer: Buyer, id: string, more = {}) =>
  run<{ state: string; lastDay: string | null; fee: number; asked: string | null }>(
    "subscription.cancel",
    { id, ...more },
    as(buyer),
  );
const option = (l: Leaving, how = "notice") => l.options.find((o) => o.how === how) as Option;
const row = (id: string) =>
  rawSql.first<Record<string, unknown>>("SELECT * FROM core_subscription WHERE id = ?", id);
const mails = (buyer: Buyer) => gw.emails.filter((m) => m.to.includes(buyer.email));

async function proof(buyer: Buyer): Promise<string> {
  const id = `mfl_${unique("p").replace(/[^a-z0-9]/gi, "")}`;
  await rawSql.run(
    "INSERT INTO core_member_file (id, use, person_id, customer_id, type, width, height, key, bytes, small_key, small_bytes, created_at) VALUES (?, 'private', ?, ?, 'image/jpeg', 4, 4, ?, 10, ?, 5, ?)",
    id,
    buyer.principal.personId,
    buyer.principal.customerId,
    `members/${id}`,
    `members/${id}-small`,
    now,
  );
  return id;
}

beforeAll(async () => {
  admin = await createUser("admin");
  const m = planPricesFixture(GYM, { fees: true, leaving: true, point: POINT });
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
  now = JOINED;
  priya = await createBuyer(admin, unique("priya"));
  await settings({ leavingOn: true, tellDays: 30, startWithin: 30, coolingOffDays: 0 });
});

describe("leaving inside a contract", () => {
  it("shows two more payments, $200 and the last day, and takes exactly that", async () => {
    const { id, schedule } = await join(priya, await newPlan(TWO_AND_200));
    for (let i = 0; i < 5; i++) await schedule.renew();
    now = plusDays(now, 8);
    const shown = await read(priya, id);
    const leave = option(shown);
    expect(shown.left).toEqual({ payments: 6, of: 12 });
    expect(leave.payments.map((p) => [p.at.slice(0, 10), p.amount])).toEqual([
      ["2027-08-02", 5900],
      ["2027-09-02", 5900],
    ]);
    expect(leave).toMatchObject({ lastDay: "2027-10-02", fee: 20_000, total: 31_800 });
    // Waiting for the contract to end costs no fee.
    expect(option(shown, "contract")).toMatchObject({ lastDay: "2028-02-02", fee: 0 });

    const before = schedule.taken.length;
    const { lastDay, total } = leave;
    expect(await cancel(priya, id, { seen: { lastDay, total }, reason: "Moving" })).toMatchObject({
      state: "leaving",
      lastDay: "2027-10-02",
      fee: 20_000,
    });
    // The fee goes on the last payment, not this one.
    expect(gw.charges.size).toBe(0);
    await schedule.renew();
    await sweep();
    await runOwingDue(deps());
    await schedule.renew();
    expect(await schedule.renew()).toBe(false);
    expect(schedule.taken.slice(before)).toEqual([5900, 25_900]);
    expect((await row(id))?.state).toBe("ended");
    expect(
      await rawSql.first(
        "SELECT state FROM core_subscription_leaving WHERE subscription_id = ?",
        id,
      ),
    ).toEqual({ state: "left" });
  });

  it("never costs more than what is left, and a share is of what is left", async () => {
    const close = await join(priya, await newPlan({ leaveEarly: "amount", leaveAmount: 200 }));
    for (let i = 0; i < 9; i++) await close.schedule.renew();
    now = plusDays(now, 1);
    // Nine renewals in: two payments are left, $118.
    expect(option(await read(priya, close.id))).toMatchObject({ fee: 11_800, payments: [] });
    now = JOINED;
    const other = await createBuyer(admin, unique("ava"));
    const half = await join(other, await newPlan({ leaveEarly: "share", leaveShare: 50 }));
    now = plusDays(now, 1);
    expect(option(await read(other, half.id)).fee).toBe(Math.round((11 * 5900) / 2));
  });

  it("a price's own amount comes before the plan's", async () => {
    const { id } = await join(priya, await newPlan(TWO_AND_200, { leaveAmount: 300 }));
    now = plusDays(now, 1);
    expect(option(await read(priya, id)).fee).toBe(30_000);
  });

  it("only staff end it: the app sends a request, and staff say yes with the day", async () => {
    const plan = { noticeCount: 14, noticeUnit: "days", leaveEarly: "staff" };
    const { id, schedule } = await join(priya, await newPlan(plan));
    now = plusDays(now, 3);
    expect(option(await read(priya, id))).toMatchObject({ needsStaff: true, fee: 0 });
    expect(await cancel(priya, id)).toMatchObject({ state: "asked", lastDay: null });
    expect(await schedule.hear()).toEqual([]);
    expect(await refusal(cancel(priya, id))).toMatchObject({
      details: { rule: "already_leaving" },
    });
    const { items } = await run<{ items: { id: string; subscriptionId: string }[] }>(
      "subscription.leavingRequests",
      {},
      staff(),
    );
    const asked = items.find((i) => i.subscriptionId === id) as { id: string };
    now = plusDays(now, 5);
    // Counted from the day they asked: 14 days after 5 February, and never before 2 March.
    expect(
      await run("subscription.leavingAnswer", { id: asked.id, allow: true }, staff()),
    ).toMatchObject({ state: "leaving", lastDay: "2027-03-02" });
    expect(await schedule.hear()).toMatchObject([{ when: "period_end" }]);
  });

  it("a listed reason is free with proof, checked by staff, and carries on until then", async () => {
    const { id, schedule } = await join(priya, await newPlan(TWO_AND_200));
    now = plusDays(now, 3);
    expect(await refusal(cancel(priya, id, { freeReason: "Bored" }))).toMatchObject({
      details: { rule: "free_reason" },
    });
    expect(await refusal(cancel(priya, id, { freeReason: "Medical" }))).toMatchObject({
      details: { rule: "proof" },
    });
    const file = await proof(priya);
    expect(await cancel(priya, id, { freeReason: "Medical", proof: file })).toMatchObject({
      state: "asked",
      fee: 0,
    });
    const other = await createBuyer(admin, unique("eve"));
    const theirs = await proof(priya);
    expect(await refusal(run("photo.open", { id: file }, as(other)))).toBeTruthy();
    expect(theirs).not.toBe(file);
    const leaving = (await read(priya, id)).leaving as { id: string };
    await run(
      "subscription.leavingAnswer",
      { id: leaving.id, allow: false, answer: "We need the doctor's letter." },
      staff(),
    );
    const after = await read(priya, id);
    expect(after.leaving).toBeNull();
    expect(after.answered).toMatchObject({ answer: "We need the doctor's letter." });
    expect(await schedule.hear()).toEqual([]);
    await mail();
    expect(mails(priya).at(-1)?.text).toContain("We need the doctor's letter.");
    // Asked again, and yes: the notice, and no fee.
    const again = await proof(priya);
    await cancel(priya, id, { freeReason: "Medical", proof: again });
    const second = (await read(priya, id)).leaving as { id: string };
    await run("subscription.leavingAnswer", { id: second.id, allow: true }, staff());
    expect((await read(priya, id)).leaving).toMatchObject({
      state: "leaving",
      fee: 0,
      lastDay: "2027-05-02",
    });
  });
});

describe("notice", () => {
  const MONTHLY = { lengthUnit: "none", length: null, contract: false };

  it("given the day before a payment, that payment is on the screen, the last by the day", async () => {
    const plan = await newPlan({ noticeCount: 14, noticeUnit: "days" }, MONTHLY);
    const { id, schedule } = await join(priya, plan);
    now = "2027-03-01T09:00:00.000Z";
    const leave = option(await read(priya, id));
    // 14 days from 1 March: 15 March, thirteen days and a half into a month of 31.
    const end = "2027-03-15T23:59:59.000Z";
    const part = partOf(5900, "2027-03-02T09:00:00.000Z", end, "2027-04-02T09:00:00.000Z");
    expect(leave).toMatchObject({
      lastDay: "2027-03-15",
      payments: [{ at: "2027-03-02T09:00:00.000Z", amount: part, part: true }],
      fee: 0,
    });
    await cancel(priya, id);
    expect(await schedule.hear()).toMatchObject([{ when: "at", at: end }]);
    await schedule.renew();
    expect(schedule.taken.at(-1)).toBe(part);
    expect(await schedule.renew()).toBe(false);
    await sweep();
    expect(schedule.taken).toHaveLength(2);
  });

  it("weeks, months and none; and never before what is paid runs out", async () => {
    for (const [plan, day] of [
      [{ noticeCount: 4, noticeUnit: "weeks" }, "2027-03-05"],
      // 5 February and a month is 5 March.
      [{ noticeCount: 1, noticeUnit: "months" }, "2027-03-05"],
      [{ noticeCount: 3, noticeUnit: "days" }, "2027-03-02"],
      [{}, "2027-03-02"],
    ] as const) {
      now = JOINED;
      const buyer = await createBuyer(admin, unique("n"));
      const { id } = await join(buyer, await newPlan(plan, MONTHLY));
      now = plusDays(now, 3);
      expect(option(await read(buyer, id)).lastDay).toBe(day);
    }
  });

  it("changing the plan afterwards changes nothing for somebody on it", async () => {
    const bought = await newPlan({ noticeCount: 14, noticeUnit: "days", leaveEarly: "free" });
    const { id } = await join(priya, bought);
    await update("plan", bought.plan, TWO_AND_200);
    now = plusDays(now, 1);
    const shown = await read(priya, id);
    expect(shown.terms?.notice).toEqual({ unit: "days", count: 14 });
    expect(option(shown).fee).toBe(0);
    await settings({ leavingOn: false });
    expect((await read(priya, id)).terms?.notice).toEqual({ unit: "days", count: 14 });
  });

  it("nothing is asked of anybody while the business has it switched off", async () => {
    await settings({ leavingOn: false });
    const { id, schedule } = await join(priya, await newPlan(TWO_AND_200));
    now = plusDays(now, 1);
    const shown = await read(priya, id);
    expect(shown.terms).toBeNull();
    expect(option(shown)).toMatchObject({ lastDay: "2027-03-02", fee: 0, payments: [] });
    await cancel(priya, id);
    expect(await schedule.hear()).toMatchObject([{ when: "period_end" }]);
  });

  it("refuses a confirm of figures that have changed", async () => {
    const { id } = await join(priya, await newPlan(TWO_AND_200));
    const { lastDay, total } = option(await read(priya, id));
    await run(
      "charge.add",
      { personId: priya.principal.personId, amount: 1000, title: "Late cancel" },
      staff(),
    );
    expect(await refusal(cancel(priya, id, { seen: { lastDay, total } }))).toMatchObject({
      details: { rule: "figures_changed" },
    });
  });
});

describe("staying after all", () => {
  it("undoes the last day until it comes, and no fee is taken", async () => {
    const { id, schedule } = await join(priya, await newPlan(TWO_AND_200));
    now = plusDays(now, 1);
    await cancel(priya, id);
    await schedule.hear();
    expect((await row(id))?.cancel_at).not.toBeNull();
    await run("subscription.resume", { id }, as(priya));
    expect(await schedule.hear()).toMatchObject([{ dated: true }]);
    expect((await read(priya, id)).leaving).toBeNull();
    for (let i = 0; i < 3; i++) await schedule.renew();
    await sweep();
    await runOwingDue(deps());
    expect(schedule.taken).toEqual([5900, 5900, 5900, 5900]);
  });

  it("an end the provider did not hear is asked for again", async () => {
    const { id, schedule } = await join(priya, await newPlan(TWO_AND_200));
    now = plusDays(now, 1);
    gw.nextCancel = "throw";
    expect(await cancel(priya, id)).toMatchObject({ state: "leaving", asked: "unknown" });
    expect((await read(priya, id)).leaving?.asked).toBe("unknown");
    const asks = () =>
      gw.changes.filter((c) => c.method === "cancelSubscription" && c.request.subscriptionId === id)
        .length;
    expect(asks()).toBe(1);
    now = plusDays(now, 1);
    await sweep();
    expect(asks()).toBe(2);
    expect((await read(priya, id)).leaving?.asked).toBe("sent");
    await schedule.hear();
    await sweep();
    expect(asks()).toBe(2);
  });

  it("one the provider refused keeps its last day, says so, and is asked for again", async () => {
    const { id } = await join(priya, await newPlan(TWO_AND_200));
    now = plusDays(now, 1);
    gw.nextCancel = "refused";
    const out = await cancel(priya, id);
    expect(out).toMatchObject({ state: "leaving", asked: "refused" });
    expect((await read(priya, id)).leaving).toMatchObject({
      asked: "refused",
      lastDay: out.lastDay,
    });
    now = plusDays(now, 1);
    await sweep();
    expect((await read(priya, id)).leaving).toMatchObject({ asked: "sent", lastDay: out.lastDay });
  });

  it("one that waits for approval says so", async () => {
    const { id } = await join(priya, await newPlan(TWO_AND_200));
    gw.nextCancel = "pending";
    expect(await cancel(priya, id)).toMatchObject({ state: "leaving", asked: "pending" });
    expect((await read(priya, id)).leaving?.asked).toBe("pending");
  });

  it("with nothing agreed about leaving, a refused end changes nothing", async () => {
    const { id } = await join(priya, await newPlan({}, { contract: false, lengthUnit: "none" }));
    gw.nextCancel = "refused";
    expect((await refusal(cancel(priya, id))).details?.rule).toBe("provider_refused");
    expect((await read(priya, id)).leaving).toBeNull();
  });
});

describe("a leaving fee already waiting", () => {
  /** In the contract with no notice: the fee waits for a payment from the moment they cancel. */
  const NOW_AND_200 = { leaveEarly: "amount", leaveAmount: 200 };
  const fee = (id: string) =>
    rawSql.first<{ state: string; order_id: string | null }>(
      "SELECT c.state, c.order_id FROM core_pending_charge c JOIN core_subscription_leaving l ON l.fee_charge_id = c.id WHERE l.subscription_id = ?",
      id,
    );
  const rehome = () =>
    run(
      "charge.sweep",
      {},
      { ...staff(), actor: "automation", origin: { surface: "system", automationId: "owing" } },
    );
  /** What the provider holds for its next payment. */
  const waitingAt = (id: string) =>
    [...gw.charges.values()].filter((c) => c.subscriptionRef === `fsub_${id}`).length;
  const leaveWithFee = async () => {
    const { id, schedule } = await join(priya, await newPlan(NOW_AND_200));
    now = plusDays(now, 1);
    expect(await cancel(priya, id)).toMatchObject({ state: "leaving", fee: 20_000 });
    await schedule.hear();
    await runOwingDue(deps());
    expect(await fee(id)).toEqual({ state: "waiting", order_id: null });
    expect(waitingAt(id)).toBe(1);
    return { id, schedule };
  };

  it("is owed as an order when they leave on the day", async () => {
    const { id, schedule } = await leaveWithFee();
    expect(await schedule.renew()).toBe(false);
    await rehome();
    expect((await fee(id))?.state).toBe("ordered");
  });

  it("is taken off when they use the cooling off instead", async () => {
    await settings({ coolingOffDays: 7 });
    const { id, schedule } = await leaveWithFee();
    await run("subscription.coolOff", { id }, as(priya));
    await schedule.hear();
    expect((await row(id))?.state).toBe("ended");
    await rehome();
    expect(await fee(id)).toEqual({ state: "removed", order_id: null });
    expect(waitingAt(id)).toBe(0);
  });

  it("is taken off when staff end it now, on the last day too", async () => {
    const { id, schedule } = await leaveWithFee();
    now = "2027-03-02T08:00:00.000Z";
    await run("subscription.cancel", { id, now: true }, staff());
    await schedule.hear();
    expect((await row(id))?.state).toBe("ended");
    await rehome();
    expect(await fee(id)).toEqual({ state: "removed", order_id: null });
  });
});

describe("who reads why", () => {
  it("staff who manage subscriptions; others read the days and payments, and the log has neither", async () => {
    const { id } = await join(priya, await newPlan(TWO_AND_200));
    const said = { freeReason: "Medical", reason: "My knee", proof: await proof(priya) };
    await cancel(priya, id, said);
    const words = async (user: ActingUser, more = {}) => {
      const { items } = await run<{ items: Leaving[] }>(
        "subscription.leaving",
        { ids: [id] },
        { ...context(user, { integrations: runtime, events, clock }), ...more },
      );
      return items[0] as Leaving;
    };
    const coach = await createUser("member");
    const hidden = { state: "asked", why: null, freeReason: null, proof: null };
    const shown = { why: "My knee", freeReason: "Medical", proof: said.proof };
    expect((await words(coach)).leaving).toMatchObject(hidden);
    expect((await words(admin)).leaving).toMatchObject(shown);
    // An assistant whose token does not carry the permission.
    expect((await words(admin, { grantedPermissions: ["records:read"] })).leaving).toMatchObject(
      hidden,
    );
    expect((await read(priya, id)).leaving).toMatchObject(shown);

    const asked = (await read(priya, id)).leaving?.id as string;
    await run(
      "subscription.leavingAnswer",
      { id: asked, allow: false, answer: "Your knee is fine" },
      staff(),
    );
    expect((await words(coach)).answered).toMatchObject({ answer: null });
    expect((await words(admin)).answered).toMatchObject({ answer: "Your knee is fine" });
    const log = await rawSql.all<{ input: unknown }>(
      "SELECT input FROM core_audit WHERE operation IN ('subscription.cancel', 'subscription.leavingAnswer') AND at >= ? AND (input::text LIKE ? OR input::text LIKE ?)",
      JOINED,
      `%${id}%`,
      `%${asked}%`,
    );
    expect(log.length).toBeGreaterThanOrEqual(2);
    expect(JSON.stringify(log)).not.toMatch(/knee|Medical/i);
  });
});

describe("two things at once", () => {
  const STAFF_ONLY = { noticeCount: 14, noticeUnit: "days", leaveEarly: "staff" };

  it("staff's yes fails when the member took it back as they said it", async () => {
    const { id, schedule } = await join(priya, await newPlan(STAFF_ONLY));
    now = plusDays(now, 3);
    await cancel(priya, id);
    const asked = (await read(priya, id)).leaving?.id as string;
    // The member's write is held open for a second: staff read the request before it lands.
    const back = rawSql.batch([
      rawSql.statement(
        "UPDATE core_subscription_leaving SET state = 'withdrawn', closed_at = ? WHERE id = ?",
        now,
        asked,
      ),
      rawSql.statement("SELECT pg_sleep(1)"),
    ]);
    await new Promise((resolve) => setTimeout(resolve, 100));
    const yes = await refusal(
      run("subscription.leavingAnswer", { id: asked, allow: true }, staff()),
    );
    await back;
    expect(yes).toMatchObject({ code: "conflict" });
    expect(await schedule.hear()).toEqual([]);
    expect((await read(priya, id)).leaving).toBeNull();
    await mail();
    expect(mails(priya).some((m) => /last day/i.test(m.subject))).toBe(false);
  });

  it("the sweep does not ask for an end somebody has taken back since it read them", async () => {
    const { id } = await join(priya, await newPlan(TWO_AND_200));
    const sam = await createBuyer(admin, unique("sam"));
    const second = await join(sam, await newPlan(TWO_AND_200));
    now = plusDays(now, 1);
    for (const [buyer, sub] of [
      [priya, id],
      [sam, second.id],
    ] as const) {
      gw.nextCancel = "throw";
      await cancel(buyer, sub);
    }
    now = plusDays(now, 1);
    const from = gw.changes.length;
    // While the first is being asked for, the other stays.
    gw.beforeCancel = async () => {
      const [first] = gw.changes.slice(from);
      const other = first?.request.subscriptionId === id ? second.id : id;
      await run("subscription.resume", { id: other }, as(other === id ? priya : sam));
    };
    await sweep();
    const asked = gw.changes.slice(from).filter((c) => c.method === "cancelSubscription");
    expect(asked).toHaveLength(1);
  });
});

describe("notice in payments", () => {
  it("counts a payment made while staff had not answered", async () => {
    const plan = { ...TWO_AND_200, leaveEarly: "staff" };
    const { id, schedule } = await join(priya, await newPlan(plan));
    now = plusDays(now, 3);
    await cancel(priya, id);
    const asked = (await read(priya, id)).leaving?.id as string;
    await schedule.renew();
    now = plusDays(now, 2);
    // Two more from 5 February: 2 March, taken already, and 2 April.
    expect(
      await run("subscription.leavingAnswer", { id: asked, allow: true }, staff()),
    ).toMatchObject({ lastDay: "2027-05-02" });
    await schedule.renew();
    expect(await schedule.renew()).toBe(false);
    expect(schedule.taken).toEqual([5900, 5900, 5900]);
  });

  it("is over with what is paid once they have all been made", async () => {
    const plan = { ...TWO_AND_200, leaveEarly: "staff" };
    const { id, schedule } = await join(priya, await newPlan(plan));
    now = plusDays(now, 3);
    await cancel(priya, id);
    const asked = (await read(priya, id)).leaving?.id as string;
    for (let i = 0; i < 3; i++) await schedule.renew();
    now = plusDays(now, 2);
    expect(
      await run("subscription.leavingAnswer", { id: asked, allow: true }, staff()),
    ).toMatchObject({ lastDay: "2027-06-02" });
  });
});

describe("a paused member", () => {
  it("who takes ten minutes to confirm is not refused, and one who takes days is", async () => {
    const plan = { noticeCount: 6, noticeUnit: "weeks" };
    const { id, schedule } = await join(
      priya,
      await newPlan(plan, { lengthUnit: "none", length: null, contract: false }),
    );
    now = plusDays(now, 3);
    schedule.sub = { ...schedule.sub, status: "paused" };
    await schedule.deliver("updated");
    expect((await row(id))?.state).toBe("paused");
    const { lastDay, total } = option(await read(priya, id));
    const opened = now;
    now = new Date(Date.parse(opened) + 10 * 60_000).toISOString();
    expect(option(await read(priya, id))).toMatchObject({ lastDay });
    expect(option(await read(priya, id)).total).toBeLessThan(total);
    // Later the same day it has moved too far.
    now = new Date(Date.parse(opened) + 9 * 3_600_000).toISOString();
    expect(await refusal(cancel(priya, id, { seen: { lastDay, total } }))).toMatchObject({
      details: { rule: "figures_changed" },
    });
    now = new Date(Date.parse(opened) + 10 * 60_000).toISOString();
    expect(await cancel(priya, id, { seen: { lastDay, total } })).toMatchObject({
      state: "leaving",
      lastDay,
    });
  });
});

describe("staff, for somebody", () => {
  it("end it on a day, without the fee, or at once; the member can do neither", async () => {
    const { id, schedule } = await join(priya, await newPlan(TWO_AND_200));
    now = plusDays(now, 1);
    for (const more of [{ endsOn: "2027-03-20" }, { leaveOutFee: true }, { now: true }]) {
      expect(await refusal(cancel(priya, id, more))).toBeTruthy();
    }
    const end = (more: object) =>
      run<{ lastDay: string; fee: number }>("subscription.cancel", { id, ...more }, staff());
    expect(await refusal(end({ endsOn: "2027-02-10" }))).toMatchObject({
      details: { rule: "paid_until", paidUntil: "2027-03-02" },
    });
    expect(
      await end({ endsOn: "2027-03-20", leaveOutFee: true, reason: "Moved to Perth" }),
    ).toMatchObject({ lastDay: "2027-03-20", fee: 0 });
    expect(await schedule.hear()).toMatchObject([
      { when: "at", at: "2027-03-20T23:59:59.000Z", reason: "Moved to Perth" },
    ]);
  });
});

describe("somebody else's membership", () => {
  it("is not read, ended, kept or answered by another member", async () => {
    const { id } = await join(priya, await newPlan(TWO_AND_200));
    await cancel(priya, id, {
      freeReason: "Medical",
      proof: await proof(priya),
      reason: "Private words",
    });
    const other = await createBuyer(admin, unique("sam"));
    await expect(read(other, id)).rejects.toThrow("No subscription");
    await expect(cancel(other, id)).rejects.toThrow("No subscription");
    await expect(run("subscription.resume", { id }, as(other))).rejects.toThrow("No subscription");
    const asked = (await read(priya, id)).leaving?.id;
    for (const [name, input] of [
      ["subscription.leavingRequests", {}],
      ["subscription.leavingAnswer", { id: asked, allow: true }],
    ] as const) {
      await expect(run(name, input, as(other))).rejects.toThrow();
    }
    expect((await read(priya, id)).leaving?.state).toBe("asked");
  });
});

describe("when a contract ends", () => {
  it("tells them 30 days before what they pay next, once", async () => {
    const plan = await newPlan({ noticeCount: 14, noticeUnit: "days" });
    const next = await create("price", {
      title: "No contract",
      plan: plan.plan,
      amount: 65,
      unit: "month",
      count: 1,
      lengthUnit: "none",
      shown: "shown",
    });
    await update("price", plan.price, { next });
    const { id, schedule } = await join(priya, plan);
    await mail();
    expect(mails(priya).at(-1)?.text).toMatch(/contract runs to .*2 Feb/);
    for (let i = 0; i < 10; i++) await schedule.renew();
    await sweep();
    await mail();
    const told = () => mails(priya).filter((m) => m.subject.startsWith("Your contract"));
    expect(told()).toHaveLength(0);
    now = "2028-01-04T10:00:00.000Z";
    await sweep();
    await sweep();
    await mail();
    expect(told()).toHaveLength(1);
    expect(told()[0]?.text).toContain("you pay $65.00 every month");
    expect((await row(id))?.state).toBe("active");
  });

  it("the quote says it stops, before anybody joins", async () => {
    const bought = await newPlan({}, { stops: true, length: 3 });
    const quote = await run<Record<string, unknown>>(
      "subscription.quote",
      { plan: { object: PLAN, id: bought.plan }, priceId: bought.price },
      as(priya),
    );
    expect(quote.stopsAt).toMatch(/^2027-05-0/);
    expect(quote.payments).toMatchObject([{ amount: 5900, times: 3 }]);
  });

  it("a plan that stops with its contract ends then, and staff can keep it", async () => {
    const { id, schedule } = await join(priya, await newPlan({}, { stops: true, length: 3 }));
    expect((await row(id))?.stops_at).not.toBeNull();
    await schedule.renew();
    await schedule.renew();
    now = plusDays(now, 1);
    await sweep();
    expect((await read(priya, id)).leaving).toMatchObject({ lastDay: "2027-05-02", fee: 0 });
    expect(await refusal(run("subscription.resume", { id }, as(priya)))).toMatchObject({
      details: { rule: "stops" },
    });
    expect(await schedule.renew()).toBe(false);
    expect(schedule.taken).toEqual([5900, 5900, 5900]);
  });
});

describe("starting later", () => {
  it("takes nothing until the day chosen, and gives nothing before it", async () => {
    const { started, id } = await join(priya, await newPlan(), { startsOn: "2027-02-15" });
    expect(started).toMatchObject({ startsOn: "2027-02-15", today: 0 });
    expect(await row(id)).toMatchObject({
      state: "trialing",
      starts_at: "2027-02-15T00:00:00.000Z",
      trial_end: "2027-02-15T12:00:00.000Z",
    });
    const { items } = await run<{ items: { values: { from: string } }[] }>(
      "record.list",
      {
        object: `${GYM}.membership`,
        filter: { field: "person", op: "eq", value: priya.principal.personId },
      },
      staff(),
    );
    expect(items[0]?.values.from).toBe("2027-02-15T00:00:00.000Z");
    // They change their mind first: nothing is ever taken.
    expect(option(await read(priya, id))).toMatchObject({ total: 0, fee: 0, payments: [] });
  });

  it("is refused past the days the business allows, and when it allows none", async () => {
    const plan = await newPlan();
    expect(await refusal(join(priya, plan, { startsOn: "2027-04-15" }))).toMatchObject({
      details: { rule: "start_day" },
    });
    await settings({ startWithin: 0 });
    expect(await refusal(join(priya, plan, { startsOn: "2027-02-15" }))).toMatchObject({
      details: { rule: "start_day" },
    });
  });
});

describe("the cooling-off days", () => {
  it("give back everything except the fees the business keeps", async () => {
    await settings({ coolingOffDays: 7 });
    const plan = await newPlan(TWO_AND_200);
    await create("fee", { name: "Joining fee", plan: plan.plan, amount: 75, position: 0 });
    await create("fee", { name: "Key fee", plan: plan.plan, amount: 20, position: 1, kept: true });
    const { id, schedule } = await join(priya, plan);
    now = plusDays(now, 1);
    const status = await run<{ items: { refund: number; kept: number }[] }>(
      "subscription.coolingOff",
      { ids: [id] },
      as(priya),
    );
    expect(status.items[0]).toMatchObject({ refund: 5900 + 7500, kept: 2000 });
    await run("subscription.coolOff", { id }, as(priya));
    await schedule.hear();
    expect(
      await rawSql.all(
        "SELECT d.amount FROM core_sellable_refund_due d JOIN core_order o ON o.id = d.order_id WHERE o.subscription_id = ?",
        id,
      ),
    ).toEqual([{ amount: 5900 + 7500 }]);
  });
});

describe("a plan for a child", () => {
  it("a leaving fee is the payer's, not the child's", async () => {
    const child = await createBuyer(admin, unique("leo"));
    const bought = await newPlan({ ...TWO_AND_200, noticeCount: null, noticeUnit: null });
    const { subscriptionId: id } = await run<{ subscriptionId: string }>(
      "subscription.start",
      {
        plan: { object: PLAN, id: bought.plan },
        priceId: bought.price,
        returnUrl: RETURN,
        personId: priya.principal.personId,
        email: priya.email,
        holderPersonId: child.principal.personId,
      },
      staff(),
    );
    const schedule = await new Schedule(id).paid();
    // Only the payer can end it, and reads what it costs.
    expect((await refusal(cancel(child, id))).code).toBe("not_found");
    expect(option(await read(priya, id)).fee).toBe(20000);
    await cancel(priya, id);
    expect(await schedule.renew()).toBe(false);
    await run(
      "charge.sweep",
      {},
      { ...staff(), actor: "automation", origin: { surface: "system", automationId: "owing" } },
    );
    const owed = await rawSql.all<{ person_id: string; total: number }>(
      "SELECT o.person_id, o.total FROM core_order o JOIN core_pending_charge c ON c.order_id = o.id JOIN core_subscription_leaving l ON l.fee_charge_id = c.id WHERE l.subscription_id = ?",
      id,
    );
    expect(owed).toEqual([{ person_id: priya.principal.personId, total: 20000 }]);
  });
});

describe("deleting the account", () => {
  const deleting = async () => {
    const { origin } = await signedInJustNow(priya);
    await rawSql.run(
      "UPDATE core_customer_session SET created_at = ? WHERE id = ?",
      now,
      origin.sessionId,
    );
    return <T = { expect: string; subscriptions: { id: string }[] }>(input = {}) =>
      run<T>("me.deleteAccount", input, { ...as(priya), origin });
  };

  it("waits until the provider has the end of one they are leaving", async () => {
    const { id, schedule } = await join(priya, await newPlan(TWO_AND_200));
    const ask = await deleting();
    for (const how of ["refused", "throw", "pending"] as const) {
      gw.nextCancel = how;
      await cancel(priya, id);
      expect((await refusal(ask())).details?.rule, how).toBe("leaving_unconfirmed");
      // The confirm too, whatever it says it was shown.
      expect((await refusal(ask({ confirm: true, expect: "0".repeat(32) }))).code).toBe("conflict");
      await run("subscription.resume", { id }, as(priya)).catch(() => undefined);
    }
    await cancel(priya, id);
    await schedule.hear();
    const preview = await ask();
    expect(preview.subscriptions).toMatchObject([{ id }]);
    await ask({ confirm: true, expect: preview.expect });
  });

  it("does not get round notice or a contract, and ends a plan with neither", async () => {
    const { id, schedule } = await join(priya, await newPlan(TWO_AND_200));
    const { origin } = await signedInJustNow(priya);
    await rawSql.run(
      "UPDATE core_customer_session SET created_at = ? WHERE id = ?",
      now,
      origin.sessionId,
    );
    const preview = () =>
      run<{ subscriptions: { id: string }[]; leftForStaff: { subscriptions: { why: string }[] } }>(
        "me.deleteAccount",
        {},
        { ...as(priya), origin },
      );
    expect(await preview()).toMatchObject({
      subscriptions: [],
      leftForStaff: { subscriptions: [{ id, why: "terms" }] },
    });
    await cancel(priya, id);
    await schedule.hear();
    expect(await preview()).toMatchObject({
      subscriptions: [{ id }],
      leftForStaff: { subscriptions: [] },
    });
  });
});

// Last here: the document it publishes is asked of everybody who joins after it.
describe("a plan that waits for health answers", () => {
  it("has taken nothing, so leaving is free and at once, whatever its terms", async () => {
    const form = await publishAgreement((name, input) => run(name, input, staff()), "health", {
      points: [POINT],
      questions: [{ key: "heart", text: "Fixture: your heart?", noteOnYes: false }],
    });
    await run("health.settings.set", { on: true }, staff());
    await run(
      "health.questions.set",
      { documentId: form.id, key: "heart", does: "letter" },
      staff(),
    );
    await run(
      "me.agreements.accept",
      {
        versionId: form.versionId,
        typedName: "Fixture Name",
        answers: [{ key: "heart", yes: true }],
      },
      as(priya),
    );
    const { id, schedule } = await join(priya, await newPlan(TWO_AND_200));
    expect(schedule.taken).toEqual([]);
    now = plusDays(now, 3);
    const seen = await read(priya, id);
    expect(option(seen)).toMatchObject({
      lastDay: now.slice(0, 10),
      payments: [],
      fee: 0,
      total: 0,
      needsStaff: false,
    });
    const { lastDay, total } = option(seen);
    expect(await cancel(priya, id, { how: "notice", seen: { lastDay, total } })).toMatchObject({
      fee: 0,
      asked: "sent",
    });
    expect(await schedule.hear()).toMatchObject([{ when: "now" }]);
    expect((await row(id))?.state).toBe("ended");
    // Nor does the host's own step start it later.
    now = plusDays(now, 1);
    await sweep();
    expect(await schedule.hear()).toEqual([]);
    expect(schedule.taken).toEqual([]);
  });
});

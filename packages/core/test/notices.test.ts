// Stage 188 (ADRs 2480 to 2483): telling members about a change, and a new price for people who
// have already joined, in the host, against a small provider that keeps a subscription's schedule.
// The clock is each test's own.
//
// What is checked, by the write-up's "done when":
//   - a price can't be set sooner than the notice
//   - someone in a contract until June isn't charged the new price before June, and is told then
//   - a person who turned marketing off still gets the notice, and never a sales line in it
//   - each member's next charge equals what their message said
import { jsonColumn } from "@composable-os/db";
import { validateManifest } from "@composable-os/sdk";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  type ActingUser,
  addPeriods,
  addressHash,
  memoryEventSink,
  newId,
  type PaymentsEvent,
  type ProviderInvoice,
  type ProviderSubscription,
  runNoticesDue,
  runPlanPriceSweep,
  SYSTEM_USER,
  suppress,
} from "../src/index.ts";
import { noticeSaid, noticeText } from "../src/notices/words.ts";
import { rawSql } from "./database.ts";
import { extId, reconcile } from "./extension-helpers.ts";
import { context, createUser, db, unique } from "./helpers.ts";
import { type Buyer, CURRENCY, createBuyer, outside, refusal, run } from "./order-fixtures.ts";
import { paymentsDouble } from "./payments-double.ts";
import { planPricesFixture } from "./plan-prices-fixture.ts";

const GYM = extId("notices");
const PLAN = `${GYM}.plan`;
const RETURN = "https://gym.example.com/account";
const DAY = 86_400_000;
const START = "2027-02-01T00:00:00.000Z";

let events: ReturnType<typeof memoryEventSink>;
const payments = paymentsDouble(() => events);
const { runtime, gw } = payments;
let admin: ActingUser;
let now = START;
const clock = () => new Date(now);
const plusDays = (iso: string, days: number) =>
  new Date(Date.parse(iso) + days * DAY).toISOString();
const dayOf = (iso: string) => iso.slice(0, 10);

const staff = (who = admin) => context(who, { integrations: runtime, events, clock });
const as = (buyer: Buyer) => outside(buyer.principal, { integrations: runtime, events, clock });
const deps = () => ({ crm: db, integrations: runtime, events, clock });
/** A few minutes of the host's cron: the sends, then the prices that are due to move. */
async function minutes(n = 2) {
  for (let i = 0; i < n; i += 1) {
    await runNoticesDue(deps());
    await runPlanPriceSweep(db, { integrations: runtime, events, clock });
    now = new Date(Date.parse(now) + 60_000).toISOString();
  }
}

const create = async (object: string, values: Record<string, unknown>) =>
  (await run<{ id: string }>("record.create", { object: `${GYM}.${object}`, values }, staff())).id;

async function newPlan(amount: number, more = {}) {
  const title = unique("Unlimited");
  const plan = await create("plan", { title, status: "on_sale", uses: 3 });
  const price = await create("price", {
    title: `${amount}`,
    plan,
    amount,
    unit: "week",
    count: 2,
    lengthUnit: "none",
    shown: "shown",
    ...more,
  });
  return { plan, price, title };
}

type Trigger = Extract<PaymentsEvent, { kind: "subscription" }>["trigger"];

/** The provider's subscription: what it charges next is what the host last asked for. */
class Schedule {
  sub: ProviderSubscription;
  private seen = 0;
  private asks = gw.changes.length;
  constructor(readonly id: string) {
    const page = gw.subscriptions.find((s) => s.subscriptionId === id) as unknown as {
      amount: number;
      interval: "week";
      intervalCount: number;
    };
    this.sub = {
      provider: "fake",
      ref: `fsub_${id}`,
      customerRef: `fcus_${id}`,
      subscriptionId: id,
      status: "active",
      amount: page.amount,
      currency: CURRENCY,
      interval: page.interval,
      intervalCount: page.intervalCount,
      cancelAtPeriodEnd: false,
      cancelAt: null,
      trialEnd: null,
      currentPeriodStart: now,
      currentPeriodEnd: addPeriods(now, page.interval, page.intervalCount),
      canceledAt: null,
      endedAt: null,
      endReason: null,
      observedAt: now,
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
  invoice(billingReason: string): ProviderInvoice {
    return {
      ref: `fin_${unique("i")}`,
      status: "paid",
      amountPaid: this.sub.amount,
      amountDue: this.sub.amount,
      currency: CURRENCY,
      paymentRef: `fpi_${unique("p")}`,
      periodStart: this.sub.currentPeriodStart ?? now,
      periodEnd: this.sub.currentPeriodEnd ?? now,
      billingReason,
      attemptCount: 1,
      nextAttemptAt: null,
      hostedUrl: null,
    } as ProviderInvoice;
  }
  async paid() {
    await this.deliver("checkout_completed");
    await this.deliver("invoice_paid", this.invoice("subscription_create"));
    return this;
  }
  /** Goes to the next payment, at the price last asked for, and takes it. */
  async renew() {
    const asked = gw.changes
      .slice(this.asks)
      .filter((c) => c.method === "changeSubscription")
      .map((c) => c.request as { subscriptionRef?: string; ref?: string; amount: number })
      .filter((r) => JSON.stringify(r).includes(this.id))
      .at(-1);
    now = this.sub.currentPeriodEnd as string;
    this.sub = {
      ...this.sub,
      amount: asked?.amount ?? this.sub.amount,
      currentPeriodStart: now,
      currentPeriodEnd: addPeriods(now, this.sub.interval as "week", this.sub.intervalCount),
    };
    await this.deliver("invoice_paid", this.invoice("subscription_cycle"));
    await minutes(1);
    return { at: this.sub.currentPeriodStart as string, amount: this.sub.amount };
  }
}

async function join(buyer: Buyer, bought: { plan: string; price: string }, holder?: string) {
  const { subscriptionId } = await run<{ subscriptionId: string }>(
    "subscription.start",
    {
      plan: { object: PLAN, id: bought.plan },
      priceId: bought.price,
      returnUrl: RETURN,
      ...(holder ? { holderPersonId: holder } : {}),
    },
    as(buyer),
  );
  return new Schedule(subscriptionId).paid();
}

const member = () => createBuyer(admin, unique("priya"));
const mails = (buyer: Buyer) =>
  gw.emails.filter((m) => m.to.includes(buyer.email) && !/^Your order/.test(m.subject));
const cents = (text: string) => Number(text.replace(/[^\d]/g, ""));

const draft = (more: Record<string, unknown> = {}) => ({
  what: "other",
  title: "New lockers",
  words: "The new lockers are in.",
  startsOn: null,
  audience: { kind: "everyone" },
  sendAt: null,
  ...more,
});
const riseOf = (
  bought: { price: string },
  to: number,
  startsOn: string,
  more: Record<string, unknown> = {},
) => ({
  what: "price",
  title: "Your price is changing",
  words: "Our costs have gone up this year.",
  startsOn,
  audience: null,
  sendAt: null,
  price: { price: bought.price, location: null, to, ...more },
});
interface Checked {
  count: number;
  people: { personId: string }[];
  later: { personId: string; reason: string; again: string }[];
  leftOut: { personId: string; reason: string }[];
  soonest: string | null;
  tooSoon: boolean;
  message: { title: string; email: string; text: string; lines: string[] };
}
const check = (input: object) => run<Checked>("notice.check", input, staff());
const send = (input: object, channels = ["email"]) =>
  run<{ id: string; state: string; count: number }>("notice.send", { ...input, channels }, staff());
interface Got {
  state: string;
  told: number;
  opened: number;
  notTold: number;
  people: {
    id: string;
    personId: string;
    state: string;
    reason: string | null;
    price: { from: number; to: number; on: string; now: string } | null;
  }[];
}
const get = (id: string) => run<Got>("notice.get", { id }, staff());
const rowOf = async (id: string, buyer: Buyer) =>
  (await get(id)).people.find((p) => p.personId === buyer.principal.personId);
const sub = (id: string) =>
  rawSql.first<{ amount: number; moves_at: string | null; then_amount: number | null }>(
    "SELECT amount, moves_at, then_amount FROM core_subscription WHERE id = ?",
    id,
  );

beforeAll(async () => {
  admin = await createUser("admin");
  const m = planPricesFixture(GYM, { who: true });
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
  await run("settings.update", { timezone: "UTC" }, context(admin));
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
  now = START;
  gw.emails.length = 0;
  await run("notice.settings.update", { riseOn: true, noticeDays: 30, leaveDays: 14 }, staff());
});

describe("telling people about a change", () => {
  it("reaches someone who turned news and offers off, and keeps it for them to open", async () => {
    const priya = await member();
    await join(priya, await newPlan(64));
    await run(
      "me.contact.setChoices",
      {
        choices: [
          { scope: "news_and_offers", channel: "email", value: "no" },
          { scope: "news_and_offers", channel: "text", value: "no" },
        ],
        wording: "Send me news and offers",
      },
      as(priya),
    );
    const { id, count } = await send(
      draft({
        what: "hours",
        title: "New hours",
        words: "Hi {first name}, we open at 5 am from {starts on}.",
        startsOn: "2027-02-10",
      }),
    );
    expect(count).toBeGreaterThan(0);
    await minutes();
    const [mail] = mails(priya);
    expect(mail?.subject).toBe("New hours");
    expect(mail?.text).toContain("we open at 5 am from Wed 10 Feb.");
    // Nothing else goes in it: no offer, no link to one.
    expect(mail?.text).not.toMatch(/offer|sale|discount|unsubscribe/i);
    expect(await rowOf(id, priya)).toMatchObject({ state: "told" });

    const list = await run<{ items: { id: string; isNew: boolean; title: string }[] }>(
      "me.notices.list",
      {},
      as(priya),
    );
    expect(list.items[0]).toMatchObject({ id, isNew: true, title: "New hours" });
    const { sections } = await run<{ sections: { key: string }[] }>("me.portal", {}, as(priya));
    expect(sections.map((x) => x.key)).toContain("changes");
    await run("me.notices.open", { id }, as(priya));
    expect(await get(id)).toMatchObject({ opened: 1 });
    // Someone who was not told reads what everyone was, and it is not counted as opened.
    const visitor = await member();
    const theirs = await run<{ items: { id: string; isNew: boolean }[] }>(
      "me.notices.list",
      {},
      as(visitor),
    );
    expect(theirs.items.find((n) => n.id === id)).toMatchObject({ isNew: false });
    await run("me.notices.open", { id }, as(visitor));
    expect(await get(id)).toMatchObject({ opened: 1 });
  });

  it("goes again only to those who have not opened it, once a day", async () => {
    const [priya, kai] = [await member(), await member()];
    const people = [priya, kai].map((b) => b.principal.personId);
    const { id } = await send(draft({ audience: { kind: "people", people } }));
    await minutes();
    await run("me.notices.open", { id }, as(priya));
    expect(await refusal(run("notice.again", { id }, staff()))).toMatchObject({
      details: { rule: "again_too_soon" },
    });
    now = plusDays(now, 1);
    expect(await run("notice.again", { id }, staff())).toEqual({ count: 1 });
    await minutes();
    expect([mails(priya).length, mails(kai).length]).toEqual([1, 2]);
  });

  it("writes to a child's parent and never to the child", async () => {
    const parent = await member();
    const leo = (
      await run<{ id: string }>(
        "person.create",
        {
          givenName: "Leo",
          familyName: unique("Nair"),
          birthDate: "2017-05-01",
          emails: [{ email: `${unique("leo").toLowerCase()}@kids.example` }],
        },
        staff(),
      )
    ).id;
    await run(
      "person.link.add",
      { guardianId: parent.principal.personId, dependantId: leo },
      staff(),
    );
    const { id } = await send(draft({ audience: { kind: "people", people: [leo] } }));
    const { people } = await get(id);
    expect(people.map((p) => p.personId)).toEqual([parent.principal.personId]);
    await minutes();
    expect(mails(parent)).toHaveLength(1);
    expect(gw.emails.some((m) => m.to.some((t) => t.includes("@kids.example")))).toBe(false);
  });

  it("waits for its time, and can be stopped before it", async () => {
    const priya = await member();
    const later = { audience: { kind: "people", people: [priya.principal.personId] } };
    const at = plusDays(now, 1);
    const first = await send(draft({ ...later, sendAt: at }));
    const second = await send(draft({ ...later, title: "Second", sendAt: at }));
    expect(first).toMatchObject({ state: "scheduled", count: 0 });
    await run("notice.stop", { id: second.id, reason: "Wrong day" }, staff());
    await minutes();
    expect(mails(priya)).toEqual([]);
    now = at;
    await minutes();
    expect(mails(priya).map((m) => m.subject)).toEqual(["New lockers"]);
    expect(
      await refusal(run("notice.stop", { id: first.id, reason: "Late" }, staff())),
    ).toMatchObject({ details: { rule: "too_late" } });
  });

  it("is a person's to send, and only with the permission", async () => {
    const other = await createUser("member");
    expect(
      (await refusal(run("notice.send", { ...draft(), channels: ["email"] }, staff(other)))).code,
    ).toBe("forbidden");
    expect((await refusal(run("notice.check", draft(), staff(other)))).code).toBe("forbidden");
    const ai = context(admin, { actor: "assistant", origin: { surface: "assistant" } });
    expect((await refusal(run("notice.send", { ...draft(), channels: ["email"] }, ai))).code).toBe(
      "forbidden",
    );
    // Nobody but the host runs its steps.
    expect((await refusal(run("notice.follow", {}, staff()))).code).toBe("forbidden");
  });
});

describe("a new price for people who have already joined", () => {
  it("is off until an admin turns it on, and can still be looked at", async () => {
    await run("notice.settings.update", { riseOn: false }, staff());
    const plan = await newPlan(64);
    const priya = await member();
    await join(priya, plan);
    const rise = riseOf(plan, 6800, "2027-04-01");
    expect(await check(rise)).toMatchObject({ count: 1 });
    expect(await refusal(send(rise))).toMatchObject({ details: { rule: "price_rise_off" } });
  });

  it("can't start sooner than the notice, and must be higher", async () => {
    const plan = await newPlan(64);
    await join(await member(), plan);
    const soon = riseOf(plan, 6800, "2027-03-02");
    expect(await check(soon)).toMatchObject({ soonest: "2027-03-03", tooSoon: true });
    expect(await refusal(send(soon))).toMatchObject({
      details: { rule: "too_soon", soonest: "2027-03-03" },
    });
    // Sent later, it counts from then.
    const later = { ...riseOf(plan, 6800, "2027-03-03"), sendAt: plusDays(now, 3) };
    expect(await refusal(send(later))).toMatchObject({ details: { soonest: "2027-03-06" } });
    expect(await refusal(send(riseOf(plan, 6400, "2027-03-03")))).toMatchObject({
      details: { rule: "not_higher" },
    });
    // 35 days, as some gyms' terms say.
    await run("notice.settings.update", { noticeDays: 35 }, staff());
    expect(await refusal(send(riseOf(plan, 6800, "2027-03-03")))).toMatchObject({
      details: { rule: "too_soon", soonest: "2027-03-08" },
    });
  });

  it("takes from each member, on the day it said, what their message said", async () => {
    const plan = await newPlan(64);
    const [priya, kai] = [await member(), await member()];
    const a = await join(priya, plan);
    now = plusDays(START, 5);
    const b = await join(kai, plan);
    now = plusDays(START, 6);
    const { id } = await send(riseOf(plan, 6800, "2027-03-10"));
    expect((await sub(a.id))?.moves_at).toBeNull();
    await minutes();

    for (const [buyer, schedule] of [
      [priya, a],
      [kai, b],
    ] as const) {
      const text = mails(buyer)[0]?.text ?? "";
      const said = /goes from (\S+) to (\S+) every 2 weeks on (\w+ \d+ \w+)\./.exec(text);
      expect(said, text).not.toBeNull();
      expect(text).toContain("You can leave before Mon 22 Feb with no fee.");
      expect(text).toMatch(/^Hi Given-/);
      const paid = [];
      now = plusDays(START, 7);
      for (let i = 0; i < 4; i += 1) paid.push(await schedule.renew());
      const first = paid.find((p) => p.amount !== 6400);
      expect(first?.amount).toBe(cents(said?.[2] ?? ""));
      const row = await rowOf(id, buyer);
      expect(first?.at).toBe(row?.price?.on);
      expect(dayOf(first?.at ?? "") >= "2027-03-10").toBe(true);
      const { formatDay } = await import("@composable-os/sdk/display");
      expect(formatDay(first?.at ?? "", { zone: "UTC", weekday: "short", year: false })).toBe(
        said?.[3],
      );
      expect(paid.filter((p) => p.at < (first?.at ?? "")).every((p) => p.amount === 6400)).toBe(
        true,
      );
      expect(row?.price?.now).toBe("changed");
    }
  });

  it("changes the plan's own price on the day, for whoever joins from then", async () => {
    const plan = await newPlan(64);
    await join(await member(), plan);
    await send(riseOf(plan, 6800, "2027-03-10"));
    await minutes();
    const amount = async () =>
      (
        await run<{ values: { amount: number } }>(
          "record.get",
          { object: `${GYM}.price`, id: plan.price },
          staff(),
        )
      ).values.amount;
    expect(Number(await amount())).toBe(64);
    expect(await refusal(send(riseOf(plan, 7000, "2027-04-10")))).toMatchObject({
      details: { rule: "price_changing" },
    });
    now = "2027-03-10T00:00:00.000Z";
    await minutes(1);
    expect(Number(await amount())).toBe(68);
  });

  it("leaves someone in a contract until June at their price, and tells them in June", async () => {
    // Joined 1 February for four months.
    const plan = await newPlan(64, { lengthUnit: "months", length: 4 });
    const priya = await member();
    const schedule = await join(priya, plan);
    const { id, count } = await send(riseOf(plan, 6800, "2027-03-10"));
    expect(count).toBe(0);
    expect(await rowOf(id, priya)).toMatchObject({ state: "waiting", reason: "contract" });
    const paid = [];
    while ((schedule.sub.currentPeriodEnd ?? "") < "2027-06-01T00:00:00.000Z")
      paid.push(await schedule.renew());
    expect(paid.every((p) => p.amount === 6400)).toBe(true);
    expect(mails(priya)).toEqual([]);

    now = "2027-06-01T00:00:00.000Z";
    await minutes(3);
    const row = await rowOf(id, priya);
    expect(row).toMatchObject({ state: "told" });
    expect(mails(priya)).toHaveLength(1);
    // The whole notice from the day they are told.
    expect((row?.price?.on ?? "") >= "2027-07-01").toBe(true);
    const after = [];
    for (let i = 0; i < 4; i += 1) after.push(await schedule.renew());
    const first = after.find((p) => p.amount === 6800);
    expect(first?.at).toBe(row?.price?.on);
    expect(after.filter((p) => p.at < (first?.at ?? "")).every((p) => p.amount === 6400)).toBe(
      true,
    );
  });

  it("leaves out a kept price, someone leaving and someone who joined lately, and says why", async () => {
    const plan = await newPlan(64);
    const [kept, leaving, old] = [await member(), await member(), await member()];
    const keeps = await join(kept, plan);
    await rawSql.run(
      "UPDATE core_subscription SET amount = 5000, version = version + 1 WHERE id = ?",
      keeps.id,
    );
    const goes = await join(leaving, plan);
    await rawSql.run(
      "UPDATE core_subscription SET cancel_at_period_end = true, version = version + 1 WHERE id = ?",
      goes.id,
    );
    const stays = await join(old, plan);
    await rawSql.run(
      "UPDATE core_subscription SET created_at = '2026-06-01T00:00:00.000Z', version = version + 1 WHERE id = ?",
      stays.id,
    );
    const fresh = await member();
    await join(fresh, plan);
    const answer = await check(riseOf(plan, 6800, "2027-04-01", { joinedMonths: 3 }));
    expect(answer.people.map((p) => p.personId)).toEqual([old.principal.personId]);
    const why = Object.fromEntries(answer.leftOut.map((p) => [p.personId, p.reason]));
    expect(why).toEqual({
      [kept.principal.personId]: "joined_lately",
      [leaving.principal.personId]: "leaving",
      [fresh.principal.personId]: "joined_lately",
    });
    const all = await check(riseOf(plan, 6800, "2027-04-01"));
    expect(all.leftOut.find((p) => p.personId === kept.principal.personId)?.reason).toBe(
      "own_price",
    );
  });

  it("waits for a plan not started, payments stopped and an answer about leaving", async () => {
    const plan = await newPlan(64);
    const [waits, suspended, asks, goes] = [
      await member(),
      await member(),
      await member(),
      await member(),
    ];
    const at = (await join(waits, plan)).id;
    await rawSql.run(
      "INSERT INTO core_health_wait (subscription_id, terms, state, created_at) VALUES (?, '{}', 'waiting', ?)",
      at,
      now,
    );
    await join(suspended, plan);
    const warning = newId("warning");
    await rawSql.run(
      "INSERT INTO core_warning (id, person_id, does, about, note, told, given_at, starts_at, stop_id, stops_payments) VALUES (?, ?, 'suspend', 'Fixture', '', 'Fixture', ?, ?, 'pst_fixture', true)",
      warning,
      suspended.principal.personId,
      now,
      now,
    );
    const leaving = async (buyer: Buyer, state: string) =>
      rawSql.run(
        `INSERT INTO core_subscription_leaving (id, subscription_id, person_id, state, how, asked_at, asked_by, ends_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, 'notice', ?, 'host', ?, ?, ?)`,
        newId("subscriptionLeaving"),
        (await join(buyer, plan)).id,
        buyer.principal.personId,
        state,
        now,
        state === "leaving" ? plusDays(now, 60) : null,
        now,
        now,
      );
    await leaving(asks, "asked");
    await leaving(goes, "leaving");
    const answer = await check(riseOf(plan, 6800, "2027-04-01"));
    expect(answer.count).toBe(0);
    const why = (rows: { personId: string; reason: string }[]) =>
      Object.fromEntries(rows.map((p) => [p.personId, p.reason]));
    expect(why(answer.later)).toEqual({
      [waits.principal.personId]: "not_started",
      [suspended.principal.personId]: "suspended",
      [asks.principal.personId]: "changing",
    });
    expect(why(answer.leftOut)).toEqual({ [goes.principal.personId]: "leaving" });

    // Once the suspension is over they are told, with the whole notice from then.
    const { id } = await send(riseOf(plan, 6800, "2027-04-01"));
    await rawSql.run("UPDATE core_warning SET ended_at = ? WHERE id = ?", now, warning);
    now = plusDays(now, 1);
    await minutes(3);
    expect(await rowOf(id, suspended)).toMatchObject({ state: "told" });
    expect(await rowOf(id, waits)).toMatchObject({ state: "waiting", reason: "not_started" });
  });

  it("gives the notice their plan asks of them when that is longer", async () => {
    const plan = await newPlan(64);
    const agreed = async (unit: string, count: number) => {
      const buyer = await member();
      const { id } = await join(buyer, plan);
      await rawSql.run(
        "UPDATE core_subscription SET leave_terms = ?, version = version + 1 WHERE id = ?",
        JSON.stringify({
          notice: { unit, count },
          early: null,
          reasons: [],
          tellDays: 0,
          payments: null,
        }),
        id,
      );
      return buyer;
    };
    const [week, months, payments] = [
      await agreed("weeks", 1),
      await agreed("months", 3),
      await agreed("payments", 4),
    ];
    const { id } = await send(riseOf(plan, 6800, "2027-03-03"));
    await minutes(3);
    // Paid every two weeks from 1 February. The business's own 30 days end on 3 March.
    const on = async (buyer: Buyer) => (await rowOf(id, buyer))?.price?.on.slice(0, 10);
    expect(await on(week)).toBe("2027-03-15");
    expect(await on(months)).toBe("2027-05-10");
    // Four more at the price as it is: 15 February, 1, 15 and 29 March.
    expect(await on(payments)).toBe("2027-04-12");
    for (const buyer of [week, months, payments]) {
      expect(await rowOf(id, buyer)).toMatchObject({ state: "told", reason: null });
    }
  });

  it("never charges the new price to someone no message reached", async () => {
    const plan = await newPlan(64);
    const priya = await member();
    const schedule = await join(priya, plan);
    // Every address they have bounced.
    await suppress(
      db.query,
      "email",
      await addressHash(db.query, priya.email),
      "provider_unsubscribed",
      new Date(now).toISOString(),
    );
    const { id } = await send(riseOf(plan, 6800, "2027-03-10"));
    await minutes(3);
    expect(await rowOf(id, priya)).toMatchObject({ state: "not_told", reason: "no_way" });
    expect(await sub(schedule.id)).toMatchObject({ moves_at: null, then_amount: null });
    for (let i = 0; i < 4; i += 1) expect((await schedule.renew()).amount).toBe(6400);
  });

  it("can be called off for one person or everyone, and they are told it stays", async () => {
    const plan = await newPlan(64);
    const [priya, kai] = [await member(), await member()];
    const a = await join(priya, plan);
    const b = await join(kai, plan);
    const { id } = await send(riseOf(plan, 6800, "2027-03-10"));
    await minutes();
    expect(await sub(a.id)).toMatchObject({ then_amount: 6800 });
    const row = await rowOf(id, priya);
    expect(
      await run("notice.keepPrice", { id: row?.id, reason: "Promised at the desk" }, staff()),
    ).toEqual({ told: true });
    await minutes();
    expect(await sub(a.id)).toMatchObject({ moves_at: null, then_amount: null });
    expect(mails(priya).at(-1)?.subject).toBe("Your price stays the same");
    expect(await rowOf(id, priya)).toMatchObject({ state: "stopped", reason: "kept" });

    expect(await run("notice.stop", { id, reason: "Not this year" }, staff())).toEqual({ told: 1 });
    await minutes();
    expect(mails(kai).at(-1)?.subject).toBe("Your price stays the same");
    now = "2027-03-10T00:00:00.000Z";
    for (const s of [a, b]) {
      now = plusDays(START, 1);
      for (let i = 0; i < 4; i += 1) expect((await s.renew()).amount).toBe(6400);
    }
  });
});

describe("a notice of a price that doesn't go as planned", () => {
  const channel = (email: string | null) =>
    run("notification.updateDeliverySettings", { email }, context(admin));
  const bounced = async (buyer: Buyer) =>
    suppress(
      db.query,
      "email",
      await addressHash(db.query, buyer.email),
      "provider_unsubscribed",
      new Date(now).toISOString(),
    );
  const born = (personId: string, birthDate: string) =>
    run("person.birthDate.set", { personId, birthDate }, staff());
  const child = async (name: string) => {
    const { id } = await run<{ id: string }>(
      "person.create",
      { givenName: name, familyName: unique("Nair") },
      staff(),
    );
    await born(id, "2017-05-01");
    return id;
  };
  const only = (...people: string[]) => ({ audience: { kind: "people", people } });
  interface Read {
    items: { id: string; words: string; price: { on: string; lines: string[] } | null }[];
  }
  const reads = async (buyer: Buyer, id: string) =>
    (await run<Read>("me.notices.list", {}, as(buyer))).items.find((n) => n.id === id);

  it("tries again somebody no message reached, and gives them the whole notice", async () => {
    const plan = await newPlan(64);
    const [priya, kai] = [await member(), await member()];
    const a = await join(priya, plan);
    await join(kai, plan);
    await bounced(priya);
    const { id } = await send(riseOf(plan, 6800, "2027-03-10"));
    await minutes(3);
    expect(await rowOf(id, priya)).toMatchObject({ state: "not_told", reason: "no_way" });
    // Put right at the desk.
    await rawSql.run(
      "DELETE FROM core_contact_suppression WHERE value_hash = ?",
      await addressHash(db.query, priya.email),
    );
    now = plusDays(now, 20);
    expect(await get(id)).toMatchObject({ rest: 2 });
    await run("notice.again", { id }, staff());
    await minutes(4);
    const row = await rowOf(id, priya);
    expect(row).toMatchObject({ state: "told", reason: null });
    expect(mails(priya)).toHaveLength(1);
    // 30 days from now, and not from when the others were told.
    expect((row?.price?.on ?? "") >= "2027-03-23").toBe(true);
    expect((await sub(a.id))?.moves_at).toBe(row?.price?.on);
  });

  it("works out the days again when the email only goes weeks later", async () => {
    const plan = await newPlan(64);
    const priya = await member();
    const schedule = await join(priya, plan);
    const { email } = await run<{ email: string }>(
      "notification.deliverySettings",
      {},
      context(admin),
    );
    await channel(null);
    let id: string;
    try {
      ({ id } = await send(riseOf(plan, 6800, "2027-03-10")));
      await minutes(1);
      const first = await rowOf(id, priya);
      expect(first).toMatchObject({ state: "queued" });
      for (let i = 0; i < 2; i += 1) await schedule.renew();
      now = plusDays(START, 40);
      await minutes(1);
      expect((await sub(schedule.id))?.moves_at).toBeNull();
    } finally {
      await channel(email);
    }
    now = plusDays(START, 41);
    await minutes(3);
    const row = await rowOf(id, priya);
    expect(row).toMatchObject({ state: "told" });
    // Told on 14 March: 30 days on, and two weeks to leave.
    expect((row?.price?.on ?? "") >= "2027-04-13").toBe(true);
    const text = mails(priya)[0]?.text ?? "";
    expect(text).toContain("You can leave before Mon 29 Mar with no fee.");
    const { formatDay } = await import("@composable-os/sdk/display");
    expect(text).toContain(
      `on ${formatDay(row?.price?.on ?? "", { zone: "UTC", weekday: "short", year: false })}.`,
    );
    expect((await sub(schedule.id))?.moves_at).toBe(row?.price?.on);
  });

  it("changes no price when somebody approves the email too late", async () => {
    const plan = await newPlan(64);
    const priya = await member();
    const schedule = await join(priya, plan);
    gw.nextEmail = "pending";
    const { id } = await send(riseOf(plan, 6800, "2027-03-10"));
    await minutes();
    expect(await rowOf(id, priya)).toMatchObject({ state: "queued" });
    now = plusDays(START, 20);
    await minutes(3);
    // It goes in the words that were approved, so its days can't be moved.
    expect(mails(priya)[0]?.text).toContain("You can leave before Tue 16 Feb with no fee.");
    expect(await rowOf(id, priya)).toMatchObject({ state: "not_told", reason: "late" });
    expect(await sub(schedule.id)).toMatchObject({ moves_at: null });
    await run("notice.again", { id }, staff());
    // Asked again, it isn't told by the first email.
    await minutes(4);
    const row = await rowOf(id, priya);
    expect(row).toMatchObject({ state: "told" });
    expect(mails(priya)).toHaveLength(2);
    expect((row?.price?.on ?? "") >= "2027-03-23").toBe(true);
    expect((await sub(schedule.id))?.moves_at).toBe(row?.price?.on);
  });

  it("is called off for everyone though somebody has a pause set for later", async () => {
    const plan = await newPlan(64);
    const [priya, kai] = [await member(), await member()];
    const a = await join(priya, plan);
    const b = await join(kai, plan);
    const { id } = await send(riseOf(plan, 6800, "2027-03-10"));
    await minutes();
    const pause = newId("subscriptionChange");
    await rawSql.run(
      `INSERT INTO core_subscription_change (id, subscription_id, kind, state, from_plan_id,
        from_plan_title, from_amount, pause_from, pause_until, expires_at, reason, requested_by,
        requested_at, updated_at) VALUES (?, ?, 'pause', 'waiting', ?, 'Unlimited', 6400, ?, ?, ?,
        'A holiday', ?, ?, ?)`,
      pause,
      a.id,
      plan.plan,
      plusDays(now, 5),
      plusDays(now, 12),
      plusDays(now, 30),
      admin.id,
      now,
      now,
    );
    expect(await run("notice.stop", { id, reason: "Not this year" }, staff())).toEqual({ told: 2 });
    for (const s of [a, b])
      expect(await sub(s.id)).toMatchObject({ moves_at: null, then_amount: null });
    expect(
      await rawSql.first("SELECT state FROM core_subscription_change WHERE id = ?", pause),
    ).toEqual({ state: "waiting" });
    // It says it was called off, and that it can't be sent again.
    expect(await get(id)).toMatchObject({
      calledOff: true,
      canStop: false,
      rest: 0,
      price: { started: false },
    });
    now = plusDays(now, 2);
    expect(await refusal(run("notice.again", { id }, staff()))).toMatchObject({
      details: { rule: "called_off" },
    });
  });

  it("turns down an email still waiting for approval when the price is called off", async () => {
    const plan = await newPlan(64);
    const priya = await member();
    await join(priya, plan);
    gw.nextEmail = "pending";
    const { id } = await send(riseOf(plan, 6800, "2027-03-10"));
    await minutes();
    const set = newId("changeSet");
    await rawSql.run(
      "INSERT INTO core_change_set (id, user_id, actor, origin, created_at, updated_at) VALUES (?, ?, 'human', '{}', ?, ?)",
      set,
      admin.id,
      now,
      now,
    );
    await rawSql.run(
      `INSERT INTO core_pending_action (id, change_set_id, operation, risk, input, reason, actor,
        user_id, origin, preview, simulated, status, created_at, expires_at)
       VALUES ('pac_mail', ?, 'outbound', 'outbound', '{}', '', 'human', ?, '{}', '[]', '{}', 'pending', ?, ?)`,
      set,
      admin.id,
      now,
      plusDays(now, 30),
    );
    expect(await run("notice.stop", { id, reason: "Not this year" }, staff())).toEqual({ told: 0 });
    expect(
      await rawSql.first("SELECT status FROM core_pending_action WHERE id = 'pac_mail'"),
    ).toEqual({ status: "rejected" });
    now = plusDays(now, 1);
    await minutes(3);
    expect(mails(priya)).toEqual([]);
  });

  it("doesn't count an alert alone, until they open it", async () => {
    const plan = await newPlan(64);
    const priya = await member();
    const schedule = await join(priya, plan);
    await bounced(priya);
    const { id } = await send(riseOf(plan, 6800, "2027-03-10"));
    // The alert reached their phone; the email didn't go.
    await rawSql.run("UPDATE core_notice_person SET app_state = 'sent' WHERE notice_id = ?", id);
    await minutes(3);
    expect(await rowOf(id, priya)).toMatchObject({ state: "not_told", reason: "alert_only" });
    expect(await sub(schedule.id)).toMatchObject({ moves_at: null });

    // They open it ten days later: what they read has the whole notice from then.
    now = plusDays(START, 10);
    const read = await reads(priya, id);
    expect(read?.price?.lines.at(-1)).toBe("You can leave before Fri 26 Feb with no fee.");
    await run("me.notices.open", { id }, as(priya));
    await minutes(1);
    expect(await rowOf(id, priya)).toMatchObject({ state: "told", reason: null });
    expect((await sub(schedule.id))?.moves_at).toBe(read?.price?.on);
    expect((read?.price?.on ?? "") >= "2027-03-13").toBe(true);
  });

  it("says another day when their payments have moved since", async () => {
    const plan = await newPlan(64);
    const priya = await member();
    const schedule = await join(priya, plan);
    await bounced(priya);
    const { id } = await send(riseOf(plan, 6800, "2027-04-10"));
    await rawSql.run("UPDATE core_notice_person SET app_state = 'sent' WHERE notice_id = ?", id);
    await minutes(3);
    const before = (await rowOf(id, priya))?.price?.on ?? "";
    // A free week, every 2 weeks: no payment is on the day first worked out.
    const next = plusDays(schedule.sub.currentPeriodEnd as string, 7);
    schedule.sub = { ...schedule.sub, currentPeriodEnd: next };
    await schedule.deliver("updated");
    await run("me.notices.open", { id }, as(priya));
    await minutes(1);
    const moves = (await sub(schedule.id))?.moves_at ?? "";
    expect(moves).not.toBe(before);
    expect((Date.parse(moves) - Date.parse(next)) % (14 * DAY)).toBe(0);
    expect((await rowOf(id, priya))?.price?.on).toBe(moves);
  });

  /** A price only an alert told them of, so opening it is how they are told. */
  const alerted = async () => {
    const plan = await newPlan(64);
    const priya = await member();
    const schedule = await join(priya, plan);
    await bounced(priya);
    const { id } = await send(riseOf(plan, 6800, "2027-03-10"));
    await rawSql.run("UPDATE core_notice_person SET app_state = 'sent' WHERE notice_id = ?", id);
    await minutes(3);
    return { id, priya, schedule };
  };

  /** `db`, with `meanwhile` committed just before the first thing it writes. */
  const racing = (meanwhile: () => Promise<unknown>) => {
    let first = true;
    return {
      ...db,
      batch: async (statements: Parameters<typeof db.batch>[0]) => {
        if (first) {
          first = false;
          await meanwhile();
        }
        return db.batch(statements);
      },
    };
  };
  it("stays called off when they open it just as it is", async () => {
    const { id, priya, schedule } = await alerted();
    const buyer = as(priya);
    // It is called off after their app has read it, and before that is written down.
    const stop = () => run("notice.stop", { id, reason: "Not this year" }, staff());
    await run("me.notices.open", { id }, { ...buyer, db: racing(stop) });
    expect(await rowOf(id, priya)).toMatchObject({ state: "stopped" });
    await minutes(3);
    expect(await rowOf(id, priya)).toMatchObject({ state: "stopped" });
    expect(await sub(schedule.id)).toMatchObject({ moves_at: null, then_amount: null });
  });

  /** Somebody told by opening it, whose price the next minute writes; and the two ways to stop it. */
  const about = async (how: "stop" | "keepPrice") => {
    const { id, priya, schedule } = await alerted();
    await run("me.notices.open", { id }, as(priya));
    const row = (await rowOf(id, priya))?.id;
    const reason = "The wrong amount";
    return {
      callOff: (by = db) =>
        how === "stop"
          ? run("notice.stop", { id, reason }, { ...staff(), db: by })
          : run("notice.keepPrice", { id: row, reason }, { ...staff(), db: by }),
      // The step that writes prices, alone: what is raced is its own write.
      minute: (by = db) =>
        run(
          "notice.follow",
          {},
          {
            actor: "automation",
            user: SYSTEM_USER,
            origin: { surface: "system", automationId: "system.notices" },
            db: by,
            integrations: runtime,
            events,
            clock,
          },
        ),
      settled: async () => {
        const [person, plan] = [await rowOf(id, priya), await sub(schedule.id)];
        return { state: person?.state, moves_at: plan?.moves_at, then_amount: plan?.then_amount };
      },
    };
  };
  const OFF = { state: "stopped", moves_at: null, then_amount: null };

  it.each(["stop", "keepPrice"] as const)(
    "writes no price when it is called off as the price is being written (%s)",
    async (how) => {
      const { callOff, minute, settled } = await about(how);
      await minute(racing(callOff));
      expect(await settled()).toEqual(OFF);
      await minutes(3);
      expect(await settled()).toEqual(OFF);
    },
  );

  it.each(["stop", "keepPrice"] as const)(
    "takes back a price written as it is being called off (%s)",
    async (how) => {
      const { callOff, minute, settled } = await about(how);
      // They were told, so they hear that theirs stays.
      expect((await callOff(racing(minute))) as object).toEqual({
        told: how === "stop" ? 1 : true,
      });
      expect(await settled()).toEqual(OFF);
      await minutes(3);
      expect(await settled()).toEqual(OFF);
    },
  );

  it("leaves no price whichever of the two lands first", async () => {
    for (let i = 0; i < 4; i += 1) {
      const { callOff, minute, settled } = await about("stop");
      await Promise.all(i % 2 ? [callOff(), minute()] : [minute(), callOff()]);
      expect(await settled()).toEqual(OFF);
    }
  });

  it("sends nothing again once it is called off", async () => {
    const { id, priya } = await alerted();
    now = plusDays(START, 3);
    const stop = () => run("notice.stop", { id, reason: "Not this year" }, staff());
    expect(
      await refusal(run("notice.again", { id }, { ...staff(), db: racing(stop) })),
    ).toMatchObject({ details: { rule: "called_off" } });
    expect(await rowOf(id, priya)).toMatchObject({ state: "stopped" });
  });

  it("writes no price for somebody who opened it before it was called off", async () => {
    const { id, priya, schedule } = await alerted();
    await run("me.notices.open", { id }, as(priya));
    expect(await rowOf(id, priya)).toMatchObject({ state: "queued" });
    await rawSql.run("UPDATE core_notice SET stopped_at = ? WHERE id = ?", now, id);
    await minutes(2);
    expect(await rowOf(id, priya)).toMatchObject({ state: "stopped" });
    expect(await sub(schedule.id)).toMatchObject({ moves_at: null, then_amount: null });
  });

  it("tells somebody who had just opened it that their price stays", async () => {
    const { id, priya } = await alerted();
    await run("me.notices.open", { id }, as(priya));
    expect(await run("notice.stop", { id, reason: "Not this year" }, staff())).toEqual({ told: 1 });
  });

  it("shows an alerted price to nobody it isn't for any more", async () => {
    const plan = await newPlan(64);
    const priya = await member();
    await join(priya, plan);
    await bounced(priya);
    const { id } = await send(riseOf(plan, 6800, "2027-03-10"));
    await rawSql.run("UPDATE core_notice_person SET app_state = 'sent' WHERE notice_id = ?", id);
    await minutes(3);
    await run("notice.settings.update", { riseOn: false }, staff());
    expect(await reads(priya, id)).toBeUndefined();
    expect((await refusal(run("me.notices.open", { id }, as(priya)))).code).toBe("not_found");
  });

  it("says the day to leave by only while it is ahead", async () => {
    const plan = await newPlan(64);
    const priya = await member();
    await join(priya, plan);
    const { id } = await send(riseOf(plan, 6800, "2027-04-01"));
    await minutes();
    now = plusDays(START, 16);
    await run("notice.again", { id }, staff());
    await minutes();
    const [first, second] = mails(priya).map((m) => m.text);
    expect(first).toContain("You can leave before Tue 16 Feb with no fee.");
    expect(second).toContain("$68.00");
    expect(second).not.toContain("You can leave");
    expect((await reads(priya, id))?.price?.lines).toHaveLength(2);
  });

  it("keeps the day to leave by in a text, however long the names", () => {
    const facts = {
      plan: "Unlimited classes and open gym",
      from: 6400,
      to: 6800,
      currency: "AUD",
      every: { interval: "week" as const, count: 2 },
      on: "2027-03-15T00:00:00.000Z",
      leaveBefore: "2027-02-16",
    };
    const to = {
      firstName: "Priya",
      child: null,
      business: "Kestrel Lane Gym and Movement Centre of the Northern Beaches",
      zone: "UTC",
      startsOn: "2027-03-10",
      now: START,
      today: "2027-02-01",
    };
    const said = noticeSaid(
      { title: "Your price is changing", words: "Our costs have gone up. ".repeat(20) },
      facts,
      to,
    );
    const { text, segments } = noticeText(said, to);
    expect(segments).toBeLessThanOrEqual(2);
    expect(text).toContain("$68.00");
    expect(text).toContain("You can leave before Tue 16 Feb");
  });

  it("leaves out a plan a child pays for, and never writes to them", async () => {
    const plan = await newPlan(64);
    const ava = await member();
    await join(ava, plan);
    await born(ava.principal.personId, "2020-05-01");
    const rise = riseOf(plan, 6800, "2027-03-10");
    expect(await check(rise)).toMatchObject({
      count: 0,
      leftOut: [{ personId: ava.principal.personId, reason: "child" }],
    });
    const { id } = await send(rise);
    await minutes(3);
    expect(await rowOf(id, ava)).toMatchObject({ state: "left_out", reason: "child" });
    expect(mails(ava)).toEqual([]);
  });

  it("shows a child with no parent on file as not told", async () => {
    const priya = await member();
    const leo = await child("Leo");
    const about = only(priya.principal.personId, leo);
    expect(await check(draft(about))).toMatchObject({
      count: 1,
      leftOut: [{ personId: leo, reason: "no_parent" }],
    });
    const { id, count } = await send(draft(about));
    expect(count).toBe(1);
    await minutes();
    const { people, notTold } = await get(id);
    expect(notTold).toBe(1);
    expect(people.find((p) => p.personId === leo)).toMatchObject({
      state: "not_told",
      reason: "no_parent",
    });
    // Sending it again doesn't write to them either.
    now = plusDays(now, 2);
    expect(await get(id)).toMatchObject({ rest: 1 });
    expect(await run("notice.again", { id }, staff())).toEqual({ count: 1 });
    expect(await refusal(send(draft(only(leo))))).toMatchObject({ details: { rule: "nobody" } });
  });
});

describe("someone merged or erased", () => {
  it("keeps nobody's name with a notice, so erasing them leaves none", async () => {
    const name = unique("Whitlock");
    const { id: dana } = await run<{ id: string }>(
      "person.create",
      {
        givenName: "Dana",
        familyName: name,
        emails: [{ email: `${name.toLowerCase()}@buyers.example` }],
      },
      staff(),
    );
    const about = draft({ audience: { kind: "people", people: [dana] } });
    expect(await run("notice.check", about, staff())).toMatchObject({ label: `Dana ${name}` });
    const { id } = await send(about);
    expect(await get(id)).toMatchObject({ who: `Dana ${name}` });
    await minutes();
    await run("person.erase", { id: dana }, staff());
    expect(await get(id)).toMatchObject({ who: "1 person" });
    const kept = await rawSql.first<{ all: number; named: number }>(
      `SELECT count(*)::int AS "all",
          count(*) FILTER (WHERE diff::text LIKE '%' || CAST(? AS text) || '%')::int AS named
        FROM core_audit_changes WHERE object_type = 'notice' AND record_id = ?`,
      name,
      id,
    );
    expect(kept).toEqual({ all: 1, named: 0 });
  });

  it("tells the one who remains, when somebody picked for later is merged", async () => {
    const [priya, twin] = [await member(), await member()];
    const at = plusDays(now, 1);
    const { id } = await send(
      draft({
        audience: { kind: "people", people: [priya, twin].map((b) => b.principal.personId) },
        sendAt: at,
      }),
    );
    await rawSql.run("DELETE FROM core_customer WHERE id = ?", twin.principal.customerId);
    const other = await send(
      draft({ audience: { kind: "people", people: [twin.principal.personId] }, sendAt: at }),
    );
    await run(
      "person.merge",
      { survivorId: priya.principal.personId, mergedId: twin.principal.personId },
      staff(),
    );
    now = at;
    await minutes();
    for (const n of [id, other.id])
      expect((await get(n)).people.map((p) => p.personId)).toEqual([priya.principal.personId]);
    expect(mails(priya)).toHaveLength(2);
  });

  it("takes what they were told with them, or leaves nothing of it", async () => {
    const [priya, twin] = [await member(), await member()];
    const { id } = await send(
      draft({
        audience: { kind: "people", people: [priya, twin].map((b) => b.principal.personId) },
      }),
    );
    await minutes();
    await run("person.erase", { id: twin.principal.personId }, staff());
    const { people } = await get(id);
    expect(people.map((p) => p.personId)).toEqual([priya.principal.personId]);
    const kept = await rawSql.first<{ audience: string }>(
      "SELECT audience::text AS audience FROM core_notice WHERE id = ?",
      id,
    );
    expect(kept?.audience).not.toContain(twin.principal.personId);
  });
});

// Stage 162 (ADRs 2220 to 2224): pausing by the member, inside the rules they agreed to, and by staff
// past them, in the host, against a small provider that keeps a subscription's schedule
// (schedule-double.ts). The same over the real gatekeeper is in apps/runner/test/pausing.test.ts, and
// the rules alone, day by day, in pause-terms.test.ts.
//
// What is checked, by the write-up's "done when":
//   - 10 days at $2.50 a week shows $5.00 and takes $5.00
//   - a third pause in 12 months is refused when the limit is two, whoever asks and however
//   - three weeks move the contract's end by exactly three weeks
//   - back early is charged from that day, once, and the new payment is shown first
//   - the yearly count starts again on 1 January, or rolls, as the plan says
import { jsonColumn } from "@composable-os/db";
import { validateManifest } from "@composable-os/sdk";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  type ActingUser,
  memoryEventSink,
  newId,
  runOwingDue,
  runPauseReleases,
  runPlanPriceSweep,
  runWarningSweep,
  type SubscriptionPausing,
  sendSubscriptionMail,
} from "../src/index.ts";
import { rawSql } from "./database.ts";
import { extId, reconcile } from "./extension-helpers.ts";
import { context, createUser, db, unique } from "./helpers.ts";
import { type Buyer, CURRENCY, createBuyer, outside, refusal, run } from "./order-fixtures.ts";
import { paymentsDouble } from "./payments-double.ts";
import { planPricesFixture } from "./plan-prices-fixture.ts";
import { scheduleDouble } from "./schedule-double.ts";

const GYM = extId("pausing");
const PLAN = `${GYM}.plan`;
const RETURN = "https://gym.example.com/account";
const DAY = 86_400_000;
/** 8 PM on Tuesday 2 February in Sydney. */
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

const must = <T>(value: T | null | undefined): T => {
  if (value == null) throw new Error("nothing there");
  return value;
};

const staff = () => context(admin, { integrations: runtime, events, clock });
const as = (buyer: Buyer) => outside(buyer.principal, { integrations: runtime, events, clock });
const deps = () => ({ crm: db, integrations: runtime, events, clock });
const sweep = async () => {
  await runPauseReleases(db, { integrations: runtime, events, clock });
  await runPlanPriceSweep(db, { integrations: runtime, events, clock });
  await runWarningSweep(db, { integrations: runtime, events, clock });
};

const Schedule = scheduleDouble(payments, {
  get now() {
    return now;
  },
  set now(moment) {
    now = moment;
  },
});
type Provider = InstanceType<typeof Schedule>;

async function create(object: string, values: Record<string, unknown>): Promise<string> {
  return (
    (await run("record.create", { object: `${GYM}.${object}`, values }, staff())) as { id: string }
  ).id;
}

/** The starting settings: a week to eight, eight in a calendar year, free, added to a contract. */
const START = {
  pauseWho: "members",
  pauseUnit: "weeks",
  pauseMin: 1,
  pauseMax: 8,
  pauseMostIn: "year",
  pauseMost: 8,
  pauseFee: "free",
  pauseStarts: "any",
  pauseAdds: true,
};
interface Bought {
  plan: string;
  price: string;
}
/** A plan at $64 a week, with no contract, unless `price` says otherwise. */
async function newPlan(
  plan: Record<string, unknown> = {},
  price: Record<string, unknown> = {},
): Promise<Bought> {
  const id = await create("plan", {
    title: unique("Unlimited"),
    status: "on_sale",
    uses: 3,
    ...START,
    ...plan,
  });
  return {
    plan: id,
    price: await create("price", {
      title: "Weekly",
      plan: id,
      amount: 64,
      unit: "week",
      count: 1,
      shown: "shown",
      ...price,
    }),
  };
}
const MONTHLY = { amount: 59, unit: "month" };
const CONTRACT = { ...MONTHLY, lengthUnit: "months", length: 12, contract: true };

async function join(buyer: Buyer, bought: Bought) {
  const { subscriptionId: id } = await run<{ subscriptionId: string }>(
    "subscription.start",
    { plan: { object: PLAN, id: bought.plan }, priceId: bought.price, returnUrl: RETURN },
    as(buyer),
  );
  return { id, schedule: await new Schedule(id).paid() };
}

const read = async (buyer: Buyer | null, id: string, more = {}) =>
  (
    await run<{ items: SubscriptionPausing[] }>(
      "subscription.pausing",
      { ids: [id], ...more },
      buyer ? as(buyer) : staff(),
    )
  ).items[0] as SubscriptionPausing;
interface Paused {
  changeId: string;
  asked: string;
}
const pause = (buyer: Buyer | null, id: string, more: Record<string, unknown>) =>
  run<Paused>("subscription.pause", { id, ...more }, buyer ? as(buyer) : staff());
const back = (buyer: Buyer | null, id: string, more = {}) =>
  run<{ asked: string }>("subscription.unpause", { id, ...more }, buyer ? as(buyer) : staff());
const until = (buyer: Buyer | null, id: string, more: Record<string, unknown>) =>
  run<{ backOn: string }>("subscription.pauseUntil", { id, ...more }, buyer ? as(buyer) : staff());
const row = async (id: string) =>
  must(
    await rawSql.first<Record<string, unknown>>("SELECT * FROM core_subscription WHERE id = ?", id),
  );
const seenOf = (f: { backOn: string; fee: number; nextPayment: { amount: number } }) => ({
  backOn: f.backOn,
  fee: f.fee,
  nextPayment: f.nextPayment.amount,
});
/** Every amount taken for a pause outside the plan's own payments. */
const feeOrders = (id: string) =>
  rawSql.all<{ amount: number; state: string }>(
    `SELECT c.amount, o.state FROM core_pending_charge c JOIN core_order o ON o.id = c.order_id
     JOIN core_subscription_change p ON p.id = split_part(c.occasion, ':', 2)
     WHERE c.rule = 'pause' AND o.subscription_id IS NULL AND p.subscription_id = ? ORDER BY c.created_at`,
    id,
  );

/** Every day until `moment`, at the hour it is now: the provider's day, then the host's cron. */
async function live(schedule: Provider, moment: string) {
  while (now < moment) {
    const next = plusDays(now, 1);
    await schedule.runTo(next < moment ? next : moment);
    await sweep();
    await runOwingDue(deps());
    // The saved card is tried on the tick after the order is made.
    await sweep();
  }
  await schedule.runTo(moment);
}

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
  const m = planPricesFixture(GYM, { leaving: true, pausing: true });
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
  await rawSql.run(
    `INSERT INTO core_settings (key, value, updated_at) VALUES ('org_timezone', '"Australia/Sydney"', 'now') ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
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
afterAll(() => rawSql.run("DELETE FROM core_settings WHERE key = 'org_timezone'"));

beforeEach(async () => {
  events = memoryEventSink();
  now = JOINED;
  priya = await createBuyer(admin, unique("priya"));
});

describe("what a pause costs", () => {
  it("shows $5.00 for 10 days at $2.50 a week, and takes exactly that", async () => {
    const plan = await newPlan({ pauseFee: "week", pauseFeeAmount: 2.5 }, MONTHLY);
    const { id, schedule } = await join(priya, plan);
    now = plusDays(now, 6);
    const { chosen } = await read(priya, id, { backOn: "2027-02-18" });
    // The whole weeks it touches: two.
    expect(chosen).toMatchObject({ fee: 500, feeAt: [], refusals: [], backOn: "2027-02-18" });
    const before = schedule.taken.length;
    expect(
      await pause(priya, id, { backOn: "2027-02-18", seen: seenOf(must(chosen)) }),
    ).toMatchObject({
      asked: "sent",
    });
    await live(schedule, "2027-02-20T00:00:00.000Z");
    expect((await row(id)).state).toBe("active");
    // One payment, the day they are back, and it is the one they were shown.
    expect(schedule.taken.slice(before)).toEqual([must(chosen).nextPayment.amount]);
    expect(must(chosen).nextPayment.fee).toBe(500);
    expect(await feeOrders(id)).toEqual([]);
  });

  it("takes it at each usual date in a pause longer than one payment, on the card once", async () => {
    const { id, schedule } = await join(
      priya,
      await newPlan({ pauseFee: "week", pauseFeeAmount: 5 }),
    );
    now = plusDays(now, 2);
    // Thursday 4 February for three weeks: Tuesdays 9, 16 and 23 February are inside it.
    const { chosen } = await read(priya, id, { backOn: "2027-02-25" });
    expect(chosen).toMatchObject({ length: 3, fee: 1500 });
    expect(must(chosen).feeAt.map((f) => [f.at.slice(0, 10), f.amount])).toEqual([
      ["2027-02-09", 500],
      ["2027-02-16", 500],
      ["2027-02-23", 500],
    ]);
    expect(must(chosen).nextPayment.fee).toBe(0);
    const before = schedule.taken.length;
    const cards = gw.cardCharged.length;
    await pause(priya, id, { backOn: "2027-02-25" });
    await live(schedule, "2027-02-26T00:00:00.000Z");
    expect((await feeOrders(id)).map((o) => o.amount)).toEqual([500, 500, 500]);
    expect(gw.cardCharged.length - cards).toBe(3);
    expect(schedule.taken.slice(before)).toEqual([must(chosen).nextPayment.amount]);
  });

  it("isn't asked for again once staff take it off", async () => {
    const { id, schedule } = await join(
      priya,
      await newPlan({ pauseFee: "once", pauseFeeAmount: 25 }, MONTHLY),
    );
    now = plusDays(now, 6);
    await pause(priya, id, { backOn: "2027-02-22" });
    // The day before they are back it waits on their payment.
    await live(schedule, "2027-02-20T09:00:00.000Z");
    const charge = must(
      await rawSql.first<{ id: string }>(
        "SELECT id FROM core_pending_charge WHERE rule = 'pause' AND state = 'waiting' AND subscription_id = ?",
        id,
      ),
    );
    const before = schedule.taken.length;
    await run("charge.remove", { id: charge.id }, staff());
    await live(schedule, "2027-02-25T09:00:00.000Z");
    const [again] = schedule.taken.slice(before);
    expect(schedule.taken).toHaveLength(before + 1);
    expect(again).toBeLessThan(5900);
    expect(await feeOrders(id)).toEqual([]);
  });

  it("is a fee once, or half the price, as the plan says; a price's own is over the plan's", async () => {
    const once = await join(
      priya,
      await newPlan({ pauseFee: "once", pauseFeeAmount: 25 }, MONTHLY),
    );
    expect((await read(priya, once.id, { backOn: "2027-02-16" })).chosen?.fee).toBe(2500);
    const ava = await createBuyer(admin, unique("ava"));
    const half = await join(ava, await newPlan({ pauseFee: "share", pauseFeeShare: 50 }));
    expect((await read(ava, half.id, { backOn: "2027-02-16" })).chosen?.fee).toBe(6400);
    const leo = await createBuyer(admin, unique("leo"));
    const free = await join(
      leo,
      await newPlan(
        { pauseFee: "share", pauseFeeShare: 25 },
        { pauseRule: "own", pauseFeeAmount: 0, pauseMax: 3 },
      ),
    );
    const own = await read(leo, free.id);
    expect(own.terms).toMatchObject({ max: 3, fee: null });
    expect(own.lengths.map((l) => [l.count, l.fee])).toEqual([
      [1, 0],
      [2, 0],
      [3, 0],
    ]);
  });
});

describe("the contract", () => {
  it("ends exactly three weeks later after three weeks", async () => {
    const { id, schedule } = await join(priya, await newPlan({}, CONTRACT));
    const was = String((await row(id)).committed_until);
    expect(was.slice(0, 10)).toBe("2028-02-02");
    now = plusDays(now, 6);
    const { chosen } = await read(priya, id, { backOn: "2027-03-01" });
    expect(chosen?.contractEndsOn).toBe("2028-02-23");
    await pause(priya, id, { backOn: "2027-03-01" });
    await schedule.hear();
    expect(Date.parse(String((await row(id)).committed_until)) - Date.parse(was)).toBe(21 * DAY);
    await live(schedule, "2027-03-02T00:00:00.000Z");
    expect(Date.parse(String((await row(id)).committed_until)) - Date.parse(was)).toBe(21 * DAY);
  });

  it("counts the days it really took when they are back early, and none when the plan says so", async () => {
    const { id, schedule } = await join(priya, await newPlan({}, CONTRACT));
    const was = Date.parse(String((await row(id)).committed_until));
    now = plusDays(now, 6);
    await pause(priya, id, { backOn: "2027-03-08" });
    await live(schedule, plusDays(now, 5));
    await back(priya, id);
    await schedule.hear();
    expect(Date.parse(String((await row(id)).committed_until)) - was).toBe(5 * DAY);

    const ava = await createBuyer(admin, unique("ava"));
    const other = await join(ava, await newPlan({ pauseAdds: false }, CONTRACT));
    const end = (await row(other.id)).committed_until;
    const [length] = (await read(ava, other.id)).lengths;
    expect(length?.contractEndsOn).toBeNull();
    await pause(ava, other.id, { backOn: must(length).backOn });
    await other.schedule.hear();
    expect((await row(other.id)).committed_until).toEqual(end);
  });
});

describe("back early, and longer", () => {
  it("shows the new payment first, then charges from that day, once", async () => {
    const plan = await newPlan({ pauseFee: "week", pauseFeeAmount: 2.5 }, MONTHLY);
    const { id, schedule } = await join(priya, plan);
    now = plusDays(now, 6);
    await pause(priya, id, { backOn: "2027-03-08" });
    await live(schedule, plusDays(now, 9));
    const shown = must((await read(priya, id)).pause);
    // Nine days: two weeks of the fee, not the four it was going to be.
    expect(shown.endNow).toMatchObject({ fee: 500, nextPayment: { fee: 500 } });
    // Their account says the same of the day they planned: a month's four weeks and what was unused.
    const { next } = await run<{ next: { at: string; total: number }[] }>(
      "owing.get",
      {},
      as(priya),
    );
    const planned = must((await read(priya, id, {})).pause);
    expect(next).toMatchObject([{ at: "2027-03-07T13:00:00.000Z" }]);
    expect(planned.backOn).toBe("2027-03-08");
    expect(must(next[0]).total).toBe(must(planned.endNow).nextPayment.amount - 500 + 1000);
    const before = schedule.taken.length;
    expect(await back(priya, id, { seen: seenOf(must(shown.endNow)) })).toMatchObject({
      asked: "sent",
    });
    await schedule.hear();
    await sweep();
    await schedule.hear();
    expect(schedule.taken.slice(before)).toEqual([must(shown.endNow).nextPayment.amount]);
    expect((await row(id)).state).toBe("active");
    // Its next payment is a month from the day they came back, at the price alone.
    await schedule.renew();
    expect(schedule.taken.at(-1)).toBe(5900);
    expect(await feeOrders(id)).toEqual([]);
    expect(await refusal(back(priya, id))).toMatchObject({ code: "conflict" });
  });

  it("is refused when it isn't what they were shown", async () => {
    const { id, schedule } = await join(priya, await newPlan({}, MONTHLY));
    now = plusDays(now, 6);
    const [week] = (await read(priya, id)).lengths;
    const wrong = { ...seenOf(must(week)), nextPayment: must(week).nextPayment.amount - 900 };
    expect(
      await refusal(pause(priya, id, { backOn: must(week).backOn, seen: wrong })),
    ).toMatchObject({
      details: { rule: "figures_changed" },
    });
    await pause(priya, id, { backOn: must(week).backOn, seen: seenOf(must(week)) });
    await schedule.hear();
    expect(await refusal(back(priya, id, { seen: { fee: 0, nextPayment: 9900 } }))).toMatchObject({
      details: { rule: "figures_changed" },
    });
  });

  it("is made longer inside the limits, as one pause of the whole length", async () => {
    const { id, schedule } = await join(priya, await newPlan({ pauseMax: 4 }, CONTRACT));
    const was = Date.parse(String((await row(id)).committed_until));
    now = plusDays(now, 6);
    await pause(priya, id, { backOn: "2027-02-22" });
    await live(schedule, plusDays(now, 7));
    const { pause: running } = await read(priya, id);
    expect(running).toMatchObject({ state: "paused", backOn: "2027-02-22" });
    expect(must(running).longer.map((l) => [l.count, l.backOn])).toEqual([
      [3, "2027-03-01"],
      [4, "2027-03-08"],
    ]);
    expect(await refusal(until(priya, id, { backOn: "2027-03-15" }))).toMatchObject({
      message: "You can pause for 1 to 4 weeks at a time.",
      details: { rule: "pause_length" },
    });
    // Any other end says what it comes to, and the rule it breaks.
    expect(must(running).atEnd).toMatchObject({ backOn: "2027-02-22" });
    expect((await read(priya, id, { backOn: "2027-03-15" })).chosen).toMatchObject({
      backOn: "2027-03-15",
      refusals: [{ rule: "pause_length" }],
    });
    const longer = must(must(running).longer[1]);
    expect(await until(priya, id, { backOn: longer.backOn, seen: seenOf(longer) })).toMatchObject({
      backOn: "2027-03-08",
    });
    await live(schedule, "2027-03-07T00:00:00.000Z");
    expect((await row(id)).state).toBe("paused");
    await live(schedule, "2027-03-08T00:00:00.000Z");
    expect((await row(id)).state).toBe("active");
    expect(Date.parse(String((await row(id)).committed_until)) - was).toBe(28 * DAY);
    // Four weeks of the year's eight are used, once.
    expect((await read(priya, id)).left).toMatchObject({ length: 4 });
  });

  it("is taken back before it starts, and leaves nothing behind", async () => {
    const { id, schedule } = await join(
      priya,
      await newPlan({ pauseFee: "once", pauseFeeAmount: 25 }, CONTRACT),
    );
    const end = (await row(id)).committed_until;
    await pause(priya, id, { startsOn: "2027-02-20", backOn: "2027-03-06" });
    expect((await read(priya, id)).pause).toMatchObject({
      state: "planned",
      startsOn: "2027-02-20",
      backOn: "2027-03-06",
    });
    await back(priya, id);
    await live(schedule, "2027-03-04T00:00:00.000Z");
    expect((await read(priya, id)).pause).toBeNull();
    expect((await row(id)).committed_until).toEqual(end);
    expect(schedule.taken).toEqual([5900, 5900]);
    expect((await read(priya, id)).left).toMatchObject({ length: 8 });
  });
});

describe("the limits", () => {
  it("refuses a third pause in 12 months when the limit is two, by every route", async () => {
    const plan = await newPlan({ pauseMostIn: "rolling", pauseMost: null, pauseTimes: 2 }, MONTHLY);
    const special = await create("reason", { name: "Illness", longest: 3, unit: "months" });
    const { id, schedule } = await join(priya, plan);
    for (const backOn of ["2027-02-15", "2027-03-15"]) {
      now = plusDays(backOn === "2027-02-15" ? now : "2027-03-07T09:00:00.000Z", 6 - 6);
      await pause(priya, id, { startsOn: backOn.replace("15", "08"), backOn });
      await live(schedule, `${backOn}T09:00:00.000Z`);
    }
    now = plusDays(now, 20);
    const shown = await read(priya, id);
    expect(shown.can).toBe(false);
    const third = {
      message:
        "You can pause 2 times in any 12 months, and you have. You can pause again from Tue 8 Feb.",
      rule: "pause_times",
    };
    expect(shown.refusal).toMatchObject(third);
    expect(shown.left).toMatchObject({ times: 0 });
    const backOn = "2027-04-18";
    expect(await refusal(pause(priya, id, { backOn }))).toMatchObject({
      details: { rule: "pause_times", liftsOn: "2028-02-01" },
    });
    expect(
      await refusal(pause(priya, id, { startsOn: "2027-04-20", backOn: "2027-04-27" })),
    ).toMatchObject({ details: { rule: "pause_times" } });
    // Staff, too, unless they say they are going past it and why.
    expect(await refusal(pause(null, id, { backOn }))).toMatchObject({
      message:
        "They can pause 2 times in any 12 months, and they have. They can pause again from Tue 1 Feb.",
      details: { rule: "pause_times" },
    });
    expect(
      (await refusal(pause(null, id, { backOn, anyway: { rules: ["pause_times"] } }))).code,
    ).toBe("invalid_input");
    expect(
      await refusal(
        pause(null, id, { backOn, anyway: { rules: ["pause_length"], reason: "Kind" } }),
      ),
    ).toMatchObject({ details: { rule: "pause_times" } });
    // A member can't say so for themselves.
    expect(
      (
        await refusal(
          pause(priya, id, { backOn, anyway: { rules: ["pause_times"], reason: "Please" } }),
        )
      ).code,
    ).toBe("invalid_input");
    // A special reason is outside the limit.
    expect(await pause(null, id, { backOn, special })).toMatchObject({ asked: "sent" });
    await back(null, id);
    await schedule.hear();
    expect(
      await pause(null, id, {
        startsOn: "2027-05-10",
        backOn: "2027-05-17",
        anyway: { rules: ["pause_times"], reason: "Her mother is ill" },
      }),
    ).toMatchObject({ asked: "sent" });
    expect((await read(null, id)).pause?.pastRules).toEqual({
      rules: ["pause_times"],
      reason: "Her mother is ill",
    });
    expect((await read(priya, id)).pause?.pastRules).toBeNull();
  });

  it("starts the year's weeks again on 1 January, or counts the last 12 months", async () => {
    now = "2027-11-01T09:00:00.000Z";
    const year = await join(priya, await newPlan({}, MONTHLY));
    const ava = await createBuyer(admin, unique("ava"));
    const rolling = await join(ava, await newPlan({ pauseMostIn: "rolling" }, MONTHLY));
    for (const [who, { id, schedule }] of [
      [priya, year],
      [ava, rolling],
    ] as const) {
      now = "2027-11-02T09:00:00.000Z";
      // Seven of the eight weeks, up to 21 December.
      await pause(who, id, { backOn: "2027-12-21" });
      await live(schedule, "2027-12-22T09:00:00.000Z");
      // Two more before the year is out are one too many.
      expect(
        await refusal(pause(who, id, { startsOn: "2027-12-23", backOn: "2028-01-20" })),
      ).toMatchObject({
        message: expect.stringContaining("and you have 1 week left."),
        details: { rule: "pause_limit" },
      });
    }
    // From 1 January the calendar year has all eight; the rolling one still has one.
    now = "2028-01-03T09:00:00.000Z";
    expect((await read(priya, year.id)).lengths.at(-1)).toMatchObject({ count: 8 });
    expect((await read(ava, rolling.id)).lengths.map((l) => l.count)).toEqual([1]);
  });

  it("holds to steps, a shortest, notice and never a day gone by", async () => {
    const { id } = await join(
      priya,
      await newPlan({ pauseMin: 2, pauseStep: 2, pauseMax: 8, pauseNotice: 3 }),
    );
    const shown = await read(priya, id);
    expect(shown.soonest).toBe("2027-02-05");
    expect(shown.lengths.map((l) => l.count)).toEqual([2, 4, 6, 8]);
    const refused = async (days: Record<string, string>) =>
      (await refusal(pause(priya, id, days))) as {
        message: string;
        details: unknown;
      };
    expect(await refused({ startsOn: "2027-02-05", backOn: "2027-03-12" })).toMatchObject({
      message: "You can pause for 2 to 8 weeks at a time, in steps of 2 weeks.",
      details: { rule: "pause_length" },
    });
    expect(await refused({ backOn: "2027-02-16" })).toMatchObject({
      message: "Pausing takes 3 days' notice, so the soonest is Fri 5 Feb.",
      details: { rule: "pause_notice", liftsOn: "2027-02-05" },
    });
    expect(await refused({ startsOn: "2027-02-01", backOn: "2027-02-15" })).toMatchObject({
      message: "A pause starts today or later.",
      details: { rule: "pause_notice" },
    });
    // Staff's exact moments are no way for a member round it.
    expect(
      (await refusal(pause(priya, id, { from: "2027-02-03T00:00:00Z", backOn: "2027-02-17" })))
        .code,
    ).toBe("invalid_input");
  });

  it("waits for the first months, the contract's end, and what is owed", async () => {
    const first = await join(
      priya,
      await newPlan({ pauseFirstUnit: "months", pauseFirst: 3 }, MONTHLY),
    );
    now = plusDays(now, 1);
    const words = "You can pause from Sun 2 May, after your first 3 months.";
    // They may plan it now, and read why it isn't sooner.
    expect(await read(priya, first.id)).toMatchObject({ soonest: "2027-05-02", soonestWhy: words });
    expect(await refusal(pause(priya, first.id, { backOn: "2027-02-17" }))).toMatchObject({
      message: words,
      details: { rule: "pause_first", liftsOn: "2027-05-02" },
    });
    const ava = await createBuyer(admin, unique("ava"));
    const contract = await join(ava, await newPlan({ pauseFirstUnit: "contract" }, CONTRACT));
    expect(await read(ava, contract.id)).toMatchObject({
      soonest: "2028-02-03",
      soonestWhy: "You can pause from Thu 3 Feb, after your contract is over.",
    });

    const leo = await createBuyer(admin, unique("leo"));
    // An order he hasn't paid stops him; staff may let it go.
    await run(
      "charge.add",
      { personId: leo.principal.personId, amount: 6400, title: "Gloves" },
      staff(),
    );
    const { id, schedule } = await join(leo, await newPlan({}, MONTHLY));
    const orders = await read(leo, id);
    expect(orders.refusal).toMatchObject({
      rule: "pause_owes",
      message: "Pay $64.00 first.",
      owed: { amount: 6400, currency: CURRENCY },
    });
    expect(
      await pause(null, id, {
        startsOn: "2027-02-10",
        backOn: "2027-02-17",
        anyway: { rules: ["pause_owes"], reason: "Paying on Friday" },
      }),
    ).toMatchObject({ asked: "sent" });
    await back(null, id);
    await schedule.hear();
    // His second payment fails: the provider pauses nobody then, whoever asks.
    now = String(schedule.sub.currentPeriodEnd);
    schedule.sub = { ...schedule.sub, status: "past_due" };
    await schedule.deliver(
      "invoice_payment_failed",
      schedule.invoice(5900, "subscription_cycle", { status: "open", amountPaid: 0 }),
    );
    now = plusDays(now, 1);
    const owing = await read(leo, id);
    expect(owing.refusal).toMatchObject({
      rule: "pause_owes",
      message: "Pay $123.00 first.",
      owed: { amount: 12_300, currency: CURRENCY },
    });
    expect(await refusal(pause(leo, id, { backOn: "2027-03-12" }))).toMatchObject({
      details: { rule: "pause_owes", owed: { amount: 12_300 } },
    });
    expect(
      await refusal(
        pause(null, id, {
          backOn: "2027-03-12",
          anyway: { rules: ["pause_owes"], reason: "Paying on Friday" },
        }),
      ),
    ).toMatchObject({ details: { rule: "pause_owes" } });
  });

  it("is what they agreed to when they joined, not what the plan says since", async () => {
    const plan = await newPlan({}, MONTHLY);
    const { id } = await join(priya, plan);
    await run(
      "record.update",
      { object: PLAN, id: plan.plan, values: { pauseWho: "special", pauseMax: 1 } },
      staff(),
    );
    expect((await read(priya, id)).terms).toMatchObject({ who: "members", max: 8 });
    const ava = await createBuyer(admin, unique("ava"));
    const later = await join(ava, plan);
    expect((await read(ava, later.id)).terms).toMatchObject({ who: "special", max: 1 });
  });

  it("is nobody's on a price with none, and never another member's", async () => {
    const { id } = await join(priya, await newPlan({}, { pauseRule: "none" }));
    expect((await read(priya, id)).refusal).toMatchObject({
      rule: "no_pause",
      message: "Your plan doesn't include pausing.",
    });
    expect(await refusal(pause(priya, id, { backOn: "2027-02-16" }))).toMatchObject({
      details: { rule: "no_pause" },
    });
    const other = await createBuyer(admin, unique("other"));
    for (const call of [
      () => read(other, id),
      () => pause(other, id, { backOn: "2027-02-16" }),
      () => back(other, id),
      () => until(other, id, { backOn: "2027-02-16" }),
      () => run("subscription.pauseAsk", { id }, as(other)),
    ]) {
      expect((await refusal(call())).code).toBe("not_found");
    }
  });

  it("starts and ends on payment days when the plan says so, with nothing left unused", async () => {
    const { id, schedule } = await join(priya, await newPlan({ pauseStarts: "payment" }));
    const shown = await read(priya, id);
    expect(shown).toMatchObject({ soonest: "2027-02-09", startsOn: "2027-02-09" });
    expect(shown.lengths[1]).toMatchObject({
      count: 2,
      backOn: "2027-02-23",
      nextPayment: { amount: 6400 },
    });
    expect(
      await refusal(pause(priya, id, { startsOn: "2027-02-10", backOn: "2027-02-17" })),
    ).toMatchObject({
      message: "Pauses start and end on a payment day. The next one is Tue 16 Feb.",
      details: { rule: "pause_day" },
    });
    await pause(priya, id, { startsOn: "2027-02-09", backOn: "2027-02-23" });
    await live(schedule, "2027-02-24T00:00:00.000Z");
    expect(schedule.taken).toEqual([6400, 6400]);
  });
});

describe("asked for twice, or for no day there is", () => {
  it("takes the fee once when two calls come back at the same moment", async () => {
    const plan = await newPlan({ pauseFee: "week", pauseFeeAmount: 2.5 }, MONTHLY);
    const { id, schedule } = await join(priya, plan);
    now = plusDays(now, 6);
    await pause(priya, id, { backOn: "2027-03-08" });
    await live(schedule, plusDays(now, 9));
    const both = await Promise.allSettled([back(priya, id), back(priya, id), back(null, id)]);
    expect(both.some((b) => b.status === "fulfilled")).toBe(true);
    for (const b of both) {
      if (b.status === "rejected") expect(b.reason).toMatchObject({ code: "conflict" });
    }
    await Promise.all([schedule.hear(), sweep()]);
    await sweep();
    await schedule.hear();
    const charges = await rawSql.all<{ amount: number }>(
      `SELECT amount FROM core_pending_charge WHERE rule = 'pause' AND state != 'removed'
       AND person_id = ?`,
      priya.principal.personId,
    );
    expect(charges.map((c) => Number(c.amount))).toEqual([500]);
  });

  it("refuses a day that is years away or not a day, at once and by every route", async () => {
    const { id, schedule } = await join(priya, await newPlan({ pauseWho: "members" }, MONTHLY));
    const special = await create("reason", { name: "Injury", free: true });
    now = plusDays(now, 6);
    const far = { rule: "pause_length", max: 366 };
    const started = Date.now();
    const asks = [
      (days: Record<string, string>) => read(priya, id, days),
      (days: Record<string, string>) => pause(priya, id, days),
      (days: Record<string, string>) =>
        run("subscription.pauseAsk", { id, special, ...days }, as(priya)),
    ];
    for (const ask of asks) {
      expect(await refusal(ask({ backOn: "9999-12-31" }))).toMatchObject({ details: far });
      expect(await refusal(ask({ startsOn: "0101-01-01", backOn: "2027-03-01" }))).toMatchObject({
        details: far,
      });
      expect(await refusal(ask({ startsOn: "2031-01-01", backOn: "2031-01-15" }))).toMatchObject({
        code: "invalid_input",
        details: { field: "startsOn", rule: "day" },
      });
      expect(await refusal(ask({ backOn: "2027-02-31" }))).toMatchObject({
        code: "invalid_input",
        details: { field: "backOn", rule: "day" },
      });
    }
    const { askId } = await run<{ askId: string }>(
      "subscription.pauseAsk",
      { id, special },
      as(priya),
    );
    const answer = (days: Record<string, string>) =>
      run("subscription.pauseAnswer", { id: askId, allow: true, ...days }, staff());
    expect(await refusal(answer({ backOn: "9999-12-31" }))).toMatchObject({ details: far });
    expect(await refusal(answer({ startsOn: "2027-02-31" }))).toMatchObject({
      details: { rule: "day" },
    });
    await run("subscription.pauseAsk", { id, takeBack: true }, as(priya));
    await pause(priya, id, { backOn: "2027-02-22" });
    await schedule.hear();
    expect(await refusal(until(priya, id, { backOn: "9999-12-31" }))).toMatchObject({
      details: far,
    });
    expect(await refusal(read(priya, id, { backOn: "9999-12-31" }))).toMatchObject({
      details: far,
    });
    expect(Date.now() - started).toBeLessThan(10_000);
  });
});

describe("what the provider has not agreed to", () => {
  const change = async (id: string) =>
    must(
      await rawSql.first<Record<string, unknown>>(
        "SELECT * FROM core_subscription_change WHERE subscription_id = ? ORDER BY requested_at DESC LIMIT 1",
        id,
      ),
    );

  it("cancels nothing booked when it refuses, or until it has it", async () => {
    const { id, schedule } = await join(priya, await newPlan({}, MONTHLY));
    now = plusDays(now, 6);
    gw.nextChange = "refused";
    expect(await refusal(pause(priya, id, { backOn: "2027-02-22" }))).toMatchObject({
      details: { rule: "provider_refused" },
    });
    expect(await runPauseReleases(db, deps())).toEqual({ released: 0 });
    // Still to do, and never done: the pause is not there.
    expect(await change(id)).toMatchObject({ state: "lapsed" });
    expect((await change(id)).release_at).not.toBeNull();
    // One that waits for approval: nothing until its event shows it has started.
    now = plusDays(now, 0.01);
    gw.nextChange = "pending";
    await pause(priya, id, { backOn: "2027-02-22" });
    await sweep();
    expect((await change(id)).release_at).not.toBeNull();
    await schedule.hear();
    await sweep();
    expect(await change(id)).toMatchObject({ state: "applied", release_at: null });
  });

  it("writes a new end only once it is approved, and keeps the old one when it isn't", async () => {
    const { id, schedule } = await join(priya, await newPlan({}, CONTRACT));
    const was = Date.parse(String((await row(id)).committed_until));
    now = plusDays(now, 6);
    await pause(priya, id, { backOn: "2027-02-22" });
    await schedule.hear();
    await sweep();
    const decide = async (status: string) => {
      await rawSql.run(
        "UPDATE core_pending_action SET status = ? WHERE id = ?",
        status,
        (await change(id)).approval_id,
      );
      await sweep();
    };
    gw.nextChange = "pending";
    expect(await until(priya, id, { backOn: "2027-03-08" })).toMatchObject({ asked: "pending" });
    await decide("rejected");
    expect((await read(priya, id)).pause).toMatchObject({ backOn: "2027-02-22", asked: "refused" });
    gw.nextChange = "pending";
    await until(priya, id, { backOn: "2027-03-08" });
    // The queue keeps the real clock, this test its own.
    await rawSql.run(
      "UPDATE core_pending_action SET expires_at = ? WHERE id = ?",
      plusDays(now, 7),
      (await change(id)).approval_id,
    );
    await sweep();
    expect(Date.parse(String((await row(id)).committed_until)) - was).toBe(14 * DAY);
    await decide("applied");
    expect((await read(priya, id)).pause).toMatchObject({ backOn: "2027-03-08", asked: "sent" });
    expect(Date.parse(String((await row(id)).committed_until)) - was).toBe(28 * DAY);
    await schedule.hear();
    await live(schedule, "2027-03-08T00:00:00.000Z");
    expect((await row(id)).state).toBe("active");
  });
});

describe("a special reason while an ordinary pause runs", () => {
  it("has no end, costs nothing and counts for nothing, from staff's yes", async () => {
    const name = unique("Surgery");
    const special = await create("reason", { name, free: true });
    const { id, schedule } = await join(
      priya,
      await newPlan({ pauseFee: "week", pauseFeeAmount: 5 }, CONTRACT),
    );
    const was = Date.parse(String((await row(id)).committed_until));
    now = plusDays(now, 6);
    await pause(priya, id, { backOn: "2027-03-01" });
    await live(schedule, plusDays(now, 7));
    const { askId } = await run<{ askId: string }>(
      "subscription.pauseAsk",
      { id, special, why: "My shoulder" },
      as(priya),
    );
    // Staff read it by the reason's rules, months past the plan's longest, and what it costs.
    const shown = must((await read(null, id, { special, backOn: "2027-08-01" })).chosen);
    expect(shown).toMatchObject({ refusals: [], fee: 500 });
    expect(
      await run("subscription.pauseAnswer", { id: askId, allow: true, noEnd: true }, staff()),
    ).toMatchObject({ state: "agreed", backOn: null, asked: "sent" });
    expect((await read(priya, id)).pause).toMatchObject({ backOn: null, special: name });
    // How much later the contract ends is known when it is over.
    expect(Date.parse(String((await row(id)).committed_until)) - was).toBe(21 * DAY);
    for (let i = 0; i < 4; i++) {
      await schedule.runTo(plusDays(now, 20));
      await sweep();
      await schedule.hear();
    }
    await back(priya, id);
    await schedule.hear();
    expect((await row(id)).state).toBe("active");
    const later = Date.parse(String((await row(id)).committed_until)) - was;
    expect(Math.round(later / DAY)).toBe(87);
    const charges = await rawSql.all<{ amount: number }>(
      "SELECT amount FROM core_pending_charge WHERE rule = 'pause' AND state != 'removed' AND person_id = ?",
      priya.principal.personId,
    );
    // The first week, by the plan; none of the eleven after.
    expect(charges.map((c) => Number(c.amount))).toEqual([500]);
    expect((await read(priya, id)).left).toMatchObject({ length: 7 });
  });

  it("is free when staff say so in their answer", async () => {
    const { id, schedule } = await join(
      priya,
      await newPlan({ pauseWho: "ask", pauseFee: "week", pauseFeeAmount: 5 }, MONTHLY),
    );
    now = plusDays(now, 6);
    await pause(null, id, { backOn: "2027-02-22", reason: "Away" });
    await live(schedule, plusDays(now, 6));
    const { askId } = await run<{ askId: string }>(
      "subscription.pauseAsk",
      { id, backOn: "2027-03-08" },
      as(priya),
    );
    await run("subscription.pauseAnswer", { id: askId, allow: true, free: true }, staff());
    expect(must((await read(priya, id)).pause).atEnd).toMatchObject({
      backOn: "2027-03-08",
      fee: 500,
    });
  });
});

describe("what staff wrote, and what was sent", () => {
  it("is on the pause and never in the audit log", async () => {
    const said = unique("sprainedankle");
    const reasonName = unique("Kneeoperation");
    const special = await create("reason", { name: reasonName, free: true });
    const { id, schedule } = await join(priya, await newPlan({ pauseMax: 2 }, MONTHLY));
    now = plusDays(now, 6);
    await pause(priya, id, { backOn: "2027-02-22" });
    await schedule.hear();
    const anyway = { rules: ["pause_length"], reason: said };
    await until(null, id, { backOn: "2027-03-22", anyway });
    expect(must((await read(null, id)).pause).pastRules).toMatchObject({ reason: said });
    const { askId } = await run<{ askId: string }>(
      "subscription.pauseAsk",
      { id, special },
      as(priya),
    );
    await run(
      "subscription.pauseAnswer",
      { id: askId, allow: true, backOn: "2027-04-05", anyway: { ...anyway, reason: said } },
      staff(),
    );
    expect(must((await read(null, id)).pause).special).toBe(reasonName);
    const kept = await rawSql.all<{ operation: string }>(
      `SELECT operation FROM core_audit WHERE operation LIKE 'subscription.%'
       AND (core_audit::text LIKE ? OR core_audit::text LIKE ?)`,
      `%${said}%`,
      `%${reasonName}%`,
    );
    expect(kept).toEqual([]);
  });

  it("goes with whoever it was about: a proof somebody else sent", async () => {
    const special = await create("reason", { name: "Injury", free: true, proof: true });
    const { id } = await join(priya, await newPlan({}, MONTHLY));
    const holder = await createBuyer(admin, unique("holder"));
    await rawSql.run(
      "UPDATE core_subscription SET holder_person_id = ? WHERE id = ?",
      holder.principal.personId,
      id,
    );
    now = plusDays(now, 6);
    const file = await proof(priya);
    await run("subscription.pauseAsk", { id, special, proof: file }, as(priya));
    const files = () => rawSql.all("SELECT id FROM core_member_file WHERE id = ?", file);
    expect(await files()).toHaveLength(1);
    await run("person.erase", { id: holder.principal.personId }, staff());
    expect(await files()).toEqual([]);
    expect(
      await rawSql.all("SELECT id FROM core_subscription_pause_ask WHERE subscription_id = ?", id),
    ).toEqual([]);
  });
});

describe("leaving while paused", () => {
  it("takes the fee for the days they were paused, once, and closes what they had asked", async () => {
    const { id, schedule } = await join(
      priya,
      await newPlan({ pauseFee: "week", pauseFeeAmount: 5 }, MONTHLY),
    );
    now = plusDays(now, 6);
    await pause(priya, id, { backOn: "2027-03-22" });
    await live(schedule, plusDays(now, 8));
    const { items } = await run<{ items: { options: { how: string; total: number }[] }[] }>(
      "subscription.leaving",
      { ids: [id] },
      as(priya),
    );
    const shown = must(items[0]?.options[0]);
    const before = schedule.taken.length;
    await run("subscription.cancel", { id }, as(priya));
    for (let i = 0; i < 40; i++) {
      await schedule.runTo(plusDays(now, 1));
      await sweep();
      await runOwingDue(deps());
    }
    expect((await row(id)).state).toBe("ended");
    const paid = schedule.taken.slice(before).reduce((sum, n) => sum + n, 0);
    const orders = (await feeOrders(id)).reduce((sum, o) => sum + Number(o.amount), 0);
    // Eight days: two weeks of it, and all they paid is what the screen said.
    expect(paid + orders).toBe(shown.total);
    expect(orders).toBe(1000);
  });
});

describe("asking staff", () => {
  it("is for a special reason, with its proof, and staff's yes pauses it with no set end", async () => {
    const special = await create("reason", { name: "Injury", free: true, proof: true });
    const { id, schedule } = await join(
      priya,
      await newPlan({ pauseWho: "special", pauseFee: "week", pauseFeeAmount: 5 }, CONTRACT),
    );
    now = plusDays(now, 6);
    const shown = await read(priya, id);
    expect(shown).toMatchObject({ can: false, canAsk: true, refusal: { rule: "pause_special" } });
    expect(must(shown.refusal).message).toContain("injury");
    expect(shown.reasons).toContainEqual({
      id: special,
      name: "Injury",
      longest: null,
      free: true,
      proof: true,
    });
    const ask = (more: Record<string, unknown>) =>
      run<{ askId: string }>("subscription.pauseAsk", { id, ...more }, as(priya));
    expect(await refusal(ask({ special }))).toMatchObject({ details: { rule: "proof" } });
    const file = await proof(priya);
    const { askId } = await ask({ special, proof: file, why: "My knee" });
    expect(await refusal(ask({ special, proof: await proof(priya) }))).toMatchObject({
      details: { rule: "pause_asked" },
    });
    expect((await row(id)).state).toBe("active");
    const { items } = await run<{ items: Record<string, unknown>[] }>(
      "subscription.pauseAsks",
      {},
      staff(),
    );
    expect(items.find((a) => a.id === askId)).toMatchObject({
      subscriptionId: id,
      special: "Injury",
      why: "My knee",
      proof: file,
      longer: false,
    });
    expect(
      await run(
        "subscription.pauseAnswer",
        { id: askId, allow: true, noEnd: true, answer: "Get well soon." },
        staff(),
      ),
    ).toMatchObject({ state: "agreed", backOn: null, asked: "sent" });
    await schedule.hear();
    await sendSubscriptionMail({ db: db.query, integrations: runtime, clock });
    const mail = must(gw.emails.filter((m) => m.to.includes(priya.email)).at(-1));
    expect(JSON.stringify(mail)).toContain("Get well soon.");
    expect(JSON.stringify(mail)).not.toContain("knee");
    const running = must((await read(priya, id)).pause);
    expect(running).toMatchObject({ state: "paused", backOn: null, special: "Injury", longer: [] });
    // Staff agreed to it, so staff agree to more; coming back is theirs.
    expect(await refusal(until(priya, id, { backOn: "2027-06-01" }))).toMatchObject({
      details: { rule: "pause_special" },
    });
    // Ten months on it is still paused: the provider's own end was moved on before it came.
    const was = Date.parse(String((await row(id)).committed_until));
    for (let i = 0; i < 12; i++) {
      await schedule.runTo(plusDays(now, 35));
      await sweep();
      await schedule.hear();
    }
    expect((await row(id)).state).toBe("paused");
    await back(priya, id);
    await schedule.hear();
    expect((await row(id)).state).toBe("active");
    expect(Date.parse(String((await row(id)).committed_until)) - was).toBe(420 * DAY);
    expect(await feeOrders(id)).toEqual([]);
  });

  it("is every pause where the plan says staff agree, and no is an answer", async () => {
    const { id, schedule } = await join(priya, await newPlan({ pauseWho: "ask" }, MONTHLY));
    expect(await read(priya, id)).toMatchObject({
      can: false,
      canAsk: true,
      refusal: { rule: "pause_staff" },
    });
    expect(
      await refusal(
        run(
          "subscription.pauseAsk",
          { id, startsOn: "2027-02-03", backOn: "2027-05-20" },
          as(priya),
        ),
      ),
    ).toMatchObject({ details: { rule: "pause_length" } });
    const ask = () =>
      run<{ askId: string }>(
        "subscription.pauseAsk",
        { id, startsOn: "2027-02-03", backOn: "2027-02-17" },
        as(priya),
      );
    const { askId } = await ask();
    await run(
      "subscription.pauseAnswer",
      { id: askId, allow: false, answer: "Come and see us." },
      staff(),
    );
    expect(await read(priya, id)).toMatchObject({
      ask: null,
      pause: null,
      answered: { answer: "Come and see us." },
    });
    expect(
      await refusal(run("subscription.pauseAnswer", { id: askId, allow: true }, staff())),
    ).toMatchObject({ details: { rule: "answered" } });
    await ask();
    await run("subscription.pauseAsk", { id, takeBack: true }, as(priya));
    expect((await read(priya, id)).ask).toBeNull();
    const again = await ask();
    await run("subscription.pauseAnswer", { id: again.askId, allow: true }, staff());
    await live(schedule, "2027-02-05T00:00:00.000Z");
    expect(await read(priya, id)).toMatchObject({
      pause: { state: "paused", backOn: "2027-02-17" },
      answered: null,
    });
  });
});

// Stage 180 keeps payments stopped with the same pause: what is theirs of it ends when they said.
describe("while they are suspended", () => {
  const suspend = (more: Record<string, unknown> = {}) =>
    run<{ id: string }>(
      "warning.give",
      { personId: priya.principal.personId, does: "suspend", message: "Told.", ...more },
      staff(),
    );
  const over = (id: string) => run("warning.end", { id }, staff());
  const pauseRow = async (id: string) =>
    must(
      await rawSql.first<Record<string, unknown>>(
        "SELECT * FROM core_subscription_change WHERE subscription_id = ? ORDER BY requested_at DESC LIMIT 1",
        id,
      ),
    );

  it("costs, counts and moves the contract by the days they chose, however long it stands", async () => {
    const { id, schedule } = await join(
      priya,
      await newPlan({ pauseFee: "week", pauseFeeAmount: 5 }, CONTRACT),
    );
    const was = Date.parse(String((await row(id)).committed_until));
    now = plusDays(now, 6);
    await pause(priya, id, { backOn: "2027-02-22" });
    await schedule.hear();
    await sweep();
    const { id: warning } = await suspend({ until: "2027-03-15" });
    await live(schedule, "2027-02-27T09:00:00.000Z");
    expect((await row(id)).state).toBe("paused");
    // Nobody ends it, makes it longer or asks for more, and nothing offers to.
    expect((await read(priya, id)).pause).toMatchObject({
      suspended: true,
      backOn: null,
      canEnd: false,
      endNow: null,
      atEnd: null,
      longer: [],
    });
    for (const who of [priya, null]) {
      expect(await refusal(back(who, id))).toMatchObject({ details: { rule: "suspended" } });
      expect(await refusal(until(who, id, { backOn: "2027-03-20" }))).toMatchObject({
        details: { rule: "suspended" },
      });
    }
    const before = schedule.taken.length;
    now = plusDays(now, 1);
    await over(warning);
    await live(schedule, "2027-03-02T09:00:00.000Z");
    expect((await row(id)).state).toBe("active");
    // Two weeks of the three they were away: $10.00, once.
    expect(schedule.taken.slice(before)).toHaveLength(1);
    const fee = await rawSql.all<{ amount: number }>(
      "SELECT amount FROM core_pending_charge WHERE rule = 'pause' AND state <> 'removed' AND occasion LIKE ?",
      `pause:${(await pauseRow(id)).id}:%`,
    );
    expect(fee.map((f) => Number(f.amount))).toEqual([1000]);
    expect(Date.parse(String((await row(id)).committed_until)) - was).toBe(14 * DAY);
    expect((await read(priya, id)).left).toMatchObject({ length: 6 });
  });

  it("is no pause of theirs: free, counted for nothing, and they can't start one", async () => {
    const { id, schedule } = await join(
      priya,
      await newPlan({ pauseFee: "week", pauseFeeAmount: 5 }, CONTRACT),
    );
    const was = (await row(id)).committed_until;
    now = plusDays(now, 6);
    const { id: warning } = await suspend({ until: "2027-03-01" });
    for (const who of [priya, null]) {
      expect(await refusal(pause(who, id, { backOn: "2027-02-22" }))).toMatchObject({
        details: { rule: "suspended" },
      });
    }
    await live(schedule, "2027-02-20T09:00:00.000Z");
    expect(await read(priya, id)).toMatchObject({
      can: false,
      canAsk: false,
      pause: { suspended: true, backOn: null, canEnd: false },
    });
    await over(warning);
    await live(schedule, "2027-02-21T09:00:00.000Z");
    expect(await row(id)).toMatchObject({ state: "active", committed_until: was });
    expect((await read(priya, id)).left).toMatchObject({ length: 8 });
    expect(
      await rawSql.all(
        "SELECT id FROM core_pending_charge WHERE rule = 'pause' AND occasion LIKE ?",
        `pause:${(await pauseRow(id)).id}:%`,
      ),
    ).toEqual([]);
  });

  it("can't pause though their payments go on; nor can anyone who is leaving", async () => {
    await run("warning.settings.update", { payments: "go" }, context(admin));
    const { id } = await join(priya, await newPlan({}, MONTHLY));
    now = plusDays(now, 6);
    const { id: warning } = await suspend({ until: "2027-02-22", payments: "go" });
    expect(await refusal(pause(priya, id, { backOn: "2027-02-22" }))).toMatchObject({
      details: { rule: "suspended" },
    });
    await over(warning);
    // The provider's answer about their last day was lost: they are leaving all the same.
    await rawSql.run(
      `INSERT INTO core_subscription_leaving (id, subscription_id, person_id, state, how, asked_at,
        asked_by, ends_at, fee, created_at, updated_at)
       VALUES (?, ?, ?, 'leaving', 'notice', ?, 'staff', ?, 0, ?, ?)`,
      newId("subscriptionLeaving"),
      id,
      priya.principal.personId,
      now,
      plusDays(now, 30),
      now,
      now,
    );
    expect(await refusal(pause(priya, id, { backOn: "2027-02-22" }))).toMatchObject({
      details: { rule: "ending" },
    });
  });

  it("leaves an end the suspension asked for to it, and keeps what their own brings", async () => {
    gw.approvalsUntil = "2027-12-31T00:00:00.000Z";
    const { id, schedule } = await join(priya, await newPlan({}, CONTRACT));
    const was = Date.parse(String((await row(id)).committed_until));
    now = plusDays(now, 6);
    await pause(priya, id, { backOn: "2027-02-22" });
    await schedule.hear();
    const decide = async (status: string) =>
      rawSql.run(
        "UPDATE core_pending_action SET status = ? WHERE id = ?",
        status,
        (await pauseRow(id)).approval_id,
      );
    const asks = () => gw.changes.filter((c) => c.request.subscriptionId === id).length;
    // Longer, by them: approved while they are suspended for less, it is written with its contract.
    gw.nextChange = "pending";
    await until(priya, id, { backOn: "2027-03-08" });
    await decide("applied");
    const { id: short } = await suspend({ until: "2027-03-01" });
    await sweep();
    expect(await pauseRow(id)).toMatchObject({ suspended: false, move_outcome: "sent" });
    expect(Date.parse(String((await row(id)).committed_until)) - was).toBe(28 * DAY);
    await over(short);
    // Longer, by a suspension: turned down, it is not asked for again, and their end stands.
    gw.nextChange = "pending";
    await suspend({ until: "2027-04-05" });
    const before = asks();
    await decide("rejected");
    // The provider's answers keep the real clock, this test its own.
    await rawSql.run(
      "UPDATE core_subscription_change SET updated_at = ? WHERE subscription_id = ?",
      now,
      id,
    );
    await sweep();
    await sweep();
    expect(asks()).toBe(before);
    expect(await pauseRow(id)).toMatchObject({ suspended: false, move_outcome: "pending" });
    expect(Date.parse(String((await row(id)).committed_until)) - was).toBe(28 * DAY);
  });
});

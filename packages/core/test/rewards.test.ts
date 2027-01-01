// Bring a friend, milestones and perks (stage 189, ADRs 2490 to 2493), on a fixture gym against a small
// payment provider. Each "Done when" of the stage has its test here, named by its number. The clock is
// each test's own; nothing is charged and the email is a double.
import { jsonColumn } from "@composable-os/db";
import { validateManifest } from "@composable-os/sdk";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  type ActingUser,
  createInvoker,
  createRegistry,
  memoryEventSink,
  runNoticesDue,
  runPlanPriceSweep,
  runRewardsDue,
  sendRewardMail,
} from "../src/index.ts";
import { onTheDay } from "../src/rewards/milestones.ts";
import { loadRewards } from "../src/rewards/settings.ts";
import { connectMail, mailDouble } from "./agreement-mail-double.ts";
import { rawSql } from "./database.ts";
import { extId, reconcile } from "./extension-helpers.ts";
import { context, createUser, db, unique } from "./helpers.ts";
import {
  type Buyer,
  CURRENCY,
  createBuyer,
  orderRegistry,
  outside,
  refusal,
} from "./order-fixtures.ts";
import { paymentsDouble } from "./payments-double.ts";
import { racingDatabase } from "./racing-database.ts";
import { type Events, rewardsGym, Schedule, shoutOutsClub } from "./reward-fixtures.ts";

// biome-ignore lint/suspicious/noExplicitAny: each test reads the part of an answer it checks.
type Any = any;
const invoker = createInvoker(createRegistry([...orderRegistry.list()]));
const run = (name: string, input: unknown, ctx: Any): Promise<Any> =>
  invoker.invokeByName(name, input, ctx);

const GYM = extId("rewards");
const [PLAN, PASSTYPE] = [`${GYM}.plan`, `${GYM}.passtype`];
const CLUB = extId("rewardsclub");
const DAY = 86_400_000;
const START = "2027-02-02T09:00:00.000Z";
const clock = { now: START };
let events: Events = memoryEventSink();
const payments = paymentsDouble(() => events);
const mail = mailDouble(payments.runtime);
const integrations = { ...mail.runtime, appOrigin: async () => "https://gym.example.com" };
const plusDays = (iso: string, days: number) =>
  new Date(Date.parse(iso) + days * DAY).toISOString();
const forward = (days: number) => {
  clock.now = plusDays(clock.now, days);
};

let admin: ActingUser;
let plan: { plan: string; price: string };
let monthly: { plan: string; price: string };
let trialPlan: string;
let cheaper: { plan: string; price: string };
let dearer: { plan: string; price: string };
let passtype: string;

const at = () => ({ integrations, events, clock: () => new Date(clock.now) });
const staff = (name: string, input: unknown, user = admin) =>
  run(name, input, context(user, at() as Any));
const own = (who: Buyer, name: string, input: unknown = {}) =>
  run(name, input, outside(who.principal, at() as Any));
const visitor = (name: string, input: unknown) =>
  run(name, input, outside({ kind: "public" }, at() as Any));
const minute = () =>
  runRewardsDue(db, {
    integrations: integrations as Any,
    clock: () => new Date(clock.now),
    events,
  });
const post = () =>
  sendRewardMail({
    db: db.query,
    integrations: integrations as Any,
    clock: () => new Date(clock.now),
  });
const create = async (object: string, values: Record<string, unknown>) =>
  (await staff("record.create", { object: `${GYM}.${object}`, values })).id as string;
const me = (who: Buyer) => who.principal.personId;
const codeIn = (url: string) => new URL(url).pathname.split("/").at(-1) as string;
const mailsTo = (address: string) =>
  mail.delivered.filter((m) => m.to.includes(address)).map((m) => m.subject);

const FRIENDS = {
  on: true,
  member: { what: "off", amount: 3000 },
  friend: { what: "off", amount: 3000 },
  stay: { unit: "days", count: 14 },
  plans: null,
  most: null,
  joinWithin: 90,
};
const friendsAre = (change: Record<string, unknown> = {}) =>
  staff("reward.updateSettings", { friends: { ...FRIENDS, ...change } });

async function join(who: Buyer, bought = plan): Promise<Schedule> {
  const { subscriptionId } = await own(who, "subscription.start", {
    plan: { object: PLAN, id: bought.plan },
    priceId: bought.price,
    returnUrl: "https://gym.example.com/account",
  });
  return new Schedule(subscriptionId, payments, clock).paid();
}
/** A member, on a fortnightly plan of $62.00. */
async function member(bought = plan) {
  const who = await createBuyer(admin, "member");
  return { who, plan: await join(who, bought) };
}
const linkOf = async (who: Buyer) => codeIn((await own(who, "me.friends.link")).url);
/** Somebody opens a member's link and leaves their details; they may join with the address later. */
async function invited(code: string, firstName = "Tom") {
  const email = `${unique("tom").toLowerCase()}@friends.example`;
  await visitor("friend.join", { code, firstName, email });
  return email;
}
const invites = async (who: Buyer): Promise<Any[]> => (await own(who, "me.friends")).invites;
const rewards = async (who: Buyer): Promise<Any[]> => (await own(who, "me.rewards")).rewards;
const states = async (who: Buyer) => (await invites(who)).map((i) => i.state);

/** So many visits, the last one half an hour ago. */
async function visits(personId: string, n: number) {
  const main = (await rawSql.first<{ id: string }>("SELECT id FROM core_location WHERE main"))
    ?.id as string;
  for (let i = 0; i < n; i += 1) {
    const when = new Date(Date.parse(clock.now) - 30 * 60_000 - (n - 1 - i) * DAY).toISOString();
    await rawSql.run(
      "INSERT INTO core_visit (id, person_id, location_id, at, how, created_at) VALUES (?, ?, ?, ?, 'staff', ?)",
      unique("vis"),
      personId,
      main,
      when,
      when,
    );
  }
}
/** What a class's list says of them today (person.listMarks is tested with a real list in the runner). */
const today = async (personId: string) => {
  const from = new Date(Math.floor(Date.parse(clock.now) / DAY) * DAY).toISOString();
  return onTheDay(db.query, await loadRewards(db.query), [personId], {
    from,
    until: plusDays(from, 1),
  });
};
const saysYes = async (who: Buyer) => {
  const { id } = await staff("record.create", {
    object: `${CLUB}.profile`,
    values: { person: me(who) },
  });
  // Only the person can say it, from their own app.
  await rawSql.run(`UPDATE x_${CLUB}_profile SET in_shout_outs = true WHERE id = ?`, id);
};
const shoutOuts = async () => {
  const names: string[] = [];
  for (;;) {
    const { next } = await run(
      "reward.shoutOut",
      {},
      {
        ...context(admin, at() as Any),
        actor: "extension",
        extension: {
          id: CLUB,
          permissions: {
            read: [],
            write: [],
            operations: ["reward.shoutOut"],
            modules: ["ops"],
          },
          tool: { name: "post", permission: null, calledBy: { account: admin.id, actor: "human" } },
        },
      },
    );
    if (!next) return names;
    names.push(`${next.name} ${next.reached}`);
  }
};

const newPlan = async (title: string, amount: number, unit = "week", count = 2) => {
  const id = await create("plan", { title, status: "on_sale" });
  const price = await create("price", {
    title: `${amount}`,
    plan: id,
    amount,
    unit,
    count,
    lengthUnit: "none",
    shown: "shown",
  });
  return { plan: id, price };
};

beforeAll(async () => {
  admin = await createUser("admin");
  const when = new Date().toISOString();
  for (const m of [rewardsGym(GYM), shoutOutsClub(CLUB)]) {
    expect(validateManifest(m).issues).toEqual([]);
    await reconcile(m);
    await rawSql.run(
      "INSERT INTO core_extensions (id, source, status, version, commit_oid, manifest, user_id, installed_at, updated_at) VALUES (?, 'runtime', 'active', '1.0.0', 'c1', ?, ?, ?, ?)",
      m.id,
      jsonColumn(m),
      admin.id,
      when,
      when,
    );
  }
  await staff("order.settings.update", {
    currency: CURRENCY,
    returnOrigins: ["https://gym.example.com"],
  });
  await payments.connect(admin.id);
  await connectMail(admin);
  plan = await newPlan("Unlimited", 62);
  trialPlan = (await newPlan("Starter", 20)).plan;
  monthly = await newPlan("Monthly", 120, "month", 1);
  cheaper = await newPlan("Off-peak", 40);
  dearer = await newPlan("Everything", 90);
  passtype = await create("passtype", { title: "Free visit", price: 25, uses: 1 });
}, 60_000);

beforeEach(async () => {
  clock.now = START;
  events = memoryEventSink();
  mail.delivered.length = 0;
  await friendsAre();
  await staff("reward.updateSettings", {
    visit: { pass: null, every: "month", days: 14 },
    milestonesOn: false,
    perks: [],
  });
});

describe("bring a friend", () => {
  it("is off until it is set, and is only for members", async () => {
    await friendsAre({ on: false });
    const { who } = await member();
    expect(await own(who, "me.friends")).toMatchObject({ on: false, terms: null, url: null });
    expect(await refusal(own(who, "me.friends.link"))).toMatchObject({
      details: { rule: "friend_off" },
    });
    await friendsAre();
    const nobody = await createBuyer(admin, "nobody");
    expect((await own(nobody, "me.friends")).on).toBe(false);
    const page = await own(who, "me.friends");
    expect(page.terms.words).toBe("You both get $30.00 off your next payment.");
  });

  it("1: two members refer one friend: the earlier link wins and both are told", async () => {
    const [priya, sam] = [await member(), await member()];
    const email = await invited(await linkOf(priya.who));
    forward(1);
    await visitor("friend.join", { code: await linkOf(sam.who), firstName: "Tom", email });
    expect(await states(priya.who)).toEqual(["invited"]);
    expect(await states(sam.who)).toEqual(["second"]);
    await post();
    expect(mailsTo(sam.who.email)).toEqual(["Tom used another friend's link first"]);
    expect(mailsTo(email)).toContain("You used another friend's link first");
    const tom = await createBuyer(admin, "tom", email);
    await join(tom);
    await minute();
    expect(await states(priya.who)).toEqual(["joined"]);
    expect(await states(sam.who)).toEqual(["second"]);
    forward(14);
    await minute();
    expect(await rewards(priya.who)).toHaveLength(1);
    expect(await rewards(sam.who)).toHaveLength(0);
  });

  it("two links used in the same moment: one of them counts", async () => {
    const [a, b] = [await member(), await member()];
    const codes = [await linkOf(a.who), await linkOf(b.who)];
    const email = `${unique("tom").toLowerCase()}@friends.example`;
    await Promise.all(
      codes.map((code) => visitor("friend.join", { code, firstName: "Tom", email })),
    );
    const both = [...(await states(a.who)), ...(await states(b.who))].sort();
    expect(both).toEqual(["invited", "second"]);
  });

  it("2 and 6: given once, after the days are up, and not to one who left first", async () => {
    const { who, plan: mine } = await member();
    const code = await linkOf(who);
    const email = await invited(code);
    const tom = await createBuyer(admin, "tom", email);
    const his = await join(tom);
    await minute();
    const [waiting] = await invites(who);
    expect(waiting).toMatchObject({
      name: "Tom",
      state: "joined",
      reward: "$30.00 off your next payment",
    });
    expect(waiting.readyAt).toBe(plusDays(START, 14));
    forward(13);
    await minute();
    expect(await rewards(who)).toEqual([]);
    forward(1);
    await minute();
    expect(await states(who)).toEqual(["given"]);
    expect(await rewards(who)).toMatchObject([{ why: "friend", state: "waiting", friend: "Tom" }]);
    expect(await rewards(tom)).toMatchObject([{ why: "joined", state: "waiting" }]);
    await minute();
    // It comes off the next payment, once, and the payment after it is whole.
    expect((await mine.renew()).amountPaid).toBe(3200);
    expect(await rewards(who)).toMatchObject([{ state: "done" }]);
    expect((await mine.renew()).amountPaid).toBe(6200);
    const [order] = await rawSql.all<{ total: number; discount: number }>(
      "SELECT total, discount FROM core_order WHERE subscription_id = ? AND discount > 0",
      mine.id,
    );
    expect([Number(order?.total), Number(order?.discount)]).toEqual([3200, 3000]);
    // They leave and join again: nobody is given a second one.
    await his.end();
    await visitor("friend.join", { code, firstName: "Tom", email });
    await join(tom);
    for (let i = 0; i < 3; i += 1) {
      forward(10);
      await minute();
    }
    expect(await rewards(who)).toHaveLength(1);
    expect(await rewards(tom)).toHaveLength(1);

    const second = await invited(await linkOf(who), "Ana");
    const ana = await createBuyer(admin, "ana", second);
    const hers = await join(ana);
    await minute();
    forward(5);
    await hers.end();
    forward(1);
    await minute();
    forward(20);
    await minute();
    expect((await invites(who)).find((i) => i.name === "Ana").state).toBe("left");
    expect(await rewards(ana)).toEqual([]);
  });

  it("6: one who is paid back brings nothing", async () => {
    const { who } = await member();
    const tom = await createBuyer(admin, "tom", await invited(await linkOf(who)));
    const his = await join(tom);
    await minute();
    await rawSql.run(
      "UPDATE core_order SET refunded = paid, version = version + 1 WHERE subscription_id = ?",
      his.id,
    );
    forward(15);
    await minute();
    expect(await states(who)).toEqual(["left"]);
    expect(await rewards(who)).toEqual([]);
  });

  it("5: a member already, or one in the last two years, doesn't count", async () => {
    const { who } = await member();
    const code = await linkOf(who);
    const old = await member();
    forward(1);
    expect(await refusal(own(old.who, "me.friends.use", { code }))).toMatchObject({
      message: expect.stringMatching(/^It has to be before they join\./),
      details: { reason: "before" },
    });
    await visitor("friend.join", { code, firstName: "Given", email: old.who.email });
    // Staff see why. The member doesn't: a link must not tell who is a member here.
    expect((await staff("reward.list", { personId: me(who) })).friends).toMatchObject([
      { state: "not_new" },
    ]);
    expect(await states(who)).toEqual(["invited"]);
    await post();
    // What is true goes to the address, and the page said the same as to anybody.
    expect(mailsTo(old.who.email)).toHaveLength(1);
    await old.plan.end();
    forward(30);
    expect(await refusal(own(old.who, "me.friends.use", { code }))).toMatchObject({
      details: { reason: "not_new" },
    });
    expect(await refusal(own(who, "me.friends.use", { code }))).toMatchObject({
      details: { reason: "own" },
    });
  });

  it("one friend with two addresses counts for one link, and the other says so", async () => {
    const [a, b] = [await member(), await member()];
    const tom = await createBuyer(admin, "tom", await invited(await linkOf(a.who)));
    forward(1);
    const second = await invited(await linkOf(b.who));
    await staff("person.update", {
      id: me(tom),
      emails: [{ email: tom.email }, { email: second }],
    });
    await join(tom);
    // Whichever is looked at first: the later one, here.
    await rawSql.run(
      "UPDATE core_referral SET check_at = '2027-01-01T00:00:00.000Z' WHERE member_id = ?",
      me(b.who),
    );
    for (let i = 0; i < 3; i += 1) {
      expect((await minute()).failed).toBe(0);
      forward(1);
    }
    expect(await states(a.who)).toEqual(["joined"]);
    expect(await states(b.who)).toEqual(["second"]);
  });

  it("signed in and new: the link they use counts for the plan they join on", async () => {
    const { who } = await member();
    const tom = await createBuyer(admin, "tom");
    await own(tom, "me.friends.use", { code: await linkOf(who) });
    await join(tom);
    await minute();
    expect(await states(who)).toEqual(["joined"]);
  });

  it("counts only the plans that are chosen, and only within the days given", async () => {
    await friendsAre({ plans: [`${PLAN}:${trialPlan}`], joinWithin: 7 });
    const { who } = await member();
    const code = await linkOf(who);
    const tom = await createBuyer(admin, "tom", await invited(code));
    await join(tom);
    await minute();
    expect(await states(who)).toEqual(["invited"]);
    forward(9);
    await minute();
    expect(await states(who)).toEqual(["late"]);
  });

  it("waits for payments where the business says so, and gives at most so many a year", async () => {
    await friendsAre({
      stay: { unit: "payments", count: 2 },
      member: { what: "credit", amount: 5000 },
      friend: { what: "nothing" },
      most: 1,
    });
    const { who } = await member();
    const code = await linkOf(who);
    const [one, two] = [await invited(code, "Tom"), await invited(code, "Ana")];
    const tom = await join(await createBuyer(admin, "tom", one));
    const ana = await join(await createBuyer(admin, "ana", two));
    await minute();
    expect(await states(who)).toEqual(["joined", "joined"]);
    await tom.renew();
    clock.now = START;
    await ana.renew();
    forward(1);
    await minute();
    const [given] = await rewards(who);
    expect(given).toMatchObject({ what: "credit", state: "done", words: "$50.00 credit" });
    expect(await rewards(who)).toHaveLength(1);
    expect((await invites(who)).filter((i) => i.capped)).toHaveLength(1);
    const credit = await own(who, "credit.mine");
    expect(JSON.stringify(credit)).toContain("5000");
  });

  it("3: four free weeks move the next payment by exactly four weeks, asked once", async () => {
    await friendsAre({
      member: { what: "free", count: 4, unit: "week" },
      friend: { what: "nothing" },
    });
    const { who, plan: mine } = await member();
    const due = mine.sub.currentPeriodEnd as string;
    const tom = await createBuyer(admin, "tom", await invited(await linkOf(who)));
    await join(tom);
    await minute();
    // Before their own next payment: the friend has stayed 13 days and a little.
    forward(13);
    await friendsAre({ on: false });
    await rawSql.run(
      "UPDATE core_referral SET terms = jsonb_set(terms, '{stay,count}', '13'), check_at = ? WHERE member_id = ?",
      clock.now,
      me(who),
    );
    await minute();
    await minute();
    const { to, asked, request } = await mine.moved();
    expect(asked).toBe(1);
    expect(Date.parse(to) - Date.parse(due)).toBe(28 * DAY);
    expect(request).toMatchObject({ amount: 6200, interval: "week", intervalCount: 2 });
    await minute();
    expect(await rewards(who)).toMatchObject([
      { what: "free", state: "done", words: "4 free weeks" },
    ]);
    // What was asked is not asked again.
    forward(1);
    await minute();
    expect((await mine.moved()).asked).toBe(1);
  });

  it("turns money off into credit when no payment is coming, and never charges below nothing", async () => {
    await friendsAre({ member: { what: "off", amount: 10_000 }, friend: { what: "nothing" } });
    const { who, plan: mine } = await member();
    const tom = await createBuyer(admin, "tom", await invited(await linkOf(who)));
    await join(tom);
    await minute();
    forward(14);
    await minute();
    expect((await mine.renew()).amountPaid).toBe(0);
    await minute();
    expect((await mine.renew()).amountPaid).toBe(2400);
    expect(await rewards(who)).toMatchObject([{ state: "done" }]);

    const other = await member();
    const ana = await createBuyer(admin, "ana", await invited(await linkOf(other.who), "Ana"));
    await join(ana);
    await minute();
    await other.plan.end();
    forward(14);
    await minute();
    expect(await rewards(other.who)).toMatchObject([{ what: "off", state: "done" }]);
    expect(JSON.stringify(await own(other.who, "credit.mine"))).toContain("10000");
  });

  it("is taken back by staff with a reason until it is on a payment", async () => {
    const { who, plan: mine } = await member();
    const tom = await createBuyer(admin, "tom", await invited(await linkOf(who)));
    const his = await join(tom);
    await minute();
    forward(14);
    await minute();
    const list = await staff("reward.list", { personId: me(who) });
    expect(list.friends[0]).toMatchObject({ name: "Tom", personId: me(tom) });
    expect((await staff("reward.list", { personId: me(tom) })).broughtBy.id).toBe(me(who));
    const [reward] = list.rewards;
    expect(reward.mayTakeBack).toBe(true);
    await staff("reward.takeBack", { id: reward.id, why: "The same household" });
    expect((await mine.renew()).amountPaid).toBe(6200);
    expect(await rewards(who)).toEqual([]);
    const [his1] = (await staff("reward.list", { personId: me(tom) })).rewards;
    clock.now = plusDays(START, 14);
    await his.renew();
    expect(await refusal(staff("reward.takeBack", { id: his1.id, why: "x" }))).toMatchObject({
      details: { reason: "used" },
    });
    const assistant = { ...context(admin, at() as Any), actor: "assistant" };
    expect((await refusal(run("reward.takeBack", { id: his1.id, why: "x" }, assistant))).code).toBe(
      "forbidden",
    );
  });
});

describe("free time and money off, when the payment provider doesn't have them", () => {
  /** A member somebody gave free time to, on the day they joined. */
  async function withFree(count: number, unit: string, bought = plan) {
    const { who, plan: mine } = await member(bought);
    const id = unique("rwd");
    await rawSql.run(
      "INSERT INTO core_reward (id, person_id, why, what, count, unit, state, created_at, updated_at) VALUES (?, ?, 'milestone', 'free', ?, ?, 'waiting', ?, ?)",
      id,
      me(who),
      count,
      unit,
      clock.now,
      clock.now,
    );
    return { who, mine, id };
  }
  const row = async (id: string) =>
    (await rawSql.first<Any>("SELECT * FROM core_reward WHERE id = ?", id)) as Any;
  const asksFor = (mine: Schedule) =>
    payments.gw.changes.filter(
      (c) =>
        c.request.subscriptionRef === mine.sub.ref &&
        c.request.reason === "Free time for bringing a friend",
    );
  const change = (mine: Schedule, to: { plan: string; price: string }) =>
    staff("subscription.change", {
      id: mine.id,
      planId: to.plan,
      priceId: to.price,
      reason: "They asked",
    });
  const hours = (n: number) => forward(n / 24);

  for (const [name, count, unit, bought] of [
    ["one free payment", 1, "payment", () => plan],
    ["a free week on a monthly plan", 1, "week", () => monthly],
  ] as const) {
    it(`refused until they paid again, ${name} is still to be given`, async () => {
      const { mine, id } = await withFree(count, unit, bought());
      payments.gw.nextChange = "refused";
      await minute();
      expect(asksFor(mine)).toHaveLength(1);
      await mine.renew();
      await minute();
      expect(await row(id)).toMatchObject({ state: "waiting", moved_to: null });
      hours(1);
      await minute();
      const end = mine.sub.currentPeriodEnd as string;
      expect(asksFor(mine)).toHaveLength(2);
      const { to } = await mine.moved();
      expect(Date.parse(to) - Date.parse(end)).toBe((unit === "week" ? 7 : 14) * DAY);
      await minute();
      expect((await row(id)).state).toBe("done");
    });
  }

  it("a lost answer: a renewal they paid for doesn't close it, and the provider's move does", async () => {
    const { mine, id } = await withFree(1, "payment");
    payments.gw.nextChange = "throw";
    await minute();
    await mine.renew();
    await minute();
    expect((await row(id)).state).toBe("waiting");

    const other = await withFree(1, "payment");
    payments.gw.nextChange = "throw";
    await minute();
    await other.mine.moved();
    await minute();
    expect((await row(other.id)).state).toBe("done");
  });

  it("asks for nothing more once a cheaper plan is asked for, so the old price never comes back", async () => {
    const { mine, id } = await withFree(4, "week");
    payments.gw.nextChange = "refused";
    await minute();
    await change(mine, cheaper);
    expect(await row(id)).toMatchObject({ state: "waiting", moved_to: null });
    // The provider holds the new price; ours is the old one until the period ends.
    mine.sub = { ...mine.sub, amount: 4000 };
    await mine.deliver("updated");
    for (let i = 0; i < 3; i += 1) {
      hours(1);
      await minute();
    }
    expect(asksFor(mine)).toHaveLength(1);
    await mine.renew();
    hours(1);
    await minute();
    expect(asksFor(mine).at(-1)?.request).toMatchObject({ amount: 4000 });
  });

  it("an approval still waiting is withdrawn when they upgrade, and when they pay again", async () => {
    payments.gw.approvalsUntil = plusDays(START, 60);
    const status = async (id: string) =>
      (await rawSql.first<Any>("SELECT status FROM core_pending_action WHERE id = ?", id))?.status;
    const { mine, id } = await withFree(4, "week");
    payments.gw.nextChange = "pending";
    await minute();
    const { approval_id: first } = await row(id);
    expect(await status(first)).toBe("pending");
    hours(2);
    await minute();
    expect(asksFor(mine)).toHaveLength(1);
    await change(mine, dearer);
    expect(await status(first)).toBe("rejected");
    expect(await row(id)).toMatchObject({ moved_to: null, approval_id: null });
    mine.sub = { ...mine.sub, amount: 9000 };
    await mine.deliver("updated", mine.invoice(2000, "subscription_update"));
    hours(1);
    payments.gw.nextChange = "pending";
    await minute();
    expect(asksFor(mine).at(-1)?.request).toMatchObject({ amount: 9000 });
    const { approval_id: second } = await row(id);
    expect(await status(second)).toBe("pending");
    await mine.renew();
    await minute();
    expect(await status(second)).toBe("rejected");
    expect((await row(id)).state).toBe("waiting");
    payments.gw.approvalsUntil = undefined;
  });

  it("a plan waits to change while the provider may have the free time, and staff to take it back", async () => {
    const { who, mine, id } = await withFree(4, "week");
    payments.gw.nextChange = "unknown";
    await minute();
    const mayTakeBack = async () =>
      (await staff("reward.list", { personId: me(who) })).rewards[0].mayTakeBack;
    expect(await mayTakeBack()).toBe(false);
    const takeBack = () => staff("reward.takeBack", { id, why: "x" });
    for (const asked of [() => change(mine, dearer), takeBack]) {
      expect((await refusal(asked())).details.rule).toBe("reward_busy");
    }
    hours(1);
    payments.gw.nextChange = "refused";
    await minute();
    expect(await mayTakeBack()).toBe(true);
    await staff("reward.takeBack", { id, why: "The same household" });
    expect((await row(id)).state).toBe("taken_back");
    hours(2);
    await minute();
    expect(asksFor(mine)).toHaveLength(2);
  });

  it("free time asked for between the read and the write of taking it back stays", async () => {
    const { mine, id } = await withFree(4, "week");
    payments.gw.nextChange = "refused";
    await minute();
    hours(1);
    const racing = racingDatabase(db, { beforeBatch: async () => void (await minute()) });
    const late = run(
      "reward.takeBack",
      { id, why: "x" },
      context(admin, { ...at(), db: racing.db } as Any),
    );
    expect((await refusal(late)).details.rule).toBe("reward_busy");
    await mine.moved();
    await minute();
    expect((await row(id)).state).toBe("done");
  });

  /** A minute of the host's cron: notices, the prices due to move, then rewards. */
  async function cron(n = 1) {
    for (let i = 0; i < n; i += 1) {
      const host = { integrations: integrations as Any, events, clock: () => new Date(clock.now) };
      await runNoticesDue({ crm: db, ...host });
      await runPlanPriceSweep(db, host);
      await minute();
      hours(1 / 60);
    }
  }
  /** Tells everyone on a new plan of $62.00 that it goes to $68.00 from 10 March. */
  async function rise(price: string) {
    await staff("notice.settings.update", { riseOn: true, noticeDays: 30, leaveDays: 14 });
    const { id } = await staff("notice.send", {
      what: "price",
      title: "Your price is changing",
      words: "Our costs have gone up this year.",
      startsOn: "2027-03-10",
      audience: null,
      sendAt: null,
      price: { price, location: null, to: 6800 },
      channels: ["email"],
    });
    return async () =>
      (await rawSql.first<Any>(
        "SELECT state, reason, facts FROM core_notice_person WHERE notice_id = ?",
        id,
      )) as Any;
  }
  const told = (person: Any) => jsonColumn(person.facts) as Any;
  const movesAt = async (mine: Schedule) =>
    (await rawSql.first<Any>("SELECT moves_at FROM core_subscription WHERE id = ?", mine.id))
      ?.moves_at;
  /** Every payment until the new price shows, at the price the provider was last asked for. */
  async function untilRaised(mine: Schedule) {
    const paid: { at: string; amount: number }[] = [];
    while (paid.length < 8 && paid.at(-1)?.amount !== 6800) {
      const asked = payments.gw.changes
        .filter((c) => c.request.subscriptionRef === mine.sub.ref)
        .at(-1)?.request.amount as number | undefined;
      mine.sub = { ...mine.sub, amount: asked ?? mine.sub.amount };
      const { amountPaid } = await mine.renew();
      paid.push({ at: clock.now, amount: amountPaid });
      await cron();
    }
    return paid;
  }

  it("told of a new price first: it starts on the day they were told, and the free week comes after", async () => {
    const bought = await newPlan("Rising", 62);
    const { mine, id } = await withFree(1, "week", bought);
    const person = await rise(bought.price);
    // The message is on its way, and no price is written yet: the day it names must stay a payment.
    await minute();
    expect(await row(id)).toMatchObject({ state: "waiting", moved_to: null });
    await cron(3);
    const { on, to } = told(await person());
    expect(await person()).toMatchObject({ state: "told", reason: null });
    expect(await movesAt(mine)).toBe(on);
    expect(asksFor(mine)).toHaveLength(0);
    const paid = await untilRaised(mine);
    expect(paid.at(-1)).toEqual({ at: on, amount: to });
    expect(paid.slice(0, -1).every((p) => p.amount === 6200)).toBe(true);
    // Then the free week, at the price they pay now.
    await cron(2);
    const end = mine.sub.currentPeriodEnd as string;
    expect(asksFor(mine).map((a) => a.request.amount)).toEqual([6800]);
    const { to: moved } = await mine.moved();
    await cron();
    expect(Date.parse(moved) - Date.parse(end)).toBe(7 * DAY);
    expect((await row(id)).state).toBe("done");
  });

  it("free time being added first: they are told after it, of a day they really pay on", async () => {
    const bought = await newPlan("Rising", 62);
    const { mine, id } = await withFree(1, "week", bought);
    payments.gw.nextChange = "unknown";
    await minute();
    const person = await rise(bought.price);
    await cron(2);
    expect(await person()).toMatchObject({ state: "waiting", reason: "changing" });
    await mine.moved();
    await cron();
    expect((await row(id)).state).toBe("done");
    expect(await movesAt(mine)).toBeNull();
    forward(1);
    await cron(3);
    expect(await person()).toMatchObject({ state: "told", reason: null });
    const { on, to } = told(await person());
    expect(await movesAt(mine)).toBe(on);
    const paid = await untilRaised(mine);
    // No part of a period is charged, and nothing at the new price before its day.
    expect(paid.at(-1)).toEqual({ at: on, amount: to });
    expect(paid.slice(0, -1).every((p) => p.amount === 6200)).toBe(true);
  });

  it("free time asked for as the message went: no price is written for a day they don't pay on", async () => {
    const bought = await newPlan("Rising", 62);
    const { mine, id } = await withFree(1, "week", bought);
    payments.gw.nextChange = "unknown";
    await minute();
    const free = await row(id);
    // As if the two had crossed: the message was made before the free time was asked for.
    await rawSql.run(
      "UPDATE core_reward SET moved_from = NULL, moved_to = NULL, asks = 0 WHERE id = ?",
      id,
    );
    const person = await rise(bought.price);
    await rawSql.run(
      "UPDATE core_reward SET moved_from = ?, moved_to = ?, asks = 1, asked_at = ? WHERE id = ?",
      free.moved_from,
      free.moved_to,
      clock.now,
      id,
    );
    await cron(3);
    expect((await person()).state).toBe("queued");
    expect(await movesAt(mine)).toBeNull();
    await mine.moved();
    await cron(3);
    expect((await row(id)).state).toBe("done");
    // Staff see it, and can send it again with the day it now is.
    expect(await person()).toMatchObject({ state: "not_told", reason: "changed_since" });
    expect(await movesAt(mine)).toBeNull();
  });

  /** Money off a member's next payment, not yet given to the provider. */
  async function withOff(amount = 3000) {
    const { who, plan: mine } = await member();
    const id = unique("rwd");
    await rawSql.run(
      "INSERT INTO core_reward (id, person_id, why, what, amount, currency, left_amount, state, created_at, updated_at) VALUES (?, ?, 'milestone', 'off', ?, ?, ?, 'waiting', ?, ?)",
      id,
      me(who),
      amount,
      CURRENCY,
      amount,
      clock.now,
      clock.now,
    );
    return { who, mine, id };
  }
  const offsOf = (id: string) =>
    rawSql.all<Any>(
      "SELECT * FROM core_payment_off WHERE reward_id = ? ORDER BY invoice_ref IS NULL",
      id,
    );
  const strand = (id: string, set: string) =>
    rawSql.run(`UPDATE core_subscription SET ${set}, version = version + 1 WHERE id = ?`, id);

  it("money off given between the read and the write of taking it back is kept whole", async () => {
    const { mine, id } = await withOff();
    payments.gw.nextCharge = "throw";
    await minute();
    // Not given, and the claim is over: it can be taken back, and is given in the same moment.
    await rawSql.run("UPDATE core_payment_off SET claimed_at = NULL WHERE reward_id = ?", id);
    const racing = racingDatabase(db, { beforeBatch: async () => void (await minute()) });
    const late = run(
      "reward.takeBack",
      { id, why: "x" },
      context(admin, { ...at(), db: racing.db } as Any),
    );
    expect((await refusal(late)).details.rule).toBe("reward_busy");
    expect(racing.fired).toBe(true);
    expect(await row(id)).toMatchObject({ state: "waiting" });
    expect(Number((await row(id)).left_amount)).toBe(0);
    expect(await offsOf(id)).toMatchObject([{ state: "waiting" }]);
    expect((await mine.renew()).amountPaid).toBe(3200);
    expect((await row(id)).state).toBe("done");
  });

  it("money off on an unpaid plan waits for an answer, and one on an invoice holds nobody up", async () => {
    // Twenty on invoices that were never paid, their plans over: as many as one run looks at.
    const holder = await createBuyer(admin, "stuck");
    for (let i = 0; i < 20; i += 1) {
      const stuck = unique("rwd");
      await rawSql.run(
        "INSERT INTO core_reward (id, person_id, why, what, amount, currency, left_amount, state, created_at, updated_at) VALUES (?, ?, 'milestone', 'off', 3000, ?, 0, 'waiting', ?, ?)",
        stuck,
        me(holder),
        CURRENCY,
        "2020-01-01T00:00:00.000Z",
        "2020-01-01T00:00:00.000Z",
      );
      await rawSql.run(
        "INSERT INTO core_payment_off (id, reward_id, subscription_id, amount, currency, title, state, claimed_at, provider_ref, invoice_ref, created_at) VALUES (?, ?, ?, 3000, ?, 'x', 'waiting', ?, 'fii_x', 'fin_x', ?)",
        unique("pof"),
        stuck,
        unique("sub"),
        CURRENCY,
        "2020-01-01T00:00:00.000Z",
        "2020-01-01T00:00:00.000Z",
      );
    }
    const { who, mine, id } = await withOff();
    payments.gw.nextCharge = "lost";
    await minute();
    await strand(mine.id, "state = 'unpaid'");
    forward(1);
    await minute();
    // The provider may take it off that plan's payment yet.
    expect(await offsOf(id)).toMatchObject([{ state: "waiting", provider_ref: null }]);
    expect(Number((await row(id)).left_amount)).toBe(0);
    await strand(mine.id, "state = 'ended', ended_at = current_period_end");
    await minute();
    expect((await offsOf(id))[0].state).toBe("removed");
    hours(1);
    await minute();
    expect(JSON.stringify(await own(who, "credit.mine"))).toContain("3000");
  });

  it("money off on a payment that wasn't made stays with it, and the next one has its own", async () => {
    const { mine, id } = await withOff(10_000);
    await minute();
    const [first] = await offsOf(id);
    const failed = mine.invoice(0, "subscription_cycle", {
      status: "open",
      amountDue: 0,
      charges: [{ ref: first.provider_ref, chargeId: first.id, amount: -6200 }],
    } as Any);
    // As owed.ts marks one that an open invoice carries.
    await rawSql.run(
      "UPDATE core_payment_off SET invoice_ref = ? WHERE id = ?",
      failed.ref,
      first.id,
    );
    await minute();
    expect(await offsOf(id)).toMatchObject([
      { state: "waiting", invoice_ref: failed.ref },
      { state: "waiting", invoice_ref: null, amount: expect.anything() },
    ]);
    expect((await refusal(staff("reward.takeBack", { id, why: "x" }))).details.reason).toBe("used");
    // Over, and staff have stopped asking for the payment: it goes back.
    await rawSql.run(
      "INSERT INTO core_owed_payment (id, provider, invoice_ref, subscription_id, amount, currency, title, owed_since, observed_at, settled_at, settled_how) VALUES (?, 'fake', ?, ?, 6200, ?, 'x', ?, ?, ?, 'written_off')",
      unique("owe"),
      failed.ref,
      mine.id,
      CURRENCY,
      clock.now,
      clock.now,
      clock.now,
    );
    await minute();
    expect((await offsOf(id))[0].state).toBe("waiting");
    await strand(mine.id, "state = 'ended', ended_at = current_period_end");
    forward(1);
    await minute();
    expect((await offsOf(id)).map((o) => o.state)).toEqual(["removed", "removed"]);
  });
});

describe("a visit to give away", () => {
  const typed = (more: Record<string, unknown> = {}) => ({
    firstName: "Tom",
    lastName: unique("Fixture"),
    email: `${unique("tom").toLowerCase()}@friends.example`,
    mobile: `+614${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`,
    birthDate: "1990-02-03",
    ...more,
  });
  const visitOn = (more = {}) =>
    staff("reward.updateSettings", {
      visit: { pass: `${PASSTYPE}:${passtype}`, every: "month", days: 14, ...more },
    });

  it("is one a month, for somebody new, once, and runs out", async () => {
    const { who } = await member();
    expect((await own(who, "me.friends")).visit).toBeNull();
    await visitOn();
    expect((await own(who, "me.friends")).visit).toMatchObject({ left: 1, url: null });
    const { url } = await own(who, "me.friends.visit");
    expect((await own(who, "me.friends.visit")).url).toBe(url);
    const code = codeIn(url);
    expect(await visitor("friend.page", { code })).toMatchObject({
      visit: { title: "Free visit", state: "open" },
      join: null,
    });
    const tom = typed();
    await visitor("friend.visit", { code, ...tom });
    await post();
    expect(mailsTo(tom.email)).toEqual([expect.stringMatching(/^Your free visit to /)]);
    expect((await visitor("friend.page", { code })).visit.state).toBe("used");
    expect(await refusal(visitor("friend.visit", { code, ...typed() }))).toMatchObject({
      details: { reason: "used" },
    });
    expect(await refusal(own(who, "me.friends.visit"))).toMatchObject({
      details: { rule: "free_visit" },
    });
    // They came through this member, if they join.
    expect(await states(who)).toEqual(["invited"]);
    forward(30);
    const next = codeIn((await own(who, "me.friends.visit")).url);
    expect(await refusal(visitor("friend.visit", { code: next, ...tom }))).toMatchObject({
      details: { reason: "first_visit" },
    });
    // The same mobile and name with another address is the same friend.
    expect(
      await refusal(
        visitor("friend.visit", { code: next, ...tom, email: "another@friends.example" }),
      ),
    ).toMatchObject({ details: { reason: "first_visit" } });
    expect(
      await refusal(visitor("friend.visit", { code: next, ...typed({ birthDate: "2017-05-01" }) })),
    ).toMatchObject({ details: { reason: "adult" } });
    forward(15);
    expect((await visitor("friend.page", { code: next })).visit.state).toBe("over");
    expect(await refusal(visitor("friend.visit", { code: next, ...typed() }))).toMatchObject({
      details: { reason: "over" },
    });
  });

  it("is given once however many take it at the same moment", async () => {
    await visitOn({ every: "once" });
    const { who } = await member();
    const code = codeIn((await own(who, "me.friends.visit")).url);
    const got = await Promise.allSettled(
      [typed(), typed()].map((t) => visitor("friend.visit", { code, ...t })),
    );
    expect(got.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  });
});

describe("milestones", () => {
  const marks = (more: Record<string, unknown>[] = []) =>
    staff("reward.updateSettings", {
      milestonesOn: true,
      milestones: [
        { id: "a", unit: "visits", at: 5, shoutOut: true, give: { what: "nothing" } },
        ...more,
      ],
    });

  it("4: one who said no is never named, and reads it in private", async () => {
    await marks();
    forward(1);
    const [yes, no] = [await createBuyer(admin, "yes"), await createBuyer(admin, "no")];
    await saysYes(yes);
    await visits(me(yes), 5);
    await visits(me(no), 5);
    await minute();
    await minute();
    const names = await shoutOuts();
    expect(names).toHaveLength(1);
    expect(names[0]).toMatch(/ 5$/);
    expect(await shoutOuts()).toEqual([]);
    for (const who of [yes, no]) {
      const { reached } = await own(who, "me.rewards");
      expect(reached).toMatchObject({ unit: "visits", reached: 5 });
    }
    const mine = (await own(no, "me.rewards")).reached;
    expect((await refusal(own(yes, "me.rewards.seen", { id: mine.id }))).code).toBe("not_found");
    await own(no, "me.rewards.seen", { id: mine.id });
    expect((await own(no, "me.rewards")).reached).toBeNull();
    await post();
    expect(mailsTo(no.email)).toEqual(["5 visits!"]);
    forward(3);
    await minute();
    const [row] = await rawSql.all<{ shout: string }>(
      "SELECT shout FROM core_milestone WHERE person_id = ?",
      me(no),
    );
    expect(row?.shout).toBe("let_go");
  });

  it("7: nobody under 18 is named, whatever was said for them", async () => {
    await marks();
    forward(1);
    const teen = await createBuyer(admin, "teen");
    // Old enough to sign for themselves here, and still not 18.
    await staff("ages.updateSettings", { signingAge: 16 });
    await staff("person.birthDate.set", { personId: me(teen), birthDate: "2010-01-01" });
    await saysYes(teen);
    await visits(me(teen), 5);
    await minute();
    expect(await shoutOuts()).toEqual([]);
    expect((await own(teen, "me.rewards")).reached).toMatchObject({ reached: 5 });
  });

  it("counts from the day it is turned on: visits brought in give nothing by themselves", async () => {
    const who = await createBuyer(admin, "old");
    await visits(me(who), 5);
    await marks();
    await minute();
    expect((await own(who, "me.rewards")).reached).toBeNull();
  });

  it("gives what it is set to give: a gift the desk hands over once", async () => {
    await marks([
      {
        id: "b",
        unit: "visits",
        at: 6,
        shoutOut: false,
        give: { what: "words", words: "A T-shirt" },
      },
    ]);
    forward(1);
    const who = await createBuyer(admin, "gift");
    await visits(me(who), 6);
    expect(await today(me(who))).toEqual([{ personId: me(who), visits: 6 }]);
    await minute();
    const list = await staff("reward.list", { personId: me(who) });
    const gift = list.rewards.find((r: Any) => r.what === "words");
    expect(gift).toMatchObject({ words: "A T-shirt", state: "waiting" });
    await staff("reward.handOver", { id: gift.id });
    expect((await refusal(staff("reward.handOver", { id: gift.id }))).details.reason).toBe("done");
  });

  it("tells the desk whose it is today, before they are in", async () => {
    await marks();
    const who = await createBuyer(admin, "today");
    forward(1);
    clock.now = "2027-02-10T02:00:00.000Z";
    await visits(me(who), 4);
    await rawSql.run(
      "UPDATE core_visit SET at = at - interval '2 days' WHERE person_id = ?",
      me(who),
    );
    expect(await today(me(who))).toEqual([{ personId: me(who), visits: 5 }]);
  });
});

describe("perks", () => {
  const perk = (id: string, more: Record<string, unknown> = {}) => ({
    id,
    name: "Corner Cafe",
    words: "10% off coffee",
    code: "KESTREL10",
    picture: null,
    plans: [],
    locations: [],
    months: 0,
    ...more,
  });
  it("8: a perk for a plan or time as a member is refused to anybody else, code included", async () => {
    await staff("reward.updateSettings", {
      perks: [
        perk("all"),
        perk("other", { plans: [`${PLAN}:${trialPlan}`] }),
        perk("long", { months: 6, code: null }),
      ],
    });
    const { who } = await member();
    const nobody = await createBuyer(admin, "nobody");
    const { items } = await own(who, "me.perks");
    expect(items.map((p: Any) => p.id)).toEqual(["all"]);
    expect(JSON.stringify(items)).not.toContain("KESTREL10");
    expect(await own(who, "me.perks.code", { id: "all" })).toEqual({ code: "KESTREL10" });
    for (const id of ["other", "long"]) {
      expect((await refusal(own(who, "me.perks.code", { id }))).code).toBe("not_found");
    }
    expect((await own(nobody, "me.perks")).items).toEqual([]);
    expect((await refusal(own(nobody, "me.perks.code", { id: "all" }))).code).toBe("not_found");
    forward(200);
    expect((await own(who, "me.perks")).items.map((p: Any) => p.id)).toEqual(["all", "long"]);
    const audits = await rawSql.all<{ result: string }>(
      "SELECT CAST(result AS text) AS result FROM core_audit WHERE operation = 'me.perks.code'",
    );
    expect(JSON.stringify(audits)).not.toContain("KESTREL10");
  });
});

describe("the settings, and a person who is merged or erased", () => {
  it("refuses a setting that can't work", async () => {
    const bad = async (input: Any) =>
      (await refusal(staff("reward.updateSettings", input))).details.rule;
    const nothing = { what: "nothing" };
    expect(await bad({ friends: { ...FRIENDS, member: nothing, friend: nothing } })).toBe(
      "reward_nothing",
    );
    expect(await bad({ visit: { pass: `${PLAN}:${plan.plan}`, every: "once", days: 5 } })).toBe(
      "reward_pass",
    );
    const user = await createUser("member");
    expect((await refusal(staff("reward.updateSettings", { milestonesOn: true }, user))).code).toBe(
      "forbidden",
    );
  });

  it("keeps one reward for a friend on file twice, and forgets one who is erased", async () => {
    const { who } = await member();
    const email = await invited(await linkOf(who));
    const tom = await createBuyer(admin, "tom", email);
    await join(tom);
    await minute();
    const twin = await staff("person.create", { givenName: "Tom" });
    await staff("person.merge", { survivorId: me(tom), mergedId: twin.id });
    forward(14);
    await minute();
    expect(await rewards(who)).toHaveLength(1);
    const { friends } = await staff("reward.list", { personId: me(who) });
    expect(friends).toHaveLength(1);
    await staff("person.erase", { id: me(tom) });
    const after = await staff("reward.list", { personId: me(who) });
    expect(after.friends).toMatchObject([{ name: "Someone", state: "given", personId: null }]);
    expect(after.rewards).toHaveLength(1);
    for (const table of ["core_reward", "core_reward_mail", "core_friend_link", "core_milestone"]) {
      const row = await rawSql.first<{ n: number }>(
        `SELECT count(*) AS n FROM ${table} WHERE person_id = ?`,
        me(tom),
      );
      expect(Number(row?.n)).toBe(0);
    }
    const typed = await rawSql.first<{ n: number }>(
      "SELECT count(*) AS n FROM core_referral WHERE email = ?",
      email,
    );
    expect(Number(typed?.n)).toBe(0);
  });
});

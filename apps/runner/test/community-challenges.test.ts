// Stage 184 (ADRs 2440 to 2442) on the shipped packs, in the real host and sandbox: Community holds
// the challenge and who is in it, Bookings the classes, and neither knows the other.
//   - a class ticked late counts at once, and unticked no longer; one class counts once, and in two
//     challenges; what someone did before they joined counts;
//   - whoever comes off the board is in no answer to anybody from then on; a child never was;
//   - one that costs something is held, paid for by card (the fake provider) and theirs once; called
//     off, or taken out, their money is owed back;
//   - a prize is given once, however many press; credit is on their account;
//   - body weight and body fat are refused by name, and by a test's name;
//   - whoever joins is put in its group and its chat, a child's parent for them, and out of both when
//     they leave.
import {
  type ActingUser,
  type CustomerPrincipal,
  type InvocationContext,
  type OutsideInvocationContext,
  refreshSchemaRegistry,
} from "@composable-os/core";
import { env } from "@composable-os/db/testing/env";
import { beforeAll, describe, expect, it } from "vitest";
import { integrationRuntime } from "../src/integrations/runtime.ts";
import Runner from "../src/runner.ts";
import { dispatch, runWorkflows, setPreset, withEvents } from "./automation-fixture.ts";
import { rawSql } from "./database.ts";
import { executionContext } from "./execution-context.ts";
import { createAdmin, db, newCustomer, refusal, run, unique } from "./helpers.ts";
import { drainJobs, waitDelivered } from "./jobs.ts";
import { hostWith } from "./pack-files.ts";

const integrations = integrationRuntime(env);
const runner = new Runner(executionContext(), env as unknown as Env);
const extensionHost = hostWith("bookings", "memberships", "programs", "community");
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** The day `days` from today, UTC: the time zone of this business. */
const day = (days: number) => new Date(Date.now() + days * DAY).toISOString().slice(0, 10);

let admin: ActingUser;
const staff = (): InvocationContext => ({
  actor: "human",
  user: admin,
  origin: { surface: "ui" },
  db,
  integrations,
  extensionHost,
});
const as = (principal: CustomerPrincipal): OutsideInvocationContext => ({
  principal,
  db,
  integrations,
  extensionHost,
});
type Who = InvocationContext | OutsideInvocationContext;
const tool = (name: string, input: object, ctx: Who = staff()) =>
  // biome-ignore lint/suspicious/noExplicitAny: each tool answers with its own shape.
  run<any>(`x.community.${name}`, input as Record<string, unknown>, ctx);
const create = async (object: string, values: Record<string, unknown>) =>
  (await run<{ id: string }>("record.create", { object, values }, staff())).id;
const get = async (object: string, id: string) =>
  (await run<{ values: Record<string, unknown> }>("record.get", { object, id }, staff())).values;

async function member(givenName: string, familyName: string, born?: string) {
  const { principal } = await newCustomer(staff(), givenName, { givenName });
  await run("person.update", { id: principal.personId, familyName }, staff());
  if (born) {
    await run("person.birthDate.set", { personId: principal.personId, birthDate: born }, staff());
  }
  return principal;
}
const save = async (values: object) =>
  (
    await tool("saveChallenge", {
      name: unique("Twenty classes "),
      from: day(-20),
      until: day(20),
      onHome: true,
      ...values,
    })
  ).id as string;
const join = (who: CustomerPrincipal, challengeId: string, more: object = {}) =>
  tool("joinChallenge", { challengeId, ...more }, as(who));
const page = (who: CustomerPrincipal, challengeId: string) =>
  tool("challenge", { challengeId }, as(who));
const value = async (who: CustomerPrincipal, challengeId: string) =>
  (await page(who, challengeId)).challenge.value;
const people = async (challengeId: string) =>
  (await tool("challengePeople", { challengeId })).people as {
    entryId: string;
    personId: string;
    value: number;
    made: boolean;
    prizeAt: string | null;
  }[];

let classType: string;
/** A class `daysAgo`, with these people booked; ticks them with `tick`. */
async function klass(daysAgo: number, who: CustomerPrincipal[], type = classType) {
  const starts = Date.now() + 26 * HOUR;
  const id = await create("bookings.class", {
    classType: type,
    startsAt: new Date(starts).toISOString(),
    endsAt: new Date(starts + HOUR).toISOString(),
    timezone: "UTC",
    places: 10,
  });
  const bookings = new Map<string, string>();
  for (const one of who) {
    bookings.set(
      one.personId as string,
      (
        await run<{ bookingId: string }>(
          "x.bookings.bookFor",
          { classId: id, personId: one.personId, paidAtDesk: true },
          staff(),
        )
      ).bookingId,
    );
  }
  await rawSql.run(
    "UPDATE x_bookings_class SET starts_at = ?, ends_at = ? WHERE id = ?",
    new Date(Date.now() - daysAgo * DAY).toISOString(),
    new Date(Date.now() - daysAgo * DAY + HOUR).toISOString(),
    id,
  );
  return {
    id,
    tick: (one: CustomerPrincipal, off = false) =>
      run(
        off ? "x.bookings.undoAttended" : "x.bookings.markAttended",
        { bookingId: bookings.get(one.personId as string) as string },
        staff(),
      ),
  };
}

async function onThePage(who: CustomerPrincipal, orderId: string) {
  const opened = await run<{ url: string }>("order.payInApp", { id: orderId }, as(who));
  const answer = await runner.gatekeeperFetch(
    "payments",
    new Request(opened.url, {
      method: "POST",
      body: new URLSearchParams({ outcome: "pay" }),
      redirect: "manual",
    }),
  );
  expect(answer.status).toBe(303);
}

beforeAll(async () => {
  admin = await createAdmin();
  await setPreset("balanced");
  await refreshSchemaRegistry(db.query);
  for (const id of ["bookings", "memberships", "programs", "community"]) {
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
  classType = await create("bookings.classtype", { name: "Reformer" });
}, 120_000);

describe("what counts", () => {
  it("is a class once it is ticked, once each, in every challenge it is for", async () => {
    const priya = await member("Priya", "Nair");
    const yoga = await create("bookings.classtype", { name: unique("Yoga ") });
    const any = await save({ target: 2 });
    const reformer = await save({ target: 2, classTypes: [classType] });
    const early = await klass(3, [priya]);
    const stretch = await klass(2, [priya], yoga);
    expect(await value(priya, any)).toBe(0);
    await early.tick(priya);
    // Before she joined: it counts then too.
    expect(await value(priya, any)).toBe(1);
    expect(await join(priya, any)).toEqual({ result: "joined" });
    expect(await join(priya, any)).toEqual({ result: "joined" });
    await join(priya, reformer);
    await stretch.tick(priya);
    expect(await page(priya, any)).toMatchObject({
      challenge: { state: "in", value: 2, made: true, people: 1, price: 0 },
      last: [{ title: expect.stringContaining("Yoga") }, { title: "Reformer" }],
    });
    expect((await page(priya, reformer)).classes).toEqual(["Reformer"]);
    expect(await value(priya, reformer)).toBe(1);
    // Ticked by mistake, a week later: it is gone from both the same minute.
    await early.tick(priya, true);
    expect(await value(priya, any)).toBe(1);
    expect(await value(priya, reformer)).toBe(0);
    // Put right by staff, with why.
    const [place] = await people(any);
    await tool("putCountRight", {
      entryId: place?.entryId,
      amount: 1,
      note: "Came to the open day",
    });
    expect(await value(priya, any)).toBe(2);
    const [log] = (await page(priya, any)).logs;
    expect(log).toMatchObject({ amount: 1, note: "Came to the open day", yours: false });
    await expect(tool("takeOffNumber", { logId: log.id }, as(priya))).rejects.toThrow("desk");
  }, 90_000);

  it("is a number people log, for a day of it up to today, theirs to delete", async () => {
    const tom = await member("Tom", "Ferreira");
    const row = await save({ counts: "log", unit: "km", target: 50, prize: "none" });
    await expect(tool("logNumber", { challengeId: row, amount: 5 }, as(tom))).rejects.toThrow(
      "Join it first",
    );
    await join(tom, row);
    const { id } = await tool("logNumber", { challengeId: row, amount: 5.5 }, as(tom));
    await tool("logNumber", { challengeId: row, amount: 3, date: day(-1) }, as(tom));
    for (const date of [day(1), day(-30)]) {
      await expect(
        tool("logNumber", { challengeId: row, amount: 1, date }, as(tom)),
      ).rejects.toThrow("Choose a day");
    }
    expect(await value(tom, row)).toBe(8.5);
    const mei = await member("Mei", "Zhou");
    await expect(tool("takeOffNumber", { logId: id }, as(mei))).rejects.toThrow();
    await tool("takeOffNumber", { logId: id }, as(tom));
    expect(await value(tom, row)).toBe(3);
    // Once someone is in, what counts stays.
    await expect(
      tool("saveChallenge", {
        challengeId: row,
        name: "Rowing",
        counts: "visits",
        from: day(-20),
        until: day(20),
      }),
    ).rejects.toThrow("what counts can't change");
    // Which classes count is part of it; its dates and words are not.
    const dates = { from: day(-20), until: day(20) };
    const some = await save({ classTypes: [classType] });
    await join(tom, some);
    for (const classTypes of [[], [await create("bookings.classtype", { name: "Mat" })]]) {
      await expect(
        tool("saveChallenge", { challengeId: some, name: "Mat only", classTypes, ...dates }),
      ).rejects.toThrow("what counts can't change");
    }
    await tool("saveChallenge", {
      challengeId: some,
      name: "Spring",
      classTypes: [classType],
      ...dates,
    });
    expect(await get("community.challenge", some)).toMatchObject({ name: "Spring" });
  }, 60_000);

  it("is never body weight or body fat", async () => {
    for (const name of ["Lose the most weight", "Body fat down", "6 week weight loss"]) {
      await expect(save({ name })).rejects.toThrow("body weight");
    }
    // A kind of class, not somebody's weight.
    await save({ name: "20 Bodyweight classes" });
    const test = await create("programs.test", {
      name: "Body fat %",
      measure: "score",
      better: "lower",
    });
    await expect(save({ name: "Summer", counts: "test", test })).rejects.toThrow("body weight");
  }, 60_000);

  it("needs its dates and what it counts before it goes on Home, and a draft is nobody's", async () => {
    const tom = await member("Tom", "Ferreira");
    await expect(save({ from: null })).rejects.toThrow("Choose the day it starts");
    await expect(save({ until: day(-40) })).rejects.toThrow("ends before it starts");
    await expect(save({ counts: "log" })).rejects.toThrow("Choose what they log");
    await expect(save({ prize: "credit" })).rejects.toThrow("how much credit");
    const draft = await save({ onHome: false });
    await expect(page(tom, draft)).rejects.toThrow();
    await expect(join(tom, draft)).rejects.toThrow();
    const late = await save({ joinUntil: day(-1) });
    expect(await join(tom, late)).toMatchObject({ result: "refused", reason: "closed" });
  }, 60_000);
});

describe("the board", () => {
  it("shows whoever said yes until they change their mind, and never a child", async () => {
    const [priya, tom, leo] = [
      await member("Priya", "Nair"),
      await member("Tom", "Ferreira"),
      await member("Leo", "Nair", `${new Date().getUTCFullYear() - 9}-01-02`),
    ];
    const board = await save({ target: 5 });
    const done = await klass(1, [priya, tom, leo]);
    for (const who of [priya, tom, leo]) {
      await done.tick(who);
      await join(who, board);
    }
    await tool("showMe", { onChallengeBoards: true }, as(priya));
    expect((await page(tom, board)).boardOf).toMatchObject({
      rows: [{ name: "Priya N", you: false, place: 1, value: 1 }],
      count: 1,
      you: false,
    });
    expect((await page(leo, board)).boardOf).toBeNull();
    await expect(tool("showMe", { onChallengeBoards: true }, as(leo))).rejects.toThrow();
    await tool("showMe", { onChallengeBoards: false }, as(priya));
    const tools: [string, object][] = [
      ["challenges", {}],
      ["challenge", { challengeId: board }],
      ["feed", {}],
      ["groups", {}],
    ];
    for (const [name, input] of tools) {
      expect(JSON.stringify(await tool(name, input, as(tom)).catch(() => ""))).not.toContain(
        "Priya",
      );
    }
    // Nobody's place in it is anybody else's to read, whichever way they ask.
    const mine = await run<{ items: unknown[] }>("my.list", { object: "community.entry" }, as(tom));
    expect(mine.items).toHaveLength(1);
    expect(await refusal(tool("challengePeople", { challengeId: board }, as(tom)))).toBeTruthy();
    // Left, she is off it though she says yes.
    await tool("showMe", { onChallengeBoards: true }, as(priya));
    await tool("leaveChallenge", { challengeId: board }, as(priya));
    expect((await page(tom, board)).boardOf.count).toBe(0);
  }, 90_000);
});

describe("who may join, and what it costs", () => {
  it("asks the ages and who it is for of whoever joins free, and staff may let them past", async () => {
    const leo = await member("Leo", "Nair", `${new Date().getUTCFullYear() - 9}-01-02`);
    const adults = await save({ agesFrom: 16 });
    expect(await join(leo, adults)).toMatchObject({ result: "refused", reason: "ages" });
    const tom = await member("Tom", "Ferreira");
    const members = await save({ whoCan: ["members"] });
    expect(await join(tom, members)).toMatchObject({ result: "refused", reason: "who_can" });
    const input = { challengeId: members, personId: tom.personId };
    expect(await refusal(tool("addToChallenge", input))).toMatchObject({
      details: { details: { rule: "who_can" } },
    });
    const { entryId } = await tool("addToChallenge", {
      ...input,
      anyway: { rules: ["who_can"], reason: "A friend of the coach" },
    });
    expect(await get("community.entry", entryId)).toMatchObject({
      state: "in",
      anywayRules: ["who_can"],
    });
  }, 60_000);

  it("is paid for by card in the app, theirs once, and owed back when it is called off", async () => {
    const mei = await member("Mei", "Zhou");
    const paid = await save({ price: null, otherPrice: 60 });
    const card = (await tool("challenges", {}, as(mei))).challenges.find(
      (one: { id: string }) => one.id === paid,
    );
    expect(card).toMatchObject({ price: 60, currency: "AUD", state: "open" });
    expect(await join(mei, paid)).toMatchObject({ result: "refused", reason: "pay" });
    expect(await join(mei, paid, { payNow: true, price: 40 })).toMatchObject({
      reason: "price_changed",
    });
    const first = await join(mei, paid, { payNow: true, price: 60 });
    expect(first).toMatchObject({ result: "pending", total: 6000 });
    // Asked again: the first is let go, and only one is ever paid for.
    const again = await join(mei, paid, { payNow: true, price: 60 });
    expect(again.orderId).not.toBe(first.orderId);
    expect((await page(mei, paid)).challenge.state).toBe("paying");
    // What earlier tests left to run is run first, so the wait below is for this payment alone.
    await drainJobs();
    await onThePage(mei, again.orderId);
    await waitDelivered(async () => expect((await page(mei, paid)).challenge.state).toBe("in"), {
      timeout: 15_000,
    });
    // On a plan, it is free: somebody with a pass pays the first price.
    const priya = await member("Priya", "Nair");
    const pass = await create("memberships.passtype", {
      title: unique("Twenty classes "),
      price: 50,
      uses: 20,
      validDays: 120,
      status: "on_sale",
    });
    await run(
      "x.memberships.givePass",
      { personId: priya.personId, passTypeId: pass, reason: "Integration test" },
      staff(),
    );
    expect(await join(priya, paid)).toEqual({ result: "joined" });
    // Left and back in: paid once.
    await tool("leaveChallenge", { challengeId: paid }, as(mei));
    expect(await join(mei, paid)).toEqual({ result: "joined" });
    // Over, they had what they paid for: it can't be called off, and nothing is owed back.
    const until = async (date: string) => {
      await rawSql.run("UPDATE x_community_challenge SET until = ? WHERE id = ?", date, paid);
    };
    await until(day(-1));
    await expect(tool("callOffChallenge", { challengeId: paid })).rejects.toThrow("It's over");
    expect((await people(paid)).length).toBe(2);
    await until(day(20));
    await tool("callOffChallenge", { challengeId: paid });
    const due = await rawSql.all<{ order_id: string }>(
      "SELECT order_id FROM core_sellable_refund_due WHERE order_id = ?",
      again.orderId,
    );
    expect(due).toHaveLength(1);
    await expect(page(mei, paid)).rejects.toThrow();
  }, 90_000);
});

describe("at the end", () => {
  it("gives credit once to whoever made it, and names only those who said yes", async () => {
    const [priya, tom] = [await member("Priya", "Nair"), await member("Tom", "Ferreira")];
    const id = await save({
      counts: "log",
      unit: "minutes",
      target: 10,
      prize: "credit",
      prizeCredit: 20,
      shoutOut: true,
    });
    for (const [who, amount] of [
      [priya, 12],
      [tom, 4],
    ] as const) {
      await join(who, id);
      await tool("logNumber", { challengeId: id, amount }, as(who));
    }
    // Credit is the presser's own to give: one who may not, gives none, and it isn't written down.
    const other = await createAdmin();
    await rawSql.run("UPDATE core_user SET role = 'member' WHERE id = ?", other.id);
    const all = await people(id);
    const refused = await tool("givePrizes", { challengeId: id, entryIds: [all[0]?.entryId] }, {
      ...staff(),
      user: { ...other, role: "member" },
    } as InvocationContext);
    expect(refused).toMatchObject({ given: 0, not: [{ why: expect.stringContaining("admin") }] });
    expect(all.map((one) => one.made)).toEqual([true, false]);
    const entryIds = all.map((one) => one.entryId);
    const [one, two] = await Promise.all([
      tool("givePrizes", { challengeId: id, entryIds }),
      tool("givePrizes", { challengeId: id, entryIds }),
    ]);
    expect(one.given + two.given).toBe(1);
    expect((await tool("givePrizes", { challengeId: id, entryIds })).given).toBe(0);
    const credit = await run<{ balance: number }>(
      "credit.get",
      { personId: priya.personId },
      staff(),
    );
    expect(credit.balance).toBe(2000);
    // Written down as not given, it can be given again; the credit is staff's own to take back.
    await tool("undoPrize", { entryId: entryIds[0] });
    expect((await people(id))[0]?.prizeAt).toBeNull();
    expect((await tool("givePrizes", { challengeId: id, entryIds })).given).toBe(1);
    await expect(tool("shoutOutChallenge", { challengeId: id })).rejects.toThrow("nobody");
    await tool("showMe", { inShoutOuts: true }, as(priya));
    await tool("showMe", { inShoutOuts: true }, as(tom));
    // Not posted after all: it isn't written down as posted, and can be pressed again.
    const failing = {
      ...staff(),
      extensionHost: hostWith("bookings", "memberships", "programs", "community"),
    };
    await rawSql.run("ALTER TABLE x_community_post RENAME TO x_community_post_away");
    await expect(tool("shoutOutChallenge", { challengeId: id }, failing)).rejects.toThrow();
    await rawSql.run("ALTER TABLE x_community_post_away RENAME TO x_community_post");
    expect((await tool("challengePeople", { challengeId: id })).shoutOut.postedAt).toBeNull();
    const { postId } = await tool("shoutOutChallenge", { challengeId: id });
    const { words } = await get("community.post", postId);
    expect(words).toContain("Priya N");
    expect(words).not.toContain("Tom");
    await expect(tool("shoutOutChallenge", { challengeId: id })).rejects.toThrow("already posted");
  }, 90_000);
});

describe("its program", () => {
  it("is given once to whoever joins, from the day they joined", async () => {
    const pike = await create("programs.exercise", { name: unique("Pike "), measure: "reps" });
    const sets = [{ kind: "reps", reps: 5 }];
    const items = [{ kind: "all", label: "A1", exercises: [{ exercise: pike, sets }] }];
    const program = await create("programs.program", {
      title: unique("Base "),
      kind: "client",
      layout: {
        weeks: [{ sessions: [{ name: "Press", day: 1, blocks: [{ label: "A", items }] }] }],
      },
    });
    await run("record.publish", { object: "programs.program", id: program }, staff());
    const id = await save({ program });
    const mei = await member("Mei", "Zhou");
    const enters = async (name: string, input: object) => {
      const { result, messages } = await withEvents<{ entryId: string }>(
        admin,
        `x.community.${name}`,
        input as Record<string, unknown>,
        { extensionHost, integrations },
      );
      await runWorkflows(() => dispatch(messages));
      return result;
    };
    const { entryId } = await enters("addToChallenge", {
      challengeId: id,
      personId: mei.personId,
    });
    const given = async () =>
      (
        await run<{ items: { values: Record<string, unknown> }[] }>(
          "record.list",
          {
            object: "programs.assignment",
            filter: { field: "person", op: "eq", value: mei.personId },
          },
          staff(),
        )
      ).items.map((one) => one.values);
    expect(await given()).toMatchObject([{ program, startDate: day(0) }]);
    expect(await get("community.entry", entryId)).toMatchObject({ programFrom: day(0) });
    // Out and back another day: she has it already.
    await rawSql.run(
      "UPDATE x_community_entry SET program_from = ? WHERE id = ?",
      day(-3),
      entryId,
    );
    await enters("takeOutOfChallenge", { entryId });
    await enters("addToChallenge", { challengeId: id, personId: mei.personId });
    expect(await given()).toHaveLength(1);
  }, 90_000);
});

describe("its group", () => {
  it("has whoever is in the challenge, and a message only they read", async () => {
    await run("automation.enable", { id: "community.challengeEntered" }, staff()).catch(() => null);
    const tom = await member("Tom", "Ferreira");
    const id = await save({ group: true });
    const { group } = (await tool("challengePeople", { challengeId: id })) as {
      group: { id: string };
    };
    const added = await withEvents<{ entryId: string }>(
      admin,
      "x.community.addToChallenge",
      { challengeId: id, personId: tom.personId },
      { extensionHost, integrations },
    );
    await runWorkflows(() => dispatch(added.messages));
    const places = () =>
      run<{ items: { values: Record<string, unknown> }[] }>(
        "record.list",
        {
          object: "community.member",
          filter: { field: "group", op: "eq", value: group.id },
        },
        staff(),
      );
    expect((await places()).items.map((one) => one.values)).toMatchObject([
      { person: tom.personId, state: "in" },
    ]);
    await tool("messageChallenge", { challengeId: id, words: "Halfway there" });
    const out = await withEvents(
      admin,
      "x.community.takeOutOfChallenge",
      { entryId: added.result.entryId },
      { extensionHost, integrations },
    );
    await runWorkflows(() => dispatch(out.messages));
    expect((await places()).items.map((one) => one.values.state)).toEqual(["left"]);
    expect(await join(tom, id)).toMatchObject({ result: "refused", reason: "out" });
    // Added again by staff, he is back in the group. Out of the group alone, he stays out.
    const does = async (name: string, input: Record<string, unknown>) => {
      const { messages } = await withEvents(admin, `x.community.${name}`, input, {
        extensionHost,
        integrations,
      });
      await runWorkflows(() => dispatch(messages));
    };
    await does("addToChallenge", { challengeId: id, personId: tom.personId });
    expect((await places()).items.map((one) => one.values.state)).toEqual(["in"]);
    const mei = await member("Mei", "Zhou");
    await does("addToChallenge", { challengeId: id, personId: mei.personId });
    await tool("leave", { groupId: group.id }, as(mei));
    await does("addToChallenge", { challengeId: id, personId: mei.personId });
    expect(
      (await places()).items.find((one) => one.values.person === mei.personId)?.values.state,
    ).toBe("left");
  }, 90_000);

  it("has a chat for whoever is in it, once chats are on, and a child's parent in the child's place", async () => {
    const [priya, leo, mei] = [
      await member("Priya", "Nair"),
      await member("Leo", "Nair", `${new Date().getUTCFullYear() - 9}-01-02`),
      await member("Mei", "Zhou"),
    ];
    await run(
      "person.link.add",
      { guardianId: priya.personId, dependantId: leo.personId },
      staff(),
    );
    const id = await save({ group: true, chat: true });
    const group = (await tool("challengePeople", { challengeId: id })).group;
    expect(group).toMatchObject({ chat: true });
    /** Runs a tool and what follows from it. */
    const does = async (name: string, input: object) => {
      const { result, messages } = await withEvents<{ entryId: string }>(
        admin,
        `x.community.${name}`,
        input as Record<string, unknown>,
        { extensionHost, integrations },
      );
      await runWorkflows(() => dispatch(messages));
      return result;
    };
    const add = (who: CustomerPrincipal) =>
      does("addToChallenge", { challengeId: id, personId: who.personId });
    const places = async () =>
      (
        await run<{ items: { values: Record<string, unknown> }[] }>(
          "record.list",
          { object: "community.member", filter: { field: "group", op: "eq", value: group.id } },
          staff(),
        )
      ).items.map(({ values: { person, state, forChild } }) => ({ person, state, forChild }));
    const child = await add(leo);
    expect(await places()).toEqual([
      { person: priya.personId, state: "in", forChild: [leo.personId] },
    ]);
    await add(mei);
    // Chats ship off, and are for people with a plan or pass until the business says otherwise.
    expect((await page(mei, id)).chat).toBeNull();
    await run(
      "extensionSettings.update",
      { extension: "community", values: { chats: true, holders: false } },
      staff(),
    );
    await tool("staffSay", { chatId: group.id, key: "challenge-1", words: "Halfway there" });
    expect((await page(mei, id)).chat).toEqual({ id: group.id, unread: 1 });
    expect((await tool("chat", { chatId: group.id }, as(mei))).messages).toHaveLength(1);
    expect((await page(leo, id)).chat).toBeNull();
    await expect(tool("chat", { chatId: group.id }, as(leo))).rejects.toThrow();
    // In it herself as well: Leo leaving doesn't take her out.
    const own = await add(priya);
    expect(await places()).toContainEqual({
      person: priya.personId,
      state: "in",
      forChild: null,
    });
    await does("takeOutOfChallenge", { entryId: child.entryId });
    expect((await places()).every((one) => one.state === "in")).toBe(true);
    await does("takeOutOfChallenge", { entryId: own.entryId });
    await expect(tool("chat", { chatId: group.id }, as(priya))).rejects.toThrow();
    // Saved without saying, the chat stays; turned off, it closes for everyone.
    const again = { challengeId: id, name: "Spring", from: day(-20), until: day(20), group: true };
    await tool("saveChallenge", again);
    expect((await page(mei, id)).chat).not.toBeNull();
    await tool("saveChallenge", { ...again, chat: false });
    expect((await page(mei, id)).chat).toBeNull();
  }, 120_000);
});

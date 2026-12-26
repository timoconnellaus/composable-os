// Stage 159 (ADRs 2190 to 2192): a group's people chat, at the visibility seam. A message is its
// group's alone, by every door; a child is never in one, and a parent is there for them; reports,
// blocks and pauses hold as they do for posts; an alert goes to whoever could read the message.
import { validateManifest } from "@composable-os/sdk";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { CHAT_ALERT, keepChatAlerts } from "../src/chat/alerts.ts";
import {
  type ActingUser,
  type CustomerPrincipal,
  getObject,
  invoke,
  type Principal,
} from "../src/index.ts";
import { auditedDiff } from "../src/pipeline/private-changes.ts";
import {
  chatAlertFor,
  chatStates,
  countReplies,
  readsMessage,
  whoJoins,
} from "../src/visibility/circle.ts";
import {
  CLUB,
  CLUB_BLOCK,
  CLUB_CHEER,
  CLUB_GROUP,
  CLUB_MEMBER,
  CLUB_MESSAGE,
  CLUB_PROFILE,
  CLUB_REPORT,
  clubObjects,
  clubSettings,
  installClub,
} from "./circle-fixtures.ts";
import { call, outside } from "./customer-fixtures.ts";
import { db, rawSql } from "./database.ts";
import { extId, manifest } from "./extension-helpers.ts";
import { context, createUser, unique } from "./helpers.ts";

let admin: ActingUser;
let tom: CustomerPrincipal;
let mei: CustomerPrincipal;
let kai: CustomerPrincipal;
let group: string;

async function customer(givenName: string, familyName: string, plan = true) {
  const person = await invoke("person.create", { givenName, familyName }, context(admin));
  const principal: CustomerPrincipal = {
    kind: "customer",
    customerId: `cus_${unique(givenName)}`,
    personId: person.id,
  };
  if (plan) await givePlan(principal.personId);
  return principal;
}
const givePlan = (personId: string) =>
  rawSql.run(
    "INSERT INTO core_allowance (object_type, record_id, person_id, per, zone, live, updated_at) VALUES ('test.pass', ?, ?, 'total', 'Australia/Sydney', true, ?)",
    `rec_${unique("pass")}`,
    personId,
    new Date().toISOString(),
  );
const endPlan = (personId: string) =>
  rawSql.run("UPDATE core_allowance SET live = false WHERE person_id = ?", personId);

const make = (who: CustomerPrincipal, object: string, values: Record<string, unknown>) =>
  call("fixture.myCreate", { object, values }, outside(who));
async function made(who: CustomerPrincipal, object: string, values: Record<string, unknown>) {
  const outcome = await make(who, object, values);
  if (!outcome.ok) throw new Error(JSON.stringify(outcome.error));
  return (outcome.value as { id: string }).id;
}
const change = (who: CustomerPrincipal, object: string, id: string, values: object) =>
  call("fixture.myUpdate", { object, id, values }, outside(who));
const reads = async (who: CustomerPrincipal, id: string, object = CLUB_MESSAGE) => {
  const one = await call("my.get", { object, id }, outside(who));
  const page = await call("my.list", { object, limit: 100 }, outside(who));
  if (!page.ok) throw new Error(JSON.stringify(page.error));
  const listed = (page.value as { items: { id: string }[] }).items.some((r) => r.id === id);
  // The two doors never differ.
  expect(one.ok, JSON.stringify(one)).toBe(listed);
  return listed;
};
const staffMake = async (object: string, values: Record<string, unknown>) =>
  (await invoke("record.create", { object, values }, context(admin))).id;
const staffChange = (object: string, id: string, values: Record<string, unknown>) =>
  invoke("record.update", { object, id, values }, context(admin));
const setting = (values: Record<string, string | number | boolean | null>) =>
  invoke("extensionSettings.update", { extension: CLUB, values }, context(admin));
const message = () => {
  const object = getObject(CLUB_MESSAGE);
  if (!object) throw new Error("no message");
  return object;
};
const chats = (who: Principal, since: Record<string, string> = {}) =>
  chatStates({ db: db.query, principal: who }, message(), new Map(Object.entries(since)));
const chatIn = async (who: Principal, id: string) =>
  (await chats(who)).find((chat) => chat.group === id);
const say = (who: CustomerPrincipal, words = "Low tide at 6:10", to = group) =>
  made(who, CLUB_MESSAGE, { words, group: to });
const refusal = (reason: string) => ({
  ok: false,
  error: { code: "forbidden", details: { reason } },
});
const missing = { ok: false, error: { code: "not_found" } };

beforeAll(async () => {
  admin = await createUser("admin");
  await installClub(admin);
  tom = await customer("Tom", "Ferreira");
  mei = await customer("Mei", "Zhou");
  kai = await customer("Kai", "Mercer");
});
beforeEach(async () => {
  await setting({ on: true, chats: true, replies: true, holders: true, hideAfter: 2 });
  group = await staffMake(CLUB_GROUP, { name: "Run Club" });
  await made(tom, CLUB_MEMBER, { group });
  await made(mei, CLUB_MEMBER, { group });
});

describe("who reads a chat", () => {
  it("its group's people, by address, list, count, answer and alert, and nobody else", async () => {
    const id = await say(tom);
    expect(await reads(mei, id)).toBe(true);
    expect(await reads(tom, id)).toBe(true);
    expect(await reads(kai, id)).toBe(false);
    for (const [object, values] of [
      [CLUB_MESSAGE, { words: "hi", group }],
      [CLUB_CHEER, { message: id }],
      [CLUB_REPORT, { why: "spam", message: id }],
      [CLUB_BLOCK, { message: id }],
    ] as const) {
      expect(await make(kai, object, values), object).toMatchObject(missing);
    }
    expect(await chats(kai)).toEqual([]);
    expect((await countReplies({ db: db.query, principal: kai }, message(), [id])).size).toBe(0);
    expect(await readsMessage(db.query, kai.personId, message(), id)).toBe(false);
    expect(await readsMessage(db.query, mei.personId, message(), id)).toBe(true);
  });

  it("says a first name and an initial, and never whose it is", async () => {
    const id = await say(tom);
    const seen = await call("my.get", { object: CLUB_MESSAGE, id }, outside(mei));
    expect(seen).toMatchObject({ ok: true, value: { values: { shownName: "Tom F" } } });
    expect(JSON.stringify(seen)).not.toContain(tom.personId);
  });

  it("closes at once when they leave, their plan ends, the chat or all chats go off", async () => {
    const id = await say(tom);
    const ann = await customer("Ann", "Lee");
    const place = await made(ann, CLUB_MEMBER, { group });
    expect(await reads(ann, id)).toBe(true);
    await change(ann, CLUB_MEMBER, place, { state: "left" });
    expect(await reads(ann, id)).toBe(false);
    await change(ann, CLUB_MEMBER, place, { state: "in" });
    const said = await say(ann, "Still here");
    await endPlan(ann.personId);
    expect(await reads(ann, id)).toBe(false);
    expect(await make(ann, CLUB_MESSAGE, { words: "Hi", group })).toMatchObject(missing);
    // What they said stays for everyone else.
    expect(await reads(mei, said)).toBe(true);

    await staffChange(CLUB_GROUP, group, { chat: false });
    expect(await reads(mei, id)).toBe(false);
    expect(await make(mei, CLUB_MESSAGE, { words: "Hi", group })).toMatchObject(missing);
    await staffChange(CLUB_GROUP, group, { chat: true });
    await setting({ chats: false });
    expect(await reads(mei, id)).toBe(false);
    expect(await make(mei, CLUB_MESSAGE, { words: "Hi", group })).toMatchObject(
      refusal("chats_off"),
    );
    // Kept: switched on again, it is all there.
    await setting({ chats: true });
    expect(await reads(mei, id)).toBe(true);
  });

  it("does not wait for members' posts to be on", async () => {
    await setting({ on: false });
    expect(await reads(mei, await say(tom))).toBe(true);
    expect((await chats(mei)).map((c) => c.group)).toContain(group);
  });

  it("only the business writes where its people do not", async () => {
    await staffChange(CLUB_GROUP, group, { writing: false });
    expect(await make(tom, CLUB_MESSAGE, { words: "Hi", group })).toMatchObject(
      refusal("writing_off"),
    );
    const id = await staffMake(CLUB_MESSAGE, { words: "10 minutes late", kind: "staff", group });
    expect(await reads(tom, id)).toBe(true);
  });
});

describe("children", () => {
  const birthday = (years: number) => `${new Date().getUTCFullYear() - years}-01-01`;
  async function child(givenName: string, guardian: CustomerPrincipal, plan = true) {
    const who = await customer(givenName, "Nair", plan);
    await invoke(
      "person.link.add",
      { guardianId: guardian.personId, dependantId: who.personId },
      context(admin),
    );
    await invoke(
      "person.birthDate.set",
      { personId: who.personId, birthDate: birthday(9) },
      context(admin),
    );
    return who;
  }

  it("a child is never put in a group, by staff or by themselves, and reads no chat", async () => {
    const priya = await customer("Priya", "Nair");
    const leo = await child("Leo", priya);
    await expect(staffMake(CLUB_MEMBER, { group, person: leo.personId })).rejects.toThrow(
      "Children aren't in groups",
    );
    expect((await make(leo, CLUB_MEMBER, { group })).ok).toBe(false);
    const id = await say(tom);
    const all = await staffMake(CLUB_GROUP, { name: "Everyone", people: "everyone" });
    const toAll = await say(tom, "Hello all", all);
    for (const one of [id, toAll]) expect(await reads(leo, one)).toBe(false);
    expect(await chats(leo)).toEqual([]);
    // Someone who grew into the rule since they joined is out too, wherever their place is.
    expect(await whoJoins(db.query, [leo.personId, tom.personId])).toEqual([
      { person: leo.personId, child: true, join: [priya.personId] },
      { person: tom.personId, child: false, join: [tom.personId] },
    ]);
  });

  it("a parent is there for their child: on the child's plan, while the link lasts", async () => {
    const priya = await customer("Priya", "Nair", false);
    const leo = await child("Leo", priya);
    const juniors = await staffMake(CLUB_GROUP, { name: "Junior Gymnastics", people: "rule" });
    await staffMake(CLUB_MEMBER, {
      group: juniors,
      person: priya.personId,
      forChild: [leo.personId],
    });
    const id = await staffMake(CLUB_MESSAGE, { words: "Beam day", kind: "staff", group: juniors });
    expect(await reads(priya, id)).toBe(true);
    expect((await chats(priya)).map((c) => c.group)).toEqual([juniors]);
    const said = await say(priya, "He loved it", juniors);
    await made(priya, CLUB_CHEER, { message: id });
    await made(priya, CLUB_REPORT, { why: "spam", message: id });
    // The one group, and nothing else of the community.
    expect(await reads(priya, juniors, CLUB_GROUP)).toBe(true);
    expect(await reads(priya, group, CLUB_GROUP)).toBe(false);
    expect(await reads(leo, said)).toBe(false);

    await endPlan(leo.personId);
    expect(await reads(priya, said)).toBe(true); // Their own words stay theirs.
    expect(await chats(priya)).toEqual([]);
    expect((await make(priya, CLUB_MESSAGE, { words: "Hi", group: juniors })).ok).toBe(false);
    await givePlan(leo.personId);
    expect(await chats(priya)).toHaveLength(1);
    await rawSql.run(
      "UPDATE core_person_link SET ended_at = ? WHERE dependant_id = ?",
      new Date().toISOString(),
      leo.personId,
    );
    expect(await chats(priya)).toEqual([]);
  });

  it("a parent of two is there while either child's plan lasts, and the chat is a children's", async () => {
    const priya = await customer("Priya", "Nair", false);
    const leo = await child("Leo", priya);
    const ivy = await child("Ivy", priya);
    const juniors = await staffMake(CLUB_GROUP, { name: "Junior Gymnastics", people: "rule" });
    const both = [leo.personId, ivy.personId];
    const place = await staffMake(CLUB_MEMBER, {
      group: juniors,
      person: priya.personId,
      forChild: both,
    });
    expect(await chatIn(priya, juniors)).toMatchObject({ children: true });
    expect(await chatIn(tom, group)).toMatchObject({ children: false });
    await endPlan(ivy.personId);
    expect(await chatIn(priya, juniors)).toBeDefined();
    await endPlan(leo.personId);
    expect(await chatIn(priya, juniors)).toBeUndefined();

    // One child erased leaves the place to the other; the last one takes the place with them.
    const left = () =>
      rawSql.all<{ children: unknown }>(
        `SELECT for_child AS children FROM x_${CLUB}_member WHERE id = ?`,
        place,
      );
    const erase = async (id: string) => {
      await invoke("person.delete", { id }, context(admin));
      await invoke("person.erase", { id }, context(admin));
    };
    await erase(ivy.personId);
    expect(await left()).toEqual([{ children: [leo.personId] }]);
    await erase(leo.personId);
    expect(await left()).toEqual([]);
  });

  it("who comes back themselves is there for themselves, not for the child they came with", async () => {
    const priya = await customer("Priya", "Nair");
    const leo = await child("Leo", priya);
    const place = await staffMake(CLUB_MEMBER, {
      group,
      person: priya.personId,
      forChild: [leo.personId],
    });
    expect((await change(priya, CLUB_MEMBER, place, { state: "left" })).ok).toBe(true);
    expect((await change(priya, CLUB_MEMBER, place, { state: "in" })).ok).toBe(true);
    expect(await chatIn(priya, group)).toMatchObject({ children: false });
    await endPlan(leo.personId);
    expect(await chatIn(priya, group)).toBeDefined();
  });
});

describe("what is said", () => {
  it("is in no audit row: said, changed, taken back or copied to a report", async () => {
    const words = `Private ${unique("words")}`;
    const id = await say(tom, words);
    expect((await change(tom, CLUB_MESSAGE, id, { state: "gone" })).ok).toBe(true);
    const kept = await rawSql.all<{ n: number }>(
      "SELECT (SELECT count(*) FROM core_audit WHERE input::text LIKE ?)::int + (SELECT count(*) FROM core_audit_changes WHERE diff::text LIKE ?)::int AS n",
      `%${words}%`,
      `%${words}%`,
    );
    expect(kept).toEqual([{ n: 0 }]);
    const [made] = await rawSql.all<{ diff: Record<string, unknown> }>(
      "SELECT diff FROM core_audit_changes WHERE record_id = ? AND action = 'create'",
      id,
    );
    expect(made?.diff.words).toEqual({ before: null, after: "[not kept]" });
    const copied = {
      said: { before: words, after: null },
      state: { before: "open", after: "kept" },
    };
    expect(auditedDiff(CLUB_REPORT, copied)).toEqual({
      ...copied,
      said: { before: "[not kept]", after: null },
    });
  });

  it("an answer names a message of the same chat", async () => {
    const other = await staffMake(CLUB_GROUP, { name: "Lifters" });
    await made(tom, CLUB_MEMBER, { group: other });
    const first = await say(tom);
    await made(mei, CLUB_MESSAGE, { words: "I'm in", group, answers: first });
    expect(
      await make(tom, CLUB_MESSAGE, { words: "Me", group: other, answers: first }),
    ).toMatchObject(missing);
  });

  it("taken back, it says so in its place; nobody edits what was said or moves it", async () => {
    const zed = await customer("Zed", "Quill");
    await made(zed, CLUB_MEMBER, { group });
    const other = await staffMake(CLUB_GROUP, { name: "Lifters" });
    await made(zed, CLUB_MEMBER, { group: other });
    const id = await say(zed);
    expect((await change(zed, CLUB_MESSAGE, id, { group: other })).ok).toBe(false);
    expect((await change(mei, CLUB_MESSAGE, id, { words: "Changed" })).ok).toBe(false);
    // A pause, or having left, never keeps their words up.
    await staffMake(CLUB_PROFILE, {
      person: zed.personId,
      pausedUntil: new Date(Date.now() + 86_400_000).toISOString(),
    });
    expect(await make(zed, CLUB_MESSAGE, { words: "Hi", group })).toMatchObject(refusal("paused"));
    expect((await change(zed, CLUB_MESSAGE, id, { words: "Other words" })).ok).toBe(false);
    expect((await change(zed, CLUB_MESSAGE, id, { state: "gone", words: null })).ok).toBe(true);
    const seen = await call("my.get", { object: CLUB_MESSAGE, id }, outside(mei));
    expect(seen).toMatchObject({
      ok: true,
      value: { values: { state: "gone", words: null, shownName: "Zed Q" } },
    });
  });

  it("reported, it goes for that person at once and for everyone at the number set", async () => {
    const id = await say(tom);
    await made(mei, CLUB_MEMBER, { group: await staffMake(CLUB_GROUP, { name: "Other" }) });
    await made(kai, CLUB_MEMBER, { group });
    await made(mei, CLUB_REPORT, { why: "unkind", message: id });
    expect(await reads(mei, id)).toBe(false);
    expect(await reads(kai, id)).toBe(true);
    await setting({ hideAfter: 1 });
    expect(await reads(kai, id)).toBe(false);
    // The business's own is never hidden by a count.
    const staff = await staffMake(CLUB_MESSAGE, { words: "Late start", kind: "staff", group });
    await made(mei, CLUB_REPORT, { why: "spam", message: staff });
    expect(await reads(kai, staff)).toBe(true);
    expect(await make(kai, CLUB_BLOCK, { message: staff })).toMatchObject(refusal("business"));
  });

  it("blocked, neither sees the other's, or is told of it", async () => {
    const ben = await customer("Ben", "Ito");
    await made(ben, CLUB_MEMBER, { group });
    const [his, mine] = [await say(ben), await say(mei)];
    await made(mei, CLUB_BLOCK, { message: his });
    expect(await reads(mei, his)).toBe(false);
    expect(await reads(ben, mine)).toBe(false);
    expect(await reads(tom, his)).toBe(true);
    expect(await readsMessage(db.query, mei.personId, message(), his)).toBe(false);
  });

  it("counts what is new in each chat, never their own or one taken back", async () => {
    await say(mei, "Mine");
    const first = await say(tom, "One");
    const gone = await say(tom, "Two");
    await change(tom, CLUB_MESSAGE, gone, { state: "gone", words: null });
    const chat = async (since?: string) =>
      (await chats(mei, since ? { [group]: since } : {})).find((c) => c.group === group);
    expect(await chat()).toEqual({ group, people: 2, children: false, unread: 1, last: gone });
    expect(await chat(new Date(Date.now() + 1000).toISOString())).toMatchObject({ unread: 0 });
    await made(mei, CLUB_CHEER, { message: first });
    const counted = await countReplies({ db: db.query, principal: tom }, message(), [first]);
    expect(counted.get(first)).toEqual({ [CLUB_CHEER]: { count: 1, mine: false } });
  });
});

describe("alerts", () => {
  async function phone(who: CustomerPrincipal) {
    const now = new Date().toISOString();
    const session = `dvs_${unique("s")}`;
    await rawSql.run(
      "INSERT INTO core_customer (id, person_id, email, email_verified, created_at, updated_at) VALUES (?, ?, ?, TRUE, ?, ?) ON CONFLICT DO NOTHING",
      who.customerId,
      who.personId,
      `${unique("x")}@example.com`,
      now,
      now,
    );
    await rawSql.run(
      "INSERT INTO core_device_session (id, audience, customer_id, device_name, access_hash, access_expires_at, refresh_hash, created_at, last_used_at) VALUES (?, 'customer', ?, 'Phone', ?, ?, ?, ?, ?)",
      session,
      who.customerId,
      unique("a"),
      now,
      unique("r"),
      now,
      now,
    );
    await rawSql.run(
      "INSERT INTO core_push_device (id, session_id, platform, token, token_hash, created_at, seen_at) VALUES (?, ?, 'ios', ?, ?, ?, ?)",
      `psh_${unique("d")}`,
      session,
      unique("token-that-is-long-enough"),
      unique("hash"),
      now,
      now,
    );
  }

  it("go to the group's people with the app, never the sender, and say no words", async () => {
    for (const who of [tom, mei, kai]) await phone(who);
    const id = await say(tom, "Secret plans");
    const alert = await chatAlertFor(db.query, message(), id);
    expect(alert).toEqual({
      title: "Run Club",
      from: "Tom F",
      about: { object: CLUB_GROUP, id: group },
      candidates: [mei.personId],
    });
  });

  it("are kept once a message, and one waits a chat through quiet hours", async () => {
    await rawSql.run(
      "INSERT INTO core_integration_connection (id, title, vendor, scope, owner_user_id, status, resources, created_at, updated_at) VALUES (?, 'Push', 'push', 'org', ?, 'active', ?, ?, ?)",
      `con_${unique("push")}`,
      admin.id,
      JSON.stringify([{ key: "app", pattern: "push://app" }]),
      new Date().toISOString(),
      new Date().toISOString(),
    );
    const keep = (at: string, id: string) =>
      keepChatAlerts(db.query, {
        message: id,
        about: { object: CLUB_GROUP, id: group },
        title: "Run Club",
        body: "New message from Tom F",
        people: [mei.personId, "per_without_the_app"],
        now: at,
      });
    // The business's zone where none is set for quiet hours: UTC here.
    const day = new Date().toISOString().slice(0, 10);
    const [noon, night] = [`${day}T12:00:00.000Z`, `${day}T22:00:00.000Z`];
    expect(await keep(noon, "m1")).toHaveLength(1);
    expect(await keep(noon, "m1")).toHaveLength(0);
    expect(await keep(night, "m2")).toHaveLength(0);
    expect(await keep(night, "m3")).toHaveLength(0);
    const rows = await rawSql.all<{ status: string }>(
      "SELECT status FROM core_routine_mail WHERE kind = ? AND record_id = ? ORDER BY created_at",
      CHAT_ALERT,
      group,
    );
    expect(rows.map((r) => r.status)).toEqual(["ready", "waiting"]);
  });
});

it("the contract refuses a chat without its parts", () => {
  const issues = (change: (objects: ReturnType<typeof clubObjects>) => void) => {
    const id = extId("bad");
    const objects = clubObjects(id);
    change(objects);
    return validateManifest(manifest(id, { settings: clubSettings, objects })).issues.map(
      (i) => i.message,
    );
  };
  expect(issues(() => {})).toEqual([]);
  expect(
    issues((o) => {
      const group = o.group?.circle;
      if (group?.role === "group") group.chat = undefined;
      const said = o.message?.circle;
      if (said?.role === "message") said.on = "houseRules";
      o.member?.customer?.write.push("forChild");
    }),
  ).toEqual(
    expect.arrayContaining([
      "Its group declares no chat",
      '"houseRules" must be a boolean setting of this extension',
      "The business says who someone is there for: not customer.write",
    ]),
  );
});

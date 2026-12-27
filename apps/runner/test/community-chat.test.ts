// Stage 159: chats in the Community pack's groups, in the real host: the pack's own tools and
// automations in the sandbox, with real Postgres behind the visibility seam (ADR 2190). One test
// for each line of the stage's "Done when" that is about group chats.
import {
  type ActingUser,
  type CustomerPrincipal,
  coreRegistry,
  type ExtensionHost,
  type InvocationContext,
  type OutsideInvocationContext,
  refreshSchemaRegistry,
} from "@composable-os/core";
import { beforeAll, describe, expect, it } from "vitest";
import { dispatch, runWorkflows, setPreset, withEvents } from "./automation-fixture.ts";
import { rawSql } from "./database.ts";
import { createAdmin, db, host, newCustomer, refusal, run, unique } from "./helpers.ts";
import { packFiles } from "./pack-files.ts";

const files = packFiles("community");
const shippedHost: ExtensionHost = {
  ...host,
  shipped: async () => [...(await host.shipped()), { id: "community", version: "0.1.0" }],
  commitShipped: (id) =>
    id === "community"
      ? host.commit({
          id,
          files,
          message: "Shipped community 0.1.0",
          author: { name: "Composable OS", email: "release@composableos.dev" },
        })
      : host.commitShipped(id),
};
const staff = (user: ActingUser, extra: Partial<InvocationContext> = {}): InvocationContext => ({
  actor: "human",
  user,
  origin: { surface: "ui" },
  db,
  extensionHost: shippedHost,
  ...extra,
});
const as = (principal: CustomerPrincipal, ai = false): OutsideInvocationContext => ({
  principal,
  db,
  extensionHost: shippedHost,
  ...(ai ? { origin: { surface: "mcp" as const } } : {}),
});

interface Message {
  id: string;
  name: string;
  words: string | null;
  staff: boolean;
  yours: boolean;
  gone: boolean;
  answers: { name: string; words: string | null } | null;
  likes: { count: number; mine: boolean };
}
interface Chat {
  id: string;
  name: string;
  unread: number;
  forChild: string | null;
  parents: boolean;
  last: { name: string; words: string | null } | null;
}

let admin: ActingUser;
let priya: CustomerPrincipal;
let tom: CustomerPrincipal;
let mei: CustomerPrincipal;
let jarrah: CustomerPrincipal;
let runClub: string;

const tool = <T = unknown>(who: CustomerPrincipal, name: string, input: unknown = {}, ai = false) =>
  run<T>(`x.community.${name}`, input, as(who, ai));
const chats = async (who: CustomerPrincipal) => (await tool<{ chats: Chat[] }>(who, "chats")).chats;
const read = async (who: CustomerPrincipal, chatId = runClub) =>
  (await tool<{ messages: Message[] }>(who, "chat", { chatId })).messages;
const say = async (who: CustomerPrincipal, words: string, more: Record<string, unknown> = {}) => {
  await tool(who, "say", { chatId: runClub, key: unique("key-of-phone"), words, ...more });
  const chat = String(more.chatId ?? runClub);
  return (await read(who, chat)).find((m) => m.words === words)?.id as string;
};
async function why(call: Promise<unknown>) {
  const { details, code, message } = await refusal(call);
  const inner = (details?.details ?? details) as Record<string, unknown> | undefined;
  return { code: details?.code ?? code, message, ...inner };
}
async function person(first: string, last: string, plan = true): Promise<CustomerPrincipal> {
  const { principal } = await newCustomer(staff(admin), first, { givenName: first });
  await run(
    "person.update",
    { id: principal.personId, familyName: last, displayName: `${first} ${last}` },
    staff(admin),
  );
  if (plan) await givePlan(principal.personId);
  return principal;
}
async function givePlan(personId: string) {
  await rawSql.run(
    "INSERT INTO core_allowance (record_id, object_type, person_id, per, zone, live, updated_at) VALUES (?, 'memberships.pass', ?, 'total', 'Australia/Sydney', TRUE, ?)",
    `rec_${unique("pass")}`,
    personId,
    new Date().toISOString(),
  );
}
async function child(first: string, guardian: CustomerPrincipal) {
  const who = await person(first, "Nair");
  await run(
    "person.link.add",
    { guardianId: guardian.personId, dependantId: who.personId },
    staff(admin),
  );
  await run(
    "person.birthDate.set",
    { personId: who.personId, birthDate: `${new Date().getUTCFullYear() - 9}-01-01` },
    staff(admin),
  );
  return who;
}
const settings = (values: Record<string, unknown>) =>
  run("extensionSettings.update", { extension: "community", values }, staff(admin));
const make = async (object: string, values: Record<string, unknown>) =>
  (
    await run<{ id: string }>(
      "record.create",
      { object: `community.${object}`, values },
      staff(admin),
    )
  ).id;

beforeAll(async () => {
  admin = await createAdmin();
  await setPreset("balanced");
  await refreshSchemaRegistry(db.query);
  await run("extension.install", { id: "community", shipped: true }, staff(admin));
  await refreshSchemaRegistry(db.query);
  priya = await person("Priya", "Nair");
  tom = await person("Tom", "Ferreira");
  mei = await person("Mei", "Zhou");
  jarrah = await person("Jarrah", "Simmons");
  runClub = await make("group", { name: "Run Club", lead: "Dana", people: "join", chat: true });
}, 180_000);

describe("a group's chat", () => {
  it("is closed until the business turns chats on, posts or no posts", async () => {
    expect(await chats(tom)).toEqual([]);
    await settings({ chats: true });
    for (const who of [priya, tom, mei]) {
      await tool(who, "join", { groupId: runClub });
      await tool(who, "rulesRead");
    }
    expect(await chats(tom)).toMatchObject([{ name: "Run Club", unread: 0, parents: false }]);
  });

  it("a message reaches everyone in it once, and nobody outside by any tool", async () => {
    const key = unique("key-of-phone");
    const once = { chatId: runClub, key, words: "Easy 5 km on Sunday?" };
    // Sent again by a phone that never heard the answer, and by two tries at once.
    await Promise.all([tool(priya, "say", once), tool(priya, "say", once)]);
    await tool(priya, "say", once);
    for (const who of [priya, tom, mei]) {
      expect((await read(who)).filter((m) => m.words === once.words)).toHaveLength(1);
    }
    const [said] = await read(tom);
    expect(said).toMatchObject({ name: "Priya N", yours: false, staff: false });
    expect(await chats(tom)).toMatchObject([{ unread: 1, last: { words: once.words } }]);
    await tool(tom, "readChat", { chatId: runClub });
    expect(await chats(tom)).toMatchObject([{ unread: 0 }]);
    const everything = JSON.stringify([
      await read(tom),
      await chats(tom),
      await run("my.list", { object: "community.message" }, as(tom)),
      await run("my.list", { object: "community.chatmark" }, as(mei)),
    ]);
    expect(everything).not.toContain(priya.personId);
    expect(everything).not.toContain("Nair");

    const id = said?.id;
    for (const ai of [false, true]) {
      expect(await why(tool(jarrah, "chat", { chatId: runClub }, ai))).toMatchObject({
        code: "not_found",
      });
      const list = await run("my.list", { object: "community.message" }, as(jarrah, ai));
      expect(list).toMatchObject({ items: [] });
      expect(
        await why(run("my.get", { object: "community.message", id }, as(jarrah, ai))),
      ).toMatchObject({ code: "not_found" });
      for (const [name, input] of [
        ["say", { ...once, key: unique("key-of-phone") }],
        ["likeMessage", { messageId: id }],
        ["report", { kind: "message", id, reason: "spam" }],
        ["block", { of: "message", id }],
      ] as const) {
        const refused = await why(tool(jarrah, name, input, ai));
        expect(refused, name).toMatchObject({
          code: expect.stringMatching(/not_found|invalid_input|validation|forbidden/),
        });
      }
    }
    // The staff's own operations have no customer door.
    for (const name of ["circle.tell", "circle.whoJoins"]) {
      expect(coreRegistry.get(name)?.toolOnly).toBe(true);
    }
    expect(await why(run("x.community.staffChatOpen", { chatId: runClub }, as(tom)))).toBeTruthy();
  });

  it("answers, likes, and a message taken back that leaves its place", async () => {
    const first = await say(tom, "North gate at 6");
    await say(mei, "I'm in", { answers: first });
    await tool(mei, "likeMessage", { messageId: first });
    await tool(mei, "likeMessage", { messageId: first });
    const seen = await read(priya);
    expect(seen.find((m) => m.words === "I'm in")).toMatchObject({
      answers: { name: "Tom F", words: "North gate at 6" },
    });
    expect(seen.find((m) => m.id === first)?.likes).toEqual({ count: 1, mine: false });
    expect(await why(tool(mei, "unsend", { messageId: first }))).toMatchObject({
      code: "not_found",
    });
    await tool(tom, "unsend", { messageId: first });
    expect((await read(priya)).find((m) => m.id === first)).toMatchObject({
      gone: true,
      words: null,
      name: "Tom F",
    });
  });

  it("the business's people say something, marked Staff, whoever is blocked", async () => {
    await run(
      "x.community.staffSay",
      { chatId: runClub, key: unique("key-of-screen"), words: "Gate moved to the east" },
      staff(admin),
    );
    const [said] = await read(tom);
    expect(said).toMatchObject({ staff: true, name: "Admin", words: "Gate moved to the east" });
    expect(await why(tool(tom, "block", { of: "message", id: said?.id }))).toMatchObject({
      reason: "business",
    });
    expect(await run("x.community.staffChats", {}, staff(admin))).toMatchObject({
      on: true,
      chats: [{ name: "Run Club", people: 3, last: { words: "Gate moved to the east" } }],
    });
  });

  it("alerts the others by the group and who wrote, as each chose", async () => {
    const now = new Date().toISOString();
    await rawSql.run(
      "INSERT INTO core_integration_connection (id, title, vendor, scope, owner_user_id, status, resources, created_at, updated_at) VALUES (?, 'Push', 'push', 'org', ?, 'active', ?, ?, ?)",
      `con_${unique("push")}`,
      admin.id,
      JSON.stringify([{ key: "app", pattern: "push://app" }]),
      now,
      now,
    );
    // Two phones for Mei: one alert is kept, and each phone gets it.
    for (const who of [mei, mei, tom, priya, jarrah]) {
      const session = `dvs_${unique("s")}`;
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
    await tool(tom, "chatAlerts", { chatId: runClub, alerts: "replies" });
    await tool(priya, "chatAlerts", { chatId: runClub, alerts: "none" });
    const tomsOwn = await say(tom, "Coffee after?");
    const told = async (answers?: string) => {
      const { messages } = await withEvents(
        admin,
        "x.community.staffSay",
        {
          chatId: runClub,
          key: unique("key-of-screen"),
          words: "Do not repeat this",
          ...(answers ? { answers } : {}),
        },
        { extensionHost: shippedHost },
      );
      await rawSql.run("DELETE FROM core_routine_mail WHERE kind = 'core.chatMessage'");
      await runWorkflows(() => dispatch(messages));
      const rows = await rawSql.all<Record<string, unknown>>(
        "SELECT * FROM core_routine_mail WHERE kind = 'core.chatMessage'",
      );
      expect(JSON.stringify(rows)).not.toContain("Do not repeat");
      return [...new Set(rows.map((row) => row.recipient_person_id))].sort();
    };
    await told(); // What was said before this is told first.
    expect(await told()).toEqual([mei.personId]);
    expect(await told(tomsOwn)).toEqual([mei.personId, tom.personId].sort());
  });
});

describe("something reported in a chat", () => {
  it("goes to To check with five messages around it, and its words are kept if it is deleted", async () => {
    for (const words of ["One", "Two", "Three", "Four"]) await say(mei, words);
    const id = await say(tom, "Slow ones should stay home");
    for (const words of ["Five", "Six", "Seven"]) await say(mei, words);
    await tool(priya, "report", { kind: "message", id, reason: "unkind" });
    expect((await read(priya)).some((m) => m.id === id)).toBe(false);
    expect((await read(mei)).some((m) => m.id === id)).toBe(true);

    const { items } = await run<{ items: { id: string }[] }>(
      "x.community.toCheck",
      {},
      staff(admin),
    );
    expect(items.find((item) => item.id === id)).toMatchObject({
      kind: "message",
      group: "Run Club",
      author: { name: "Tom Ferreira" },
    });
    await tool(tom, "unsend", { messageId: id });
    // The report holds the one copy: no log of what anyone did keeps the words.
    const logged = await rawSql.all<{ n: number }>(
      "SELECT ((SELECT count(*) FROM core_audit WHERE input::text LIKE '%Slow ones should%') + (SELECT count(*) FROM core_audit_changes WHERE diff::text LIKE '%Slow ones should%'))::int AS n",
    );
    expect(logged).toEqual([{ n: 0 }]);
    const looked = await run<{ item: unknown; around: { words: string; this: boolean }[] }>(
      "x.community.checkItem",
      { kind: "message", id },
      staff(admin),
    );
    expect(looked.item).toMatchObject({ words: "Slow ones should stay home", deleted: true });
    expect(looked.around.map((m) => m.words)).toEqual([
      "Two",
      "Three",
      "Four",
      "Slow ones should stay home",
      "Five",
      "Six",
    ]);
  });

  it("removed and paused, its writer reads and says nothing for a while", async () => {
    const id = await say(tom, "Rubbish run, rubbish coach");
    await tool(mei, "report", { kind: "message", id, reason: "unkind" });
    await run("x.community.removeAndPause", { kind: "message", id }, staff(admin));
    // What was removed stays as it was: its writer can't turn it into one they deleted.
    expect(await why(tool(tom, "unsend", { messageId: id }))).toMatchObject({ reason: "removed" });
    expect((await read(mei)).some((m) => m.id === id)).toBe(false);
    expect(await why(say(tom, "Let me back"))).toMatchObject({ reason: "paused" });
    expect((await read(tom)).length).toBeGreaterThan(0);
    await run("x.community.endPause", { personId: tom.personId }, staff(admin));
  });

  it("a blocked person's messages don't show to you, nor yours to them", async () => {
    const id = await say(tom, "New shoes");
    await tool(mei, "block", { of: "message", id });
    const hers = await say(mei, "Old shoes");
    expect((await read(mei)).some((m) => m.name === "Tom F")).toBe(false);
    expect((await read(tom)).some((m) => m.id === hers)).toBe(false);
    expect((await read(priya)).filter((m) => m.id === id || m.id === hers)).toHaveLength(2);
  });
});

describe("a children's class", () => {
  it("holds the parent, never the child, by booking, by hand or by an AI", async () => {
    const leo = await child("Leo", priya);
    const juniors = await make("group", { name: "Juniors", people: "rule", chat: true });
    await run(
      "record.update",
      { object: "community.group", id: juniors, values: { children: true } },
      staff(admin),
    );
    expect(
      await why(make("member", { group: juniors, person: leo.personId, state: "in" })),
    ).toMatchObject({ message: expect.stringContaining("Children aren't in groups") });
    await make("member", { group: juniors, person: priya.personId, state: "in" });
    const everyone = await make("group", { name: "Everyone", people: "everyone", chat: true });
    for (const ai of [false, true]) {
      expect(await tool(leo, "chats", {}, ai)).toMatchObject({ you: { on: false }, chats: [] });
      for (const chatId of [juniors, runClub, everyone]) {
        expect(await why(tool(leo, "chat", { chatId }, ai))).toMatchObject({ code: "not_found" });
      }
    }
    expect((await chats(priya)).find((c) => c.id === juniors)).toMatchObject({ parents: true });
    const photo = { chatId: juniors, key: unique("key-of-phone"), photo: "fil_none" };
    expect(await why(tool(priya, "say", photo))).toMatchObject({ rule: "children_photos" });
  });

  it("is any chat a parent is in for a child, and closes to photos for everyone there", async () => {
    const ava = await child("Ava", mei);
    const ivy = await child("Ivy", mei);
    const mixed = await make("group", { name: "Open gym", chat: true });
    await tool(tom, "join", { groupId: mixed });
    const parents = async () => (await chats(tom)).find((c) => c.id === mixed)?.parents;
    expect(await parents()).toBe(false);
    const add = (childId: string) =>
      run(
        "x.community.addPerson",
        { groupId: mixed, personId: mei.personId, childIds: [childId] },
        staff(admin),
      );
    expect(await add(ava.personId)).toEqual({ added: true });
    expect(await add(ivy.personId)).toEqual({ added: true });
    expect((await chats(mei)).find((c) => c.id === mixed)?.forChild).toBe("Ava and Ivy");
    expect(await parents()).toBe(true);
    const photo = () => ({ chatId: mixed, key: unique("key-of-phone"), photo: "fil_none" });
    expect(await why(tool(tom, "say", photo()))).toMatchObject({ rule: "children_photos" });
    expect(await why(run("x.community.staffSay", photo(), staff(admin)))).toMatchObject({
      rule: "children_photos",
    });
    // Back as themselves, they are there for no child, and it is an ordinary chat again.
    await tool(mei, "leave", { groupId: mixed });
    await tool(mei, "join", { groupId: mixed });
    expect(await parents()).toBe(false);
  });
});

describe("who is no longer in it", () => {
  it("leaves with their plan, and what they said stays", async () => {
    const past = await person("Dean", "Harrow");
    await tool(past, "join", { groupId: runClub });
    await tool(past, "rulesRead");
    await say(past, "See you all Monday");
    await rawSql.run("UPDATE core_allowance SET live = FALSE WHERE person_id = ?", past.personId);
    expect(await chats(past)).toEqual([]);
    expect(await why(tool(past, "chat", { chatId: runClub }))).toMatchObject({ code: "not_found" });
    expect((await read(priya)).some((m) => m.words === "See you all Monday")).toBe(true);
  });

  it("turned off, every chat closes and the business keeps what was said", async () => {
    await settings({ chats: false });
    expect(await tool(priya, "chats")).toMatchObject({ you: { on: false }, chats: [] });
    expect(await why(say(priya, "Anyone?"))).toBeTruthy();
    const kept = await run<{ messages: Message[] }>(
      "x.community.staffChatOpen",
      { chatId: runClub },
      staff(admin),
    );
    expect(kept.messages.length).toBeGreaterThan(5);
    expect(
      await why(
        run(
          "x.community.staffSay",
          { chatId: runClub, key: unique("key-of-screen"), words: "Hello?" },
          staff(admin),
        ),
      ),
    ).toMatchObject({ rule: "chat_off" });
    await settings({ chats: true });
    expect((await read(priya)).length).toBeGreaterThan(0);
  });
});

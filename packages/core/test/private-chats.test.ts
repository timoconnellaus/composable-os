// Stage 159 (ADRs 1070, 2193 and 2194): "Message the gym" and a private chat with whoever looks
// after someone. The gym's chat is in the inbox; a private one is read by its two people and
// nobody else, by any tool, and only while that account looks after them; a child has neither.
import { beforeAll, describe, expect, it } from "vitest";
import {
  type ActingUser,
  type CustomerPrincipal,
  invoke,
  invokeByName,
  type OutsideInvocationContext,
} from "../src/index.ts";
import { call, outside } from "./customer-fixtures.ts";
import { rawSql } from "./database.ts";
import { auditRows, context, createUser, refusal, unique } from "./helpers.ts";

let admin: ActingUser;
let other: ActingUser;
let viewer: ActingUser;

const key = () => unique("message-");
const SECRET = "My knee is worse than I let on";
/** Said to the business: anyone who works the inbox reads it there. */
const TO_THEM = "I can't afford it this month";

async function customer(displayName: string, birthDate?: string): Promise<CustomerPrincipal> {
  const person = await invoke("person.create", { displayName }, context(admin));
  if (birthDate) {
    await invokeByName("person.birthDate.set", { personId: person.id, birthDate }, context(admin));
  }
  return { kind: "customer", customerId: `cus_${unique()}`, personId: person.id };
}
async function coach(name: string, role: "member" | "viewer" = "member"): Promise<ActingUser> {
  const user = await createUser(role);
  await rawSql.run("UPDATE core_user SET name = ? WHERE id = ?", name, user.id);
  return { ...user, name };
}
const looksAfter = (who: ActingUser, person: CustomerPrincipal) =>
  invoke("carer.set", { personId: person.personId, userId: who.id }, context(admin));
const stopsLooking = (who: ActingUser, person: CustomerPrincipal) =>
  rawSql.run(
    "UPDATE core_person_carer SET ended_at = now() WHERE person_id = ? AND user_id = ?",
    person.personId,
    who.id,
  );

// biome-ignore lint/suspicious/noExplicitAny: read by each test as the shape it asked for.
type Any = any;
const asPerson = async (who: CustomerPrincipal, name: string, input: object = {}) => {
  const outcome = await call(name, input, outside(who) as OutsideInvocationContext);
  if (!outcome.ok) throw Object.assign(new Error(JSON.stringify(outcome.error)), outcome.error);
  return outcome.value as Any;
};
const asStaff = (who: ActingUser, name: string, input: object = {}) =>
  invokeByName(name, input, context(who)) as Promise<Any>;
const say = (who: CustomerPrincipal, to: string, words = "Hello", k = key()) =>
  asPerson(who, "chat.send", { to, key: k, words });

/** Tess looks after Priya, and Priya has written to them. */
async function pair() {
  const tess = await coach("Tess Walker");
  const priya = await customer("Priya Nair");
  await looksAfter(tess, priya);
  const sent = await say(priya, tess.id, SECRET);
  return { tess, priya, chatId: sent.chatId as string, messageId: sent.id as string };
}

beforeAll(async () => {
  admin = await createUser("admin");
  other = await createUser("admin");
  viewer = await createUser("viewer");
});

describe("message the business", () => {
  it("is one chat for each person, in the inbox, answered there", async () => {
    const priya = await customer("Priya Nair");
    expect(await asPerson(priya, "chat.mine")).toMatchObject({
      refusal: null,
      business: { chatId: null, canWrite: true, unread: 0, last: null },
      people: [],
    });
    const first = await say(priya, "business", "Can I bring a friend?");
    const second = await say(priya, "business", "On Saturday");
    expect(second.chatId).toBe(first.chatId);
    const row = await asStaff(admin, "conversation.get", { id: first.chatId });
    expect(row.conversation).toMatchObject({
      channel: "chat",
      app: true,
      person: { id: priya.personId },
      status: "open",
    });

    await asStaff(admin, "message.send", {
      id: first.chatId,
      key: key(),
      words: "Yes, bring them",
    });
    const mine = await asPerson(priya, "chat.mine");
    expect(mine.business).toMatchObject({
      unread: 1,
      last: { words: "Yes, bring them", yours: false },
    });
    const page = await asPerson(priya, "chat.get", { chatId: first.chatId });
    expect(page.messages.map((m: Any) => [m.words, m.yours, m.name])).toEqual([
      ["Yes, bring them", false, "admin"],
      ["On Saturday", true, "Priya"],
      ["Can I bring a friend?", true, "Priya"],
    ]);
    await asPerson(priya, "chat.markRead", { chatId: first.chatId });
    expect((await asPerson(priya, "chat.mine")).business.unread).toBe(0);
  });

  it("keeps a message sent twice once, however it is sent again", async () => {
    const priya = await customer("Priya Nair");
    const k = key();
    const first = await say(priya, "business", "Hello", k);
    expect(await say(priya, "business", "Hello", k)).toEqual(first);
    const both = key();
    await Promise.allSettled([
      say(priya, "business", "Two", both),
      say(priya, "business", "Two", both),
    ]);
    await say(priya, "business", "Two", both);
    const page = await asPerson(priya, "chat.get", { chatId: first.chatId });
    expect(page.messages.map((m: Any) => m.words)).toEqual(["Two", "Hello"]);
  });

  it("tells the inbox and the person's phone that there is one, and never what it says", async () => {
    const priya = await customer("Priya Nair");
    const sent = await say(priya, "business", TO_THEM);
    await asStaff(admin, "message.send", { id: sent.chatId, key: key(), words: `Re: ${TO_THEM}` });
    const notices = await rawSql.all("SELECT * FROM core_notifications WHERE type = 'inbox.new'");
    expect(notices.length).toBeGreaterThan(0);
    expect(JSON.stringify(notices)).not.toContain(TO_THEM);
    const mail = await rawSql.all(
      "SELECT * FROM core_routine_mail WHERE recipient_person_id = ?",
      priya.personId,
    );
    expect(JSON.stringify(mail)).not.toContain(TO_THEM);
    for (const [name, who] of [["message.send", admin.id]] as const) {
      expect(JSON.stringify(await auditRows(name, who))).not.toContain(TO_THEM);
    }
    const audit = await rawSql.all("SELECT * FROM core_audit WHERE operation = 'chat.send'");
    expect(audit.length).toBeGreaterThan(0);
    expect(JSON.stringify(audit)).not.toContain(TO_THEM);
  });

  it("can be turned off: what was said is still there to read", async () => {
    const priya = await customer("Priya Nair");
    const mei = await customer("Mei Zhou");
    const sent = await say(priya, "business");
    await asStaff(admin, "inbox.settings.update", { messageUs: false });
    try {
      expect((await refusal(say(priya, "business"))).details).toMatchObject({ reason: "off" });
      expect((await asPerson(priya, "chat.mine")).business).toMatchObject({ canWrite: false });
      expect((await asPerson(priya, "chat.get", { chatId: sent.chatId })).canWrite).toBe(false);
      expect((await asPerson(mei, "chat.mine")).business).toBeNull();
    } finally {
      await asStaff(admin, "inbox.settings.update", { messageUs: true });
    }
  });

  it("holds a flood, and a message that is too long", async () => {
    const priya = await customer("Priya Nair");
    for (let i = 0; i < 20; i++) await say(priya, "business", `Message ${i}`);
    expect((await refusal(say(priya, "business"))).code).toBe("rate_limited");
    expect((await refusal(say(priya, "business", "a".repeat(4001)))).code).toBe("invalid_input");
  });
});

describe("a private chat", () => {
  it("is read by its two people, and by nobody else through anything", async () => {
    const { tess, priya, chatId, messageId } = await pair();
    const mei = await customer("Mei Zhou");
    expect((await asStaff(tess, "chat.list")).chats).toMatchObject([
      { chatId, personId: priya.personId, name: "Priya Nair", unread: 1, last: { words: SECRET } },
    ]);
    expect((await asStaff(tess, "chat.get", { chatId })).messages[0].words).toBe(SECRET);
    await asStaff(tess, "chat.send", { to: priya.personId, key: key(), words: "Rest it" });
    expect((await asPerson(priya, "chat.mine")).people).toMatchObject([
      { chatId, userId: tess.id, name: "Tess Walker", canWrite: true, unread: 1 },
    ]);

    for (const name of ["chat.get", "chat.markRead"]) {
      expect((await refusal(asPerson(mei, name, { chatId }))).code, name).toBe("not_found");
      expect((await refusal(asStaff(admin, name, { chatId }))).code, name).toBe("not_found");
    }
    expect((await refusal(asStaff(viewer, "chat.get", { chatId }))).code).toBe("forbidden");
    expect((await asPerson(mei, "chat.mine")).people).toEqual([]);

    // Every other read: the inbox, the record's history, one activity, search and SQL.
    for (const who of [admin, tess]) {
      expect((await refusal(asStaff(who, "conversation.get", { id: chatId }))).code).toBe(
        "not_found",
      );
      const read = JSON.stringify([
        await asStaff(who, "inbox.list", { limit: 100 }),
        await asStaff(who, "activity.list", {
          object: "person",
          recordId: priya.personId,
          limit: 100,
        }),
        await asStaff(who, "search.global", { query: "knee worse" }),
      ]);
      expect(read).not.toContain(SECRET);
      expect(read).not.toContain(chatId);
      expect((await refusal(asStaff(who, "activity.get", { id: messageId }))).code).toBe(
        "not_found",
      );
    }
    for (const view of ["rec_activity", "core_search_docs"]) {
      const rows = await rawSql.all(`SELECT * FROM ${view}`);
      expect(JSON.stringify(rows), view).not.toContain(SECRET);
    }
  });

  it("is a person's at a screen: no assistant, MCP client or automation reaches it", async () => {
    const { tess, chatId } = await pair();
    for (const actor of ["assistant", "mcp", "automation"] as const) {
      const code = (
        await refusal(
          invokeByName("chat.get", { chatId }, context(tess, { actor })) as Promise<unknown>,
        )
      ).code;
      expect(["forbidden", "not_found"], actor).toContain(code);
    }
  });

  it("can only be started with someone who looks after them", async () => {
    const tess = await coach("Tess Walker");
    const priya = await customer("Priya Nair");
    expect((await refusal(say(priya, tess.id))).code).toBe("not_found");
    expect(
      (await refusal(asStaff(tess, "chat.send", { to: priya.personId, key: key(), words: "Hi" })))
        .code,
    ).toBe("not_found");
    expect((await asStaff(tess, "chat.list", { personId: priya.personId })).chats).toEqual([]);
    await looksAfter(tess, priya);
    expect((await asStaff(tess, "chat.list", { personId: priya.personId })).chats).toMatchObject([
      { chatId: null, name: "Priya Nair" },
    ]);
    await asStaff(tess, "chat.send", { to: priya.personId, key: key(), words: "Hi" });
    expect((await asPerson(priya, "chat.mine")).people).toHaveLength(1);
  });

  it("shuts for the coach when they stop looking after them, and opens if they start again", async () => {
    const { tess, priya, chatId } = await pair();
    await stopsLooking(tess, priya);
    expect((await asStaff(tess, "chat.list")).chats).toEqual([]);
    for (const [name, input] of [
      ["chat.get", { chatId }],
      ["chat.markRead", { chatId }],
      ["chat.send", { to: priya.personId, key: key(), words: "Hi" }],
    ] as const) {
      expect((await refusal(asStaff(tess, name, input))).code, name).toBe("not_found");
    }
    // The member keeps what was said, and can't write.
    expect((await asPerson(priya, "chat.mine")).people).toMatchObject([
      { chatId, canWrite: false },
    ]);
    expect((await asPerson(priya, "chat.get", { chatId })).messages).toHaveLength(1);
    expect((await refusal(say(priya, tess.id))).details).toMatchObject({ reason: "closed" });
    await looksAfter(tess, priya);
    expect((await asStaff(tess, "chat.get", { chatId })).messages).toHaveLength(1);
  });

  it("shuts when the account is switched off, or loses the permission, or the business says so", async () => {
    const { tess, priya } = await pair();
    const canWrite = async () => (await asPerson(priya, "chat.mine")).people[0].canWrite;
    expect(await canWrite()).toBe(true);
    await rawSql.run("UPDATE core_user SET deactivated_at = now() WHERE id = ?", tess.id);
    expect(await canWrite()).toBe(false);
    await rawSql.run(
      "UPDATE core_user SET deactivated_at = NULL, role = 'viewer' WHERE id = ?",
      tess.id,
    );
    expect(await canWrite()).toBe(false);
    await rawSql.run("UPDATE core_user SET role = 'member' WHERE id = ?", tess.id);
    await asStaff(admin, "inbox.settings.update", { coachChats: false });
    try {
      expect(await canWrite()).toBe(false);
    } finally {
      await asStaff(admin, "inbox.settings.update", { coachChats: true });
    }
    expect(await canWrite()).toBe(true);
  });

  it("tells the coach once until they read it, and never what it says", async () => {
    const { tess, priya, chatId } = await pair();
    await say(priya, tess.id, "And another thing");
    const told = () =>
      rawSql.all(
        "SELECT * FROM core_notifications WHERE user_id = ? AND type = 'chat.message'",
        tess.id,
      );
    expect(await told()).toHaveLength(1);
    expect(JSON.stringify(await told())).not.toContain(SECRET);
    await asStaff(tess, "chat.markRead", { chatId });
    await say(priya, tess.id, "One more");
    expect(await told()).toHaveLength(2);
  });
});

describe("a child", () => {
  it("has no chat, and nobody can start one with them, coach included", async () => {
    const tess = await coach("Tess Walker");
    const year = new Date().getUTCFullYear();
    const leo = await customer("Leo Nair", `${year - 9}-02-01`);
    const teen = await customer("Ruby Lane", `${year - 17}-12-31`);
    for (const child of [leo, teen]) {
      await looksAfter(tess, child);
      expect(await asPerson(child, "chat.mine")).toEqual({
        refusal: "age",
        business: null,
        people: [],
      });
      expect((await refusal(say(child, "business"))).details).toMatchObject({ reason: "age" });
      expect((await refusal(say(child, tess.id))).details).toMatchObject({ reason: "age" });
      expect(
        (await refusal(asStaff(tess, "chat.send", { to: child.personId, key: key(), words: "Hi" })))
          .code,
      ).toBe("not_found");
      expect((await asStaff(tess, "chat.list", { personId: child.personId })).chats).toEqual([]);
    }
  });

  it("who is found to be one later has theirs shut", async () => {
    const { tess, priya, chatId } = await pair();
    const gym = await say(priya, "business");
    await invokeByName(
      "person.birthDate.set",
      { personId: priya.personId, birthDate: `${new Date().getUTCFullYear() - 12}-01-01` },
      context(admin),
    );
    expect((await refusal(asStaff(tess, "chat.get", { chatId }))).code).toBe("not_found");
    expect((await refusal(asPerson(priya, "chat.get", { chatId }))).code).toBe("not_found");
    expect(
      (await refusal(asStaff(admin, "message.send", { id: gym.chatId, key: key(), words: "Hi" })))
        .details,
    ).toMatchObject({ reason: "age" });
  });
});

describe("an admin", () => {
  it("opens one for a reason both people read, for a day, and every read is kept", async () => {
    const { tess, priya, chatId } = await pair();
    const reason = "Priya asked us to look at what was said";
    expect(
      (await asStaff(admin, "chat.between", { personId: priya.personId })).chats,
    ).toMatchObject([{ chatId, with: "Tess Walker", openUntil: null }]);
    expect((await refusal(asStaff(admin, "chat.readOpened", { chatId }))).code).toBe("not_found");
    expect((await refusal(asStaff(tess, "chat.open", { chatId, reason }))).code).toBe("forbidden");
    await asStaff(admin, "chat.open", { chatId, reason });
    expect((await refusal(asStaff(admin, "chat.open", { chatId, reason }))).code).toBe("conflict");
    expect((await asStaff(admin, "chat.readOpened", { chatId })).messages[0].words).toBe(SECRET);
    // Theirs alone: another admin reads nothing.
    expect((await refusal(asStaff(other, "chat.readOpened", { chatId }))).code).toBe("not_found");
    for (const seen of [
      await asPerson(priya, "chat.get", { chatId }),
      await asStaff(tess, "chat.get", { chatId }),
    ]) {
      expect(seen.openings).toMatchObject([{ name: "admin user", reason }]);
    }
    const audit = await auditRows("chat.readOpened", admin.id);
    expect(audit.length).toBeGreaterThan(0);
    expect(JSON.stringify(audit)).not.toContain(SECRET);
    await asStaff(admin, "chat.endOpening", { chatId });
    expect((await refusal(asStaff(admin, "chat.readOpened", { chatId }))).code).toBe("not_found");
    await asStaff(admin, "chat.open", { chatId, reason });
    await rawSql.run(
      "UPDATE core_chat_opening SET ends_at = now() - interval '1 minute' WHERE conversation_id = ?",
      chatId,
    );
    expect((await refusal(asStaff(admin, "chat.readOpened", { chatId }))).code).toBe("not_found");
  });

  it("can't open their own that way", async () => {
    const priya = await customer("Priya Nair");
    await invokeByName("carer.set", { personId: priya.personId, userId: other.id }, context(admin));
    const sent = await say(priya, other.id);
    expect(
      (
        await refusal(
          asStaff(other, "chat.open", { chatId: sent.chatId, reason: "Just checking it" }),
        )
      ).code,
    ).toBe("invalid_input");
  });

  it("reads what was reported, those words alone, and says it is done", async () => {
    const { tess, priya, chatId } = await pair();
    const rude = await asStaff(tess, "chat.send", {
      to: priya.personId,
      key: key(),
      words: "Something unkind",
    });
    await say(priya, tess.id, "That was unkind");
    const { reportId } = await asPerson(priya, "chat.report", {
      chatId,
      messageId: rude.id,
      note: "Please look",
    });
    const find = async (who = admin) =>
      (await asStaff(who, "chat.reports")).reports.find((r: Any) => r.id === reportId);
    expect(await find()).toMatchObject({
      person: "Priya Nair",
      staff: "Tess Walker",
      by: "person",
      note: "Please look",
      messages: [{ from: "Tess", words: "Something unkind", reported: true }],
    });
    expect((await refusal(asStaff(tess, "chat.reports"))).code).toBe("forbidden");
    await asStaff(admin, "chat.answerReport", { reportId });
    expect(await find()).toBeUndefined();
    const more = await asPerson(priya, "chat.report", { chatId, messageId: rude.id, include: 5 });
    const [again] = (await asStaff(admin, "chat.reports")).reports.filter(
      (r: Any) => r.id === more.reportId,
    );
    expect(again.messages.map((m: Any) => m.words)).toEqual([SECRET, "Something unkind"]);
  });

  it("never tells the admin a report is about, and says so where nobody else could read it", async () => {
    const boss = await createUser("admin");
    const priya = await customer("Priya Nair");
    await looksAfter(boss, priya);
    const sent = await asStaff(boss, "chat.send", {
      to: priya.personId,
      key: key(),
      words: "Something unkind",
    });
    const told = async () =>
      (
        await rawSql.all<{ user_id: string }>(
          "SELECT user_id FROM core_notifications WHERE dedupe_key LIKE 'chat.report:%' ORDER BY created_at",
        )
      ).map((row) => row.user_id);
    const before = (await told()).filter((id) => id === boss.id).length;
    const report = (on = sent) =>
      asPerson(priya, "chat.report", { chatId: on.chatId, messageId: on.id });
    const { reportId, readers } = await report();
    expect(readers).toBeGreaterThan(0);
    expect((await told()).filter((id) => id === boss.id)).toHaveLength(before);
    expect(await told()).toContain(admin.id);
    const seenBy = async (who: ActingUser) =>
      (await asStaff(who, "chat.reports")).reports.some((r: Any) => r.id === reportId);
    expect([await seenBy(boss), await seenBy(admin)]).toEqual([false, true]);

    // Everyone else who could read it is away: it is kept, and nobody is told.
    const others = await rawSql.all<{ id: string }>(
      "UPDATE core_user SET deactivated_at = now() WHERE role = 'admin' AND id <> ? AND deactivated_at IS NULL RETURNING id",
      boss.id,
    );
    const count = (await told()).length;
    const alone = await report().finally(() =>
      rawSql.run(
        "UPDATE core_user SET deactivated_at = NULL WHERE id IN (SELECT jsonb_array_elements_text(?::jsonb))",
        JSON.stringify(others.map((one) => one.id)),
      ),
    );
    expect(alone.readers).toBe(0);
    expect(await told()).toHaveLength(count);
  });

  it("reading a chat is not a change to it", async () => {
    const { tess, chatId } = await pair();
    const version = async () =>
      (
        await rawSql.all<{ version: number }>(
          "SELECT version FROM core_conversation WHERE id = ?",
          chatId,
        )
      )[0]?.version;
    const before = await version();
    await asStaff(tess, "chat.markRead", { chatId });
    expect(await version()).toBe(before);
  });
});

describe("the database", () => {
  it("keeps a private chat's messages private to its account, and linked to nothing", async () => {
    const { tess, priya, chatId, messageId } = await pair();
    const refused = (query: string, ...values: string[]) =>
      expect(rawSql.run(query, ...values), query).rejects.toThrow(/core_activity_direct/);
    await refused("UPDATE core_activity SET private_to = NULL WHERE id = ?", messageId);
    await refused(
      "UPDATE core_conversation SET kind = 'app', with_user_id = NULL WHERE id = ?",
      chatId,
    );
    await refused(
      "INSERT INTO core_activity_links (activity_id, object_type, record_id) VALUES (?, 'person', ?)",
      messageId,
      priya.personId,
    );
    expect(tess.id).toBeTruthy();
  });
});

describe("the person's record", () => {
  it("merged, leaves one chat with each side, with everything said in both", async () => {
    const { tess, priya, chatId } = await pair();
    const twin = await customer("Priya N");
    await looksAfter(tess, twin);
    await say(twin, tess.id, "From my old account");
    await say(twin, "business", "Hello from the old one");
    await invokeByName(
      "person.merge",
      { survivorId: priya.personId, mergedId: twin.personId },
      context(admin),
    );
    const mine = await asPerson(priya, "chat.mine");
    expect(mine.people).toHaveLength(1);
    expect(mine.business.last.words).toBe("Hello from the old one");
    const page = await asPerson(priya, "chat.get", { chatId });
    expect(page.messages.map((m: Any) => m.words)).toEqual(["From my old account", SECRET]);
  });

  it("erased, takes every chat of theirs with it", async () => {
    const { priya, chatId } = await pair();
    const gym = await say(priya, "business", SECRET);
    await invokeByName("person.erase", { id: priya.personId }, context(admin));
    for (const id of [chatId, gym.chatId]) {
      expect(await rawSql.all("SELECT id FROM core_conversation WHERE id = ?", id)).toEqual([]);
      expect(
        await rawSql.all("SELECT id FROM core_activity WHERE conversation_id = ?", id),
      ).toEqual([]);
    }
  });
});

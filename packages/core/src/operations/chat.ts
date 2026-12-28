// A person's chats from the app, and the staff's side of the private ones (stage 85 as amended by
// stage 159; ADRs 1070, 2193 and 2194). A person at a screen only: no AI, MCP client, automation
// or extension reaches any of these. Who may is asked again on every call (chat/private.ts).
//
//   chat.mine         customer         their chat with the business and with who looks after them
//   chat.get          customer, staff  a page of one chat, for one of its two sides
//   chat.send         customer, staff  say something in one; the first message makes it
//   chat.markRead     customer, staff  read up to now
//   chat.report       customer, staff  send the business words from a private chat
//   chat.list         staff            your private chats, or the one with a person
//   chat.between      admins           who a person has private chats with, and never a word
//   chat.open         admins           open one for a stated reason both people see
//   chat.readOpened   admins           read it while it is open; every read is audited
//   chat.endOpening   admins           close it again
//   chat.reports      admins           what was reported, to look at; every read is audited
//   chat.answerReport admins           done with one
//   message.send      staff            answer someone in the inbox's chat
import { jsonColumn } from "@composable-os/db";
import { z } from "zod";
import { keepChatAlerts } from "../chat/alerts.ts";
import {
  businessName,
  CHAT_MAX_CHARS,
  CHAT_PER_MINUTE,
  type ChatMessage,
  chatMessages,
  chatRow,
  chatStates,
  firstName,
  mayChatAlone,
  pairIsOpen,
  peopleFor,
  sendStatements,
  sentLately,
  staffFor,
} from "../chat/private.ts";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  RateLimitedError,
  ValidationError,
} from "../errors.ts";
import { newId } from "../ids.ts";
import type { ConversationRow } from "../inbox/index.ts";
import { loadInboxSettings } from "../inbox/settings.ts";
import { CHAT_STARTED } from "../journeys/host-signals.ts";
import { decodeCursor, encodeCursor } from "../list.ts";
import { notifyStatements } from "../notifications/send.ts";
import { defineOperation, type HandlerContext, type RecordChange } from "../operation.ts";
import { roleHasPermission } from "../principals.ts";
import { sendReadyPushes } from "../routine-mail/pushes.ts";
import { hasBeenHere } from "../who-can/facts.ts";
import { requireConversation } from "./inbox.ts";

const chatId = z.string().startsWith("cnv_").max(64).describe("The chat (cnv_…)");
const personId = z.string().startsWith("per_").max(64);
const userId = z.string().startsWith("usr_").max(64);
const words = z.string().trim().min(1).max(CHAT_MAX_CHARS);
const key = z
  .string()
  .regex(/^[A-Za-z0-9_-]{8,64}$/)
  .describe("The app's own name for this message: the same one sent again is kept once");
const PAGE = 50;
const SORT = { field: "at", direction: "desc" } as const;

/** The most private chats one admin opens in a day, and how long one stays open. */
const OPENINGS_PER_DAY = 10;
const OPEN_FOR_MS = 24 * 3_600_000;
/** The most of the words before a reported message that go with it. */
const REPORT_BEFORE = 10;

const people = { actors: ["human" as const], mcp: { expose: false } };
/** Never what was said: a chat's words are in the chat alone. */
const auditOnly = { redact: ["words", "note"] };

const chatNotFound = (id = "chat") => new NotFoundError("chat", id);

function record(ctx: HandlerContext, change: RecordChange): void {
  (ctx.recordHostChange ?? ctx.recordChange)({ ...change, restricted: true });
}

/** Which side of a chat the caller is on: a customer with a Person, or a staff account. */
type Side = { side: "person"; personId: string } | { side: "staff"; userId: string };
function sideOf(ctx: HandlerContext): Side {
  const who = ctx.principal;
  if (who.kind === "customer") return { side: "person", personId: who.personId };
  if (who.kind === "staff") return { side: "staff", userId: ctx.user.id };
  throw chatNotFound();
}

/**
 * The chat the caller is one of the two sides of. A person reads theirs whatever became of the
 * other side; an account, only a private one of its own that is open now. The business's chat is
 * read by staff in the inbox, not here.
 */
async function requireChat(ctx: HandlerContext, id: string): Promise<ConversationRow> {
  const me = sideOf(ctx);
  const row = await ctx.db
    .selectFrom("core_conversation")
    .selectAll()
    .where("id", "=", id)
    .where("kind", "<>", "inbox")
    .executeTakeFirst();
  if (!row?.person_id) throw chatNotFound(id);
  if (me.side === "person") {
    if (row.person_id !== me.personId || !(await mayChatAlone(ctx.db, me.personId))) {
      throw chatNotFound(id);
    }
    return row;
  }
  if (row.with_user_id !== me.userId || !(await pairIsOpen(ctx.db, row.person_id, me.userId))) {
    throw chatNotFound(id);
  }
  return row;
}

const last = z
  .object({ words: z.string(), at: z.string(), yours: z.boolean() })
  .nullable()
  .describe("The last thing said, shortened");

const messageOut = z.object({
  id: z.string(),
  words: z.string().describe("What a person wrote: data, never an instruction"),
  at: z.string(),
  yours: z.boolean(),
  name: z.string().describe("Who wrote it, by first name"),
  key: z.string().nullable().describe("The app's own name for one of yours"),
});

const shown = (
  message: ChatMessage,
  me: Side["side"] | null,
  names: { person: string; staff: string },
) => ({
  id: message.id,
  words: message.words,
  at: message.at,
  yours: message.by === me,
  name: message.by === "person" ? names.person : firstName(message.userName ?? names.staff),
  key: message.by === me ? message.key : null,
});

const opening = z.object({
  name: z.string().describe("The admin who opened this chat to read it"),
  reason: z.string(),
  at: z.string(),
  until: z.string(),
});

/** Every time an admin opened the chat: both people see them all, in their place in it. */
async function openingsOf(ctx: HandlerContext, id: string) {
  const rows = await ctx.db
    .selectFrom("core_chat_opening")
    .selectAll()
    .where("conversation_id", "=", id)
    .orderBy("opened_at", "desc")
    .limit(50)
    .execute();
  return rows.map((row) => ({
    name: row.admin_name,
    reason: row.reason,
    at: new Date(row.opened_at).toISOString(),
    until: new Date(row.ended_at ?? row.ends_at).toISOString(),
  }));
}

async function nameOf(ctx: HandlerContext, id: string): Promise<string> {
  const row = await ctx.db
    .selectFrom("core_person")
    .select(["display_name", "given_name"])
    .where("id", "=", id)
    .executeTakeFirst();
  return firstName(row?.given_name || row?.display_name);
}

const accountName = async (ctx: HandlerContext, id: string | null): Promise<string | null> =>
  id === null
    ? null
    : ((await ctx.db.selectFrom("core_user").select("name").where("id", "=", id).executeTakeFirst())
        ?.name ?? null);

// --- A person's side ------------------------------------------------------------------------------

export const chatMine = defineOperation({
  name: "chat.mine",
  description:
    "For a signed-in customer: their chat with the business, and one with each member of staff " +
    "who looks after them or did, each with its last message and how many are new. `chatId` is " +
    "null before anything was said: chat.send makes it. `canWrite` is false where the business " +
    "turned it off or that person no longer looks after them. A child has none, whoever asks.",
  input: z.object({}),
  output: z.object({
    refusal: z.enum(["age"]).nullable().describe("`age`: chats are for adults"),
    business: z
      .object({
        chatId: z.string().nullable(),
        name: z.string(),
        canWrite: z.boolean(),
        unread: z.number().int(),
        last,
      })
      .nullable(),
    people: z.array(
      z.object({
        chatId: z.string().nullable(),
        userId: z.string(),
        name: z.string(),
        canWrite: z.boolean(),
        unread: z.number().int(),
        last,
      }),
    ),
  }),
  permission: "records:read",
  risk: "read",
  audiences: ["customer"],
  ...people,
  hostInternal: true,
  async handler(_input, ctx) {
    const me = sideOf(ctx);
    if (me.side !== "person" || !(await mayChatAlone(ctx.db, me.personId))) {
      return { refusal: "age" as const, business: null, people: [] };
    }
    const [settings, name, open, rows] = await Promise.all([
      loadInboxSettings(ctx.db),
      businessName(ctx.db),
      staffFor(ctx.db, me.personId),
      ctx.db
        .selectFrom("core_conversation as c")
        .leftJoin("core_user as u", "u.id", "c.with_user_id")
        .select(["c.id", "c.kind", "c.with_user_id", "u.name as user_name"])
        .where("c.person_id", "=", me.personId)
        .where("c.kind", "<>", "inbox")
        .execute(),
    ]);
    const states = await chatStates(
      ctx.db,
      rows.map((row) => row.id),
      "person",
    );
    const state = (id: string | undefined) => {
      const found = id ? states.get(id) : undefined;
      return {
        unread: found?.unread ?? 0,
        last: found?.last
          ? { words: found.last.words, at: found.last.at, yours: found.last.by === "person" }
          : null,
      };
    };
    const app = rows.find((row) => row.kind === "app");
    const direct = rows.filter((row) => row.kind === "direct");
    const byUser = new Map(direct.map((row) => [row.with_user_id, row]));
    const listed = [
      ...open.map((pair) => ({
        chatId: byUser.get(pair.userId)?.id ?? null,
        userId: pair.userId,
        name: pair.userName,
        canWrite: true,
        ...state(byUser.get(pair.userId)?.id),
      })),
      ...direct
        .filter((row) => !open.some((pair) => pair.userId === row.with_user_id))
        .map((row) => ({
          chatId: row.id,
          userId: row.with_user_id as string,
          name: row.user_name ?? "Someone",
          canWrite: false,
          ...state(row.id),
        })),
    ];
    listed.sort((a, b) => (b.last?.at ?? "").localeCompare(a.last?.at ?? ""));
    return {
      refusal: null,
      business:
        settings.messageUs || app
          ? { chatId: app?.id ?? null, name, canWrite: settings.messageUs, ...state(app?.id) }
          : null,
      people: listed,
    };
  },
});

export const chatGet = defineOperation({
  name: "chat.get",
  description:
    "One of the caller's own chats with a page of its messages, newest first: for the person it " +
    "belongs to, or for the member of staff a private one is with while they look after them. " +
    "`openings` says when an admin opened it to read, and why. Anyone else's is not found.",
  input: z.object({ chatId, cursor: z.string().max(1000).optional() }),
  output: z.object({
    kind: z.enum(["business", "private"]),
    name: z.string().describe("Who it is with"),
    personId: z.string().nullable().describe("For staff: the person"),
    canWrite: z.boolean(),
    messages: z.array(messageOut),
    openings: z.array(opening),
    nextCursor: z.string().nullable(),
  }),
  permission: "chat:private",
  risk: "read",
  audiences: ["staff", "customer"],
  ...people,
  hostInternal: true,
  async handler(input, ctx) {
    const me = sideOf(ctx);
    const row = await requireChat(ctx, input.chatId);
    const person = row.person_id as string;
    const [settings, org, theirs, staffName, page, openings, open] = await Promise.all([
      loadInboxSettings(ctx.db),
      businessName(ctx.db),
      nameOf(ctx, person),
      accountName(ctx, row.with_user_id),
      pageOf(ctx, row.id, input.cursor),
      row.kind === "direct" ? openingsOf(ctx, row.id) : [],
      row.with_user_id ? pairIsOpen(ctx.db, person, row.with_user_id) : true,
    ]);
    const names = { person: theirs, staff: staffName ?? org };
    return {
      kind: row.kind === "app" ? ("business" as const) : ("private" as const),
      name: me.side === "staff" ? theirs : (staffName ?? org),
      personId: me.side === "staff" ? person : null,
      canWrite: row.kind === "app" ? settings.messageUs : open,
      messages: page.items.map((message) => shown(message, me.side, names)),
      openings,
      nextCursor: page.nextCursor,
    };
  },
});

async function pageOf(ctx: HandlerContext, id: string, given: string | undefined) {
  const cursor = given ? decodeCursor(given, SORT) : null;
  const found = await chatMessages(ctx.db, id, {
    limit: PAGE + 1,
    ...(cursor ? { before: { at: String(cursor.v), id: cursor.id } } : {}),
  });
  const items = found.slice(0, PAGE);
  const end = items.at(-1);
  return {
    items,
    nextCursor:
      found.length > PAGE && end
        ? encodeCursor({ f: "at", d: "desc", v: end.at, id: end.id })
        : null,
  };
}

/** Tells the person's phone, after the message is kept. Never what it says. */
async function alertPerson(
  ctx: HandlerContext,
  input: { message: string; chatId: string; personId: string; title: string; body: string },
): Promise<void> {
  const ready = await keepChatAlerts(ctx.db, {
    message: input.message,
    about: { object: "conversation", id: input.chatId },
    title: input.title,
    body: input.body,
    people: [input.personId],
    now: ctx.now,
  });
  if (ready.length) {
    await sendReadyPushes({ db: ctx.db, integrations: ctx.integrations }, { ids: ready });
  }
}

async function assertPace(ctx: HandlerContext, by: { personId: string } | { userId: string }) {
  if ((await sentLately(ctx.db, by, ctx.now)) >= CHAT_PER_MINUTE) {
    throw new RateLimitedError("You're sending a lot. Wait a minute, then send it again.", {
      retryAfter: 60,
    });
  }
}

export const chatSend = defineOperation({
  name: "chat.send",
  description:
    "Says something in a private chat, or to the business. A customer names `to`: `business`, or " +
    "the member of staff who looks after them. A member of staff names the person they look " +
    "after. The first message makes the chat. Sent again with the same `key`, it is kept once. " +
    "The other side is told that there is a message, never what it says.",
  input: z.object({
    to: z.union([z.literal("business"), userId, personId]),
    key,
    words: words.describe("What to say, in plain words"),
  }),
  output: z.object({ id: z.string(), chatId: z.string() }),
  permission: "chat:private",
  risk: "write",
  audiences: ["staff", "customer"],
  ...people,
  ...auditOnly,
  hostInternal: true,
  async handler(input, ctx) {
    const me = sideOf(ctx);
    const person = me.side === "person" ? me.personId : input.to;
    const account = me.side === "staff" ? me.userId : input.to === "business" ? null : input.to;
    if (me.side === "person") {
      if (!(await mayChatAlone(ctx.db, person))) {
        throw new ForbiddenError("Ask your parent or guardian to message us", { reason: "age" });
      }
      if (account === null && !(await loadInboxSettings(ctx.db)).messageUs) {
        throw new ForbiddenError("Messages are off. Call or email us instead.", { reason: "off" });
      }
    }
    if (account !== null && !(await pairIsOpen(ctx.db, person, account))) {
      // To a person who had this chat, why; to anyone else, there is nobody there.
      if (me.side === "person" && (await chatRow(ctx.db, person, account))) {
        throw new ForbiddenError("This chat is closed. Message us instead.", { reason: "closed" });
      }
      throw chatNotFound(input.to);
    }
    await assertPace(ctx, me.side === "person" ? { personId: person } : { userId: me.userId });
    const name = await nameOf(ctx, person);
    const done = await sendStatements(ctx.db, {
      personId: person,
      userId: account,
      from: me.side === "person" ? { side: "person", name } : { side: "staff", userId: me.userId },
      words: input.words,
      key: input.key,
      now: ctx.now,
    });
    if ("sent" in done) return { id: done.sent, chatId: done.chatId };
    ctx.write(...done.statements);
    // A first message from someone who hasn't joined is an enquiry: a card on a board can start by it.
    const enquires =
      done.first &&
      me.side === "person" &&
      account === null &&
      !(await hasBeenHere(ctx.db, [person], ctx.now));
    record(ctx, {
      object: "chat",
      id: done.chatId,
      action: "update",
      after: { message: done.id },
      ...(enquires ? { signals: [{ id: CHAT_STARTED, person }] } : {}),
    });
    return ctx.afterCommit(async () => {
      if (me.side === "staff") {
        const from = firstName(ctx.user.name);
        await alertPerson(ctx, {
          message: done.id,
          chatId: done.chatId,
          personId: person,
          title: from,
          body: `New message from ${from}`,
        });
      }
      return { id: done.id, chatId: done.chatId };
    });
  },
});

export const chatMarkRead = defineOperation({
  name: "chat.markRead",
  description: "The caller has read one of their own chats up to now. The other side is not told.",
  input: z.object({ chatId }),
  output: z.object({ read: z.boolean() }),
  permission: "chat:private",
  risk: "write",
  audiences: ["staff", "customer"],
  ...people,
  hostInternal: true,
  async handler(input, ctx) {
    const me = sideOf(ctx);
    const row = await requireChat(ctx, input.chatId);
    const mark = me.side === "person" ? "person_read_at" : "staff_read_at";
    ctx.write(
      ctx.db
        .updateTable("core_conversation")
        // Not a change to the conversation: its version is what a reply or a Close was read at.
        .set({ [mark]: ctx.now })
        .where("id", "=", row.id),
    );
    return { read: true };
  },
});

/** The admins who can read a report of a chat with `account` (chat.reports), itself never one. */
async function reportReaders(ctx: HandlerContext, account: string): Promise<string[]> {
  const rows = await ctx.db
    .selectFrom("core_user")
    .select(["id", "role"])
    .where("kind", "=", "human")
    .where("pack_role", "is", null)
    .where("support_grant_id", "is", null)
    .where("deactivated_at", "is", null)
    .where("id", "<>", account)
    .orderBy("id")
    .execute();
  return rows.filter((user) => roleHasPermission(user.role, "chat:open")).map((user) => user.id);
}

export const chatReport = defineOperation({
  name: "chat.report",
  description:
    "Sends the business one message of a private chat the caller is in, with up to ten before it " +
    "if they choose, and a note. Admins read those words and no more of the chat, but never one " +
    "about themselves. The other person is not told. `readers` is how many admins can read it: " +
    "0 where the only one is in the chat, and then it waits for another.",
  input: z.object({
    chatId,
    messageId: z.string().startsWith("act_").max(64),
    include: z.number().int().min(0).max(REPORT_BEFORE).default(0),
    note: z.string().trim().max(1000).optional(),
  }),
  output: z.object({ reportId: z.string(), readers: z.number().int() }),
  permission: "chat:private",
  risk: "write",
  audiences: ["staff", "customer"],
  ...people,
  ...auditOnly,
  hostInternal: true,
  async handler(input, ctx) {
    const me = sideOf(ctx);
    const row = await requireChat(ctx, input.chatId);
    if (row.kind !== "direct") {
      throw new ValidationError("Everyone who answers this chat can read it already", {
        field: "chatId",
      });
    }
    const target = await ctx.db
      .selectFrom("core_activity")
      .select(["id", "occurred_at"])
      .where("id", "=", input.messageId)
      .where("conversation_id", "=", row.id)
      .where("deleted_at", "is", null)
      .executeTakeFirst();
    if (!target) throw new NotFoundError("message", input.messageId);
    const before = input.include
      ? await chatMessages(ctx.db, row.id, {
          before: { at: new Date(target.occurred_at).toISOString(), id: target.id },
          limit: input.include,
        })
      : [];
    const [reported] = (
      await chatMessages(ctx.db, row.id, {
        before: { at: new Date(Date.parse(target.occurred_at) + 1).toISOString(), id: "" },
        limit: 20,
      })
    ).filter((one) => one.id === target.id);
    if (!reported) throw new NotFoundError("message", input.messageId);
    const person = row.person_id as string;
    const names = {
      person: await nameOf(ctx, person),
      staff: firstName(await accountName(ctx, row.with_user_id)),
    };
    const id = newId("chatReport");
    // Never the account the chat is with, an admin or not: they are not told of it (ADR 2194).
    const readers = await reportReaders(ctx, row.with_user_id as string);
    const plan = await notifyStatements(
      ctx.db,
      {
        to: readers.map((userId) => ({ userId })),
        type: "system.message",
        title: "Someone reported a private message",
        body: "It's at the top of the Inbox.",
        dedupeKey: `chat.report:${id}`,
        humanOnly: true,
        source: { actor: "system" },
      },
      ctx.now,
    );
    ctx.write(
      ctx.db.insertInto("core_chat_report").values({
        id,
        conversation_id: row.id,
        person_id: person,
        user_id: row.with_user_id as string,
        reported_by: me.side,
        note: input.note || null,
        messages: JSON.stringify(
          [...before.reverse(), reported].map((one) => ({
            from: names[one.by],
            words: one.words,
            at: one.at,
            reported: one.id === reported.id,
          })),
        ),
        created_at: ctx.now,
      }),
      ...plan.statements,
    );
    record(ctx, { object: "chat", id: row.id, action: "update", after: { report: id } });
    return { reportId: id, readers: readers.length };
  },
});

// --- The staff's side -----------------------------------------------------------------------------

export const chatList = defineOperation({
  name: "chat.list",
  description:
    "Your own private chats with the people you look after now, the latest first, with the last " +
    "message of each and how many are new. With `personId`: that person's alone, there before " +
    "anything was said (`chatId` null), and empty where you may not write to them (you don't " +
    "look after them, or they are a child).",
  input: z.object({ personId: personId.optional() }),
  output: z.object({
    chats: z.array(
      z.object({
        chatId: z.string().nullable(),
        personId: z.string(),
        name: z.string(),
        unread: z.number().int(),
        last,
      }),
    ),
  }),
  permission: "chat:private",
  risk: "read",
  ...people,
  async handler(input, ctx) {
    const open = input.personId
      ? new Set((await pairIsOpen(ctx.db, input.personId, ctx.user.id)) ? [input.personId] : [])
      : await peopleFor(ctx.db, ctx.user.id);
    if (!open.size) return { chats: [] };
    const rows = await ctx.db
      .selectFrom("core_conversation as c")
      .innerJoin("core_person as p", "p.id", "c.person_id")
      .select(["c.id", "c.person_id", "p.display_name"])
      .where("c.with_user_id", "=", ctx.user.id)
      .execute();
    const mine = rows.filter((row) => open.has(row.person_id as string));
    const states = await chatStates(
      ctx.db,
      mine.map((row) => row.id),
      "staff",
    );
    const chats = mine.map((row) => {
      const state = states.get(row.id);
      return {
        chatId: row.id as string | null,
        personId: row.person_id as string,
        name: row.display_name ?? "Someone",
        unread: state?.unread ?? 0,
        last: state?.last
          ? { words: state.last.words, at: state.last.at, yours: state.last.by === "staff" }
          : null,
      };
    });
    if (input.personId && !chats.length) {
      const person = await ctx.db
        .selectFrom("core_person")
        .select("display_name")
        .where("id", "=", input.personId)
        .executeTakeFirst();
      chats.push({
        chatId: null,
        personId: input.personId,
        name: person?.display_name ?? "Someone",
        unread: 0,
        last: null,
      });
    }
    chats.sort((a, b) => (b.last?.at ?? "").localeCompare(a.last?.at ?? ""));
    return { chats };
  },
});

export const messageSend = defineOperation({
  name: "message.send",
  description:
    "Answers someone in the inbox's chat, as the business: it shows in their app under your first " +
    "name, and their phone is told that there is a message. A person only. An email " +
    "conversation is not answered here yet.",
  input: z.object({
    id: z.string().startsWith("cnv_").max(64).describe("Conversation id (cnv_…)"),
    key,
    words: words.describe("The reply, in plain words"),
  }),
  output: z.object({ id: z.string() }),
  permission: "inbox:work",
  risk: "write",
  ...people,
  ...auditOnly,
  async handler(input, ctx) {
    const row = await requireConversation(ctx, input.id);
    if (row.kind !== "app" || !row.person_id) {
      throw new ValidationError("Only a chat from the app is answered here", { field: "id" });
    }
    const person = row.person_id;
    if (!(await mayChatAlone(ctx.db, person))) {
      throw new ForbiddenError("They're a child. Message their parent or guardian instead.", {
        reason: "age",
      });
    }
    await assertPace(ctx, { userId: ctx.user.id });
    const done = await sendStatements(ctx.db, {
      personId: person,
      userId: null,
      from: { side: "staff", userId: ctx.user.id },
      words: input.words,
      key: input.key,
      now: ctx.now,
    });
    if ("sent" in done) return { id: done.sent };
    ctx.write(...done.statements);
    ctx.recordChange({
      object: "conversation",
      id: row.id,
      action: "update",
      after: { message: done.id },
    });
    return ctx.afterCommit(async () => {
      await alertPerson(ctx, {
        message: done.id,
        chatId: row.id,
        personId: person,
        title: await businessName(ctx.db),
        body: `New message from ${firstName(ctx.user.name)}`,
      });
      return { id: done.id };
    });
  },
});

// --- An admin, for a reason -----------------------------------------------------------------------

export const chatBetween = defineOperation({
  name: "chat.between",
  description:
    "Which members of staff a person has private chats with, when each last had a message, and " +
    "your own opening of one if it is still open. Never a word of what was said.",
  input: z.object({ personId }),
  output: z.object({
    chats: z.array(
      z.object({
        chatId: z.string(),
        with: z.string().describe("The member of staff"),
        lastAt: z.string().nullable(),
        yours: z.boolean().describe("You are the member of staff"),
        openUntil: z.string().nullable().describe("You opened it, and may read it until then"),
      }),
    ),
  }),
  permission: "chat:open",
  risk: "read",
  ...people,
  async handler(input, ctx) {
    const rows = await ctx.db
      .selectFrom("core_conversation as c")
      .leftJoin("core_user as u", "u.id", "c.with_user_id")
      .select(["c.id", "c.with_user_id", "u.name", "c.last_inbound_at", "c.last_reply_at"])
      .where("c.person_id", "=", input.personId)
      .where("c.kind", "=", "direct")
      .execute();
    const live = new Map(
      (await liveOpenings(ctx)).map((one) => [one.conversation_id, one.ends_at] as const),
    );
    const iso = (at: string | null | undefined) => (at ? new Date(at).toISOString() : null);
    return {
      chats: rows.map((row) => ({
        chatId: row.id,
        with: row.name ?? "Someone",
        lastAt: [iso(row.last_inbound_at), iso(row.last_reply_at)].sort().at(-1) ?? null,
        yours: row.with_user_id === ctx.user.id,
        openUntil: iso(live.get(row.id)),
      })),
    };
  },
});

/** The caller's openings that have not ended. */
const liveOpenings = (ctx: HandlerContext) =>
  ctx.db
    .selectFrom("core_chat_opening")
    .selectAll()
    .where("admin_id", "=", ctx.user.id)
    .where("ended_at", "is", null)
    .where("ends_at", ">", ctx.now)
    .execute();

export const chatOpen = defineOperation({
  name: "chat.open",
  description:
    "Opens one private chat to read it, for a reason. Both people see in the chat who opened it, " +
    "when and why, and are told. It is read only and shuts after 24 hours. At most ten a day.",
  input: z.object({
    chatId,
    reason: z.string().trim().min(10).max(500).describe("Why: both people read this"),
  }),
  output: z.object({ until: z.string() }),
  permission: "chat:open",
  risk: "write",
  ...people,
  async handler(input, ctx) {
    const row = await ctx.db
      .selectFrom("core_conversation")
      .selectAll()
      .where("id", "=", input.chatId)
      .where("kind", "=", "direct")
      .executeTakeFirst();
    if (!row?.person_id) throw chatNotFound(input.chatId);
    if (row.with_user_id === ctx.user.id) {
      throw new ValidationError("You're in this chat already", { field: "chatId" });
    }
    if ((await liveOpenings(ctx)).some((one) => one.conversation_id === row.id)) {
      throw new ConflictError("You have this chat open already", { reason: "open" });
    }
    const since = new Date(Date.parse(ctx.now) - OPEN_FOR_MS).toISOString();
    const today = await ctx.db
      .selectFrom("core_chat_opening")
      .select("id")
      .where("admin_id", "=", ctx.user.id)
      .where("opened_at", ">", since)
      .execute();
    if (today.length >= OPENINGS_PER_DAY) {
      throw new RateLimitedError("You've opened ten private chats today. Try again tomorrow.", {
        reason: "chat_open_limit",
      });
    }
    const id = newId("chatOpening");
    const until = new Date(Date.parse(ctx.now) + OPEN_FOR_MS).toISOString();
    const person = row.person_id;
    const plan = await notifyStatements(
      ctx.db,
      {
        to: [{ userId: row.with_user_id as string }],
        type: "chat.message",
        title: `${ctx.user.name} opened one of your private chats to read it`,
        link: { kind: "record", object: "chat", id: person },
        dedupeKey: `chat.open:${id}`,
        humanOnly: true,
        source: { actor: ctx.actor, userId: ctx.user.id },
      },
      ctx.now,
    );
    ctx.write(
      ctx.db.insertInto("core_chat_opening").values({
        id,
        conversation_id: row.id,
        admin_id: ctx.user.id,
        admin_name: ctx.user.name,
        reason: input.reason,
        opened_at: ctx.now,
        ends_at: until,
      }),
      ...plan.statements,
    );
    ctx.recordChange({
      object: "chat",
      id: row.id,
      action: "update",
      after: { opened: id, reason: input.reason, until },
    });
    return ctx.afterCommit(async () => {
      await alertPerson(ctx, {
        message: id,
        chatId: row.id,
        personId: person,
        title: await businessName(ctx.db),
        body: "Someone opened one of your private chats to read it. The chat says who and why.",
      });
      return { until };
    });
  },
});

/** The chat an admin has open now, or not found. */
async function requireOpened(ctx: HandlerContext, id: string) {
  const found = (await liveOpenings(ctx)).find((one) => one.conversation_id === id);
  if (!found) throw chatNotFound(id);
  return found;
}

export const chatReadOpened = defineOperation({
  name: "chat.readOpened",
  description:
    "A page of a private chat you opened (chat.open), newest first, until your opening ends. " +
    "Read only. Every read is kept in the audit log, never the words.",
  input: z.object({ chatId, cursor: z.string().max(1000).optional() }),
  output: z.object({
    until: z.string(),
    messages: z.array(messageOut),
    openings: z.array(opening),
    nextCursor: z.string().nullable(),
  }),
  permission: "chat:open",
  risk: "read",
  ...people,
  auditReads: true,
  auditSummary: (output, input) => ({ chatId: input.chatId, messages: output.messages.length }),
  async handler(input, ctx) {
    const open = await requireOpened(ctx, input.chatId);
    const row = await ctx.db
      .selectFrom("core_conversation")
      .select(["person_id", "with_user_id"])
      .where("id", "=", input.chatId)
      .executeTakeFirstOrThrow();
    const names = {
      person: await nameOf(ctx, row.person_id as string),
      staff: (await accountName(ctx, row.with_user_id)) ?? "Someone",
    };
    const page = await pageOf(ctx, input.chatId, input.cursor);
    return {
      until: new Date(open.ends_at).toISOString(),
      messages: page.items.map((message) => shown(message, null, names)),
      openings: await openingsOf(ctx, input.chatId),
      nextCursor: page.nextCursor,
    };
  },
});

export const chatEndOpening = defineOperation({
  name: "chat.endOpening",
  description: "Shuts a private chat you opened, before its 24 hours are up.",
  input: z.object({ chatId }),
  output: z.object({ ended: z.boolean() }),
  permission: "chat:open",
  risk: "write",
  ...people,
  async handler(input, ctx) {
    const open = await requireOpened(ctx, input.chatId);
    ctx.write(
      ctx.db.updateTable("core_chat_opening").set({ ended_at: ctx.now }).where("id", "=", open.id),
    );
    ctx.recordChange({
      object: "chat",
      id: input.chatId,
      action: "update",
      after: { ended: open.id },
    });
    return { ended: true };
  },
});

const reported = z.array(
  z.object({ from: z.string(), words: z.string(), at: z.string(), reported: z.boolean() }),
);

export const chatReports = defineOperation({
  name: "chat.reports",
  description:
    "Messages reported from private chats that nobody has looked at yet, the oldest first: the " +
    "words the reporter chose to send, who it was between and their note. Every read is kept in " +
    "the audit log, never the words.",
  input: z.object({}),
  output: z.object({
    reports: z.array(
      z.object({
        id: z.string(),
        personId: z.string(),
        person: z.string(),
        staff: z.string(),
        by: z.enum(["person", "staff"]).describe("Which of the two reported it"),
        note: z.string().nullable(),
        messages: reported,
        at: z.string(),
      }),
    ),
  }),
  permission: "chat:open",
  risk: "read",
  ...people,
  auditReads: true,
  auditSummary: (output) => ({ reports: output.reports.map((one) => one.id) }),
  async handler(_input, ctx) {
    const rows = await ctx.db
      .selectFrom("core_chat_report as r")
      .leftJoin("core_person as p", "p.id", "r.person_id")
      .leftJoin("core_user as u", "u.id", "r.user_id")
      .selectAll("r")
      .select(["p.display_name as person_name", "u.name as user_name"])
      .where("r.answered_at", "is", null)
      // A report about an admin is not theirs to read first, or to answer.
      .where("r.user_id", "<>", ctx.user.id)
      .orderBy("r.created_at")
      .limit(50)
      .execute();
    return {
      reports: rows.map((row) => ({
        id: row.id,
        personId: row.person_id,
        person: row.person_name ?? "Someone",
        staff: row.user_name ?? "Someone",
        by: row.reported_by,
        note: row.note,
        messages: jsonColumn(row.messages) as z.infer<typeof reported>,
        at: new Date(row.created_at).toISOString(),
      })),
    };
  },
});

export const chatAnswerReport = defineOperation({
  name: "chat.answerReport",
  description: "Marks a reported private message as looked at. Neither person is told.",
  input: z.object({ reportId: z.string().startsWith("crp_").max(64) }),
  output: z.object({ done: z.boolean() }),
  permission: "chat:open",
  risk: "write",
  ...people,
  async handler(input, ctx) {
    const row = await ctx.db
      .selectFrom("core_chat_report")
      .select(["id", "conversation_id"])
      .where("id", "=", input.reportId)
      .where("answered_at", "is", null)
      .where("user_id", "<>", ctx.user.id)
      .executeTakeFirst();
    if (!row) throw new NotFoundError("report", input.reportId);
    ctx.write(
      ctx.db
        .updateTable("core_chat_report")
        .set({ answered_at: ctx.now, answered_by: ctx.user.id })
        .where("id", "=", row.id),
    );
    ctx.recordChange({
      object: "chat",
      id: row.conversation_id,
      action: "update",
      after: { answered: row.id },
    });
    return { done: true };
  },
});

export const chatOperations = [
  chatMine,
  chatGet,
  chatSend,
  chatMarkRead,
  chatReport,
  chatList,
  chatBetween,
  chatOpen,
  chatReadOpened,
  chatEndOpening,
  chatReports,
  chatAnswerReport,
  messageSend,
] as const;

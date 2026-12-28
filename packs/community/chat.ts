// A group's chat (stage 159, ADR 2190): what its people do in the app, and what the business says
// in it. As with posts (tools.ts), no rule about who reads what is here. Which chats the caller is
// in, which messages they read, that a child is in none, and the name others see are the host's.
//
// `key` is the phone's own name for a message it is sending: one written with no signal is sent
// again until it is answered, and the database keeps it once.
import { defineTool, type ExtensionContext, OpsCallError, z } from "@composable-os/sdk";
import {
  ALERTS,
  CHAT_MARK,
  CHATS,
  GROUP,
  type HostRecord,
  MAX_WORDS,
  MEMBER,
  MESSAGE,
  MESSAGE_LIKE,
  type Page,
} from "./names.ts";
import {
  childrenOf,
  codeOf,
  id,
  isThere,
  mayWrite,
  profileOf,
  standingOf,
  text,
  together,
} from "./tools.ts";

const customer = ["customer"] as const;
const is = (field: string, value: unknown) => ({ field, op: "eq", value });
const mine = (ctx: ExtensionContext, object: string, input: Record<string, unknown> = {}) =>
  ctx.ops.call<Page>("my.list", { object, ...input });
const all = (ctx: ExtensionContext, object: string, input: Record<string, unknown> = {}) =>
  ctx.ops.call<Page>("record.list", { object, ...input });
/** Messages one page holds. */
const PAGE = 50;

const alerts = z.enum(ALERTS);
type Alerts = z.infer<typeof alerts>;
const words = z.string().trim().max(MAX_WORDS);
const photo = z.string().min(1).max(64);
/** Made by the app, one for each message. */
const key = z.string().regex(/^[A-Za-z0-9_-]{8,64}$/);

const said = z.object({
  words: z.string().nullable(),
  photo: z.string().nullable().describe("A picture's id, opened with photo.open"),
  name: z.string().describe('Who said it: "Tom F"'),
  staff: z.boolean().describe("One of the {term:business}'s own people"),
  yours: z.boolean(),
  gone: z.boolean().describe("Taken back by whoever wrote it"),
  at: z.string().nullable(),
});
const message = said.extend({
  id: z.string(),
  key: z.string().nullable().describe("The app's own name for one of yours"),
  removed: z.boolean().describe("Yours, and the {term:business} removed it"),
  answers: z.object({ id: z.string(), name: z.string(), words: z.string().nullable() }).nullable(),
  likes: z.object({ count: z.number(), mine: z.boolean() }),
});

const says = (record: HostRecord): z.infer<typeof said> => {
  const v = record.values;
  return {
    words: text(v.words),
    photo: text(v.photo),
    name: text(v.shownName) ?? "Someone",
    staff: v.kind === "staff",
    yours: Boolean(v.author),
    gone: v.state === "gone",
    at: text(v.createdAt) ?? record.createdAt ?? null,
  };
};

interface ChatState {
  group: string;
  people: number | null;
  /** Somebody is in it for a child. */
  children: boolean;
  unread: number;
  last: string | null;
}

/** The pack's own settings, for the business's side: a customer's tool is told its few by the host. */
async function settingsOf(ctx: ExtensionContext): Promise<Record<string, unknown>> {
  const { items } = await ctx.ops.call<{ items: { values: Record<string, unknown> }[] }>(
    "extensionSettings.list",
    { extension: ctx.extension.id },
  );
  return items[0]?.values ?? {};
}

/**
 * A children's chat (ADR 2191): the business says the group is a children's class's, or somebody is
 * in it for a child. It says so at the top, and photos wait in it.
 */
const forChildren = (group: HostRecord, anyThere: boolean): boolean =>
  group.values.children === true || anyThere;

/** The same, for the business's side, which the host's `circle.chats` does not answer. */
async function isChildrens(ctx: ExtensionContext, group: HostRecord): Promise<boolean> {
  if (forChildren(group, false)) return true;
  const { items } = await all(ctx, MEMBER, {
    filter: {
      and: [is("group", group.id), is("state", "in"), { field: "forChild", op: "is_not_null" }],
    },
    limit: 1,
  });
  return items.length > 0;
}

/** A photo in a children's chat waits for the business to say so (the settings page). */
const mayAddPhotos = (parents: boolean, settings: Record<string, unknown>): boolean =>
  !parents || settings.childrenPhotos === true;

/** The caller's chats as the host counts them, and what they have read and chosen for each. */
export async function chatStates(
  ctx: ExtensionContext,
): Promise<{ chats: ChatState[]; marks: Page }> {
  const marks = await mine(ctx, CHAT_MARK, { limit: 100 });
  const { chats } = await ctx.ops.call<{ chats: ChatState[] }>("circle.chats", {
    object: MESSAGE,
    since: marks.items.flatMap((mark) => {
      const at = text(mark.values.readAt);
      return at ? [{ group: String(mark.values.group), at: new Date(at).toISOString() }] : [];
    }),
  });
  return { chats, marks };
}

/** The same with what each chat is. */
async function chatsOf(ctx: ExtensionContext, settings: Record<string, unknown>) {
  const { chats, marks } = await chatStates(ctx);
  if (!chats.length) return [];
  const [groups, places] = await Promise.all([
    mine(ctx, GROUP, {
      filter: { field: "id", op: "in", value: chats.map((chat) => chat.group) },
      limit: 100,
    }),
    mine(ctx, MEMBER, { filter: is("state", "in"), limit: 100 }),
  ]);
  const markOf = new Map(marks.items.map((mark) => [String(mark.values.group), mark]));
  const placeOf = new Map(places.items.map((place) => [String(place.values.group), place]));
  const there = places.items.some((place) => childrenOf(place)?.length);
  const family = there
    ? (await ctx.ops.call<{ dependants: { personId: string; name: string }[] }>("me.family", {}))
        .dependants
    : [];
  return groups.items.flatMap((group) => {
    const chat = chats.find((one) => one.group === group.id);
    if (!chat) return [];
    const v = group.values;
    const mine = childrenOf(placeOf.get(group.id)) ?? [];
    const parents = forChildren(group, chat.children);
    return [
      {
        id: group.id,
        name: text(v.name) ?? "Group",
        lead: text(v.lead),
        people: chat.people,
        /** First names: the parent knows the rest. */
        forChild: together(
          family.flatMap((f) => (mine.includes(f.personId) ? [f.name.split(/\s+/)[0] ?? ""] : [])),
        ),
        parents,
        youWrite: v.chatOpen === true,
        photos: mayAddPhotos(parents, settings),
        youMayLeave: placeOf.has(group.id),
        alerts: (text(markOf.get(group.id)?.values.alerts) ?? "all") as Alerts,
        unread: chat.unread,
        last: chat.last,
      },
    ];
  });
}

const about = z.object({
  id: z.string(),
  name: z.string(),
  lead: z.string().nullable().describe("Who runs it"),
  people: z.number().nullable().describe("How many are in it; null: everyone"),
  forChild: z.string().nullable().describe("The children you are here for, by first name"),
  parents: z
    .boolean()
    .describe("A children's class: parents and staff members, never the children"),
  youWrite: z.boolean().describe("Its people write in it; off, only the {term:business} does"),
  photos: z.boolean().describe("A photo may be sent in it"),
  youMayLeave: z.boolean(),
  alerts: alerts.describe("all, replies (only to you) or none"),
  unread: z.number(),
});
const you = z.object({
  on: z.boolean().describe("Chats are on and you may be in one"),
  refusal: z.enum(["age", "no_plan"]).nullable(),
  pausedUntil: z.string().nullable(),
  houseRules: z.string().nullable().describe("Shown before a first message; null once read"),
  contact: z.string().nullable(),
});

async function youOf(
  ctx: ExtensionContext,
  standing: Awaited<ReturnType<typeof standingOf>>,
): Promise<z.infer<typeof you>> {
  const profile = standing.chats ? await profileOf(ctx) : null;
  return {
    on: standing.chats,
    refusal: standing.chats ? null : standing.refusal,
    pausedUntil: standing.pausedUntil,
    houseRules: profile?.values.rulesSeenAt ? null : text(standing.settings.houseRules),
    contact: text(standing.settings.contact),
  };
}

export const chats = defineTool({
  description:
    "For the signed-in {term:customer}: the group chats they are in, the newest first, each with " +
    "its last message, how many are new, and who it is for. Empty for someone in none, or when " +
    "chats are off. Never who else is in one. Read-only.",
  input: z.object({}),
  output: z.object({ you, chats: z.array(about.extend({ last: said.nullable() })) }),
  risk: "read",
  audiences: customer,
  async handler(_input, ctx) {
    const standing = await standingOf(ctx);
    const [who, found] = await Promise.all([youOf(ctx, standing), chatsOf(ctx, standing.settings)]);
    const newest = found.flatMap((chat) => (chat.last ? [chat.last] : []));
    const last = newest.length
      ? await mine(ctx, MESSAGE, {
          filter: { field: "id", op: "in", value: newest },
          limit: 100,
        })
      : { items: [] };
    const byId = new Map(last.items.map((record) => [record.id, says(record)]));
    const out = found.map((chat) => ({
      ...chat,
      last: chat.last ? (byId.get(chat.last) ?? null) : null,
    }));
    out.sort(
      (a, b) => (b.last?.at ?? "").localeCompare(a.last?.at ?? "") || a.name.localeCompare(b.name),
    );
    return { you: who, chats: out };
  },
});

/** Messages as the app shows them: what each answers, and its likes. */
async function shown(
  ctx: ExtensionContext,
  records: readonly HostRecord[],
  read: (ids: string[]) => Promise<Page>,
): Promise<z.infer<typeof message>[]> {
  if (!records.length) return [];
  const answered = [
    ...new Set(records.map((r) => text(r.values.answers)).filter((a): a is string => a !== null)),
  ];
  const known = new Map(records.map((r) => [r.id, r]));
  const missing = answered.filter((one) => !known.has(one));
  const [{ posts }, more] = await Promise.all([
    ctx.ops.call<{
      posts: { id: string; replies: Record<string, { count: number; mine: boolean }> }[];
    }>("circle.replies", { object: MESSAGE, ids: records.map((r) => r.id) }),
    missing.length ? read(missing) : { items: [] as HostRecord[] },
  ]);
  for (const record of more.items) known.set(record.id, record);
  const likes = new Map(posts.map((p) => [p.id, p.replies[MESSAGE_LIKE]]));
  return records.map((record) => {
    const to = text(record.values.answers);
    const answers = to ? known.get(to) : undefined;
    return {
      ...says(record),
      id: record.id,
      key: record.values.author ? text(record.values.key) : null,
      removed: record.values.state === "removed",
      // One they no longer read (reported, blocked) is not quoted either.
      answers: answers
        ? { id: answers.id, name: says(answers).name, words: says(answers).words }
        : null,
      likes: likes.get(record.id) ?? { count: 0, mine: false },
    };
  });
}

export const chat = defineTool({
  description:
    "For the signed-in {term:customer}: one group chat they are in, with a page of its messages, " +
    "newest first. Not found for a chat they are not in. Read-only.",
  input: z.object({ chatId: id, cursor: z.string().max(1000).optional() }),
  output: z.object({
    you,
    chat: about,
    messages: z.array(message),
    nextCursor: z.string().nullable(),
  }),
  risk: "read",
  audiences: customer,
  async handler(input, ctx) {
    const standing = await standingOf(ctx);
    const [who, found] = await Promise.all([youOf(ctx, standing), chatsOf(ctx, standing.settings)]);
    const open = found.find((one) => one.id === input.chatId);
    if (!open) throw new OpsCallError("not_found", "You're not in this chat");
    const page = await mine(ctx, MESSAGE, {
      filter: is("group", input.chatId),
      sort: { field: "createdAt", direction: "desc" },
      limit: PAGE,
      ...(input.cursor ? { cursor: input.cursor } : {}),
    });
    const { last: _, ...rest } = open;
    return {
      you: who,
      chat: rest,
      messages: await shown(ctx, page.items, (ids) =>
        mine(ctx, MESSAGE, { filter: { field: "id", op: "in", value: ids }, limit: 100 }),
      ),
      nextCursor: page.nextCursor,
    };
  },
});

function assertPhoto(
  given: string | undefined,
  parents: boolean,
  settings: Record<string, unknown>,
): void {
  if (given && !mayAddPhotos(parents, settings)) {
    throw new OpsCallError("invalid_input", "Photos are off in this chat. Send words instead.", {
      rule: "children_photos",
    });
  }
}

export const say = defineTool({
  description:
    "Says something in a group chat as the signed-in {term:customer}: words, a photo they added, " +
    "or both, and what it answers. It shows at once under their first name and last initial. " +
    "Refused for someone who isn't in the chat, is paused, has not read the house rules, or uses " +
    "a blocked word. Sent again with the same `key`, it is kept once. Only send what the person " +
    "asked to say.",
  input: z
    .object({
      chatId: id,
      key: key.describe("The app's own name for this message, new for each"),
      words: words.optional(),
      photo: photo.optional().describe("The id of a photo they uploaded to share"),
      answers: id.optional().describe("The message in this chat it answers"),
    })
    .refine((v) => Boolean(v.words || v.photo), { message: "Write something, or add a photo" }),
  output: z.object({ sent: z.boolean() }),
  risk: "write",
  audiences: customer,
  redact: ["words", "photo"],
  customerFields: { [MESSAGE]: ["words", "photo", "group", "answers", "key"] },
  async handler(input, ctx) {
    const standing = await mayWrite(ctx, input.words ?? "", "Change this before you send it");
    if (input.photo) {
      const { chats } = await ctx.ops.call<{ chats: ChatState[] }>("circle.chats", {
        object: MESSAGE,
      });
      const open = chats.find((one) => one.group === input.chatId);
      if (!open) throw new OpsCallError("not_found", "You're not in this chat");
      const group = await ctx.ops.call<HostRecord>("my.get", { object: GROUP, id: input.chatId });
      assertPhoto(input.photo, forChildren(group, open.children), standing.settings);
    }
    try {
      await ctx.ops.call("my.create", {
        object: MESSAGE,
        values: {
          group: input.chatId,
          key: input.key,
          ...(input.words ? { words: input.words } : {}),
          ...(input.photo ? { photo: input.photo } : {}),
          ...(input.answers ? { answers: input.answers } : {}),
        },
      });
    } catch (error) {
      // Sent before, and the answer never reached the phone: it is there once.
      if (!isThere(error)) throw error;
    }
    return { sent: true };
  },
});

export const unsend = defineTool({
  description:
    "Takes back one of the signed-in {term:customer}'s own messages: its words and photo go for " +
    "everyone, and its place says they deleted a message. What someone reported before that " +
    "stays with the {term:business}.",
  input: z.object({ messageId: id }),
  output: z.object({ gone: z.boolean() }),
  risk: "write",
  audiences: customer,
  customerFields: { [MESSAGE]: ["words", "photo", "state"] },
  async handler(input, ctx) {
    await ctx.ops.call("my.update", {
      object: MESSAGE,
      id: input.messageId,
      values: { state: "gone", words: null, photo: null },
    });
    return { gone: true };
  },
});

export const likeMessage = defineTool({
  description:
    "Likes a message in a chat as the signed-in {term:customer}, or takes their like back (`on: " +
    "false`). Once however often it is called.",
  input: z.object({ messageId: id, on: z.boolean().default(true) }),
  output: z.object({ on: z.boolean() }),
  risk: "write",
  audiences: customer,
  customerFields: { [MESSAGE_LIKE]: ["message"] },
  async handler(input, ctx) {
    if (input.on) {
      try {
        await ctx.ops.call("my.create", {
          object: MESSAGE_LIKE,
          values: { message: input.messageId },
        });
      } catch (error) {
        if (!isThere(error)) throw error;
      }
      return { on: true };
    }
    const kept = await mine(ctx, MESSAGE_LIKE, {
      filter: is("message", input.messageId),
      limit: 1,
    });
    for (const record of kept.items) {
      await ctx.ops.call("my.delete", { object: MESSAGE_LIKE, id: record.id });
    }
    return { on: false };
  },
});

/** Changes the caller's own mark on a chat: made the first time, and once if two phones race. */
async function mark(ctx: ExtensionContext, group: string, values: Record<string, unknown>) {
  const kept = async () =>
    (await mine(ctx, CHAT_MARK, { filter: is("group", group), limit: 1 })).items[0];
  const change = (record: HostRecord) =>
    ctx.ops.call("my.update", { object: CHAT_MARK, id: record.id, values });
  const before = await kept();
  if (before) return void (await change(before));
  try {
    await ctx.ops.call("my.create", { object: CHAT_MARK, values: { group, ...values } });
  } catch (error) {
    const made = codeOf(error) === "conflict" ? await kept() : undefined;
    if (!made) throw error;
    await change(made);
  }
}

export const readChat = defineTool({
  description:
    "Records that the signed-in {term:customer} has read a chat up to now, so its count of new " +
    "messages starts again. Nobody else is told.",
  input: z.object({ chatId: id }),
  output: z.object({ read: z.boolean() }),
  risk: "write",
  audiences: customer,
  customerFields: { [CHAT_MARK]: ["group", "readAt"] },
  async handler(input, ctx) {
    await mark(ctx, input.chatId, { readAt: new Date().toISOString() });
    return { read: true };
  },
});

export const chatAlerts = defineTool({
  description:
    "Which of a chat's messages alert the signed-in {term:customer} on their phone: `all`, " +
    "`replies` (only an answer to something they said) or `none`. New messages are still counted.",
  input: z.object({ chatId: id, alerts }),
  output: z.object({ alerts }),
  risk: "write",
  audiences: customer,
  customerFields: { [CHAT_MARK]: ["group", "alerts"] },
  async handler(input, ctx) {
    await mark(ctx, input.chatId, { alerts: input.alerts });
    return { alerts: input.alerts };
  },
});

// --- The business's side --------------------------------------------------------------------------

const staffChat = z.object({
  id: z.string(),
  name: z.string(),
  lead: z.string().nullable(),
  people: z.number().nullable(),
  parents: z.boolean(),
  peopleWrite: z.boolean(),
  last: said.nullable(),
});

/** How many are in a group: counted to 500, more than any chat is for. */
async function countIn(ctx: ExtensionContext, group: string): Promise<number> {
  let count = 0;
  let cursor: string | null = null;
  do {
    const page: Page = await all(ctx, MEMBER, {
      filter: { and: [is("group", group), is("state", "in")] },
      limit: 100,
      ...(cursor ? { cursor } : {}),
    });
    count += page.items.length;
    cursor = page.nextCursor;
  } while (cursor && count < 500);
  return count;
}

async function asStaff(ctx: ExtensionContext, group: HostRecord) {
  const v = group.values;
  const everyone = v.people === "everyone";
  const [people, parents, last] = await Promise.all([
    everyone ? null : countIn(ctx, group.id),
    isChildrens(ctx, group),
    all(ctx, MESSAGE, {
      filter: {
        and: [is("group", group.id), { field: "state", op: "in", value: ["shown", "gone"] }],
      },
      sort: { field: "createdAt", direction: "desc" },
      limit: 1,
    }),
  ]);
  return {
    id: group.id,
    name: text(v.name) ?? "Group",
    lead: text(v.lead),
    people,
    parents,
    peopleWrite: v.chatOpen === true,
    last: last.items[0] ? { ...says(last.items[0]), yours: false } : null,
  };
}

export const staffChats = defineTool({
  permission: CHATS,
  description:
    "The group chats the {term:business} has open, each with how many people are in it and its " +
    "last message. Anyone on the staff may read a group chat; the house rules say so. Read-only.",
  input: z.object({}),
  output: z.object({ on: z.boolean(), chats: z.array(staffChat) }),
  risk: "read",
  async handler(_input, ctx) {
    const settings = await settingsOf(ctx);
    const { items } = await all(ctx, GROUP, {
      filter: { and: [is("chat", true), is("state", "active")] },
      sort: { field: "name", direction: "asc" },
      limit: 50,
    });
    const chats = await Promise.all(items.map((group) => asStaff(ctx, group)));
    chats.sort((a, b) => (b.last?.at ?? "").localeCompare(a.last?.at ?? ""));
    return { on: settings.chats === true, chats };
  },
});

export const staffChatOpen = defineTool({
  permission: CHATS,
  description:
    "One group chat for the {term:business}'s own people, with a page of its messages, newest " +
    "first. Read-only.",
  input: z.object({ chatId: id, cursor: z.string().max(1000).optional() }),
  output: z.object({
    chat: staffChat,
    messages: z.array(message),
    nextCursor: z.string().nullable(),
  }),
  risk: "read",
  async handler(input, ctx) {
    const group = await ctx.ops.call<HostRecord>("record.get", { object: GROUP, id: input.chatId });
    const page = await all(ctx, MESSAGE, {
      filter: {
        and: [is("group", input.chatId), { field: "state", op: "in", value: ["shown", "gone"] }],
      },
      sort: { field: "createdAt", direction: "desc" },
      limit: PAGE,
      ...(input.cursor ? { cursor: input.cursor } : {}),
    });
    const messages = await shown(ctx, page.items, (ids) =>
      all(ctx, MESSAGE, { filter: { field: "id", op: "in", value: ids }, limit: 100 }),
    );
    return {
      chat: await asStaff(ctx, group),
      messages: messages.map((one) => ({ ...one, yours: false, key: null })),
      nextCursor: page.nextCursor,
    };
  },
});

export const staffSay = defineTool({
  permission: CHATS,
  description:
    "Says something in a group chat as one of the {term:business}'s people, under their first " +
    "name and marked Staff. Everyone in the chat reads it at once and is alerted as they chose. " +
    "A person's own act: an AI's call waits for a person.",
  input: z
    .object({
      chatId: id,
      key: key.describe("The screen's own name for this message, new for each"),
      words: words.optional(),
      photo: photo.optional(),
      answers: id.optional(),
    })
    .refine((v) => Boolean(v.words || v.photo), { message: "Write something, or add a photo" }),
  output: z.object({ sent: z.boolean() }),
  risk: "write",
  personApproves: true,
  redact: ["words", "photo"],
  async handler(input, ctx) {
    const [group, settings] = await Promise.all([
      ctx.ops.call<HostRecord>("record.get", { object: GROUP, id: input.chatId }),
      settingsOf(ctx),
    ]);
    if (settings.chats !== true || group.values.chat !== true || group.values.state !== "active") {
      throw new OpsCallError("invalid_input", "This chat is closed. Turn it on to write in it.", {
        rule: "chat_off",
      });
    }
    if (input.photo) assertPhoto(input.photo, await isChildrens(ctx, group), settings);
    if (input.answers) {
      const to = await ctx.ops.call<HostRecord>("record.get", {
        object: MESSAGE,
        id: input.answers,
      });
      if (to.values.group !== input.chatId) {
        throw new OpsCallError("not_found", "That message isn't in this chat");
      }
    }
    const started = ctx.caller;
    const name = started?.kind === "staff" ? started.name.trim().split(/\s+/)[0] : undefined;
    try {
      await ctx.ops.call("record.create", {
        object: MESSAGE,
        values: {
          group: input.chatId,
          key: input.key,
          kind: "staff",
          state: "shown",
          shownName: name || "Staff",
          ...(input.words ? { words: input.words } : {}),
          ...(input.photo ? { photo: input.photo } : {}),
          ...(input.answers ? { answers: input.answers } : {}),
        },
      });
    } catch (error) {
      if (!isThere(error)) throw error;
    }
    return { sent: true };
  },
});

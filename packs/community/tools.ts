// What a person does in Community, from the app (stage 149): post, comment, like, report, block,
// join a group. Each runs as the signed-in person who called it. The feed they read is feed.ts.
//
// None of these holds a rule about who sees what. Whether the caller takes part, which posts they
// read, that a reported or blocked person's are gone, and the name others see are the host's, at
// its visibility seam (ADR 2090): a tool that forgot to ask would still be given nothing. What is
// here is what the words are held to: the blocked words, and the house rules shown once.
import { defineTool, type ExtensionContext, OpsCallError, z } from "@composable-os/sdk";
import { STARTER_WORDS } from "./blocked-words.ts";
import { blockedWord, listOf } from "./match.ts";
import {
  BLOCK,
  COMMENT,
  GROUP,
  type HostRecord,
  LIKE,
  MAX_WORDS,
  MEMBER,
  MESSAGE,
  type Page,
  PHOTOS,
  POST,
  PROFILE,
  REASON_VALUES,
  REPORT,
} from "./names.ts";

export const text = (value: unknown) => (typeof value === "string" && value ? value : null);
export const atOf = (record: HostRecord) =>
  text(record.values.createdAt) ?? record.createdAt ?? null;
export const codeOf = (error: unknown) => (error instanceof OpsCallError ? error.code : null);
/** Refused because the same record is there already, and by no other conflict. */
export const isThere = (error: unknown): boolean =>
  error instanceof OpsCallError &&
  error.code === "conflict" &&
  (error.details as { rule?: unknown } | undefined)?.rule === "unique";
/** The children a place in a group is held for; null for one's own. */
export const childrenOf = (place: HostRecord | undefined): string[] | null => {
  const given = place?.values.forChild;
  return Array.isArray(given)
    ? given.filter((one): one is string => typeof one === "string")
    : null;
};
/** Names as a person says them: "Leo and Mia". */
export const together = (names: readonly string[]): string | null =>
  names.length ? new Intl.ListFormat("en-GB").format(names) : null;

export const id = z.string().min(1).max(64);
/** What can be reported, checked and asked about: a post, a comment, a message in a chat. */
export const kind = z.enum(["post", "comment", "message"]);
const OBJECT = { post: POST, comment: COMMENT, message: MESSAGE } as const;
export const objectOf = (of: z.infer<typeof kind>) => OBJECT[of];
/** What its author deletes whole. A message is taken back with `unsend`, which leaves its place. */
const posted = z.enum(["post", "comment"]);
const words = z.string().trim().min(1).max(MAX_WORDS);
export const photo = z.string().startsWith("mfl_").max(64);
export const customer = ["customer"] as const;

export interface Standing {
  on: boolean;
  refusal: "age" | "no_plan" | null;
  pausedUntil: string | null;
  everyone: boolean;
  /** Chats are on, and they may be in one. */
  chats: boolean;
  replies: Record<string, boolean>;
  photos: boolean;
  /** How others see them. */
  name: string;
  /** The business's own name. */
  business: string | null;
  settings: Record<string, unknown>;
}

export const standingOf = (ctx: ExtensionContext) =>
  ctx.ops.call<Standing>("circle.standing", { object: POST });

export const mine = (ctx: ExtensionContext, object: string, input: Record<string, unknown> = {}) =>
  ctx.ops.call<Page>("my.list", { object, ...input });

export const is = (field: string, value: unknown) => ({ field, op: "eq", value });

/** The caller's own settings record (the house rules they read, a pause), or none yet. */
export async function profileOf(ctx: ExtensionContext): Promise<HostRecord | null> {
  return (await mine(ctx, PROFILE, { limit: 1 })).items[0] ?? null;
}

/**
 * Refuses a blocked word, and a first post before the house rules were shown. Someone who may not
 * post at all is refused by the host with its own reason: the rules are no use to them.
 */
export async function mayWrite(
  ctx: ExtensionContext,
  said: string,
  change = "Change this before you post it",
): Promise<Standing> {
  const [standing, profile] = await Promise.all([standingOf(ctx), profileOf(ctx)]);
  const { settings } = standing;
  // Whoever takes no part anywhere is refused by the host, for its own reason.
  if ((!standing.chats && (standing.refusal || !standing.on)) || standing.pausedUntil)
    return standing;
  const found = blockedWord(
    said,
    [...STARTER_WORDS, ...listOf(text(settings.blockedWords))],
    listOf(text(settings.allowedWords)),
  );
  if (found) {
    throw new OpsCallError("invalid_input", change, {
      rule: "blocked_word",
      word: found,
    });
  }
  if (text(settings.houseRules) && !profile?.values.rulesSeenAt) {
    throw new OpsCallError("invalid_input", "Read the house rules first", { rule: "house_rules" });
  }
  return standing;
}

const group = z.object({
  id: z.string(),
  name: z.string(),
  lead: z.string().nullable().describe("Who runs it"),
  people: z.enum(["everyone", "rule", "join"]),
  youPost: z.boolean().describe("You are in it, and people in it post there"),
  youAreIn: z.boolean(),
  memberId: z.string().nullable().describe("Your own place in it, to leave by"),
});
export type Group = z.infer<typeof group>;

/** A post is words, photos, or both. */
export function assertSaysSomething(input: { words: string; photos: readonly string[] }): void {
  if (input.words || input.photos.length) return;
  throw new OpsCallError("invalid_input", "Write something or add a photo", { rule: "empty" });
}

/** A post's photos on its fields, in the order they were added. */
export const photoValues = (photos: readonly string[]): Record<string, string> =>
  Object.fromEntries(
    [...new Set(photos)].flatMap((one, i) => (PHOTOS[i] ? [[PHOTOS[i], one]] : [])),
  );

/** The groups the caller may see: theirs, everyone's, and those they could join. */
export async function groupsOf(ctx: ExtensionContext): Promise<Group[]> {
  const [groups, places] = await Promise.all([
    mine(ctx, GROUP, { sort: { field: "name", direction: "asc" }, limit: 100 }),
    mine(ctx, MEMBER, { filter: is("state", "in"), limit: 100 }),
  ]);
  const place = new Map(places.items.map((m) => [String(m.values.group), m.id]));
  return groups.items.map((g) => {
    const people = (text(g.values.people) ?? "join") as Group["people"];
    const youAreIn = people === "everyone" || place.has(g.id);
    return {
      id: g.id,
      name: text(g.values.name) ?? "Group",
      lead: text(g.values.lead),
      people,
      youAreIn,
      youPost: youAreIn && g.values.posts === true,
      memberId: place.get(g.id) ?? null,
    };
  });
}

/** The picture beside each of these posts or comments, for those whose writer may be shown. */
export async function picturesOf(
  ctx: ExtensionContext,
  object: typeof POST | typeof COMMENT,
  ids: readonly string[],
): Promise<Map<string, string>> {
  if (!ids.length) return new Map();
  const { pictures } = await ctx.ops.call<{ pictures: { id: string; picture: string }[] }>(
    "circle.pictures",
    { object, ids },
  );
  return new Map(pictures.map((one) => [one.id, one.picture]));
}

export const comments = defineTool({
  description:
    "For the signed-in {term:customer}: the comments on one post they may read, oldest first, " +
    "each with its author's first name, last initial and picture. Read-only.",
  input: z.object({ postId: id, cursor: z.string().max(1000).optional() }),
  output: z.object({
    comments: z.array(
      z.object({
        id: z.string(),
        words: z.string(),
        name: z.string(),
        picture: z.string().nullable().describe("The writer's picture (mfl_…), when they have one"),
        at: z.string().nullable(),
        yours: z.boolean(),
      }),
    ),
    nextCursor: z.string().nullable(),
  }),
  risk: "read",
  audiences: customer,
  async handler(input, ctx) {
    const page = await mine(ctx, COMMENT, {
      filter: { and: [is("post", input.postId), is("state", "shown")] },
      sort: { field: "createdAt", direction: "asc" },
      limit: 100,
      ...(input.cursor ? { cursor: input.cursor } : {}),
    });
    const pictures = await picturesOf(
      ctx,
      COMMENT,
      page.items.map((record) => record.id),
    );
    return {
      comments: page.items.map((record) => ({
        id: record.id,
        words: text(record.values.words) ?? "",
        name: text(record.values.shownName) ?? "Someone",
        picture: pictures.get(record.id) ?? null,
        at: text(record.values.createdAt) ?? record.createdAt ?? null,
        yours: Boolean(record.values.author),
      })),
      nextCursor: page.nextCursor,
    };
  },
});

export const groups = defineTool({
  description:
    "For the signed-in {term:customer}: the groups they are in and the ones they could join, " +
    "with who runs each. Never who else is in one. Read-only.",
  input: z.object({}),
  output: z.object({ groups: z.array(group) }),
  risk: "read",
  audiences: customer,
  handler: async (_input, ctx) => ({ groups: await groupsOf(ctx) }),
});

export const write = defineTool({
  description:
    "Posts to the community as the signed-in {term:customer}: to everyone, or to one group they " +
    "are in. It shows at once, under their first name, last initial and picture. Up to four " +
    "photos, each added with photo.upload (`shared`) first; words may be left empty when there is " +
    "one. Refused for someone who does not take part, is paused, has not read the house rules, or " +
    "uses a blocked word, and with photos where the {term:business} has them off. Up to 2,000 " +
    "letters. Only post what the person asked to say.",
  input: z.object({
    words: z.string().trim().max(MAX_WORDS).default(""),
    photos: z.array(photo).max(PHOTOS.length).default([]),
    group: id.optional().describe("A group they are in. Left out: everyone."),
  }),
  output: z.object({ id: z.string() }),
  risk: "write",
  audiences: customer,
  customerFields: { [POST]: ["words", "group", "at", ...PHOTOS] },
  async handler(input, ctx) {
    assertSaysSomething(input);
    await mayWrite(ctx, input.words);
    const made = await ctx.ops.call<HostRecord>("my.create", {
      object: POST,
      values: {
        ...(input.words ? { words: input.words } : {}),
        ...photoValues(input.photos),
        ...(input.group ? { group: input.group } : {}),
        at: new Date().toISOString(),
      },
    });
    return { id: made.id };
  },
});

export const comment = defineTool({
  description:
    "Comments on a post as the signed-in {term:customer}. It shows at once, under their first " +
    "name and last initial, to whoever reads the post. Refused as a post is. Only write what " +
    "the person asked to say.",
  input: z.object({ postId: id, words }),
  output: z.object({ id: z.string() }),
  risk: "write",
  audiences: customer,
  customerFields: { [COMMENT]: ["words", "post"] },
  async handler(input, ctx) {
    await mayWrite(ctx, input.words);
    const made = await ctx.ops.call<HostRecord>("my.create", {
      object: COMMENT,
      values: { words: input.words, post: input.postId },
    });
    return { id: made.id };
  },
});

export const like = defineTool({
  description:
    "Likes a post as the signed-in {term:customer}, or takes their like back (`on: false`). A " +
    "person likes a post once however often this is called.",
  input: z.object({ postId: id, on: z.boolean().default(true) }),
  output: z.object({ on: z.boolean() }),
  risk: "write",
  audiences: customer,
  customerFields: { [LIKE]: ["post"] },
  async handler(input, ctx) {
    if (input.on) {
      try {
        await ctx.ops.call("my.create", { object: LIKE, values: { post: input.postId } });
      } catch (error) {
        // Pressed twice: the database kept one (the like's `unique`).
        if (codeOf(error) !== "conflict") throw error;
      }
      return { on: true };
    }
    const kept = await mine(ctx, LIKE, { filter: is("post", input.postId), limit: 1 });
    for (const record of kept.items)
      await ctx.ops.call("my.delete", { object: LIKE, id: record.id });
    return { on: false };
  },
});

export const takeBack = defineTool({
  description:
    "Deletes one of the signed-in {term:customer}'s own posts or comments. Another person's is " +
    "not found.",
  input: z.object({ kind: posted, id }),
  output: z.object({ deleted: z.boolean() }),
  risk: "write",
  audiences: customer,
  async handler(input, ctx) {
    await ctx.ops.call("my.delete", { object: objectOf(input.kind), id: input.id });
    return { deleted: true };
  },
});

export const report = defineTool({
  description:
    "Reports a post, a comment or a message in a chat to the {term:business} for the signed-in {term:customer}. It is " +
    "hidden for them at once, and for everyone after the number of reports the {term:business} " +
    "set. Whoever wrote it is never told who reported it.",
  input: z.object({ kind, id, reason: z.enum(REASON_VALUES) }),
  output: z.object({ reportId: z.string() }),
  risk: "write",
  audiences: customer,
  customerFields: { [REPORT]: ["post", "comment", "message", "said", "reason"] },
  async handler(input, ctx) {
    // A message can be taken back by whoever wrote it: what it said is kept with the report.
    const said =
      input.kind === "message"
        ? text(
            (await ctx.ops.call<HostRecord>("my.get", { object: MESSAGE, id: input.id })).values
              .words,
          )
        : null;
    const made = await ctx.ops.call<HostRecord>("my.create", {
      object: REPORT,
      values: { [input.kind]: input.id, reason: input.reason, ...(said ? { said } : {}) },
    });
    return { reportId: made.id };
  },
});

export const block = defineTool({
  description:
    "Blocks whoever wrote a post, a comment or a message, for the signed-in {term:customer}: neither sees " +
    "the other's posts, comments and messages. Name one of them, or the caller's own report of it. " +
    "The {term:business}'s own posts can't be blocked. The other person is not told.",
  input: z.object({ of: z.enum(["post", "comment", "message", "report"]), id }),
  output: z.object({ blocked: z.boolean() }),
  risk: "write",
  audiences: customer,
  customerFields: { [BLOCK]: ["post", "comment", "message", "report"] },
  async handler(input, ctx) {
    try {
      await ctx.ops.call("my.create", { object: BLOCK, values: { [input.of]: input.id } });
    } catch (error) {
      // Blocked already, from something else they wrote.
      if (codeOf(error) !== "conflict") throw error;
    }
    return { blocked: true };
  },
});

export const blocked = defineTool({
  description:
    "For the signed-in {term:customer}: the people they blocked, each by first name and last " +
    "initial. Read-only.",
  input: z.object({}),
  output: z.object({ people: z.array(z.object({ blockId: z.string(), name: z.string() })) }),
  risk: "read",
  audiences: customer,
  async handler(_input, ctx) {
    const { items } = await mine(ctx, BLOCK, { limit: 100 });
    return {
      people: items.map((b) => ({ blockId: b.id, name: text(b.values.shownName) ?? "Someone" })),
    };
  },
});

export const unblock = defineTool({
  description:
    "Takes back a block the signed-in {term:customer} made: each sees the other's posts again.",
  input: z.object({ blockId: id }),
  output: z.object({ unblocked: z.boolean() }),
  risk: "write",
  audiences: customer,
  async handler(input, ctx) {
    await ctx.ops.call("my.delete", { object: BLOCK, id: input.blockId });
    return { unblocked: true };
  },
});

export const join = defineTool({
  description:
    "Puts the signed-in {term:customer} in a group anyone may join. Refused for a group people " +
    "are added to.",
  input: z.object({ groupId: id }),
  output: z.object({ joined: z.boolean() }),
  risk: "write",
  audiences: customer,
  customerFields: { [MEMBER]: ["group", "state"] },
  async handler(input, ctx) {
    const { items } = await mine(ctx, MEMBER, { filter: is("group", input.groupId), limit: 1 });
    const before = items[0];
    if (before?.values.state === "in") return { joined: true };
    if (before) {
      await ctx.ops.call("my.update", {
        object: MEMBER,
        id: before.id,
        values: { state: "in" },
      });
    } else {
      await ctx.ops.call("my.create", {
        object: MEMBER,
        values: { group: input.groupId, state: "in" },
      });
    }
    return { joined: true };
  },
});

export const leave = defineTool({
  description:
    "Takes the signed-in {term:customer} out of a group: they stop seeing its posts. What they " +
    "wrote there stays unless they delete it.",
  input: z.object({ groupId: id }),
  output: z.object({ left: z.boolean() }),
  risk: "write",
  audiences: customer,
  customerFields: { [MEMBER]: ["state"] },
  async handler(input, ctx) {
    const { items } = await mine(ctx, MEMBER, { filter: is("group", input.groupId), limit: 1 });
    for (const record of items) {
      await ctx.ops.call("my.update", {
        object: MEMBER,
        id: record.id,
        values: { state: "left" },
      });
    }
    return { left: true };
  },
});

export const rulesRead = defineTool({
  description:
    "Records that the signed-in {term:customer} was shown the house rules and agreed to keep to " +
    "them, before their first post. A person's own act: never call it for them.",
  input: z.object({}),
  output: z.object({ read: z.boolean() }),
  risk: "write",
  audiences: customer,
  customerFields: { [PROFILE]: ["rulesSeenAt"] },
  async handler(_input, ctx) {
    const profile = await profileOf(ctx);
    if (profile?.values.rulesSeenAt) return { read: true };
    await keepOnProfile(ctx, { rulesSeenAt: new Date().toISOString() });
    return { read: true };
  },
});

export const askAgain = defineTool({
  description:
    "Asks the {term:business} to look again at one of the signed-in {term:customer}'s own posts, " +
    "comments or messages that was removed. Asking twice changes nothing.",
  input: z.object({ kind, id }),
  output: z.object({ asked: z.boolean() }),
  risk: "write",
  audiences: customer,
  customerFields: {
    [POST]: ["askedAgainAt"],
    [COMMENT]: ["askedAgainAt"],
    [MESSAGE]: ["askedAgainAt"],
  },
  async handler(input, ctx) {
    const object = objectOf(input.kind);
    const record = await ctx.ops.call<HostRecord>("my.get", { object, id: input.id });
    if (record.values.state !== "removed") {
      throw new OpsCallError("invalid_input", "This wasn't removed", { rule: "not_removed" });
    }
    if (!record.values.askedAgainAt) {
      await ctx.ops.call("my.update", {
        object,
        id: input.id,
        values: { askedAgainAt: new Date().toISOString() },
      });
    }
    return { asked: true };
  },
});

const shownWhere = z.object({
  onClassLists: z.boolean(),
  onChallengeBoards: z.boolean(),
  inShoutOuts: z.boolean(),
});

/**
 * Writes what is given on the caller's profile, and nothing else: two of their choices at the same
 * moment both stay. The first two make the profile at once, and the one refused writes on it.
 */
async function keepOnProfile(ctx: ExtensionContext, values: Record<string, unknown>) {
  const update = (id: string) => ctx.ops.call("my.update", { object: PROFILE, id, values });
  const profile = await profileOf(ctx);
  if (profile) return update(profile.id);
  try {
    return await ctx.ops.call("my.create", { object: PROFILE, values });
  } catch (error) {
    const made = await profileOf(ctx);
    if (!made) throw error;
    return update(made.id);
  }
}

/** What someone chose, none of it chosen for them: off until they say so. */
const chosen = (profile: HostRecord | null): z.infer<typeof shownWhere> => ({
  onClassLists: profile?.values.onClassLists === true,
  onChallengeBoards: profile?.values.onChallengeBoards === true,
  inShoutOuts: profile?.values.inShoutOuts === true,
});

export const whatOthersSee = defineTool({
  description:
    "For the signed-in {term:customer}: the name others see (first name and last initial) and " +
    "where they chose to be shown, each off until they turn it on: on class lists, on challenge " +
    "boards, in shout-outs. `offered` is false for someone under 18, who is never shown. Read-only.",
  input: z.object({}),
  output: shownWhere.extend({ offered: z.boolean(), name: z.string() }),
  risk: "read",
  audiences: customer,
  async handler(_input, ctx) {
    const [standing, profile] = await Promise.all([standingOf(ctx), profileOf(ctx)]);
    return { offered: standing.refusal !== "age", name: standing.name, ...chosen(profile) };
  },
});

export const showMe = defineTool({
  description:
    "Turns on or off where the signed-in {term:customer} is shown to others, by picture and " +
    "short name: on class lists, on challenge boards, in shout-outs. Off takes effect everywhere " +
    "at once. Refused for someone under 18. A person's own choice: never make it for them.",
  input: shownWhere.partial(),
  output: shownWhere,
  risk: "write",
  audiences: customer,
  customerFields: { [PROFILE]: ["onClassLists", "onChallengeBoards", "inShoutOuts"] },
  async handler(input, ctx) {
    const given = Object.fromEntries(Object.entries(input).filter(([, on]) => on !== undefined));
    if (Object.keys(given).length) await keepOnProfile(ctx, given);
    return chosen(await profileOf(ctx));
  },
});

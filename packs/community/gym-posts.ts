// The business's own posts on Home (stages 149 and 156, ADR 2161): to everyone or a group, now or at
// a time, on top until a day. What people read, and when, is the host's: a post written for later is
// nobody else's until its time (`circle.from`), with nothing to run then.
import {
  businessZone,
  dateIn,
  defineTool,
  type ExtensionContext,
  momentAt,
  OpsCallError,
  z,
} from "@composable-os/sdk";
import { GROUP, type HostRecord, MAX_WORDS, type Page, PHOTOS, POST } from "./names.ts";
import { assertSaysSomething, id, is, photo, photoValues, text } from "./tools.ts";

const when = z.iso.datetime({ offset: true });
const day = z.iso.date();

/** The last moment of the business's day: a post pinned until Sunday is on top all of Sunday. */
async function endOf(ctx: ExtensionContext, date: string): Promise<string> {
  return momentAt(date, 23, 59, await businessZone(ctx));
}

/** One of the business's own posts, or not found: another's words are never the staff's to change. */
async function ownPost(ctx: ExtensionContext, postId: string): Promise<HostRecord> {
  const record = await ctx.ops.call<HostRecord>("record.get", { object: POST, id: postId });
  if (record.values.kind !== "business") {
    throw new OpsCallError("not_found", "No post of the business's has this id");
  }
  return record;
}

/** A post under the business's name, now or from `at`: what gymPost writes, and a challenge's news. */
export async function postAsBusiness(
  ctx: ExtensionContext,
  post: {
    words: string;
    photos?: readonly string[];
    group?: string | undefined;
    at?: string | undefined;
    pinnedUntil?: string | undefined;
  },
): Promise<string> {
  const { orgName } = await ctx.ops.call<{ orgName?: string | null }>("settings.get", {});
  const made = await ctx.ops.call<HostRecord>("record.create", {
    object: POST,
    values: {
      ...(post.words ? { words: post.words } : {}),
      ...photoValues(post.photos ?? []),
      kind: "business",
      state: "shown",
      at: (post.at ? new Date(post.at) : new Date()).toISOString(),
      ...(post.pinnedUntil ? { pinnedUntil: post.pinnedUntil } : {}),
      ...(orgName ? { shownName: orgName } : {}),
      ...(post.group ? { group: post.group } : {}),
    },
  });
  return made.id;
}

export const gymPost = defineTool({
  description:
    "Posts to the community as the {term:business}: news for everyone, or for one group, with up " +
    "to four photos (each added with photo.upload first). It shows under the {term:business}'s " +
    "name at once, or from `at`, whether or not people's posts are switched on, to everyone who " +
    "takes part. `pinUntil` keeps it on top of Home to the end of that day. Up to 2,000 letters. " +
    "An AI's call waits for a person.",
  input: z.object({
    words: z.string().trim().max(MAX_WORDS).default(""),
    photos: z.array(photo).max(PHOTOS.length).default([]),
    group: id.optional().describe("One group. Left out: everyone."),
    at: when.optional().describe("When it shows (ISO 8601). Left out: now."),
    pinUntil: day.optional().describe("On top until the end of this day (YYYY-MM-DD)."),
  }),
  output: z.object({ id: z.string() }),
  risk: "write",
  personApproves: true,
  async handler(input, ctx) {
    assertSaysSomething(input);
    const made = await postAsBusiness(ctx, {
      words: input.words,
      photos: input.photos,
      group: input.group,
      at: input.at,
      pinnedUntil: input.pinUntil ? await endOf(ctx, input.pinUntil) : undefined,
    });
    return { id: made };
  },
});

export const gymPosts = defineTool({
  description:
    "The {term:business}'s own posts on Home, the ones still to come first, then the newest: the " +
    "words, who they are for, when each shows and until when it is pinned. Read-only.",
  input: z.object({ limit: z.number().int().min(1).max(100).default(30) }),
  output: z.object({
    posts: z.array(
      z.object({
        id: z.string(),
        words: z.string(),
        photos: z.number().int(),
        group: z.object({ id: z.string(), name: z.string() }).nullable(),
        at: z.string().nullable(),
        waiting: z.boolean().describe("Written for later: nobody reads it yet"),
        pinnedUntil: z
          .string()
          .nullable()
          .describe("The last day it is on top (YYYY-MM-DD); null when it is not"),
      }),
    ),
    groups: z
      .array(z.object({ id: z.string(), name: z.string() }))
      .describe("The groups a post may be for"),
    timeZone: z.string().describe("The {term:business}'s, which its days and times are in"),
  }),
  risk: "read",
  async handler(input, ctx) {
    const [page, open, zone] = await Promise.all([
      ctx.ops.call<Page>("record.list", {
        object: POST,
        filter: { and: [is("kind", "business"), is("state", "shown")] },
        sort: { field: "at", direction: "desc" },
        limit: input.limit,
      }),
      ctx.ops.call<Page>("record.list", {
        object: GROUP,
        filter: is("state", "active"),
        sort: { field: "name", direction: "asc" },
        limit: 100,
      }),
      businessZone(ctx),
    ]);
    const groups = open.items.map((g) => ({ id: g.id, name: text(g.values.name) ?? "Group" }));
    const names = new Map(groups.map((g) => [g.id, g.name]));
    const now = Date.now();
    return {
      posts: page.items.map(({ id: postId, values: v }) => {
        const groupId = text(v.group);
        const at = text(v.at);
        const pinned = text(v.pinnedUntil);
        return {
          id: postId,
          words: text(v.words) ?? "",
          photos: PHOTOS.filter((name) => text(v[name])).length,
          group: groupId ? { id: groupId, name: names.get(groupId) ?? "Group" } : null,
          at,
          waiting: at !== null && Date.parse(at) > now,
          pinnedUntil: pinned && Date.parse(pinned) > now ? dateIn(pinned, zone) : null,
        };
      }),
      groups,
      timeZone: zone,
    };
  },
});

export const changeGymPost = defineTool({
  description:
    "Changes one of the {term:business}'s own posts: its words, when it shows (only one nobody " +
    "has read yet), or until which day it is pinned (null: not pinned). Who it is for stays. An " +
    "AI's call waits for a person.",
  input: z.object({
    postId: id,
    words: z.string().trim().max(MAX_WORDS).optional(),
    at: when.optional(),
    pinUntil: day.nullable().optional(),
  }),
  output: z.object({ id: z.string() }),
  risk: "write",
  personApproves: true,
  async handler(input, ctx) {
    const { values } = await ownPost(ctx, input.postId);
    const at = text(values.at);
    if (input.at && !(at && Date.parse(at) > Date.now())) {
      throw new OpsCallError("invalid_input", "People can already read this post", {
        rule: "already_shown",
      });
    }
    if (input.words !== undefined) {
      assertSaysSomething({
        words: input.words,
        photos: PHOTOS.flatMap((name) => text(values[name]) ?? []),
      });
    }
    await ctx.ops.call("record.update", {
      object: POST,
      id: input.postId,
      values: {
        ...(input.words === undefined ? {} : { words: input.words || null }),
        ...(input.at ? { at: new Date(input.at).toISOString() } : {}),
        ...(input.pinUntil === undefined
          ? {}
          : { pinnedUntil: input.pinUntil ? await endOf(ctx, input.pinUntil) : null }),
      },
    });
    return { id: input.postId };
  },
});

export const takeDownGymPost = defineTool({
  description:
    "Takes one of the {term:business}'s own posts off Home, whether it shows now or was written " +
    "for later. An AI's call waits for a person.",
  input: z.object({ postId: id }),
  output: z.object({ takenDown: z.boolean() }),
  risk: "write",
  personApproves: true,
  async handler(input, ctx) {
    await ownPost(ctx, input.postId);
    await ctx.ops.call("record.update", {
      object: POST,
      id: input.postId,
      values: { state: "removed" },
    });
    return { takenDown: true };
  },
});

// The feed on Home (stages 149 and 156, ADR 2161): the business's news from the Content pack, its
// own posts, and what people posted to everyone or to a group the caller is in, as one list with the
// newest first. News is read where it is, each time: a post published, changed or taken down there
// is so here on the next read, and nothing is copied.
//
// Two lists become one by time. A page asks each for what is at or before the moment the last page
// stopped, so a cursor is that moment and what was already shown at it, whichever list it came from.
//
// Who reads what is the host's (ADR 2090): a post in a group, one reported or removed, one written
// for later. Someone who takes no part in Community still gets the news, which anyone may read.
import { defineTool, type ExtensionContext, OpsCallError, z } from "@composable-os/sdk";
import { COMMENT, type HostRecord, LIKE, type Page, PHOTOS, POST } from "./names.ts";
import {
  customer,
  type Group,
  groupsOf,
  id,
  is,
  kind,
  mine,
  picturesOf,
  profileOf,
  standingOf,
  text,
} from "./tools.ts";

/** The Content pack's posts and categories, and the category that is news. */
const NEWS = "content.post";
const NEWS_CATEGORY = "content.category";
const NEWS_SLUG = "news";
/** The most pinned posts on top: a list of them is a feed of its own. */
const MOST_PINNED = 3;

const count = z.object({ count: z.number(), mine: z.boolean() });
const post = z.object({
  id: z.string(),
  words: z.string(),
  name: z.string().describe('Who posted it: "Tom F", or the business'),
  business: z.boolean().describe("Posted by the business"),
  picture: z.string().nullable().describe("The writer's picture (mfl_…): photo.open opens it"),
  group: z.object({ id: z.string(), name: z.string() }).nullable(),
  at: z.string().nullable(),
  yours: z.boolean(),
  pinned: z.boolean().describe("Kept on top by the business"),
  photos: z.array(z.string()).describe("Its photos (mfl_…), in order: photo.open opens them"),
  news: z
    .object({
      title: z.string(),
      slug: z.string().nullable().describe("Where it is read: content.get"),
      cover: z.object({ media: z.string(), alt: z.string() }).nullable(),
    })
    .nullable()
    .describe("Set on news from the {term:business}'s site, which nobody likes or comments on"),
  likes: count,
  comments: count,
});
type Post = z.infer<typeof post>;

const NONE = { count: 0, mine: false };

// --- Where a page stopped --------------------------------------------------------------------

const cursorShape = z.object({ at: z.iso.datetime(), seen: z.array(z.string().max(64)).max(40) });
type Cursor = z.infer<typeof cursorShape>;

function readCursor(given: string | undefined): Cursor {
  if (!given) return { at: new Date().toISOString(), seen: [] };
  try {
    return cursorShape.parse(JSON.parse(given));
  } catch {
    throw new OpsCallError("invalid_input", "That cursor is not one of this feed's", {
      field: "cursor",
    });
  }
}

const moment = (iso: string | null) => (iso ? Date.parse(iso) : 0);
const newestFirst = (a: Post, b: Post) =>
  moment(b.at) - moment(a.at) || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0);

// --- The two lists ---------------------------------------------------------------------------

type Only = { news: true } | { group: string } | undefined;

const from = (cursor: Cursor) => ({ field: "at", op: "lte", value: cursor.at });

const ofGroup = (only: Only) => (only && "group" in only ? [is("group", only.group)] : []);

/** The business's pinned posts, the newest first: on top of the first page, and nowhere below. */
async function pinnedPosts(ctx: ExtensionContext, only: Only): Promise<HostRecord[]> {
  const now = new Date().toISOString();
  const { items } = await mine(ctx, POST, {
    filter: {
      and: [
        is("state", "shown"),
        is("kind", "business"),
        { field: "pinnedUntil", op: "gt", value: now },
        { field: "at", op: "lte", value: now },
        ...ofGroup(only),
      ],
    },
    sort: { field: "at", direction: "desc" },
    limit: MOST_PINNED,
  });
  return items;
}

const hasNoObject = (error: unknown, object: string) =>
  error instanceof OpsCallError &&
  error.code === "invalid_input" &&
  (error.details as { object?: unknown } | undefined)?.object === object;

/** The Content pack's news as the public reads it; none where the pack is not on. */
async function newsPosts(
  ctx: ExtensionContext,
  cursor: Cursor,
  limit: number,
  business: string | null,
): Promise<Post[]> {
  let page: Page;
  try {
    const categories = await ctx.ops.call<Page>("public.list", {
      object: NEWS_CATEGORY,
      filter: is("slug", NEWS_SLUG),
      limit: 1,
    });
    const category = categories.items[0]?.id;
    if (!category) return [];
    page = await ctx.ops.call<Page>("content.list", {
      object: NEWS,
      filter: {
        and: [is("category", category), { field: "date", op: "lte", value: cursor.at }],
      },
      sort: { field: "date", direction: "desc" },
      limit,
    });
  } catch (error) {
    // The business has no Content pack, so it has no news of that kind: the host knows no such object.
    if (hasNoObject(error, NEWS_CATEGORY)) return [];
    throw error;
  }
  return page.items.map(({ id: newsId, values: v }) => {
    const cover = v.cover as { media?: unknown; alt?: unknown } | null | undefined;
    return {
      id: newsId,
      words: text(v.excerpt) ?? "",
      name: business ?? "News",
      business: true,
      picture: null,
      group: null,
      at: text(v.date) ?? text(v.publishedAt),
      yours: false,
      pinned: false,
      photos: [],
      news: {
        title: text(v.title) ?? "News",
        slug: text(v.slug),
        cover:
          typeof cover?.media === "string"
            ? { media: cover.media, alt: text(cover.alt) ?? "" }
            : null,
      },
      likes: NONE,
      comments: NONE,
    };
  });
}

/** Records as the app shows them, before what the others said and their pictures. */
const plain =
  (groups: ReadonlyMap<string, string>, pinned: ReadonlySet<string>) =>
  (record: HostRecord): Post => {
    const v = record.values;
    const groupId = text(v.group);
    return {
      id: record.id,
      words: text(v.words) ?? "",
      name: text(v.shownName) ?? "Someone",
      business: v.kind === "business",
      picture: null,
      group: groupId ? { id: groupId, name: groups.get(groupId) ?? "Group" } : null,
      at: text(v.at) ?? text(v.createdAt) ?? record.createdAt ?? null,
      // Only their own record says who made it: another's never does.
      yours: Boolean(v.author),
      pinned: pinned.has(record.id),
      photos: PHOTOS.flatMap((name) => text(v[name]) ?? []),
      news: null,
      likes: NONE,
      comments: NONE,
    };
  };

/** Adds how many liked and commented, and the picture of whoever wrote each. */
async function answered(ctx: ExtensionContext, posts: Post[]): Promise<Post[]> {
  const ids = posts.filter((one) => !one.news).map((one) => one.id);
  if (!ids.length) return posts;
  const [counts, pictures] = await Promise.all([
    ctx.ops.call<{
      posts: { id: string; replies: Record<string, { count: number; mine: boolean }> }[];
    }>("circle.replies", { object: POST, ids }),
    picturesOf(ctx, POST, ids),
  ]);
  const replies = new Map(counts.posts.map((p) => [p.id, p.replies]));
  return posts.map((one) => ({
    ...one,
    picture: pictures.get(one.id) ?? null,
    likes: replies.get(one.id)?.[LIKE] ?? NONE,
    comments: replies.get(one.id)?.[COMMENT] ?? NONE,
  }));
}

export const feed = defineTool({
  description:
    "For the signed-in {term:customer}: Home's one list, newest first: the {term:business}'s " +
    "news and posts, and what people posted to everyone or to a group they are in, with how many " +
    "liked and commented. Pinned posts come first on the first page. `only` narrows it to the " +
    "{term:business}'s news or to one group. A post says its author's first name, last initial " +
    "and picture and nothing else about them. Also says whether this person may post now, and " +
    "which of their own posts were removed. Someone who does not take part gets the news alone. " +
    "Read-only.",
  input: z.object({
    only: z.union([z.object({ news: z.literal(true) }), z.object({ group: id })]).optional(),
    cursor: z.string().max(4000).optional().describe("nextCursor from the page before"),
    limit: z.number().int().min(1).max(50).default(20),
  }),
  output: z.object({
    you: z.object({
      on: z.boolean().describe("People's posts are switched on"),
      refusal: z
        .enum(["age", "no_plan"])
        .nullable()
        .describe("Why this person takes no part, or null"),
      pausedUntil: z.string().nullable(),
      toEveryone: z.boolean().describe("A post may be for everyone"),
      replies: z.boolean().describe("Liking and commenting are on"),
      photos: z.boolean().describe("A post may have photos"),
      name: z.string().describe("How others see them"),
      houseRules: z.string().nullable().describe("Shown before a first post; null once read"),
      contact: z.string().nullable().describe("How to reach the {term:business}"),
    }),
    posts: z.array(post),
    removed: z.array(
      z.object({
        kind,
        id: z.string(),
        words: z.string(),
        asked: z
          .enum(["no", "waiting", "answered"])
          .describe("Whether they asked for another look, and whether it stayed removed"),
      }),
    ),
    nextCursor: z.string().nullable(),
  }),
  risk: "read",
  audiences: customer,
  async handler(input, ctx) {
    const cursor = readCursor(input.cursor);
    const first = !input.cursor;
    const { limit } = input;
    const only: Only = input.only;
    const standing = await standingOf(ctx);
    const takesPart = !standing.refusal;
    const { settings } = standing;
    const removedOf = async (object: typeof POST | typeof COMMENT) =>
      first && takesPart
        ? (await mine(ctx, object, { filter: is("state", "removed"), limit: 5 })).items
        : [];
    const [profile, groups, pinned, gone, goneComments] = await Promise.all([
      takesPart ? profileOf(ctx) : null,
      takesPart ? groupsOf(ctx) : ([] as Group[]),
      takesPart ? pinnedPosts(ctx, only) : [],
      removedOf(POST),
      removedOf(COMMENT),
    ]);
    // One more than the page, past what is already shown, says whether there is another page.
    const most = Math.min(100, limit + 1 + cursor.seen.length + pinned.length);
    const [posts, news] = await Promise.all([
      takesPart
        ? mine(ctx, POST, {
            filter: {
              and: [
                is("state", "shown"),
                from(cursor),
                // With people's posts off, the business's are the only ones: one's own go too.
                ...((only && "news" in only) || !standing.on ? [is("kind", "business")] : []),
                ...ofGroup(only),
              ],
            },
            sort: { field: "at", direction: "desc" },
            limit: most,
          })
        : { items: [], nextCursor: null },
      only && "group" in only ? [] : newsPosts(ctx, cursor, most, standing.business),
    ]);
    const onTop = new Set(pinned.map((record) => record.id));
    const draw = plain(new Map(groups.map((g) => [g.id, g.name])), onTop);
    const seen = new Set(cursor.seen);
    const rest = [...posts.items.map(draw), ...news]
      .filter((one) => !seen.has(one.id) && !onTop.has(one.id))
      .sort(newestFirst);
    const page = rest.slice(0, limit);
    const last = page.at(-1);
    const next: Cursor | null =
      rest.length > limit && last?.at
        ? {
            at: new Date(last.at).toISOString(),
            seen: [
              ...(moment(last.at) === moment(cursor.at) ? cursor.seen : []),
              ...page.filter((one) => moment(one.at) === moment(last.at)).map((one) => one.id),
            ].slice(-40),
          }
        : null;
    const removed = (of: "post" | "comment") => (record: HostRecord) => ({
      kind: of,
      id: record.id,
      words: text(record.values.words) ?? "",
      asked: record.values.lookedAgainAt
        ? ("answered" as const)
        : record.values.askedAgainAt
          ? ("waiting" as const)
          : ("no" as const),
    });
    return {
      you: {
        on: standing.on,
        refusal: standing.refusal,
        pausedUntil: standing.pausedUntil,
        toEveryone: standing.everyone,
        replies: standing.replies[COMMENT] ?? false,
        photos: standing.photos,
        name: standing.name,
        houseRules: profile?.values.rulesSeenAt ? null : text(settings.houseRules),
        contact: text(settings.contact),
      },
      posts: await answered(ctx, [...(first ? pinned.map(draw) : []), ...page]),
      removed: [...gone.map(removed("post")), ...goneComments.map(removed("comment"))],
      nextCursor: next ? JSON.stringify(next) : null,
    };
  },
});

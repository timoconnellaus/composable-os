// What the business does in Community (stage 149): post as itself, and answer what was reported.
//
// "To check" is every post and comment with an open report, and every one that was removed whose
// author asked for another look. Reading it needs `community:check`, a restricted permission:
// admins hold it and choose who else does. Answering is a person's own act (`humanOnly`): an
// assistant never decides what somebody may say. Each answer closes every open report on the item,
// so the host shows it again (kept) or it stays gone (removed), and is in the audit log as any
// call is.
import { defineTool, type ExtensionContext, OpsCallError, z } from "@composable-os/sdk";
import { STARTER_WORDS } from "./blocked-words.ts";
import {
  CHECK,
  COMMENT,
  GROUP,
  type HostRecord,
  MAX_WORDS,
  PAUSE_DAYS,
  type Page,
  POST,
  PROFILE,
  REASON_VALUES,
  REPORT,
  type Reason,
} from "./names.ts";
import { codeOf, id, kind, objectOf, text } from "./tools.ts";

type Kind = z.infer<typeof kind>;
const DAY_MS = 86_400_000;

const is = (field: string, value: unknown) => ({ field, op: "eq", value });
const all = (ctx: ExtensionContext, object: string, input: Record<string, unknown> = {}) =>
  ctx.ops.call<Page>("record.list", { object, ...input });
const atOf = (record: HostRecord) => text(record.values.createdAt) ?? record.createdAt ?? null;

export const gymPost = defineTool({
  description:
    "Posts to the community as the {term:business}: news for everyone, or for one group. It " +
    "shows under the {term:business}'s name at once, whether or not members' posts are switched " +
    "on, to everyone who takes part. Up to 2,000 letters. An AI's call waits for a person.",
  input: z.object({
    words: z.string().trim().min(1).max(MAX_WORDS),
    group: id.optional().describe("One group. Left out: everyone."),
  }),
  output: z.object({ id: z.string() }),
  risk: "write",
  personApproves: true,
  async handler(input, ctx) {
    const { orgName } = await ctx.ops.call<{ orgName?: string | null }>("settings.get", {});
    const made = await ctx.ops.call<HostRecord>("record.create", {
      object: POST,
      values: {
        words: input.words,
        kind: "business",
        state: "shown",
        ...(orgName ? { shownName: orgName } : {}),
        ...(input.group ? { group: input.group } : {}),
      },
    });
    return { id: made.id };
  },
});

const reported = z.object({
  reason: z.enum(REASON_VALUES),
  by: z.string().describe("Who reported it"),
  at: z.string().nullable(),
});

const item = z.object({
  kind,
  id: z.string(),
  words: z.string(),
  author: z.object({ id: z.string().nullable(), name: z.string() }),
  group: z.string().nullable().describe("The group's name; null for everyone"),
  at: z.string().nullable().describe("When it was posted"),
  reports: z.array(reported).describe("Open reports, the newest first"),
  askedAgainAt: z.string().nullable().describe("Removed, and its author asked for another look"),
  since: z.string().nullable().describe("When it last needed a look"),
});
type Item = z.infer<typeof item>;

/** Names by id: of people, or of groups. */
async function namesOf(
  ctx: ExtensionContext,
  of: "person" | typeof GROUP,
  ids: readonly (string | null)[],
): Promise<Map<string, string>> {
  const wanted = [...new Set(ids.filter((one): one is string => one !== null))];
  const names = new Map<string, string>();
  for (let i = 0; i < wanted.length; i += 100) {
    const page = {
      filter: { field: "id", op: "in", value: wanted.slice(i, i + 100) },
      limit: 100,
    };
    if (of === "person") {
      const { items } = await ctx.ops.call<{ items: { id: string; displayName?: unknown }[] }>(
        "person.list",
        { ...page, fields: ["id", "displayName"] },
      );
      for (const person of items) names.set(person.id, text(person.displayName) ?? "Someone");
    } else {
      const { items } = await all(ctx, of, page);
      for (const group of items) names.set(group.id, text(group.values.name) ?? "Group");
    }
  }
  return names;
}

/** What each report is about: the post, or the comment. */
const about = (record: HostRecord): { kind: Kind; id: string } | null => {
  const postId = text(record.values.post);
  const commentId = text(record.values.comment);
  if (commentId) return { kind: "comment", id: commentId };
  return postId ? { kind: "post", id: postId } : null;
};

const keyOf = (of: { kind: Kind; id: string }) => `${of.kind}:${of.id}`;

/** Every item for `ids`, with its open reports, author and group. */
async function itemsFor(
  ctx: ExtensionContext,
  wanted: readonly { kind: Kind; id: string }[],
  reports: readonly HostRecord[],
): Promise<Item[]> {
  const read = async (of: Kind) => {
    const ids = [...new Set(wanted.filter((w) => w.kind === of).map((w) => w.id))];
    const out: HostRecord[] = [];
    for (let i = 0; i < ids.length; i += 100) {
      const page = await all(ctx, objectOf(of), {
        filter: { field: "id", op: "in", value: ids.slice(i, i + 100) },
        limit: 100,
      });
      out.push(...page.items);
    }
    return out;
  };
  const [posts, comments] = await Promise.all([read("post"), read("comment")]);
  // A comment is in its post's group.
  const missing = comments
    .map((c) => text(c.values.post))
    .filter((p): p is string => p !== null && !posts.some((post) => post.id === p));
  const parents = missing.length
    ? (
        await all(ctx, POST, {
          filter: { field: "id", op: "in", value: [...new Set(missing)].slice(0, 100) },
          limit: 100,
        })
      ).items
    : [];
  const groupOfPost = new Map(
    [...posts, ...parents].map((post) => [post.id, text(post.values.group)]),
  );
  const found = [
    ...posts.map((record) => ({ kind: "post" as const, record })),
    ...comments.map((record) => ({ kind: "comment" as const, record })),
  ];
  const [people, groups] = await Promise.all([
    namesOf(ctx, "person", [
      ...found.map((f) => text(f.record.values.author)),
      ...reports.map((r) => text(r.values.person)),
    ]),
    namesOf(ctx, GROUP, [...groupOfPost.values()]),
  ]);
  const byItem = new Map<string, HostRecord[]>();
  for (const report of reports) {
    const of = about(report);
    if (of) byItem.set(keyOf(of), [...(byItem.get(keyOf(of)) ?? []), report]);
  }
  return found.map(({ kind: of, record }) => {
    const v = record.values;
    const author = text(v.author);
    const groupId = of === "post" ? text(v.group) : (groupOfPost.get(text(v.post) ?? "") ?? null);
    const open = byItem.get(keyOf({ kind: of, id: record.id })) ?? [];
    const askedAgainAt = v.state === "removed" && !v.lookedAgainAt ? text(v.askedAgainAt) : null;
    return {
      kind: of,
      id: record.id,
      words: text(v.words) ?? "",
      author: {
        id: author,
        name: (author && people.get(author)) || text(v.shownName) || "Someone",
      },
      group: groupId ? (groups.get(groupId) ?? null) : null,
      at: atOf(record),
      reports: open.map((r) => ({
        reason: (text(r.values.reason) ?? "other") as Reason,
        by: people.get(text(r.values.person) ?? "") ?? "Someone",
        at: atOf(r),
      })),
      askedAgainAt,
      since: open[0] ? atOf(open[0]) : askedAgainAt,
    };
  });
}

const openReports = (ctx: ExtensionContext, filter: unknown[] = [], limit = 100) =>
  all(ctx, REPORT, {
    filter: { and: [is("state", "open"), ...filter] },
    sort: { field: "createdAt", direction: "desc" },
    limit,
  });

export const toCheck = defineTool({
  description:
    "Posts and comments waiting for someone on the staff to look: each one reported, with why, " +
    "who by and when, and each one removed whose author asked for another look. Newest first. " +
    "Hidden from whoever reported it until it is answered. Read-only.",
  input: z.object({}),
  output: z.object({ items: z.array(item), more: z.boolean() }),
  risk: "read",
  permission: CHECK,
  async handler(_input, ctx) {
    const asked = (object: string) =>
      all(ctx, object, {
        filter: {
          and: [
            is("state", "removed"),
            { field: "askedAgainAt", op: "is_not_null" },
            { field: "lookedAgainAt", op: "is_null" },
          ],
        },
        limit: 50,
      });
    const [reports, posts, comments] = await Promise.all([
      openReports(ctx),
      asked(POST),
      asked(COMMENT),
    ]);
    const wanted = [
      ...reports.items.map(about).filter((of): of is { kind: Kind; id: string } => of !== null),
      ...posts.items.map((r) => ({ kind: "post" as const, id: r.id })),
      ...comments.items.map((r) => ({ kind: "comment" as const, id: r.id })),
    ];
    const items = await itemsFor(ctx, wanted, reports.items);
    items.sort((a, b) => (b.since ?? "").localeCompare(a.since ?? ""));
    return {
      items,
      more: Boolean(reports.nextCursor ?? posts.nextCursor ?? comments.nextCursor),
    };
  },
});

/** The item named, with its open reports. Not found when neither is there. */
async function one(ctx: ExtensionContext, of: { kind: Kind; id: string }): Promise<Item> {
  const reports = await openReports(ctx, [is(of.kind, of.id)]);
  const found = (await itemsFor(ctx, [of], reports.items))[0];
  if (!found) throw new OpsCallError("not_found", "This isn't there any more");
  return found;
}

export const checkItem = defineTool({
  description:
    "One post or comment that waits for a look, with what is around it (the post it answers and " +
    "the comments beside it), who reported it and why, and how many of its author's posts and " +
    "comments were removed before. Read-only.",
  input: z.object({ kind, id }),
  output: z.object({
    item,
    around: z.array(
      z.object({
        id: z.string(),
        name: z.string(),
        words: z.string(),
        at: z.string().nullable(),
        this: z.boolean().describe("The one that was reported"),
      }),
    ),
    removedBefore: z.number(),
    pausedUntil: z.string().nullable(),
  }),
  risk: "read",
  permission: CHECK,
  async handler(input, ctx) {
    const found = await one(ctx, input);
    const record = await ctx.ops.call<HostRecord>("record.get", {
      object: objectOf(input.kind),
      id: input.id,
    });
    const postId = input.kind === "post" ? input.id : text(record.values.post);
    const [top, replies] = postId
      ? await Promise.all([
          all(ctx, POST, { filter: is("id", postId), limit: 1 }),
          all(ctx, COMMENT, {
            filter: { and: [is("post", postId), is("state", "shown")] },
            sort: { field: "createdAt", direction: "asc" },
            limit: 100,
          }),
        ])
      : [{ items: [] }, { items: [] }];
    // Two either side of a comment, or a post's first few.
    const at = replies.items.findIndex((r) => r.id === input.id);
    const near =
      at < 0 ? replies.items.slice(0, 3) : replies.items.slice(Math.max(0, at - 2), at + 3);
    const around = [...top.items, ...near];
    if (!around.some((r) => r.id === input.id)) around.push(record);
    const author = found.author.id;
    const [posts, comments, profile] = author
      ? await Promise.all([
          all(ctx, POST, { filter: { and: [is("author", author), is("state", "removed")] } }),
          all(ctx, COMMENT, { filter: { and: [is("author", author), is("state", "removed")] } }),
          all(ctx, PROFILE, { filter: is("person", author), limit: 1 }),
        ])
      : [{ items: [] }, { items: [] }, { items: [] }];
    const until = text(profile.items[0]?.values.pausedUntil);
    return {
      item: found,
      around: around.map((r) => ({
        id: r.id,
        name: text(r.values.shownName) ?? "Someone",
        words: text(r.values.words) ?? "",
        at: atOf(r),
        this: r.id === input.id,
      })),
      removedBefore: [...posts.items, ...comments.items].filter((r) => r.id !== input.id).length,
      pausedUntil: until && Date.parse(until) > Date.now() ? until : null,
    };
  },
});

/** Answers every open report on an item: `kept` shows it again, `removed` leaves it gone. */
async function answer(
  ctx: ExtensionContext,
  of: { kind: Kind; id: string },
  state: "kept" | "removed",
): Promise<void> {
  const before = await ctx.ops.call<HostRecord>("record.get", {
    object: objectOf(of.kind),
    id: of.id,
  });
  // Put back, a later removal may be asked about again; removed after they asked, that is the
  // answer, and it is asked once.
  const values =
    state === "kept"
      ? { state: "shown", askedAgainAt: null, lookedAgainAt: null }
      : {
          state: "removed",
          ...(before.values.askedAgainAt ? { lookedAgainAt: new Date().toISOString() } : {}),
        };
  await ctx.ops.call("record.update", { object: objectOf(of.kind), id: of.id, values });
  // Every one of them: a report left open would keep hiding what was put back.
  for (let page = 0; page < 20; page++) {
    const { items } = await openReports(ctx, [is(of.kind, of.id)]);
    for (const report of items) {
      await ctx.ops.call("record.update", { object: REPORT, id: report.id, values: { state } });
    }
    if (items.length < 100) break;
  }
}

const answered = z.object({ id: z.string(), state: z.enum(["shown", "removed"]) });

export const removeIt = defineTool({
  description:
    "Removes a post or comment for everyone and answers its reports. Its author is told in one " +
    "line and may ask for another look. It can be put back.",
  input: z.object({ kind, id }),
  output: answered,
  risk: "write",
  permission: CHECK,
  humanOnly: true,
  async handler(input, ctx) {
    await answer(ctx, input, "removed");
    return { id: input.id, state: "removed" as const };
  },
});

export const putBack = defineTool({
  description:
    "Shows a reported or removed post or comment to everyone again, with its likes and comments, " +
    "and answers its reports. Whoever reported it still doesn't see it.",
  input: z.object({ kind, id }),
  output: answered,
  risk: "write",
  permission: CHECK,
  humanOnly: true,
  async handler(input, ctx) {
    await answer(ctx, input, "kept");
    return { id: input.id, state: "shown" as const };
  },
});

export const removeAndPause = defineTool({
  description:
    `Removes a post or comment, and stops its author posting and commenting for ${PAUSE_DAYS} ` +
    "days. They can still read, report and block, and are told until when. The business's own " +
    "posts have nobody to pause.",
  input: z.object({ kind, id }),
  output: z.object({ id: z.string(), pausedUntil: z.string() }),
  risk: "write",
  permission: CHECK,
  humanOnly: true,
  async handler(input, ctx) {
    const record = await ctx.ops.call<HostRecord>("record.get", {
      object: objectOf(input.kind),
      id: input.id,
    });
    const author = text(record.values.author);
    if (!author) {
      throw new OpsCallError("invalid_input", "This is the business's own post", {
        rule: "no_author",
      });
    }
    const pausedUntil = new Date(Date.now() + PAUSE_DAYS * DAY_MS).toISOString();
    await pause(ctx, author, pausedUntil);
    await answer(ctx, input, "removed");
    return { id: input.id, pausedUntil };
  },
});

async function pause(ctx: ExtensionContext, person: string, until: string | null): Promise<void> {
  const kept = async () =>
    (await all(ctx, PROFILE, { filter: is("person", person), limit: 1 })).items[0];
  const values = { pausedUntil: until };
  const change = (profile: HostRecord) =>
    ctx.ops.call("record.update", { object: PROFILE, id: profile.id, values });
  const profile = await kept();
  if (profile) return void (await change(profile));
  try {
    await ctx.ops.call("record.create", { object: PROFILE, values: { person, ...values } });
  } catch (error) {
    // They read the house rules at the same moment: change the one that was made.
    const made = codeOf(error) === "conflict" ? await kept() : undefined;
    if (!made) throw error;
    await change(made);
  }
}

export const endPause = defineTool({
  description: "Lets a paused person post and comment again now, before their pause ends.",
  input: z.object({ personId: id }),
  output: z.object({ ended: z.boolean() }),
  risk: "write",
  permission: CHECK,
  humanOnly: true,
  async handler(input, ctx) {
    await pause(ctx, input.personId, null);
    return { ended: true };
  },
});

export const starterWords = defineTool({
  description:
    "The starter list of words refused in posts and comments, so whoever looks after the " +
    "community can allow one. The words added and allowed here are in the settings. Read-only.",
  input: z.object({}),
  output: z.object({ words: z.array(z.string()) }),
  risk: "read",
  permission: CHECK,
  handler: async () => ({ words: [...STARTER_WORDS] }),
});

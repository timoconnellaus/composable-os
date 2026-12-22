// Feedback's tools (stage 105 step 2). They become operations x.feedback.<tool>, run in the sandbox,
// and reach the host only through ctx.ops. None holds a rule: which moves a comment may make, who
// may make them (done is a person's, through commentDone only) and what each needs are the host's
// (index.ts). Every tool needs feedback:review and runs only on a test environment (`testOnly`,
// ADR 1332): the host refuses each on a live one, before it runs.
//
//   commentAdd    a reviewer's comment on an element of a screen (review mode)
//   commentList   comments by state, by screen, or those waiting for the reviewer
//   commentGet    one comment with its thread of replies
//   commentMove   to seen, working on it, fixed (saying what changed) or back to open
//   commentDone   done: a person's own act (humanOnly), never an agent's
//   replyAdd      a reply, which may ask the reviewer a question, and may move the comment
//   commentWait   what changed since a cursor; the host waits up to 60 seconds for something
import { defineTool, type ExtensionContext, z } from "@composable-os/sdk";

export const COMMENT = "feedback.comment";
export const REPLY = "feedback.reply";
export const REVIEW = "feedback:review";

export const COMMENT_STATES = ["open", "seen", "working", "fixed", "done"] as const;
type CommentState = (typeof COMMENT_STATES)[number];
/** The moves anyone reviewing may make; done is commentDone's. */
const MOVES = ["seen", "working", "fixed", "open"] as const;
const CHANGES = ["added", "moved", "replied", "answered"] as const;
type Change = (typeof CHANGES)[number];

/** The most comments one list or one wait answers. */
export const LIST_LIMIT = 200;
export const WAIT_LIMIT = 50;
/** The longest the host waits for something new (decision 9). */
export const WAIT_SECONDS = 60;

/** A record as record.get, record.create and record.update return it. */
interface HostRecord {
  id: string;
  title: string | null;
  values: Record<string, unknown>;
  createdAt?: string | null;
}

const text = (value: unknown): string | null =>
  value === null || value === undefined || value === "" ? null : String(value);
const num = (value: unknown): number | null =>
  value === null || value === undefined || value === "" ? null : Number(value);
const ids = z.string().min(1).max(64);

/** The first line of what was said, short enough for a title. */
const titleOf = (words: string) => {
  const line = words.trim().split("\n")[0]?.trim() ?? "";
  return line.length > 80 ? `${line.slice(0, 79)}…` : line;
};

/** Who asked, from the host's caller (never the input): the account and whether an agent. */
function whoOf(ctx: ExtensionContext): {
  userId: string | null;
  name: string | null;
  byAgent: boolean;
} {
  const caller = ctx.caller?.kind === "staff" ? ctx.caller : null;
  return {
    userId: caller?.userId ?? null,
    name: caller?.name || null,
    byAgent: caller?.actor === "assistant" || caller?.actor === "mcp",
  };
}

// --- What a comment looks like to its readers ----------------------------------------------------

const elementName = z
  .string()
  .trim()
  .min(3)
  .max(200)
  .regex(/^[a-z]+:\S/, "An element's name is kind:key (ADR 1331)");

const contextSchema = z.object({
  chain: z.array(z.string()),
  pin: z.object({ x: z.number(), y: z.number() }).nullable(),
  consoleErrors: z.array(z.object({ message: z.string(), at: z.string().nullable() })),
  failedRequests: z.array(
    z.object({
      method: z.string(),
      url: z.string(),
      status: z.number(),
      at: z.string().nullable(),
    }),
  ),
});
type Context = z.infer<typeof contextSchema>;

const commentOut = z.object({
  id: z.string(),
  number: z.number().nullable().describe("The comment's number, its pin's: 1 up as they are made"),
  title: z.string().nullable(),
  words: z.string().nullable(),
  state: z.enum(COMMENT_STATES),
  screen: z.string().nullable().describe("The screen's name, screen:<slice>/<place>"),
  element: z.string().nullable().describe("The pinned element's own name"),
  chain: z.array(z.string()).describe("The element's names from the screen down (ADR 1331)"),
  pin: z
    .object({ x: z.number(), y: z.number() })
    .nullable()
    .describe("Where on the element the pin is, from its top left, 0 to 1"),
  address: z.string().nullable().describe("The screen's URL"),
  width: z.number().nullable().describe("The screen's width in CSS pixels"),
  theme: z.enum(["light", "dark"]).nullable(),
  platform: z.enum(["web", "phone"]).nullable(),
  role: z.string().nullable().describe("The role the reviewer was signed in with"),
  madeBy: z.string().nullable().describe("The staff account that made it"),
  madeByName: z.string().nullable(),
  picture: z
    .string()
    .nullable()
    .describe(
      "The picture of the screen: a record file's id, served at /api/files/<id> to whoever may " +
        "read the comment; an agent reads it with file.read, on a test environment only",
    ),
  whatChanged: z.string().nullable().describe("What the fix changed, said when it was fixed"),
  waiting: z
    .boolean()
    .describe("Its latest reply asks the reviewer a question nobody has answered yet"),
  lastReplyAt: z.string().nullable(),
  changedAt: z.string().nullable(),
  lastChange: z.enum(CHANGES).nullable().describe("What its last change was"),
  changedByAgent: z.boolean().describe("Its last change was an agent's"),
});
type CommentOut = z.infer<typeof commentOut>;

function contextOf(value: unknown): Context {
  const v = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  const list = (x: unknown) => (Array.isArray(x) ? (x as Record<string, unknown>[]) : []);
  const pin = v.pin && typeof v.pin === "object" ? (v.pin as Record<string, unknown>) : null;
  return {
    chain: list(v.chain).map(String),
    pin: pin ? { x: Number(pin.x), y: Number(pin.y) } : null,
    consoleErrors: list(v.consoleErrors).map((e) => ({
      message: String(e.message ?? ""),
      at: text(e.at),
    })),
    failedRequests: list(v.failedRequests).map((r) => ({
      method: String(r.method ?? ""),
      url: String(r.url ?? ""),
      status: Number(r.status ?? 0),
      at: text(r.at),
    })),
  };
}

function commentOf(record: HostRecord): CommentOut {
  const v = record.values;
  const context = contextOf(v.context);
  const state = (text(v.state) ?? "open") as CommentState;
  return {
    id: record.id,
    number: num(v.number),
    title: text(v.title) ?? record.title,
    words: text(v.words),
    state,
    screen: text(v.screen),
    element: text(v.element),
    chain: context.chain,
    pin: context.pin,
    address: text(v.address),
    width: num(v.width),
    theme: (text(v.theme) as "light" | "dark" | null) ?? null,
    platform: (text(v.platform) as "web" | "phone" | null) ?? null,
    role: text(v.role),
    madeBy: text(v.madeBy),
    madeByName: text(v.madeByName),
    picture: text(v.screenshot),
    whatChanged: text(v.whatChanged),
    // As the object's `waiting` formula says, read from the same fields.
    waiting: v.lastReplyAsks === true && state !== "done",
    lastReplyAt: text(v.lastReplyAt),
    changedAt: text(v.changedAt),
    lastChange: (text(v.lastChange) as Change | null) ?? null,
    changedByAgent: v.changedByAgent === true,
  };
}

const readComment = (ctx: ExtensionContext, id: string) =>
  ctx.ops.call<HostRecord>("record.get", { object: COMMENT, id });

/** The values every change to a comment writes beside it: when, what, and whose. */
function touched(change: Change, byAgent: boolean, now: string) {
  return { changedAt: now, lastChange: change, changedByAgent: byAgent };
}

// --- Add -----------------------------------------------------------------------------------------

export const commentAdd = defineTool({
  description:
    "Add a review comment on an element of a screen of the running app, as review mode does: " +
    "what is wrong (words), the element's chain of names from the screen down (ADR 1331: " +
    "screen:…, dialog:…, field:…), where on the element the pin is, the screen's address, " +
    "width, theme and platform, the role the reviewer is signed in with, the console errors and " +
    "failed requests just before (the last 20 of each), and the picture of the screen (the id " +
    "of a record file the caller uploaded, which the comment then keeps). It starts open. Only " +
    "on a test environment. Returns the comment.",
  input: z.object({
    words: z.string().trim().min(1).max(5000).describe("What is wrong, in the reviewer's words"),
    chain: z
      .array(elementName)
      .min(1)
      .max(20)
      .describe("The element's names from the screen down; the last is the pinned element"),
    pin: z
      .object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) })
      .optional()
      .describe("Where on the element the pin is, from its top left, 0 to 1"),
    address: z.string().trim().min(1).max(2000).describe("The screen's URL"),
    width: z.number().int().min(0).max(10_000).describe("The screen's width in CSS pixels"),
    theme: z.enum(["light", "dark"]),
    platform: z.enum(["web", "phone"]).default("web"),
    role: z
      .string()
      .trim()
      .max(80)
      .optional()
      .describe("The role the reviewer is signed in with (admin, member, a pack role)"),
    consoleErrors: z
      .array(z.object({ message: z.string().max(2000), at: z.string().max(40).optional() }))
      .max(20)
      .default([])
      .describe("The last console errors before the comment, oldest first"),
    failedRequests: z
      .array(
        z.object({
          method: z.string().max(10),
          url: z.string().max(2000),
          status: z.number().int().min(0).max(999).describe("0: no answer at all"),
          at: z.string().max(40).optional(),
        }),
      )
      .max(20)
      .default([])
      .describe("The last failed requests before the comment, oldest first"),
    picture: z
      .string()
      .startsWith("fil_")
      .max(64)
      .optional()
      .describe(
        "The picture of the screen with the pin: the id of the record file you uploaded " +
          "(POST /api/files), not yet attached to anything. The host attaches it to the comment",
      ),
  }),
  output: commentOut,
  permission: REVIEW,
  testOnly: true,
  async handler(input, ctx) {
    const who = whoOf(ctx);
    const now = new Date().toISOString();
    const chain = input.chain;
    const screen = chain.find((name) => name.startsWith("screen:")) ?? null;
    // The next number, after the highest made, done ones included (a number is never used again).
    const last = await ctx.ops.call<{ items: HostRecord[] }>("record.list", {
      object: COMMENT,
      sort: { field: "number", direction: "desc" },
      limit: 1,
    });
    const number = (num(last.items[0]?.values.number) ?? 0) + 1;
    const created = await ctx.ops.call<HostRecord>("record.create", {
      object: COMMENT,
      values: {
        number,
        title: titleOf(input.words),
        words: input.words,
        screen,
        element: chain.at(-1) ?? null,
        context: {
          chain,
          ...(input.pin ? { pin: input.pin } : {}),
          consoleErrors: input.consoleErrors.slice(-20).map((e) => ({
            message: e.message,
            ...(e.at ? { at: e.at } : {}),
          })),
          failedRequests: input.failedRequests.slice(-20).map((r) => ({
            method: r.method,
            url: r.url,
            status: r.status,
            ...(r.at ? { at: r.at } : {}),
          })),
        },
        address: input.address,
        width: input.width,
        theme: input.theme,
        platform: input.platform,
        role: input.role ?? null,
        madeBy: who.userId,
        madeByName: who.name,
        // The reviewer's upload: the host attaches it to this comment, or refuses the write.
        screenshot: input.picture ?? null,
        lastReplyAsks: false,
        ...touched("added", who.byAgent, now),
      },
    });
    return commentOf(created);
  },
});

// --- Read ----------------------------------------------------------------------------------------

export const commentList = defineTool({
  description:
    "Review comments, newest change first: by default every comment not done; narrow by state, " +
    "by screen (its name, screen:<slice>/<place>) or to those waiting for the reviewer (the " +
    "latest reply asks a question nobody has answered). The count waiting is the Review " +
    "button's. Only on a test environment. Read-only.",
  input: z.object({
    state: z.enum(COMMENT_STATES).optional().describe("Only this state; default every but done"),
    screen: z.string().trim().min(1).max(200).optional(),
    waiting: z.boolean().optional().describe("Only those waiting for the reviewer"),
  }),
  output: z.object({
    comments: z.array(commentOut),
    waiting: z.number().describe("How many of them wait for the reviewer"),
    truncated: z.boolean(),
  }),
  risk: "read",
  permission: REVIEW,
  testOnly: true,
  async handler(input, ctx) {
    const and: Record<string, unknown>[] = [
      input.state
        ? { field: "state", op: "eq", value: input.state }
        : { field: "state", op: "neq", value: "done" },
    ];
    if (input.screen) and.push({ field: "screen", op: "eq", value: input.screen });
    if (input.waiting) {
      and.push({ field: "lastReplyAsks", op: "eq", value: true });
      if (input.state === undefined) and.push({ field: "state", op: "neq", value: "done" });
    }
    const page = await ctx.ops.call<{ items: HostRecord[] }>("record.list", {
      object: COMMENT,
      filter: { and },
      sort: { field: "changedAt", direction: "desc" },
      limit: LIST_LIMIT,
    });
    const comments = page.items
      .map(commentOf)
      .sort((a, b) => (b.changedAt ?? "").localeCompare(a.changedAt ?? ""));
    return {
      comments: comments.slice(0, LIST_LIMIT),
      waiting: comments.filter((c) => c.waiting).length,
      truncated: comments.length >= LIST_LIMIT,
    };
  },
});

const replyOut = z.object({
  id: z.string(),
  words: z.string().nullable(),
  asks: z.boolean().describe("A question the reviewer is asked to answer"),
  answers: z.boolean().describe("A person's answer to a comment that was waiting for them"),
  byAgent: z.boolean().describe("Said by an agent (the assistant or an MCP client)"),
  author: z.string().nullable(),
  authorName: z.string().nullable(),
  moved: z.enum(COMMENT_STATES).nullable().describe("The state it moved the comment to"),
  at: z.string().nullable(),
});

function replyOf(record: HostRecord): z.infer<typeof replyOut> {
  const v = record.values;
  return {
    id: record.id,
    words: text(v.words),
    asks: v.asks === true,
    answers: v.answers === true,
    byAgent: v.byAgent === true,
    author: text(v.author),
    authorName: text(v.authorName),
    moved: (text(v.moved) as CommentState | null) ?? null,
    at: text(v.at) ?? record.createdAt ?? null,
  };
}

/** The most replies one comment's answer lists. */
export const REPLIES_LIMIT = 200;

export const commentGet = defineTool({
  description:
    "One review comment with everything it keeps (the words, the element's chain of names, the " +
    "pin, the screen's address, width, theme and platform, the reviewer's role, the console " +
    "errors and failed requests, the picture's record file) and its thread of replies, oldest " +
    "first: who said each, whether it asks or answers a question, and the move it made. Only on " +
    "a test environment. Read-only.",
  input: z.object({ commentId: ids }),
  output: commentOut.extend({
    consoleErrors: z.array(z.object({ message: z.string(), at: z.string().nullable() })),
    failedRequests: z.array(
      z.object({
        method: z.string(),
        url: z.string(),
        status: z.number(),
        at: z.string().nullable(),
      }),
    ),
    replies: z.array(replyOut),
  }),
  risk: "read",
  permission: REVIEW,
  testOnly: true,
  async handler(input, ctx) {
    const [record, replies] = await Promise.all([
      readComment(ctx, input.commentId),
      ctx.ops.call<{ items: HostRecord[] }>("record.list", {
        object: REPLY,
        filter: { field: "comment", op: "eq", value: input.commentId },
        sort: { field: "at", direction: "asc" },
        limit: REPLIES_LIMIT,
      }),
    ]);
    const context = contextOf(record.values.context);
    return {
      ...commentOf(record),
      consoleErrors: context.consoleErrors,
      failedRequests: context.failedRequests,
      replies: replies.items
        .map(replyOf)
        .sort((a, b) => (a.at ?? "").localeCompare(b.at ?? ""))
        .slice(0, REPLIES_LIMIT),
    };
  },
});

// --- Move and reply ------------------------------------------------------------------------------

/**
 * Writes one change to a comment: a move (from where it is now, ADR 0437: of two moves at once,
 * one is made and the other is refused as a conflict), a reply's marks, or both, in one write.
 * Then the reply itself, when there is one. The host refuses a move the object does not declare,
 * one this caller may not make, and fixed without what changed.
 */
async function change(
  ctx: ExtensionContext,
  input: {
    commentId: string;
    to?: CommentState;
    from?: CommentState;
    words?: string;
    asks?: boolean;
  },
): Promise<{ comment: HostRecord; reply: HostRecord | null }> {
  const who = whoOf(ctx);
  const now = new Date().toISOString();
  const current = await readComment(ctx, input.commentId);
  const was = (text(current.values.state) ?? "open") as CommentState;
  const waiting = current.values.lastReplyAsks === true && was !== "done";
  const replying = input.words !== undefined;
  // A person's reply to a comment waiting for them answers it.
  const answers = replying && waiting && !who.byAgent;
  const kind: Change = replying ? (answers ? "answered" : "replied") : "moved";
  const values: Record<string, unknown> = { ...touched(kind, who.byAgent, now) };
  if (input.to !== undefined) {
    values.state = input.to;
    if (input.to === "fixed" && input.words !== undefined) values.whatChanged = input.words;
  }
  if (replying) {
    values.lastReplyAt = now;
    values.lastReplyAsks = input.asks === true;
  }
  const comment = await ctx.ops.call<HostRecord>("record.update", {
    object: COMMENT,
    id: input.commentId,
    ...(input.to !== undefined ? { from: input.from ?? was } : {}),
    values,
  });
  if (!replying) return { comment, reply: null };
  const words = input.words ?? "";
  const reply = await ctx.ops.call<HostRecord>("record.create", {
    object: REPLY,
    values: {
      title: titleOf(words),
      comment: input.commentId,
      words,
      asks: input.asks === true,
      answers,
      byAgent: who.byAgent,
      author: who.userId,
      authorName: who.name,
      moved: input.to ?? null,
      at: now,
    },
  });
  return { comment, reply };
}

const movedOut = z.object({ comment: commentOut, reply: replyOut.nullable() });

const words = z.string().trim().min(1).max(5000);

export const commentMove = defineTool({
  description:
    "Move a review comment: to seen (you have read it), working (on it now), fixed (with words " +
    "saying what changed, which also reply in its thread) or back to open (reopened). Done is " +
    "the reviewer's alone: commentDone, which no agent may call. Give `from`, the state you read, " +
    "to move only from there: a comment moved meanwhile is refused as a conflict. Only on a test " +
    "environment. Returns the comment and the reply, if words were given.",
  input: z.object({
    commentId: ids,
    to: z.enum(MOVES),
    from: z.enum(COMMENT_STATES).optional().describe("Move only from this state"),
    words: words
      .optional()
      .describe("What changed (needed for fixed), or anything else to say; a reply in its thread"),
  }),
  output: movedOut,
  permission: REVIEW,
  testOnly: true,
  async handler(input, ctx) {
    const { comment, reply } = await change(ctx, input);
    return { comment: commentOf(comment), reply: reply ? replyOf(reply) : null };
  },
});

export const commentDone = defineTool({
  description:
    "Mark a review comment done: the reviewer agrees it is right now. A person's own act: the " +
    "assistant and MCP clients are refused. With words, they reply in its thread. Only on a test " +
    "environment. Returns the comment and the reply, if any.",
  input: z.object({
    commentId: ids,
    from: z.enum(COMMENT_STATES).optional().describe("Move only from this state"),
    words: words.optional(),
  }),
  output: movedOut,
  permission: REVIEW,
  humanOnly: true,
  testOnly: true,
  async handler(input, ctx) {
    const { comment, reply } = await change(ctx, { ...input, to: "done" });
    return { comment: commentOf(comment), reply: reply ? replyOf(reply) : null };
  },
});

export const replyAdd = defineTool({
  description:
    "Reply in a review comment's thread. `asks: true` makes it a question for the reviewer: the " +
    "comment then waits for them (a dot on its pin, first in the side panel, counted on the " +
    "Review button) until a person replies. A person's reply to a waiting comment answers it. " +
    "`moveTo` moves the comment in the same write (fixed: the words say what changed). Only on a " +
    "test environment. Returns the comment and the reply.",
  input: z.object({
    commentId: ids,
    words,
    asks: z.boolean().optional().describe("A question the reviewer is asked to answer"),
    moveTo: z.enum(MOVES).optional().describe("Also move the comment to this state"),
    from: z.enum(COMMENT_STATES).optional().describe("With moveTo: move only from this state"),
  }),
  output: z.object({ comment: commentOut, reply: replyOut }),
  permission: REVIEW,
  testOnly: true,
  async handler(input, ctx) {
    const { comment, reply } = await change(ctx, {
      commentId: input.commentId,
      words: input.words,
      ...(input.asks !== undefined ? { asks: input.asks } : {}),
      ...(input.moveTo !== undefined ? { to: input.moveTo } : {}),
      ...(input.from !== undefined ? { from: input.from } : {}),
    });
    if (!reply) throw new Error("A reply was written");
    return { comment: commentOf(comment), reply: replyOf(reply) };
  },
});

// --- Wait ----------------------------------------------------------------------------------------

/** A cursor: the last change seen, and the comments changed at that same instant. */
function readCursor(cursor: string | undefined): { at: string; seen: string[] } | null {
  if (!cursor) return null;
  const [at, list] = cursor.split("|");
  if (!at || Number.isNaN(Date.parse(at))) return null;
  return { at, seen: (list ?? "").split(",").filter(Boolean) };
}

function writeCursor(at: string, seen: string[]): string {
  return seen.length ? `${at}|${seen.join(",")}` : at;
}

export const commentWait = defineTool({
  description:
    "What changed in the review since `cursor`: comments added, moved, replied to or answered, " +
    "each with what its last change was. By default only a person's changes (a new comment, an " +
    "answer to your question, a reopened or done comment), not an agent's own. Without a cursor, " +
    "every comment not done. When nothing has changed the host waits up to 60 seconds " +
    "(`waitSeconds` to wait less) and answers as soon as something does. Call it again with the " +
    "cursor it returns. Only on a test environment. Read-only.",
  input: z.object({
    cursor: z.string().max(2000).optional().describe("The cursor the last call returned"),
    waitSeconds: z
      .number()
      .min(0)
      .max(WAIT_SECONDS)
      .optional()
      .describe("Wait at most this long for something new; default 60, 0 answers at once"),
    by: z
      .enum(["person", "agent", "anyone"])
      .default("person")
      .describe("Whose changes: a person's (default), an agent's, or anyone's"),
  }),
  output: z.object({
    changes: z.array(commentOut).describe("Oldest change first; lastChange says what it was"),
    cursor: z.string().describe("Pass it to the next call"),
    more: z.boolean().describe("More changed than one answer holds: call again at once"),
  }),
  risk: "read",
  permission: REVIEW,
  testOnly: true,
  waits: { until: "changes", maxSeconds: WAIT_SECONDS, everySeconds: 2 },
  async handler(input, ctx) {
    const from = readCursor(input.cursor);
    const and: Record<string, unknown>[] = [];
    if (from) {
      and.push({ field: "changedAt", op: "gte", value: from.at });
      if (input.by !== "anyone") {
        and.push({ field: "changedByAgent", op: "eq", value: input.by === "agent" });
      }
    } else {
      and.push({ field: "state", op: "neq", value: "done" });
    }
    const page = await ctx.ops.call<{ items: HostRecord[] }>("record.list", {
      object: COMMENT,
      filter: { and },
      sort: { field: "changedAt", direction: "asc" },
      limit: WAIT_LIMIT + 1 + (from?.seen.length ?? 0),
    });
    const changed = page.items
      .map(commentOf)
      .filter((c) => !(from && c.changedAt === from.at && from.seen.includes(c.id)))
      .sort((a, b) => (a.changedAt ?? "").localeCompare(b.changedAt ?? ""));
    const changes = changed.slice(0, WAIT_LIMIT);
    const last = changes.at(-1)?.changedAt ?? null;
    if (!last) {
      return {
        changes: [],
        cursor: from ? writeCursor(from.at, from.seen) : new Date().toISOString(),
        more: false,
      };
    }
    // Every comment changed at the last instant answered, so the next call skips exactly those.
    const seen = [
      ...(from && from.at === last ? from.seen : []),
      ...changes.filter((c) => c.changedAt === last).map((c) => c.id),
    ];
    return { changes, cursor: writeCursor(last, seen), more: changed.length > WAIT_LIMIT };
  },
});

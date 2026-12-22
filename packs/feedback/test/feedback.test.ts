// Stage 105 step 2: the Feedback pack against @composable-os/sdk/testing's in-memory host. Its
// manifest passes the contract checks with the states, the restricted permission and the
// test-environment rule the host enforces; every tool composes the host's record operations. The
// host's own side (a testOnly tool refused on a live host, a waited-on read run again) is tested in
// packages/core/test/extension-tool-waits.test.ts.
import { createTestHost, ExtensionToolError } from "@composable-os/sdk/testing";
import { describe, expect, it } from "vitest";
import extension from "../index.ts";
import { REVIEW } from "../tools.ts";

const COMMENT = "feedback.comment";
const REPLY = "feedback.reply";
const OWNER = { kind: "staff" as const, userId: "usr_owner", name: "Tim" };
const AGENT = { caller: OWNER, actor: "mcp" as const };

type Comment = {
  id: string;
  number: number | null;
  state: string;
  waiting: boolean;
  chain: string[];
  screen: string | null;
  element: string | null;
  lastChange: string | null;
  changedByAgent: boolean;
  whatChanged: string | null;
  picture: string | null;
};
type Moved = {
  comment: Comment;
  reply: {
    id: string;
    asks: boolean;
    answers: boolean;
    byAgent: boolean;
    moved: string | null;
  } | null;
};
type Waited = { changes: Comment[]; cursor: string; more: boolean };

const COACH_FIELD = [
  "screen:classes/weekly-classes",
  "dialog:bookings.series.new",
  "field:bookings.series.staffMember",
];

function pinned(extra: Record<string, unknown> = {}) {
  return {
    words: "The coach list is empty\nIt should list the coaches.",
    chain: COACH_FIELD,
    pin: { x: 0.2, y: 0.5 },
    address: "http://localhost:5173/classes/weekly-classes",
    width: 1280,
    theme: "light",
    role: "admin",
    consoleErrors: [{ message: "TypeError: x is undefined", at: "2026-12-16T01:00:00.000Z" }],
    failedRequests: [{ method: "POST", url: "/api/v1/ops", status: 500 }],
    ...extra,
  };
}

const rowOf = (
  host: ReturnType<typeof createTestHost>,
  object: string,
  id: string,
): Record<string, unknown> => host.records.get(object)?.get(id) ?? {};

describe("the Feedback pack (test host)", () => {
  it("passes the contract checks: test environments only, a restricted permission, done a person's", () => {
    const host = createTestHost(extension);
    expect(host.issues).toEqual([]);
    expect(host.manifest.tier).toBe("general");
    // Every tool is the review's: feedback:review, restricted (admins and those granted it), and
    // only on a test environment. Staff only (no audiences opened).
    for (const [name, tool] of Object.entries(host.manifest.tools)) {
      expect(tool.permission, name).toBe(REVIEW);
      expect(tool.testOnly, name).toBe(true);
      expect(tool.audiences, name).toBeUndefined();
    }
    expect(host.manifest.restricted).toEqual([REVIEW]);
    expect(host.manifest.grantable).toEqual([REVIEW]);
    // Done is a person's own act: only commentDone (humanOnly) makes the move.
    expect(host.manifest.tools.commentDone?.humanOnly).toBe(true);
    expect(host.manifest.tools.commentMove?.humanOnly).toBeUndefined();
    const moves = host.manifest.objects.comment?.states?.moves ?? [];
    const intoDone = moves.filter((m) => m.to === "done");
    expect(intoDone).toEqual([
      {
        from: ["open", "seen", "working", "fixed"],
        to: "done",
        by: ["host"],
        tools: ["commentDone"],
      },
    ]);
    for (const move of moves.filter((m) => m.to !== "done")) expect(move.by).toEqual(["staff"]);
    expect(moves.find((m) => m.to === "fixed")?.requires).toEqual(["whatChanged"]);
    // Reopening: back to open from every other state.
    expect(moves.find((m) => m.to === "open")?.from).toEqual(["seen", "working", "fixed", "done"]);
    // What the reviewer saw is the tools' alone.
    const fields = host.manifest.objects.comment?.fields ?? {};
    for (const f of [
      "words",
      "screen",
      "element",
      "context",
      "address",
      "width",
      "theme",
      "platform",
      "role",
      "madeBy",
      "screenshot",
    ]) {
      expect(fields[f]?.readOnly, f).toBe(true);
    }
    // The picture is a record file the comment holds; an agent reads it on a test environment
    // only (ADR 0834, amended 2026-12-16).
    expect(fields.screenshot).toMatchObject({ type: "file", agentReads: "testEnvironment" });
    // The host waits on commentWait, up to 60 seconds.
    expect(host.manifest.tools.commentWait?.waits).toEqual({
      until: "changes",
      maxSeconds: 60,
      everySeconds: 2,
    });
    // In no menu: review mode is the screen.
    expect(host.manifest.objects.comment?.place).toBeUndefined();
  });

  it("refuses every tool on a live host, before it runs", async () => {
    const host = createTestHost(extension, { testEnvironment: false });
    for (const [name, input] of [
      ["commentAdd", pinned()],
      ["commentList", {}],
      ["commentGet", { commentId: "x" }],
      ["commentMove", { commentId: "x", to: "seen" }],
      ["commentDone", { commentId: "x" }],
      ["replyAdd", { commentId: "x", words: "Hi" }],
      ["commentWait", { waitSeconds: 0 }],
    ] as const) {
      const error = await host.runTool(name, input).catch((e: unknown) => e);
      expect(error, name).toBeInstanceOf(ExtensionToolError);
      expect((error as ExtensionToolError).code, name).toBe("forbidden");
      expect((error as ExtensionToolError).details, name).toEqual({
        rule: "test_environment_only",
      });
    }
    expect(host.records.get(COMMENT)?.size ?? 0).toBe(0);
  });

  it("adds a comment with its chain, context and picture, made by the caller", async () => {
    const host = createTestHost(extension);
    const picture = host.upload({ by: OWNER.userId });
    const comment = await host.runTool<Comment>("commentAdd", pinned({ picture }), {
      caller: OWNER,
    });
    expect(comment).toMatchObject({
      number: 1,
      state: "open",
      title: "The coach list is empty",
      screen: "screen:classes/weekly-classes",
      element: "field:bookings.series.staffMember",
      chain: COACH_FIELD,
      pin: { x: 0.2, y: 0.5 },
      width: 1280,
      theme: "light",
      platform: "web",
      role: "admin",
      madeBy: "usr_owner",
      madeByName: "Tim",
      picture,
      waiting: false,
      lastChange: "added",
      changedByAgent: false,
    });
    const row = rowOf(host, COMMENT, comment.id);
    expect(row.context).toEqual({
      chain: COACH_FIELD,
      pin: { x: 0.2, y: 0.5 },
      consoleErrors: [{ message: "TypeError: x is undefined", at: "2026-12-16T01:00:00.000Z" }],
      failedRequests: [{ method: "POST", url: "/api/v1/ops", status: 500 }],
    });
    // Numbered 1 up in the order they are made.
    const second = await host.runTool<Comment>("commentAdd", pinned(), { caller: OWNER });
    expect(second.number).toBe(2);
    // An element's name is kind:key (ADR 1331).
    await expect(host.runTool("commentAdd", pinned({ chain: ["not a name"] }))).rejects.toThrow();
    // At most 20 of each.
    await expect(
      host.runTool(
        "commentAdd",
        pinned({ consoleErrors: Array.from({ length: 21 }, () => ({ message: "e" })) }),
      ),
    ).rejects.toThrow();
  });

  it("keeps the picture as a record file: the reviewer's own upload, attached once", async () => {
    const host = createTestHost(extension);
    const picture = host.upload({ by: OWNER.userId });
    const comment = await host.runTool<Comment>("commentAdd", pinned({ picture }), {
      caller: OWNER,
    });
    // The host attached the upload to the comment, through its file field.
    expect(host.files.get(picture)?.attached).toEqual({
      object: COMMENT,
      id: comment.id,
      field: "screenshot",
    });
    const refused = async (input: Record<string, unknown>, options = {}) => {
      const error = await host
        .runTool("commentAdd", pinned(input), { caller: OWNER, ...options })
        .catch((e: unknown) => e);
      expect(error).toBeInstanceOf(ExtensionToolError);
      return (error as ExtensionToolError).details;
    };
    // One already attached (to that comment), someone else's, and one never uploaded: refused,
    // and no comment is made.
    const before = host.records.get(COMMENT)?.size;
    expect(await refused({ picture })).toMatchObject({ rule: "file_not_found" });
    const theirs = host.upload({ by: "usr_someone_else" });
    expect(await refused({ picture: theirs })).toMatchObject({ rule: "file_not_found" });
    expect(await refused({ picture: "fil_nothing" })).toMatchObject({ rule: "file_not_found" });
    // An agent does not attach what the person uploaded.
    const mine = host.upload({ by: OWNER.userId });
    expect(await refused({ picture: mine }, { actor: "mcp" })).toMatchObject({
      rule: "file_person",
    });
    expect(host.records.get(COMMENT)?.size).toBe(before);
    expect(host.files.get(mine)?.attached).toBeNull();
    // A comment without a picture is still a comment.
    const bare = await host.runTool<Comment>("commentAdd", pinned(), { caller: OWNER });
    expect(bare.picture).toBeNull();
  });

  it("lists by state, by screen and those waiting, and gets one with its thread", async () => {
    const host = createTestHost(extension);
    const picture = host.upload({ by: OWNER.userId });
    const a = await host.runTool<Comment>("commentAdd", pinned({ picture }), { caller: OWNER });
    const b = await host.runTool<Comment>(
      "commentAdd",
      pinned({ words: "Too wide", chain: ["screen:people/people", "list:person"] }),
      { caller: OWNER },
    );
    await host.runTool("commentMove", { commentId: b.id, to: "seen" }, AGENT);
    await host.runTool(
      "replyAdd",
      { commentId: a.id, words: "Which coaches should it list?", asks: true },
      AGENT,
    );
    type List = { comments: Comment[]; waiting: number };
    const all = await host.runTool<List>("commentList", {});
    expect(all.comments.map((c) => c.id).sort()).toEqual([a.id, b.id].sort());
    expect(all.waiting).toBe(1);
    expect(
      (await host.runTool<List>("commentList", { state: "seen" })).comments.map((c) => c.id),
    ).toEqual([b.id]);
    expect(
      (await host.runTool<List>("commentList", { screen: "screen:people/people" })).comments.map(
        (c) => c.id,
      ),
    ).toEqual([b.id]);
    expect(
      (await host.runTool<List>("commentList", { waiting: true })).comments.map((c) => c.id),
    ).toEqual([a.id]);

    const got = await host.runTool<{
      consoleErrors: unknown[];
      failedRequests: unknown[];
      replies: { words: string; asks: boolean; byAgent: boolean }[];
    }>("commentGet", { commentId: a.id });
    expect(got).toMatchObject({ id: a.id, waiting: true, picture });
    expect(got.consoleErrors).toHaveLength(1);
    expect(got.failedRequests).toEqual([
      { method: "POST", url: "/api/v1/ops", status: 500, at: null },
    ]);
    expect(got.replies).toMatchObject([
      { words: "Which coaches should it list?", asks: true, byAgent: true },
    ]);
  });

  it("moves through seen, working and fixed with what changed, and reopens", async () => {
    const host = createTestHost(extension);
    const c = await host.runTool<Comment>("commentAdd", pinned(), { caller: OWNER });
    const seen = await host.runTool<Moved>("commentMove", { commentId: c.id, to: "seen" }, AGENT);
    expect(seen.comment).toMatchObject({
      state: "seen",
      lastChange: "moved",
      changedByAgent: true,
    });
    expect(seen.reply).toBeNull();
    await host.runTool("commentMove", { commentId: c.id, to: "working", from: "seen" }, AGENT);
    const fixed = await host.runTool<Moved>(
      "commentMove",
      { commentId: c.id, to: "fixed", words: "The list reads the coaches' accounts now." },
      AGENT,
    );
    expect(fixed.comment).toMatchObject({
      state: "fixed",
      whatChanged: "The list reads the coaches' accounts now.",
      lastChange: "replied",
    });
    expect(fixed.reply).toMatchObject({ moved: "fixed", byAgent: true, asks: false });
    // A move from a state it is no longer in is refused (ADR 0437).
    await expect(
      host.runTool("commentMove", { commentId: c.id, to: "seen", from: "open" }, AGENT),
    ).rejects.toMatchObject({ code: "conflict" });
    const reopened = await host.runTool<Moved>(
      "commentMove",
      { commentId: c.id, to: "open", words: "Still empty on the phone width." },
      { caller: OWNER },
    );
    expect(reopened.comment).toMatchObject({ state: "open", changedByAgent: false });
    expect(reopened.reply).toMatchObject({ moved: "open", byAgent: false });
  });

  it("lets only a person mark a comment done: the agent is refused", async () => {
    const host = createTestHost(extension);
    const c = await host.runTool<Comment>("commentAdd", pinned(), { caller: OWNER });
    for (const actor of ["mcp", "assistant"] as const) {
      await expect(
        host.runTool("commentDone", { commentId: c.id }, { caller: OWNER, actor }),
      ).rejects.toMatchObject({ code: "forbidden" });
    }
    expect(rowOf(host, COMMENT, c.id).state).toBe("open");
    // commentMove does not take done.
    await expect(
      host.runTool("commentMove", { commentId: c.id, to: "done" }, AGENT),
    ).rejects.toThrow();
    const done = await host.runTool<Moved>(
      "commentDone",
      { commentId: c.id, words: "Looks right now." },
      { caller: OWNER },
    );
    expect(done.comment.state).toBe("done");
    expect(done.reply).toMatchObject({ moved: "done", byAgent: false });
  });

  it("waits for the owner while the latest reply asks, until a person answers", async () => {
    const host = createTestHost(extension);
    const c = await host.runTool<Comment>("commentAdd", pinned(), { caller: OWNER });
    const asked = await host.runTool<Moved>(
      "replyAdd",
      { commentId: c.id, words: "Every coach, or only those on the class type?", asks: true },
      AGENT,
    );
    expect(asked.comment.waiting).toBe(true);
    expect(asked.reply).toMatchObject({ asks: true, answers: false, byAgent: true });
    expect(rowOf(host, COMMENT, c.id).lastReplyAsks).toBe(true);
    const answered = await host.runTool<Moved>(
      "replyAdd",
      { commentId: c.id, words: "Only those on the class type." },
      { caller: OWNER },
    );
    expect(answered.comment).toMatchObject({ waiting: false, lastChange: "answered" });
    expect(answered.reply).toMatchObject({ asks: false, answers: true, byAgent: false });
    const replies = [...(host.records.get(REPLY)?.values() ?? [])];
    expect(replies).toHaveLength(2);
    // A comment done waits for nobody.
    await host.runTool(
      "replyAdd",
      { commentId: c.id, words: "And the trainers?", asks: true },
      AGENT,
    );
    await host.runTool("commentDone", { commentId: c.id }, { caller: OWNER });
    expect((await host.runTool<Comment>("commentGet", { commentId: c.id })).waiting).toBe(false);
  });

  it("waits: every comment not done without a cursor, then only what changed since", async () => {
    const host = createTestHost(extension);
    const a = await host.runTool<Comment>("commentAdd", pinned(), { caller: OWNER });
    const first = await host.runTool<Waited>("commentWait", { waitSeconds: 0 }, AGENT);
    expect(first.changes.map((c) => c.id)).toEqual([a.id]);
    expect(first.changes[0]?.lastChange).toBe("added");
    // Nothing new: an empty answer once the wait is over, not before.
    const started = Date.now();
    const none = await host.runTool<Waited>(
      "commentWait",
      { cursor: first.cursor, waitSeconds: 1 },
      AGENT,
    );
    expect(none.changes).toEqual([]);
    expect(Date.now() - started).toBeGreaterThanOrEqual(900);
    expect(none.cursor).toBe(first.cursor);
    // The agent's own change wakes nobody waiting for a person's.
    await host.runTool("commentMove", { commentId: a.id, to: "seen" }, AGENT);
    const own = await host.runTool<Waited>(
      "commentWait",
      { cursor: first.cursor, waitSeconds: 0 },
      AGENT,
    );
    expect(own.changes).toEqual([]);
    const agents = await host.runTool<Waited>(
      "commentWait",
      { cursor: first.cursor, waitSeconds: 0, by: "agent" },
      AGENT,
    );
    expect(agents.changes.map((c) => [c.id, c.lastChange])).toEqual([[a.id, "moved"]]);
  }, 15_000);

  it("answers as soon as a person changes something while it waits", async () => {
    const host = createTestHost(extension);
    const a = await host.runTool<Comment>("commentAdd", pinned(), { caller: OWNER });
    await host.runTool("replyAdd", { commentId: a.id, words: "Which ones?", asks: true }, AGENT);
    const { cursor } = await host.runTool<Waited>("commentWait", { waitSeconds: 0 }, AGENT);
    const started = Date.now();
    const waiting = host.runTool<Waited>("commentWait", { cursor, waitSeconds: 30 }, AGENT);
    await new Promise((resolve) => setTimeout(resolve, 200));
    await host.runTool(
      "replyAdd",
      { commentId: a.id, words: "The class type's." },
      { caller: OWNER },
    );
    const b = await host.runTool<Comment>("commentAdd", pinned({ words: "Wrong colour" }), {
      caller: OWNER,
    });
    const woke = await waiting;
    // Within one poll of the change (every 2 seconds), far inside the 30 asked for.
    expect(Date.now() - started).toBeLessThan(5_000);
    expect(woke.changes.map((c) => [c.id, c.lastChange])).toEqual([
      [a.id, "answered"],
      [b.id, "added"],
    ]);
    // The cursor moves past them: the next call sees nothing new.
    const next = await host.runTool<Waited>(
      "commentWait",
      { cursor: woke.cursor, waitSeconds: 0 },
      AGENT,
    );
    expect(next.changes).toEqual([]);
  }, 15_000);
});

// What a member's own tools send to the host and make of its answer. Who may read or write what is
// the host's, and is tried on a real one in apps/runner/test/community.test.ts.
import { describe, expect, it } from "vitest";
import { app, type Row } from "./member-host.ts";

const POSTS: Row[] = [
  {
    id: "pst_1",
    values: {
      words: "Hi",
      at: "2026-03-01T08:00:00Z",
      shownName: "Mei Z",
      state: "shown",
      kind: "member",
    },
  },
  {
    id: "pst_2",
    values: { words: "Mine", shownName: "Tom F", author: "per_tom", state: "removed" },
  },
];

describe("reading", () => {
  it("the feed gives a name and the words, and never an id of who wrote it", async () => {
    const { run } = app({ post: structuredClone(POSTS) });
    const feed = await run("feed", {});
    expect(feed).toMatchObject({
      you: { on: true, houseRules: "Be kind.", contact: "hello@example.com" },
      posts: [
        { id: "pst_1", name: "Mei Z", words: "Hi", yours: false, likes: { count: 3, mine: true } },
      ],
      removed: [{ kind: "post", id: "pst_2", words: "Mine", asked: "no" }],
    });
    expect(JSON.stringify(feed)).not.toContain("per_");
  });

  it("the feed is empty for someone who takes no part, and says why", async () => {
    const { run } = app({ post: structuredClone(POSTS) }, { refusal: "age" });
    expect(await run("feed", {})).toMatchObject({ you: { refusal: "age" }, posts: [] });
  });

  it("comments, blocked and groups name people as others see them", async () => {
    const { run } = app({
      comment: [
        {
          id: "cmt_1",
          values: { post: "pst_1", words: "In!", shownName: "Kai M", state: "shown" },
        },
        {
          id: "cmt_2",
          values: { post: "pst_1", words: "No", shownName: "Kai M", state: "removed" },
        },
      ],
      block: [{ id: "blk_1", values: { person: "per_tom", shownName: "Dean H" } }],
    });
    const { comments } = await run<{ comments: unknown[] }>("comments", { postId: "pst_1" });
    expect(comments).toEqual([
      { id: "cmt_1", words: "In!", name: "Kai M", at: null, picture: null, yours: false },
    ]);
    expect(await run("blocked")).toEqual({ people: [{ blockId: "blk_1", name: "Dean H" }] });
    expect(await run("groups")).toEqual({ groups: [] });
  });
});

describe("a member's own acts", () => {
  it("like: once however often it is pressed, and taken back", async () => {
    const pressed = app({}, {}, "conflict");
    expect(await pressed.run("like", { postId: "pst_1" })).toEqual({ on: true });
    const { run, rows } = app({ like: [{ id: "lik_1", values: { post: "pst_1" } }] });
    expect(await run("like", { postId: "pst_1", on: false })).toEqual({ on: false });
    expect(rows.like).toEqual([]);
    await expect(app({}, {}, "forbidden").run("like", { postId: "pst_1" })).rejects.toThrow();
  });

  it("takeBack deletes what they wrote", async () => {
    const { run, rows } = app({ post: structuredClone(POSTS) });
    expect(await run("takeBack", { kind: "post", id: "pst_2" })).toEqual({ deleted: true });
    expect(rows.post?.map((row) => row.id)).toEqual(["pst_1"]);
    await expect(run("takeBack", { kind: "comment", id: "cmt_9" })).rejects.toThrow("Not found");
  });

  it("report names the post or comment and why, and nothing about who", async () => {
    const { run, calls } = app();
    await run("report", { kind: "comment", id: "cmt_1", reason: "unkind" });
    expect(calls).toEqual([
      ["create", { object: "community.report", values: { comment: "cmt_1", reason: "unkind" } }],
    ]);
    await expect(run("report", { kind: "post", id: "p", reason: "boring" })).rejects.toThrow();
  });

  it("block names what they wrote, never a person, and unblock takes it back", async () => {
    const { run, calls, rows } = app();
    expect(await run("block", { of: "post", id: "pst_1" })).toEqual({ blocked: true });
    expect(calls).toEqual([["create", { object: "community.block", values: { post: "pst_1" } }]]);
    const blockId = rows.block?.[0]?.id;
    expect(await run("unblock", { blockId })).toEqual({ unblocked: true });
    expect(rows.block).toEqual([]);
    expect(await app({}, {}, "conflict").run("block", { of: "post", id: "pst_1" })).toEqual({
      blocked: true,
    });
  });

  it("join and leave keep one record of a person in a group", async () => {
    const { run, rows } = app();
    await run("join", { groupId: "grp_run" });
    await run("leave", { groupId: "grp_run" });
    expect(rows.member?.map((row) => row.values.state)).toEqual(["left"]);
    await run("join", { groupId: "grp_run" });
    expect(rows.member?.map((row) => row.values.state)).toEqual(["in"]);
  });

  it("rulesRead is kept once", async () => {
    const { run, calls } = app();
    await run("rulesRead");
    await run("rulesRead");
    expect(calls).toHaveLength(1);
    expect(await run("feed", {})).toMatchObject({ you: { houseRules: null } });
  });

  it("askAgain works on something removed, and once", async () => {
    const { run, calls } = app({ post: structuredClone(POSTS) });
    await run("askAgain", { kind: "post", id: "pst_2" });
    await run("askAgain", { kind: "post", id: "pst_2" });
    expect(calls).toHaveLength(1);
    await expect(run("askAgain", { kind: "post", id: "pst_1" })).rejects.toThrow("wasn't removed");
  });
});

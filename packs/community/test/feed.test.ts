// Home's one list (stage 156): the news, the business's posts and people's, by time, a page at a
// time, and what the business posts. Who may read a post is the host's, tried on a real one in
// apps/runner/test/community.test.ts.
import { describe, expect, it } from "vitest";
import { app, type Row, type Values } from "./member-host.ts";

const at = (hour: number, day = 1) => `2026-03-0${day}T${String(hour).padStart(2, "0")}:00:00.000Z`;
const said = (id: string, when: string, more: Values = {}): Row => ({
  id,
  values: { words: id, shownName: "Mei Z", state: "shown", kind: "member", at: when, ...more },
});
const NEWS = {
  "content.category": [{ id: "cat_news", values: { slug: "news" } }],
  "content.post": [
    {
      id: "art_1",
      values: {
        category: "cat_news",
        title: "Track night is back",
        excerpt: "Thursdays, 6:30 pm.",
        slug: "track-night",
        date: at(9),
        cover: { media: "med_1", alt: "Two people running" },
      },
    },
    { id: "art_2", values: { category: "cat_other", title: "Not news", date: at(10) } },
  ],
};
interface Feed {
  posts: { id: string; pinned: boolean; news: unknown; photos: string[]; picture: unknown }[];
  nextCursor: string | null;
}
const ids = (feed: Feed) => feed.posts.map((post) => post.id);

describe("the feed", () => {
  it("is the news and the posts in one list, the newest first", async () => {
    const { run } = app({ ...NEWS, post: [said("early", at(8)), said("late", at(11))] });
    const feed = await run<Feed>("feed", {});
    expect(ids(feed)).toEqual(["late", "art_1", "early"]);
    expect(feed.posts[1]).toMatchObject({
      name: "Kestrel Lane Gym",
      business: true,
      words: "Thursdays, 6:30 pm.",
      news: { title: "Track night is back", slug: "track-night", cover: { media: "med_1" } },
    });
    expect(ids(await run<Feed>("feed", { only: { news: true } }))).toEqual(["art_1"]);
  });

  it("reads each post once over its pages, two lists and the same moment included", async () => {
    const posts = Array.from({ length: 7 }, (_, i) => said(`p${i}`, at(i < 4 ? 9 : 4 + i)));
    const { run } = app({ ...NEWS, post: posts });
    const seen: string[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < 10; page += 1) {
      const feed = await run<Feed>("feed", { limit: 2, ...(cursor ? { cursor } : {}) });
      seen.push(...ids(feed));
      if (!feed.nextCursor) break;
      cursor = feed.nextCursor;
    }
    expect(seen).toHaveLength(8);
    expect(new Set(seen).size).toBe(8);
    expect([seen[0], seen.at(-1)]).toEqual(["p6", "p4"]);
    await expect(run("feed", { cursor: "{}" })).rejects.toThrow("cursor");
  });

  it("keeps the business's pinned posts on top until their day, once, and nobody else's", async () => {
    const soon = new Date(Date.now() + 86_400_000).toISOString();
    const pinned = { kind: "business", pinnedUntil: soon };
    const { run } = app({
      post: [
        said("old", at(6), pinned),
        said("over", at(5), { kind: "business", pinnedUntil: at(7) }),
        said("mine", at(7), { pinnedUntil: soon }),
        said("new", at(12)),
      ],
    });
    const feed = await run<Feed>("feed", { limit: 2 });
    expect(ids(feed)).toEqual(["old", "new", "mine"]);
    expect(feed.posts.map((post) => post.pinned)).toEqual([true, false, false]);
    const next = await run<Feed>("feed", { limit: 2, cursor: feed.nextCursor });
    expect(ids(next)).toEqual(["over"]);
  });

  it("leaves out what is written for later", async () => {
    const later = new Date(Date.now() + 3_600_000).toISOString();
    const { run } = app({ post: [said("now", at(8)), said("later", later, { kind: "business" })] });
    expect(ids(await run<Feed>("feed", {}))).toEqual(["now"]);
  });

  it("with people's posts off is the business's alone", async () => {
    const { run } = app(
      { ...NEWS, post: [said("theirs", at(8)), said("ours", at(11), { kind: "business" })] },
      { on: false },
    );
    expect(ids(await run<Feed>("feed", {}))).toEqual(["ours", "art_1"]);
  });

  it("gives someone who takes no part the news, and nothing people wrote", async () => {
    const { run } = app({ ...NEWS, post: [said("theirs", at(8))] }, { refusal: "no_plan" });
    expect(ids(await run<Feed>("feed", {}))).toEqual(["art_1"]);
  });

  it("gives a post's photos in order and its writer's picture", async () => {
    const { run } = app({
      post: [said("p", at(8), { photo1: "mfl_a", photo2: "mfl_b", face: "mfl_face" })],
    });
    expect((await run<Feed>("feed", {})).posts[0]).toMatchObject({
      photos: ["mfl_a", "mfl_b"],
      picture: "mfl_face",
    });
  });
});

describe("writing", () => {
  it("a post may be photos alone, up to four, and never nothing", async () => {
    const { run, rows } = app({ profile: [{ id: "pro_1", values: { rulesSeenAt: at(1) } }] });
    await run("write", { words: "", photos: ["mfl_a", "mfl_b"] });
    expect(rows.post?.[0]?.values).toMatchObject({ photo1: "mfl_a", photo2: "mfl_b" });
    expect(Date.parse(String(rows.post?.[0]?.values.at))).toBeGreaterThan(0);
    await expect(run("write", { words: " " })).rejects.toThrow();
    const five = Array.from({ length: 5 }, (_, i) => `mfl_${i}`);
    await expect(run("write", { words: "Hi", photos: five })).rejects.toThrow();
  });

  it("what others see starts off, and each place is its own choice", async () => {
    const { run, rows } = app();
    const off = { onClassLists: false, onChallengeBoards: false, inShoutOuts: false };
    expect(await run("whatOthersSee")).toEqual({ offered: true, name: "Tom F", ...off });
    expect(await run("showMe", { onClassLists: true })).toEqual({ ...off, onClassLists: true });
    expect(await run("showMe", { inShoutOuts: true })).toMatchObject({ onClassLists: true });
    expect(rows.profile).toHaveLength(1);
    expect(await app({}, { refusal: "age" }).run("whatOthersSee")).toMatchObject({
      offered: false,
    });
  });
});

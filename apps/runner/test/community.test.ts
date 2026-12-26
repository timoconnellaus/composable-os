// Stage 149: the Community pack (packs/community) in the real host: installed as a product that
// lists it installs it, its tools run in the sandbox, with real Postgres behind the visibility
// seam (ADR 2090). One test for each line of the stage's "Done when".
import {
  type ActingUser,
  type CustomerPrincipal,
  coreRegistry,
  type InvocationContext,
  type OutsideInvocationContext,
  refreshSchemaRegistry,
} from "@composable-os/core";
import { beforeAll, describe, expect, it } from "vitest";
import { setPreset } from "./automation-fixture.ts";
import { rawSql } from "./database.ts";
import {
  auditFor,
  createAdmin,
  createMember,
  db,
  newCustomer,
  refusal,
  run,
  unique,
} from "./helpers.ts";
import { hostWith } from "./pack-files.ts";

// Content beside it, for the news on Home (stage 156).
const shippedHost = hostWith("community", "content");

const staff = (user: ActingUser, extra: Partial<InvocationContext> = {}): InvocationContext => ({
  actor: "human",
  user,
  origin: { surface: "ui" },
  db,
  extensionHost: shippedHost,
  ...extra,
});
const as = (principal: CustomerPrincipal, ai = false): OutsideInvocationContext => ({
  principal,
  db,
  extensionHost: shippedHost,
  ...(ai ? { origin: { surface: "mcp" as const } } : {}),
});

let admin: ActingUser;
let tom: CustomerPrincipal;
let priya: CustomerPrincipal;
let mei: CustomerPrincipal;
let kai: CustomerPrincipal;
let runClub: string;

interface Feed {
  you: {
    on: boolean;
    refusal: string | null;
    pausedUntil: string | null;
    houseRules: string | null;
  };
  posts: {
    id: string;
    words: string;
    name: string;
    business: boolean;
    yours: boolean;
    group: { name: string } | null;
    likes: { count: number; mine: boolean };
    comments: { count: number; mine: boolean };
    pinned: boolean;
    news: { title: string; slug: string | null } | null;
  }[];
  nextCursor: string | null;
  removed: { id: string; asked: string }[];
}
const feed = (who: CustomerPrincipal, only?: unknown) =>
  run<Feed>("x.community.feed", { limit: 50, ...(only ? { only } : {}) }, as(who));
const seen = async (who: CustomerPrincipal, id: string) =>
  (await feed(who)).posts.find((p) => p.id === id);
const write = async (who: CustomerPrincipal, words: string, group?: string) =>
  (await run<{ id: string }>("x.community.write", { words, ...(group ? { group } : {}) }, as(who)))
    .id;
const comment = async (who: CustomerPrincipal, postId: string, words: string) =>
  (await run<{ id: string }>("x.community.comment", { postId, words }, as(who))).id;
const report = (who: CustomerPrincipal, id: string, kind = "post") =>
  run("x.community.report", { kind, id, reason: "unkind" }, as(who));
/** What a refused tool call said, from the tool or from the host under it. */
async function why(call: Promise<unknown>) {
  const { details, code, message } = await refusal(call);
  const inner = (details?.details ?? details) as Record<string, unknown> | undefined;
  return { code: details?.code ?? code, message, ...inner };
}

async function person(first: string, last: string, plan = true): Promise<CustomerPrincipal> {
  const { principal } = await newCustomer(staff(admin), first, { givenName: first });
  await run(
    "person.update",
    { id: principal.personId, familyName: last, displayName: `${first} ${last}` },
    staff(admin),
  );
  if (plan) await givePlan(principal);
  return principal;
}
async function givePlan(who: CustomerPrincipal) {
  const row: Record<string, unknown> = {
    record_id: `rec_${unique("pass")}`,
    object_type: "memberships.pass",
    person_id: who.personId,
    per: "total",
    zone: "Australia/Sydney",
    live: true,
    updated_at: new Date().toISOString(),
  };
  const keys = Object.keys(row);
  await rawSql.run(
    `INSERT INTO core_allowance (${keys.join(", ")}) VALUES (${keys.map(() => "?").join(", ")})`,
    ...Object.values(row),
  );
}
const settings = (values: Record<string, unknown>) =>
  run("extensionSettings.update", { extension: "community", values }, staff(admin));

beforeAll(async () => {
  admin = await createAdmin();
  await setPreset("balanced");
  await refreshSchemaRegistry(db.query);
  await run("extension.install", { id: "community", shipped: true }, staff(admin));
  await refreshSchemaRegistry(db.query);
  [tom, priya, mei, kai] = [
    await person("Tom", "Ferreira"),
    await person("Priya", "Nair"),
    await person("Mei", "Zhou"),
    await person("Kai", "Mercer"),
  ];
  runClub = (
    await run<{ id: string }>(
      "record.create",
      { object: "community.group", values: { name: "Run Club", lead: "Dana", people: "join" } },
      staff(admin),
    )
  ).id;
}, 180_000);

describe("before a business turns it on", () => {
  it("nobody posts, and only the business's own posts show", async () => {
    const news = await run<{ id: string }>(
      "x.community.gymPost",
      { words: "We're open on Boxing Day from 8." },
      staff(admin),
    );
    const { you, posts } = await feed(priya);
    expect(you).toMatchObject({ on: false, refusal: null });
    expect(posts).toMatchObject([{ id: news.id, business: true, yours: false }]);
    await run("x.community.rulesRead", {}, as(tom));
    expect(await why(run("x.community.write", { words: "Hello" }, as(tom)))).toMatchObject({
      code: "forbidden",
      reason: "off",
    });
    await settings({ on: true });
  });
});

describe("posting", () => {
  it("shows the house rules once, before a first post", async () => {
    expect((await feed(priya)).you.houseRules).toContain("Be kind");
    expect(await why(run("x.community.write", { words: "Hi" }, as(priya)))).toMatchObject({
      rule: "house_rules",
    });
    for (const who of [priya, mei, kai]) await run("x.community.rulesRead", {}, as(who));
    expect((await feed(priya)).you.houseRules).toBeNull();
    expect(await write(priya, "First time down the front today")).toBeTruthy();
  });

  it("another reads it as Tom F, likes it once however often they press, and learns no more", async () => {
    const id = await write(tom, "Anyone up for a run on Sunday?");
    const read = await seen(priya, id);
    expect(read).toMatchObject({ name: "Tom F", yours: false, likes: { count: 0 } });
    expect((await seen(tom, id))?.yours).toBe(true);
    await Promise.all([1, 2, 3].map(() => run("x.community.like", { postId: id }, as(priya))));
    expect((await seen(priya, id))?.likes).toEqual({ count: 1, mine: true });
    expect((await seen(mei, id))?.likes).toEqual({ count: 1, mine: false });

    // By every read a member's client or AI has: never whose it is.
    const everything = JSON.stringify([
      await feed(priya),
      await run("x.community.comments", { postId: id }, as(priya)),
      await run("my.get", { object: "community.post", id }, as(priya)),
      await run("my.list", { object: "community.post" }, as(priya)),
      await run("my.list", { object: "community.like" }, as(mei)),
      await run("x.community.groups", {}, as(priya)),
    ]);
    expect(everything).not.toContain(tom.personId);
    expect(everything).not.toContain("Ferreira");
    expect(
      await refusal(
        run(
          "my.list",
          {
            object: "community.post",
            filter: { field: "author", op: "eq", value: tom.personId },
          },
          as(priya),
        ).then((page) => {
          if (!(page as { items: unknown[] }).items.length) throw { code: "none" };
        }),
      ),
    ).toBeTruthy();

    await run("x.community.like", { postId: id, on: false }, as(priya));
    expect((await seen(priya, id))?.likes).toEqual({ count: 0, mine: false });
  });

  it("refuses a blocked word, the business's own among them, unless it is allowed", async () => {
    const said = (words: string) => why(run("x.community.write", { words }, as(tom)));
    const refused = { message: expect.stringContaining("Change this before you post it") };
    expect(await said("What a wh0re")).toMatchObject({ ...refused, rule: "blocked_word" });
    await settings({ blockedWords: "crossfit, free money", allowedWords: "whore" });
    expect(await said("Get FREE   money!")).toMatchObject({ word: "free money" });
    const id = await write(tom, "What a whore of a hill");
    expect(await why(comment(priya, id, "Try c r o s s f i t"))).toMatchObject({
      word: "crossfit",
    });
    await settings({ blockedWords: "", allowedWords: "" });
  });

  it("its author deletes it; nobody else does, staff change no words", async () => {
    const id = await write(tom, "Posted by mistake");
    expect(await why(run("x.community.takeBack", { kind: "post", id }, as(priya)))).toMatchObject({
      code: "not_found",
    });
    await expect(
      run(
        "record.update",
        { object: "community.post", id, values: { words: "Changed" } },
        staff(admin),
      ),
    ).rejects.toBeTruthy();
    await run("x.community.takeBack", { kind: "post", id }, as(tom));
    expect(await seen(priya, id)).toBeUndefined();
  });

  it("no member writes past the tools", () => {
    for (const name of ["my.create", "my.update", "my.delete"]) {
      expect(coreRegistry.get(name)?.toolOnly).toBe(true);
    }
  });
});

describe("a group", () => {
  it("is read by its people alone: not by address, search, a filter or an AI", async () => {
    await run("x.community.join", { groupId: runClub }, as(tom));
    await run("x.community.join", { groupId: runClub }, as(kai));
    const id = await write(tom, "Meet at the north gate at 6", runClub);
    await comment(kai, id, "See you there");
    expect(await seen(kai, id)).toMatchObject({ group: { name: "Run Club" } });
    for (const ctx of [as(priya), as(priya, true)]) {
      const feeds = await run<Feed>("x.community.feed", { only: { group: runClub } }, ctx);
      expect(feeds.posts).toEqual([]);
      expect(await run("x.community.comments", { postId: id }, ctx)).toMatchObject({
        comments: [],
      });
      expect(await why(run("my.get", { object: "community.post", id }, ctx))).toMatchObject({
        code: "not_found",
      });
      expect(await why(run("x.community.like", { postId: id }, ctx))).toMatchObject({
        code: expect.stringMatching(/not_found|invalid_input|validation/),
      });
      expect(
        await run(
          "my.list",
          {
            object: "community.post",
            filter: { field: "words", op: "contains", value: "north gate" },
          },
          ctx,
        ),
      ).toMatchObject({ items: [] });
    }
    expect(await why(write(priya, "Hello runners", runClub))).toMatchObject({
      code: expect.stringMatching(/not_found|invalid_input|validation/),
    });
    await run("x.community.leave", { groupId: runClub }, as(kai));
    expect(await seen(kai, id)).toBeUndefined();
    await run("x.community.join", { groupId: runClub }, as(kai));
    expect(await seen(kai, id)).toBeTruthy();
  });
});

interface ToCheck {
  items: {
    id: string;
    kind: string;
    author: { name: string };
    group: string | null;
    reports: { reason: string; by: string }[];
    askedAgainAt: string | null;
  }[];
}
const toCheck = () => run<ToCheck>("x.community.toCheck", {}, staff(admin));

describe("something reported", () => {
  it("one report hides it for whoever reported it, two for everyone; put back, it has its likes", async () => {
    const id = await write(tom, "You all lift like a wet towel");
    await run("x.community.like", { postId: id }, as(kai));
    await report(priya, id);
    expect(await seen(priya, id)).toBeUndefined();
    expect(await seen(mei, id)).toBeTruthy();
    await report(mei, id);
    expect(await seen(kai, id)).toBeUndefined();
    // Its author still sees it, and is not told.
    expect(await seen(tom, id)).toBeTruthy();

    const waiting = (await toCheck()).items.find((i) => i.id === id);
    expect(waiting).toMatchObject({ kind: "post", author: { name: "Tom Ferreira" }, group: null });
    expect(waiting?.reports.map((r) => r.by).sort()).toEqual(["Mei Zhou", "Priya Nair"]);

    await run("x.community.putBack", { kind: "post", id }, staff(admin));
    expect((await seen(kai, id))?.likes).toEqual({ count: 1, mine: true });
    expect((await toCheck()).items.some((i) => i.id === id)).toBe(false);
    expect((await auditFor("x.community.putBack", admin.id))[0]).toMatchObject({ outcome: "ok" });
  });

  it("removed, its author is told, asks for another look once, and gets an answer", async () => {
    const id = await write(tom, "Selling protein, message me");
    const reply = await comment(kai, id, "Not here mate");
    await report(priya, reply, "comment");
    expect(
      await run("x.community.checkItem", { kind: "comment", id: reply }, staff(admin)),
    ).toMatchObject({
      item: { reports: [{ by: "Priya Nair" }] },
      around: [
        { id, this: false },
        { id: reply, this: true },
      ],
    });
    await report(priya, id);
    await run("x.community.removeIt", { kind: "post", id }, staff(admin));
    expect(await seen(mei, id)).toBeUndefined();
    expect((await feed(tom)).removed).toMatchObject([{ id, asked: "no" }]);
    await run("x.community.askAgain", { kind: "post", id }, as(tom));
    await run("x.community.askAgain", { kind: "post", id }, as(tom));
    expect((await toCheck()).items.find((i) => i.id === id)?.askedAgainAt).toBeTruthy();
    await run("x.community.removeIt", { kind: "post", id }, staff(admin));
    expect((await feed(tom)).removed).toMatchObject([{ id, asked: "answered" }]);
    expect((await toCheck()).items.some((i) => i.id === id)).toBe(false);
  });

  it("removed and paused, its author reads and makes nothing for 7 days", async () => {
    const who = await person("Dean", "Harrow");
    await run("x.community.rulesRead", {}, as(who));
    const id = await write(who, "Rubbish class, rubbish coach");
    await report(priya, id);
    const { pausedUntil } = await run<{ pausedUntil: string }>(
      "x.community.removeAndPause",
      { kind: "post", id },
      staff(admin),
    );
    expect(Date.parse(pausedUntil) - Date.now()).toBeGreaterThan(6.9 * 86_400_000);
    const page = await feed(who);
    expect(page.you.pausedUntil).toBeTruthy();
    expect(page.posts.length).toBeGreaterThan(0);
    expect(await why(write(who, "Let me back"))).toMatchObject({ reason: "paused" });
    await run("x.community.endPause", { personId: who.personId }, staff(admin));
    expect(await write(who, "Sorry about that")).toBeTruthy();
  });

  it("is looked at by admins and whoever they choose, and answered by a person", async () => {
    const member = await createMember();
    expect(await why(run("x.community.toCheck", {}, staff(member)))).toMatchObject({
      code: "forbidden",
    });
    const id = await write(tom, "One more to look at");
    await report(priya, id);
    const ai = staff(admin, { actor: "assistant" });
    expect(await why(run("x.community.removeIt", { kind: "post", id }, ai))).toMatchObject({
      code: "forbidden",
    });
    await run("x.community.putBack", { kind: "post", id }, staff(admin));
  });
});

describe("a block", () => {
  it("hides each from the other, and can be taken back", async () => {
    const his = await write(kai, "New shoes");
    const hers = await write(mei, "Old shoes");
    await run("x.community.block", { of: "post", id: his }, as(mei));
    await run("x.community.block", { of: "post", id: his }, as(mei)).catch(() => {});
    expect(await seen(mei, his)).toBeUndefined();
    expect(await seen(kai, hers)).toBeUndefined();
    const { people } = await run<{ people: { blockId: string; name: string }[] }>(
      "x.community.blocked",
      {},
      as(mei),
    );
    expect(people).toMatchObject([{ name: "Kai M" }]);
    await run("x.community.unblock", { blockId: people[0]?.blockId }, as(mei));
    expect(await seen(mei, his)).toBeTruthy();
  });

  it("can follow a report of the same post", async () => {
    const id = await write(kai, "Something rude");
    const made = await run<{ reportId: string }>(
      "x.community.report",
      { kind: "post", id, reason: "unkind" },
      as(mei),
    );
    await run("x.community.block", { of: "report", id: made.reportId }, as(mei));
    const { people } = await run<{ people: { blockId: string }[] }>(
      "x.community.blocked",
      {},
      as(mei),
    );
    expect(people).toHaveLength(1);
    await run("x.community.unblock", { blockId: people[0]?.blockId }, as(mei));
  });

  it("never the business", async () => {
    const news = await run<{ id: string }>(
      "x.community.gymPost",
      { words: "New rower in" },
      staff(admin),
    );
    expect(await why(run("x.community.block", { of: "post", id: news.id }, as(mei)))).toMatchObject(
      { reason: "business" },
    );
  });
});

describe("someone who takes no part", () => {
  it("a child gets no feed, and neither they nor an AI posts for them", async () => {
    const leo = await person("Leo", "Nair");
    await rawSql.run(
      "INSERT INTO core_agreement_minor (person_id, set_by, set_at) VALUES (?, ?, ?)",
      leo.personId,
      admin.id,
      new Date().toISOString(),
    );
    for (const ctx of [as(leo), as(leo, true)]) {
      expect(await run("x.community.feed", {}, ctx)).toMatchObject({
        you: { refusal: "age" },
        posts: [],
      });
      expect(await run("x.community.groups", {}, ctx)).toEqual({ groups: [] });
      expect(
        await why(
          run("x.community.rulesRead", {}, ctx).then(() => {
            throw { code: "read" };
          }),
        ),
      ).toBeTruthy();
      expect(await why(run("x.community.write", { words: "Hi" }, ctx))).toMatchObject({
        reason: "age",
      });
    }
  });

  it("someone with no plan or pass reads nothing, their own posts aside", async () => {
    const past = await person("Jarrah", "Simmons", false);
    expect(await feed(past)).toMatchObject({ you: { refusal: "no_plan" }, posts: [] });
    await settings({ holders: false });
    expect((await feed(past)).posts.length).toBeGreaterThan(0);
    await settings({ holders: true });
  });
});

describe("Home (stage 156)", () => {
  const gymPost = async (input: Record<string, unknown>) =>
    (await run<{ id: string }>("x.community.gymPost", input, staff(admin))).id;
  const ids = async (who: CustomerPrincipal) => (await feed(who)).posts.map((one) => one.id);

  it("is news and posts in one list, newest first, with nothing from a group they are not in", async () => {
    await run("extension.install", { id: "content", shipped: true }, staff(admin));
    await refreshSchemaRegistry(db.query);
    const news = await run<{ id: string }>(
      "record.create",
      { object: "content.category", values: { name: "News", slug: "news" } },
      staff(admin),
    );
    const older = await write(tom, "Before the news");
    const { id: piece } = await run<{ id: string }>(
      "record.create",
      {
        object: "content.post",
        values: { title: "The sauna is open", excerpt: "Two hours at a time.", category: news.id },
      },
      staff(admin),
    );
    // A draft is nobody's yet.
    expect(await ids(priya)).not.toContain(piece);
    await run("record.publish", { object: "content.post", id: piece }, staff(admin));
    const newer = await write(tom, "After the news");
    await run("x.community.join", { groupId: runClub }, as(tom));
    const inGroup = await write(tom, "For runners alone", runClub);

    const { posts } = await feed(priya);
    const order = posts.map((one) => one.id);
    expect(order.filter((id) => [older, piece, newer].includes(id))).toEqual([newer, piece, older]);
    expect(order).not.toContain(inGroup);
    expect(posts.every((one) => one.group === null)).toBe(true);
    expect(posts.find((one) => one.id === piece)).toMatchObject({
      name: expect.any(String),
      words: "Two hours at a time.",
      news: { title: "The sauna is open", slug: "the-sauna-is-open" },
    });
    // Page by page it is the same list, with nothing twice and nothing left out.
    const paged: string[] = [];
    let cursor: string | null = null;
    do {
      const page: Feed = await run(
        "x.community.feed",
        { limit: 2, ...(cursor ? { cursor } : {}) },
        as(priya),
      );
      paged.push(...page.posts.map((one) => one.id));
      cursor = page.nextCursor;
    } while (cursor && paged.length < 60);
    expect(paged).toEqual(order);
    // The news alone is there for someone with no plan, and gone from Home once it is taken down.
    const past = await person("Ari", "Lane", false);
    expect((await feed(past)).posts.map((one) => one.id)).toEqual([piece]);
    await run("record.unpublish", { object: "content.post", id: piece }, staff(admin));
    expect(await ids(priya)).not.toContain(piece);
  });

  it("keeps a post for later back from everyone until its time, and a pinned one on top", async () => {
    const day = 86_400_000;
    const dated = (days: number) => new Date(Date.now() + days * day).toISOString();
    const pinned = await gymPost({ words: "Doors open early", pinUntil: dated(3).slice(0, 10) });
    const later = await gymPost({ words: "Not yet", at: dated(2) });
    await write(tom, "Newer than the pinned one");
    expect((await ids(priya))[0]).toBe(pinned);
    for (const ctx of [as(priya), as(priya, true)]) {
      expect(await ids(priya)).not.toContain(later);
      expect(await why(run("my.get", { object: "community.post", id: later }, ctx))).toMatchObject({
        code: "not_found",
      });
      expect(await why(run("x.community.like", { postId: later }, ctx))).toMatchObject({
        code: expect.stringMatching(/not_found|invalid_input|validation/),
      });
    }
    const { posts, timeZone } = await run<{
      posts: { id: string; waiting: boolean; pinnedUntil: string | null }[];
      timeZone: string;
    }>("x.community.gymPosts", {}, staff(admin));
    expect(timeZone).toBeTruthy();
    expect(posts.find((one) => one.id === later)).toMatchObject({ waiting: true });
    // Its time brought forward is refused for one people have read, and taken for one they have not.
    expect(
      await why(run("x.community.changeGymPost", { postId: pinned, at: dated(1) }, staff(admin))),
    ).toMatchObject({ rule: "already_shown" });
    await run("x.community.changeGymPost", { postId: later, at: dated(-1) }, staff(admin));
    expect(await ids(priya)).toContain(later);
    await run("x.community.changeGymPost", { postId: pinned, pinUntil: null }, staff(admin));
    expect((await ids(priya))[0]).not.toBe(pinned);
    await run("x.community.takeDownGymPost", { postId: later }, staff(admin));
    expect(await ids(priya)).not.toContain(later);
    // A member's post is not the business's to change by these.
    const theirs = await write(tom, "Mine");
    expect(
      await why(run("x.community.takeDownGymPost", { postId: theirs }, staff(admin))),
    ).toMatchObject({ code: "not_found" });
  });

  it("shows nobody until they turn it on, by their own choice, and offers it to no child", async () => {
    const what = (who: CustomerPrincipal) => run("x.community.whatOthersSee", {}, as(who));
    const off = { onClassLists: false, onChallengeBoards: false, inShoutOuts: false };
    expect(await what(mei)).toEqual({ offered: true, name: "Mei Z", ...off });
    await run("x.community.showMe", { onClassLists: true }, as(mei));
    expect(await what(mei)).toMatchObject({ ...off, onClassLists: true });
    await run("x.community.showMe", { onClassLists: false }, as(mei));
    expect(await what(mei)).toMatchObject(off);
    // Two at the same moment both stay, the first ever included, which make the profile at once.
    const gus = await person("Gus", "Hart");
    const both = (on: boolean) =>
      Promise.all([
        run("x.community.showMe", { onClassLists: on }, as(gus)),
        run("x.community.showMe", { onChallengeBoards: on }, as(gus)),
      ]);
    await both(true);
    expect(await what(gus)).toMatchObject({ onClassLists: true, onChallengeBoards: true });
    await both(false);
    expect(await what(gus)).toMatchObject(off);
    const ava = await person("Ava", "Nair");
    await rawSql.run(
      "INSERT INTO core_agreement_minor (person_id, set_by, set_at) VALUES (?, ?, ?)",
      ava.personId,
      admin.id,
      new Date().toISOString(),
    );
    expect(await what(ava)).toMatchObject({ offered: false, ...off });
    expect(await why(run("x.community.showMe", { onClassLists: true }, as(ava)))).toMatchObject({
      reason: "age",
    });
  });
});

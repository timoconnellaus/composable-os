// Stage 149 (ADR 2090): the circle scope. People read what others made for them, by first name and
// initial, and never learn who it was; a group's posts are its people's; reports hide; a block works
// both ways; only a person with a live plan who is not a child takes part.
import { validateManifest } from "@composable-os/sdk";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  type ActingUser,
  type CustomerPrincipal,
  getObject,
  invoke,
  visibleSource,
} from "../src/index.ts";
import { countReplies, readyCircle, shortName } from "../src/visibility/circle.ts";
import {
  CLUB,
  CLUB_BLOCK,
  CLUB_COMMENT,
  CLUB_GROUP,
  CLUB_LIKE,
  CLUB_MEMBER,
  CLUB_POST,
  CLUB_PROFILE,
  CLUB_REPORT,
  clubObjects,
  clubSettings,
  installClub,
} from "./circle-fixtures.ts";
import { call, outside, PUBLIC } from "./customer-fixtures.ts";
import { db, rawSql } from "./database.ts";
import { extId, manifest } from "./extension-helpers.ts";
import { context, createUser, unique } from "./helpers.ts";

let admin: ActingUser;
let tom: CustomerPrincipal;
let mei: CustomerPrincipal;
let kai: CustomerPrincipal;
let dean: CustomerPrincipal;

async function customer(givenName: string, familyName: string, plan = true) {
  const person = await invoke("person.create", { givenName, familyName }, context(admin));
  const principal: CustomerPrincipal = {
    kind: "customer",
    customerId: `cus_${unique(givenName)}`,
    personId: person.id,
  };
  if (plan) await givePlan(principal);
  return principal;
}

/** What a membership leaves behind (ADR 0493), whichever pack sold it. */
async function givePlan(who: CustomerPrincipal, over: Record<string, unknown> = {}) {
  const row = {
    object_type: "test.pass",
    record_id: `rec_${unique("pass")}`,
    person_id: who.personId,
    per: "total",
    zone: "Australia/Sydney",
    live: true,
    updated_at: new Date().toISOString(),
    ...over,
  };
  const keys = Object.keys(row);
  await rawSql.run(
    `INSERT INTO core_allowance (${keys.join(", ")}) VALUES (${keys.map(() => "?").join(", ")})`,
    ...Object.values(row),
  );
}

const make = async (who: CustomerPrincipal, object: string, values: Record<string, unknown>) =>
  call("fixture.myCreate", { object, values }, outside(who));
async function made(who: CustomerPrincipal, object: string, values: Record<string, unknown>) {
  const outcome = await make(who, object, values);
  if (!outcome.ok) throw new Error(JSON.stringify(outcome.error));
  return (outcome.value as { id: string }).id;
}
async function list(who: CustomerPrincipal, object: string, filter?: unknown) {
  const outcome = await call(
    "my.list",
    { object, limit: 100, ...(filter ? { filter } : {}) },
    outside(who),
  );
  if (!outcome.ok) throw new Error(JSON.stringify(outcome.error));
  return (outcome.value as { items: { id: string; values: Record<string, unknown> }[] }).items;
}
const reads = async (who: CustomerPrincipal, object: string, id: string) => {
  const one = await call("my.get", { object, id }, outside(who));
  const listed = (await list(who, object)).some((r) => r.id === id);
  // The two doors never differ.
  expect(one.ok, JSON.stringify(one)).toBe(listed);
  return listed;
};
const staffMake = async (object: string, values: Record<string, unknown>) =>
  (await invoke("record.create", { object, values }, context(admin))).id;
const staffChange = (object: string, id: string, values: Record<string, unknown>) =>
  invoke("record.update", { object, id, values }, context(admin));
const setting = (values: Record<string, string | number | boolean | null>) =>
  invoke("extensionSettings.update", { extension: CLUB, values }, context(admin));
const refusal = { ok: false, error: { code: "forbidden" } };
const missing = { ok: false, error: { code: "not_found" } };

beforeAll(async () => {
  admin = await createUser("admin");
  await installClub(admin);
  tom = await customer("Tom", "Ferreira");
  mei = await customer("Mei", "Zhou");
  kai = await customer("Kai", "Mercer");
  dean = await customer("Dean", "Harrow");
});

beforeEach(async () => {
  await setting({ on: true, replies: true, toEveryone: true, holders: true, hideAfter: 2 });
});

describe("the declaration", () => {
  const issues = (change: (objects: ReturnType<typeof clubObjects>) => void) => {
    const id = extId("bad");
    const objects = clubObjects(id);
    change(objects);
    return validateManifest(manifest(id, { settings: clubSettings, objects })).issues.map(
      (i) => i.message,
    );
  };

  it("is carried to the registry", () => {
    expect(getObject(CLUB_POST)?.circle).toMatchObject({ role: "post", name: "shownName" });
    expect(issues(() => {})).toEqual([]);
  });

  it("never opens who made a record, by the maker's relation or the reporter's", () => {
    expect(
      issues((o) => {
        const post = o.post?.circle;
        if (post?.role === "post") post.read.push("author");
        o.report?.customer?.read.push("who");
      }),
    ).toEqual([
      '"author" points outside the circle: others never learn whose record this is',
      '"who" names another person: customer.read may not list it',
    ]);
  });

  it("keeps the shown name the host's, and one door to each object", () => {
    expect(
      issues((o) => {
        const post = o.post;
        if (post?.fields.shownName) post.fields.shownName.readOnly = false;
        post?.customer?.write.push("shownName");
        if (o.comment) o.comment.signedIn = { read: ["words"] };
      }),
    ).toEqual(
      expect.arrayContaining([
        '"shownName" must be read-only: the host writes it',
        '"shownName" is the host\'s to write: customer.write may not list it',
        "A circle says who reads its records: no public, signedIn or customerVia",
      ]),
    );
  });
});

describe("what one person reads of another", () => {
  it("the words and a first name with an initial, and nothing that says who it is", async () => {
    const id = await made(tom, CLUB_POST, { words: "Rode in this morning" });
    await staffChange(CLUB_POST, id, { staffNote: "watch this one" });
    const theirs = await call("my.get", { object: CLUB_POST, id }, outside(mei));
    expect(theirs).toMatchObject({
      ok: true,
      value: {
        values: {
          words: "Rode in this morning",
          shownName: "Tom F",
          kind: "member",
          author: null,
          state: null,
        },
      },
    });
    const text = JSON.stringify(theirs);
    for (const secret of ["Ferreira", tom.personId, tom.customerId, "watch this one"]) {
      expect(text).not.toContain(secret);
    }
    // Their own says it is theirs.
    const own = await call("my.get", { object: CLUB_POST, id }, outside(tom));
    expect(own).toMatchObject({ ok: true, value: { values: { author: tom.personId } } });
    // Neither a filter nor a sort finds the maker.
    const guess = { field: "author", op: "eq", value: tom.personId };
    expect((await list(mei, CLUB_POST, guess)).map((r) => r.id)).toEqual([]);
    // The person behind it is not a record they can open.
    const who = await call("my.get", { object: "person", id: tom.personId }, outside(mei));
    expect(who).toMatchObject(missing);
  });

  it("nobody chooses the name shown, on a post or a comment", async () => {
    const post = await made(tom, CLUB_POST, { words: "Named" });
    for (const [object, values] of [
      [CLUB_POST, { words: "x", shownName: "The owner" }],
      [CLUB_COMMENT, { words: "x", post, shownName: "The owner" }],
    ] as const) {
      expect(await make(mei, object, values)).toMatchObject({
        ok: false,
        error: { code: "invalid_input" },
      });
    }
  });

  it("another's post is never theirs to change or delete", async () => {
    const id = await made(tom, CLUB_POST, { words: "Mine" });
    expect(
      await call(
        "fixture.myUpdate",
        { object: CLUB_POST, id, values: { words: "Yours" } },
        outside(mei),
      ),
    ).toMatchObject(missing);
  });

  it("the public and a caller nobody checked read none of it", async () => {
    const id = await made(tom, CLUB_POST, { words: "Members only" });
    expect(await call("fixture.publicPeek", { object: CLUB_POST }, outside(PUBLIC))).toMatchObject({
      ok: false,
      error: { code: "invalid_input" },
    });
    // Closed by default: a source asked for before the circle was made ready holds only one's own.
    const object = getObject(CLUB_POST);
    if (!object) throw new Error("no post");
    const reader = { db: db.query, principal: mei };
    const rows = async () =>
      // biome-ignore lint/suspicious/noExplicitAny: the source is a registry-driven view, not a key of the typed schema.
      (await (db.query as any).selectFrom(visibleSource(reader, object)).select("id").execute())
        .length;
    expect(await rows()).toBe(0);
    await readyCircle(reader, object);
    expect(await rows()).toBeGreaterThan(0);
    expect(id).toBeTruthy();
  });
});

describe("groups", () => {
  it("a post in a group is read by its people alone, by address, list, count and answer", async () => {
    const group = await staffMake(CLUB_GROUP, { name: "Run Club", staffNote: "S-note" });
    expect((await list(mei, CLUB_GROUP)).find((g) => g.id === group)?.values).toEqual({
      name: "Run Club",
      people: "join",
      posts: true,
    });
    // Seeing a group they could join is not being in it.
    expect(await make(tom, CLUB_POST, { words: "Sunday, 7 am", group })).toMatchObject(missing);
    const membership = await made(tom, CLUB_MEMBER, { group });
    const post = await made(tom, CLUB_POST, { words: "Sunday, 7 am", group });
    const comment = await made(tom, CLUB_COMMENT, { words: "By the bridge", post });
    expect(await reads(mei, CLUB_POST, post)).toBe(false);
    expect(await reads(mei, CLUB_COMMENT, comment)).toBe(false);
    for (const [object, values] of [
      [CLUB_COMMENT, { words: "hi", post }],
      [CLUB_LIKE, { post }],
      [CLUB_REPORT, { why: "spam", post }],
      [CLUB_BLOCK, { post }],
    ] as const) {
      expect(await make(mei, object, values), object).toMatchObject(missing);
    }
    expect(await call("circle.replies", { object: CLUB_POST, ids: [post] }, outside(mei))).toEqual(
      expect.objectContaining({ ok: false }),
    );
    const post_ = getObject(CLUB_POST);
    if (!post_) throw new Error("no post");
    expect((await countReplies({ db: db.query, principal: mei }, post_, [post])).size).toBe(0);

    const joined = await made(mei, CLUB_MEMBER, { group });
    expect(await reads(mei, CLUB_POST, post)).toBe(true);
    expect(await reads(mei, CLUB_COMMENT, comment)).toBe(true);
    // Leaving closes it again at once.
    await call(
      "fixture.myUpdate",
      { object: CLUB_MEMBER, id: joined, values: { state: "left" } },
      outside(mei),
    );
    expect(await reads(mei, CLUB_POST, post)).toBe(false);
    // Who else is in it is nobody's to read.
    expect(await reads(mei, CLUB_MEMBER, membership)).toBe(false);
  });

  it("a group a rule fills is not seen or joined by anyone else", async () => {
    const group = await staffMake(CLUB_GROUP, { name: "Squat clinic", people: "rule" });
    expect(await reads(mei, CLUB_GROUP, group)).toBe(false);
    expect(await make(mei, CLUB_MEMBER, { group })).toMatchObject(missing);
    const added = await staffMake(CLUB_MEMBER, { group, person: mei.personId });
    expect(await reads(mei, CLUB_GROUP, group)).toBe(true);
    // Taken out of it by staff, they do not put themselves back.
    await staffChange(CLUB_MEMBER, added, { state: "left" });
    expect(
      await call(
        "fixture.myUpdate",
        { object: CLUB_MEMBER, id: added, values: { state: "in" } },
        outside(mei),
      ),
    ).toMatchObject(missing);
  });

  it("everyone's group needs no joining; one where only the business posts takes no member's", async () => {
    const group = await staffMake(CLUB_GROUP, { name: "News", people: "everyone", posts: false });
    const news = await staffMake(CLUB_POST, { words: "Closed Monday", kind: "business", group });
    expect(await reads(kai, CLUB_POST, news)).toBe(true);
    expect(await make(kai, CLUB_POST, { words: "Me too", group })).toMatchObject(refusal);
    await staffChange(CLUB_GROUP, group, { state: "archived" });
    expect(await reads(kai, CLUB_POST, news)).toBe(false);
  });
});

describe("likes and comments", () => {
  it("counts a like once and never says whose", async () => {
    const post = await made(tom, CLUB_POST, { words: "New best" });
    const like = await made(mei, CLUB_LIKE, { post });
    expect(await make(mei, CLUB_LIKE, { post })).toMatchObject({
      ok: false,
      error: { code: "conflict" },
    });
    await made(kai, CLUB_LIKE, { post });
    await made(kai, CLUB_COMMENT, { words: "Strong", post });
    const object = getObject(CLUB_POST);
    if (!object) throw new Error("no post");
    const counted = async (who: CustomerPrincipal) =>
      (await countReplies({ db: db.query, principal: who }, object, [post])).get(post);
    expect(await counted(mei)).toEqual({
      [CLUB_LIKE]: { count: 2, mine: true },
      [CLUB_COMMENT]: { count: 1, mine: false },
    });
    expect(await counted(tom)).toMatchObject({ [CLUB_LIKE]: { count: 2, mine: false } });
    expect(await reads(tom, CLUB_LIKE, like)).toBe(false);
    expect(await reads(kai, CLUB_LIKE, like)).toBe(false);
  });

  it("fills a read-only field from its default, and takes no value for it", async () => {
    const post = await made(tom, CLUB_POST, { words: "Marked" });
    const like = await made(mei, CLUB_LIKE, { post });
    const kept = await invoke("record.get", { object: CLUB_LIKE, id: like }, context(admin));
    expect(kept.values).toMatchObject({ sort: "like" });
    expect((await make(kai, CLUB_LIKE, { post, sort: "like" })).ok).toBe(false);
    expect((await make(kai, CLUB_LIKE, { post, sort: null })).ok).toBe(false);
  });

  it("goes when the business turns it off", async () => {
    const post = await made(tom, CLUB_POST, { words: "Quiet" });
    const comment = await made(mei, CLUB_COMMENT, { words: "Hm", post });
    await setting({ replies: false });
    expect(await reads(kai, CLUB_COMMENT, comment)).toBe(false);
    expect(await make(kai, CLUB_LIKE, { post })).toMatchObject(refusal);
    expect(await reads(kai, CLUB_POST, post)).toBe(true);
  });

  it("an answer stays on the post it was made on", async () => {
    const [one, two] = [
      await made(tom, CLUB_POST, { words: "One" }),
      await made(tom, CLUB_POST, { words: "Two" }),
    ];
    const id = await made(mei, CLUB_COMMENT, { words: "On one", post: one });
    expect(
      await call(
        "fixture.myUpdate",
        { object: CLUB_COMMENT, id, values: { post: two } },
        outside(mei),
      ),
    ).toMatchObject({ ok: false, error: { code: "invalid_input" } });
  });
});

describe("reports", () => {
  it("hides for the reporter at once, for everyone at the number, and comes back with its likes", async () => {
    const post = await made(tom, CLUB_POST, { words: "Buy my shakes" });
    await made(kai, CLUB_LIKE, { post });
    const comment = await made(kai, CLUB_COMMENT, { words: "No thanks", post });
    const first = await made(mei, CLUB_REPORT, { why: "spam", post });
    expect(await reads(mei, CLUB_POST, post)).toBe(false);
    expect(await reads(mei, CLUB_COMMENT, comment)).toBe(false);
    expect(await reads(dean, CLUB_POST, post)).toBe(true);
    // The same person's second report is of a post that is not there: one voice each.
    expect(await make(mei, CLUB_REPORT, { why: "spam", post })).toMatchObject(missing);
    const second = await made(kai, CLUB_REPORT, { why: "spam", post });
    expect(await reads(dean, CLUB_POST, post)).toBe(false);
    expect(await reads(dean, CLUB_COMMENT, comment)).toBe(false);
    expect(await reads(tom, CLUB_POST, post)).toBe(true);
    // Staff put it back: the reports are answered.
    for (const id of [first, second]) await staffChange(CLUB_REPORT, id, { state: "kept" });
    expect(await reads(dean, CLUB_POST, post)).toBe(true);
    expect(await reads(mei, CLUB_POST, post)).toBe(false);
    const object = getObject(CLUB_POST);
    if (!object) throw new Error("no post");
    const counts = await countReplies({ db: db.query, principal: dean }, object, [post]);
    expect(counts.get(post)).toMatchObject({ [CLUB_LIKE]: { count: 1, mine: false } });
  });

  it("writes whose it was for staff and never tells the reporter", async () => {
    const post = await made(tom, CLUB_POST, { words: "Whose" });
    const id = await made(mei, CLUB_REPORT, { why: "other", post });
    const staff = await invoke("record.get", { object: CLUB_REPORT, id }, context(admin));
    expect(staff.values.who).toBe(tom.personId);
    const own = await call("my.get", { object: CLUB_REPORT, id }, outside(mei));
    expect(JSON.stringify(own)).not.toContain(tom.personId);
    // And the person reported reads no report.
    expect(await reads(tom, CLUB_REPORT, id)).toBe(false);
    expect(await make(kai, CLUB_REPORT, { why: "nothing named" })).toMatchObject({
      ok: false,
      error: { code: "invalid_input" },
    });
  });

  it("never hides the business's own post for everyone", async () => {
    const news = await staffMake(CLUB_POST, { words: "New timetable", kind: "business" });
    await made(mei, CLUB_REPORT, { why: "other", post: news });
    await made(kai, CLUB_REPORT, { why: "other", post: news });
    expect(await reads(mei, CLUB_POST, news)).toBe(false);
    expect(await reads(dean, CLUB_POST, news)).toBe(true);
  });
});

describe("blocks", () => {
  it("works both ways, from a post or from one's own report of it, and can be taken back", async () => {
    const one = await customer("Ana", "Bell");
    const two = await customer("Ben", "Cole");
    const theirs = await made(two, CLUB_POST, { words: "By Ben" });
    const own = await made(one, CLUB_POST, { words: "By Ana" });
    const report = await made(one, CLUB_REPORT, { why: "unkind", post: theirs });
    const id = await made(one, CLUB_BLOCK, { report });
    const block = await call("my.get", { object: CLUB_BLOCK, id }, outside(one));
    expect(block).toMatchObject({ ok: true, value: { values: { shownName: "Ben C" } } });
    expect(JSON.stringify(block)).not.toContain(two.personId);
    const later = await made(two, CLUB_POST, { words: "Again by Ben" });
    expect(await reads(one, CLUB_POST, later)).toBe(false);
    expect(await reads(two, CLUB_POST, own)).toBe(false);
    expect(await reads(kai, CLUB_POST, later)).toBe(true);
    // Being blocked is not theirs to know.
    expect(await list(two, CLUB_BLOCK)).toEqual([]);
    // Between them, a comment under someone else's post is gone too.
    const shared = await made(kai, CLUB_POST, { words: "By Kai" });
    const said = await made(two, CLUB_COMMENT, { words: "Ben says", post: shared });
    expect(await reads(one, CLUB_COMMENT, said)).toBe(false);
    expect(await reads(dean, CLUB_COMMENT, said)).toBe(true);
    await invoke("record.delete", { object: CLUB_BLOCK, id }, context(admin));
    expect(await reads(one, CLUB_POST, later)).toBe(true);
  });

  it("not the business, and not oneself", async () => {
    const news = await staffMake(CLUB_POST, { words: "From the desk", kind: "business" });
    expect(await make(mei, CLUB_BLOCK, { post: news })).toMatchObject(refusal);
    const own = await made(mei, CLUB_POST, { words: "Me" });
    expect(await make(mei, CLUB_BLOCK, { post: own })).toMatchObject(refusal);
  });
});

describe("who takes part", () => {
  const sees = async (who: CustomerPrincipal) =>
    (await list(who, CLUB_POST)).length + (await list(who, CLUB_GROUP)).length;

  it("nobody without a live plan: never one, one that ended, one not begun, one in the Trash", async () => {
    await made(tom, CLUB_POST, { words: "For members" });
    const day = 86_400_000;
    const at = (days: number) => new Date(Date.now() + days * day).toISOString();
    for (const over of [
      null,
      { valid_until: at(-1) },
      { until_date: at(-2).slice(0, 10) },
      { valid_from: at(1) },
      { live: false },
      { trashed: true },
    ]) {
      const who = await customer("Old", "Member", false);
      if (over) await givePlan(who, over);
      expect(await sees(who), JSON.stringify(over)).toBe(0);
      expect(await make(who, CLUB_POST, { words: "Let me in" })).toMatchObject(refusal);
    }
    const last = await customer("Last", "Day", false);
    await givePlan(last, { until_date: at(1).slice(0, 10), valid_until: at(1) });
    expect(await sees(last)).toBeGreaterThan(0);
  });

  it("anyone signed in, where the business asks for no plan", async () => {
    const who = await customer("No", "Plan", false);
    expect(await sees(who)).toBe(0);
    await setting({ holders: false });
    expect(await sees(who)).toBeGreaterThan(0);
    await made(who, CLUB_POST, { words: "Hello" });
  });

  it("their own posts stay theirs when their plan ends, and stay up for the others", async () => {
    const who = await customer("Leaving", "Soon", false);
    const pass = `rec_${unique("pass")}`;
    await givePlan(who, { record_id: pass });
    const id = await made(who, CLUB_POST, { words: "Thanks all" });
    await rawSql.run("UPDATE core_allowance SET live = false WHERE record_id = ?", pass);
    expect((await list(who, CLUB_POST)).map((p) => p.id)).toEqual([id]);
    expect(await reads(kai, CLUB_POST, id)).toBe(true);
    // They no longer change what others read.
    expect(
      await call(
        "fixture.myUpdate",
        { object: CLUB_POST, id, values: { words: "Changed" } },
        outside(who),
      ),
    ).toMatchObject(refusal);
  });

  it("no child, by staff's mark or a guardian's link, with a plan or without", async () => {
    const marked = await customer("Leo", "Nair");
    await rawSql.run(
      "INSERT INTO core_agreement_minor (person_id, set_by, set_at) VALUES (?, ?, ?)",
      marked.personId,
      "usr_x",
      new Date().toISOString(),
    );
    const linked = await customer("Ava", "Nair");
    await invoke(
      "person.link.add",
      { guardianId: tom.personId, dependantId: linked.personId },
      context(admin),
    );
    const news = await staffMake(CLUB_POST, { words: "To everyone", kind: "business" });
    await setting({ holders: false });
    for (const who of [marked, linked]) {
      expect(await sees(who)).toBe(0);
      expect(await reads(who, CLUB_POST, news)).toBe(false);
      for (const [object, values] of [
        [CLUB_POST, { words: "Hi" }],
        [CLUB_COMMENT, { words: "Hi", post: news }],
        [CLUB_LIKE, { post: news }],
      ] as const) {
        expect((await make(who, object, values)).ok, object).toBe(false);
      }
    }
  });

  it("off, the business's news stays and nothing of anyone else's does", async () => {
    const post = await made(tom, CLUB_POST, { words: "Hello all" });
    const news = await staffMake(CLUB_POST, { words: "Open late", kind: "business" });
    const comment = await made(mei, CLUB_COMMENT, { words: "Good", post: news });
    await setting({ on: false });
    expect(await reads(kai, CLUB_POST, post)).toBe(false);
    expect(await reads(kai, CLUB_POST, news)).toBe(true);
    expect(await reads(kai, CLUB_COMMENT, comment)).toBe(false);
    expect(await make(kai, CLUB_POST, { words: "Hi" })).toMatchObject(refusal);
    expect(await make(kai, CLUB_LIKE, { post: news })).toMatchObject(refusal);
  });

  it("paused, they read, report and block, and post nothing until it ends", async () => {
    const who = await customer("Paused", "Person");
    const post = await made(tom, CLUB_POST, { words: "Fine" });
    const profile = await staffMake(CLUB_PROFILE, {
      person: who.personId,
      pausedUntil: new Date(Date.now() + 86_400_000).toISOString(),
    });
    expect(await reads(who, CLUB_POST, post)).toBe(true);
    expect(await make(who, CLUB_POST, { words: "Grr" })).toMatchObject(refusal);
    expect(await make(who, CLUB_COMMENT, { words: "Grr", post })).toMatchObject(refusal);
    await made(who, CLUB_REPORT, { why: "other", post });
    await staffChange(CLUB_PROFILE, profile, {
      pausedUntil: new Date(Date.now() - 1000).toISOString(),
    });
    await made(who, CLUB_POST, { words: "Back" });
  });

  it("needs a group where posts for everyone are off", async () => {
    await setting({ toEveryone: false });
    expect(await make(tom, CLUB_POST, { words: "All" })).toMatchObject(refusal);
  });
});

describe("erasing a person", () => {
  it("takes their posts, comments and name with them, and nobody else's", async () => {
    const who = await customer("Gone", "Entirely");
    const kept = await made(tom, CLUB_POST, { words: "Stays" });
    const post = await made(who, CLUB_POST, { words: "My words" });
    const comment = await made(who, CLUB_COMMENT, { words: "My reply", post: kept });
    // A block of them and a report of what they wrote are about nobody once they are gone.
    const block = await made(kai, CLUB_BLOCK, { post });
    const report = await made(mei, CLUB_REPORT, { post, why: "Rude" });
    const other = await made(mei, CLUB_REPORT, { post: kept, why: "Mistake" });
    await invoke("person.delete", { id: who.personId }, context(admin));
    await invoke("person.erase", { id: who.personId }, context(admin));
    const left = await rawSql.all(
      `SELECT id FROM x_${CLUB}_post WHERE id = ? UNION ALL SELECT id FROM x_${CLUB}_comment WHERE id = ?`,
      post,
      comment,
    );
    expect(left).toEqual([]);
    const about = await rawSql.all(
      `SELECT id FROM x_${CLUB}_block WHERE id = ? UNION ALL SELECT id FROM x_${CLUB}_report WHERE id IN (?, ?)`,
      block,
      report,
      other,
    );
    expect(about).toEqual([{ id: other }]);
    expect(await reads(kai, CLUB_POST, kept)).toBe(true);
  });
});

describe("the name others see", () => {
  it.each([
    ["Tom", "Ferreira", "Tom Ferreira", "Tom F"],
    ["Mary Jane", "de Souza", "x", "Mary D"],
    [null, null, "Aroha Ngata", "Aroha N"],
    [null, null, "Priya", "Priya"],
    [null, null, "priya@example.com", "Someone"],
    [null, null, "+61 400 000 000", "Someone"],
    ["Tom", null, "tom@example.com", "Tom"],
    [null, null, null, "Someone"],
  ])("%s %s (%s) is %s", (given, family, display, expected) => {
    expect(shortName(given, family, display)).toBe(expected);
  });
});

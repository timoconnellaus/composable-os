// Search by words on Postgres (stage 67 step 6): the generated tsvector columns of search.sql and
// the readers' statements (src/search.ts), over a fresh schema built from the whole baseline, so
// the ported triggers that rebuild a record's row in core_search_docs run as they will in core.
// What is held: a row inserted, changed and deleted is found, found again by its new words and
// gone; title hits rank above body hits; every word is a prefix, all required; accents, case and
// punctuation (an email's parts) as FTS5's unicode61 tokenizer had them; the title-only, whole-word
// lookup the assistant's memory makes; snippets hold the word, marked; and nothing typed raises.
import { CompiledQuery } from "kysely";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { CrmDb } from "../src/handle.ts";
import { createPostgresCrmDb } from "../src/postgres.ts";
import { type SearchMatch, searchDocs, searchPublishedText } from "../src/search.ts";
import { freshSchema, testPool } from "../testing/postgres.ts";
import { baselineStatements } from "../testing/postgres-baseline.ts";

const OPEN = String.fromCharCode(1);
const CLOSE = String.fromCharCode(2);

const pool = testPool(2);
let db: CrmDb;
let drop: () => Promise<void>;

beforeAll(async () => {
  const fresh = await freshSchema(pool, "search");
  drop = fresh.drop;
  db = createPostgresCrmDb({ connection: pool, schema: fresh.schema });
  await db.batch(baselineStatements().map((statement) => CompiledQuery.raw(statement)));
});

afterAll(async () => {
  await drop?.();
});

const run = (...statements: string[]) =>
  db.batch(statements.map((statement) => CompiledQuery.raw(statement)));

/** The record ids core_search_docs finds for the words, best first. */
const found = async (
  words: string,
  options: Omit<SearchMatch, "words"> & { objects?: string[] } = {},
): Promise<string[]> =>
  (await searchDocs({ words, limit: 50, ...options }).execute(db.query)).rows.map(
    (row) => row.record_id,
  );

describe("core_search_docs", () => {
  it("finds a row inserted, finds it again by its new words, and not once it is deleted", async () => {
    await run(`INSERT INTO core_search_docs (object_type, record_id, title, body)
      VALUES ('task', 't1', 'Call the plumber', 'about the leaking boiler')`);
    expect(await found("plumber")).toEqual(["t1"]);
    expect(await found("boil")).toEqual(["t1"]);
    await run("UPDATE core_search_docs SET title = 'Call the electrician' WHERE record_id = 't1'");
    expect(await found("plumber")).toEqual([]);
    expect(await found("electric")).toEqual(["t1"]);
    await run("DELETE FROM core_search_docs WHERE record_id = 't1'");
    expect(await found("electric")).toEqual([]);
  });

  it("follows a record through the ported triggers: added, renamed, an address added, trashed", async () => {
    await run(`INSERT INTO core_person (id, display_name, created_at, updated_at)
      VALUES ('p1', 'Ada Lovelace', now(), now())`);
    expect(await found("lovelace", { objects: ["person"] })).toEqual(["p1"]);
    await run(`INSERT INTO core_person_emails (id, person_id, email, created_at)
      VALUES ('e1', 'p1', 'ada@analytical.example', now())`);
    // A part of an email address, as unicode61 split it.
    expect(await found("analytical")).toEqual(["p1"]);
    await run("UPDATE core_person SET display_name = 'Ada King' WHERE id = 'p1'");
    expect(await found("lovelace")).toEqual([]);
    expect(await found("king")).toEqual(["p1"]);
    await run("UPDATE core_person SET deleted_at = now() WHERE id = 'p1'");
    expect(await found("king")).toEqual([]);
    expect(await found("analytical")).toEqual([]);
  });
});

describe("matching", () => {
  beforeAll(async () => {
    await run(`INSERT INTO core_search_docs (object_type, record_id, title, body) VALUES
      ('person', 'm1', 'Zoë Brontë', 'zoe@brontë.example'),
      ('organisation', 'm2', 'Acme Widgets', 'acme.com widgets.io'),
      ('activity', 'm3', 'Lunch with Zoe', 'talked about O''Brien and the 12.5 kg order'),
      ('person', 'm4', 'Ωμέγα Δέλτα', ''),
      ('task', 'm5', 'Ship the order', 'snake_case_word and a-hyphenated-word')`);
  });

  it("takes every word as a prefix, all required", async () => {
    expect(await found("acm wid")).toEqual(["m2"]);
    expect(await found("acme lunch")).toEqual([]);
    expect(await found("ship ord")).toEqual(["m5"]);
    expect(await found("ord")).toEqual(expect.arrayContaining(["m3", "m5"]));
  });

  it("takes any word, or whole words, when asked", async () => {
    expect((await found("acme ship", { every: false })).sort()).toEqual(["m2", "m5"]);
    expect(await found("acm", { prefix: false })).toEqual([]);
    expect(await found("acme", { prefix: false })).toEqual(["m2"]);
  });

  it("is blind to accents and case, in the text and in the words typed", async () => {
    expect((await found("zoe")).sort()).toEqual(["m1", "m3"]);
    expect(await found("BRONTË")).toEqual(["m1"]);
    expect(await found("bronte")).toEqual(["m1"]);
    // Letters beyond ASCII are letters (the database's LC_CTYPE is a UTF-8 locale).
    expect(await found("ΩΜΕΓΑ")).toEqual(["m4"]);
    expect(await found("δελτα")).toEqual(["m4"]);
  });

  it("splits on everything but letters and digits, as unicode61 did", async () => {
    expect(await found("acme.co")).toEqual(["m2"]);
    expect(await found("widgets io")).toEqual(["m2"]);
    expect(await found("brien")).toEqual(["m3"]);
    expect(await found("12 5 kg")).toEqual(["m3"]);
    expect(await found("snake case")).toEqual(["m5"]);
    expect(await found("hyphenated")).toEqual(["m5"]);
  });

  it("restricts to object types", async () => {
    expect(await found("zoe", { objects: ["activity"] })).toEqual(["m3"]);
    expect(await found("zoe", { objects: [] })).toEqual([]);
  });

  it("finds whole words in titles only, any of them, for the assistant's memory lookup", async () => {
    const memory = {
      titleOnly: true,
      prefix: false,
      every: false,
      objects: ["person", "organisation"],
    };
    expect((await found("zoe acme", memory)).sort()).toEqual(["m1", "m2"]);
    // widgets.io is in a body, so "io" is not found; "widget" is not a whole word.
    expect(await found("io widget", memory)).toEqual([]);
  });
});

describe("ranking", () => {
  it("puts a title hit above a body hit, and ties in id order", async () => {
    await run(`INSERT INTO core_search_docs (object_type, record_id, title, body) VALUES
      ('task', 'r1', 'Quarterly report', 'mentions the gearbox once'),
      ('task', 'r2', 'Gearbox service', ''),
      ('task', 'r3', 'Gearbox repair', '')`);
    expect(await found("gearbox")).toEqual(["r2", "r3", "r1"]);
  });
});

describe("snippets", () => {
  it("hold the matching word, marked", async () => {
    await run(`INSERT INTO core_search_docs (object_type, record_id, title, body) VALUES
      ('activity', 's1', 'Notes', 'We met at the conference and spoke about the analytical engine for an hour')`);
    const { rows } = await searchDocs({
      words: "engine",
      limit: 5,
      snippet: { open: OPEN, close: CLOSE, words: 10 },
    }).execute(db.query);
    expect(rows.map((r) => r.record_id)).toEqual(["s1"]);
    expect(rows[0]?.snip).toContain(`${OPEN}engine${CLOSE}`);
    expect(rows[0]?.snip?.split(" ").length).toBeLessThanOrEqual(12);
  });
});

describe("what is typed", () => {
  const odd = [
    "",
    "   ",
    '"',
    "'",
    "''",
    '"ada',
    "ada'",
    "a & b",
    "a | b",
    "!ada",
    "ada:*",
    "ada:A",
    "(ada",
    "ada)",
    "<->",
    "a <-> b",
    "\\",
    "%_*?",
    "'; DROP TABLE core_search_docs; --",
    "$$ $1 ?",
    "NEAR(ada lov)",
    "title: ada",
    "AND OR NOT",
    `ada${String.fromCharCode(0)}lov`,
    "😀 🎉",
    "x".repeat(10_000),
    "ada ".repeat(2_000),
    Array.from({ length: 200 }, (_, i) => `w${i}`).join(" "),
  ];

  it("never raises, whatever its quotes, operators or length", async () => {
    for (const words of odd) {
      for (const options of [{}, { every: false }, { prefix: false, titleOnly: true }]) {
        await expect(
          found(words, options),
          JSON.stringify(words.slice(0, 40)),
        ).resolves.toBeInstanceOf(Array);
      }
    }
  });

  it("finds nothing when it holds no letter or digit", async () => {
    for (const words of ["", "   ", '"', "<->", "!&|", "😀"])
      expect(await found(words)).toEqual([]);
  });

  it("reads operators as the words around them", async () => {
    expect(await found("acme & widgets")).toEqual(["m2"]);
    expect(await found("acme:*")).toEqual(["m2"]);
    expect(await found('"acme"')).toEqual(["m2"]);
  });
});

describe("core_published_text", () => {
  it("finds a section, ranks a heading hit above a body hit, and keeps to its object and fields", async () => {
    await run(`INSERT INTO core_published_text (object_type, record_id, version, field, section, anchor, heading, body)
      VALUES
        ('blog.post', 'b1', 1, 'body', 0, NULL, 'Spring timetable', 'Classes move to the new hall'),
        ('blog.post', 'b2', 1, 'body', 1, 'hall-hire', 'Hall hire', 'Book the room by the hour'),
        ('blog.post', 'b3', 1, 'notes', 0, NULL, 'Hall notes', ''),
        ('shop.item', 'i1', 1, 'body', 0, NULL, 'Hall pass', '')`);
    const { rows } = await searchPublishedText({
      words: "hall",
      objectType: "blog.post",
      fields: ["body"],
      limit: 10,
      snippet: { open: OPEN, close: CLOSE, words: 12 },
    }).execute(db.query);
    expect(rows.map((r) => r.record_id)).toEqual(["b2", "b1"]);
    expect(rows[1]?.snip).toContain(`${OPEN}hall${CLOSE}`);
    expect(rows[0]).toMatchObject({ anchor: "hall-hire", heading: "Hall hire", version: 1 });
    await run("UPDATE core_published_text SET heading = 'Room hire' WHERE record_id = 'b2'");
    const again = await searchPublishedText({
      words: "room",
      objectType: "blog.post",
      fields: ["body"],
      limit: 10,
    }).execute(db.query);
    expect(again.rows.map((r) => r.record_id)).toEqual(["b2"]);
    await run("DELETE FROM core_published_text WHERE record_id = 'b2'");
    const gone = await searchPublishedText({
      words: "room",
      objectType: "blog.post",
      fields: ["body"],
      limit: 10,
    }).execute(db.query);
    expect(gone.rows).toEqual([]);
  });
});

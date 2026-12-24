import { afterEach, describe, expect, it } from "vitest";
import {
  applyGlossary,
  DEFAULT_GLOSSARY,
  formatMessage,
  type Glossary,
  glossaryDifferences,
  glossaryIssues,
  messagesIn,
  renderTerms,
  resolveGlossary,
  TERM_KEYS,
  TERMS,
  unknownTerms,
  unknownTermsIn,
  validateManifest,
} from "../src/index.ts";
import { packWords, say, setGlossary } from "../src/messages.ts";

const gym: Glossary = {
  business: { one: "gym", other: "gyms" },
  customer: { one: "member", other: "members" },
  staffmember: { one: "coach", other: "coaches" },
};

describe("the platform's terms", () => {
  it("names each term and its plural once, with no name meaning two things", () => {
    const names = TERM_KEYS.flatMap((key) => [key, TERMS[key].plural]);
    expect(new Set(names).size).toBe(names.length);
    for (const name of names) expect(name).toMatch(/^[a-z]+$/);
  });

  it("gives every term the platform's words when a product gives none", () => {
    expect(resolveGlossary()).toBe(DEFAULT_GLOSSARY);
    expect(resolveGlossary(null).customer).toEqual({ one: "customer", other: "customers" });
    expect(resolveGlossary(gym).customer).toEqual({ one: "member", other: "members" });
    expect(resolveGlossary(gym).pass).toEqual({ one: "pass", other: "passes" });
  });

  it("never takes a word that is not a term's, or a term without both forms", () => {
    const stored = { customer: { one: "member" }, coach: { one: "coach", other: "coaches" } };
    const words = resolveGlossary(stored as unknown as Glossary);
    expect(words.customer).toEqual({ one: "customer", other: "customers" });
    expect(Object.keys(words)).toEqual([...TERM_KEYS]);
  });
});

describe("a product's glossary, checked", () => {
  it("passes the gym's", () => {
    expect(glossaryIssues(gym)).toEqual([]);
    expect(glossaryIssues(undefined)).toEqual([]);
  });

  it("refuses a term the platform does not name, a missing form and braces in a word", () => {
    expect(glossaryIssues({ coach: { one: "coach", other: "coaches" } })[0]).toContain(
      '"coach" is not a term',
    );
    expect(glossaryIssues({ customer: { one: "member" } })).toEqual([
      'the term "customer" needs its words for one and for other',
    ]);
    expect(glossaryIssues({ customer: { one: "member", other: " " } })).toEqual([
      'the term "customer" has no words for other',
    ]);
    expect(glossaryIssues({ customer: { one: "{name}", other: "members" } })).toEqual([
      'the term "customer" has { } or # in its words for one',
    ]);
    expect(glossaryIssues(["member"])).toEqual(["the glossary is not a map of terms"]);
  });

  it("lists what a product says differently, for the assistant", () => {
    expect(glossaryDifferences()).toEqual([]);
    expect(glossaryDifferences(gym).map((d) => `${d.platform.one}: ${d.own.one}`)).toEqual([
      "business: gym",
      "customer: member",
      "staff member: coach",
    ]);
  });
});

describe("terms in a label", () => {
  it("reads in the platform's words with no product, and the product's with one", () => {
    expect(renderTerms("Listed for {term:customers}")).toBe("Listed for customers");
    expect(renderTerms("Listed for {term:customers}", gym)).toBe("Listed for members");
    expect(renderTerms("{Term:staffmember}", gym)).toBe("Coach");
    expect(renderTerms("{Term:staffmember}")).toBe("Staff member");
    expect(renderTerms("{Term:staffmembers} on today", gym)).toBe("Coaches on today");
  });

  it("leaves every other brace, and a reference to no term, as written", () => {
    expect(renderTerms("Cancelled by the {term:business}: {reason}", gym)).toBe(
      "Cancelled by the gym: {reason}",
    );
    expect(renderTerms("{term:coach}", gym)).toBe("{term:coach}");
    expect(unknownTerms("{term:coach} and {Term:members} and {term:customer}")).toEqual([
      "coach",
      "members",
    ]);
  });

  it("fills a whole manifest's strings and shares what it did not change", () => {
    const untouched = { label: "Room", fields: { name: { label: "Name" } } };
    const manifest = {
      objects: {
        staffmember: { label: "{Term:staffmember}", plural: "{Term:staffmembers}" },
        room: untouched,
      },
      options: [{ value: "members", label: "{Term:customers} only" }],
    };
    const read = applyGlossary(manifest, gym);
    expect(read.objects.staffmember).toEqual({ label: "Coach", plural: "Coaches" });
    expect(read.options).toEqual([{ value: "members", label: "Members only" }]);
    expect(read.objects.room).toBe(untouched);
    expect(manifest.objects.staffmember.label).toBe("{Term:staffmember}");
    expect(applyGlossary(untouched, gym)).toBe(untouched);
  });

  it("says where a value refers to a term the platform does not name", () => {
    expect(
      unknownTermsIn({
        objects: { a: { fields: { b: { label: "{Term:coach}" } } } },
        list: ["{term:gym}"],
      }),
    ).toEqual([
      { path: "objects.a.fields.b.label", names: ["coach"] },
      { path: "list[0]", names: ["gym"] },
    ]);
  });
});

describe("a manifest's labels", () => {
  const manifest = (label: string) => ({
    id: "things",
    version: "0.1.0",
    contractVersion: 1,
    label: "Things",
    objects: {
      thing: {
        label: "Thing",
        plural: "Things",
        titleField: "owner",
        fields: { owner: { type: "text", label } },
      },
    },
    permissions: { modules: [] },
  });

  it("may refer to a term", () => {
    const { issues } = validateManifest(manifest("Seen by {term:customers}"));
    expect(issues).toEqual([]);
  });

  it("is refused a reference to a term the platform does not name", () => {
    const { issues } = validateManifest(manifest("Seen by {term:members}"));
    expect(issues.map((i) => `${i.path}: ${i.message}`)).toContainEqual(
      expect.stringContaining('objects.thing.fields.owner.label: "{term:members}" names no term'),
    );
  });
});

describe("a message", () => {
  it("fills values and leaves one not given as written", () => {
    expect(formatMessage("Welcome, {firstName}", { firstName: "Ana" })).toBe("Welcome, Ana");
    expect(formatMessage("Welcome, {firstName}")).toBe("Welcome, {firstName}");
    expect(formatMessage("Welcome, {firstName}", { firstName: null })).toBe("Welcome, ");
    expect(formatMessage("No braces")).toBe("No braces");
  });

  it("chooses a plural by the number, with # as the number", () => {
    const orders = "{count, plural, =0 {No orders} one {# order} other {# orders}}";
    expect(formatMessage(orders, { count: 0 })).toBe("No orders");
    expect(formatMessage(orders, { count: 1 })).toBe("1 order");
    expect(formatMessage(orders, { count: 1200 })).toBe("1,200 orders");
    expect(formatMessage(orders)).toBe(orders);
  });

  it("chooses a select by the value, else other", () => {
    const how = "{kind, select, post {Post} other {Collect}}";
    expect(formatMessage(how, { kind: "post" })).toBe("Post");
    expect(formatMessage(how, { kind: "counter" })).toBe("Collect");
  });

  it("says terms in the product's words, inside a plural too", () => {
    const waiting =
      "{count, plural, one {# {term:customer} is} other {# {term:customers} are}} waiting for {name}";
    expect(formatMessage(waiting, { count: 1, name: "Yoga" }, { glossary: gym })).toBe(
      "1 member is waiting for Yoga",
    );
    expect(formatMessage(waiting, { count: 3, name: "Yoga" }, { glossary: gym })).toBe(
      "3 members are waiting for Yoga",
    );
    expect(formatMessage(waiting, { count: 3, name: "Yoga" })).toBe(
      "3 customers are waiting for Yoga",
    );
    expect(formatMessage("{Term:staffmember}: {name}", { name: "Sam" }, { glossary: gym })).toBe(
      "Coach: Sam",
    );
  });

  it("leaves a brace that never closes, and what it does not know, as written", () => {
    expect(formatMessage("Odd {name", { name: "x" })).toBe("Odd {name");
    expect(formatMessage("{a, date, short}", { a: 1 })).toBe("{a, date, short}");
    expect(formatMessage("{term:coach}")).toBe("{term:coach}");
  });

  it("is read from a file of messages by key", () => {
    const t = messagesIn(
      { "class.full": "{className} is full", "team.title": "{Term:staffmembers}" } as const,
      { glossary: gym },
    );
    expect(t("class.full", { className: "Yoga" })).toBe("Yoga is full");
    expect(t("team.title")).toBe("Coaches");
  });
});

describe("the words in force on a page or app", () => {
  afterEach(() => setGlossary(null));

  const t = packWords({
    "agree.who": "{Term:staffmember}: {name}",
    closed: "The {term:business} is closed",
  });

  it("are the platform's until the page is told the product's, then the product's", () => {
    expect(t("agree.who", { name: "Sam" })).toBe("Staff member: Sam");
    setGlossary(gym);
    expect(t("agree.who", { name: "Sam" })).toBe("Coach: Sam");
    expect(say("Ask the {term:business}")).toBe("Ask the gym");
  });

  it("are asked for at each message when given as a function, so no request keeps another's", () => {
    let current: Glossary | null = gym;
    setGlossary(() => current);
    expect(t("closed")).toBe("The gym is closed");
    current = null;
    expect(t("closed")).toBe("The business is closed");
  });

  it("answers a key the file lacks as the key, and leaves a value not given as written", () => {
    expect(t("nothing.here")).toBe("nothing.here");
    expect(t("agree.who")).toBe("Staff member: {name}");
    expect(t("agree.who", { name: null })).toBe("Staff member: ");
  });
});

// search.global's ranking (the second screen review, 2026-12-02): a name as typed before one that
// starts with it, before one that holds it, before anything related only by meaning; people
// before the bookings and set-up items named like them, which are capped; each person with what
// they hold; and nothing related by meaning when no word matched.
import { beforeAll, describe, expect, it } from "vitest";
import {
  type ActingUser,
  clearQueryEmbeddingCache,
  FOLLOWS_MAX,
  type GlobalSearchHit,
  invoke,
  type ModelRunner,
  matchKind,
  rankHits,
  searchStanding,
  searchTerms,
  type VectorStore,
} from "../src/index.ts";
import { extId, manifest, reconcile } from "./extension-helpers.ts";
import { context, createUser } from "./helpers.ts";

const ext = extId("srk");
const STATES = [
  { value: "active", label: "Active" },
  { value: "void", label: "Void" },
];

function fixture(id: string) {
  return manifest(id, {
    objects: {
      // A thing a person holds (a membership).
      membership: {
        label: "Membership",
        plural: "Memberships",
        titleField: "name",
        fields: {
          name: { type: "text", label: "Name", required: true },
          person: { type: "relation", label: "Person", to: "person" },
          uses: { type: "number", label: "Uses a week" },
          state: { type: "select", label: "State", options: STATES },
        },
        states: {
          field: "state",
          initial: "active",
          moves: [{ from: "active", to: "void", by: ["staff", "host"], final: true }],
        },
        allowance: {
          holds: {
            person: "person",
            uses: "uses",
            per: "week",
            live: ["active"],
            emptyIsUnlimited: true,
            spendsOn: [{ object: "entry" }],
          },
        },
      },
      // A log: a use spent at the door, named after its person.
      entry: {
        label: "Entry",
        plural: "Entries",
        titleField: "title",
        titleDefault: { from: ["person"] },
        fields: {
          title: { type: "text", label: "Title" },
          person: { type: "relation", label: "Person", to: "person" },
          holder: { type: "text", label: "Paid by" },
          state: {
            type: "select",
            label: "State",
            options: [
              { value: "open", label: "Open" },
              { value: "in", label: "In" },
            ],
          },
        },
        states: {
          field: "state",
          initial: "open",
          moves: [{ from: "open", to: "in", by: ["staff"] }],
        },
        allowance: {
          spends: { person: "person", holder: "holder", spendIn: ["in"], returnIn: [] },
        },
      },
      // A log named after a person, with no behaviour (a ticket).
      visit: {
        label: "Visit",
        plural: "Visits",
        titleField: "title",
        titleDefault: { from: ["person"] },
        fields: {
          title: { type: "text", label: "Title" },
          person: { type: "relation", label: "Person", to: "person" },
        },
      },
      // A set-up item.
      room: {
        label: "Room",
        plural: "Rooms",
        titleField: "name",
        navigation: "settings",
        settingsLine: "The steps its records move through, for this test.",
        fields: { name: { type: "text", label: "Name", required: true } },
      },
      // Something the business runs.
      event: {
        label: "Event",
        plural: "Events",
        titleField: "name",
        fields: { name: { type: "text", label: "Name", required: true } },
      },
    },
  });
}

let member: ActingUser;
const staff = () => context(member);
const search = (query: string, extra: Record<string, unknown> = {}) =>
  invoke("search.global", { query, limit: 8, ...extra }, staff()) as Promise<{
    hits: GlobalSearchHit[];
  }>;
const person = async (displayName: string) =>
  (await invoke("person.create", { displayName }, staff())).id as string;
const create = async (object: string, values: Record<string, unknown>) =>
  (await invoke("record.create", { object: `${ext}.${object}`, values }, staff())).id as string;

let smith: string;
let brown: string;
let lee: string;
let hart: string;

beforeAll(async () => {
  member = await createUser("member");
  await reconcile(fixture(ext));
  // "Zorvia" stands for "Jess": a name nobody else in the test database has.
  smith = await person("Zorvia Smith");
  brown = await person("Zorviana Brown");
  lee = await person("Mazorvia Lee");
  hart = await person("Quillon Hart");
  await create("membership", { name: "Unlimited", person: smith, uses: null });
  const ended = await create("membership", { name: "Ten a week", person: smith, uses: 10 });
  await invoke(
    "record.update",
    { object: `${ext}.membership`, id: ended, values: { state: "void" } },
    staff(),
  );
  // Six visits and an entry, each named after Zorvia Smith; a room and an event with the name.
  for (let i = 0; i < 6; i++) await create("visit", { person: smith });
  await create("entry", { person: smith });
  await create("room", { name: "Zorvia room" });
  await create("event", { name: "Zorvia gala" });
});

describe("how a name matches", () => {
  it("is exact, prefix, substring or other text, by the name's words", () => {
    const terms = searchTerms("jess");
    expect(matchKind("Jess Smith", terms)).toBe("exact");
    expect(matchKind("Smith, Jess", terms)).toBe("exact");
    expect(matchKind("Jessica Brown", terms)).toBe("prefix");
    expect(matchKind("Majessa Lee", terms)).toBe("substring");
    expect(matchKind("Ada Lovelace", terms)).toBe("text");
    expect(matchKind("Jess Smith", searchTerms("jess smi"))).toBe("prefix");
  });

  it("puts named people first, then by match, and logs and set-up last and capped", () => {
    const hit = (id: string, object: string, match: GlobalSearchHit["match"]) => ({
      hit: {
        object,
        id,
        title: id,
        subtitle: null,
        titleHighlight: [],
        snippet: null,
        match,
        holds: [],
      },
      standing:
        object === "person"
          ? ("person" as const)
          : object === "log"
            ? ("follows" as const)
            : ("record" as const),
      order: 0,
    });
    const ranked = rankHits(
      [
        hit("log1", "log", "exact"),
        hit("log2", "log", "exact"),
        hit("log3", "log", "exact"),
        hit("log4", "log", "exact"),
        hit("event", "event", "exact"),
        hit("inside", "person", "substring"),
        hit("starts", "person", "prefix"),
        hit("email", "person", "text"),
        hit("is", "person", "exact"),
        hit("eventStarts", "event", "prefix"),
      ],
      20,
    ).map((h) => h.id);
    expect(ranked).toEqual([
      "is",
      "starts",
      "event",
      "eventStarts",
      "inside",
      "email",
      "log1",
      "log2",
      "log3",
    ]);
    expect(FOLLOWS_MAX).toBe(3);
  });

  it("reads where an object stands from what it declares (until objects have roles)", () => {
    expect(searchStanding("person")).toBe("person");
    expect(searchStanding("organisation")).toBe("record");
    expect(searchStanding("activity")).toBe("follows");
    expect(searchStanding(`${ext}.event`)).toBe("record");
    expect(searchStanding(`${ext}.membership`)).toBe("record");
    expect(searchStanding(`${ext}.room`)).toBe("follows");
    expect(searchStanding(`${ext}.entry`)).toBe("follows");
    expect(searchStanding(`${ext}.visit`)).toBe("follows");
  });
});

describe("search.global ranks people first", () => {
  it("puts people named as typed first, each with what they hold, and caps logs and set-up", async () => {
    const { hits } = await search("zorvia");
    const ids = hits.map((h) => h.id);
    expect(ids[0]).toBe(smith);
    expect(ids[1]).toBe(brown);
    expect(hits[0]?.match).toBe("exact");
    expect(hits[1]?.match).toBe("prefix");
    // The event named exactly so, then the person holding the letters inside a word.
    expect(hits[2]?.title).toBe("Zorvia gala");
    expect(ids[3]).toBe(lee);
    expect(hits[3]?.match).toBe("substring");
    // Seven entries and visits and a room match too: at most three, all after the rest.
    const follows = hits.filter((h) => searchStanding(h.object) === "follows");
    expect(follows.length).toBe(FOLLOWS_MAX);
    expect(hits.slice(-FOLLOWS_MAX)).toEqual(follows);
    // What Zorvia Smith holds now: the live membership, never the void one.
    expect(hits[0]?.holds.map((h) => [h.kind, h.title])).toEqual([["Membership", "Unlimited"]]);
    expect(hits.filter((h) => h.object !== "person").every((h) => h.holds.length === 0)).toBe(true);
  });

  it("finds a name holding the letters typed (three or more)", async () => {
    const { hits } = await search("orvian");
    expect(hits.map((h) => h.id)).toEqual([brown]);
    expect(hits[0]?.match).toBe("substring");
    expect((await search("zo")).hits.some((h) => h.id === lee)).toBe(false);
  });

  it("adds hits related by meaning after word matches, and never when nothing matched", async () => {
    clearQueryEmbeddingCache();
    // A stub model and index that always answer with two people no word of the query names.
    const models = {
      embed: async (texts: string[]) => ({
        vectors: texts.map(() => [1, 0, 0]),
        model: "stub",
        dimensions: 3,
      }),
    } as unknown as ModelRunner;
    const vectors: VectorStore = {
      upsert: async () => {},
      deleteByIds: async () => {},
      getVector: async () => null,
      query: async () => [
        { vectorId: `person:${lee}`, score: 0.9, object: "person", id: lee },
        { vectorId: `person:${hart}`, score: 0.8, object: "person", id: hart },
      ],
    };
    const ai = context(member, { models, vectors });
    const related = (query: string) =>
      invoke("search.global", { query, limit: 8, related: true }, ai) as Promise<{
        hits: GlobalSearchHit[];
      }>;

    const none = await related("qxjvbnwq");
    expect(none.hits).toEqual([]);

    const some = await related("Zorvia Smith");
    expect(some.hits[0]?.id).toBe(smith);
    const meaning = some.hits.filter((h) => h.match === "meaning");
    expect(meaning.map((h) => h.id).sort()).toEqual([hart, lee].sort());
    // Every meaning hit after every word match.
    const firstMeaning = some.hits.findIndex((h) => h.match === "meaning");
    expect(some.hits.slice(firstMeaning).every((h) => h.match === "meaning")).toBe(true);
  });
});

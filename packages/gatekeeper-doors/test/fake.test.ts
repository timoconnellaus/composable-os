// The made-up lock company (ADR 2500): a door goes by its own list and clock, link up or down.
import { beforeEach, describe, expect, it } from "vitest";
import { fakeDoors } from "../src/fake.ts";
import { entriesIn, placeIn, valueIn } from "../src/message.ts";
import { providerModule } from "../src/provider.ts";
import { isHostDoors } from "../src/queue-class.ts";

const doors = fakeDoors();
const { provider } = doors;
let now = "2026-03-02T09:00:00.000Z";
const at = (time: string) => {
  now = `2026-03-02T${time}:00.000Z`;
};
const entry = (person: string, value: string, from = "10:00", until = "11:00") => ({
  person,
  keys: [{ id: `key_${person}`, kind: "card" as const, value }],
  doors: [
    {
      door: "front",
      kinds: ["card" as const],
      times: [{ from: `2026-03-02T${from}:00.000Z`, until: `2026-03-02T${until}:00.000Z` }],
    },
  ],
});

beforeEach(() => {
  doors.reset();
  doors.clock = () => new Date(now);
});

describe("a made-up door", () => {
  it("opens from the first minute to the last, and for that door only", async () => {
    await provider.put([entry("per_a", "0412")]);
    at("09:59");
    expect(doors.use("front", "0412")).toBe(false);
    expect(doors.light("front")).toBe("red");
    at("10:00");
    expect(doors.use("front", "0412")).toBe(true);
    expect(doors.light("front")).toBe("green");
    expect(doors.use("studio", "0412")).toBe(false);
    at("11:00");
    expect(doors.use("front", "0412")).toBe(false);
  });

  it("goes on by its own list with the link down, and tells of it once, in order", async () => {
    await provider.put([entry("per_a", "0412"), entry("per_b", "0413")]);
    at("10:05");
    doors.link(false);
    expect(doors.use("front", "0412")).toBe(true);
    at("10:06");
    doors.use("studio", "0413");
    at("10:07");
    expect(doors.use("front", "0413")).toBe(true);
    // Somebody stopped meanwhile: the door hears it when it is back, and closes at the end anyway.
    await provider.put([{ ...entry("per_a", "0412"), doors: [] }]);
    expect(doors.use("front", "0412")).toBe(true);
    const first = await provider.events(null);
    expect(first.events).toEqual([]);
    await expect(provider.open("front", "x")).rejects.toThrow("can't be reached");
    doors.link(true);
    const after = await provider.events(first.after);
    expect(after.events.map((e) => [e.at.slice(11, 16), e.door, e.person])).toEqual([
      ["10:05", "front", "per_a"],
      ["10:06", "studio", "per_b"],
      ["10:07", "front", "per_b"],
      ["10:07", "front", "per_a"],
    ]);
    expect((await provider.events(after.after)).events).toEqual([]);
    expect(doors.use("front", "0412")).toBe(false);
    expect((await provider.events(after.after)).events[0]).toMatchObject({
      what: "refused",
      person: "per_a",
    });
  });

  it("lets whoever is inside leave, whatever is down", () => {
    doors.link(false);
    doors.down(true);
    expect(doors.leave("front")).toBe(true);
    expect(doors.leave("back")).toBe(true);
    // Nothing it can be told locks a door.
    expect(Object.keys(provider).filter((k) => /lock|close|shut/i.test(k))).toEqual([]);
  });

  it("stops one card at once, and says how many came in", async () => {
    await provider.put([entry("per_a", "0412")]);
    at("10:10");
    doors.use("front", "0412", { people: 3 });
    await provider.dropKey("key_per_a");
    expect(doors.use("front", "0412")).toBe(false);
    const { events } = await provider.events(null);
    expect(events.map((e) => e.people)).toEqual([3, null]);
  });
});

describe("what it takes", () => {
  it("runs only here, or with its secret", () => {
    expect(providerModule({})).toHaveProperty("problem");
    expect(
      providerModule({ DOORS_PROVIDER: "fake", BASE_URL: "https://gym.example/gatekeeper/doors" }),
    ).toHaveProperty("problem");
    expect(providerModule({ DOORS_PROVIDER: "fake" })).toHaveProperty("name", "fake");
    expect(providerModule({ DOORS_PROVIDER: "other" })).toHaveProperty("problem");
  });

  it("refuses what is not an entry, and never says the number", () => {
    expect(() => valueIn("04 12")).toThrow(/^Not a card's, fob's or code's number$/);
    const good = { person: "per_a", rev: 1, keys: [], doors: [] };
    expect(entriesIn([good])).toEqual([good]);
    expect(() => entriesIn([{ ...good, person: "Priya Nair" }])).toThrow("Not a person's id");
    expect(() =>
      entriesIn([
        {
          ...good,
          doors: [
            {
              door: "front",
              kinds: ["card"],
              times: [{ from: "2026-01-02", until: "2026-01-01" }],
            },
          ],
        },
      ]),
    ).toThrow("ends before it starts");
  });

  it("takes every key two people merged have, and a place in the list in any words", () => {
    const keys = (n: number) =>
      Array.from({ length: n }, (_, i) => ({ id: `drk_${i}`, kind: "card" as const }));
    const entry = { person: "per_a", rev: 1, doors: [] };
    expect(entriesIn([{ ...entry, keys: keys(42) }])[0]?.keys).toHaveLength(42);
    expect(() => entriesIn([{ ...entry, keys: keys(101) }])).toThrow("Not a list of keys");
    expect(placeIn("eyJhIjoxfQ+/==")).toBe("eyJhIjoxfQ+/==");
    expect(() => placeIn("x".repeat(2001))).toThrow("Not a place in the list");
  });

  it("is only for the host's own queue", async () => {
    expect(await isHostDoors({ hostPurpose: async () => "doors" })).toBe(true);
    expect(await isHostDoors({ hostPurpose: async () => "push" })).toBe(false);
    expect(await isHostDoors({ hostPurpose: async () => null })).toBe(false);
    expect(await isHostDoors({})).toBe(false);
  });
});

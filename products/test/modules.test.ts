// Every shared module is tried in every kind of business (products/src/testing/modules.ts): a
// general pack without a journey, or a pack missing from the two hosts, fails here.
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { JOURNEYS } from "../src/testing/modules/index.ts";
import { DOMAIN_PACKS, packsTried, wordFaults } from "../src/testing/modules.ts";

const packs = new URL("../../packs/", import.meta.url);
const byTier = (tier: string) =>
  readdirSync(packs, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .filter((id) =>
      readFileSync(new URL(`${id}/index.ts`, packs), "utf8").includes(`\n  tier: "${tier}"`),
    )
    .sort();

describe("the shared modules' test", () => {
  it("has a journey for every general pack (products/src/testing/modules/<id>.ts)", () => {
    expect(Object.keys(JOURNEYS).sort()).toEqual(byTier("general"));
  });

  it("installs every general pack, and a domain pack only where the product lists it", () => {
    expect([...DOMAIN_PACKS].sort()).toEqual(byTier("domain"));
    expect(packsTried({ packs: [] })).toEqual(byTier("general"));
    expect(packsTried({ packs: ["programs", "bookings"] })).toEqual(
      [...byTier("general"), "programs"].sort(),
    );
  });

  it("finds a term left unfilled and another trade's word, and leaves keys and descriptions", () => {
    const say = (label: string) => wordFaults({ items: [{ label }] }, { words: ["coach"] });
    expect(say("Add a {term:customer}")).toHaveLength(1);
    expect(say("Pick a coach")).toHaveLength(1);
    expect(say("Coaches")).toHaveLength(1);
    // One word is still a word where a person reads it, and a key anywhere else.
    expect(say("coach")).toHaveLength(1);
    expect(wordFaults({ name: "coach" }, { words: ["coach"] })).toEqual([]);
    expect(say("Pick a staff member")).toEqual([]);
    expect(wordFaults({ description: "The coach's note" }, { words: ["coach"] })).toEqual([]);
    expect(wordFaults({ description: "A {term:customer}" }, { words: [] })).toHaveLength(1);
    expect(
      wordFaults({ name: "programs.workout", label: "Coach note" }, { words: ["coach"] }),
    ).toEqual([]);
    // Pointing at that pack is not being part of it.
    expect(
      wordFaults({ to: "programs.workout", label: "Coach note" }, { words: ["coach"] }),
    ).toHaveLength(1);
  });
});

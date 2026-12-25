// What someone wrote, held to the blocked words: whole words only, however they are dressed up.
import { describe, expect, it } from "vitest";
import { STARTER_WORDS } from "../blocked-words.ts";
import { initials, refusalOf, whenSaid } from "../client/index.ts";
import { blockedWord, listOf } from "../match.ts";

describe("blocked words", () => {
  const list = ["badger", "go home"];

  it.each([
    "You badger",
    "BADGER!",
    "baaadger",
    "b a d g e r",
    "b@dg3r",
    "bádger",
    "badgers",
    "bad\u200bger",
    "please go   home",
  ])("finds one in %j", (said) => {
    expect(blockedWord(said, list)).not.toBeNull();
  });

  it.each(["badgering", "go straight home", "Class 4 at 5:30!", "", "a b c"])(
    "leaves %j alone",
    (said) => {
      expect(blockedWord(said, list)).toBeNull();
    },
  );

  it("lets a business allow a word, and says which word it was", () => {
    expect(blockedWord("You badger", list, ["Badger"])).toBeNull();
    expect(blockedWord("Go home, badger", list, ["badger"])).toBe("go home");
    expect(listOf(" one, two\nthree,, one ")).toEqual(["one", "two", "three"]);
  });

  it("reads a repeated letter as at least that many", () => {
    expect(blockedWord("kkkk", ["kkk"])).toBe("kkk");
    expect(blockedWord("kkks", ["kkk"])).toBe("kkk");
    expect(blockedWord("kk", ["kkk"])).toBeNull();
    expect(blockedWord("basses", ["bass"])).toBe("bass");
    expect(blockedWord("bas", ["bass"])).toBeNull();
    expect(blockedWord("grapes", ["grape"])).toBe("grape");
  });

  it("is quick on the longest post there can be, however nearly it matches", () => {
    const near = [
      `${"k".repeat(1999)}x`,
      `${"s".repeat(1999)}x`,
      `${"es".repeat(999)}x`,
      "k ".repeat(1000),
    ];
    const started = performance.now();
    for (const said of near) {
      expect(blockedWord(said, ["kkkk", "kkkkkkkk", "ssss", "eses"], ["kkkk"]), said).toBe(
        said.startsWith("k ") ? "kkkkkkkk" : null,
      );
    }
    expect(performance.now() - started).toBeLessThan(500);
  }, 5_000);

  it("lets ordinary gym talk through the starter list", () => {
    for (const said of [
      "Great class, my glutes are killing me",
      "Six rounds: snatch, clean, squat, then an assault bike",
      "Dumb bells are back on the rack. Who's first?",
      "Scunthorpe parkrun on Saturday, cocktails after",
    ]) {
      expect(blockedWord(said, STARTER_WORDS), said).toBeNull();
    }
  });
});

describe("what the app says", () => {
  it("when, in the business's zone", () => {
    const now = new Date("2026-03-02T01:00:00Z");
    const zone = "Australia/Sydney";
    const said = (at: string) => whenSaid(at, { zone, now, locale: "en-AU" });
    expect(said("2026-03-02T00:59:40Z")).toBe("Just now");
    expect(said("2026-03-02T00:40:00Z")).toBe("20 minutes ago");
    // Still today in Sydney, though it was yesterday in UTC.
    expect(said("2026-03-01T21:10:00Z")).toMatch(/^8:10/);
    expect(said("2026-02-28T21:10:00Z")).toMatch(/^Sun.* 1 Mar, 8:10/);
  });

  it("initials, and why something was refused", () => {
    expect(initials("Tom F")).toBe("TF");
    expect(initials("Cher")).toBe("C");
    const refused = {
      name: "OperationError",
      message: "Change this before you post it",
      details: {
        code: "invalid_input",
        details: { rule: "blocked_word", word: "badger" },
      },
    };
    expect(refusalOf(refused)).toEqual({
      kind: "blocked_word",
      message: "Change this before you post it",
      word: "badger",
    });
    expect(refusalOf({ name: "NetworkError" }).kind).toBe("network");
    expect(refusalOf(undefined).kind).toBe("other");
  });
});

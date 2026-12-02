// The app's words (stage 86 Part H): every area's message file parses, the product's glossary is
// read from `places.mine` defensively, and an error's key reads in its file's words.
import { checkMessages, DEFAULT_GLOSSARY } from "@composable-os/client";
import { describe, expect, it } from "vitest";
import { errorWords, glossaryOf, MESSAGES } from "../messages/index.ts";

describe("the app's message files", () => {
  it("each area's file parses: the app's, core's and every pack's", () => {
    for (const [area, messages] of Object.entries(MESSAGES)) {
      expect(checkMessages(messages), area).toEqual([]);
    }
  });
});

describe("glossaryOf", () => {
  it("reads the product's glossary over the platform's", () => {
    const glossary = glossaryOf({ glossary: { person: { one: "member", other: "members" } } });
    expect(glossary.person).toEqual({ one: "member", other: "members" });
    expect(glossary.class).toEqual(DEFAULT_GLOSSARY.class);
  });

  it("falls back to the platform's words on an answer without one, or a malformed term", () => {
    expect(glossaryOf(undefined)).toBe(DEFAULT_GLOSSARY);
    expect(glossaryOf({ places: [] })).toBe(DEFAULT_GLOSSARY);
    expect(glossaryOf({ glossary: { person: { one: "x" } } }).person).toEqual(
      DEFAULT_GLOSSARY.person,
    );
  });
});

describe("errorWords", () => {
  it("reads a core key in core's words, and knows no other", () => {
    expect(errorWords("errors.forbidden", undefined)).toBe("You don't have permission to do that.");
    expect(errorWords("errors.nope", undefined)).toBeNull();
    expect(errorWords(undefined, undefined)).toBeNull();
  });

  it("reads a pack's key in its file's words", () => {
    expect(errorWords("shop.pack.label", undefined)).toBe("Shop");
  });

  it("reads core's words for a host refusal a pack's tool let escape (named with its id)", () => {
    expect(errorWords("bookings.errors.forbidden", undefined)).toBe(
      "You don't have permission to do that.",
    );
    expect(errorWords("bookings.errors.nope", undefined)).toBeNull();
  });
});

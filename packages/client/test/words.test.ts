// A block's words (stage 86 Part H, ADR 1083): a pack's English file, the client app's own words
// over it, and the product's glossary from the host's `glossary.get`, through the hook a pack's
// client gives its blocks; and a refusal's key read in the pack's words.
import { describe, expect, it } from "vitest";
import {
  ApiError,
  defineMessages,
  GLOSSARY_OPERATION,
  glossaryFrom,
  packHooks,
  packWords,
  type Translation,
  type UseQuery,
  wordsHook,
} from "../src/index.ts";

const en = defineMessages({
  "book.title": "Book a class",
  "book.who": "Book for a {term:person}",
  "book.count": "{count, plural, one {# {term:person}} other {# {term:people}}} booked",
  "errors.full": "{class} is full.",
});
const own: Translation<typeof en> = { "book.title": "Reserve a spot" };
const GYM = { person: { one: "member", other: "members" } };

describe("packWords", () => {
  it("resolves a key, in the glossary, the app's own words first, English for the rest", () => {
    const { t } = packWords("fixture", en, {
      glossary: glossaryFrom({ glossary: GYM }),
      overrides: own,
    });
    expect(t("book.title")).toBe("Reserve a spot");
    expect(t("book.who")).toBe("Book for a member");
    expect(t("book.count", { count: 3 })).toBe("3 members booked");
    expect(t("book.count", { count: 1 })).toBe("1 member booked");
    // Without the product's glossary: the platform's neutral words.
    expect(packWords("fixture", en).t("book.who")).toBe("Book for a person");
  });

  it("reads a refusal's key in the pack's words, else the error's English", () => {
    const { errorText } = packWords("fixture", en, { glossary: GYM });
    const refused = new ApiError("extension_error", "Yoga is full (English)", 409, undefined, {
      key: "fixture.errors.full",
      params: { class: "Yoga" },
    });
    expect(errorText(refused)).toBe("Yoga is full.");
    // Another pack's key, a key the file lacks, or none: the English message.
    const other = new ApiError("x", "English", 409, undefined, { key: "shop.errors.full" });
    expect(errorText(other)).toBe("English");
    expect(errorText(new ApiError("x", "Lacks", 409, undefined, { key: "fixture.nope" }))).toBe(
      "Lacks",
    );
    expect(errorText(new Error("Plain"))).toBe("Plain");
  });
});

describe("a pack's useWords hook", () => {
  const glossaryAnswer = { glossary: GYM };
  /** A stand-in for TanStack's useQuery: runs nothing, answers what the host would. */
  const asked: unknown[][] = [];
  const useQuery = ((options: { queryKey: readonly unknown[]; enabled?: boolean }) => {
    asked.push([...options.queryKey, options.enabled]);
    return {
      data: options.enabled === false ? undefined : glossaryAnswer,
      isPending: false,
      error: null,
    };
  }) as UseQuery;
  const client = (operations: string[]) => ({
    operations: Object.fromEntries(operations.map((o) => [o, {}])),
    query: (name: string, input: unknown) => ({
      queryKey: [name, input],
      queryFn: async () => glossaryAnswer,
    }),
    mutation: () => ({ mutationKey: [], mutationFn: async () => null }),
  });
  const hooks = (operations: string[]) =>
    packHooks(client(operations), { useWords: [] }, (api, holds) => ({
      useWords: wordsHook("fixture", en, useQuery, api, holds),
    }));

  it("reads the product's glossary from glossary.get when the client holds it", () => {
    const { t } = hooks([GLOSSARY_OPERATION]).useWords(own);
    expect(t("book.who")).toBe("Book for a member");
    expect(t("book.title")).toBe("Reserve a spot");
    expect(asked.at(-1)).toEqual([GLOSSARY_OPERATION, {}, true]);
  });

  it("is there on a client without it, in the neutral words", () => {
    const { t } = hooks([]).useWords();
    expect(t("book.who")).toBe("Book for a person");
    expect(t("book.title")).toBe("Book a class");
    expect(asked.at(-1)?.at(-1)).toBe(false);
  });
});

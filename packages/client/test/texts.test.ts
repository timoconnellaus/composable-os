// The texts entry (stage 98): the counting the message writer shows is the host's own, details
// are filled only where there is a value, and a refusal is read from the host's error.
import { describe, expect, it } from "vitest";
import {
  createTextsHooks,
  fillTextDetails,
  measureText,
  TEXTS_HOOKS_CALL,
  TEXTS_MOST,
  textRefusalOf,
  textSentBy,
  withoutOddCharacters,
} from "../src/index.ts";

describe("measureText", () => {
  it("counts plain words against 160, and nothing for nothing", () => {
    expect(measureText("")).toMatchObject({ units: 0, texts: 0 });
    expect(measureText("   ")).toMatchObject({ units: 0, texts: 0 });
    expect(measureText("See you at 6")).toEqual({
      units: 12,
      perText: 160,
      texts: 1,
      odd: [],
      leanTexts: 1,
    });
    expect(measureText("a".repeat(160)).texts).toBe(1);
    expect(measureText("a".repeat(161))).toMatchObject({ units: 161, texts: 2 });
    expect(measureText("a".repeat(307)).texts).toBe(3);
    expect(TEXTS_MOST).toBe(2);
  });

  it("curly quotes and long dashes cost nothing", () => {
    expect(measureText("It\u2019s on \u2014 see you")).toMatchObject({
      perText: 160,
      texts: 1,
      odd: [],
    });
  });

  it("an emoji makes a text hold 70, and says when it is the reason for a second text", () => {
    const short = measureText("See you at 6 💪");
    expect(short).toMatchObject({ perText: 70, texts: 1, odd: ["💪"], leanTexts: 1 });
    const words = `${"a".repeat(80)} 💪`;
    const long = measureText(words);
    expect(long).toMatchObject({ perText: 70, texts: 2, odd: ["💪"], leanTexts: 1 });
    expect(withoutOddCharacters(words)).toBe(`${"a".repeat(80)} `);
    expect(measureText(withoutOddCharacters(words)).texts).toBe(1);
  });

  it("an emoji made of several parts is one character to take out", () => {
    const counted = measureText("Gym at 6 🏋️ then coffee");
    expect(counted.odd).toHaveLength(1);
    expect(withoutOddCharacters("Gym at 6 🏋️ then coffee")).toBe("Gym at 6 then coffee");
  });
});

describe("fillTextDetails", () => {
  const details = [
    { key: "first name", value: "Aroha" },
    { key: "business name", value: null },
  ];
  it("puts in what has a value and leaves the rest as written", () => {
    expect(fillTextDetails("Hi {first name}, from {business name}. {next class}", details)).toBe(
      "Hi Aroha, from {business name}. {next class}",
    );
  });
});

describe("textRefusalOf", () => {
  it("reads the host's refusal from an error, and nothing from anything else", () => {
    const error = Object.assign(new Error("This text was not sent"), {
      details: {
        refusal: { code: "quiet_hours", detail: "quiet hours", sendAt: "2026-12-01T20:00:00.000Z" },
      },
    });
    expect(textRefusalOf(error)).toEqual({
      code: "quiet_hours",
      detail: "quiet hours",
      sendAt: "2026-12-01T20:00:00.000Z",
    });
    expect(textRefusalOf(new Error("no"))).toBeNull();
    expect(textRefusalOf(null)).toBeNull();
    expect(textRefusalOf({ details: { refusal: "stopped" } })).toBeNull();
  });
});

describe("textSentBy", () => {
  const base = { direction: "out" as const, sourceLabel: null, author: null };
  it("a staff member's first name, an automatic message's name, a campaign's name", () => {
    expect(
      textSentBy({ ...base, source: "staff", author: { id: "usr_1", name: "Dana Whitlock" } }),
    ).toEqual({ kind: "person", name: "Dana" });
    expect(textSentBy({ ...base, source: "program", sourceLabel: "Class reminder" })).toEqual({
      kind: "automatic",
      name: "Class reminder",
    });
    expect(textSentBy({ ...base, source: "follow_up", sourceLabel: "Trial follow-up" })).toEqual({
      kind: "automatic",
      name: "Trial follow-up",
    });
    expect(textSentBy({ ...base, source: "campaign", sourceLabel: "Beginners block" })).toEqual({
      kind: "campaign",
      name: "Beginners block",
    });
    expect(textSentBy({ ...base, direction: "in", source: "person" })).toBeUndefined();
  });
});

describe("createTextsHooks", () => {
  const react = {
    useQuery: (() => ({ data: undefined, isPending: true, error: null })) as never,
    useMutation: (() => ({
      mutateAsync: async () => undefined,
      isPending: false,
      error: null,
    })) as never,
  };
  it("a client that holds only the reads has no hook that sends or saves", () => {
    const reader = createTextsHooks(react, {
      operations: { "text.thread": true, "text.people": true },
      query: () => ({ queryKey: [], queryFn: async () => undefined }),
      mutation: () => ({ mutationKey: [], mutationFn: async () => undefined }),
    } as never);
    expect(Object.keys(reader).sort()).toEqual(["useTextPeople", "useThread"]);
    expect(Object.keys(TEXTS_HOOKS_CALL)).toContain("useSendText");
  });
});

// Challenges in words, and what the editor saves (stage 184): plain functions of the pack's client.
import { describe, expect, it } from "vitest";
import {
  blankChallenge,
  boardValue,
  type ChallengeForm,
  challengeInput,
  challengeProblems,
  correctionWords,
  goalWords,
  goneQuiet,
  lastTitle,
  numberTyped,
  previewOf,
  progressWords,
  toGoWords,
  untilOf,
  whenWords,
} from "../client/index.ts";

const classes = { counts: "classes", unit: null } as const;
const mine = {
  ...classes,
  target: 20,
  value: 14,
  counted: true,
  daysLeft: 13,
  started: true,
  over: false,
  made: false,
};

describe("a member's words", () => {
  it("says how far along they are, and what it is about", () => {
    expect(progressWords(mine)).toBe("14 of 20 classes");
    expect(progressWords({ ...mine, target: null, value: 1 })).toBe("1 class");
    expect(goalWords({ ...mine, until: "2026-03-14" })).toBe("20 classes by Sat 14 Mar");
    expect(goalWords({ counts: "log", unit: "km", target: null, until: "2026-03-31" })).toBe(
      "As many km as you can by Tue 31 Mar",
    );
  });

  it("offers a pace only while it can be done, and never says anyone is behind", () => {
    expect(toGoWords(mine)).toEqual({ title: "6 to go", line: "About 4 a week gets you there." });
    // Thirty classes in under two weeks: how many are left, and nothing else.
    expect(toGoWords({ ...mine, target: 44 })).toEqual({ title: "30 to go", line: "" });
    expect(toGoWords({ ...mine, daysLeft: 3 })).toEqual({ title: "6 to go", line: "" });
    expect(toGoWords({ ...mine, over: true })).toBeNull();
  });

  it("counts the days left, the last one too", () => {
    const c = { from: "2026-01-18", until: "2026-03-14", started: true, over: false, daysLeft: 1 };
    expect(whenWords(c)).toBe("Last day today");
    expect(whenWords({ ...c, daysLeft: 0, over: true })).toBe("Ended Sat 14 Mar");
    expect(whenWords({ ...c, started: false })).toBe("Starts Sun 18 Jan");
  });

  it("reads a number as it was typed, and never ten thousand as ten", () => {
    for (const [typed, number] of [
      ["10,000", 10000],
      ["1,234,567", 1234567],
      ["5.5", 5.5],
      ["5,5", 5.5],
      ["5,50", 5.5],
      [" 12 ", 12],
      ["0", 0],
      ["10.000", null],
      ["1,00,000", null],
      ["-5", null],
      ["lots", null],
      ["", null],
    ] as const) {
      expect(numberTyped(typed), typed).toBe(number);
    }
  });

  it("names what counted, and says what staff changed", () => {
    expect(lastTitle(classes, "Mat")).toBe("Mat");
    expect(lastTitle({ counts: "visits", unit: null }, null)).toBe("Visit");
    expect(correctionWords(classes, 1)).toBe("1 class added");
    expect(correctionWords({ counts: "log", unit: "steps" }, -2000)).toBe("2,000 steps taken off");
  });

  it("says a band and no number", () => {
    expect(boardValue(classes, { value: null, band: 20 })).toBe("20 or more");
    expect(boardValue(classes, { value: null, band: 0 })).toBe("Started");
  });
});

describe("the editor", () => {
  const form = (more: Partial<ChallengeForm> = {}): ChallengeForm => ({
    ...blankChallenge(["classes", "visits", "log"], "2026-01-18"),
    name: "Spring",
    ...more,
  });

  it("starts as 20 classes in 8 weeks, free, with a board and no prize", () => {
    expect(challengeInput(form(), true)).toMatchObject({
      counts: "classes",
      target: 20,
      from: "2026-01-18",
      until: "2026-03-14",
      price: null,
      otherPrice: null,
      board: true,
      prize: "none",
      onHome: true,
    });
  });

  it("counts classes only where the business has them", () => {
    expect(blankChallenge(["visits", "log"], "2026-01-18").counts).toBe("visits");
  });

  it("needs only a name for a draft, and the rest to go on Home", () => {
    const empty = form({ from: "", counts: "log", prize: "credit" });
    expect(challengeProblems(empty, false)).toBeNull();
    expect(Object.keys(challengeProblems(empty, true) ?? {}).sort()).toEqual([
      "dates",
      "prize",
      "unit",
    ]);
    expect(challengeProblems(form({ name: " " }), false)).toHaveProperty("name");
  });

  it("says when a day or a number can't be right", () => {
    expect(challengeProblems(form({ target: "lots" }), false)).toHaveProperty("target");
    expect(challengeProblems(form({ weeks: "day", until: "2026-01-01" }), false)).toHaveProperty(
      "dates",
    );
    expect(challengeProblems(form({ joinUntil: "2026-05-01" }), false)).toHaveProperty("joinUntil");
    expect(challengeProblems(form({ price: "ten" }), false)).toHaveProperty("price");
  });

  it("saves only what goes with what is picked", () => {
    const saved = challengeInput(
      form({ counts: "visits", classTypes: ["ct_1"], unit: "km", test: "t", prizeText: "A mug" }),
      false,
    );
    expect(saved).toMatchObject({ classTypes: [], unit: null, test: null, prizeText: null });
  });

  it("shows what people would read as it is typed", () => {
    const shown = previewOf(
      form({ price: "0", otherPrice: "25", prize: "draw", prizeText: "a month free" }),
      { test: null, plans: new Map() },
      "GBP",
    );
    expect(shown).toMatchObject({
      goal: "20 classes by Sat 14 Mar",
      prize: "An entry in the draw for a month free",
      price: "Free on a plan, £25.00 without one",
    });
    expect(untilOf(form({ weeks: "1" }))).toBe("2026-01-24");
  });
});

describe("gone quiet, for staff", () => {
  const on = { from: "2026-01-18", phase: "on" } as const;
  const one = { last: "2026-02-10T07:00:00Z", made: false, paying: false };
  it("is two weeks with nothing, while it is on and not done", () => {
    expect(goneQuiet(one, on, "2026-02-23")).toBe(false);
    expect(goneQuiet(one, on, "2026-02-24")).toBe(true);
    expect(goneQuiet({ ...one, last: null }, on, "2026-02-01")).toBe(true);
    expect(goneQuiet({ ...one, made: true }, on, "2026-03-10")).toBe(false);
    expect(goneQuiet(one, { ...on, phase: "over" }, "2026-03-30")).toBe(false);
  });
});

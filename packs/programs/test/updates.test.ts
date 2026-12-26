// Weekly updates' own rules (stage 176): when one is due, what an answer keeps, and how many were
// missed in a row.
import { describe, expect, it } from "vitest";
import {
  answersOf,
  answerWords,
  dueOn,
  instantAt,
  missedInARow,
  nextDue,
  type Question,
  questionsProblem,
  READY_QUESTIONS,
  type Rhythm,
} from "../updates.ts";

// 2026-03-01 is a Sunday.
const weekly: Rhythm = { every: "week", day: "sun", hour: 18, from: "2026-02-25" };
const days = (rhythm: Rhythm, count: number) => {
  const out: string[] = [];
  let at = rhythm.from;
  while (out.length < count) {
    at = nextDue(rhythm, at);
    out.push(at);
    at = new Date(Date.parse(at) + 86_400_000).toISOString().slice(0, 10);
  }
  return out;
};

describe("the day one is due", () => {
  it("every week, on its day; never before it was set", () => {
    expect(days(weekly, 3)).toEqual(["2026-03-01", "2026-03-08", "2026-03-15"]);
    expect(dueOn(weekly, "2026-02-22")).toBe(false);
  });
  it("every 2 weeks, from the first such day after it was set", () => {
    expect(days({ ...weekly, every: "fortnight" }, 3)).toEqual([
      "2026-03-01",
      "2026-03-15",
      "2026-03-29",
    ]);
    // Set on a Wednesday for Mondays: the first is the Monday that follows.
    expect(days({ ...weekly, every: "fortnight", day: "mon" }, 2)).toEqual([
      "2026-03-02",
      "2026-03-16",
    ]);
  });
  it("every month, the first such day of it; every day, each one", () => {
    expect(days({ ...weekly, every: "month" }, 2)).toEqual(["2026-03-01", "2026-04-05"]);
    expect(days({ ...weekly, every: "day" }, 2)).toEqual(["2026-02-25", "2026-02-26"]);
  });
  it("its hour is the business's own, on either side of a clock change", () => {
    // Sydney leaves daylight time early on 5 April 2026.
    expect(instantAt("2026-04-04", 18, "Australia/Sydney").toISOString()).toBe(
      "2026-04-04T07:00:00.000Z",
    );
    expect(instantAt("2026-04-05", 18, "Australia/Sydney").toISOString()).toBe(
      "2026-04-05T08:00:00.000Z",
    );
  });
});

describe("missed in a row", () => {
  it("one excused or not due yet is not counted and does not end the run; one sent does", () => {
    expect(missedInARow(["missed", "missed", "sent", "missed"])).toBe(2);
    expect(missedInARow(["waiting", "missed", "excused", "missed"])).toBe(2);
    expect(missedInARow(["sent", "missed", "missed"])).toBe(0);
    expect(missedInARow(["excused", "excused"])).toBe(0);
  });
});

describe("the questions and their answers", () => {
  it("a daily one asks at most three, and one photo at most", () => {
    expect(questionsProblem(READY_QUESTIONS, "week")).toBeNull();
    expect(questionsProblem(READY_QUESTIONS, "day")).toContain("at most 3");
    const photo: Question = { id: "p", kind: "photo", words: "A photo" };
    expect(questionsProblem([photo, { ...photo, id: "q" }], "week")).toContain("one photo");
    expect(questionsProblem([], "week")).not.toBeNull();
  });
  it("each keeps its question's words and only its own kind of answer", () => {
    const answers = answersOf(READY_QUESTIONS, [
      { id: "training", number: 4, text: "not kept" },
      { id: "sore", text: "  Left knee " },
      { id: "unknown", text: "nobody asked" },
    ]);
    expect(answers).toEqual([
      { ...READY_QUESTIONS[0], number: 4 },
      READY_QUESTIONS[1],
      { ...READY_QUESTIONS[2], text: "Left knee" },
      READY_QUESTIONS[3],
    ]);
    expect(answers?.map(answerWords)).toEqual(["4 of 5", null, "Left knee", null]);
    expect(answersOf(READY_QUESTIONS, [{ id: "training", number: 6 }])).toBeNull();
  });
});

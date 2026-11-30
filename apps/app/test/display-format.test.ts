// U14 (docs/ui-rules.md), never show the machinery: the words the generic record pages use for a
// time of day, a weekday and a structured document, in place of minutes, numbers and JSON.
import { describe, expect, it } from "vitest";
import {
  documentSummary,
  formatTimeOfDay,
  formatWeekday,
  minutesOf,
  timeInputOf,
} from "../src/lib/format.ts";

describe("time of day", () => {
  it("shows minutes after midnight as a clock time", () => {
    expect(formatTimeOfDay(758).replace(/\s/g, " ")).toBe("12:38 pm");
    expect(formatTimeOfDay(540).replace(/\s/g, " ")).toBe("9:00 am");
    expect(formatTimeOfDay(0).replace(/\s/g, " ")).toBe("12:00 am");
    expect(formatTimeOfDay(1440).replace(/\s/g, " ")).toBe("12:00 am");
  });

  it("goes to and from a time input", () => {
    expect(timeInputOf(450)).toBe("07:30");
    expect(minutesOf("07:30")).toBe(450);
    expect(minutesOf("")).toBeNull();
  });
});

describe("weekday", () => {
  it("names ISO weekdays", () => {
    expect(formatWeekday(1)).toBe("Monday");
    expect(formatWeekday(7)).toBe("Sunday");
    expect(formatWeekday(9)).toBe("9");
  });
});

describe("document summary", () => {
  it("names the document and counts its lists, never its JSON", () => {
    expect(documentSummary({ weeks: [{ sessions: [] }] })).toBe("1 week");
    expect(documentSummary({ name: "Press", day: 1, blocks: [{}, {}] })).toBe("Press · 2 blocks");
    expect(documentSummary({ items: [] })).toBe("");
    expect(documentSummary([1, 2, 3])).toBe("3 items");
    expect(documentSummary({ categories: [{}] })).toBe("1 category");
  });
});

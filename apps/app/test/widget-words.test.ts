import { describe, expect, it } from "vitest";
import { columnWords, valueWords } from "../src/components/dashboards/widget-renderers.tsx";

describe("a report's words (issue #1200)", () => {
  it("heads a column with words, and leaves a heading somebody wrote", () => {
    expect(columnWords("late_cancels")).toBe("Late cancels");
    expect(columnWords("member")).toBe("Member");
    expect(columnWords("Sold in NSW")).toBe("Sold in NSW");
  });

  it("says a month, a day and a state in words, and leaves names and times alone", () => {
    expect(valueWords("2027-01")).toBe("Jan 2027");
    expect(valueWords("2027-01-02")).toMatch(/2 Jan|Jan 2/);
    expect(valueWords("past_due")).toBe("Past due");
    expect(valueWords("Slow Flow Yoga")).toBe("Slow Flow Yoga");
    expect(valueWords("yoga")).toBe("yoga");
    expect(valueWords("06:00")).toBe("06:00");
    expect(valueWords(null)).toBe("—");
  });
});

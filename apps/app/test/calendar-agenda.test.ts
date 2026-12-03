// The calendar's agenda lists from today on, including a date-only value of today in a datetime
// field (a task's due date). workerd's clock is UTC, where an ISO bound alone dropped it: the
// views-dashboards e2e failed on the last day of a month, when its task ends on today.
import { describe, expect, it } from "vitest";
import {
  agendaBound,
  moveToDay,
  onOrAfterDay,
  valueDay,
} from "../src/components/views/calendar-view.tsx";

describe("the agenda's bound", () => {
  const start = "2026-11-30";

  it("lets in today's date-only value in a datetime field", () => {
    const bound = agendaBound(start, "datetime");
    expect("2026-11-30" >= bound).toBe(true);
    expect(onOrAfterDay("2026-11-30", "2026-11-30")).toBe(true);
  });

  it("keeps a date field's bound as the day", () => {
    expect(agendaBound(start, "date")).toBe("2026-11-30");
  });

  it("drops what falls before today once loaded", () => {
    expect(onOrAfterDay("2026-11-29", "2026-11-30")).toBe(false);
    expect(onOrAfterDay(new Date(2026, 10, 29, 23).toISOString(), "2026-11-30")).toBe(false);
    expect(onOrAfterDay(new Date(2026, 10, 30, 1).toISOString(), "2026-11-30")).toBe(true);
    expect(onOrAfterDay(null, "2026-11-30")).toBe(false);
  });
});

describe("a calendar's days", () => {
  it("keeps a date as it is and reads a moment's day where the times are shown", () => {
    expect(valueDay("2026-11-30")).toBe("2026-11-30");
    // workerd's clock is UTC, and no page has named a zone here.
    expect(valueDay("2026-11-30T23:30:00.000Z")).toBe("2026-11-30");
    expect(valueDay("")).toBeNull();
    expect(valueDay("soon")).toBeNull();
  });

  it("moves a moment to another day at the same time of day", () => {
    expect(moveToDay("2026-11-30T06:15:00.000Z", "2026-12-02", "datetime")).toBe(
      "2026-12-02T06:15:00.000Z",
    );
    expect(moveToDay("2026-11-30", "2026-12-02", "datetime")).toBe("2026-12-02");
    expect(moveToDay("2026-11-30T06:15:00.000Z", "2026-12-02", "date")).toBe("2026-12-02");
  });
});

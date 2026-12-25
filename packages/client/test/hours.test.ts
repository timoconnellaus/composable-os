// Opening hours in words (stage 145): each line a member or a manager reads.
import { describe, expect, it } from "vitest";
import {
  openLine,
  openNowWord,
  spanLine,
  specialDayDates,
  specialDayLine,
  staffedLine,
  thingHoursLine,
  weekdaysLine,
  weekLines,
} from "../src/hours.ts";

const ZONE = "Australia/Sydney";
/** Monday 15 March 2027, 4:10 pm in Sydney. */
const AT = "2027-03-15T05:10:00.000Z";
const usual = { as: "usual", hours: [] } as const;
const closed = { as: "closed", hours: [] } as const;

describe("a week", () => {
  it("says runs of days, pairs and single days", () => {
    expect(weekdaysLine(["mon", "tue", "wed", "thu", "fri"])).toBe("Mon to Fri");
    expect(weekdaysLine(["sun", "sat"])).toBe("Sat and Sun");
    expect(weekdaysLine(["mon", "wed", "fri"])).toBe("Mon, Wed and Fri");
    expect(weekdaysLine(["mon", "tue", "wed", "sat"])).toBe("Mon to Wed and Sat");
    expect(weekdaysLine(["mon", "tue", "wed", "thu", "fri", "sat", "sun"])).toBe("Every day");
  });
  it("says each stretch, midnight and the whole day", () => {
    expect(spanLine({ from: "06:00", to: "12:00" })).toBe("6:00 am to 12:00 pm");
    expect(spanLine({ from: "18:00", to: "00:00" })).toBe("6:00 pm to midnight");
    const days = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
    expect(weekLines([{ days, from: "00:00", to: "00:00" }])).toEqual(["24 hours, every day"]);
    expect(weekLines([{ days: ["sat"], from: "00:00", to: "00:00" }])).toEqual(["Sat, 24 hours"]);
  });
});

describe("now", () => {
  it("open and staffed", () => {
    expect(openLine({ now: true, changesAt: null, always: true }, AT, ZONE)).toBe("Open 24 hours");
    const until = { now: true, changesAt: "2027-03-15T08:30:00.000Z" };
    expect(staffedLine(until, AT, ZONE)).toBe("Staffed until 7:30 pm");
    expect(openLine({ now: true, changesAt: "2027-03-15T13:00:00.000Z" }, AT, ZONE)).toBe(
      "Open until midnight",
    );
    expect(openLine({ now: true, changesAt: "2027-03-15T15:00:00.000Z" }, AT, ZONE)).toBe(
      "Open until 2:00 am",
    );
  });
  it("shut: today, tomorrow, this week, later and never", () => {
    const from = (changesAt: string | null) => openLine({ now: false, changesAt }, AT, ZONE);
    expect(from("2027-03-15T06:00:00.000Z")).toBe("Opens 5:00 pm");
    expect(from("2027-03-15T21:45:00.000Z")).toBe("Opens tomorrow, 8:45 am");
    expect(from("2027-03-19T21:45:00.000Z")).toBe("Opens Saturday, 8:45 am");
    expect(from("2027-03-25T21:45:00.000Z")).toBe("Opens Fri 26 Mar");
    expect(from(null)).toBe("Closed");
    expect(staffedLine({ now: false, changesAt: null }, AT, ZONE)).toBe("No staff on");
  });
  it("says nothing where the business has not", () => {
    const unsaid = { now: null, changesAt: null };
    expect([
      openNowWord(unsaid),
      openLine(unsaid, AT, ZONE),
      staffedLine(unsaid, AT, ZONE),
    ]).toEqual(["", "", ""]);
  });
  it("a room that is open only while someone is on says so", () => {
    const room = { as: "staffed" } as const;
    expect(
      thingHoursLine({ ...room, now: true, changesAt: "2027-03-15T08:30:00.000Z" }, AT, ZONE),
    ).toBe("Open while staffed, until 7:30 pm");
    expect(
      thingHoursLine({ ...room, now: false, changesAt: "2027-03-15T19:00:00.000Z" }, AT, ZONE),
    ).toBe("Open only while staffed, from tomorrow, 6:00 am");
    expect(thingHoursLine({ ...room, now: null, changesAt: null }, AT, ZONE)).toBe(
      "Open only while staffed",
    );
  });
});

describe("a special day", () => {
  it("says what differs, and only that", () => {
    expect(specialDayLine({ open: usual, staffed: closed, classes: false })).toBe(
      "No staff, no classes",
    );
    expect(specialDayLine({ open: closed, staffed: closed, classes: false })).toBe(
      "Closed, no classes",
    );
    expect(
      specialDayLine({
        open: { as: "hours", hours: [{ from: "10:00", to: "16:00" }] },
        staffed: usual,
        classes: true,
      }),
    ).toBe("Open 10:00 am to 4:00 pm");
    expect(specialDayLine({ open: usual, staffed: usual, classes: true })).toBe("Usual hours");
    expect(specialDayDates("2027-03-26")).toBe("Fri 26 March");
  });
});

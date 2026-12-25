// Stage 145 (ADR 2050): the arithmetic of opening hours. Weekly shapes with several stretches a
// day and stretches past midnight, special days, a room's own hours, and "open now" with when it
// next changes, on both nights the clocks move. Every instant is given: nothing reads the clock.
import { describe, expect, it } from "vitest";
import { guessRegion, HOLIDAY_REGIONS, holidaysOf } from "../src/opening/holidays.ts";
import {
  ALWAYS,
  type DayRule,
  type HoursModel,
  openOn,
  overlapping,
  spansOf,
  staffedOn,
  stateAt,
  type ThingHours,
  thingOn,
  type Weekly,
} from "../src/opening/hours.ts";

const ZONE = "Australia/Sydney";
const WEEKDAYS_ONLY = ["mon", "tue", "wed", "thu", "fri"] as const;
const SPLIT: Weekly = [
  { days: [...WEEKDAYS_ONLY], from: "06:00", to: "12:00" },
  { days: [...WEEKDAYS_ONLY], from: "15:30", to: "19:30" },
];
const usual = { as: "usual", hours: [] } as const;
const closed = { as: "closed", hours: [] } as const;
const rule = (r: Partial<DayRule>): DayRule => ({
  open: { ...usual, hours: [] },
  staffed: { ...usual, hours: [] },
  things: new Map(),
  ...r,
});
const model = (m: Partial<HoursModel>): HoursModel => ({
  zone: ZONE,
  open: null,
  staffed: null,
  days: new Map(),
  ...m,
});
const at = (iso: string) => Date.parse(iso);

describe("a week's hours", () => {
  it("keeps two stretches on one day, and says when each ends", () => {
    const m = model({ open: SPLIT });
    // Monday 25 January 2027, summer time (UTC+11).
    expect(spansOf(openOn(m, "2027-01-25"), ZONE)).toEqual([
      { from: "06:00", to: "12:00" },
      { from: "15:30", to: "19:30" },
    ]);
    expect(stateAt(m, at("2027-01-25T11:59:00+11:00"), openOn)).toEqual({
      now: true,
      changesAt: "2027-01-25T01:00:00.000Z",
      always: false,
    });
    expect(stateAt(m, at("2027-01-25T12:00:00+11:00"), openOn)).toMatchObject({
      now: false,
      changesAt: "2027-01-25T04:30:00.000Z",
    });
    // Friday evening: the next change is Monday morning.
    expect(stateAt(m, at("2027-01-29T20:00:00+11:00"), openOn)).toMatchObject({
      now: false,
      changesAt: "2027-01-31T19:00:00.000Z",
    });
  });

  it("24 hours with staff in the day: open never changes, staffed until 12:00", () => {
    const m = model({ open: ALWAYS, staffed: SPLIT });
    const now = at("2027-01-25T11:00:00+11:00");
    expect(stateAt(m, now, openOn)).toEqual({ now: true, changesAt: null, always: true });
    expect(stateAt(m, now, staffedOn)).toEqual({
      now: true,
      changesAt: "2027-01-25T01:00:00.000Z",
      always: false,
    });
  });

  it("not set is not the same as never", () => {
    const now = at("2027-01-25T11:00:00+11:00");
    expect(stateAt(model({}), now, openOn).now).toBeNull();
    expect(stateAt(model({ open: [] }), now, openOn)).toEqual({
      now: false,
      changesAt: null,
      always: false,
    });
  });

  it("a stretch past midnight runs into the next day, a closed one included", () => {
    const late: Weekly = [{ days: ["fri"], from: "18:00", to: "02:00" }];
    const m = model({
      open: late,
      days: new Map([["2027-01-30", rule({ open: closed as never })]]),
    });
    expect(stateAt(m, at("2027-01-30T01:00:00+11:00"), openOn)).toMatchObject({
      now: true,
      changesAt: "2027-01-29T15:00:00.000Z",
    });
    expect(stateAt(m, at("2027-01-30T02:00:00+11:00"), openOn).now).toBe(false);
  });

  it("finds two times that overlap, over midnight too, and leaves touching ones", () => {
    expect(
      overlapping([
        { from: "06:00", to: "12:00" },
        { from: "11:00", to: "13:00" },
      ]),
    ).toBe(true);
    expect(
      overlapping([
        { from: "06:00", to: "12:00" },
        { from: "12:00", to: "13:00" },
      ]),
    ).toBe(false);
    expect(
      overlapping([
        { from: "22:00", to: "02:00" },
        { from: "23:00", to: "23:30" },
      ]),
    ).toBe(true);
    expect(
      overlapping([
        { from: "00:00", to: "00:00" },
        { from: "09:00", to: "10:00" },
      ]),
    ).toBe(true);
  });
});

describe("the nights the clocks change", () => {
  // Sydney: back at 3:00 am on 4 April 2027, forward at 2:00 am on 3 October 2027.
  const night: Weekly = [{ days: ["sat", "sun"], from: "20:00", to: "04:00" }];
  it("back: open right through both 2:30s, until 4:00 by the clock", () => {
    const m = model({ open: night });
    for (const instant of [
      "2027-04-03T15:30:00Z",
      "2027-04-03T16:30:00Z",
      "2027-04-03T17:59:00Z",
    ]) {
      expect(stateAt(m, at(instant), openOn)).toMatchObject({
        now: true,
        changesAt: "2027-04-03T18:00:00.000Z",
      });
    }
    expect(stateAt(m, at("2027-04-03T18:00:00Z"), openOn).now).toBe(false);
  });
  it("forward: until 4:00 by the clock, an hour sooner", () => {
    const m = model({ open: night });
    expect(stateAt(m, at("2027-10-02T16:30:00Z"), openOn)).toMatchObject({
      now: true,
      changesAt: "2027-10-02T17:00:00.000Z",
    });
  });
  it("24 hours has no gap on either day", () => {
    const m = model({ open: ALWAYS });
    for (const instant of [
      "2027-04-03T15:30:00Z",
      "2027-04-03T16:30:00Z",
      "2027-10-02T16:00:00Z",
    ]) {
      expect(stateAt(m, at(instant), openOn)).toEqual({ now: true, changesAt: null, always: true });
    }
  });
});

describe("inside the opening hours, on an ordinary day", () => {
  const OPEN: Weekly = [{ days: ["mon", "tue"], from: "08:00", to: "18:00" }];
  const long: Weekly = [{ days: ["mon"], from: "06:00", to: "22:00" }];
  const creche = (own: Weekly): ThingHours => ({ as: "own", key: "r:1", own });

  it("staffed and a room's own hours stop where the place shuts", () => {
    const m = model({ open: OPEN, staffed: long });
    const inside = [{ from: "08:00", to: "18:00" }];
    expect(spansOf(staffedOn(m, "2027-03-22"), ZONE)).toEqual(inside);
    expect(spansOf(thingOn(m, creche(long), "2027-03-22"), ZONE)).toEqual(inside);
    expect(spansOf(thingOn(m, { as: "staffed", key: "r:2" }, "2027-03-22"), ZONE)).toEqual(inside);
    // 7:00 pm on Monday: shut, and next open on the Monday after.
    const evening = at("2027-03-22T08:00:00.000Z");
    expect(stateAt(m, evening, staffedOn)).toMatchObject({
      now: false,
      changesAt: "2027-03-28T21:00:00.000Z",
    });
    // Never open, so never staffed.
    expect(staffedOn(model({ open: [], staffed: long }), "2027-03-22")).toEqual([]);
  });

  it("nobody has said when it is open: they are as set", () => {
    const m = model({ staffed: long });
    expect(spansOf(staffedOn(m, "2027-03-22"), ZONE)).toEqual([{ from: "06:00", to: "22:00" }]);
    expect(thingOn(m, creche(long), "2027-03-22")).toHaveLength(1);
  });

  it("a stretch over midnight is held by both days' opening, and ends where a closed day begins", () => {
    const night: Weekly = [{ days: ["thu"], from: "22:00", to: "06:00" }];
    const m = model({ open: ALWAYS, staffed: night });
    expect(spansOf(staffedOn(m, "2027-03-25"), ZONE)).toEqual([{ from: "22:00", to: "06:00" }]);
    const shut = { ...m, days: new Map([["2027-03-26", rule({ open: closed as never })]]) };
    expect(spansOf(staffedOn(shut, "2027-03-25"), ZONE)).toEqual([{ from: "22:00", to: "00:00" }]);
    // Open Thursday 10:00 pm to 6:00 am: a room's Friday 4:00 to 9:00 am runs until 6:00.
    const early = model({ open: night });
    const room = creche([{ days: ["fri"], from: "04:00", to: "09:00" }]);
    expect(spansOf(thingOn(early, room, "2027-03-26"), ZONE)).toEqual([
      { from: "04:00", to: "06:00" },
    ]);
  });
});

describe("special days", () => {
  it("24 hours until a closed day months ahead, and open again after it", () => {
    const m = model({
      open: ALWAYS,
      days: new Map([["2027-03-26", rule({ open: closed as never, staffed: closed as never })]]),
    });
    expect(stateAt(m, at("2027-01-25T11:00:00+11:00"), openOn)).toEqual({
      now: true,
      changesAt: "2027-03-25T13:00:00.000Z",
      always: true,
    });
    expect(stateAt(m, at("2027-03-26T11:00:00+11:00"), openOn)).toMatchObject({
      now: false,
      changesAt: "2027-03-26T13:00:00.000Z",
    });
  });

  it("closed for ten days: the next change is the first opening after them", () => {
    const days = new Map<string, DayRule>();
    for (let d = 20; d <= 29; d++) days.set(`2027-01-${d}`, rule({ open: closed as never }));
    const m = model({ open: [{ days: ["thu"], from: "09:00", to: "10:00" }], days });
    // 29 January is a Friday: the next Thursday is 4 February.
    expect(stateAt(m, at("2027-01-20T09:00:00+11:00"), openOn)).toMatchObject({
      now: false,
      changesAt: "2027-02-03T22:00:00.000Z",
    });
  });

  it("open 10 to 4 holds staffed and a room's own hours inside it", () => {
    const m = model({
      open: ALWAYS,
      staffed: SPLIT,
      days: new Map([
        ["2027-03-26", rule({ open: { as: "hours", hours: [{ from: "10:00", to: "16:00" }] } })],
      ]),
    });
    expect(spansOf(staffedOn(m, "2027-03-26"), ZONE)).toEqual([
      { from: "10:00", to: "12:00" },
      { from: "15:30", to: "16:00" },
    ]);
    const creche: ThingHours = {
      as: "own",
      key: "r:1",
      own: [{ days: ["fri"], from: "08:45", to: "13:00" }],
    };
    expect(spansOf(thingOn(m, creche, "2027-03-26"), ZONE)).toEqual([
      { from: "10:00", to: "13:00" },
    ]);
  });

  it("nobody on: a staffed room and one with its own hours are shut, unless the day says not", () => {
    const own: ThingHours = {
      as: "own",
      key: "r:1",
      own: [{ days: ["fri"], from: "09:00", to: "13:00" }],
    };
    const boxing: ThingHours = { as: "staffed", key: "r:2" };
    const weights: ThingHours = { as: "business", key: "r:3" };
    const day = (things: DayRule["things"]) =>
      model({
        open: ALWAYS,
        staffed: SPLIT,
        days: new Map([["2027-03-26", rule({ staffed: closed as never, things })]]),
      });
    const m = day(new Map());
    expect(thingOn(m, boxing, "2027-03-26")).toEqual([]);
    expect(thingOn(m, own, "2027-03-26")).toEqual([]);
    expect(thingOn(m, weights, "2027-03-26")).toHaveLength(1);
    const kept = day(
      new Map([
        ["r:1", "usual"],
        ["r:3", "closed"],
      ]),
    );
    expect(thingOn(kept, own, "2027-03-26")).toHaveLength(1);
    expect(thingOn(kept, weights, "2027-03-26")).toEqual([]);
  });
});

describe("public holidays", () => {
  it("lists a state's own days, in order, and no other state's", () => {
    const nsw = holidaysOf("AU-NSW", "2027-01-01", "2027-12-31");
    expect(nsw.map((h) => h.date)).toEqual([...nsw.map((h) => h.date)].sort());
    expect(nsw).toContainEqual({ date: "2027-03-26", name: "Good Friday" });
    expect(nsw.some((h) => h.name === "Melbourne Cup Day")).toBe(false);
    expect(holidaysOf("AU-VIC", "2027-11-01", "2027-11-30")).toEqual([
      { date: "2027-11-02", name: "Melbourne Cup Day" },
    ]);
  });
  it("lists this Christmas as Fair Work's 2026 page does", () => {
    const dates = (region: string) =>
      holidaysOf(region, "2026-12-24", "2026-12-31").map((h) => h.date.slice(-2));
    for (const id of ["AU-ACT", "AU-NSW", "AU-VIC", "AU-WA"]) {
      expect(dates(id)).toEqual(["25", "26", "28"]);
    }
    expect(dates("AU-TAS")).toEqual(["25", "28"]);
    expect(dates("AU-QLD")).toEqual(["24", "25", "26", "28"]);
    expect(dates("AU-NT")).toEqual(["24", "25", "26", "28", "31"]);
    expect(dates("AU-SA")).toEqual(["24", "25", "26", "28", "31"]);
  });
  it("every region has a list, one name a date, none past the date it is known to", () => {
    for (const region of HOLIDAY_REGIONS) {
      const all = holidaysOf(region.id, "2026-01-01", "2030-01-01");
      expect(all.length).toBeGreaterThan(8);
      expect(new Set(all.map((h) => h.date)).size).toBe(all.length);
      expect(all.every((h) => h.date <= region.until)).toBe(true);
    }
  });
  it("starts with the region that is certain", () => {
    expect(guessRegion("NZ", null)).toBe("NZ");
    expect(guessRegion("AU", "4 Kestrel Lane\nFitzroy VIC 3065")).toBe("AU-VIC");
    expect(guessRegion("AU", "4 Kestrel Lane, Newtown NSW 2042, Australia")).toBe("AU-NSW");
    expect(guessRegion("AU", "4 Kestrel Lane")).toBeNull();
    expect(guessRegion("GB", null)).toBeNull();
    expect(guessRegion("US", null)).toBeNull();
  });
});

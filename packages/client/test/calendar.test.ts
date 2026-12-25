// The headless calendar (stage 142): the month's arithmetic, the list, the words, and what a phone
// with no signal shows.
import { describe, expect, it } from "vitest";
import {
  type CalendarAnswer,
  type CalendarEntry,
  type CalendarStorage,
  calendarDays,
  calendarLinkOpen,
  calendarLinkUrl,
  calendarRange,
  childrenKey,
  daySaid,
  entryDetail,
  entryEventTitle,
  entryFile,
  entryState,
  entryTitle,
  entryWhen,
  forgetCalendar,
  keptWords,
  monthAfter,
  monthMarks,
  monthTitle,
  monthWeeks,
  nothingOn,
  readCalendar,
} from "../src/calendar.ts";
import { ApiError, NetworkError } from "../src/errors.ts";

const ZONE = "Australia/Melbourne";
const TODAY = "2027-02-02";
const FEB = "2027-02-01";

/** An hour from a moment, theirs, booked, unless told otherwise. */
const entry = (startsAt: string, over: Partial<CalendarEntry> = {}): CalendarEntry => ({
  kind: "bookings.booking",
  label: "Booking",
  id: `b-${startsAt}`,
  title: "Barbell Basics",
  startsAt,
  endsAt: new Date(new Date(startsAt).getTime() + 3_600_000).toISOString(),
  timeZone: ZONE,
  place: "Main floor",
  who: "Jonah Reyes",
  person: { id: "per_me", self: true, name: null },
  state: "booked",
  section: "bookings.mine",
  ...over,
});
const LEO = { id: "per_leo", self: false, name: "Leo" };

describe("the month", () => {
  it("starts on Monday, with the other months' days left empty", () => {
    // February 2027 is exactly four weeks from a Monday; August 2027 starts on a Sunday.
    expect(monthWeeks(FEB)).toHaveLength(4);
    expect(monthWeeks(FEB)[0]?.[0]).toBe("2027-02-01");
    const august = monthWeeks("2027-08-01");
    expect(august).toHaveLength(6);
    expect(august[0]).toEqual([null, null, null, null, null, null, "2027-08-01"]);
    expect(august[5]?.slice(0, 3)).toEqual(["2027-08-30", "2027-08-31", null]);
  });

  it("steps over the year, and names another year's month with its year", () => {
    expect(monthAfter(FEB, -2)).toBe("2026-12-01");
    expect(monthTitle(FEB, TODAY)).toBe("February");
    expect(monthTitle("2026-12-01", TODAY)).toBe("December 2026");
  });

  it("asks for no more days than the host answers, and past this month's end", () => {
    expect(calendarRange(FEB, TODAY)).toEqual({ from: "2027-02-01", until: "2027-04-03" });
    expect(calendarRange("2027-01-01", TODAY)).toEqual({ from: "2027-01-01", until: "2027-01-31" });
  });

  it("puts a dot for theirs and one for a child's, in the entry's own zone, and none for what is off", () => {
    const marks = monthMarks(
      [
        // 8 pm UTC on the 3rd is 7 am on the 4th in Melbourne.
        entry("2027-02-03T20:00:00.000Z"),
        entry("2027-02-03T22:00:00.000Z", { person: LEO }),
        entry("2027-02-12T22:00:00.000Z", { person: LEO }),
        entry("2027-02-14T22:00:00.000Z", { state: "called_off" }),
      ],
      FEB,
    );
    expect([...marks]).toEqual([
      ["2027-02-04", { mine: true, child: true, count: 2 }],
      ["2027-02-13", { mine: false, child: true, count: 1 }],
    ]);
    expect(daySaid("2027-02-04", TODAY, marks.get("2027-02-04"))).toBe(
      "Thursday 4 February, 2 bookings, for you and a child",
    );
    expect(daySaid(TODAY, TODAY, undefined)).toBe("Tuesday 2 February, today");
  });

  it("marks every day of a camp that runs over days", () => {
    const camp = entry("2027-02-04T22:00:00.000Z", { endsAt: "2027-02-07T05:00:00.000Z" });
    expect([...monthMarks([camp], FEB).keys()]).toEqual(["2027-02-05", "2027-02-06", "2027-02-07"]);
    expect(entryDetail(camp)).toBe("Until Sun 7 Feb · Main floor");
    expect(entryWhen(camp, TODAY)).toBe("Fri 5 Feb, 9:00 am to Sun 7 Feb, 4:00 pm");
    expect(calendarDays([camp], { month: FEB, today: TODAY, day: "2027-02-06" })[0]?.title).toBe(
      "Sat 6 Feb",
    );
  });
});

describe("the list", () => {
  const past = entry("2027-01-31T19:00:00.000Z", { id: "past", state: "came" });
  const today = entry("2027-02-02T07:00:00.000Z", { id: "today" });
  const leo = entry("2027-02-05T22:00:00.000Z", { id: "leo", person: LEO });
  const march = entry("2027-03-03T19:00:00.000Z", { id: "march" });
  const all = [past, today, leo, march];

  it("is by day from today on, past this month's end", () => {
    const days = calendarDays(all, { month: FEB, today: TODAY });
    expect(days.map((d) => [d.title, d.entries.map((e) => e.id)])).toEqual([
      ["Today, Tue 2 Feb", ["today"]],
      ["Sat 6 Feb", ["leo"]],
      ["Thu 4 Mar", ["march"]],
    ]);
    expect(entryTitle(today)).toBe("6:00 pm · Barbell Basics");
    expect(entryDetail(today)).toBe("60 min · Main floor");
  });

  it("is one day when a day is pressed, a past one too", () => {
    expect(calendarDays(all, { month: FEB, today: TODAY, day: "2027-02-01" })).toMatchObject([
      { title: "Mon 1 Feb", entries: [{ id: "past" }] },
    ]);
    expect(calendarDays(all, { month: FEB, today: TODAY, day: "2027-02-04" })).toEqual([]);
    expect(nothingOn({ month: FEB, today: TODAY, day: "2027-02-04" })).toBe("Nothing on Thu 4 Feb");
    expect(nothingOn({ month: FEB, today: TODAY })).toBe("Nothing booked");
    expect(nothingOn({ month: "2027-01-01", today: TODAY })).toBe("Nothing in January");
  });

  it("says how each stands, and nothing of one that is simply booked", () => {
    const words = (["booked", "waiting", "to_pay", "came", "missed", "cancelled"] as const).map(
      (state) => entryState({ state }),
    );
    expect(words).toEqual([null, "On the waitlist", "Not paid yet", "Came", "Missed", "Cancelled"]);
    expect(entryState({ state: "called_off" })).toMatch(/^Cancelled by the /);
  });

  it("names the children under the month", () => {
    expect(childrenKey([])).toBeNull();
    expect(
      childrenKey([
        { id: "1", name: "Leo" },
        { id: "2", name: "Ava" },
      ]),
    ).toBe("Leo and Ava");
  });

  it("reads the right local time on the night the clocks change", () => {
    // Melbourne's clocks go back at 3 am on Sunday 4 April 2027.
    const before = entry("2027-04-03T19:00:00.000Z");
    const night = entry("2027-04-03T15:30:00.000Z", { endsAt: "2027-04-03T17:30:00.000Z" });
    expect(entryTitle(before)).toBe("5:00 am · Barbell Basics");
    expect(entryWhen(night, "2027-04-01")).toBe("Sun 4 Apr, 2:30 to 3:30 am");
    expect(entryDetail(night)).toBe("2 h · Main floor");
  });
});

describe("into a calendar app", () => {
  it("writes one event with the entry's own id, and the child's name first", () => {
    const file = entryFile(
      entry("2027-02-05T22:00:00.000Z", { id: "leo", person: LEO }),
      "2027-02-02T00:00:00.000Z",
    );
    expect(file).toContain("UID:bookings.booking.leo@composable-os\r\n");
    expect(file).toContain("DTSTART:20270205T220000Z\r\n");
    expect(file).toContain("SUMMARY:Leo: Barbell Basics\r\n");
    expect(file).toContain("LOCATION:Main floor\r\n");
  });

  it("names the child, and leaves the customer's own as it is", () => {
    expect(entryEventTitle(entry("2027-02-05T22:00:00.000Z", { person: LEO }))).toBe(
      "Leo: Barbell Basics",
    );
    expect(entryEventTitle(entry("2027-02-05T22:00:00.000Z"))).toBe("Barbell Basics");
  });

  it("makes the link's address on the host, as a calendar app opens it", () => {
    const url = calendarLinkUrl("/api/v1/me/feed/abc.ics", "https://host.example/");
    expect(url).toBe("https://host.example/api/v1/me/feed/abc.ics");
    expect(calendarLinkOpen(url)).toBe("webcal://host.example/api/v1/me/feed/abc.ics");
  });
});

describe("with no signal", () => {
  const range = { from: "2027-02-01", until: "2027-04-03" };
  const answer: CalendarAnswer = {
    entries: [entry("2027-02-02T07:00:00.000Z")],
    more: false,
    children: [],
    timeZone: ZONE,
  };
  const box = () => {
    const kept = new Map<string, string>();
    const storage: CalendarStorage = {
      getItem: (key) => kept.get(key) ?? null,
      setItem: (key, value) => void kept.set(key, value),
      removeItem: (key) => void kept.delete(key),
    };
    return { kept, storage };
  };
  const offline = () => Promise.reject(new NetworkError("offline"));

  it("shows the last list, with when it was read", async () => {
    const keep = { storage: box().storage, key: "calendar:priya" };
    expect((await readCalendar(range, async () => answer, keep)).keptAt).toBeNull();
    const read = await readCalendar(range, offline, keep);
    expect(read.entries).toEqual(answer.entries);
    expect(read.keptAt).not.toBeNull();
    expect(keptWords("2027-02-01T22:12:00.000Z", new Date("2027-02-01T22:40:00.000Z"))).toMatch(
      /^No signal\. This is from \d+:12 [ap]m\.$/,
    );
  });

  it("never answers a refusal, another month or another person from what was kept", async () => {
    const { kept, storage } = box();
    const keep = { storage, key: "calendar:priya" };
    await readCalendar(range, async () => answer, keep);
    const refused = () => Promise.reject(new ApiError("unauthorized", "Sign in", 401));
    await expect(readCalendar(range, refused, keep)).rejects.toThrow("Sign in");
    const march = { from: "2027-03-01", until: "2027-03-31" };
    await expect(readCalendar(march, offline, keep)).rejects.toThrow("offline");
    await expect(readCalendar(range, offline, { storage, key: "calendar:sam" })).rejects.toThrow();
    await expect(readCalendar(range, offline)).rejects.toThrow("offline");
    await forgetCalendar(keep);
    expect(kept.size).toBe(0);
  });

  it("still answers when the device cannot keep it", async () => {
    const { storage } = box();
    const full = { ...storage, setItem: () => Promise.reject(new Error("full")) };
    const read = await readCalendar(range, async () => answer, { storage: full, key: "k" });
    expect(read.entries).toHaveLength(1);
  });
});

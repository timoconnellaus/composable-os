// How money, clock times, dates and durations read (issue #577): the two formats the owner
// decided, and the cases each helper has to get right wherever it runs.
import { describe, expect, it } from "vitest";
import {
  addDays,
  clockIn,
  currencyDigits,
  dateIn,
  END_OF_DAY,
  eachWords,
  everyWords,
  formatClock,
  formatClockValue,
  formatDay,
  formatDayTime,
  formatMajor,
  formatMinor,
  formatMinuteOfDay,
  formatMinutes,
  formatMonth,
  formatRate,
  formatZone,
  missingWords,
  momentAt,
  plural,
  priceWords,
  sameWallClock,
  weekOf,
  weeksWorth,
} from "../src/display.ts";

describe("a price paid again and again", () => {
  const every = (interval: "week" | "month" | "year", count = 1) => ({ interval, count });

  it("says how often in the words a person uses", () => {
    expect(everyWords(every("week"))).toBe("a week");
    expect(everyWords(every("week", 2))).toBe("every 2 weeks");
    expect(everyWords(every("month", 3))).toBe("every 3 months");
    expect(everyWords(null)).toBe("once");
    expect(eachWords(every("month"))).toBe("each month");
    expect(eachWords(every("week", 2))).toBe("every 2 weeks");
  });

  it("drops the cents of a whole price and keeps them where there are some", () => {
    expect(formatRate(64, "AUD")).toBe("$64");
    expect(formatRate(64.5, "AUD")).toBe("$64.50");
    expect(formatRate(1200, "JPY")).toBe("¥1,200");
    expect(priceWords(64, "AUD", every("week", 2))).toBe("$64 every 2 weeks");
    expect(priceWords(420, "AUD", null)).toBe("$420 once");
  });

  it("works out a week's worth, to the cent", () => {
    expect(weeksWorth(64, every("week", 2), "AUD")).toBe(32);
    expect(weeksWorth(89, every("month"), "AUD")).toBe(20.47);
    expect(weeksWorth(1040, every("year"), "AUD")).toBe(19.93);
    expect(weeksWorth(0, every("month"), "AUD")).toBe(0);
  });
});

describe("money", () => {
  it("is $99.00: the symbol, the currency's own decimals, and no code", () => {
    expect(formatMinor(9900, "AUD")).toBe("$99.00");
    expect(formatMajor(99, "AUD")).toBe("$99.00");
    expect(formatMinor(123450, "AUD")).toBe("$1,234.50");
    // A US dollar is not written "US$" or "USD" for a business that takes only it.
    expect(formatMinor(9900, "USD")).toBe("$99.00");
    expect(formatMinor(9900, "AUD", { among: ["AUD"] })).toBe("$99.00");
    expect(formatMinor(9900, "AUD", { among: [null, undefined, "AUD"] })).toBe("$99.00");
  });

  it("adds the code only for a business that takes more than one currency", () => {
    const takes = ["AUD", "USD"];
    expect(formatMinor(9900, "AUD", { among: takes })).toBe("$99.00 AUD");
    expect(formatMinor(9900, "USD", { among: takes })).toBe("$99.00 USD");
    expect(formatMajor(99, "USD", { among: ["AUD"] })).toBe("$99.00 USD");
    // An amount never in the business's currency says so without the list.
    expect(formatMajor(0.5, "USD", { code: true })).toBe("$0.50 USD");
    // A currency written with its code already does not say it twice.
    expect(formatMajor(99, "CHF", { among: takes })).toBe("CHF 99.00");
  });

  it("uses the currency's own minor unit", () => {
    expect(currencyDigits("AUD")).toBe(2);
    expect(currencyDigits("JPY")).toBe(0);
    expect(formatMinor(500, "JPY")).toBe("¥500");
    expect(formatMajor(500, "JPY")).toBe("¥500");
  });

  it("rounds a total and shows a cost under a cent when asked", () => {
    expect(formatMajor(1234.5, "AUD", { digits: 0 })).toBe("$1,235");
    expect(formatMajor(0.0042, "USD", { digits: { min: 2, max: 4 } })).toBe("$0.0042");
    expect(formatMajor(3, "USD", { digits: { min: 2, max: 4 } })).toBe("$3.00");
  });

  it("is empty for no amount, a bare number for no currency, and readable for an unknown one", () => {
    expect(formatMinor(null, "AUD")).toBe("");
    expect(formatMajor(undefined, "AUD")).toBe("");
    expect(formatMajor(25, null)).toBe("25.00");
    expect(formatMinor(500, "not a currency")).toBe("5.00 not a currency");
  });

  it("is the same in any locale a caller names: only the grouping is the locale's", () => {
    expect(formatMinor(9900, "AUD", { locale: "en-US" })).toBe("$99.00");
    expect(formatMinor(9900, "AUD", { locale: "en-GB" })).toBe("$99.00");
  });
});

describe("clock times", () => {
  it("names a zone as people there say it, whatever the season", () => {
    expect(formatZone("2026-01-05T00:00:00Z", "Australia/Sydney")).toBe("AEDT");
    expect(formatZone("2026-07-05T00:00:00Z", "Australia/Sydney")).toBe("AEST");
    expect(formatZone("2026-01-05T00:00:00Z", "Nowhere/Else")).toBe("Nowhere/Else");
  });

  // 19:00 UTC on 2 March 2026 is 6:00 am on 3 March in Sydney (UTC+11 in summer).
  const six = "2026-03-02T19:00:00Z";

  it("is 6:00 am: twelve hours, no leading zero, lower case", () => {
    expect(formatClock(six, "Australia/Sydney")).toBe("6:00 am");
    expect(formatClock("2026-03-03T07:30:00Z", "Australia/Sydney")).toBe("6:30 pm");
    expect(formatClock("2026-03-03T00:05:00Z", "Australia/Sydney")).toBe("11:05 am");
  });

  it("says midnight and noon as 12:00 am and 12:00 pm", () => {
    expect(formatClock("2026-03-02T13:00:00Z", "Australia/Sydney")).toBe("12:00 am");
    expect(formatClock("2026-03-03T01:00:00Z", "Australia/Sydney")).toBe("12:00 pm");
    expect(formatClock("2026-03-03T00:00:00Z", "UTC")).toBe("12:00 am");
    expect(formatClock("2026-03-03T12:00:00Z", "UTC")).toBe("12:00 pm");
    expect(formatMinuteOfDay(0)).toBe("12:00 am");
    expect(formatMinuteOfDay(720)).toBe("12:00 pm");
    expect(formatClockValue("00:00")).toBe("12:00 am");
    expect(formatClockValue("12:00")).toBe("12:00 pm");
  });

  it("reads a moment in the zone it is given, not the device's or Sydney's", () => {
    expect(formatClock(six, "Asia/Bangkok")).toBe("2:00 am");
    expect(formatClock(six, "America/New_York")).toBe("2:00 pm");
    // A zone a half hour off the hour.
    expect(formatClock(six, "Asia/Kolkata")).toBe("12:30 am");
    expect(dateIn(six, "Australia/Sydney")).toBe("2026-03-03");
    expect(dateIn(six, "America/New_York")).toBe("2026-03-02");
    expect(formatDayTime(six, { zone: "America/New_York" })).toBe("2 Mar 2026, 2:00 pm");
    expect(formatDayTime(six, { zone: "Australia/Sydney" })).toBe("3 Mar 2026, 6:00 am");
  });

  it("words minutes after midnight and a form's clock value the same way", () => {
    expect(formatMinuteOfDay(360)).toBe("6:00 am");
    expect(formatMinuteOfDay(758)).toBe("12:38 pm");
    expect(formatMinuteOfDay(1440, { end: true })).toBe(END_OF_DAY);
    expect(formatMinuteOfDay(1440)).toBe("12:00 am");
    expect(formatMinuteOfDay(2000)).toBe("2000");
    expect(formatClockValue("06:00")).toBe("6:00 am");
    expect(formatClockValue("17:30:00")).toBe("5:30 pm");
    expect(formatClockValue("soon")).toBe("soon");
  });

  it("is empty for no moment or one that does not parse", () => {
    expect(formatClock(null)).toBe("");
    expect(formatClock("not a time", "UTC")).toBe("");
    expect(formatDayTime("", { zone: "UTC" })).toBe("");
  });

  it("knows when two zones show the same wall clock", () => {
    expect(sameWallClock(six, "Australia/Sydney", "Australia/Melbourne")).toBe(true);
    expect(sameWallClock(six, "Australia/Sydney", "Asia/Bangkok")).toBe(false);
  });
});

describe("dates", () => {
  it("is 3 Dec 2026, with the weekday, the long month or no year when asked", () => {
    expect(formatDay("2026-12-03")).toBe("3 Dec 2026");
    expect(formatDay("2026-12-03", { weekday: "short", year: false })).toBe("Thu 3 Dec");
    expect(formatDay("2026-12-03", { weekday: "long", date: false })).toBe("Thursday");
    // A day in a week already named: no month.
    expect(formatDay("2026-12-08", { weekday: "short", month: false, year: false })).toBe("Tue 8");
    expect(formatDay("2026-12-03", { weekday: "long", month: "long", year: false })).toBe(
      "Thursday 3 December",
    );
    expect(formatDay("2026-12-03", { month: "long" })).toBe("3 December 2026");
    expect(formatMonth("2026-12-03")).toBe("December 2026");
    // Months an engine's own short names disagree on.
    expect(formatDay("2026-06-02", { weekday: "short", year: false })).toBe("Tue 2 Jun");
    expect(formatDay("2026-09-02")).toBe("2 Sep 2026");
    // Another language's names are its own; the order stays.
    expect(formatDay("2026-12-03", { locale: "fr", month: "long" })).toBe("3 décembre 2026");
  });

  it("never shifts a calendar date by a zone, and reads a moment's day in its zone", () => {
    expect(formatDay("2026-12-03", { zone: "Pacific/Kiritimati" })).toBe("3 Dec 2026");
    expect(formatDay("2026-12-03", { zone: "America/Los_Angeles" })).toBe("3 Dec 2026");
    // 20:00 UTC on the 3rd is already the 4th in Sydney.
    expect(formatDay("2026-12-03T20:00:00Z", { zone: "Australia/Sydney" })).toBe("4 Dec 2026");
    expect(formatDay("2026-12-03T20:00:00Z", { zone: "America/New_York" })).toBe("3 Dec 2026");
  });

  it("is empty for none or for what is not a date", () => {
    expect(formatDay(null)).toBe("");
    expect(formatDay("")).toBe("");
    expect(formatDay("soon")).toBe("");
  });

  it("adds days and finds the week on calendar dates alone", () => {
    expect(addDays("2026-02-27", 2)).toBe("2026-03-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(weekOf("2026-12-03")).toBe("2026-11-30");
    expect(weekOf("2026-11-30")).toBe("2026-11-30");
  });
});

describe("a picker's clock in a zone (COS-60)", () => {
  it("reads a moment's date and clock in the zone named", () => {
    expect(clockIn("2027-03-01T00:00:00.000Z", "Asia/Tokyo")).toEqual({
      date: "2027-03-01",
      hour: 9,
      minute: 0,
    });
    expect(clockIn(null, "Asia/Tokyo")).toBeNull();
  });

  it("returns the moment a zone's clock names, east and west of UTC", () => {
    expect(momentAt("2027-03-01", 9, 0, "Asia/Tokyo")).toBe("2027-03-01T00:00:00.000Z");
    expect(momentAt("2027-03-01", 9, 0, "Australia/Sydney")).toBe("2027-02-28T22:00:00.000Z");
    expect(momentAt("2027-07-01", 9, 0, "Australia/Sydney")).toBe("2027-06-30T23:00:00.000Z");
    expect(momentAt("2027-01-15", 9, 30, "America/New_York")).toBe("2027-01-15T14:30:00.000Z");
    expect(momentAt("nope", 9, 0, "UTC")).toBe("");
  });

  it("moves a time skipped by a change of clocks forward, and takes the first of a repeat", () => {
    // Sydney skips 2:00 to 3:00 on 3 Oct 2027, and repeats 2:00 to 3:00 on 4 Apr 2027.
    expect(momentAt("2027-10-03", 2, 30, "Australia/Sydney")).toBe("2027-10-02T16:30:00.000Z");
    expect(momentAt("2027-04-04", 2, 30, "Australia/Sydney")).toBe("2027-04-03T15:30:00.000Z");
  });
});

describe("durations", () => {
  it("is minutes under an hour, then hours and minutes", () => {
    expect(formatMinutes(12)).toBe("12 min");
    expect(formatMinutes(60)).toBe("1 h");
    expect(formatMinutes(90)).toBe("1 h 30 min");
    expect(formatMinutes(0)).toBe("");
    expect(formatMinutes(null)).toBe("");
  });
});

describe("counts", () => {
  it("say the noun for one and for many", () => {
    expect(plural(1, "record")).toBe("1 record");
    expect(plural(2, "record")).toBe("2 records");
    expect(plural(0, "setting")).toBe("0 settings");
    expect(plural(3, "row stays", "rows stay")).toBe("3 rows stay");
  });
});

describe("a missed field's words", () => {
  it("are made from the label, in plain words for what to do", () => {
    expect(missingWords("Mobile number")).toBe("Add a mobile number");
    expect(missingWords("First name")).toBe("Add a first name");
    expect(missingWords("Email")).toBe("Add an email");
    expect(missingWords("Address")).toBe("Add an address");
    expect(missingWords("Hourly rate")).toBe("Add an hourly rate");
    expect(missingWords("Unit")).toBe("Add a unit");
    expect(missingWords("Class", "choose")).toBe("Choose a class");
    expect(missingWords("Status", "choose")).toBe("Choose a status");
    expect(missingWords("Owner", "choose")).toBe("Choose an owner");
  });

  it("keep an acronym's capitals, and give more than one thing no article", () => {
    expect(missingWords("ABN")).toBe("Add an ABN");
    expect(missingWords("URL")).toBe("Add a URL");
    expect(missingWords("Notes")).toBe("Add notes");
    expect(missingWords("Days and times", "choose")).toBe("Choose days and times");
  });

  it("answer a question or a long label, and never come out empty", () => {
    expect(missingWords("What brings you in?")).toBe("Answer this question");
    expect(missingWords("The best time of day to call you")).toBe("Answer this question");
    expect(missingWords("Title *")).toBe("Add a title");
    expect(missingWords("  ")).toBe("Fill this in");
    expect(missingWords("", "choose")).toBe("Choose one");
  });
});

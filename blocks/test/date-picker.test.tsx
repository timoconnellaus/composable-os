// COS-60: native-base's date and time picker, worked out without a screen. One part, four modes
// (examples 5 to 7): what each mode's wheels offer, the value it returns and the words it shows. A
// time is the business's: picked and shown in the zone the part is given, never the phone's.
import { describe, expect, it } from "vitest";
import {
  pickerChange,
  pickerStart,
  pickerValue,
  pickerWheels,
  pickerWords,
} from "../native-base/date-picker.tsx";

const NOW = new Date("2027-03-01T03:17:00.000Z");
const wheel = (wheels: ReturnType<typeof pickerWheels>, key: string) => {
  const found = wheels.find((w) => w.key === key);
  if (!found) throw new Error(`no ${key} wheel`);
  return found;
};

describe("day-month: a birthday, no year", () => {
  it("shows a saved day and month as words, and none as Not set", () => {
    expect(pickerWords("day-month", { day: 14, month: 3 })).toBe("14 March");
    expect(pickerWords("day-month", { day: 2, month: 7 })).toBe("2 July");
    expect(pickerWords("day-month", null)).toBe("Not set");
  });

  it("has a day wheel and a month wheel of month names, set to the value", () => {
    const parts = pickerStart("day-month", { day: 14, month: 3 }, { now: NOW });
    const wheels = pickerWheels("day-month", parts);
    expect(wheels.map((w) => w.label)).toEqual(["Day", "Month"]);
    expect(wheel(wheels, "month").options.map((o) => o.label)).toContain("March");
    expect(wheel(wheels, "month").options).toHaveLength(12);
    expect(wheel(wheels, "day").selected).toBe(14);
    expect(wheel(wheels, "month").selected).toBe(3);
  });

  it("starts at today when there is none", () => {
    const parts = pickerStart("day-month", null, { now: NOW, zone: "UTC" });
    expect(pickerValue("day-month", parts)).toEqual({ day: 1, month: 3 });
  });

  it("offers no impossible day: February stops at 29, April at 30", () => {
    const start = pickerStart("day-month", { day: 31, month: 3 }, { now: NOW });
    const feb = pickerChange("day-month", start, "month", 2);
    expect(wheel(pickerWheels("day-month", feb), "day").options.at(-1)?.value).toBe(29);
    const april = pickerChange("day-month", start, "month", 4);
    expect(wheel(pickerWheels("day-month", april), "day").options.at(-1)?.value).toBe(30);
    // March 31 moved to April is April 30.
    expect(pickerValue("day-month", april)).toEqual({ day: 30, month: 4 });
  });

  it("returns the day and the month chosen", () => {
    let parts = pickerStart("day-month", { day: 14, month: 3 }, { now: NOW });
    parts = pickerChange("day-month", parts, "day", 2);
    parts = pickerChange("day-month", parts, "month", 7);
    expect(pickerValue("day-month", parts)).toEqual({ day: 2, month: 7 });
  });
});

describe("date: day, month and year", () => {
  it("has day, month and year wheels, and returns a calendar date", () => {
    const parts = pickerStart("date", "2027-02-14", { now: NOW });
    const wheels = pickerWheels("date", parts);
    expect(wheels.map((w) => w.label)).toEqual(["Day", "Month", "Year"]);
    expect(wheel(wheels, "year").selected).toBe(2027);
    expect(pickerValue("date", pickerChange("date", parts, "day", 28))).toBe("2027-02-28");
  });

  it("knows a leap year: February 2027 has 28 days, 2028 has 29", () => {
    const parts = pickerStart("date", "2027-02-14", { now: NOW });
    expect(wheel(pickerWheels("date", parts), "day").options.at(-1)?.value).toBe(28);
    const leap = pickerChange("date", parts, "year", 2028);
    expect(wheel(pickerWheels("date", leap), "day").options.at(-1)?.value).toBe(29);
    const back = pickerChange("date", pickerChange("date", leap, "day", 29), "year", 2027);
    expect(pickerValue("date", back)).toBe("2027-02-28");
  });

  it("shows the date as the display helpers do", () => {
    expect(pickerWords("date", "2027-02-28")).toBe("28 Feb 2027");
    expect(pickerWords("date", null)).toBe("Not set");
  });
});

describe("time: hours and minutes, in the business's zone", () => {
  const zone = "Asia/Tokyo"; // east of UTC (UTC+9), with no change of clocks

  it("has hour and minute wheels, the minutes every 5 unless told otherwise", () => {
    const parts = pickerStart("time", "2027-03-01T00:00:00.000Z", { zone, now: NOW });
    const wheels = pickerWheels("time", parts);
    expect(wheels.map((w) => w.label)).toEqual(["Hour", "Minute"]);
    expect(wheel(wheels, "minute").options.map((o) => o.value)).toEqual([
      0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55,
    ]);
    expect(wheel(wheels, "hour").options).toHaveLength(24);
    const quarters = pickerWheels("time", parts, { minuteStep: 15 });
    expect(wheel(quarters, "minute").options.map((o) => o.value)).toEqual([0, 15, 30, 45]);
  });

  it("returns that zone's 09:00 when 09:00 is picked, not the phone's", () => {
    let parts = pickerStart("time", "2027-03-01T05:00:00.000Z", { zone, now: NOW });
    expect(parts.hour).toBe(14); // 05:00 UTC is 14:00 in Tokyo
    parts = pickerChange("time", parts, "hour", 9);
    parts = pickerChange("time", parts, "minute", 0);
    expect(pickerValue("time", parts, zone)).toBe("2027-03-01T00:00:00.000Z");
    expect(pickerWords("time", "2027-03-01T00:00:00.000Z", zone)).toBe("9:00 am");
  });

  it("starts at now in the zone, on the minute step, when there is none", () => {
    const parts = pickerStart("time", null, { zone, now: NOW });
    // 03:17 UTC is 12:17 in Tokyo: 12:15 on a 5-minute step.
    expect(pickerValue("time", parts, zone)).toBe("2027-03-01T03:15:00.000Z");
  });

  it("keeps a summer time zone's own offset (Sydney, UTC+11 in March)", () => {
    let parts = pickerStart("time", "2027-03-01T00:00:00.000Z", { zone: "Australia/Sydney" });
    parts = pickerChange("time", pickerChange("time", parts, "hour", 9), "minute", 0);
    expect(pickerValue("time", parts, "Australia/Sydney")).toBe("2027-02-28T22:00:00.000Z");
  });
});

describe("datetime: both sets of wheels", () => {
  const zone = "Asia/Tokyo";

  it("has day, month, year, hour and minute wheels and returns the moment in the zone", () => {
    let parts = pickerStart("datetime", "2027-03-01T05:00:00.000Z", { zone, now: NOW });
    expect(pickerWheels("datetime", parts).map((w) => w.label)).toEqual([
      "Day",
      "Month",
      "Year",
      "Hour",
      "Minute",
    ]);
    parts = pickerChange("datetime", parts, "day", 2);
    parts = pickerChange("datetime", parts, "hour", 9);
    parts = pickerChange("datetime", parts, "minute", 30);
    expect(pickerValue("datetime", parts, zone)).toBe("2027-03-02T00:30:00.000Z");
  });

  it("shows the day and the time in the zone", () => {
    expect(pickerWords("datetime", "2027-03-02T00:30:00.000Z", zone)).toBe("2 Mar 2027, 9:30 am");
  });
});

describe("the block ships the parts, with no native module of their own (examples 6, 8)", () => {
  it("lists the picker and the empty state, and no picker package", async () => {
    const { readFile } = await import("node:fs/promises");
    const spec = JSON.parse(
      await readFile(new URL("../native-base/block.json", import.meta.url), "utf8"),
    ) as { files: string[]; packages: Record<string, string> };
    expect(spec.files).toEqual(expect.arrayContaining(["date-picker.tsx", "empty-state.tsx"]));
    // The typed client and display helpers are plain JavaScript; a picker module is not. The
    // icons draw with react-native-svg, which every Expo app can install (`npx expo install`).
    expect(Object.keys(spec.packages)).toEqual([
      "@composable-os/client",
      "lucide-react-native",
      "react-native-svg",
    ]);
  });
});

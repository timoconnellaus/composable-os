// The client's words for when a booking was made and until when cancelling is free (stage 96 step
// 8): from the host's bookedAt and cancelBy, in the class's zone.
import { formatClock } from "@composable-os/client";
import { describe, expect, it } from "vitest";
import {
  bookedAtLabel,
  cancelByLabel,
  cancelByOf,
  lengthAndCoach,
  placesOf,
  startsLabel,
  takenLabel,
  waitlistOpen,
} from "../client/index.ts";

describe("booking labels", () => {
  it("says when a booking was made, by its day near today", () => {
    expect(bookedAtLabel({ bookedAt: "2026-01-05T09:15:00.000Z", timeZone: "UTC" })).toBe(
      "Mon 5 Jan, 9:15 am",
    );
    const now = new Date().toISOString();
    expect(bookedAtLabel({ bookedAt: now, timeZone: "UTC" })).toBe(
      `Today, ${formatClock(now, "UTC")}`,
    );
    expect(bookedAtLabel({ bookedAt: null, timeZone: "UTC" })).toBe("");
  });

  it("says until when cancelling is free, late once the host gives no time, nothing unless booked", () => {
    const now = new Date().toISOString();
    expect(cancelByLabel({ state: "booked", cancelBy: now, timeZone: "UTC" })).toBe(
      `Until ${formatClock(now, "UTC")} today`,
    );
    expect(
      cancelByLabel({ state: "booked", cancelBy: "2026-01-08T02:00:00.000Z", timeZone: "UTC" }),
    ).toBe("Until Thu 8 Jan, 2:00 am");
    expect(cancelByLabel({ state: "booked", cancelBy: null, timeZone: "UTC" })).toBe(
      "Late cancellation now",
    );
    expect(cancelByLabel({ state: "waiting", cancelBy: null, timeZone: "UTC" })).toBe("");
  });
});

describe("how full a class is, for staff", () => {
  it("says places taken of its places, or how many booked when it has no limit", () => {
    expect(takenLabel({ booked: 7, places: 12 })).toBe("7 of 12");
    expect(takenLabel({ booked: 7, places: null })).toBe("7 booked");
  });

  it("says a class's stream before its length and coach, and nothing of one it is not in", () => {
    const klass = { startsAt: "2026-01-05T09:00:00.000Z", endsAt: "2026-01-05T10:00:00.000Z" };
    expect(lengthAndCoach(klass, "Tess Walker", "Mobility")).toBe("Mobility · 1 h · Tess Walker");
    expect(lengthAndCoach(klass, "Tess Walker", null)).toBe("1 h · Tess Walker");
    expect(lengthAndCoach(klass, null)).toBe("1 h");
  });
});

describe("when a class starts, in a sentence", () => {
  it("says today in lower case, and another day with its date", () => {
    const now = new Date().toISOString();
    expect(startsLabel({ startsAt: now, timeZone: "UTC" })).toBe(
      `today ${formatClock(now, "UTC")}`,
    );
    expect(startsLabel({ startsAt: "2026-01-08T06:00:00.000Z", timeZone: "UTC" })).toBe(
      "Thu 8 Jan, 6:00 am",
    );
    expect(startsLabel({ startsAt: null, timeZone: "UTC" })).toBe("");
  });
});

describe("a class's places left, beside their label", () => {
  it("says how many of how many, none of them, or the host's words without the numbers", () => {
    expect(placesOf({ status: "available", available: 5, places: 14 })).toBe("5 of 14");
    expect(placesOf({ status: "sold_out", available: 0, places: 14 })).toBe("None of 14");
    expect(placesOf({ status: "sold_out", available: 0 })).toBe("Full");
    expect(placesOf({ status: "available", available: 5 })).toBe("5 places left");
  });
});

describe("a class not booked yet", () => {
  const now = new Date("2026-01-08T05:00:00.000Z");

  it("says until when a cancel is free, that one is late once it has passed, or nothing", () => {
    const at = (cancelBy: string | null) =>
      cancelByOf({ cancelBy, timeZone: "UTC" }, undefined, now);
    expect(at("2026-01-10T02:00:00.000Z")).toBe("Until Sat 10 Jan, 2:00 am");
    expect(at("2026-01-08T04:30:00.000Z")).toBe("Late cancellation now");
    expect(at(null)).toBe("");
  });

  it("takes people on its waitlist until the waitlist closes", () => {
    const open = (closesAt: string | null) =>
      waitlistOpen({ waitlist: { waiting: 1, closesAt } }, now);
    expect(open("2026-01-08T06:00:00.000Z")).toBe(true);
    expect(open("2026-01-08T04:30:00.000Z")).toBe(false);
    expect(open(null)).toBe(true);
  });
});

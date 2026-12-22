// The client's words for when a booking was made and until when cancelling is free (stage 96 step
// 8): from the host's bookedAt and cancelBy, in the class's zone.
import { formatClock } from "@composable-os/client";
import { describe, expect, it } from "vitest";
import { bookedAtLabel, cancelByLabel, lengthAndCoach, takenLabel } from "../client/index.ts";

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
    expect(lengthAndCoach(klass, "Tess Walker", "Mobility")).toBe(
      "Mobility · 1 h · Tess Walker",
    );
    expect(lengthAndCoach(klass, "Tess Walker", null)).toBe("1 h · Tess Walker");
    expect(lengthAndCoach(klass, null)).toBe("1 h");
  });
});

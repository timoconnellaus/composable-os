// Weekly times a coach keeps (stage 174, ADR 2341), as rules by themselves: whether two overlap, and
// how the hourly run is shared out in steps. Booking a week for real is in
// apps/runner/test/bookings-one-to-one-people.test.ts.
import { createTestHost } from "@composable-os/sdk/testing";
import { describe, expect, it } from "vitest";
import bookings from "../index.ts";
import { type KeptTime, keptOverlap } from "../one-to-ones-weekly.ts";

/** Thursdays at 6:00 am for an hour, from 4 February 2027, with no end. */
const kept = (values: Partial<KeptTime> = {}): KeptTime => ({
  weekday: 4,
  minute: 360,
  minutes: 60,
  from: "2027-02-04",
  until: null,
  zone: "Australia/Sydney",
  before: 0,
  after: 0,
  ...values,
});
const overlap = (a: Partial<KeptTime>, b: Partial<KeptTime>) => {
  const [first, second] = [kept(a), kept(b)];
  // Whichever is asked about, the answer is one.
  expect(keptOverlap(second, first)).toBe(keptOverlap(first, second));
  return keptOverlap(first, second);
};

describe("two times one coach keeps every week", () => {
  it("overlap when one starts inside the other, and not when one follows the other", () => {
    expect(overlap({}, { minute: 390 })).toBe(true);
    expect(overlap({ minutes: 90 }, { minute: 420 })).toBe(true);
    expect(overlap({}, { minute: 420 })).toBe(false);
    expect(overlap({}, { weekday: 5 })).toBe(false);
  });

  it("count the minutes kept free around each", () => {
    expect(overlap({ after: 15 }, { minute: 420 })).toBe(true);
    expect(overlap({}, { minute: 420, before: 15 })).toBe(true);
    expect(overlap({ after: 15 }, { minute: 435 })).toBe(false);
  });

  it("overlap past midnight, into the next day and the next week", () => {
    expect(overlap({ minute: 1_410 }, { weekday: 5, minute: 0 })).toBe(true);
    expect(overlap({ weekday: 7, minute: 1_410 }, { weekday: 1, minute: 0 })).toBe(true);
  });

  it("do not overlap when one ends before the other starts, whatever the time", () => {
    expect(overlap({ until: "2027-03-04" }, { from: "2027-03-11" })).toBe(false);
    expect(overlap({ until: "2027-03-11" }, { from: "2027-03-11" })).toBe(true);
  });

  it("are compared as moments when they are kept in two time zones", () => {
    // 6:00 am in Sydney is 5:00 am in Brisbane in February.
    expect(overlap({}, { minute: 300, zone: "Australia/Brisbane" })).toBe(true);
    expect(overlap({}, { zone: "Australia/Brisbane" })).toBe(false);
  });
});

describe("weeklyTimesBooked", () => {
  it("takes them a few to a step, and one that fails stops none after it", async () => {
    const ids = Array.from({ length: 60 }, (_, i) => `wkt_${String(i).padStart(2, "0")}`);
    // Each ended long ago, so what the run does to one is end it.
    const host = createTestHost(bookings, {
      records: {
        "bookings.service": [
          { id: "svc_pt", title: "Personal training", length: 60 },
          { id: "svc_broken", title: "Stretch", length: 60 },
        ],
        "bookings.weeklytime": ids.map((id) => ({
          id,
          state: "active",
          person: "per_ann",
          service: "svc_pt",
          staffMember: "coach_a",
          weekday: 4,
          minute: 360,
          minutes: 60,
          from: "2020-01-02",
          until: "2020-02-06",
          timezone: "Australia/Sydney",
          // The one that can't be read.
          ...(id === "wkt_03" ? { service: "svc_broken" } : {}),
        })),
      } as never,
      operations: {
        "location.values.at": (input) => {
          if ((input.ids as string[]).includes("svc_broken")) throw new Error("Not today");
          return { items: [] };
        },
      },
    });
    const run = await host.runAutomation("weeklyTimesBooked");
    expect(run.error).toBeNull();
    expect(run.steps.map((s) => s.name)).toEqual(["find", "book1", "book2", "book3"]);
    expect(run.undeclared).toEqual([]);
    expect(run.value).toMatchObject({ failed: 1, left: 0 });
    const states = host.records.get("bookings.weeklytime");
    const still = ids.filter((id) => states?.get(id)?.state === "active");
    expect(still).toEqual(["wkt_03"]);
  });
});

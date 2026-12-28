// Weekly times a coach keeps (stage 174, ADR 2341), as rules by themselves: whether two overlap, and
// how the hourly run is shared out in steps. Booking a week for real is in
// apps/runner/test/bookings-one-to-one-people.test.ts.
import { createTestHost, ExtensionToolError } from "@composable-os/sdk/testing";
import { afterEach, describe, expect, it, vi } from "vitest";
import bookings from "../index.ts";
import { type KeptTime, keptOverlap } from "../one-to-ones-weekly.ts";

afterEach(() => vi.useRealTimers());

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

  it("gives every one its turn when each step stops after the first it looks at", async () => {
    const ids = Array.from({ length: 50 }, (_, i) => `wkt_${String(i).padStart(2, "0")}`);
    const looked = new Set<string>();
    vi.useFakeTimers({ toFake: ["Date"], now: Date.parse("2027-02-01T00:07:00.000Z") });
    const host = createTestHost(bookings, {
      records: {
        "bookings.service": [{ id: "svc_pt", title: "Personal training", length: 60 }],
        "bookings.weeklytime": ids.map((id) => ({
          id,
          state: "active",
          person: id,
          service: "svc_pt",
          staffMember: "coach_a",
          weekday: 4,
          minute: 360,
          minutes: 60,
          from: "2027-01-07",
          // Every week that is open is booked already.
          through: "2028-02-03",
          timezone: "Australia/Sydney",
        })),
      } as never,
      operations: {
        "location.values.at": () => {
          // Reading is slow: one takes longer than a step may start another after.
          vi.setSystemTime(Date.now() + 13_000);
          return { items: [] };
        },
        "extensionSettings.list": () => ({ items: [] }),
      },
    });
    for (let hour = 0; hour < 5; hour++) {
      vi.setSystemTime(Date.parse("2027-02-01T00:07:00.000Z") + hour * 3_600_000);
      const before = host.calls.length;
      const run = await host.runAutomation("weeklyTimesBooked");
      expect(run.value).toMatchObject({ failed: 0, left: 40 });
      for (const { operation, input } of host.calls.slice(before)) {
        const { object, id } = input as { object?: string; id?: string };
        if (operation === "record.get" && object === "bookings.weeklytime")
          looked.add(id as string);
      }
    }
    expect([...looked].sort()).toEqual(ids);
  });

  it("a week inside a pause that is planned ends it, or is left out where it is kept", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: Date.parse("2027-02-01T00:07:00.000Z") });
    const kept = (id: string, keepPaused: boolean) => ({
      id,
      state: "active",
      person: "per_ann",
      service: "svc_pt",
      staffMember: "coach_a",
      weekday: 4,
      minute: 360,
      minutes: 60,
      from: "2027-02-04",
      timezone: "Australia/Sydney",
      holding: true,
      keepPaused,
    });
    const host = createTestHost(bookings, {
      records: {
        "bookings.service": [{ id: "svc_pt", title: "Personal training", length: 60 }],
        "bookings.staffmember": [{ id: "coach_a", name: "Ada" }],
        "bookings.weeklytime": [kept("wkt_ends", false), kept("wkt_stays", true)],
      } as never,
      operations: {
        "location.values.at": () => ({ items: [] }),
        "extensionSettings.list": () => ({ items: [] }),
        "staffing.free": () => ({ times: [{ startsAt: "x", providers: ["coach_a"] }] }),
        "record.create": () => {
          throw new ExtensionToolError("conflict", "Nothing pays", { rule: "allowance" });
        },
        "allowance.options": () => ({
          uses: 1,
          items: [{ object: "memberships.membership", id: "mem_1", reason: "paused" }],
        }),
      },
    });
    const run = await host.runAutomation("weeklyTimesBooked");
    expect(run.value).toMatchObject({ failed: 0, missed: 0 });
    const now = host.records.get("bookings.weeklytime");
    expect(now?.get("wkt_ends")).toMatchObject({ state: "ended", endedFor: "paused" });
    expect(now?.get("wkt_stays")).toMatchObject({ state: "active", holding: true });
  });
});

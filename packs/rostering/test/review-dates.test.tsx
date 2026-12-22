// Dates are the business's, never UTC's (the bug review of 2026-12-22). A business east of UTC is
// already on the next date for the first hours of its day (Sydney until 10 or 11 am), and one west
// of it is still on the day before in its evening. Two places read a date off the UTC clock:
//   - `week` and `mine`, asked with no dates, started at UTC's today, so the roster "from today"
//     began a day early in Sydney's morning (and a day late in an American evening);
//   - Team home counted who is working today by the UTC date each shift starts on, so a 6 am
//     Sydney shift (the evening before in UTC) was counted on the wrong day.
// The host's `me` says what today is in the business's zone; a shift's date is its start's date in
// the roster's zone.
import { createTestHost } from "@composable-os/sdk/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { homeProps } from "../blocks/rostering-home/home.tsx";
import type { Roster, RosterShift } from "../client/index.ts";
import rostering from "../index.ts";

const ME = { kind: "staff", userId: "usr_sam", name: "Sam" } as const;
const ZONE = "Australia/Sydney";

/** A host whose business is in Sydney, where it is `today`. */
function sydneyHost(today: string) {
  return createTestHost(rostering, {
    operations: {
      "staffing.week": () => ({ shifts: [], zone: ZONE, days: [], truncated: false }),
      "staffing.me": () => ({
        account: "usr_sam",
        name: "Sam",
        rosters: false,
        pays: false,
        zone: ZONE,
        today,
        cutoffMinutes: 60,
        uncoveredDays: 14,
      }),
    },
  });
}

const weekCalls = (host: ReturnType<typeof sydneyHost>) =>
  host.calls.filter((c) => c.operation === "staffing.week").map((c) => c.input);

describe("the roster from today, when no dates are given", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("week starts on the business's today, not UTC's (8 am on Monday 1 June in Sydney)", async () => {
    // 22:00 UTC on Sunday 31 May is 8 am on Monday 1 June in Sydney.
    vi.setSystemTime(new Date("2026-05-31T22:00:00Z"));
    const host = sydneyHost("2026-06-01");
    await host.runTool("week", {}, { caller: ME });
    expect(weekCalls(host)).toEqual([{ from: "2026-06-01", to: "2026-06-07" }]);
  });

  it("mine starts on the business's today and runs four weeks", async () => {
    vi.setSystemTime(new Date("2026-05-31T22:00:00Z"));
    const host = sydneyHost("2026-06-01");
    await host.runTool("mine", {}, { caller: ME });
    expect(weekCalls(host)).toEqual([{ from: "2026-06-01", to: "2026-06-28", mine: true }]);
  });

  it("a week across the end of daylight saving is still seven dates", async () => {
    // Sydney's clocks go back on Sunday 5 April 2026: a 25-hour day inside the week.
    vi.setSystemTime(new Date("2026-03-31T20:00:00Z"));
    const host = sydneyHost("2026-04-01");
    await host.runTool("week", {}, { caller: ME });
    expect(weekCalls(host)).toEqual([{ from: "2026-04-01", to: "2026-04-07" }]);
  });

  it("asks the host for today only when it needs it", async () => {
    vi.setSystemTime(new Date("2026-05-31T22:00:00Z"));
    const host = sydneyHost("2026-06-01");
    await host.runTool("week", { from: "2026-06-08", to: "2026-06-14" }, { caller: ME });
    expect(host.calls.map((c) => c.operation)).toEqual(["staffing.week"]);
    expect(weekCalls(host)).toEqual([{ from: "2026-06-08", to: "2026-06-14" }]);
  });

  it("a first date alone runs the tool's days from it", async () => {
    vi.setSystemTime(new Date("2026-05-31T22:00:00Z"));
    const host = sydneyHost("2026-06-01");
    await host.runTool("week", { from: "2026-06-08" }, { caller: ME });
    expect(weekCalls(host)).toEqual([{ from: "2026-06-08", to: "2026-06-14" }]);
  });
});

function shift(id: string, startsAt: string, endsAt: string, account: string): RosterShift {
  return {
    object: "rostering.shift",
    id,
    title: "Opening up",
    kind: null,
    startsAt,
    endsAt,
    zone: ZONE,
    place: null,
    uncovered: false,
    noAccount: false,
    account,
    name: account,
    mine: false,
    offer: null,
    warnings: null,
    checklist: null,
  };
}

describe("Team home's working today", () => {
  // The week of Monday 1 June 2026 in Sydney (UTC+10).
  const days = ["01", "02", "03", "04", "05", "06", "07"].map((d) => ({
    date: `2026-06-${d}`,
    hours: 24,
  }));
  const week = (shifts: RosterShift[]): Roster => ({ shifts, zone: ZONE, days, truncated: false });
  const props = (today: string, shifts: RosterShift[]) =>
    homeProps({
      today,
      week: week(shifts),
      lastWeek: undefined,
      waiting: undefined,
      pending: undefined,
      away: undefined,
    });

  it("counts a 6 am shift on its own date in the business's zone", () => {
    // 6 am to 8 am on Tuesday 2 June in Sydney is 20:00 to 22:00 on Monday 1 June in UTC.
    const early = shift("shf_early", "2026-06-01T20:00:00.000Z", "2026-06-01T22:00:00.000Z", "ann");
    expect(props("2026-06-02", [early]).workingToday).toBe("1");
    expect(props("2026-06-02", [early]).detail).toBe("1 shift");
    expect(props("2026-06-01", [early]).workingToday).toBe("0");
  });

  it("counts a shift across midnight on the date it starts", () => {
    // 10 pm on Tuesday 2 June to 6 am on Wednesday 3 June in Sydney.
    const night = shift("shf_night", "2026-06-02T12:00:00.000Z", "2026-06-02T20:00:00.000Z", "bo");
    expect(props("2026-06-02", [night]).workingToday).toBe("1");
    expect(props("2026-06-03", [night]).workingToday).toBe("0");
  });

  it("says when leave was asked for by the date there", () => {
    // Asked at 7 am on Tuesday 2 June in Sydney: 21:00 on Monday 1 June in UTC.
    const out = homeProps({
      today: "2026-06-02",
      week: week([]),
      lastWeek: undefined,
      waiting: undefined,
      away: undefined,
      pending: {
        items: [
          {
            id: "slr_1",
            account: "ann",
            name: "Ann",
            type: { id: "slt_1", name: "Annual leave", unit: "days" },
            startDate: "2026-06-10",
            endDate: "2026-06-10",
            startTime: null,
            endTime: null,
            zone: ZONE,
            startsAt: "2026-06-09T14:00:00.000Z",
            endsAt: "2026-06-10T14:00:00.000Z",
            state: "requested",
            note: null,
            askedBy: "ann",
            askedAt: "2026-06-01T21:00:00.000Z",
            decidedBy: null,
            decidedByName: null,
            decidedAt: null,
            why: null,
            days: [{ date: "2026-06-10", asked: 100, approved: null }],
            total: 100,
            balanceAfter: null,
            shifts: [],
            shiftCount: 0,
          },
        ],
      },
    });
    expect(out.workRows[0]?.fact1).toBe("Asked Tue 2 Jun");
  });
});

// The rules of pausing alone, day by day (stage 162, ADRs 2220 to 2223): no database, no provider.
import { describe, expect, it } from "vitest";
import {
  dateOf,
  dayOf,
  dayRulesBroken,
  feeBy,
  feeMoments,
  laterByDays,
  lengthBetween,
  lengthsFrom,
  liftsOn,
  type PauseFacts,
  type PauseTerms,
  plusUnits,
  staffTerms,
  unusedAt,
  useOf,
} from "../src/subscriptions/pause-terms.ts";

const terms = (more: Partial<PauseTerms> = {}): PauseTerms => ({
  ...staffTerms(1, 8),
  who: "members",
  unit: "weeks",
  adds: true,
  ...more,
});
const facts = (today: string, more: Partial<PauseFacts> = {}): PauseFacts => ({
  today: dayOf(today),
  joined: dayOf("2026-01-01"),
  contract: null,
  others: [],
  payments: [],
  ...more,
});
const span = (from: string, back: string) => ({ from: dayOf(from), back: dayOf(back) });
const WEEKLY = { amount: 6400, interval: "week", count: 1 } as const;
const MONTHLY = { amount: 5900, interval: "month", count: 1 } as const;

describe("lengths", () => {
  it("counts months by the calendar, a month's last day clamped", () => {
    expect(dateOf(plusUnits(dayOf("2027-01-31"), "months", 1))).toBe("2027-02-28");
    expect(dateOf(plusUnits(dayOf("2027-12-31"), "months", 2))).toBe("2028-02-29");
    expect(lengthBetween(dayOf("2027-01-31"), dayOf("2027-02-28"), "months")).toBe(1);
    expect(lengthBetween(dayOf("2027-03-01"), dayOf("2027-03-16"), "months")).toBeCloseTo(15 / 31);
  });

  it("offers two to nine whole months when a plan counts in months", () => {
    const months = terms({ unit: "months", min: 2, max: 9 });
    const offered = lengthsFrom(months, dayOf("2027-01-31"), facts("2027-01-31"));
    expect(offered.map((l) => l.count)).toEqual([2, 3, 4, 5, 6, 7, 8, 9]);
    expect(dateOf(offered[0]?.back as number)).toBe("2027-03-31");
  });
});

describe("the limit", () => {
  const year = terms({ most: { in: "year", length: 8, times: null } });

  it("shares a pause over new year between the two years", () => {
    // Four weeks from 18 December: two in each.
    const over = span("2027-12-18", "2028-01-15");
    const six = [span("2027-05-01", "2027-06-12")];
    expect(dayRulesBroken(year, over, facts("2027-12-18", { others: six }))).toEqual([]);
    const seven = [span("2027-05-01", "2027-06-19")];
    expect(dayRulesBroken(year, over, facts("2027-12-18", { others: seven }))).toEqual([
      "pause_limit",
    ]);
    expect(useOf(year, over, seven)?.after.used).toBeCloseTo(9);
  });

  it("lifts on the first day the same weeks fit again", () => {
    const eight = [span("2027-02-01", "2027-03-29")];
    const wanted = span("2027-07-01", "2027-07-15");
    const lifts = (most: PauseTerms["most"]) =>
      dateOf(liftsOn(terms({ most }), wanted, facts("2027-07-01", { others: eight })) as number);
    // Two weeks from 18 December hold 14 days of 2027; from 1 January none.
    expect(lifts({ in: "year", length: 8, times: null })).toBe("2028-01-01");
    expect(lifts({ in: "rolling", length: 8, times: null })).toBe("2028-02-01");
  });
});

describe("the fee", () => {
  const from = dayOf("2027-02-08");

  it("counts a part of a week as a whole one, and never less on a later day", () => {
    const fee = { how: "week", amount: 250 } as const;
    expect(feeBy(fee, WEEKLY, from, from)).toBe(0);
    expect(feeBy(fee, WEEKLY, from, from + 1)).toBe(250);
    expect(feeBy(fee, WEEKLY, from, from + 7)).toBe(250);
    expect(feeBy(fee, WEEKLY, from, from + 10)).toBe(500);
    for (const how of [
      fee,
      { how: "month", amount: 900 },
      { how: "once", amount: 2500 },
      { how: "share", percent: 33, unit: "weeks" },
      { how: "share", percent: 33, unit: "months" },
    ] as const) {
      for (const price of [WEEKLY, MONTHLY, { ...MONTHLY, interval: "year" as const }]) {
        let last = 0;
        for (let day = from; day < from + 370; day += 1) {
          const by = feeBy(how, price, from, day);
          expect(by).toBeGreaterThanOrEqual(last);
          last = by;
        }
      }
    }
  });

  it("is a quarter of what those months would have cost", () => {
    const quarter = { how: "share", percent: 25, unit: "months" } as const;
    expect(feeBy(quarter, MONTHLY, from, dayOf("2027-05-08"))).toBe(Math.round((3 * 5900) / 4));
  });

  it("waits for the payment that starts them again, unless the pause is longer than one", () => {
    const kept = { fee: null, price: MONTHLY, paidUntil: "2027-03-02T09:00:00.000Z" };
    const start = "2027-02-08T09:00:00.000Z";
    expect(feeMoments(kept, start, "2027-03-08T00:00:00.000Z")).toEqual([]);
    expect(feeMoments(kept, start, "2027-04-05T00:00:00.000Z")).toEqual([
      "2027-03-02T09:00:00.000Z",
      "2027-04-02T09:00:00.000Z",
    ]);
  });
});

describe("what it does to the money and the contract", () => {
  it("keeps what was paid for and not used, whichever period it starts in", () => {
    const period = { start: "2027-02-01T00:00:00.000Z", end: "2027-02-08T00:00:00.000Z" };
    expect(unusedAt(WEEKLY, period, period.start)).toBe(6400);
    expect(unusedAt(WEEKLY, period, "2027-02-04T12:00:00.000Z")).toBe(3200);
    // Two periods on.
    expect(unusedAt(WEEKLY, period, "2027-02-18T12:00:00.000Z")).toBe(3200);
    expect(unusedAt(WEEKLY, period, period.end)).toBe(0);
  });

  it("moves a contract by days of the calendar, across a clock change", () => {
    // Sydney's clocks go back on 4 April 2027: the same time of day, 21 days on.
    expect(laterByDays("2027-03-20T09:00:00.000Z", 21, "Australia/Sydney")).toBe(
      "2027-04-10T10:00:00.000Z",
    );
  });
});

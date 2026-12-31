// The sums and words of results, tests, scans and goals (stage 172): pure.
import { describe, expect, it } from "vitest";
import type { Session } from "../layout.ts";
import {
  bestOfResults,
  bodyText,
  clock,
  firstMiddleLatest,
  goalPercent,
  nextTestWeek,
  percentKg,
  plateStepOf,
  resultText,
  roundsOf,
  roundsValue,
  seriesOfScans,
  valueProblem,
  workoutScore,
} from "../results.ts";

describe("a result", () => {
  it("reads as a person says it", () => {
    expect(clock(522)).toBe("8:42");
    expect(clock(41.5)).toBe("0:41.5");
    expect(clock(3725)).toBe("1:02:05");
    expect(clock(59.96)).toBe("1:00");
    expect(resultText("weight", 102.5)).toBe("102.5 kg");
    expect(resultText("reps", 1)).toBe("1 rep");
    expect(resultText("rounds", roundsValue(7, 12))).toBe("7 rounds + 12 reps");
    expect(resultText("rounds", roundsValue(1, 0))).toBe("1 round");
    expect(resultText("distance", 1200)).toBe("1200 m");
    expect(resultText("score", 85)).toBe("85");
  });

  it("more rounds beat more reps, and a lower time is best where lower is better", () => {
    expect(roundsValue(8, 0)).toBeGreaterThan(roundsValue(7, 999));
    expect(roundsOf(roundsValue(7, 12))).toEqual({ rounds: 7, reps: 12 });
    const times = [{ value: 522 }, { value: 501 }, { value: 515 }];
    expect(bestOfResults("lower", times)?.value).toBe(501);
    expect(bestOfResults("higher", times)?.value).toBe(522);
    expect(bestOfResults("higher", [])).toBeNull();
  });

  it("takes only a number its measure can be", () => {
    expect(valueProblem("time", 0)).toBe("Add a time");
    expect(valueProblem("reps", 2.5)).toBe("Give a whole number");
    expect(valueProblem("weight", 72.3)).toContain("0.25");
    expect(valueProblem("weight", 72.25)).toBeNull();
    expect(valueProblem("weight", 5000)).toBe("Check the number");
  });

  it("the next test is the Monday of the week, so many weeks on", () => {
    expect(nextTestWeek("2026-12-08", 12)).toBe("2027-03-01");
  });
});

describe("a percentage of a best", () => {
  it("rounds to the gym's plates", () => {
    expect(percentKg(102.5, 70, 2.5)).toBe(72.5);
    expect(percentKg(102.5, 70, 1)).toBe(72);
    expect(percentKg(102.5, 70, 5)).toBe(70);
    expect(plateStepOf("5")).toBe(5);
    expect(plateStepOf(undefined)).toBe(2.5);
  });
});

describe("how a workout is scored", () => {
  const plan = (format?: unknown, note?: string, reps = 50): Session =>
    ({
      name: "Any name",
      blocks: [
        { label: "A", items: [] },
        {
          label: "B",
          ...(format ? { format } : {}),
          items: [
            {
              kind: "all",
              label: "B1",
              exercises: [{ exercise: "rec_burpee", sets: [{ kind: "reps", reps }], note }],
            },
          ],
        },
      ],
    }) as Session;

  it("by its last block for time or for rounds; straight sets have none", () => {
    expect(workoutScore(plan({ kind: "forTime", cap: 15 }))?.measure).toBe("time");
    expect(workoutScore(plan({ kind: "amrap", minutes: 12 }))?.measure).toBe("rounds");
    expect(workoutScore(plan())).toBeNull();
    expect(workoutScore(plan({ kind: "rounds", rounds: 3 }))).toBeNull();
    expect(workoutScore(null)).toBeNull();
  });

  it("the same work has the same key whatever its notes; other work has another", () => {
    const first = workoutScore(plan({ kind: "forTime" }));
    expect(workoutScore(plan({ kind: "forTime" }, "Go easy"))?.key).toBe(first?.key);
    expect(workoutScore(plan({ kind: "forTime" }, undefined, 40))?.key).not.toBe(first?.key);
  });
});

describe("body numbers", () => {
  const scan = (id: string, date: string, ...numbers: [string, number][]) => ({
    id,
    date,
    numbers: numbers.map(([n, value]) => ({ id: n, name: n, unit: "kg", value })),
  });

  it("each number is a line over the scans that have it, in the gym's order", () => {
    const scans = [
      scan("s1", "2026-10-05", ["muscle", 30], ["weight", 80]),
      scan("s2", "2026-12-07", ["weight", 79]),
    ];
    const series = seriesOfScans(scans, ["weight", "muscle"]);
    expect(series.map((s) => [s.id, s.points.map((p) => p.value)])).toEqual([
      ["weight", [80, 79]],
      ["muscle", [30]],
    ]);
    expect(seriesOfScans(scans.slice(1), ["weight", "muscle"]).map((s) => s.id)).toEqual([
      "weight",
    ]);
  });

  it("first, middle and latest, each once", () => {
    expect(firstMiddleLatest([1, 2, 3, 4, 5])).toEqual([1, 3, 5]);
    expect(firstMiddleLatest([1, 2])).toEqual([1, 2]);
    expect(firstMiddleLatest([1])).toEqual([1]);
    expect(firstMiddleLatest([])).toEqual([]);
    expect(bodyText(18.2, "%")).toBe("18.2%");
    expect(bodyText(71.4, "kg")).toBe("71.4 kg");
    expect(bodyText(9, null)).toBe("9");
  });
});

describe("how far along a goal is", () => {
  it("from where it began to the number, and 100 only once reached", () => {
    const lift = { better: "higher" as const, start: 80, target: 100 };
    expect(goalPercent({ ...lift, now: 90 })).toBe(50);
    expect(goalPercent({ ...lift, now: 99.9 })).toBe(99);
    expect(goalPercent({ ...lift, now: 100 })).toBe(100);
    expect(goalPercent({ ...lift, now: 70 })).toBe(0);
    expect(goalPercent({ better: "lower", start: 540, now: 510, target: 480 })).toBe(50);
    expect(goalPercent({ better: "higher", start: null, now: null, target: 100 })).toBe(0);
    expect(goalPercent({ better: "higher", start: null, now: 40, target: 100 })).toBe(40);
  });
});

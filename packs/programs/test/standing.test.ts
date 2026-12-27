// `x.programs.standing` against the SDK's test host: where one person stands on an exercise, worked
// out in the host from the sets they logged (an estimated one-rep max, the most reps, the longest
// hold), with a percentage of the one-rep max answered in kilograms. That a member is refused it
// (its audience is staff) is the real host's to say: apps/runner/test/programs.test.ts.
import { createTestHost } from "@composable-os/sdk/testing";
import { afterEach, describe, expect, it, vi } from "vitest";
import programs from "../index.ts";
import { oneRepMaxOf } from "../tools.ts";

const STAFF = { kind: "staff", userId: "usr_coach", name: "Coach Sam" } as const;
const bench = "rec_bench";
const row = "rec_row";
const hollow = "rec_hollow";
const squat = "rec_squat";

/** A day `days` before today, as the log dates a set. */
function daysAgo(days: number): string {
  const at = new Date();
  at.setUTCDate(at.getUTCDate() - days);
  return at.toISOString().slice(0, 10);
}

type Logged = { exercise: string; days: number; reps?: number; load?: number; seconds?: number };

function hostWith(sets: Logged[], person = "per_sam", timezone = "UTC") {
  return createTestHost(programs, {
    validate: { knownObjects: ["bookings.classtype"] },
    records: {
      "programs.exercise": [
        { id: bench, name: "Bench press", measure: "weight_reps" },
        { id: row, name: "Ring row", measure: "reps" },
        { id: hollow, name: "Hollow hold", measure: "hold" },
        { id: squat, name: "Back squat", measure: "weight_reps" },
      ],
      "programs.log": sets.map((set, n) => ({
        id: `rec_log_${n}`,
        person,
        exercise: set.exercise,
        date: daysAgo(set.days),
        setNumber: 1,
        actualReps: set.reps ?? null,
        actualLoad: set.load ?? null,
        actualSeconds: set.seconds ?? null,
      })),
      person: [{ id: "per_sam", displayName: "Sam Lee" }],
    },
    operations: {
      "person.get": (input) => ({ id: input.id, displayName: "Sam Lee" }),
      // The organisation's time zone, which the gym's day is read in (dates here are UTC's).
      "settings.timezone": () => ({ timezone, chosen: true }),
      "extensionSettings.mine": () => ({ values: { plateStep: "2.5" } }),
    },
  });
}

interface Out {
  person: { id: string; name: string | null };
  from: string;
  exercises: {
    exerciseId: string;
    measure: string | null;
    latest: { date: string; value: number; tested: boolean; best: boolean } | null;
    change: { by: number; since: string } | null;
    trend: number[];
    history: {
      date: string;
      value: number;
      reps: number | null;
      load: number | null;
      best: boolean;
    }[];
    loads: { percent: number; kg: number }[];
  }[];
  capped: boolean;
}

describe("standing", () => {
  it("is a read for staff and a coach, never a member", () => {
    const tool = hostWith([]).manifest.tools.standing;
    expect(tool).toMatchObject({ risk: "read", permission: "programs:coach" });
    expect(tool?.audiences).toEqual(["staff"]);
    expect(hostWith([]).manifest.roles?.staffmember?.permissions).toContain("programs:coach");
  });

  it("estimates a one-rep max from each day's best set, and takes one rep as lifted", () => {
    expect(oneRepMaxOf(60, 5)).toBe(70);
    expect(oneRepMaxOf(80, 1)).toBe(80);
    // No load, no reps, or too many reps to be a guide: no estimate.
    expect(oneRepMaxOf(0, 5)).toBeNull();
    expect(oneRepMaxOf(40, 0)).toBeNull();
    expect(oneRepMaxOf(40, 20)).toBeNull();
  });

  it("answers the latest figure, its change, the trend, the history and a percentage in kilograms", async () => {
    const host = hostWith([
      { exercise: bench, days: 40, reps: 5, load: 60 },
      { exercise: bench, days: 40, reps: 5, load: 55 },
      { exercise: bench, days: 20, reps: 5, load: 63 },
      { exercise: bench, days: 5, reps: 1, load: 80 },
      // Before the window: not counted.
      { exercise: bench, days: 120, reps: 1, load: 200 },
    ]);
    const out = await host.runTool<Out>(
      "standing",
      { personId: "per_sam", exercises: [{ exerciseId: bench, percents: [75, 60] }] },
      { caller: STAFF },
    );
    expect(out.person).toEqual({ id: "per_sam", name: "Sam Lee" });
    expect(out.from).toBe(daysAgo(90));
    const [found] = out.exercises;
    expect(found).toMatchObject({
      exerciseId: bench,
      measure: "oneRepMax",
      latest: { date: daysAgo(5), value: 80, tested: true, best: true },
      change: { by: 10, since: daysAgo(40) },
      trend: [70, 73.5, 80],
      // 75% of 80 kg is 60; 60% is 48, set to the bar's nearest 2.5 kg.
      loads: [
        { percent: 75, kg: 60 },
        { percent: 60, kg: 47.5 },
      ],
    });
    // Newest first, each day by its best set, the estimate beside the set it comes from.
    expect(found?.history.map((d) => [d.date, d.value, d.reps, d.load, d.best])).toEqual([
      [daysAgo(5), 80, 1, 80, true],
      [daysAgo(20), 73.5, 5, 63, false],
      [daysAgo(40), 70, 5, 60, false],
    ]);
    expect(out.capped).toBe(false);
  });

  it("measures an unloaded exercise by its most reps and a hold by its longest", async () => {
    const host = hostWith([
      { exercise: row, days: 30, reps: 9 },
      { exercise: row, days: 3, reps: 12 },
      { exercise: row, days: 3, reps: 10 },
      { exercise: hollow, days: 10, seconds: 20 },
      { exercise: hollow, days: 2, seconds: 20 },
    ]);
    const out = await host.runTool<Out>(
      "standing",
      {
        personId: "per_sam",
        exercises: [
          { exerciseId: row, percents: [70] },
          { exerciseId: hollow },
          { exerciseId: squat },
        ],
      },
      { caller: STAFF },
    );
    const [rows, hold, none] = out.exercises;
    expect(rows).toMatchObject({
      measure: "reps",
      latest: { value: 12, best: true },
      change: { by: 3 },
      trend: [9, 12],
      // No one-rep max: a percentage has nothing to be a share of.
      loads: [],
    });
    // The same figure twice: the first day holds the best, and nothing has moved.
    expect(hold).toMatchObject({
      measure: "seconds",
      latest: { value: 20, best: false },
      change: { by: 0 },
      trend: [20, 20],
    });
    // Never logged in the window: no measure, nothing to draw.
    expect(none).toEqual({
      exerciseId: squat,
      measure: null,
      latest: null,
      change: null,
      trend: [],
      history: [],
      loads: [],
    });
  });

  it("answers only the person named: another person's sets are not theirs", async () => {
    const host = hostWith([{ exercise: bench, days: 5, reps: 1, load: 100 }], "per_other");
    const out = await host.runTool<Out>(
      "standing",
      { personId: "per_sam", exercises: [{ exerciseId: bench }] },
      { caller: STAFF },
    );
    expect(out.exercises[0]?.latest).toBeNull();
    // With no exercise named it answers the person's name alone, reading no sets.
    const name = await host.runTool<Out>(
      "standing",
      { personId: "per_sam", exercises: [] },
      { caller: STAFF },
    );
    expect(name).toMatchObject({ person: { name: "Sam Lee" }, exercises: [] });
    expect(host.calls.filter((c) => c.operation === "record.list")).toHaveLength(1);
  });
});

describe("standing's window ends at the gym's day, not UTC's", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("on a Sydney Monday morning, 90 days back from Monday", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    // Nine on Monday morning, 11 January 2027, in Sydney: still Sunday the 10th in UTC.
    vi.setSystemTime(new Date("2027-01-10T22:00:00Z"));
    const out = await hostWith([], "per_sam", "Australia/Sydney").runTool<Out>(
      "standing",
      { personId: "per_sam", exercises: [{ exerciseId: bench }] },
      { caller: STAFF },
    );
    expect(out.from).toBe("2026-10-13");
  });
});

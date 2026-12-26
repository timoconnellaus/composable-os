// A member's own workouts as their phone reads them (own-tools.ts, stage 143): what the gym's
// settings allow, the exercises with last time and the best beside each, and what counts for the
// week. Who may read one, and the saves, are apps/runner/test/programs-own.test.ts, on the real host.
import { createTestHost } from "@composable-os/sdk/testing";
import { describe, expect, it, vi } from "vitest";
import programs from "../index.ts";

const MEMBER = { kind: "customer", personId: "per_ada" } as never;
const set = (id: string, session: string, date: string, setNumber: number, actualLoad: number) => ({
  id,
  person: "per_ada",
  session,
  date,
  setNumber,
  exercise: "rec_squat",
  exerciseName: "Back squat",
  actualLoad,
  actualReps: 5,
});

/** What the member can read, as the host orders it: names from A, sets newest first. */
const THEIRS: Record<string, ({ id: string } & Record<string, unknown>)[]> = {
  "programs.exercise": [
    { id: "rec_squat", name: "Back squat", measure: "weight_reps" },
    {
      id: "rec_carry",
      name: "Zercher carry",
      measure: "distance",
      source: "own",
      owner: "per_ada",
    },
  ],
  "programs.log": [
    set("l2", "ses_last", "2026-02-27", 2, 72.5),
    set("l3", "ses_last", "2026-02-27", 1, 70),
    set("l1", "ses_old", "2026-02-20", 1, 80),
  ],
};

function host(settings: Record<string, unknown> = {}) {
  return createTestHost(programs, {
    validate: { knownObjects: ["bookings.classtype"] },
    operations: {
      "settings.timezone": () => ({ timezone: "Australia/Sydney", chosen: true }),
      "extensionSettings.mine": () => ({ values: settings }),
      "my.list": (input: unknown) => {
        const { object } = input as { object: string };
        const items = (THEIRS[object] ?? []).map(({ id, ...values }) => ({ id, values }));
        return { items, nextCursor: null };
      },
    },
  });
}

describe("a member's own workouts, read by their phone", () => {
  it("ownBank gives last time's sets in order, the best ever, and whose each exercise is", async () => {
    const { exercises } = (await host().runTool("ownBank", {}, { caller: MEMBER })) as {
      exercises: Record<string, unknown>[];
    };
    expect(exercises).toMatchObject([
      {
        id: "rec_squat",
        own: false,
        lastDay: "2026-02-27",
        last: [
          { load: 70, reps: 5 },
          { load: 72.5, reps: 5 },
        ],
        best: { load: 80, reps: 5 },
      },
      { id: "rec_carry", own: true, measure: "distance", last: [], best: null },
    ]);
  });

  it("ownTraining starts with the gym's goal and says what the gym allows", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-03-03T01:00:00Z") });
    try {
      const run = (settings?: Record<string, unknown>) =>
        host(settings).runTool("ownTraining", {}, { caller: MEMBER });
      expect(await run()).toMatchObject({
        today: "2026-03-03",
        allowed: true,
        ownExercises: true,
        goal: { perWeek: 3, thisWeek: 0, weeksInARow: 0 },
        workouts: [],
      });
      expect(await run({ ownWorkouts: false, ownExercises: false, weeklyGoal: 2 })).toMatchObject({
        allowed: false,
        ownExercises: false,
        goal: { perWeek: 2 },
      });
    } finally {
      vi.useRealTimers();
    }
  });
});

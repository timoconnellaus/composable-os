// The Today tiles' numbers (sessions this week, weeks in a row, sessions in all), which the
// `progress` tool counts from a person's logged sets in the gym's own time zone.
import { createTestHost } from "@composable-os/sdk/testing";
import { afterEach, describe, expect, it, vi } from "vitest";
import programs from "../index.ts";
import { tallyOf } from "../tools.ts";

const STAFF = { kind: "staff", userId: "usr_coach", name: "Coach Sam" } as const;
const MEMBER = { kind: "customer", personId: "per_ada" } as never;

interface Tally {
  thisWeek: number;
  weeksInARow: number;
  sessions: number;
  capped: boolean;
}

const set = (session: string | null, date: string | null) => ({ session, date });

afterEach(() => {
  vi.useRealTimers();
});

describe("tallyOf", () => {
  it("counts a session once however many sets it has, and a week from Monday to Sunday", () => {
    const sets = [
      set("a", "2027-01-11"),
      set("a", "2027-01-11"),
      set("b", "2027-01-13"),
      set("c", "2027-01-17"),
      set("d", "2027-01-10"),
    ];
    // Wednesday 13 January 2027: Sunday the 10th is last week, Sunday the 17th is this week.
    expect(tallyOf(sets, "2027-01-13")).toEqual({ thisWeek: 3, weeksInARow: 2, sessions: 4 });
  });

  it("counts a weekly class's session as a new one each day it is logged", () => {
    const sets = [set("cls", "2027-01-04"), set("cls", "2027-01-11"), set("cls", "2027-01-11")];
    expect(tallyOf(sets, "2027-01-11")).toEqual({ thisWeek: 1, weeksInARow: 2, sessions: 2 });
  });

  it("keeps the weeks in a row while this week has nothing logged yet", () => {
    const sets = [set("a", "2026-12-29"), set("b", "2027-01-05")];
    expect(tallyOf(sets, "2027-01-11")).toEqual({ thisWeek: 0, weeksInARow: 2, sessions: 2 });
  });

  it("ends the weeks in a row at a week with nothing logged", () => {
    const sets = [set("a", "2026-12-15"), set("b", "2026-12-29"), set("c", "2027-01-05")];
    expect(tallyOf(sets, "2027-01-06")).toEqual({ thisWeek: 1, weeksInARow: 2, sessions: 3 });
    // A week missed altogether: nothing in a row, the total stands.
    expect(tallyOf(sets, "2027-01-20")).toEqual({ thisWeek: 0, weeksInARow: 0, sessions: 3 });
  });

  it("is all zeros for someone who has logged nothing, and skips a set with no date", () => {
    expect(tallyOf([], "2027-01-11")).toEqual({ thisWeek: 0, weeksInARow: 0, sessions: 0 });
    expect(tallyOf([set("a", null)], "2027-01-11")).toEqual({
      thisWeek: 0,
      weeksInARow: 0,
      sessions: 0,
    });
  });
});

describe("progress: the tally", () => {
  const log = (id: string, person: string, session: string, date: string, extra = {}) => ({
    id,
    person,
    session,
    exercise: "rec_squat",
    setNumber: 1,
    reps: 5,
    date,
    ...extra,
  });
  const LOGS = [
    log("rec_l1", "per_ada", "rec_x", "2026-12-15"),
    log("rec_l2", "per_ada", "rec_a", "2026-12-29"),
    log("rec_l3", "per_ada", "rec_a", "2026-12-29", { setNumber: 2 }),
    log("rec_l4", "per_ada", "rec_b", "2027-01-05", { assignment: "rec_as" }),
    log("rec_l5", "per_ada", "rec_c", "2027-01-10"),
    log("rec_l6", "per_ada", "rec_d", "2027-01-11"),
    log("rec_l7", "per_ada", "rec_d", "2027-01-11", { setNumber: 2 }),
    log("rec_l8", "per_bo", "rec_z", "2027-01-11"),
    log("rec_l9", "per_bo", "rec_y", "2027-01-12"),
  ];

  function hostWith(zone = "Australia/Sydney") {
    const asked: { object: string; filter?: unknown }[] = [];
    const host = createTestHost(programs, {
      operations: {
        "settings.timezone": () => ({ timezone: zone, chosen: true }),
        // The member's seam: only what is theirs, whatever the tool asks for.
        "my.list": (input: unknown) => {
          const { object, filter } = input as { object: string; filter?: unknown };
          asked.push({ object, filter });
          const items =
            object === "programs.log"
              ? LOGS.filter((l) => l.person === "per_ada").map(({ id, ...values }) => ({
                  id,
                  values,
                }))
              : [];
          return { items, nextCursor: null };
        },
      },
      records: {
        "programs.exercise": [{ id: "rec_squat", name: "Back squat", measure: "reps" }],
        "programs.log": LOGS,
      },
    });
    return { host, asked };
  }

  /** 9 am on Monday 11 January 2027 in Sydney: still Sunday the 10th in UTC. */
  const mondayMorning = () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2027-01-10T22:00:00Z"));
  };

  it("counts the named person's sessions in the gym's own week for staff", async () => {
    const { host } = hostWith();
    mondayMorning();
    const ada = await host.runTool<{ tally: Tally }>(
      "progress",
      { personId: "per_ada" },
      { caller: STAFF },
    );
    // Monday in Sydney: one session this week; the week before and the one before that make three.
    expect(ada.tally).toEqual({ thisWeek: 1, weeksInARow: 3, sessions: 5, capped: false });
    const bo = await host.runTool<{ tally: Tally }>(
      "progress",
      { personId: "per_bo" },
      { caller: STAFF },
    );
    expect(bo.tally).toEqual({ thisWeek: 2, weeksInARow: 1, sessions: 2, capped: false });
  });

  it("follows the gym's zone: the same moment is still last week in UTC", async () => {
    const { host } = hostWith("UTC");
    mondayMorning();
    const ada = await host.runTool<{ tally: Tally }>(
      "progress",
      { personId: "per_ada" },
      { caller: STAFF },
    );
    // Sunday the 10th in UTC: the 5th and the 10th are this week, and the 11th is next week's.
    expect(ada.tally).toMatchObject({ thisWeek: 2, sessions: 5 });
  });

  it("counts a member's own, read through their seam and never by a named person", async () => {
    const { host, asked } = hostWith();
    mondayMorning();
    const mine = await host.runTool<{ tally: Tally }>("progress", {}, { caller: MEMBER });
    expect(mine.tally).toEqual({ thisWeek: 1, weeksInARow: 3, sessions: 5, capped: false });
    expect(asked.filter((a) => a.object === "programs.log")).toEqual([
      { object: "programs.log", filter: undefined },
    ]);
    await expect(
      host.runTool("progress", { personId: "per_bo" }, { caller: MEMBER }),
    ).rejects.toThrow(/never names a person/);
  });

  it("keeps the tally all their training when the rest is narrowed to one assignment", async () => {
    const { host } = hostWith();
    mondayMorning();
    const out = await host.runTool<{ exercises: { sets: number }[]; tally: Tally }>(
      "progress",
      { personId: "per_ada", assignmentId: "rec_as" },
      { caller: STAFF },
    );
    expect(out.exercises.map((e) => e.sets)).toEqual([1]);
    expect(out.tally).toEqual({ thisWeek: 1, weeksInARow: 3, sessions: 5, capped: false });
  });
});

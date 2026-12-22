// When a person starts an online program (stage 101): their first day, one date for everyone, or
// so long before or after a date of theirs.
import { describe, expect, it } from "vitest";
import type { Layout } from "../layout.ts";
import {
  exerciseIdsOf,
  onlineStart,
  previewOf,
  programsNamedIn,
  salesOutline,
  startRuleOf,
  startSettingsOf,
} from "../online.ts";

const TODAY = "2027-01-13";

describe("when a person starts an online program", () => {
  it("starts the day they get it unless the program says otherwise", () => {
    expect(onlineStart({ starts: "join" }, { today: TODAY }, 6)).toEqual({
      startDate: TODAY,
      fromWeek: 1,
    });
    // A date or a rule that was never filled in is the first day too.
    expect(onlineStart({ starts: "date", date: null }, { today: TODAY }, 6)).toEqual({
      startDate: TODAY,
      fromWeek: 1,
    });
  });

  it("starts everyone on one date, and a late joiner at the week everyone is on", () => {
    const settings = { starts: "date" as const, date: "2027-01-04" };
    expect(onlineStart(settings, { today: "2026-12-28" }, 4)).toEqual({
      startDate: "2027-01-04",
      fromWeek: 1,
    });
    // Nine days in: week 2.
    expect(onlineStart(settings, { today: TODAY }, 4)).toEqual({
      startDate: "2027-01-04",
      fromWeek: 2,
    });
    // Once it is over, from week 1.
    expect(onlineStart(settings, { today: "2027-03-01" }, 4)).toEqual({
      startDate: "2027-03-01",
      fromWeek: 1,
    });
  });

  it("counts days or weeks after the day they joined, got it or finished another program", () => {
    const sinceDate = (from: "gym" | "got" | "finish", n = 1) => ({
      starts: "rule" as const,
      rule: startRuleOf({ n, unit: "weeks", side: "after", from, program: "p1" }),
    });
    expect(onlineStart(sinceDate("got", 2), { today: TODAY }, 6)).toEqual({
      startDate: "2027-01-27",
      fromWeek: 1,
    });
    // Joined long ago: the day has gone, so today.
    expect(onlineStart(sinceDate("gym"), { today: TODAY, joined: "2026-06-01" }, 6)).toEqual({
      startDate: TODAY,
      fromWeek: 1,
    });
    expect(onlineStart(sinceDate("gym"), { today: TODAY, joined: "2027-01-11" }, 6)).toEqual({
      startDate: "2027-01-18",
      fromWeek: 1,
    });
    // Not finished yet: they wait.
    expect(onlineStart(sinceDate("finish"), { today: TODAY }, 6)).toEqual({ waiting: "finish" });
    expect(onlineStart(sinceDate("finish"), { today: TODAY, finished: "2027-01-10" }, 6)).toEqual({
      startDate: "2027-01-17",
      fromWeek: 1,
    });
  });

  it("counts back from a date of their own, and waits until they have one", () => {
    const countBack = (late: "fit" | "first") => ({
      starts: "rule" as const,
      rule: startRuleOf({
        n: 8,
        unit: "weeks",
        side: "before",
        from: "own",
        own: "Competition",
        late,
      }),
    });
    expect(onlineStart(countBack("fit"), { today: TODAY }, 8)).toEqual({ waiting: "own" });
    expect(onlineStart(countBack("fit"), { today: TODAY, own: "2027-04-10" }, 8)).toEqual({
      startDate: "2027-02-13",
      fromWeek: 1,
    });
    // Five weeks to go of eight: the week that still ends on time, or week 1 today.
    expect(onlineStart(countBack("fit"), { today: TODAY, own: "2027-02-17" }, 8)).toEqual({
      startDate: "2026-12-23",
      fromWeek: 4,
    });
    expect(onlineStart(countBack("first"), { today: TODAY, own: "2027-02-17" }, 8)).toEqual({
      startDate: TODAY,
      fromWeek: 1,
    });
  });

  it("reads a saved rule whole, and only counts back from a date still to come", () => {
    expect(startRuleOf({ n: 0, side: "before", from: "gym" })).toEqual({
      n: 1,
      unit: "weeks",
      side: "after",
      from: "gym",
      late: "fit",
    });
    expect(startSettingsOf({ starts: "date", startsOn: "2027-01-04" })).toEqual({
      starts: "date",
      date: "2027-01-04",
      rule: null,
    });
    expect(startSettingsOf({}).starts).toBe("join");
  });

  it("finds the programs a course's outline names", () => {
    expect(
      programsNamedIn({
        sections: [{ lessons: [{ kind: "session", program: "p1" }, { program: "p2" }] }],
      }),
    ).toEqual(["p1", "p2"]);
  });
});

describe("the outline of the course that sells a program (stage 101)", () => {
  const reps = (n: number) => ({ kind: "reps" as const, reps: n });
  const layout = {
    weeks: [
      {
        sessions: [
          {
            name: "Pull",
            day: 1,
            blocks: [
              {
                label: "A",
                items: [
                  {
                    kind: "all",
                    label: "A1",
                    exercises: [{ exercise: "ex_row", sets: [reps(8), reps(8), reps(8)] }],
                  },
                  {
                    kind: "all",
                    label: "A2",
                    exercises: [{ exercise: "ex_hang", sets: [{ kind: "time", seconds: 30 }] }],
                  },
                ],
              },
            ],
          },
          { day: 3, blocks: [] },
        ],
      },
      { sessions: [] },
    ],
  } as unknown as Layout;
  const names: Record<string, string> = { ex_row: "Ring row", ex_hang: "Dead hang" };
  const options = {
    exerciseName: (id: string) => names[id],
    weekWord: (n: number) => `Week ${n}`,
    sessionWord: (n: number) => `Session ${n}`,
  };

  it("is a section for each week with sessions and a lesson for each session, named as the program names it", () => {
    const outline = salesOutline("prog_1", layout, options);
    expect(outline.sections).toHaveLength(1);
    expect(outline.sections[0]).toMatchObject({ key: "week-1", title: "Week 1" });
    expect(outline.sections[0]?.lessons).toEqual([
      {
        kind: "session",
        key: "w1-s1",
        title: "Pull",
        about: "Ring row, Dead hang",
        program: "prog_1",
        week: 1,
        session: 0,
      },
      // A session with no name of its own is its number.
      { kind: "session", key: "w1-s2", title: "Session 2", program: "prog_1", week: 1, session: 1 },
    ]);
    expect(programsNamedIn(outline)).toEqual(["prog_1"]);
    expect(previewOf(outline)).toBeNull();
    expect(exerciseIdsOf(layout)).toEqual(["ex_row", "ex_hang"]);
  });

  it("marks the session to try and writes what it holds, an exercise and its sets to a line", () => {
    const outline = salesOutline("prog_1", layout, { ...options, preview: "w1-s1" });
    const [first, second] = outline.sections[0]?.lessons ?? [];
    expect(first?.preview).toBe(true);
    expect(first?.sample?.split("\n")).toHaveLength(2);
    expect(first?.sample).toContain("Ring row");
    expect(first?.sample).toContain("Dead hang");
    expect(second?.preview).toBeUndefined();
    expect(second?.sample).toBeUndefined();
    expect(previewOf(outline)).toBe("w1-s1");
  });
});

// A class's next program (stage 100), against the SDK's test host: one program at a time, the
// next waiting with its start date, a program not yet published waiting with no sessions until
// it is, taking one back, and "Same session every day".
import { createTestHost } from "@composable-os/sdk/testing";
import { afterEach, describe, expect, it, vi } from "vitest";
import programs from "../index.ts";
import type { Layout, Session } from "../layout.ts";
import { dateInZone, offeredStart, seriesRuns } from "../timetable.ts";

const STAFF = { kind: "staff", userId: "usr_coach", name: "Coach Sam" } as const;
const BOOKINGS = { knownObjects: ["bookings.classtype", "bookings.series", "bookings.class"] };
const squat = "rec_squat";
const press = "rec_press";

const session = (name: string | undefined, exercise: string, reps: number): Session => ({
  ...(name ? { name } : {}),
  blocks: [
    {
      label: "A",
      items: [
        { kind: "all", label: "A1", exercises: [{ exercise, sets: [{ kind: "reps", reps }] }] },
      ],
    },
  ],
});

/** Four weeks of one session. */
const oneAWeek = (reps = 10): Layout => ({
  weeks: Array.from({ length: 4 }, () => ({ sessions: [session(undefined, squat, reps)] })),
});
/** Two weeks of three sessions. */
const threeAWeek = (): Layout => ({
  weeks: Array.from({ length: 2 }, () => ({
    sessions: [session("Squat", squat, 5), session("Press", press, 5), session("Both", squat, 8)],
  })),
});

const series = (id: string, classType: string, weekdays: string[], sessionNumber?: number) => ({
  id,
  title: id,
  classType,
  weekdays,
  time: "06:00",
  firstDate: "2026-01-05",
  state: "active",
  ...(sessionNumber ? { "programs.sessionNumber": sessionNumber } : {}),
});

function hostWith() {
  return createTestHost(programs, {
    validate: BOOKINGS,
    // The organisation's time zone, which the gym's day is read in.
    operations: { "settings.timezone": () => ({ timezone: "Australia/Sydney", chosen: true }) },
    records: {
      "programs.exercise": [
        { id: squat, name: "Back squat", measure: "reps" },
        { id: press, name: "Push press", measure: "reps" },
      ],
      "programs.phase": [{ id: "rec_base", name: "Base", colour: "sky", order: 0 }],
      "programs.program": [
        {
          id: "rec_a",
          title: "Strong start",
          kind: "class",
          classType: "rec_bb",
          layout: oneAWeek(10),
        },
        {
          id: "rec_three",
          title: "Three days",
          kind: "class",
          classType: "rec_bb",
          layout: threeAWeek(),
        },
        {
          id: "rec_kb",
          title: "Swings",
          kind: "class",
          classType: "rec_bells",
          layout: oneAWeek(),
        },
        { id: "rec_client", title: "Ada's plan", kind: "client", layout: oneAWeek() },
      ],
      "bookings.classtype": [
        { id: "rec_bb", name: "Barbell basics" },
        { id: "rec_bells", name: "Kettlebells" },
      ],
      "bookings.series": [
        series("mon", "rec_bb", ["mon"]),
        series("wed", "rec_bb", ["wed"], 2),
        series("fri", "rec_bb", ["fri"], 3),
      ],
    },
  });
}
type Host = ReturnType<typeof hostWith>;

type Next = {
  assignmentId: string;
  programId: string;
  title: string;
  startDate: string;
  endDate: string;
  weeks: number;
  published: boolean;
  sessions: number;
  madeProgram: boolean;
  shortened: { assignmentId: string; endDate: string; was: string | null } | null;
};
/**
 * What the person's own call does with a tool's answer: the tools delete nothing themselves (the
 * host holds a tool's delete for approval), and name what is to delete.
 */
function deleteNamed(
  host: Host,
  out: { staleSessionIds?: string[]; removableProgramId?: string | null },
) {
  for (const id of out.staleSessionIds ?? []) host.records.get("programs.session")?.delete(id);
  if (out.removableProgramId) host.records.get("programs.program")?.delete(out.removableProgramId);
}

/** The clock at one in the afternoon in Sydney on `day` (the same date in UTC). */
const at = (day: string) => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(`${day}T02:00:00Z`));
};
afterEach(() => {
  vi.useRealTimers();
});

/** Asked on a day before every start date here, unless the test names the day (`date`). */
const next = (host: Host, { date = "2026-12-01", ...input }: Record<string, unknown>) => {
  at(date as string);
  return host.runTool<Next>("classNext", { classTypeId: "rec_bb", ...input }, { caller: STAFF });
};

type Queue = {
  current: { assignmentId: string; title: string | null } | null;
  week: number | null;
  sessionsInWeek: number;
  queue: {
    assignmentId: string;
    programId: string | null;
    programVersion: number | null;
    startDate: string;
    endDate: string | null;
    weeks: number | null;
  }[];
  series: { seriesId: string; number: number; runs: boolean }[];
  missing: { seriesId: string }[];
};
const queue = (host: Host, date: string) =>
  host.runTool<Queue>("classQueue", { classTypeId: "rec_bb", date }, { caller: STAFF });

const rows = (host: Host, object: string) => [...(host.records.get(object)?.values() ?? [])];
const sessionsOf = (host: Host, assignmentId: string) =>
  rows(host, "programs.session")
    .filter((s) => s.assignment === assignmentId)
    .sort((a, b) => Number(a.week) - Number(b.week) || Number(a.number) - Number(b.number));

describe("classNext: a new program by its name", () => {
  it("makes the program for the class, 8 weeks in the gym's first phase, and queues it with no sessions", async () => {
    const host = hostWith();
    const out = await next(host, { title: "Heavy triples", startDate: "2027-02-01" });
    expect(out).toMatchObject({
      title: "Heavy triples",
      startDate: "2027-02-01",
      endDate: "2027-03-28",
      weeks: 8,
      published: false,
      sessions: 0,
      madeProgram: true,
      shortened: null,
    });
    const program = host.records.get("programs.program")?.get(out.programId);
    expect(program).toMatchObject({ title: "Heavy triples", kind: "class", classType: "rec_bb" });
    const layout = program?.layout as Layout;
    expect(layout.weeks).toHaveLength(8);
    expect(layout.weeks[0]).toEqual({ sessions: [{ blocks: [] }] });
    expect(layout.weeks[7]).toEqual({ repeat: true, sessions: [] });
    expect(layout.phases).toEqual([{ phase: "rec_base", from: 1, to: 8 }]);
    const entry = host.records.get("programs.assignment")?.get(out.assignmentId);
    expect(entry).toMatchObject({
      title: "Heavy triples for Barbell basics",
      weekly: true,
      state: "active",
      sessionCount: 0,
      assignedByName: "Coach Sam",
    });
    expect(entry?.programVersion).toBeUndefined();
    // It is in the class's queue, not yet published.
    const q = await queue(host, "2027-02-03");
    expect(q.current).toMatchObject({ assignmentId: out.assignmentId });
    expect(q.queue[0]).toMatchObject({ programVersion: null, weeks: 8 });
    expect(q.sessionsInWeek).toBe(0);
  });

  it("takes its length, and as many sessions a week as the class's last program", async () => {
    const host = hostWith();
    host.publish("programs.program", "rec_three");
    await next(host, { programId: "rec_three", startDate: "2027-01-04" });
    const out = await next(host, { title: "Next block", startDate: "2027-01-18", weeks: 3 });
    expect(out).toMatchObject({ weeks: 3, endDate: "2027-02-07" });
    const layout = host.records.get("programs.program")?.get(out.programId)?.layout as Layout;
    expect(layout.weeks[0]?.sessions).toHaveLength(3);
  });

  it("starts on a Monday, for a class there is, by a name or a program and not both", async () => {
    const host = hostWith();
    await expect(next(host, { title: "x", startDate: "2027-02-03" })).rejects.toMatchObject({
      code: "invalid_input",
    });
    await expect(
      next(host, { title: "x", startDate: "2027-02-01", classTypeId: "rec_none" }),
    ).rejects.toMatchObject({ code: "not_found" });
    await expect(
      next(host, { title: "x", programId: "rec_a", startDate: "2027-02-01" }),
    ).rejects.toThrow();
    await expect(next(host, { startDate: "2027-02-01" })).rejects.toThrow();
  });
});

describe("classNext: a program already written", () => {
  it("the class's own, in no queue, is queued as it is; published, its sessions are made", async () => {
    const host = hostWith();
    host.publish("programs.program", "rec_a");
    const out = await next(host, { programId: "rec_a", startDate: "2027-01-04" });
    expect(out).toMatchObject({
      programId: "rec_a",
      madeProgram: false,
      published: true,
      sessions: 4,
      weeks: 4,
      endDate: "2027-01-31",
    });
    const made = sessionsOf(host, out.assignmentId);
    expect(made.map((s) => [s.week, s.number, s.date, s.name])).toEqual([
      [1, 1, "2027-01-04", "Barbell basics"],
      [2, 1, "2027-01-11", "Barbell basics"],
      [3, 1, "2027-01-18", "Barbell basics"],
      [4, 1, "2027-01-25", "Barbell basics"],
    ]);
    expect(made[0]).toMatchObject({ weekly: true, programVersion: 1, classType: "rec_bb" });
  });

  it("another class's, or one already queued, is copied for this class and does not follow it", async () => {
    const host = hostWith();
    const other = await next(host, { programId: "rec_kb", startDate: "2027-01-04" });
    expect(other).toMatchObject({ madeProgram: true, published: false, title: "Swings" });
    expect(other.programId).not.toBe("rec_kb");
    expect(host.records.get("programs.program")?.get(other.programId)).toMatchObject({
      classType: "rec_bb",
      copiedFrom: "rec_kb",
      kind: "class",
    });
    // The class's own, once it is in the queue, is copied the second time.
    host.publish("programs.program", "rec_a");
    const first = await next(host, { programId: "rec_a", startDate: "2027-02-01" });
    const again = await next(host, { programId: "rec_a", startDate: "2027-03-01" });
    expect(first.programId).toBe("rec_a");
    expect(again.programId).not.toBe("rec_a");
    expect(again.madeProgram).toBe(true);
  });

  it("the copy is of the published version, never of changes still being written", async () => {
    const host = hostWith();
    // Swings is published at 10 reps; then 12 reps and a week more are being written, unpublished.
    host.publish("programs.program", "rec_kb");
    const source = host.records.get("programs.program")?.get("rec_kb") as unknown as {
      layout: Layout;
      guidance?: string;
    };
    source.layout = { weeks: [...oneAWeek(12).weeks, ...oneAWeek(12).weeks.slice(0, 1)] };
    source.guidance = "Not agreed yet";
    (source as unknown as { title: string }).title = "Swings, renamed";
    const out = await next(host, { programId: "rec_kb", startDate: "2027-01-04" });
    expect(out.madeProgram).toBe(true);
    const copy = host.records.get("programs.program")?.get(out.programId) as unknown as {
      layout: Layout;
      guidance: string | null;
    };
    expect(JSON.stringify(copy.layout)).toBe(JSON.stringify(oneAWeek(10)));
    expect(copy.guidance ?? null).toBeNull();
    // Its title is the published version's too (review 2, finding 8).
    expect(out.title).toBe("Swings");
    expect((copy as unknown as { title: string }).title).toBe("Swings");
    // Its length is the published version's too: four weeks, not five.
    expect(out.weeks).toBe(4);
    // One never published is copied as it is written.
    const draft = await next(host, { programId: "rec_three", startDate: "2027-02-01" });
    const again = await next(host, { programId: "rec_three", startDate: "2027-03-01" });
    expect(draft.madeProgram).toBe(false);
    expect(again.madeProgram).toBe(true);
    const second = host.records.get("programs.program")?.get(again.programId) as unknown as {
      layout: Layout;
    };
    expect(JSON.stringify(second.layout)).toBe(JSON.stringify(threeAWeek()));
  });

  it("a program with a weekday or a load is refused, as its own or as a copy (issue #907)", async () => {
    const host = hostWith();
    const withLoad: Layout = {
      weeks: [
        {
          sessions: [
            {
              blocks: [
                {
                  label: "A",
                  items: [
                    {
                      kind: "all",
                      label: "A1",
                      exercises: [{ exercise: squat, sets: [{ kind: "reps", reps: 5, load: 60 }] }],
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
    };
    const byDay: Layout = { weeks: [{ sessions: [{ ...session(undefined, squat, 5), day: 1 }] }] };
    const programs = host.records.get("programs.program");
    (programs?.get("rec_a") as unknown as { layout: Layout }).layout = withLoad;
    (programs?.get("rec_kb") as unknown as { layout: Layout }).layout = byDay;
    for (const programId of ["rec_a", "rec_kb"]) {
      await expect(next(host, { programId, startDate: "2027-01-04" })).rejects.toMatchObject({
        code: "invalid_input",
      });
    }
    expect(rows(host, "programs.assignment")).toHaveLength(0);
  });

  it("only a class program is queued for a class", async () => {
    const host = hostWith();
    await expect(
      next(host, { programId: "rec_client", startDate: "2027-01-04" }),
    ).rejects.toMatchObject({ code: "invalid_input" });
  });
});

describe("classNext: never a week already gone", () => {
  it("refuses a start before this week, and takes this week though it has begun", async () => {
    const host = hostWith();
    // Asked on Wednesday 13 January 2027: last Monday is gone, this week's is not.
    await expect(
      next(host, { title: "Too late", startDate: "2027-01-04", date: "2027-01-13" }),
    ).rejects.toThrow(/cannot start before this week/);
    expect(rows(host, "programs.assignment")).toHaveLength(0);
    expect(rows(host, "programs.program").map((p) => p.title)).not.toContain("Too late");
    const out = await next(host, {
      title: "This week",
      startDate: "2027-01-11",
      date: "2027-01-13",
    });
    expect(out.startDate).toBe("2027-01-11");
  });

  it("a caller cannot say what today is: a date passed in moves nothing (review 2, finding 1)", async () => {
    const host = hostWith();
    at("2027-01-13");
    await expect(
      host.runTool(
        "classNext",
        { classTypeId: "rec_bb", title: "Back then", startDate: "2027-01-04", date: "2027-01-04" },
        { caller: STAFF },
      ),
    ).rejects.toThrow();
    expect(rows(host, "programs.assignment")).toHaveLength(0);
    // A program that began on the 11th has started by the 13th, whatever date is passed.
    host.publish("programs.program", "rec_a");
    const out = await next(host, { programId: "rec_a", startDate: "2027-01-11" });
    at("2027-01-13");
    await expect(
      host.runTool(
        "classUnqueue",
        { assignmentId: out.assignmentId, date: "2027-01-01" },
        { caller: STAFF },
      ),
    ).rejects.toThrow(/has started/);
  });

  it("the plan never offers a week already gone", () => {
    const thisWeek = "2026-12-21";
    // The plan opens two weeks back; a class whose last program ended in October is offered
    // this week, not the first week shown.
    expect(offeredStart("2026-10-26", thisWeek, "2026-12-07", "2027-04-26")).toBe(thisWeek);
    // A class with no program: this week.
    expect(offeredStart(null, thisWeek, "2026-12-07", "2027-04-26")).toBe(thisWeek);
    // The week after the last one ends, when that is to come.
    expect(offeredStart("2027-01-25", thisWeek, "2026-12-07", "2027-04-26")).toBe("2027-01-25");
    // The plan moved on: the first week shown. Moved back: nothing is offered in the past.
    expect(offeredStart("2027-01-25", thisWeek, "2027-03-01", "2027-07-19")).toBe("2027-03-01");
    expect(offeredStart("2026-10-26", thisWeek, "2026-08-03", "2026-12-21")).toBeNull();
  });

  it("reads this week in the gym's time zone when no day is given", async () => {
    const host = hostWith();
    vi.useFakeTimers({ toFake: ["Date"] });
    // Nine on Monday morning, 11 January 2027, in Sydney: the week of the 4th is gone there,
    // though in UTC it is still Sunday the 10th.
    vi.setSystemTime(new Date("2027-01-10T22:00:00Z"));
    try {
      await expect(
        host.runTool(
          "classNext",
          { classTypeId: "rec_bb", title: "Last week", startDate: "2027-01-04" },
          { caller: STAFF },
        ),
      ).rejects.toThrow(/cannot start before this week/);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("one program at a time", () => {
  async function running(host: Host) {
    host.publish("programs.program", "rec_a");
    return next(host, { programId: "rec_a", startDate: "2027-01-04" });
  }

  it("refuses one that starts the week another does", async () => {
    const host = hostWith();
    await running(host);
    await expect(next(host, { title: "Clash", startDate: "2027-01-04" })).rejects.toThrow(
      /starts then/,
    );
  });

  it("refuses one that starts while another runs, unless that one is ended the week before", async () => {
    const host = hostWith();
    const first = await running(host);
    await expect(next(host, { title: "Early", startDate: "2027-01-18" })).rejects.toThrow(
      /runs until 2027-01-31/,
    );
    const out = await next(host, { title: "Early", startDate: "2027-01-18", cutShort: true });
    expect(out.shortened).toEqual({
      assignmentId: first.assignmentId,
      title: "Strong start for Barbell basics",
      endDate: "2027-01-17",
      was: "2027-01-31",
    });
    expect(host.records.get("programs.assignment")?.get(first.assignmentId)?.endDate).toBe(
      "2027-01-17",
    );
    // The class runs the first on the 15th and the next on the 18th.
    expect((await queue(host, "2027-01-15")).current?.assignmentId).toBe(first.assignmentId);
    expect((await queue(host, "2027-01-18")).current?.assignmentId).toBe(out.assignmentId);
  });

  it("one that starts right after another needs nothing cut, and more than one can wait", async () => {
    const host = hostWith();
    await running(host);
    const second = await next(host, { title: "Second", startDate: "2027-02-01", weeks: 4 });
    const third = await next(host, { title: "Third", startDate: "2027-03-01", weeks: 4 });
    expect(second.shortened).toBeNull();
    expect(third.shortened).toBeNull();
    const q = await queue(host, "2027-01-04");
    expect(q.queue.map((e) => e.startDate)).toEqual(["2027-01-04", "2027-02-01", "2027-03-01"]);
  });

  it("one put in before a later one ends the day before that one starts", async () => {
    const host = hostWith();
    await next(host, { title: "Later", startDate: "2027-03-01" });
    const out = await next(host, { title: "Before", startDate: "2027-02-01" });
    expect(out).toMatchObject({ weeks: 4, endDate: "2027-02-28" });
  });
});

describe("classRefresh: after publishing", () => {
  it("a program that waited unpublished gets its sessions once it is published", async () => {
    const host = hostWith();
    const out = await next(host, { title: "Heavy triples", startDate: "2027-02-01", weeks: 2 });
    // Nothing published yet: nothing to bring it up to.
    expect(
      await host.runTool("classRefresh", { programId: out.programId }, { caller: STAFF }),
    ).toEqual({ programVersion: null, refreshed: [], staleSessionIds: [] });
    const program = host.records.get("programs.program")?.get(out.programId) as unknown as {
      layout: Layout;
    };
    program.layout = {
      ...program.layout,
      weeks: [{ sessions: [session("Triples", squat, 3)] }, { repeat: true, sessions: [] }],
    };
    host.publish("programs.program", out.programId);
    at("2027-01-10");
    const refreshed = await host.runTool<{
      programVersion: number;
      refreshed: { assignmentId: string; fromWeek: number; sessions: number; endDate: string }[];
    }>("classRefresh", { programId: out.programId }, { caller: STAFF });
    expect(refreshed).toEqual({
      programVersion: 1,
      refreshed: [
        {
          assignmentId: out.assignmentId,
          classTypeId: "rec_bb",
          fromWeek: 1,
          sessions: 2,
          endDate: "2027-02-14",
        },
      ],
      staleSessionIds: [],
    });
    const made = sessionsOf(host, out.assignmentId);
    expect(made.map((s) => [s.week, s.date, s.name])).toEqual([
      [1, "2027-02-01", "Barbell basics · Triples"],
      [2, "2027-02-08", "Barbell basics · Triples"],
    ]);
    expect(host.records.get("programs.assignment")?.get(out.assignmentId)).toMatchObject({
      programVersion: 1,
      sessionCount: 2,
    });
    // Called again on the same version, it changes nothing.
    at("2027-01-10");
    const again = await host.runTool<{ refreshed: unknown[] }>(
      "classRefresh",
      { programId: out.programId },
      { caller: STAFF },
    );
    expect(again.refreshed).toEqual([]);
  });

  it("a running program's weeks from this one on follow the new version; weeks already run stay", async () => {
    const host = hostWith();
    host.publish("programs.program", "rec_a");
    const out = await next(host, { programId: "rec_a", startDate: "2027-01-04" });
    const before = sessionsOf(host, out.assignmentId).map((s) => s.id);
    // Rewritten to 12 reps and three weeks, and published again.
    const program = host.records.get("programs.program")?.get("rec_a") as unknown as {
      layout: Layout;
    };
    program.layout = { weeks: oneAWeek(12).weeks.slice(0, 3) };
    host.publish("programs.program", "rec_a");
    at("2027-01-13");
    const refreshed = await host.runTool<{
      refreshed: { fromWeek: number; sessions: number; endDate: string }[];
      staleSessionIds: string[];
    }>("classRefresh", { programId: "rec_a" }, { caller: STAFF });
    expect(refreshed.refreshed).toEqual([
      expect.objectContaining({ fromWeek: 2, sessions: 3, endDate: "2027-01-24" }),
    ]);
    // Week 4's session is named to delete, not deleted by the tool.
    expect(refreshed.staleSessionIds).toEqual(before.slice(3));
    expect(sessionsOf(host, out.assignmentId)).toHaveLength(4);
    deleteNamed(host, refreshed);
    const after = sessionsOf(host, out.assignmentId);
    // Week 4 is gone; weeks 1 to 3 are the same records, so what was logged stays on them.
    expect(after.map((s) => s.id)).toEqual(before.slice(0, 3));
    expect(after.map((s) => [s.week, s.programVersion])).toEqual([
      [1, 1],
      [2, 2],
      [3, 2],
    ]);
    const reps = (s: Record<string, unknown>) => JSON.stringify(s.plan).match(/"reps":(\d+)/)?.[1];
    expect(after.map(reps)).toEqual(["10", "12", "12"]);
  });

  it("Try again after a delete that failed finds the sessions still to delete (review 2, finding 3)", async () => {
    const host = hostWith();
    host.publish("programs.program", "rec_three");
    const out = await next(host, { programId: "rec_three", startDate: "2027-01-04" });
    // Version 2 drops session 3 from both weeks.
    const program = host.records.get("programs.program")?.get("rec_three") as unknown as {
      layout: Layout;
    };
    program.layout = {
      weeks: threeAWeek().weeks.map((w) => ({ ...w, sessions: w.sessions.slice(0, 2) })),
    };
    host.publish("programs.program", "rec_three");
    at("2027-01-05");
    type Refreshed = { refreshed: unknown[]; staleSessionIds: string[] };
    const first = await host.runTool<Refreshed>(
      "classRefresh",
      { programId: "rec_three" },
      { caller: STAFF },
    );
    expect(first.staleSessionIds).toHaveLength(2);
    // The first delete goes through; the second fails on the network.
    deleteNamed(host, { staleSessionIds: first.staleSessionIds.slice(0, 1) });
    const again = await host.runTool<Refreshed>(
      "classRefresh",
      { programId: "rec_three" },
      { caller: STAFF },
    );
    expect(again.refreshed).toEqual([]);
    expect(again.staleSessionIds).toEqual(first.staleSessionIds.slice(1));
    deleteNamed(host, again);
    expect(sessionsOf(host, out.assignmentId).map((s) => [s.week, s.number])).toEqual([
      [1, 1],
      [1, 2],
      [2, 1],
      [2, 2],
    ]);
  });

  it("a longer version never runs into the next program", async () => {
    const host = hostWith();
    host.publish("programs.program", "rec_a");
    const out = await next(host, { programId: "rec_a", startDate: "2027-01-04" });
    await next(host, { title: "Second", startDate: "2027-02-01" });
    const program = host.records.get("programs.program")?.get("rec_a") as unknown as {
      layout: Layout;
    };
    program.layout = { weeks: [...oneAWeek(12).weeks, ...oneAWeek(12).weeks] };
    host.publish("programs.program", "rec_a");
    at("2027-01-01");
    await host.runTool("classRefresh", { programId: "rec_a" }, { caller: STAFF });
    expect(host.records.get("programs.assignment")?.get(out.assignmentId)).toMatchObject({
      endDate: "2027-01-31",
      sessionCount: 4,
    });
  });
});

describe("classUnqueue: the way back", () => {
  it("takes back a program that has not started, with the one cut short for it and the program made", async () => {
    const host = hostWith();
    host.publish("programs.program", "rec_a");
    const first = await next(host, { programId: "rec_a", startDate: "2027-01-04" });
    const out = await next(host, { title: "Early", startDate: "2027-01-18", cutShort: true });
    at("2027-01-05");
    const back = await host.runTool<{ removableProgramId: string | null }>(
      "classUnqueue",
      {
        assignmentId: out.assignmentId,
        restore: { assignmentId: first.assignmentId, endDate: "2027-01-31" },
        removeProgram: true,
      },
      { caller: STAFF },
    );
    expect(back).toEqual({
      removed: true,
      staleSessionIds: [],
      removableProgramId: out.programId,
      restored: true,
    });
    // The tool names the program; it is the person's own call that deletes it.
    expect(host.records.get("programs.program")?.has(out.programId)).toBe(true);
    deleteNamed(host, back);
    expect(host.records.get("programs.assignment")?.get(out.assignmentId)?.state).toBe("cancelled");
    expect(host.records.get("programs.assignment")?.get(first.assignmentId)?.endDate).toBe(
      "2027-01-31",
    );
    expect(host.records.get("programs.program")?.has(out.programId)).toBe(false);
    expect((await queue(host, "2027-01-20")).current?.assignmentId).toBe(first.assignmentId);
  });

  it("names its sessions to delete, and keeps a program that is published or queued elsewhere", async () => {
    const host = hostWith();
    host.publish("programs.program", "rec_a");
    const out = await next(host, { programId: "rec_a", startDate: "2027-02-01" });
    const made = sessionsOf(host, out.assignmentId).map((s) => s.id);
    at("2027-01-05");
    const back = await host.runTool<{ staleSessionIds: string[] }>(
      "classUnqueue",
      { assignmentId: out.assignmentId, removeProgram: true },
      { caller: STAFF },
    );
    expect(back).toEqual({
      removed: true,
      staleSessionIds: made,
      removableProgramId: null,
      restored: false,
    });
    expect(made).toHaveLength(4);
    // Out of the queue, so no class runs them, whether or not they are deleted yet.
    expect((await queue(host, "2027-02-03")).current).toBeNull();
    deleteNamed(host, back);
    expect(sessionsOf(host, out.assignmentId)).toEqual([]);
    expect(host.records.get("programs.program")?.has("rec_a")).toBe(true);
  });

  it("refuses a program that has started, and one already taken back", async () => {
    const host = hostWith();
    host.publish("programs.program", "rec_a");
    const out = await next(host, { programId: "rec_a", startDate: "2027-01-04" });
    at("2027-01-04");
    await expect(
      host.runTool("classUnqueue", { assignmentId: out.assignmentId }, { caller: STAFF }),
    ).rejects.toThrow(/has started/);
    at("2027-01-01");
    await host.runTool("classUnqueue", { assignmentId: out.assignmentId }, { caller: STAFF });
    at("2027-01-01");
    await expect(
      host.runTool("classUnqueue", { assignmentId: out.assignmentId }, { caller: STAFF }),
    ).rejects.toThrow(/not a program waiting/);
  });

  it("takes back one that was never published, even in its first week", async () => {
    const host = hostWith();
    const out = await next(host, { title: "Not written yet", startDate: "2027-06-07" });
    expect(out.published).toBe(false);
    at("2027-06-09");
    const back = await host.runTool(
      "classUnqueue",
      { assignmentId: out.assignmentId, removeProgram: true },
      { caller: STAFF },
    );
    expect(back).toEqual({
      removed: true,
      staleSessionIds: [],
      removableProgramId: out.programId,
      restored: false,
    });
  });
});

describe("today is the gym's day, not UTC's", () => {
  // Nine on Monday morning, 11 January 2027, in Sydney (UTC+11): still Sunday the 10th in UTC.
  const MONDAY_MORNING = new Date("2027-01-10T22:00:00Z");
  afterEach(() => {
    vi.useRealTimers();
  });

  it("reads a moment's date in a time zone", () => {
    expect(dateInZone(MONDAY_MORNING, "Australia/Sydney")).toBe("2027-01-11");
    expect(dateInZone(MONDAY_MORNING, "UTC")).toBe("2027-01-10");
    expect(dateInZone(MONDAY_MORNING, null)).toBe("2027-01-10");
    expect(dateInZone(MONDAY_MORNING, "Nowhere/Never")).toBe("2027-01-10");
  });

  it("classRefresh on a Sydney Monday morning leaves last week's sessions as they were run", async () => {
    const host = hostWith();
    host.publish("programs.program", "rec_a");
    const out = await next(host, { programId: "rec_a", startDate: "2027-01-04" });
    const program = host.records.get("programs.program")?.get("rec_a") as unknown as {
      layout: Layout;
    };
    program.layout = oneAWeek(12);
    host.publish("programs.program", "rec_a");
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(MONDAY_MORNING);
    const refreshed = await host.runTool<{ refreshed: { fromWeek: number }[] }>(
      "classRefresh",
      { programId: "rec_a" },
      { caller: STAFF },
    );
    // Week 2 begins this Monday; in UTC it is still week 1, which would be rewritten.
    expect(refreshed.refreshed.map((r) => r.fromWeek)).toEqual([2]);
    expect(sessionsOf(host, out.assignmentId).map((s) => [s.week, s.programVersion])).toEqual([
      [1, 1],
      [2, 2],
      [3, 2],
      [4, 2],
    ]);
  });

  it("classUnqueue on a Sydney Monday morning refuses a program whose first week began today", async () => {
    const host = hostWith();
    host.publish("programs.program", "rec_a");
    const out = await next(host, { programId: "rec_a", startDate: "2027-01-11" });
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(MONDAY_MORNING);
    await expect(
      host.runTool("classUnqueue", { assignmentId: out.assignmentId }, { caller: STAFF }),
    ).rejects.toThrow(/has started/);
    expect(sessionsOf(host, out.assignmentId)).toHaveLength(4);
  });

  // The older tools, moved to the gym's day too: each asked on that Monday morning with no date.
  const mondayMorning = () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(MONDAY_MORNING);
  };

  it("classQueue on a Sydney Monday morning reads the program that began today", async () => {
    const host = hostWith();
    host.publish("programs.program", "rec_a");
    const out = await next(host, { programId: "rec_a", startDate: "2027-01-11" });
    mondayMorning();
    const read = await host.runTool<Queue>(
      "classQueue",
      { classTypeId: "rec_bb" },
      { caller: STAFF },
    );
    expect(read.current?.assignmentId).toBe(out.assignmentId);
    expect(read.week).toBe(1);
  });

  it("classToday on a Sydney Monday morning answers Monday's class", async () => {
    const host = hostWith();
    host.publish("programs.program", "rec_three");
    await next(host, { programId: "rec_three", startDate: "2027-01-11" });
    mondayMorning();
    const read = await host.runTool<{ date: string; sessions: { label: string }[] }>(
      "classToday",
      { classTypeId: "rec_bb" },
      { caller: STAFF },
    );
    expect(read.date).toBe("2027-01-11");
    expect(read.sessions.map((x) => x.label)).toEqual(["Barbell basics 1 · Squat"]);
  });

  it("logAdd on a Sydney Monday morning logs a class's set on Monday, in the session's week", async () => {
    const host = hostWith();
    host.publish("programs.program", "rec_a");
    const out = await next(host, { programId: "rec_a", startDate: "2027-01-11" });
    const [sessionId] = [...(host.records.get("programs.session")?.entries() ?? [])]
      .filter(([, v]) => v.assignment === out.assignmentId && v.week === 1)
      .map(([id]) => id);
    mondayMorning();
    const logged = await host.runTool<{ id: string }>(
      "logAdd",
      { sessionId, item: "A1", setNumber: 1, actual: { reps: 10 }, personId: "per_ada" },
      { caller: STAFF },
    );
    expect(host.records.get("programs.log")?.get(logged.id)).toMatchObject({ date: "2027-01-11" });
  });

  it("today on a Sydney Monday morning gives a person Monday's session", async () => {
    const host = createTestHost(programs, {
      validate: BOOKINGS,
      operations: { "settings.timezone": () => ({ timezone: "Australia/Sydney", chosen: true }) },
      records: {
        "programs.session": [
          {
            id: "rec_mine",
            kind: "personal",
            person: "per_ada",
            date: "2027-01-11",
            week: 1,
            number: 1,
            state: "planned",
            name: "Legs",
            plan: { blocks: [] },
          },
        ],
      },
    });
    mondayMorning();
    const read = await host.runTool<{ date: string; sessions: { id: string }[] }>(
      "today",
      { personId: "per_ada" },
      { caller: STAFF },
    );
    expect(read.date).toBe("2027-01-11");
    expect(read.sessions.map((x) => x.id)).toEqual(["rec_mine"]);
  });

  // Each kind of caller reads the gym's day the same way (ADR 0402 amended 2026-12-22): the
  // organisation's zone alone, `settings.timezone`, open to staff, a coach's role and a member,
  // and read as the extension for a screen. None of them falls back to UTC's day.
  const COACH = { kind: "staff", userId: "usr_coach_role", name: "Coach Kim" } as const;
  const MEMBER = { kind: "customer", personId: "per_ada" } as never;
  const SCREEN = { kind: "device", deviceId: "dev_tv", name: "Floor" } as never;

  function zoneHost(chosen = true) {
    const asked: string[] = [];
    const host = createTestHost(programs, {
      validate: BOOKINGS,
      operations: {
        "settings.timezone": () => {
          asked.push("settings.timezone");
          return chosen
            ? { timezone: "Australia/Sydney", chosen: true }
            : { timezone: "UTC", chosen: false };
        },
        "my.list": () => ({ items: [], nextCursor: null }),
      },
      records: {
        "programs.program": [
          {
            id: "rec_three",
            title: "Barbell basics",
            kind: "class",
            classType: "rec_bb",
            layout: threeAWeek(),
          },
        ],
        "bookings.classtype": [{ id: "rec_bb", name: "Barbell basics" }],
        "bookings.series": [series("mon", "rec_bb", ["mon"])],
      },
    });
    return { host, asked };
  }

  for (const [who, caller] of [
    ["staff", STAFF],
    ["a coach", COACH],
    ["a member", MEMBER],
  ] as const) {
    it(`today and classToday for ${who} on a Sydney Monday morning are Monday, from the zone`, async () => {
      const { host, asked } = zoneHost();
      mondayMorning();
      const mine = await host.runTool<{ date: string }>(
        "today",
        caller === MEMBER ? {} : { personId: "per_ada" },
        { caller },
      );
      const cls = await host.runTool<{ date: string }>(
        "classToday",
        { classTypeId: "rec_bb" },
        { caller },
      );
      expect([mine.date, cls.date]).toEqual(["2027-01-11", "2027-01-11"]);
      expect(asked).toEqual(["settings.timezone", "settings.timezone"]);
    });
  }

  it("screenClass for a screen on a Sydney Monday morning is Monday, from the zone", async () => {
    const { host, asked } = zoneHost();
    host.publish("programs.program", "rec_three");
    await next(host, { programId: "rec_three", startDate: "2027-01-11" });
    asked.length = 0;
    mondayMorning();
    const shown = await host.runTool<{ date: string; classTypes: { id: string }[] }>(
      "screenClass",
      {},
      { caller: SCREEN },
    );
    expect(shown.date).toBe("2027-01-11");
    expect(shown.classTypes.map((c) => c.id)).toEqual(["rec_bb"]);
    expect(asked).toEqual(["settings.timezone"]);
  });

  it("an organisation that never chose a zone counts in UTC, as the host does", async () => {
    const { host } = zoneHost(false);
    mondayMorning();
    for (const caller of [STAFF, COACH, MEMBER]) {
      const read = await host.runTool<{ date: string }>(
        "classToday",
        { classTypeId: "rec_bb" },
        { caller },
      );
      expect(read.date).toBe("2027-01-10");
    }
  });
});

describe("Same session every day", () => {
  it("every class runs session 1, whatever number its timetable line names", () => {
    const lines = [
      { id: "mon", sessionNumber: null },
      { id: "wed", sessionNumber: 2 },
      { id: "fri", sessionNumber: 3 },
    ].map((s) => ({
      ...s,
      title: s.id,
      classType: "rec_bb",
      weekdays: [s.id],
      time: "06:00",
      firstDate: null,
      lastDate: null,
      state: "active",
    }));
    expect(seriesRuns(lines, 1).map((r) => r.runs)).toEqual([true, false, false]);
    expect(seriesRuns(lines, 1, true).map((r) => [r.number, r.runs])).toEqual([
      [1, true],
      [1, true],
      [1, true],
    ]);
  });

  it("a program with it on is queued with session 1 only, and all the class's classes run it", async () => {
    const host = hostWith();
    const program = host.records.get("programs.program")?.get("rec_three") as Record<
      string,
      unknown
    >;
    program.sameSession = true;
    host.publish("programs.program", "rec_three");
    const out = await next(host, { programId: "rec_three", startDate: "2027-01-04" });
    expect(out.sessions).toBe(2);
    expect(sessionsOf(host, out.assignmentId).map((s) => [s.week, s.number, s.name])).toEqual([
      [1, 1, "Barbell basics · Squat"],
      [2, 1, "Barbell basics · Squat"],
    ]);
    expect(host.records.get("programs.assignment")?.get(out.assignmentId)?.sameSession).toBe(true);
    const q = await queue(host, "2027-01-06");
    expect(q.series.map((s) => [s.seriesId, s.number, s.runs])).toEqual([
      ["mon", 1, true],
      ["wed", 1, true],
      ["fri", 1, true],
    ]);
    expect(q.missing).toEqual([]);
    // Wednesday's class, which names session 2, runs session 1.
    const today = await host.runTool<{ sessions: { number: number; series: string[] }[] }>(
      "classToday",
      { classTypeId: "rec_bb", date: "2027-01-06" },
      { caller: STAFF },
    );
    expect(today.sessions.map((s) => [s.number, s.series])).toEqual([[1, ["wed"]]]);
  });

  it("without it, each class runs its own number, and assign keeps every session", async () => {
    const host = hostWith();
    host.publish("programs.program", "rec_three");
    const out = await next(host, { programId: "rec_three", startDate: "2027-01-04" });
    expect(out.sessions).toBe(6);
    const today = await host.runTool<{ sessions: { number: number; series: string[] }[] }>(
      "classToday",
      { classTypeId: "rec_bb", date: "2027-01-06" },
      { caller: STAFF },
    );
    expect(today.sessions.map((s) => [s.number, s.series])).toEqual([[2, ["wed"]]]);
  });

  it("turned on and published again, a running program's weeks to come drop to session 1", async () => {
    const host = hostWith();
    host.publish("programs.program", "rec_three");
    const out = await next(host, { programId: "rec_three", startDate: "2027-01-04" });
    const program = host.records.get("programs.program")?.get("rec_three") as Record<
      string,
      unknown
    >;
    program.sameSession = true;
    host.publish("programs.program", "rec_three");
    at("2027-01-12");
    const refreshed = await host.runTool<{ staleSessionIds: string[] }>(
      "classRefresh",
      { programId: "rec_three" },
      { caller: STAFF },
    );
    expect(refreshed.staleSessionIds).toHaveLength(2);
    deleteNamed(host, refreshed);
    expect(sessionsOf(host, out.assignmentId).map((s) => [s.week, s.number])).toEqual([
      [1, 1],
      [1, 2],
      [1, 3],
      [2, 1],
    ]);
    expect(host.records.get("programs.assignment")?.get(out.assignmentId)?.sameSession).toBe(true);
  });

  it("assign queues a program with it on the same way", async () => {
    const host = hostWith();
    const program = host.records.get("programs.program")?.get("rec_three") as Record<
      string,
      unknown
    >;
    program.sameSession = true;
    host.publish("programs.program", "rec_three");
    const out = await host.runTool<{ assignmentId: string; sessions: number }>(
      "assign",
      { programId: "rec_three", classTypeId: "rec_bb", startDate: "2027-01-04" },
      { caller: STAFF },
    );
    expect(out.sessions).toBe(2);
    expect(host.records.get("programs.assignment")?.get(out.assignmentId)?.sameSession).toBe(true);
  });
});

describe("Next session every class: sessions in turn (ADR 1680)", () => {
  const fourInTurn = (host: Host, more: Record<string, unknown> = {}) => {
    const program = host.records.get("programs.program")?.get("rec_three") as Record<
      string,
      unknown
    >;
    const week = threeAWeek().weeks[0]?.sessions ?? [];
    program.layout = { weeks: [{ sessions: [...week, session("Light", press, 3)] }] };
    program.inTurn = true;
    Object.assign(program, more);
    host.publish("programs.program", "rec_three");
  };
  const short = (s: Record<string, unknown>) => String(s.name).replace(/^Barbell basics \d · /, "");

  it("four sessions over three classes a week: each class takes the next, for four weeks", async () => {
    const host = hostWith();
    fourInTurn(host);
    const out = await next(host, { programId: "rec_three", startDate: "2027-01-04" });
    expect(out.sessions).toBe(12);
    expect(out.endDate).toBe("2027-01-31");
    const made = sessionsOf(host, out.assignmentId);
    expect(made.map((s) => [s.week, s.number])).toEqual(
      [1, 2, 3, 4].flatMap((w) => [1, 2, 3].map((n) => [w, n])),
    );
    expect(made.map(short)).toEqual([
      ...["Squat", "Press", "Both"],
      ...["Light", "Squat", "Press"],
      ...["Both", "Light", "Squat"],
      ...["Press", "Both", "Light"],
    ]);
    expect(host.records.get("programs.assignment")?.get(out.assignmentId)?.inTurn).toBe(true);
    // Wednesday of week 2 names session 2, which that week is the list's first again.
    const today = await host.runTool<{ sessions: { number: number; series: string[] }[] }>(
      "classToday",
      { classTypeId: "rec_bb", date: "2027-01-13" },
      { caller: STAFF },
    );
    expect(today.sessions.map((s) => [s.number, s.series])).toEqual([[2, ["wed"]]]);
    const q = await queue(host, "2027-01-13");
    expect(q.series.map((s) => [s.seriesId, s.number, s.runs])).toEqual([
      ["mon", 1, true],
      ["wed", 2, true],
      ["fri", 3, true],
    ]);
  });

  it("assign queues it the same way", async () => {
    const host = hostWith();
    fourInTurn(host);
    const out = await host.runTool<{ assignmentId: string; sessions: number; endDate: string }>(
      "assign",
      { programId: "rec_three", classTypeId: "rec_bb", startDate: "2027-01-04" },
      { caller: STAFF },
    );
    expect(out.sessions).toBe(12);
    expect(out.endDate).toBe("2027-01-31");
    expect(sessionsOf(host, out.assignmentId).slice(3, 6).map(short)).toEqual([
      "Light",
      "Squat",
      "Press",
    ]);
  });

  it("turned on and published again, the weeks to come are dealt in turn", async () => {
    const host = hostWith();
    host.publish("programs.program", "rec_three");
    const out = await next(host, { programId: "rec_three", startDate: "2027-01-04" });
    fourInTurn(host);
    // The Monday of week 2, before its first class: 5 in the morning in Sydney.
    at("2027-01-11");
    vi.setSystemTime(new Date("2027-01-10T18:00:00Z"));
    await host.runTool("classRefresh", { programId: "rec_three" }, { caller: STAFF });
    const made = sessionsOf(host, out.assignmentId);
    // Week 1 stays as it ran; week 2 on is the list in turn.
    expect(made.slice(0, 3).map(short)).toEqual(["Squat", "Press", "Both"]);
    expect(made.slice(3, 6).map(short)).toEqual(["Light", "Squat", "Press"]);
    expect(host.records.get("programs.assignment")?.get(out.assignmentId)?.inTurn).toBe(true);
  });

  it("a class added after it is queued moves nothing: the entry keeps the numbers it was dealt over", async () => {
    const host = hostWith();
    fourInTurn(host);
    const out = await next(host, { programId: "rec_three", startDate: "2027-01-04" });
    const entry = () =>
      host.records.get("programs.assignment")?.get(out.assignmentId) as Record<string, unknown>;
    expect(entry().turnNumbers).toBe("1,2,3");
    const before = sessionsOf(host, out.assignmentId).map((s) => ({ ...s }));
    // Week 1 has run. A fourth weekly class joins the timetable, naming session 4, and the
    // program is published again with a word changed.
    host.records.get("bookings.series")?.set("sun", series("sun", "rec_bb", ["sun"], 4) as never);
    const program = host.records.get("programs.program")?.get("rec_three") as Record<
      string,
      unknown
    >;
    program.title = "Three days, again";
    host.publish("programs.program", "rec_three");
    at("2027-01-13");
    const refreshed = await host.runTool<{
      refreshed: { endDate: string; sessions: number }[];
      staleSessionIds: string[];
    }>("classRefresh", { programId: "rec_three" }, { caller: STAFF });
    expect(refreshed.staleSessionIds).toEqual([]);
    expect(refreshed.refreshed.map((r) => [r.endDate, r.sessions])).toEqual([["2027-01-31", 12]]);
    expect(entry().turnNumbers).toBe("1,2,3");
    const after = sessionsOf(host, out.assignmentId);
    // The same twelve, in the same turn; week 1, already run, is not written again.
    expect(after.map((s) => [s.week, s.number, short(s)])).toEqual(
      before.map((s) => [s.week, s.number, short(s)]),
    );
    expect(after.slice(0, 3)).toEqual(before.slice(0, 3));
    // The new class names a number this entry has no session for, as with any program.
    const q = await queue(host, "2027-01-13");
    expect(q.series.find((s) => s.seriesId === "sun")).toMatchObject({ number: 4, runs: false });
    // Queued again, the program is dealt over the timetable as it is then: four slots, one week.
    const again = await host.runTool<{ assignmentId: string; sessions: number }>(
      "assign",
      { programId: "rec_three", classTypeId: "rec_bb", startDate: "2027-02-01" },
      { caller: STAFF },
    );
    expect(again.sessions).toBe(4);
    expect(host.records.get("programs.assignment")?.get(again.assignmentId)?.turnNumbers).toBe(
      "1,2,3,4",
    );
  });

  it("a class that ends after it is queued moves nothing either", async () => {
    const host = hostWith();
    fourInTurn(host);
    const out = await next(host, { programId: "rec_three", startDate: "2027-01-04" });
    const before = sessionsOf(host, out.assignmentId).map((s) => [s.week, s.number, short(s)]);
    (host.records.get("bookings.series")?.get("fri") as Record<string, unknown>).state = "ended";
    const program = host.records.get("programs.program")?.get("rec_three") as Record<
      string,
      unknown
    >;
    program.title = "Three days, again";
    host.publish("programs.program", "rec_three");
    at("2027-01-13");
    const refreshed = await host.runTool<{
      refreshed: { endDate: string; sessions: number }[];
      staleSessionIds: string[];
    }>("classRefresh", { programId: "rec_three" }, { caller: STAFF });
    expect(refreshed.staleSessionIds).toEqual([]);
    expect(refreshed.refreshed.map((r) => [r.endDate, r.sessions])).toEqual([["2027-01-31", 12]]);
    expect(sessionsOf(host, out.assignmentId).map((s) => [s.week, s.number, short(s)])).toEqual(
      before,
    );
  });

  it("dealt again, a session that has had its class or holds a logged set stays as it was run", async () => {
    const host = hostWith();
    fourInTurn(host);
    const out = await next(host, { programId: "rec_three", startDate: "2027-01-04" });
    const week2 = () => sessionsOf(host, out.assignmentId).filter((s) => s.week === 2);
    expect(week2().map(short)).toEqual(["Light", "Squat", "Press"]);
    const [monday, wednesday] = week2().map((s) => ({ ...s }));
    // Wednesday of week 2: Monday's class has been held, and a member has logged a set in
    // Wednesday's session.
    if (!host.records.has("programs.log")) host.records.set("programs.log", new Map());
    host.records.get("programs.log")?.set("rec_log", {
      id: "rec_log",
      session: wednesday?.id,
      date: "2027-01-13",
    } as never);
    // The coach turns the list round and publishes.
    const program = host.records.get("programs.program")?.get("rec_three") as Record<
      string,
      unknown
    >;
    const list = (program.layout as Layout).weeks[0]?.sessions ?? [];
    program.layout = { weeks: [{ sessions: [...list].reverse() }] };
    host.publish("programs.program", "rec_three");
    at("2027-01-13");
    const refreshed = await host.runTool<{ staleSessionIds: string[] }>(
      "classRefresh",
      { programId: "rec_three" },
      { caller: STAFF },
    );
    expect(refreshed.staleSessionIds).toEqual([]);
    // The new deal gives week 2 Squat, Light, Both: only Friday's, still to come, takes it.
    expect(week2().map(short)).toEqual(["Light", "Squat", "Both"]);
    expect(week2()[0]).toEqual(monday);
    expect(week2()[1]).toEqual(wednesday);
    // Week 1 is as it ran, and week 3 on is the new deal.
    const all = sessionsOf(host, out.assignmentId);
    expect(all.slice(0, 3).map(short)).toEqual(["Squat", "Press", "Both"]);
    expect(all.slice(6, 9).map(short)).toEqual(["Press", "Squat", "Light"]);
  });

  it("published again at midday, a class of that morning keeps the session it ran", async () => {
    const host = hostWith();
    fourInTurn(host);
    const out = await next(host, { programId: "rec_three", startDate: "2027-01-04" });
    const week2 = () => sessionsOf(host, out.assignmentId).filter((s) => s.week === 2);
    const [monday, wednesday] = week2().map((s) => ({ ...s }));
    const program = host.records.get("programs.program")?.get("rec_three") as Record<
      string,
      unknown
    >;
    const list = (program.layout as Layout).weeks[0]?.sessions ?? [];
    program.layout = { weeks: [{ sessions: [...list].reverse() }] };
    host.publish("programs.program", "rec_three");
    // Wednesday of week 2, and nobody has logged a set.
    at("2027-01-13");
    await host.runTool("classRefresh", { programId: "rec_three" }, { caller: STAFF });
    expect(week2().map(short)).toEqual(["Light", "Squat", "Both"]);
    expect(week2()[0]).toEqual(monday);
    expect(week2()[1]).toEqual(wednesday);
    // Published again before Friday's class that day, Friday takes the new deal too; after it, not.
    program.layout = { weeks: [{ sessions: list }] };
    host.publish("programs.program", "rec_three");
    vi.setSystemTime(new Date("2027-01-14T18:00:00Z"));
    await host.runTool("classRefresh", { programId: "rec_three" }, { caller: STAFF });
    expect(week2().map(short)).toEqual(["Light", "Squat", "Press"]);
    program.layout = { weeks: [{ sessions: [...list].reverse() }] };
    host.publish("programs.program", "rec_three");
    vi.setSystemTime(new Date("2027-01-15T02:00:00Z"));
    await host.runTool("classRefresh", { programId: "rec_three" }, { caller: STAFF });
    expect(week2().map(short)).toEqual(["Light", "Squat", "Press"]);
  });

  const dated = (host: Host, values: Record<string, unknown>) => {
    if (!host.records.has("bookings.class")) host.records.set("bookings.class", new Map());
    host.records
      .get("bookings.class")
      ?.set(String(values.id), { classType: "rec_bb", ...values } as never);
  };
  const ranOn = async (host: Host, date: string, classId?: string) =>
    (
      await host.runTool<{ sessions: { number: number; name: string }[] }>(
        "classToday",
        { classTypeId: "rec_bb", date, ...(classId ? { classId } : {}) },
        { caller: STAFF },
      )
    ).sessions.map((s) => [s.number, short(s)]);

  it("a class cancelled for one date moves no other class's session", async () => {
    const host = hostWith();
    fourInTurn(host);
    const out = await next(host, { programId: "rec_three", startDate: "2027-01-04" });
    const before = sessionsOf(host, out.assignmentId).map((s) => [s.week, s.number, short(s)]);
    // Wednesday of week 2 is cancelled.
    dated(host, {
      id: "cls_wed",
      series: "wed",
      startsAt: "2027-01-13T07:00:00.000Z",
      state: "cancelled",
    });
    const program = host.records.get("programs.program")?.get("rec_three") as Record<
      string,
      unknown
    >;
    program.title = "Three days, again";
    host.publish("programs.program", "rec_three");
    at("2027-01-12");
    const refreshed = await host.runTool<{ staleSessionIds: string[] }>(
      "classRefresh",
      { programId: "rec_three" },
      { caller: STAFF },
    );
    expect(refreshed.staleSessionIds).toEqual([]);
    expect(sessionsOf(host, out.assignmentId).map((s) => [s.week, s.number, short(s)])).toEqual(
      before,
    );
    // Friday runs what it would have, and the session Wednesday missed is not handed on.
    expect(await ranOn(host, "2027-01-15")).toEqual([[3, "Press"]]);
    expect(await ranOn(host, "2027-01-18")).toEqual([[1, "Both"]]);
  });

  it("a class moved to another day that week runs its own session there, and no other moves", async () => {
    const host = hostWith();
    fourInTurn(host);
    const out = await next(host, { programId: "rec_three", startDate: "2027-01-04" });
    const before = sessionsOf(host, out.assignmentId).map((s) => [s.week, s.number, short(s)]);
    // Wednesday's class of week 2 is held on the Thursday.
    dated(host, { id: "cls_wed", series: "wed", startsAt: "2027-01-14T07:00:00.000Z" });
    at("2027-01-12");
    expect(await ranOn(host, "2027-01-14", "cls_wed")).toEqual([[2, "Squat"]]);
    expect(await ranOn(host, "2027-01-15")).toEqual([[3, "Press"]]);
    expect(sessionsOf(host, out.assignmentId).map((s) => [s.week, s.number, short(s)])).toEqual(
      before,
    );
  });

  it("with Same session every day on too, every class runs session 1", async () => {
    const host = hostWith();
    fourInTurn(host, { sameSession: true });
    const out = await next(host, { programId: "rec_three", startDate: "2027-01-04" });
    expect(out.sessions).toBe(1);
    expect(host.records.get("programs.assignment")?.get(out.assignmentId)?.inTurn).not.toBe(true);
  });
});

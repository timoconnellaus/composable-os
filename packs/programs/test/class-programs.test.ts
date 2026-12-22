// Class programs follow the timetable (stage 93 step 20, ADR 1290) and the builder's data (step
// 21, ADR 1300), against the SDK's test host: numbered sessions, each weekly class running the
// number its series names, a class type's queue of programs from a start week, the one-off move of
// programs written with weekdays, the gym's phases, saved warm-ups, block kinds, a card's two
// notes, and a class program refusing a load. The real host's seam is apps/runner/test.
import { redactDocument, validateDocument } from "@composable-os/sdk";
import { createTestHost } from "@composable-os/sdk/testing";
import { describe, expect, it } from "vitest";
import { emptyBlockWords } from "../client/class-builder.ts";
import programs from "../index.ts";
import {
  classProblems,
  type EmptyBlock,
  emptyBlocks,
  LAYOUT_SCHEMA,
  type Layout,
  SESSION_PLAN_SCHEMA,
  type Session,
  weekProblems,
  weeksAsRun,
} from "../layout.ts";
import { layoutOf } from "../program-data.ts";
import {
  classSessionCounts,
  numberedLayout,
  type SeriesShape,
  seriesNumbers,
  sessionLabel,
  weekdayOf,
} from "../timetable.ts";

const STAFF = { kind: "staff", userId: "usr_coach", name: "Coach Sam" } as const;
const TV = { caller: { kind: "device", deviceId: "dev_tv", name: "Floor" } as never };
const BOOKINGS = { knownObjects: ["bookings.classtype", "bookings.series", "bookings.class"] };

const press = "rec_press";
const hollow = "rec_hollow";
const squat = "rec_squat";

/** A session of one card, its exercise doing `reps`, with a note for members and one for coaches. */
const session = (name: string | undefined, exercise: string, reps: number): Session => ({
  ...(name ? { name } : {}),
  blocks: [
    {
      label: "A",
      format: { kind: "rounds", rounds: 3, rest: 60 },
      items: [
        {
          kind: "all",
          label: "A1",
          exercises: [
            {
              exercise,
              sets: [{ kind: "reps", reps, rpe: 7 }],
              note: "Slow on the way down",
              coachNote: { text: "Watch Sam's left shoulder" },
            },
          ],
        },
      ],
    },
  ],
});

/** Handstands: three sessions a week (press, balance, press), two weeks of one phase. */
function handstands(): Layout {
  return {
    weeks: [
      {
        sessions: [
          session("Press day", press, 5),
          session("Balance", hollow, 20),
          session(undefined, press, 6),
        ],
      },
      { repeat: true, sessions: [] },
    ],
    phases: [{ phase: "rec_base", from: 1, to: 2 }],
  };
}

/** Bodyweight: one session a week, four weeks. */
function bodyweight(reps = 10): Layout {
  return {
    weeks: Array.from({ length: 4 }, () => ({ sessions: [session(undefined, squat, reps)] })),
  };
}

const series = (
  id: string,
  classType: string,
  weekdays: string[],
  sessionNumber?: number,
): { id: string } & Record<string, unknown> => ({
  id,
  title: id,
  classType,
  weekdays,
  time: "18:00",
  firstDate: "2026-01-05",
  state: "active",
  ...(sessionNumber ? { "programs.sessionNumber": sessionNumber } : {}),
});

type UsedBy = { id: string; title: string | null; where: string[] }[];

function hostWith(
  extra: Record<string, ({ id: string } & Record<string, unknown>)[]> = {},
  usedBy: UsedBy = [],
) {
  return createTestHost(programs, {
    validate: BOOKINGS,
    records: {
      "programs.exercise": [
        { id: press, name: "Pike press", measure: "reps" },
        { id: hollow, name: "Hollow hold", measure: "hold" },
        { id: squat, name: "Air squat", measure: "reps" },
      ],
      "programs.phase": [
        { id: "rec_base", name: "Base", colour: "sky" },
        { id: "rec_build", name: "Build", colour: "emerald" },
      ],
      "programs.program": [
        { id: "rec_hs", title: "Handstands, term 1", kind: "class", layout: handstands() },
        { id: "rec_bw", title: "Bodyweight A", kind: "class", layout: bodyweight(10) },
        { id: "rec_bw2", title: "Bodyweight B", kind: "class", layout: bodyweight(12) },
      ],
      "bookings.classtype": [
        { id: "rec_handstands", name: "Handstands" },
        { id: "rec_bodyweight", name: "Bodyweight" },
      ],
      "bookings.series": [
        series("tue", "rec_handstands", ["tue"]),
        series("thu", "rec_handstands", ["thu"], 2),
        series("sat", "rec_handstands", ["sat"], 3),
        series("sun", "rec_handstands", ["sun"], 4),
        series("bw", "rec_bodyweight", ["mon", "wed", "fri"]),
      ],
      person: [{ id: "per_ada", displayName: "Ada" }],
      ...extra,
    },
    operations: {
      "person.get": (input) => ({ id: input.id, displayName: "Ada" }),
      // What holds a record, as the host reads it (ADR 1340): here only what a test says.
      "record.usedBy": () => ({ usedBy }),
    },
  });
}

type Today = {
  sessions: { id: string; number: number; label: string; series: string[]; date: string }[];
  missing: { seriesId: string; number: number }[];
};

async function queued(
  host: ReturnType<typeof hostWith>,
  programId: string,
  classTypeId: string,
  startDate: string,
  more: Record<string, unknown> = {},
) {
  host.publish("programs.program", programId);
  return host.runTool<{
    assignmentId: string;
    sessions: number;
    weekly: boolean;
    shortened: unknown;
  }>("assign", { programId, classTypeId, startDate, ...more }, { caller: STAFF });
}

describe("the layout (steps 20 and 21)", () => {
  it("the manifest passes the contract with the series field, phases and warm-ups", () => {
    const host = createTestHost(programs, { validate: BOOKINGS });
    expect(host.issues).toEqual([]);
    expect(host.manifest.fields?.["bookings.series"]?.sessionNumber).toMatchObject({
      type: "number",
    });
  });

  it("takes numbered sessions with optional names, phases, repeats, block kinds and the new sets", () => {
    const layout: Layout = {
      ...handstands(),
      weeks: [
        {
          sessions: [
            {
              warmup: { saved: "rec_warm" },
              blocks: [
                {
                  label: "A",
                  format: { kind: "intervals", rounds: 8, work: 20, rest: 10 },
                  items: [
                    {
                      kind: "all",
                      label: "A1",
                      exercises: [
                        {
                          exercise: squat,
                          eachSide: true,
                          byRound: true,
                          sets: [
                            { kind: "distance", metres: 30 },
                            { kind: "max", of: "reps", rpe: 9 },
                            { kind: "reps", reps: 5, percent: 70, tempo: "3010" },
                          ],
                        },
                      ],
                    },
                  ],
                },
              ],
            },
          ],
        },
        { repeat: true, sessions: [] },
      ],
    };
    expect(validateDocument(LAYOUT_SCHEMA, layout)).toMatchObject({ ok: true });
    expect(weekProblems(layout)).toEqual([]);
    // A repeat runs its phase's first week.
    expect(weeksAsRun(layout)[1]?.sessions).toEqual(layout.weeks[0]?.sessions);
    // A block's kind needs its settings.
    const broken = structuredClone(layout);
    (broken.weeks[0]?.sessions[0]?.blocks[0] as { format: unknown }).format = { kind: "amrap" };
    expect(validateDocument(LAYOUT_SCHEMA, broken).ok).toBe(false);
  });

  it("finds a repeat outside a phase, a repeat with sessions and phases that share a week", () => {
    expect(
      weekProblems({
        weeks: [
          { sessions: [] },
          { repeat: true, sessions: [session("x", squat, 1)] },
          { repeat: true, sessions: [] },
        ],
        phases: [
          { phase: "a", from: 1, to: 2 },
          { phase: "b", from: 2, to: 2 },
        ],
      }).map((p) => p.path),
    ).toEqual(["phases.1", "weeks.1.sessions", "weeks.2"]);
  });

  it("a class program refuses a weekday and a load; % of best and RPE stay", () => {
    const layout = bodyweight();
    expect(classProblems(layout)).toEqual([]);
    const s = layout.weeks[0]?.sessions[0] as Session;
    s.day = 2;
    const card = s.blocks[0]?.items[0] as { exercises: { sets: { load?: number }[] }[] };
    (card.exercises[0]?.sets[0] as { load?: number }).load = 20;
    expect(classProblems(layout).map((p) => p.path)).toEqual([
      "weeks.0.sessions.0.day",
      "weeks.0.sessions.0.blocks.0.items.0.exercises.0.sets.0.load",
    ]);
  });

  it("a coach's note is private: the seam's redaction leaves it out, the note members see stays", () => {
    const plan = session("Press day", press, 5);
    const open = redactDocument(SESSION_PLAN_SCHEMA, plan) as Session;
    const card = open.blocks[0]?.items[0] as unknown as { exercises: Record<string, unknown>[] };
    expect(card.exercises[0]?.note).toBe("Slow on the way down");
    expect(card.exercises[0]).not.toHaveProperty("coachNote");
  });
});

describe("programSave for class programs", () => {
  it("refuses a weekday and a load on a class program, and names the gym's phases by name", async () => {
    const host = hostWith();
    const save = (program: Record<string, unknown>) =>
      host.runTool<{ outcome: string; problems: { path: string }[] }>(
        "programSave",
        { program, dryRun: true },
        { caller: STAFF },
      );
    const ok = await save({
      title: "Engine",
      kind: "class",
      phases: [{ phase: "base", from: 1, to: 2 }],
      weeks: [
        {
          sessions: [
            {
              name: "Engine",
              blocks: [
                {
                  label: "A",
                  format: { kind: "everyMinute", every: 2, minutes: 12 },
                  items: [
                    {
                      label: "A1",
                      exercises: [
                        {
                          exercise: "Air squat",
                          sets: [{ kind: "max", of: "reps", rpe: 8 }],
                          coachNote: "Keep it honest",
                          eachSide: true,
                        },
                      ],
                    },
                  ],
                },
              ],
            },
          ],
        },
        { repeat: true, sessions: [] },
      ],
    });
    expect(ok).toMatchObject({ outcome: "created", problems: [] });
    const bad = await save({
      title: "Old style",
      kind: "class",
      weeks: [
        {
          sessions: [
            {
              name: "Monday",
              day: 1,
              blocks: [
                {
                  label: "A",
                  items: [
                    {
                      label: "A1",
                      exercises: [
                        { exercise: "Air squat", sets: [{ kind: "reps", reps: 5, load: 20 }] },
                      ],
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
    });
    expect(bad.outcome).toBe("invalid");
    expect(bad.problems.map((p) => p.path)).toEqual([
      "weeks.0.sessions.0.day",
      "weeks.0.sessions.0.blocks.0.items.0.exercises.0.sets.0.load",
    ]);
    // A client program may still date its sessions and carry kilograms.
    const client = await save({
      title: "Ada's",
      kind: "client",
      weeks: [
        {
          sessions: [
            {
              day: 1,
              blocks: [
                {
                  label: "A",
                  items: [
                    {
                      label: "A1",
                      exercises: [
                        { exercise: "Air squat", sets: [{ kind: "reps", reps: 5, load: 20 }] },
                      ],
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
    });
    expect(client.problems).toEqual([]);
  });

  it("reads the new parts back as data, the same as saved", async () => {
    const host = hostWith();
    const program = {
      title: "Round trip",
      kind: "class" as const,
      phases: [{ phase: "rec_base", from: 1, to: 1 }],
      weeks: [
        {
          sessions: [
            {
              name: "Press day",
              blocks: [
                {
                  label: "A",
                  format: { kind: "ladder" as const, from: 1, to: 10, step: 1 },
                  items: [
                    {
                      label: "A1",
                      exercises: [
                        {
                          exercise: press,
                          sets: [{ kind: "distance" as const, metres: 30, rpe: 6 }],
                          byRound: true,
                          coachNote: "Spot the last rung",
                        },
                      ],
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
    };
    const saved = await host.runTool<{ programId: string }>(
      "programSave",
      { program },
      { caller: STAFF },
    );
    const back = await host.runTool<{ program: unknown }>(
      "programGet",
      { programId: saved.programId },
      { caller: STAFF },
    );
    expect(back.program).toEqual(program);
  });
});

describe("a class type's queue (step 20)", () => {
  it("a one-session program runs the same session at every class of its class type that week", async () => {
    const host = hostWith();
    const out = await queued(host, "rec_bw", "rec_bodyweight", "2027-01-04");
    expect(out).toMatchObject({ weekly: true, sessions: 4, shortened: null });
    for (const date of ["2027-01-04", "2027-01-06", "2027-01-08"]) {
      const today = await host.runTool<Today>(
        "classToday",
        { classTypeId: "rec_bodyweight", date },
        { caller: STAFF },
      );
      expect(today.sessions).toHaveLength(1);
      expect(today.sessions[0]).toMatchObject({
        number: 1,
        label: "Bodyweight",
        series: ["bw"],
        date,
      });
    }
    // No class on a Tuesday: no session runs.
    const tuesday = await host.runTool<Today>(
      "classToday",
      { classTypeId: "rec_bodyweight", date: "2027-01-05" },
      { caller: STAFF },
    );
    expect(tuesday.sessions).toEqual([]);
  });

  it("a three-session program runs 1, 2 or 3 as each series says; a number the week lacks runs none", async () => {
    const host = hostWith();
    await queued(host, "rec_hs", "rec_handstands", "2027-01-04");
    const on = async (date: string, seriesId?: string) =>
      host.runTool<Today>(
        "classToday",
        { classTypeId: "rec_handstands", date, ...(seriesId ? { seriesId } : {}) },
        { caller: STAFF },
      );
    expect((await on("2027-01-05")).sessions.map((s) => [s.number, s.label])).toEqual([
      [1, "Handstands 1 · Press day"],
    ]);
    expect((await on("2027-01-07")).sessions.map((s) => s.label)).toEqual([
      "Handstands 2 · Balance",
    ]);
    // The repeated week runs week 1's sessions.
    expect((await on("2027-01-16")).sessions.map((s) => s.label)).toEqual(["Handstands 3"]);
    // Sunday's class names session 4: none.
    const sunday = await on("2027-01-10");
    expect(sunday.sessions).toEqual([]);
    expect(sunday.missing).toEqual([{ seriesId: "sun", title: "sun", number: 4 }]);
    // Asked for by its weekly class.
    expect((await on("2027-01-07", "thu")).sessions.map((s) => s.number)).toEqual([2]);
    // The class type's programs page lists the queue and the class with no session.
    const page = await host.runTool<{
      current: { title: string } | null;
      week: number;
      sessionsInWeek: number;
      missing: { seriesId: string }[];
      series: { seriesId: string; number: number; runs: boolean; named: boolean }[];
    }>("classQueue", { classTypeId: "rec_handstands", date: "2027-01-12" }, { caller: STAFF });
    expect(page).toMatchObject({
      current: { title: "Handstands, term 1 for Handstands" },
      week: 2,
      sessionsInWeek: 3,
    });
    expect(page.missing.map((m) => m.seriesId)).toEqual(["sun"]);
    expect(page.series.find((s) => s.seriesId === "tue")).toMatchObject({
      number: 1,
      named: false,
      runs: true,
    });
  });

  it("queuing a second program from a later week switches the classes over that week; two never share a week", async () => {
    const host = hostWith();
    await queued(host, "rec_bw", "rec_bodyweight", "2027-01-04");
    // Starting inside the first's weeks is refused, unless it ends the first the week before.
    await expect(queued(host, "rec_bw2", "rec_bodyweight", "2027-01-18")).rejects.toMatchObject({
      code: "invalid_input",
    });
    const second = await queued(host, "rec_bw2", "rec_bodyweight", "2027-01-18", {
      cutShort: true,
    });
    expect(second.shortened).toMatchObject({ endDate: "2027-01-17" });
    const reps = async (date: string) => {
      const today = await host.runTool<{ sessions: { plan: Session }[] }>(
        "classToday",
        { classTypeId: "rec_bodyweight", date },
        { caller: STAFF },
      );
      const card = today.sessions[0]?.plan.blocks[0]?.items[0] as {
        exercises: { sets: { reps: number }[] }[];
      };
      return card.exercises[0]?.sets[0]?.reps;
    };
    expect(await reps("2027-01-13")).toBe(10);
    expect(await reps("2027-01-20")).toBe(12);
    // A program already queued from a later week is never cut.
    await expect(
      queued(host, "rec_bw", "rec_bodyweight", "2027-01-11", { cutShort: true }),
    ).rejects.toMatchObject({ code: "invalid_input" });
    // A class program starts on a Monday.
    await expect(queued(host, "rec_bw", "rec_bodyweight", "2027-03-03")).rejects.toMatchObject({
      code: "invalid_input",
    });
  });

  it("logs a set on a queued session with the class's date: each day's class its own", async () => {
    const host = hostWith();
    await queued(host, "rec_bw", "rec_bodyweight", "2027-01-04");
    const today = await host.runTool<Today>(
      "classToday",
      { classTypeId: "rec_bodyweight", date: "2027-01-06" },
      { caller: STAFF },
    );
    const sessionId = today.sessions[0]?.id as string;
    const log = (date: string, reps: number) =>
      host.runTool<{ id: string }>(
        "logAdd",
        { sessionId, item: "A1", setNumber: 1, actual: { reps }, personId: "per_ada", date },
        { caller: STAFF },
      );
    const monday = await log("2027-01-04", 9);
    const wednesday = await log("2027-01-06", 10);
    expect(monday.id).not.toBe(wednesday.id);
    const rows = [...(host.records.get("programs.log")?.values() ?? [])] as unknown as {
      date: string;
      setKey: string;
    }[];
    expect(rows.map((r) => r.date).sort()).toEqual(["2027-01-04", "2027-01-06"]);
    // A date outside the session's week is refused.
    await expect(log("2027-01-12", 8)).rejects.toMatchObject({ code: "invalid_input" });
    // The session read for a day has that day's sets.
    const read = await host.runTool<{ logged: unknown[] }>(
      "sessionGet",
      { sessionId, personId: "per_ada", date: "2027-01-06" },
      { caller: STAFF },
    );
    expect(read.logged).toHaveLength(1);
  });

  it("takes back a set of one day's class only: another day's set of the session is kept", async () => {
    const host = hostWith();
    await queued(host, "rec_bw", "rec_bodyweight", "2027-01-04");
    const today = await host.runTool<Today>(
      "classToday",
      { classTypeId: "rec_bodyweight", date: "2027-01-06" },
      { caller: STAFF },
    );
    const sessionId = today.sessions[0]?.id as string;
    const set = { sessionId, item: "A1", setNumber: 1, personId: "per_ada" };
    const log = (date: string, reps: number) =>
      host.runTool<{ id: string; exercise: string }>(
        "logAdd",
        { ...set, actual: { reps }, date },
        { caller: STAFF },
      );
    const monday = await log("2027-01-04", 9);
    await log("2027-01-06", 10);
    // Wednesday's set is un-ticked: Monday's, the same set of the same session, stays.
    expect(
      await host.runTool(
        "logRemove",
        { ...set, exerciseId: monday.exercise, date: "2027-01-06" },
        { caller: STAFF },
      ),
    ).toEqual({ removed: 1, waiting: 0 });
    const left = [...(host.records.get("programs.log")?.values() ?? [])] as unknown as {
      date: string;
    }[];
    expect(left.map((r) => r.date)).toEqual(["2027-01-04"]);
    // With no date, the latest day's set is the one taken back: Friday's here, Monday's kept.
    await log("2027-01-08", 11);
    expect(
      await host.runTool("logRemove", { ...set, exerciseId: monday.exercise }, { caller: STAFF }),
    ).toEqual({ removed: 1, waiting: 0 });
    const kept = [...(host.records.get("programs.log")?.values() ?? [])] as unknown as {
      date: string;
    }[];
    expect(kept.map((r) => r.date)).toEqual(["2027-01-04"]);
    // A day with no such set changes nothing.
    expect(
      await host.runTool(
        "logRemove",
        { ...set, exerciseId: monday.exercise, date: "2027-01-06" },
        { caller: STAFF },
      ),
    ).toEqual({ removed: 0, waiting: 0 });
  });

  it("the TV shows a queued class's session, with no coach's note", async () => {
    const host = hostWith();
    await queued(host, "rec_hs", "rec_handstands", "2027-01-04");
    const list = await host.runTool<{ classTypes: { id: string }[] }>(
      "screenClass",
      { date: "2027-01-07" },
      TV,
    );
    expect(list.classTypes.map((c) => c.id)).toEqual(["rec_handstands"]);
    const shown = await host.runTool<{ session: { label: string; pages: unknown[] } }>(
      "screenClass",
      { date: "2027-01-07", classTypeId: "rec_handstands", seriesId: "thu" },
      TV,
    );
    expect(shown.session.label).toBe("Handstands 2 · Balance");
    expect(JSON.stringify(shown)).not.toContain("left shoulder");
    expect(JSON.stringify(shown)).toContain("Slow on the way down");
  });

  it("a program written with weekdays is still dated by them until it is moved", async () => {
    const dated: Layout = { weeks: [{ sessions: [{ ...session("Monday", squat, 5), day: 1 }] }] };
    const host = hostWith({
      "programs.program": [{ id: "rec_old", title: "Old", kind: "class", layout: dated }],
    });
    const out = await queued(host, "rec_old", "rec_bodyweight", "2027-01-05");
    expect(out.weekly).toBe(false);
    const today = await host.runTool<Today>(
      "classToday",
      { classTypeId: "rec_bodyweight", date: "2027-01-05" },
      { caller: STAFF },
    );
    expect(today.sessions.map((s) => s.date)).toEqual(["2027-01-05"]);
  });
});

describe("the one-off move (decision 45)", () => {
  const dated = (): Layout => ({
    weeks: [
      {
        sessions: [
          { ...session("Sat", squat, 3), day: 6 },
          { ...session("Tue", press, 5), day: 2 },
          { ...session("Thu", hollow, 20), day: 4 },
        ],
      },
      {
        sessions: [
          { ...session("Tue", press, 6), day: 2 },
          { ...session("Thu", hollow, 25), day: 4 },
        ],
      },
    ],
  });

  it("numbers each week's sessions in weekday order and drops the weekdays", () => {
    const moved = numberedLayout(dated());
    expect(moved.layout.weeks[0]?.sessions.map((s) => s.name)).toEqual(["Tue", "Thu", "Sat"]);
    expect(moved.layout.weeks.flatMap((w) => w.sessions).some((s) => "day" in s)).toBe(false);
    expect([...moved.numbers]).toEqual([
      ["tue", 1],
      ["thu", 2],
      ["sat", 3],
    ]);
    expect(moved.differs).toEqual([]);
    const s = (id: string, weekdays: string[]): SeriesShape => ({
      id,
      title: id,
      classType: "c",
      weekdays,
      time: null,
      firstDate: null,
      lastDate: null,
      state: "active",
      sessionNumber: null,
    });
    expect(
      seriesNumbers([s("a", ["thu"]), s("b", ["tue", "sat"]), s("c", ["mon"])], moved.numbers).map(
        (x) => [x.series.id, x.number, Boolean(x.problem)],
      ),
    ).toEqual([
      ["a", 2, false],
      ["b", null, true],
      ["c", null, true],
    ]);
  });

  it("is a dry run by default; run for real it numbers the working copy and sets the weekly classes", async () => {
    const host = hostWith({
      "programs.program": [
        {
          id: "rec_live",
          title: "Live",
          kind: "class",
          classType: "rec_handstands",
          layout: dated(),
        },
      ],
    });
    const dry = await host.runTool<{
      programs: {
        moved: boolean;
        series: { seriesId: string; to: number | null }[];
        toCheck: string[];
      }[];
    }>("classMove", { programId: "rec_live" }, { caller: STAFF });
    expect(dry.programs[0]?.moved).toBe(false);
    expect(dry.programs[0]?.series.map((x) => [x.seriesId, x.to])).toEqual([
      ["tue", 1],
      ["thu", 2],
      ["sat", 3],
      ["sun", null],
    ]);
    expect(dry.programs[0]?.toCheck.some((c) => c.startsWith("sun"))).toBe(true);
    expect(
      (
        (host.records.get("programs.program")?.get("rec_live") ?? {}) as unknown as {
          layout: Layout;
        }
      ).layout.weeks[0]?.sessions[0]?.day,
    ).toBe(6);
    await host.runTool("classMove", { programId: "rec_live", dryRun: false }, { caller: STAFF });
    const layout = (
      (host.records.get("programs.program")?.get("rec_live") ?? {}) as unknown as { layout: Layout }
    ).layout;
    expect(layout.weeks[0]?.sessions.map((s) => s.name)).toEqual(["Tue", "Thu", "Sat"]);
    const number = (id: string) =>
      ((host.records.get("bookings.series")?.get(id) ?? {}) as unknown as Record<string, unknown>)[
        "programs.sessionNumber"
      ];
    // Tuesday stays empty (it runs 1); Thursday and Saturday keep 2 and 3.
    expect([number("tue"), number("thu"), number("sat"), number("sun")]).toEqual([
      undefined,
      2,
      3,
      4,
    ]);
    // Run again, nothing is left to move.
    const again = await host.runTool<{ programs: { alreadyNumbered: boolean }[] }>(
      "classMove",
      { programId: "rec_live", dryRun: false },
      { caller: STAFF },
    );
    expect(again.programs[0]?.alreadyNumbered).toBe(true);
  });
});

describe("the gym's phases and saved warm-ups (step 21)", () => {
  it("seeds Base, Build, Peak, Deload and Test", () => {
    const seed = programs.objects?.phase?.seed ?? {};
    expect(Object.values(seed).map((p) => p.name)).toEqual([
      "Base",
      "Build",
      "Peak",
      "Deload",
      "Test",
    ]);
  });

  it("deleting a phase in use needs its replacement, which every program then names", async () => {
    const host = hostWith();
    await expect(
      host.runTool("phaseDelete", { phaseId: "rec_base" }, { caller: STAFF }),
    ).rejects.toMatchObject({
      code: "invalid_input",
    });
    const list = await host.runTool<{ phases: { id: string; programs: number }[] }>(
      "phaseList",
      {},
      { caller: STAFF },
    );
    expect(list.phases.find((p) => p.id === "rec_base")?.programs).toBe(1);
    const out = await host.runTool<{ programs: { programId: string }[]; deletePhaseId: string }>(
      "phaseDelete",
      { phaseId: "rec_base", replacementId: "rec_build" },
      { caller: STAFF },
    );
    expect(out.programs.map((p) => p.programId)).toEqual(["rec_hs"]);
    const layout = (
      (host.records.get("programs.program")?.get("rec_hs") ?? {}) as unknown as { layout: Layout }
    ).layout;
    expect(layout.phases).toEqual([{ phase: "rec_build", from: 1, to: 2 }]);
    // The tool deletes nothing (issue #908): the host would hold its delete for an approval. It
    // names the phase, and the person's own call deletes it.
    expect(out.deletePhaseId).toBe("rec_base");
    expect(host.calls.map((c) => c.operation)).not.toContain("record.delete");
    expect(host.records.get("programs.phase")?.has("rec_base")).toBe(true);
  });

  it("deleting a phase a published version in use names is refused before anything is written", async () => {
    const host = hostWith({}, [
      { id: "rec_hs", title: "Handstands, term 1", where: ["working", "current"] },
      { id: "rec_bw", title: "Bodyweight A", where: ["running"] },
    ]);
    await expect(
      host.runTool(
        "phaseDelete",
        { phaseId: "rec_base", replacementId: "rec_build" },
        { caller: STAFF },
      ),
    ).rejects.toMatchObject({
      code: "invalid_input",
      details: {
        reason: "published",
        publishAgain: [{ programId: "rec_hs", title: "Handstands, term 1" }],
        running: [{ programId: "rec_bw", title: "Bodyweight A" }],
      },
    });
    // Nothing written: the working copy still names the phase, and the phase names no replacement.
    const layout = (
      (host.records.get("programs.program")?.get("rec_hs") ?? {}) as unknown as { layout: Layout }
    ).layout;
    expect(layout.phases?.map((p) => p.phase)).toContain("rec_base");
    expect(host.calls.map((c) => c.operation)).not.toContain("record.update");
  });

  it("a saved warm-up is reused by reference, and copied into each session assigned", async () => {
    const withWarmup = bodyweight();
    for (const w of withWarmup.weeks) for (const s of w.sessions) s.warmup = { saved: "rec_warm" };
    const host = hostWith({
      "programs.warmup": [
        { id: "rec_warm", name: "Wrists and shoulders", content: { text: "Wrist circles" } },
      ],
      "programs.program": [{ id: "rec_w", title: "Warm", kind: "class", layout: withWarmup }],
    });
    await queued(host, "rec_w", "rec_bodyweight", "2027-01-04");
    const today = await host.runTool<{ sessions: { plan: Session }[] }>(
      "classToday",
      { classTypeId: "rec_bodyweight", date: "2027-01-04" },
      { caller: STAFF },
    );
    expect(today.sessions[0]?.plan.warmup).toEqual({ saved: "rec_warm", text: "Wrist circles" });
  });

  it("layoutOf names a saved warm-up and a phase by name, and says when it cannot find one", () => {
    const { problems } = layoutOf(
      {
        title: "x",
        kind: "class",
        phases: [{ phase: "Peak", from: 1, to: 1 }],
        weeks: [{ sessions: [{ warmup: { saved: "Hips" }, blocks: [] }] }],
      },
      [],
      [],
      { phases: [{ id: "rec_base", name: "Base" }], warmups: [{ id: "rec_warm", name: "Wrists" }] },
    );
    expect(problems.map((p) => p.path)).toEqual([
      "phases.0.phase",
      "weeks.0.sessions.0.warmup.saved",
    ]);
  });
});

describe("the timetable's words and coverage", () => {
  it("reads Handstands 1 · Press day, and Bodyweight for one a week", () => {
    expect(
      sessionLabel({
        classTypeName: "Handstands",
        number: 1,
        name: "Press day",
        sessionsInWeek: 3,
      }),
    ).toBe("Handstands 1 · Press day");
    expect(sessionLabel({ classTypeName: "Bodyweight", number: 1, sessionsInWeek: 1 })).toBe(
      "Bodyweight",
    );
    expect(weekdayOf("2027-01-04")).toBe("mon");
  });

  it("names each block that holds no exercise: what Publish refuses (stage 100)", () => {
    const layout = handstands();
    expect(emptyBlocks(layout)).toEqual([]);
    const session = layout.weeks[0]?.sessions[1];
    session?.blocks.push({ label: "Z", name: " Core finisher ", items: [] });
    const at = session?.blocks.length ?? 0;
    expect(emptyBlocks(layout)).toEqual([
      {
        week: 1,
        session: 2,
        sessionName: session?.name?.trim() || null,
        block: at,
        label: "Z",
        name: "Core finisher",
      },
    ]);
    expect(emptyBlockWords(emptyBlocks(layout)[0] as EmptyBlock)).toMatch(
      /^Not published: block Z \(Core finisher\) in week 1, .+ has no exercises$/,
    );
    // The schema takes it: a block is empty while it is being written.
    expect(
      validateDocument(LAYOUT_SCHEMA, {
        weeks: [{ sessions: [{ blocks: [{ label: "A", items: [] }] }] }],
      }).ok,
    ).toBe(true);
  });

  it("counts the classes that run each session over four weeks (chart F)", () => {
    const shape = (id: string, weekdays: string[], n: number | null): SeriesShape => ({
      id,
      title: id,
      classType: "c",
      weekdays,
      time: null,
      firstDate: null,
      lastDate: null,
      state: "active",
      sessionNumber: n,
    });
    const counts = classSessionCounts(
      { startDate: "2027-01-04", endDate: "2027-01-17", layout: handstands() },
      [shape("tue", ["tue"], null), shape("thu", ["thu"], 2), shape("sun", ["sun"], 4)],
      "2027-01-04",
    );
    expect(counts).toEqual([
      { week: 1, number: 1, classes: 1 },
      { week: 1, number: 2, classes: 1 },
      { week: 2, number: 1, classes: 1 },
      { week: 2, number: 2, classes: 1 },
    ]);
    // "Same session every day": every class counts at session 1, the Sunday one too, though it
    // names a session the week lacks.
    const same = classSessionCounts(
      {
        startDate: "2027-01-04",
        endDate: "2027-01-17",
        layout: handstands(),
        sameSession: true,
      },
      [shape("tue", ["tue"], null), shape("thu", ["thu"], 2), shape("sun", ["sun"], 4)],
      "2027-01-04",
    );
    expect(same).toEqual([
      { week: 1, number: 1, classes: 3 },
      { week: 2, number: 1, classes: 3 },
    ]);
  });
});

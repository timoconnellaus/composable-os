// The staff side beyond giving access: the assistant's draft of a course (built only from what the
// business already has, and never published), the numbers staff read, and the automation that
// gives a student their training sessions the first time they open a course.
import { validateDocument } from "@composable-os/sdk";
import { createTestHost } from "@composable-os/sdk/testing";
import { describe, expect, it } from "vitest";
import courses from "../index.ts";
import type { Outline } from "../outline.ts";
import { OUTLINE_BESIDE_PROGRAMS } from "./outline-schema.ts";
import { COURSE_ROW, called, inputOf, KNOWN, outline, STAFF, seam } from "./seam.ts";

interface Draft {
  courseId: string;
  title: string;
  sections: number;
  lessons: number;
  videos: string[];
  programs: string[];
  published: boolean;
}

const video = (id: string, name: string, duration?: number) => ({
  object: "media",
  id,
  values: { name, kind: "video", state: "ready", ...(duration ? { duration } : {}) },
});
const library = (...items: ReturnType<typeof video>[]) => ({
  "media.list": () => ({ items, nextCursor: null }),
});
const madeOutline = (host: ReturnType<typeof seam>, id: string) =>
  (host.records.get("courses.course")?.get(id)?.outline ?? { sections: [] }) as Outline;
const noAi = {
  extract: async () => {
    throw new Error("No AI on this deployment");
  },
};

describe("the assistant's draft", () => {
  it("is a working copy at no price yet, with the brief as its summary, and is never published", async () => {
    const host = seam({ operations: library(video("med_a", "Handstand basics.mp4", 300)) });
    const out = await host.runTool<Draft>(
      "draft",
      { brief: "A beginner handstand course" },
      { caller: STAFF },
    );
    expect(out).toMatchObject({ title: "Draft: A beginner handstand course", published: false });
    const row = host.records.get("courses.course")?.get(out.courseId);
    expect(row).toMatchObject({ price: 0, summary: "A beginner handstand course" });
    expect(row).not.toHaveProperty("publishState", "published");
    expect(called(host)).not.toContain("record.publish");
    // Only videos that are ready to play are asked for.
    expect(inputOf(host, "media.list")?.filter).toEqual({
      and: [
        { field: "kind", op: "eq", value: "video" },
        { field: "state", op: "eq", value: "ready" },
      ],
    });
  });

  it("uses the title staff gave", async () => {
    const out = await seam().runTool<Draft>(
      "draft",
      { brief: "Something on wrists", title: "Wrist care" },
      { caller: STAFF },
    );
    expect(out.title).toBe("Wrist care");
  });

  it("puts the videos that match the brief first, names lessons after them and rounds minutes up", async () => {
    const host = seam({
      operations: library(
        video("med_cook", "cooking.mp4", 60),
        video("med_hs", "Handstand wall drills.MOV", 301),
        video("med_none", "untitled"),
      ),
    });
    const out = await host.runTool<Draft>(
      "draft",
      { brief: "Handstand drills against the wall" },
      { caller: STAFF },
    );
    expect(out.videos[0]).toBe("med_hs");
    const lessons = madeOutline(host, out.courseId).sections.flatMap((s) => s.lessons);
    expect(lessons[0]).toEqual({
      kind: "video",
      key: "lesson-1",
      title: "Handstand wall drills",
      video: { media: "med_hs" },
      duration: 6,
    });
    // A video with no length has no minutes made up for it.
    expect(
      lessons.find((l) => l.kind === "video" && l.video?.media === "med_none"),
    ).not.toHaveProperty("duration");
  });

  it("makes as many parts as the AI read from the brief", async () => {
    const items = Array.from({ length: 8 }, (_, i) => video(`med_${i}`, `Clip ${i}.mp4`));
    const host = seam({
      operations: library(...items),
      ai: { extract: async () => ({ sections: 4 }) },
    });
    const out = await host.runTool<Draft>("draft", { brief: "A course" }, { caller: STAFF });
    expect(out).toMatchObject({ sections: 4, lessons: 8 });
    expect(madeOutline(host, out.courseId).sections.map((s) => s.lessons.length)).toEqual([
      2, 2, 2, 2,
    ]);
  });

  it("without AI reads the number of parts from the brief's own words", async () => {
    const items = Array.from({ length: 10 }, (_, i) => video(`med_${i}`, `Clip ${i}.mp4`));
    const host = seam({ operations: library(...items), ai: noAi });
    const out = await host.runTool<Draft>(
      "draft",
      { brief: "A mobility course in 2 parts" },
      { caller: STAFF },
    );
    // Three videos a part at most: six of the ten are used.
    expect(out).toMatchObject({ sections: 2, lessons: 6 });
    expect(out.videos).toHaveLength(6);
  });

  it("without AI or a number in the brief makes three parts", async () => {
    const items = Array.from({ length: 20 }, (_, i) => video(`med_${i}`, `Clip ${i}.mp4`));
    const host = seam({ operations: library(...items), ai: noAi });
    const out = await host.runTool<Draft>("draft", { brief: "Mobility" }, { caller: STAFF });
    expect(out).toMatchObject({ sections: 3, lessons: 9 });
  });

  it("never makes more than twelve parts, whatever the brief asks", async () => {
    const items = Array.from({ length: 60 }, (_, i) => video(`med_${i}`, `Clip ${i}.mp4`));
    const host = seam({ operations: library(...items), ai: noAi });
    const out = await host.runTool<Draft>(
      "draft",
      { brief: "An epic in 40 parts" },
      { caller: STAFF },
    );
    expect(out.sections).toBe(12);
    const made = madeOutline(host, out.courseId);
    expect(validateDocument(OUTLINE_BESIDE_PROGRAMS, made).ok).toBe(true);
  });

  it("adds a training session from a published program, and only a published one", async () => {
    const host = seam({
      programs: [
        { id: "rec_draft_prog", title: "Unfinished", publishState: "draft" },
        { id: "rec_prog", title: "Wall work", publishState: "published" },
      ],
      operations: library(video("med_a", "Intro.mp4")),
    });
    const out = await host.runTool<Draft>("draft", { brief: "Handstands" }, { caller: STAFF });
    expect(out.programs).toEqual(["rec_prog"]);
    const lessons = madeOutline(host, out.courseId).sections.flatMap((s) => s.lessons);
    expect(lessons.at(-1)).toEqual({
      kind: "session",
      key: "session-1",
      title: "Train: Wall work",
      program: "rec_prog",
      week: 1,
      session: 0,
    });
    expect(out.lessons).toBe(2);
  });

  it("with nothing in the library still makes a course staff can open: one empty part", async () => {
    const host = seam();
    const out = await host.runTool<Draft>("draft", { brief: "Anything" }, { caller: STAFF });
    expect(out).toMatchObject({ sections: 1, lessons: 0, videos: [], programs: [] });
    const made = madeOutline(host, out.courseId);
    expect(made).toEqual({ sections: [{ key: "part-1", title: "Part 1", lessons: [] }] });
    expect(validateDocument(OUTLINE_BESIDE_PROGRAMS, made).ok).toBe(true);
  });

  it("every draft is an outline the host accepts, each lesson with its own key", async () => {
    const items = Array.from({ length: 7 }, (_, i) => video(`med_${i}`, `Clip ${i}.mp4`, 90));
    const host = seam({
      programs: [{ id: "rec_prog", title: "P", publishState: "published" }],
      operations: library(...items),
    });
    const out = await host.runTool<Draft>("draft", { brief: "In 3 parts" }, { caller: STAFF });
    const made = madeOutline(host, out.courseId);
    const keys = made.sections.flatMap((s) => s.lessons.map((l) => l.key));
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).toHaveLength(out.lessons);
    expect(made.sections.every((s) => s.lessons.length > 0)).toBe(true);
    expect(validateDocument(OUTLINE_BESIDE_PROGRAMS, made).ok).toBe(true);
  });

  it("refuses an empty brief", async () => {
    const host = seam();
    await expect(host.runTool("draft", { brief: "  " }, { caller: STAFF })).rejects.toThrow();
    expect(host.records.get("courses.course")?.size).toBe(1);
  });
});

describe("the numbers staff read", () => {
  const sql = (answers: Record<string, unknown>[][]) => {
    let at = 0;
    return {
      "query.sql": () => {
        const rows = answers[at] ?? [];
        at += 1;
        return { rows };
      },
    };
  };

  it("counts enrolments and lessons done per course and by week, as numbers", async () => {
    // The database answers counts as text.
    const host = seam({
      operations: sql([
        [
          { courseId: "rec_a", title: "A", active: "12", ended: "1", void: "2", lessonsDone: "40" },
          { courseId: "rec_b", title: null, active: null, ended: 0, void: 0, lessonsDone: 0 },
        ],
        [
          { week: "2026-11-16", done: "7" },
          { week: "2026-11-23", done: "33" },
        ],
      ]),
    });
    const out = await host.runTool("stats", {}, { caller: STAFF });
    expect(out).toEqual({
      courses: [
        { courseId: "rec_a", title: "A", active: 12, ended: 1, void: 2, lessonsDone: 40 },
        { courseId: "rec_b", title: null, active: 0, ended: 0, void: 0, lessonsDone: 0 },
      ],
      byWeek: [
        { week: "2026-11-16", done: 7 },
        { week: "2026-11-23", done: 33 },
      ],
    });
    const asked = host.calls.filter((c) => c.operation === "query.sql");
    expect(asked.map((c) => (c.input as { params: unknown[] }).params)).toEqual([[], ["UTC"]]);
  });

  it("counts a lesson's week in the business's time zone, bound as a parameter", async () => {
    // 07:00 on a Monday in Sydney is still Sunday in UTC: the week is taken in the zone.
    const host = seam({
      operations: { ...sql([[], []]), "settings.get": () => ({ timezone: "Australia/Sydney" }) },
    });
    await host.runTool("stats", {}, { caller: STAFF });
    const weeks = host.calls.filter((c) => c.operation === "query.sql")[1]?.input as {
      sql: string;
      params: unknown[];
    };
    expect(weeks.sql).toContain("date_trunc('week', timezone(?, p.done_at))");
    expect(weeks.sql).not.toContain("Australia/Sydney");
    expect(weeks.params).toEqual(["Australia/Sydney"]);
  });

  it("for one course, binds its id as a parameter in both questions, never into the SQL", async () => {
    const host = seam({ operations: sql([[], []]) });
    const courseId = "rec_x'; DROP TABLE";
    await host.runTool("stats", { courseId }, { caller: STAFF });
    const asked = host.calls.filter((c) => c.operation === "query.sql");
    expect(asked).toHaveLength(2);
    for (const [i, call] of asked.entries()) {
      const input = call.input as { sql: string; params: unknown[] };
      // The weeks' question binds the zone first.
      expect(input.params).toEqual(i === 0 ? [courseId] : ["UTC", courseId]);
      expect(input.sql).not.toContain(courseId);
      expect(input.sql.match(/\?/g)).toHaveLength(input.params.length);
      // Read-only, over the record views.
      expect(input.sql.trimStart()).toMatch(/^SELECT/);
      expect(input.sql).not.toMatch(/\b(insert|update|delete|drop|alter)\b/i);
    }
  });
});

describe("a student's sessions on first opening a course", () => {
  const twoPrograms: Outline = {
    sections: [
      {
        key: "train",
        title: "Train",
        lessons: [
          { kind: "session", key: "a1", title: "A1", program: "rec_prog_a", week: 1, session: 0 },
          { kind: "session", key: "a2", title: "A2", program: "rec_prog_a", week: 1, session: 1 },
          { kind: "session", key: "b1", title: "B1", program: "rec_prog_b", week: 1, session: 0 },
        ],
      },
    ],
  };
  const PROGRESS = { id: "rec_p", holder: "per_student", course: "rec_course", lessonKey: "a1" };

  function run(options: {
    outline?: Outline;
    progress?: Record<string, unknown> & { id: string };
    assigned?: { id: string; person: string; program: string }[];
    publish?: boolean;
  }) {
    const assignments: Record<string, unknown>[] = [];
    const host = createTestHost(courses, {
      validate: KNOWN,
      records: {
        "courses.course": [{ ...COURSE_ROW, outline: options.outline ?? twoPrograms }] as never,
        "courses.progress": [options.progress ?? PROGRESS] as never,
        "programs.assignment": (options.assigned ?? []) as never,
      },
      operations: {
        // The business's time zone, for the day the sessions start from.
        "settings.get": () => ({ timezone: "UTC" }),
        "x.programs.assign": (input) => {
          assignments.push(input);
          return { assignmentId: `rec_a${assignments.length}` };
        },
      },
    });
    if (options.publish !== false) host.publish("courses.course", "rec_course");
    const result = host.runAutomation("assignSessions", {
      record: { object: "courses.progress", id: "rec_p" },
      action: "created",
    } as never);
    return { host, assignments, result };
  }

  it("runs when a progress row is made, and at no other time", () => {
    expect(courses.parts?.sessionLesson?.automations?.assignSessions?.trigger).toEqual({
      type: "record",
      object: "courses.progress",
      on: ["created"],
    });
  });

  it("assigns each program the course's sessions use once, to the student, from today", async () => {
    const { assignments, result } = run({});
    const done = await result;
    expect(done.error).toBeNull();
    expect(done.value).toEqual({ assigned: 2 });
    const today = new Date().toISOString().slice(0, 10);
    expect(assignments).toEqual([
      { programId: "rec_prog_a", personId: "per_student", startDate: today },
      { programId: "rec_prog_b", personId: "per_student", startDate: today },
    ]);
  });

  it("leaves a program the student already has as it is: their dates do not start again", async () => {
    const { assignments, result } = run({
      assigned: [{ id: "rec_had", person: "per_student", program: "rec_prog_a" }],
    });
    expect((await result).value).toEqual({ assigned: 1 });
    expect(assignments.map((a) => a.programId)).toEqual(["rec_prog_b"]);
  });

  it("another student's assignment does not count as this student's", async () => {
    const { assignments, result } = run({
      assigned: [
        { id: "rec_o1", person: "per_other", program: "rec_prog_a" },
        { id: "rec_o2", person: "per_other", program: "rec_prog_b" },
      ],
    });
    expect((await result).value).toEqual({ assigned: 2 });
    expect(assignments.every((a) => a.personId === "per_student")).toBe(true);
  });

  it("assigns nothing on the second lesson: everything was assigned on the first", async () => {
    const { assignments, result } = run({
      assigned: [
        { id: "rec_h1", person: "per_student", program: "rec_prog_a" },
        { id: "rec_h2", person: "per_student", program: "rec_prog_b" },
      ],
    });
    expect((await result).value).toEqual({ assigned: 0 });
    expect(assignments).toEqual([]);
  });

  it("assigns nothing for a course with no session lessons", async () => {
    const videoOnly: Outline = {
      sections: [{ key: "s", title: "S", lessons: outline.sections[0]?.lessons ?? [] }],
    };
    const { assignments, result } = run({ outline: videoOnly });
    const done = await result;
    expect(done.error).toBeNull();
    expect(done.value).toEqual({ assigned: 0 });
    expect(assignments).toEqual([]);
  });

  it("goes by the published course: a session added to the working copy assigns nothing yet", async () => {
    const { host, assignments, result } = run({ outline });
    await result;
    assignments.length = 0;
    // The working copy gains two more programs after publishing.
    host.records.get("courses.course")?.set("rec_course", { ...COURSE_ROW, outline: twoPrograms });
    const again = await host.runAutomation("assignSessions", {
      record: { object: "courses.progress", id: "rec_p" },
      action: "created",
    } as never);
    expect(again.error).toBeNull();
    expect(assignments.map((a) => a.programId)).toEqual(["rec_program"]);
  });

  it("does nothing for a row with no student", async () => {
    const { assignments, result } = run({
      progress: { id: "rec_p", course: "rec_course", lessonKey: "a1" },
    });
    expect((await result).value).toEqual({ assigned: 0 });
    expect(assignments).toEqual([]);
  });
});

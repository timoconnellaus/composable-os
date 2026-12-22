// What a student sees and keeps while they watch a course: a lesson and its video, where they
// left it, what counts as done, how far they are, and the lesson to carry on with. Each test asks
// the tool as a student, a visitor or staff would, against the stand-in seam in seam.ts.
import { describe, expect, it } from "vitest";
import type { Outline } from "../outline.ts";
import {
  COURSE_ROW,
  called,
  enrolment,
  inputOf,
  outline,
  PUBLIC,
  progressRow,
  STAFF,
  STUDENT,
  seam,
} from "./seam.ts";

const HELD = { held: ["rec_course"] };
const lessonInput = (lessonKey: string) => ({ courseId: "rec_course", lessonKey });

interface LessonOut {
  lesson: Record<string, unknown>;
  video: { media: string; poster: string | null } | null;
  position: number | null;
  state: string | null;
  next: { key: string; kind: string } | null;
}
interface ProgressOut {
  lessonKey: string;
  state: string;
  position: number | null;
  done: number;
  counted: number;
  complete: boolean;
}

describe("a lesson", () => {
  it("resumes where the student left its video, and says they had started it", async () => {
    const host = seam({ ...HELD, progress: [progressRow("wrists", "started", { position: 212 })] });
    const out = await host.runTool<LessonOut>("lesson", lessonInput("wrists"), { caller: STUDENT });
    expect(out).toMatchObject({ position: 212, state: "started" });
    expect(out.video).toMatchObject({ media: "med_wrists", poster: "med_poster" });
  });

  it("has no position or state for a lesson the student has not opened", async () => {
    const host = seam({ ...HELD, progress: [progressRow("wrists", "done", { position: 470 })] });
    const out = await host.runTool<LessonOut>("lesson", lessonInput("notes"), { caller: STUDENT });
    expect(out).toMatchObject({ position: null, state: null, video: null });
    // A page of text is its body, and the lesson's section is not part of it.
    expect(out.lesson).toMatchObject({ kind: "text", key: "notes" });
    expect(out.lesson).toHaveProperty("body");
    expect(out.lesson).not.toHaveProperty("section");
  });

  it("leads on to the next lesson across sections, and to nothing after the last", async () => {
    const host = seam(HELD);
    const lastOfFirst = await host.runTool<LessonOut>("lesson", lessonInput("notes"), {
      caller: STUDENT,
    });
    expect(lastOfFirst.next).toMatchObject({ key: "day-1", kind: "session" });
    const last = await host.runTool<LessonOut>("lesson", lessonInput("sheet"), { caller: STUDENT });
    expect(last.next).toBeNull();
    expect(last.lesson).toMatchObject({ kind: "download", file: "med_sheet" });
  });

  it("tells someone without access only that the next lesson exists, never its material", async () => {
    const out = await seam().runTool<LessonOut>("lesson", lessonInput("welcome"), {
      caller: STUDENT,
    });
    expect(out.next).toEqual({
      key: "wrists",
      title: "Wrists",
      kind: "video",
      duration: 8,
      preview: false,
      // The line under its title and the session to try, both written for sale (stage 101).
      about: null,
      sample: [],
    });
  });

  it("is not found without access for every kind of lesson that is not a free preview", async () => {
    const host = seam();
    for (const key of ["wrists", "notes", "day-1", "sheet"]) {
      await expect(
        host.runTool("lesson", lessonInput(key), { caller: STUDENT }),
      ).rejects.toMatchObject({ code: "not_found" });
    }
    // The same answer as for a lesson the course does not have.
    await expect(
      host.runTool("lesson", lessonInput("no-such-lesson"), { caller: STUDENT }),
    ).rejects.toMatchObject({ code: "not_found" });
  });

  it("holding another course opens nothing in this one", async () => {
    const host = seam({ held: ["rec_other"] });
    await expect(
      host.runTool("lesson", lessonInput("wrists"), { caller: STUDENT }),
    ).rejects.toMatchObject({ code: "not_found" });
  });

  it("shows staff the published version without an enrolment, and keeps no progress for them", async () => {
    const host = seam();
    host.publish("courses.course", "rec_course");
    const out = await host.runTool<LessonOut>("lesson", lessonInput("wrists"), { caller: STAFF });
    expect(out.video?.media).toBe("med_wrists");
    expect(out).toMatchObject({ position: null, state: null });
    expect(called(host)).toEqual(["record.version"]);
  });

  it("shows staff what students see: an edit not yet published is not in it", async () => {
    const host = seam();
    host.publish("courses.course", "rec_course");
    const edited: Outline = structuredClone(outline);
    edited.sections[0]?.lessons.push({ kind: "text", key: "extra", title: "Extra", body: {} });
    host.records.get("courses.course")?.set("rec_course", { ...COURSE_ROW, outline: edited });
    await expect(
      host.runTool("lesson", lessonInput("extra"), { caller: STAFF }),
    ).rejects.toMatchObject({ code: "not_found" });
  });

  it("is not found for staff on a course that was never published", async () => {
    await expect(
      seam().runTool("lesson", lessonInput("wrists"), { caller: STAFF }),
    ).rejects.toMatchObject({ code: "not_found" });
  });
});

describe("progress", () => {
  it("opening a lesson starts it: one row for the student, with when it started", async () => {
    const host = seam(HELD);
    const out = await host.runTool<ProgressOut>("progress", lessonInput("notes"), {
      caller: STUDENT,
    });
    expect(out).toEqual({
      lessonKey: "notes",
      state: "started",
      position: null,
      done: 0,
      counted: 4,
      complete: false,
    });
    const made = inputOf(host, "my.create") as { values: Record<string, unknown> };
    expect(made.values).toMatchObject({ course: "rec_course", lessonKey: "notes" });
    expect(Number.isNaN(Date.parse(String(made.values.startedAt)))).toBe(false);
    expect(made.values).not.toHaveProperty("doneAt");
    // Whose it is is the host's to stamp: the tool never names a holder.
    expect(made.values).not.toHaveProperty("holder");
  });

  it("a lesson done stays done when the student watches it again from the start", async () => {
    const doneAt = "2026-11-01T10:00:00.000Z";
    const host = seam({
      ...HELD,
      progress: [progressRow("wrists", "done", { position: 478, doneAt })],
    });
    const out = await host.runTool<ProgressOut>(
      "progress",
      { ...lessonInput("wrists"), state: "started", position: 4, duration: 480 },
      { caller: STUDENT },
    );
    expect(out).toMatchObject({ state: "done", position: 4, done: 1 });
    const row = host.records.get("courses.progress")?.get("rec_p_wrists");
    // The day it was first finished is kept; only where the video is moves.
    expect(row).toMatchObject({ state: "done", position: 4, doneAt });
    expect(called(host)).not.toContain("my.create");
  });

  it("marks the day a lesson was finished once, when it is finished", async () => {
    const host = seam({ ...HELD, progress: [progressRow("notes", "started")] });
    await host.runTool("progress", { ...lessonInput("notes"), state: "done" }, { caller: STUDENT });
    const first = host.records.get("courses.progress")?.get("rec_p_notes")?.doneAt;
    expect(Number.isNaN(Date.parse(String(first)))).toBe(false);
    // Finishing it again (the player reports the end twice) does not move that day.
    seamAfter(host);
    await host.runTool("progress", { ...lessonInput("notes"), state: "done" }, { caller: STUDENT });
    expect(inputOf(host, "my.update")).toMatchObject({ values: { state: "done" } });
    expect(inputOf(host, "my.update")?.values).not.toHaveProperty("doneAt");
    expect(host.records.get("courses.progress")?.get("rec_p_notes")?.doneAt).toBe(first);
  });

  it("keeps the place in a video without a length, and does not call it done", async () => {
    const host = seam(HELD);
    const out = await host.runTool<ProgressOut>(
      "progress",
      { ...lessonInput("wrists"), position: 479 },
      { caller: STUDENT },
    );
    expect(out).toMatchObject({ state: "started", position: 479, done: 0 });
  });

  it("answers with the place already kept when the call gives none", async () => {
    const host = seam({ ...HELD, progress: [progressRow("wrists", "started", { position: 95 })] });
    const out = await host.runTool<ProgressOut>(
      "progress",
      { ...lessonInput("wrists"), state: "started" },
      { caller: STUDENT },
    );
    expect(out.position).toBe(95);
    expect(host.records.get("courses.progress")?.get("rec_p_wrists")?.position).toBe(95);
  });

  it("completes the course with the last lesson that counts; the download is not needed", async () => {
    const host = seam({
      ...HELD,
      progress: [
        progressRow("welcome", "done"),
        progressRow("wrists", "done"),
        progressRow("notes", "done"),
      ],
    });
    const out = await host.runTool<ProgressOut>(
      "progress",
      { ...lessonInput("day-1"), state: "done" },
      { caller: STUDENT },
    );
    expect(out).toMatchObject({ done: 4, counted: 4, complete: true });
  });

  it("opening the download does not move a course toward complete", async () => {
    const host = seam({ ...HELD, progress: [progressRow("welcome", "done")] });
    const out = await host.runTool<ProgressOut>(
      "progress",
      { ...lessonInput("sheet"), state: "done" },
      { caller: STUDENT },
    );
    expect(out).toMatchObject({ state: "done", done: 1, counted: 4, complete: false });
  });

  it("does not count a lesson the course no longer has", async () => {
    const host = seam({
      ...HELD,
      progress: [progressRow("retired", "done"), progressRow("welcome", "done")],
    });
    const out = await host.runTool<ProgressOut>(
      "progress",
      { ...lessonInput("wrists"), state: "done" },
      { caller: STUDENT },
    );
    expect(out).toMatchObject({ done: 2, counted: 4 });
  });

  it("keeps each course's progress apart when two courses use the same lesson key", async () => {
    const host = seam({
      held: ["rec_course", "rec_two"],
      courses: [COURSE_ROW, { ...COURSE_ROW, id: "rec_two", slug: "two", title: "Two" }],
      progress: [{ ...progressRow("welcome", "done"), id: "rec_p_two", course: "rec_two" }],
    });
    const out = await host.runTool<ProgressOut>("progress", lessonInput("welcome"), {
      caller: STUDENT,
    });
    // The other course's row is not this lesson's: a new one starts here.
    expect(out).toMatchObject({ state: "started", done: 0 });
    expect(called(host)).toContain("my.create");
    expect(host.records.get("courses.progress")?.get("rec_p_two")).toMatchObject({
      course: "rec_two",
      state: "done",
    });
  });

  it("passes on the host's refusal when the student does not hold the course, and writes nothing", async () => {
    const host = seam({
      operations: {
        // The host's requireAccess (ADR 0478): refused as a course that does not exist.
        "my.create": () => {
          throw Object.assign(new Error("No courses.course with id rec_course"), {
            code: "not_found",
          });
        },
      },
    });
    await expect(
      host.runTool("progress", lessonInput("welcome"), { caller: STUDENT }),
    ).rejects.toMatchObject({ code: "not_found" });
    expect(host.records.get("courses.progress")?.size).toBe(0);
  });

  it("refuses a place before the start or past a day, and a state it does not know", async () => {
    const host = seam(HELD);
    for (const bad of [{ position: -1 }, { position: 86_401 }, { state: "skipped" }]) {
      await expect(
        host.runTool("progress", { ...lessonInput("wrists"), ...bad }, { caller: STUDENT }),
      ).rejects.toThrow();
    }
    expect(called(host)).toEqual([]);
  });
});

/** The host with its calls so far forgotten, to look at what the next step asks. */
function seamAfter(host: ReturnType<typeof seam>) {
  host.calls.length = 0;
  return host;
}

describe("the course page for a student", () => {
  interface CourseOut {
    holds: boolean;
    done: string[];
    complete: boolean;
    lessons: number;
    sections: { key: string; lessons: Record<string, unknown>[] }[];
  }
  const page = (host: ReturnType<typeof seam>, caller: typeof STUDENT | typeof PUBLIC) =>
    host.runTool<CourseOut>("course", { slug: "handstands-101" }, { caller });

  it("ticks the lessons a holder has done, and not ones only started", async () => {
    const host = seam({
      ...HELD,
      progress: [progressRow("welcome", "done"), progressRow("wrists", "started")],
    });
    const out = await page(host, STUDENT);
    expect(out).toMatchObject({ holds: true, done: ["welcome"], complete: false });
  });

  it("is complete once every lesson that counts is done", async () => {
    const host = seam({
      ...HELD,
      progress: ["welcome", "wrists", "notes", "day-1"].map((k) => progressRow(k, "done")),
    });
    expect((await page(host, STUDENT)).complete).toBe(true);
  });

  it("shows someone who no longer holds it the buy page: no ticks, though their progress is kept", async () => {
    const host = seam({ progress: [progressRow("welcome", "done")] });
    const out = await page(host, STUDENT);
    expect(out).toMatchObject({ holds: false, done: [], complete: false });
    expect(host.records.get("courses.progress")?.size).toBe(1);
  });

  it("lists every lesson's title, kind and minutes for a visitor, and nothing of its material", async () => {
    const host = seam();
    const out = await page(host, PUBLIC);
    expect(out.lessons).toBe(5);
    expect(out.sections.map((s) => s.key)).toEqual(["start", "train"]);
    for (const l of out.sections.flatMap((s) => s.lessons)) {
      // Its "about" line and sample session are written for the sale page (stage 101), not its material.
      expect(Object.keys(l).sort()).toEqual([
        "about",
        "duration",
        "key",
        "kind",
        "preview",
        "sample",
        "title",
      ]);
    }
    // A visitor is asked nothing about access or progress.
    expect(called(host)).toEqual(["public.list"]);
  });
});

describe("my courses", () => {
  interface Mine {
    courses: {
      id: string;
      why: string;
      done: number;
      counted: number;
      complete: boolean;
      continueWith: string | null;
    }[];
  }
  const mine = (host: ReturnType<typeof seam>) =>
    host.runTool<Mine>("myCourses", {}, { caller: STUDENT });

  it("says why they hold each course: bought, given by staff, or brought over", async () => {
    const ids = ["rec_bought", "rec_given", "rec_moved"];
    const host = seam({
      held: ids,
      courses: ids.map((id) => ({ ...COURSE_ROW, id, slug: id, title: id })),
      enrolments: [
        enrolment("rec_e1", { course: "rec_bought" }),
        enrolment("rec_e2", { course: "rec_given", source: "staff" }),
        enrolment("rec_e3", { course: "rec_moved", source: "import" }),
      ],
    });
    const out = await mine(host);
    expect(Object.fromEntries(out.courses.map((c) => [c.id, c.why]))).toEqual({
      rec_bought: "bought",
      rec_given: "given",
      rec_moved: "imported",
    });
  });

  it("leaves out a course whose enrolment no longer gives access (ended, refunded, past its date)", async () => {
    // The enrolment row is still theirs to read; the host says they hold nothing now.
    const host = seam({
      enrolments: [enrolment("rec_e1", { course: "rec_course", status: "void" })],
    });
    expect((await mine(host)).courses).toEqual([]);
  });

  it("carries on with the first lesson not done, passing over the download", async () => {
    const host = seam({
      ...HELD,
      enrolments: [enrolment("rec_e1", { course: "rec_course" })],
      progress: [progressRow("welcome", "done"), progressRow("wrists", "started")],
    });
    const [course] = (await mine(host)).courses;
    expect(course).toMatchObject({ done: 1, counted: 4, complete: false, continueWith: "wrists" });
  });

  it("has nothing to carry on with once every lesson that counts is done", async () => {
    const host = seam({
      ...HELD,
      enrolments: [enrolment("rec_e1", { course: "rec_course" })],
      progress: ["welcome", "wrists", "notes", "day-1"].map((k) => progressRow(k, "done")),
    });
    const [course] = (await mine(host)).courses;
    expect(course).toMatchObject({ done: 4, complete: true, continueWith: null });
  });

  it("shows a course finished on the old platform as complete, with their progress here counted as it is", async () => {
    const host = seam({
      ...HELD,
      enrolments: [
        enrolment("rec_e1", { course: "rec_course", source: "import", completed: true }),
      ],
      progress: [progressRow("welcome", "done")],
    });
    const [course] = (await mine(host)).courses;
    expect(course).toMatchObject({ why: "imported", complete: true, done: 1, counted: 4 });
  });

  it("a course bought on its own and also in a bundle is listed once", async () => {
    const host = seam({
      ...HELD,
      enrolments: [
        enrolment("rec_e1", { bundle: "rec_bundle" }),
        enrolment("rec_e2", { course: "rec_course" }),
      ],
    });
    const out = await mine(host);
    expect(out.courses.map((c) => c.id)).toEqual(["rec_course"]);
  });

  it("a bundle that is no longer published explains nothing; the host's answer still lists the course", async () => {
    const host = seam({
      ...HELD,
      unpublishedBundles: ["rec_bundle"],
      enrolments: [enrolment("rec_e1", { bundle: "rec_bundle" })],
    });
    const out = await mine(host);
    // The page still loads, and the course the host says they hold is on it.
    expect(out.courses.map((c) => c.id)).toEqual(["rec_course"]);
  });

  it("lists a held course the catalogue page did not include, read as the student reads it", async () => {
    const host = seam({
      held: ["rec_hidden"],
      enrolments: [enrolment("rec_e1", { course: "rec_hidden" })],
      operations: {
        // The catalogue's listing does not have it; the student's own read does.
        "public.list": () => ({ items: [], nextCursor: null, currency: "AUD" }),
        "my.get": (input) => ({
          object: "courses.course",
          id: String(input.id),
          values: { title: "Hidden", price: 10, outline },
        }),
      },
    });
    const out = await mine(host);
    expect(out.courses).toEqual([
      expect.objectContaining({ id: "rec_hidden", why: "bought", counted: 4 }),
    ]);
    expect(called(host)).toContain("my.get");
  });

  it("a course with no lessons yet is listed, not complete, with nothing to carry on with", async () => {
    const host = seam({
      held: ["rec_empty"],
      courses: [{ id: "rec_empty", title: "Soon", price: 5 }],
      enrolments: [enrolment("rec_e1", { course: "rec_empty" })],
    });
    const [course] = (await mine(host)).courses;
    expect(course).toMatchObject({ counted: 0, done: 0, complete: false, continueWith: null });
  });
});

describe("a session lesson", () => {
  const session = {
    id: "rec_session",
    program: "rec_program",
    week: 1,
    position: 0,
    date: "2026-11-23",
  };
  interface SessionOut {
    preparing: boolean;
    sessionId: string | null;
    date: string | null;
    programId: string | null;
  }

  it("is preparing until the student's session exists, then names it and its day", async () => {
    const waiting = await seam(HELD).runTool<SessionOut>("startSession", lessonInput("day-1"), {
      caller: STUDENT,
    });
    expect(waiting).toEqual({
      preparing: true,
      sessionId: null,
      date: null,
      programId: "rec_program",
    });
    const ready = await seam({ ...HELD, sessions: [session] }).runTool<SessionOut>(
      "startSession",
      lessonInput("day-1"),
      { caller: STUDENT },
    );
    expect(ready).toEqual({
      preparing: false,
      sessionId: "rec_session",
      date: "2026-11-23",
      programId: "rec_program",
    });
  });

  it("asks for the session of the lesson's own week and place in it", async () => {
    const host = seam({
      ...HELD,
      sessions: [
        { ...session, id: "rec_week2", week: 2 },
        { ...session, id: "rec_second", position: 1 },
        { ...session, id: "rec_otherprog", program: "rec_other_program" },
      ],
    });
    const out = await host.runTool<SessionOut>("startSession", lessonInput("day-1"), {
      caller: STUDENT,
    });
    expect(out).toMatchObject({ preparing: true, sessionId: null });
  });

  it("is not found without access: the program is not named to someone who has not bought", async () => {
    const host = seam({ sessions: [session] });
    await expect(
      host.runTool("startSession", lessonInput("day-1"), { caller: STUDENT }),
    ).rejects.toMatchObject({ code: "not_found" });
    expect(called(host)).not.toContain("my.list");
  });
});

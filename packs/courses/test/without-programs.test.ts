// Courses without Programs (stage 78 step 6): the `sessionLesson` part is off, so the pack reads
// nothing of Programs, offers no session tool or automation and takes no session lesson; a course,
// its lessons and the assistant's draft work as before.
import { redactDocument, validateDocument } from "@composable-os/sdk";
import { createTestHost } from "@composable-os/sdk/testing";
import { describe, expect, it } from "vitest";
import courses from "../index.ts";
import { lessonsOf, OUTLINE_SCHEMA, type Outline } from "../outline.ts";
import { outline, STAFF } from "./seam.ts";

const withoutSession: Outline = {
  sections: outline.sections.map((section) => ({
    ...section,
    lessons: section.lessons.filter((l) => l.kind !== "session"),
  })),
};

const alone = (operations = {}) =>
  createTestHost(courses, {
    parts: [],
    records: { "courses.course": [] },
    operations: { "media.list": () => ({ items: [], nextCursor: null }), ...operations },
  });

describe("Courses without Programs", () => {
  it("passes the contract and names nothing of Programs", () => {
    const host = alone();
    expect(host.issues).toEqual([]);
    expect(host.manifest.requires).toBeUndefined();
    expect(Object.keys(host.manifest.tools)).not.toContain("startSession");
    expect(host.manifest.automations).toEqual({});
    const { parts: _declared, ...live } = host.manifest;
    expect(JSON.stringify(live)).not.toContain("programs.");
  });

  it("takes every other kind of lesson, and refuses a training session", () => {
    expect(validateDocument(OUTLINE_SCHEMA, withoutSession).ok).toBe(true);
    const refused = validateDocument(OUTLINE_SCHEMA, outline);
    expect(refused.ok ? [] : refused.issues.map((i) => i.path.join("."))).toEqual([
      "sections.1.lessons.0.kind",
    ]);
  });

  it("a course made beside Programs is still read once Programs is off, without its sessions", () => {
    const read = redactDocument(OUTLINE_SCHEMA, outline, { holder: true }) as Outline;
    expect(read).toEqual(withoutSession);
    // The visitor's reading keeps holders' parts out, as before.
    const outside = redactDocument(OUTLINE_SCHEMA, outline) as Outline;
    expect(lessonsOf(outside).map((l) => l.key)).toEqual(["welcome", "wrists", "notes", "sheet"]);
    expect(JSON.stringify(outside)).not.toContain("med_wrists");
  });

  it("drafts a course from the library's videos alone", async () => {
    const host = alone({
      "media.list": () => ({
        items: [{ id: "med_a", values: { name: "Ladders.mp4", duration: 90 } }],
        nextCursor: null,
      }),
    });
    const out = await host.runTool<{ lessons: number; videos: string[]; programs: string[] }>(
      "draft",
      { brief: "Working safely at height" },
      { caller: STAFF },
    );
    expect(out).toMatchObject({ lessons: 1, videos: ["med_a"], programs: [] });
  });
});

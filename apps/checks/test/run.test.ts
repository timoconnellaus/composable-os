// Stage 87 step 4 (ADR 1092): what the checks sandbox runs, on real extensions in this checkout:
// `cos ext test` (a tool no test names, a failing test, no tests at all) and the screen lint (a
// hand-written shared part, a local money formatter). The same code the container runs; the
// container's own build and its lack of network are proved by scripts/image-test.mjs.
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { badRequest, runChecks } from "../src/run.ts";
import { PACKAGE_DIR } from "../src/run-paths.ts";
import { contractOnlyTest, handWrittenBlock, projectsIndex, projectsTest } from "./fixtures.ts";

describe("the checks sandbox's checks", () => {
  it("passes an extension whose tools are tested and whose tests pass", async () => {
    const answer = await runChecks([
      {
        id: "projects",
        files: { "index.ts": projectsIndex("projects"), "index.test.ts": projectsTest() },
      },
    ]);
    expect(answer.tests).toEqual({ ok: true, issues: [] });
    expect(answer.screens).toEqual({ ok: true, issues: [] });
  });

  it("refuses a tool no test names, and a failing test, naming each", async () => {
    const answer = await runChecks([
      {
        id: "untested",
        files: { "index.ts": projectsIndex("untested"), "index.test.ts": contractOnlyTest },
      },
      {
        id: "failing",
        files: { "index.ts": projectsIndex("failing"), "index.test.ts": projectsTest(61) },
      },
    ]);
    expect(answer.tests.ok).toBe(false);
    const untested = answer.tests.issues.filter((i) => i.extension === "untested");
    expect(untested).toEqual([
      expect.objectContaining({
        check: "tests",
        message: expect.stringContaining("tool budgetLeft is named in no test"),
      }),
    ]);
    const failing = answer.tests.issues.filter((i) => i.extension === "failing");
    expect(failing).toEqual([
      expect.objectContaining({
        check: "tests",
        file: "index.test.ts",
        message: expect.stringContaining('Test "projects says what is left of the budget" failed'),
      }),
    ]);
  });

  it("refuses an extension with no tests", async () => {
    const answer = await runChecks([
      { id: "notests", files: { "index.ts": projectsIndex("notests") } },
    ]);
    expect(answer.tests.ok).toBe(false);
    expect(answer.tests.issues.map((i) => i.message).join("\n")).toMatch(
      /named in no test|no tests/,
    );
  });

  it("runs the screen lint on the extension's screens", async () => {
    const answer = await runChecks([
      {
        id: "cards",
        files: {
          "index.ts": projectsIndex("cards"),
          "index.test.ts": projectsTest(),
          ...handWrittenBlock,
        },
      },
    ]);
    expect(answer.tests.ok).toBe(true);
    expect(answer.screens.ok).toBe(false);
    const lines = answer.screens.issues.map((i) => `${i.file}:${i.line} ${i.message}`);
    expect(lines).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/^blocks\/budget-card\/budget-card\.tsx:5 A hand-written <select>/),
        expect.stringMatching(
          /^blocks\/budget-card\/budget-card\.tsx:2 A local currency formatter/,
        ),
      ]),
    );
  });

  it("leaves nothing behind in its work folder", () => {
    const work = join(PACKAGE_DIR, "work");
    expect(existsSync(work) ? readdirSync(work) : []).toEqual([]);
  });

  it("refuses a request that is not a list of extensions with safe paths", () => {
    expect(badRequest({ extensions: [] })).toMatch(/one or more/);
    expect(badRequest({ extensions: [{ id: "Bad", files: {} }] })).toMatch(/id/);
    expect(badRequest({ extensions: [{ id: "ok", files: { "../x.ts": "" } }] })).toMatch(/file/);
    expect(
      badRequest({ extensions: [{ id: "ok", files: { "node_modules/vitest/index.js": "" } }] }),
    ).toMatch(/file/);
    expect(badRequest({ extensions: [{ id: "ok", files: { "index.ts": "" } }] })).toBeNull();
  });
});

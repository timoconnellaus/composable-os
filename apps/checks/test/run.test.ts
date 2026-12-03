// Stage 87 step 4 (ADR 1092): what the checks sandbox runs, on real extensions in this checkout,
// through the job process the server starts for each run (bundle/job.mjs, built first): `cos ext
// test` (a tool no test names, a failing test, no tests at all), the screen lint (a hand-written
// shared part, a local money formatter, wherever the file is), and what keeps an extension's code
// from the checks themselves: it never runs in Node, a run past its deadline is stopped with
// everything it started, and a cancelled run leaves nothing running. The container's own build
// and its lack of network are proved by scripts/image-test.mjs.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { badRequest, writtenForTests } from "../src/run.ts";
import { PACKAGE_DIR } from "../src/run-paths.ts";
import { RunCancelled, runChecks } from "../src/supervise.ts";
import {
  contractOnlyTest,
  endlessTest,
  handWrittenBlock,
  hiddenScreens,
  projectsDeclares,
  projectsIndex,
  projectsTest,
  tamperingIndex,
} from "./fixtures.ts";

beforeAll(() => {
  execFileSync(process.execPath, [join(PACKAGE_DIR, "scripts", "build.mjs")]);
});

const projects = (id: string, test = projectsTest()) => ({
  id,
  files: { "index.ts": projectsIndex(id), "index.test.ts": test },
  declares: projectsDeclares,
});

/** Whether any process is left in the process group `pgid`. */
function groupAlive(pgid: number): boolean {
  try {
    process.kill(-pgid, 0);
    return true;
  } catch {
    return false;
  }
}

/**
 * Whether the group `pgid` has ended within a few seconds: a process killed with its group is
 * gone once it is reaped, which for a grandchild (vitest's workerd) happens just after the job's
 * own exit, by whichever process adopts it.
 */
async function groupEnds(pgid: number): Promise<boolean> {
  for (let i = 0; i < 100; i++) {
    if (!groupAlive(pgid)) return true;
    await new Promise((r) => setTimeout(r, 100));
  }
  return false;
}

describe("the checks sandbox's checks", () => {
  it("passes an extension whose tools are tested and whose tests pass", async () => {
    const answer = await runChecks([projects("projects")]);
    expect(answer.tests).toEqual({ ok: true, issues: [] });
    expect(answer.screens).toEqual({ ok: true, issues: [] });
  });

  it("refuses a tool no test names, and a failing test, naming each", async () => {
    const answer = await runChecks([
      projects("untested", contractOnlyTest),
      projects("failing", projectsTest(61)),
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
      {
        id: "notests",
        files: { "index.ts": projectsIndex("notests") },
        declares: projectsDeclares,
      },
    ]);
    expect(answer.tests.ok).toBe(false);
    expect(answer.tests.issues.map((i) => i.message).join("\n")).toMatch(
      /named in no test|no tests/,
    );
  });

  it("runs the screen lint on every file, a config name and a dot-folder included", async () => {
    const ext = projects("cards");
    const answer = await runChecks([
      { ...ext, files: { ...ext.files, ...handWrittenBlock, ...hiddenScreens } },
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
        expect.stringMatching(/^blocks\/budget-card\/card\.config\.tsx:1 A hand-written <select>/),
        expect.stringMatching(/^client\/\.ui\/Form\.tsx:1 A hand-written <button>/),
      ]),
    );
  });

  it("runs the tests under the platform's config, whatever config the extension sent", async () => {
    const ext = projects("ownconfig", projectsTest(61));
    const marker = join(tmpdir(), `cos-checks-config-${process.pid}`);
    rmSync(marker, { force: true });
    const answer = await runChecks([
      {
        ...ext,
        files: {
          ...ext.files,
          "vitest.config.ts": `export default { test: { include: ["nothing/**"], passWithNoTests: true } };`,
          "postcss.config.js": `require("node:fs").writeFileSync(${JSON.stringify(marker)}, "x"); module.exports = {};`,
          ".vitest-report.json": JSON.stringify({ numTotalTests: 1, testResults: [] }),
        },
      },
    ]);
    expect(answer.tests.issues).toEqual([
      expect.objectContaining({ message: expect.stringContaining("failed") }),
    ]);
    expect(existsSync(marker)).toBe(false);
  });

  it("never runs the extension's code in Node: tampering as it loads changes nothing", async () => {
    const marker = join(tmpdir(), `cos-checks-tamper-${process.pid}`);
    rmSync(marker, { force: true });
    const answer = await runChecks([
      {
        id: "tamper",
        files: { "index.ts": tamperingIndex("tamper", marker), "index.test.ts": projectsTest(61) },
        declares: projectsDeclares,
      },
    ]);
    expect(answer.tests.ok).toBe(false);
    expect(answer.tests.issues.map((i) => i.message).join("\n")).toContain(
      'Test "projects says what is left of the budget" failed',
    );
    expect(existsSync(marker)).toBe(false);
    expect(JSON.stringify({ a: 1 })).toBe('{"a":1}');
  });

  it("stops a run at its deadline, with everything it started, and names the extension", async () => {
    let pgid = 0;
    const answer = await runChecks(
      [
        projects("first"),
        {
          ...projects("endless"),
          files: { ...projects("endless").files, "index.test.ts": endlessTest },
        },
      ],
      { deadlineMs: 25_000, onStart: (id) => (pgid = id) },
    );
    expect(answer.tests.ok).toBe(false);
    expect(answer.tests.issues).toEqual([
      expect.objectContaining({
        extension: "endless",
        message: expect.stringContaining("took longer than 25 s and were stopped"),
      }),
    ]);
    expect(await groupEnds(pgid)).toBe(true);
  });

  it("kills a cancelled run with everything it started", async () => {
    let pgid = 0;
    const cancel = new AbortController();
    const run = runChecks([projects("cancelled")], {
      signal: cancel.signal,
      onStart: (id) => (pgid = id),
    });
    setTimeout(() => cancel.abort(), 300);
    await expect(run).rejects.toBeInstanceOf(RunCancelled);
    expect(await groupEnds(pgid)).toBe(true);
  });

  it("leaves nothing behind in its work folder", () => {
    const work = join(PACKAGE_DIR, "work");
    expect(existsSync(work) ? readdirSync(work) : []).toEqual([]);
  });

  it("writes for the tests only source files, never a config or a dot-file", () => {
    expect(writtenForTests("index.ts")).toBe(true);
    expect(writtenForTests("blocks/card/block.json")).toBe(true);
    expect(writtenForTests("vitest.config.ts")).toBe(false);
    expect(writtenForTests("postcss.config.cjs")).toBe(false);
    expect(writtenForTests("package.json")).toBe(false);
    expect(writtenForTests(".env")).toBe(false);
    expect(writtenForTests("client/.ui/Form.tsx")).toBe(false);
  });

  it("refuses a request that is not a list of extensions with safe paths and names", () => {
    const ok = { id: "ok", files: { "index.ts": "" }, declares: projectsDeclares };
    expect(badRequest({ extensions: [] })).toMatch(/one or more/);
    expect(badRequest({ extensions: [{ ...ok, id: "Bad" }] })).toMatch(/id/);
    expect(badRequest({ extensions: [{ ...ok, files: { "../x.ts": "" } }] })).toMatch(/file/);
    expect(
      badRequest({ extensions: [{ ...ok, files: { "node_modules/vitest/index.js": "" } }] }),
    ).toMatch(/file/);
    expect(
      badRequest({ extensions: [{ ...ok, declares: { tools: ["a(b"], automations: [] } }] }),
    ).toMatch(/declares/);
    expect(badRequest({ extensions: [{ ...ok, declares: undefined }] })).toMatch(/declares/);
    expect(badRequest({ extensions: Array.from({ length: 11 }, () => ok) })).toMatch(/at most 10/);
    expect(badRequest({ extensions: [ok] })).toBeNull();
  });
});

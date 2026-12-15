// Stage 87 step 4 (ADR 1090 Part H, ADR 1092), stage 69 step 8: the builder's checks in the
// builder's draft. The runner reads each extension's files at its commit from the workspace and
// has the checks function check them (CHECKS); `build.extension` fails a change whose tests or
// screen rules fail and says which, the draft's checks keep the answer, a change that leaves the
// extensions as they were does not run it again, and Publish runs it again and is refused when it
// fails.
//
// The function here is a stand-in that answers the way the checks do (apps/checks, whose own tests
// run the real checks on real extensions, through the door): a tool no test names, a test marked
// to fail, and a hand-written <select>. Everything on this side of the port is the real code.

import {
  type ActingUser,
  type ExtensionHost,
  invokeByName,
  type SandboxIssue,
} from "@composable-os/core";
import { catalogue, jsonColumn } from "@composable-os/db";
import { env } from "@composable-os/db/testing/env";
import type { ChecksPort } from "@composable-os/sandbox";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { runChecks, timingLine } from "../src/checks/sandbox.ts";
import { extensionHost } from "../src/runner.ts";
import { context, createAdmin, db, unique } from "./helpers.ts";

type Mode = "answers" | "down" | "late";

/** What the stand-in sandbox was sent, and how it answers. */
const sandbox = {
  mode: "answers" as Mode,
  runs: [] as {
    extensions: Sent[];
  }[],
};

type Sent = {
  id: string;
  files: Record<string, string>;
  declares: { tools: string[]; automations: string[] };
};

/** The container's answer, from the files: as `cos ext test` and the screen lint would say. */
function answer(extensions: Sent[]) {
  const tests: SandboxIssue[] = [];
  const screens: SandboxIssue[] = [];
  for (const { id, files, declares } of extensions) {
    const tested = Object.entries(files)
      .filter(([path]) => path.endsWith(".test.ts"))
      .map(([, text]) => text)
      .join("\n");
    for (const tool of declares.tools) {
      if (!tested.includes(`"${tool}"`)) {
        tests.push({
          extension: id,
          check: "tests",
          message: `The tool ${tool} is named in no test: add a test for it`,
        });
      }
    }
    if (tested.includes("FAILS")) {
      tests.push({
        extension: id,
        check: "tests",
        file: "index.test.ts",
        message: 'Test "projects says what is left" failed: expected 61 to be 60',
      });
    }
    for (const [path, text] of Object.entries(files)) {
      if (path.endsWith(".tsx") && text.includes("<select")) {
        screens.push({
          extension: id,
          check: "screens",
          file: path,
          line: 2,
          message: "A hand-written <select>: use Select",
        });
      }
    }
  }
  return {
    tests: { ok: !tests.length, issues: tests },
    screens: { ok: !screens.length, issues: screens },
    ms: 5,
  };
}

const standIn: ChecksPort = {
  async run(input) {
    const body = JSON.parse(JSON.stringify(input)) as { extensions: Sent[] };
    sandbox.runs.push({ extensions: body.extensions });
    if (sandbox.mode === "down") {
      return {
        state: "failed",
        reason: "The checks function could not be started: Lambda answered 503",
      };
    }
    if (sandbox.mode === "late") return { state: "timed_out", deadlineMs: 300_000 };
    return { state: "answered", answer: answer(body.extensions) };
  },
};

const realHost = extensionHost(env);
/** The runner's host, with its sandbox bound to the stand-in. */
const withSandbox: ExtensionHost = {
  ...realHost,
  runChecks: (input) =>
    runChecks({ CHECKS: standIn }, input.extensions, {
      files: (id, commit) => realHost.files(id, commit),
      evaluate: (target) => realHost.evaluate(target),
    }),
};
/** A deployment with no sandbox (no binding, no local server). */
const withoutSandbox: ExtensionHost = {
  ...realHost,
  runChecks: (input) =>
    runChecks({}, input.extensions, {
      files: (id, c) => realHost.files(id, c),
      evaluate: (target) => realHost.evaluate(target),
    }),
};

let owner: ActingUser;
let host = withSandbox;

const builder = () =>
  context(owner, {
    actor: "assistant",
    origin: { surface: "build", sessionId: "build" },
    extensionHost: host,
  });
const person = () => context(owner, { extensionHost: host });
const asBuilder = <T = Record<string, unknown>>(name: string, input: unknown) =>
  invokeByName(name, input, builder()) as Promise<T>;
const asPerson = <T = Record<string, unknown>>(name: string, input: unknown) =>
  invokeByName(name, input, person()) as Promise<T>;

interface Built {
  status: string;
  change: { id: string; state: string; error: string | null };
  issues?: { stage: string; path: string; message: string }[];
  checks: { state: string; sandbox: { tests: string; screens: string; reason: string | null } };
  message: string;
}

interface Draft {
  changes: { seq: number; state: string }[];
  canPublish: boolean;
  draft: {
    checks: {
      state: string;
      issues: { message: string }[];
      sandbox: { tests: string; screens: string; reason: string | null };
    } | null;
  } | null;
}

const draft = () => asPerson<Draft>("build.draft", {});

function projects(id: string, test: string, extra: Record<string, string> = {}) {
  return {
    "index.ts": `import { defineExtension, defineTool, z } from "@composable-os/sdk";

export default defineExtension({
  id: "${id}",
  version: "1.0.0",
  contractVersion: 1,
  label: "Projects",
  objects: {
    project: {
      label: "Project",
      plural: "Projects",
      icon: "folder-kanban",
      titleField: "name",
      description: "Work the business does for a client.",
      fields: { name: { type: "text", label: "Name", required: true }, budget: { type: "currency", label: "Budget" } },
    },
  },
  tools: {
    budgetLeft: defineTool({
      description: "What is left of a project's budget.",
      risk: "read",
      input: z.object({ budget: z.number(), spent: z.number() }),
      output: z.object({ left: z.number() }),
      async handler({ budget, spent }) {
        return { left: budget - spent };
      },
    }),
  },
});
`,
    "index.test.ts": test,
    ...extra,
  };
}

const TESTED = `import { createTestHost } from "@composable-os/sdk/testing";
import { expect, it } from "vitest";
import extension from "./index.ts";

it("says what is left", async () => {
  expect(await createTestHost(extension).runTool("budgetLeft", { budget: 100, spent: 40 })).toEqual({ left: 60 });
});
`;
const UNTESTED = `import { expect, it } from "vitest";
it("is here", () => expect(1).toBe(1));
`;

const tableOnLive = async (table: string) =>
  (await catalogue(db, ["table"])).some((entry) => entry.name === table);

const publish = async () => {
  const seen = await draft();
  return asPerson<{ failed: unknown; published: number }>("build.publish", {
    through: seen.changes.at(-1)?.seq ?? 0,
  });
};

beforeAll(async () => {
  owner = await createAdmin();
});

beforeEach(async () => {
  host = withSandbox;
  sandbox.mode = "answers";
  sandbox.runs.length = 0;
  await asPerson("build.discard", {});
});

describe("a tested extension (criterion 1)", () => {
  it("sends its files at the commit, passes the three checks, and Publish runs them again", async () => {
    const id = unique("prj").slice(0, 16);
    await asBuilder("extension.write", { id, files: projects(id, TESTED) });
    const built = await asBuilder<Built>("build.extension", { id, words: "New record: Project" });
    expect(built.status).toBe("recorded");
    expect(built.checks.sandbox).toMatchObject({
      tests: "passed",
      screens: "passed",
      reason: null,
    });
    // The files at the commit, as written: the extension and its test.
    expect(sandbox.runs).toHaveLength(1);
    expect(sandbox.runs[0]?.extensions.map((e) => [e.id, Object.keys(e.files).sort()])).toEqual([
      [id, ["index.test.ts", "index.ts"]],
    ]);
    expect(sandbox.runs[0]?.extensions[0]?.files["index.test.ts"]).toBe(TESTED);
    // The names its tests must mention, from the manifest the runner evaluated (Worker Loader):
    // the sandbox never runs the extension's code to find them.
    expect(sandbox.runs[0]?.extensions[0]?.declares).toEqual({
      tools: ["budgetLeft"],
      automations: [],
    });
    expect((await draft()).canPublish).toBe(true);

    // A screen's change leaves the extensions as they were: the sandbox is not asked again.
    await asBuilder("build.change", {
      operation: "view.create",
      input: {
        name: "Projects",
        spec: { type: "table", object: `${id}.project`, columns: ["name", "budget"] },
        shared: true,
      },
      words: "New view: Projects",
    });
    expect(sandbox.runs).toHaveLength(1);
    const seen = await draft();
    expect(seen.draft?.checks?.sandbox).toMatchObject({ tests: "passed", screens: "passed" });
    expect(seen.canPublish).toBe(true);

    // Publish runs it again, on the extension as it is published.
    expect(await publish()).toMatchObject({ failed: null, published: 2 });
    expect(sandbox.runs).toHaveLength(2);
    expect(await tableOnLive(`x_${id}_project`)).toBe(true);
  });
});

describe("a tool no test names, or a failing test (criterion 2)", () => {
  it("fails the change, says which in the builder's answer, and Publish stays disabled until a fix passes", async () => {
    const id = unique("unt").slice(0, 16);
    await asBuilder("extension.write", { id, files: projects(id, UNTESTED) });
    const failed = await asBuilder<Built>("build.extension", { id, words: "New record: Project" });
    expect(failed.status).toBe("check_failed");
    expect(failed.change.state).toBe("failed");
    expect(failed.issues?.map((i) => i.message)).toEqual([
      "Tests: The tool budgetLeft is named in no test: add a test for it",
    ]);
    expect(failed.change.error).toContain("budgetLeft is named in no test");
    expect(failed.message).toContain("no test names needs a test");
    let seen = await draft();
    expect(seen.canPublish).toBe(false);
    expect(seen.draft?.checks?.state).toBe("failed");
    expect(seen.draft?.checks?.issues.map((i) => i.message).join("\n")).toContain(
      "budgetLeft is named in no test",
    );
    await expect(publish()).rejects.toThrow();
    expect(await tableOnLive(`x_${id}_project`)).toBe(false);

    // A failing test: the test is named.
    await asBuilder("extension.write", {
      id,
      files: projects(id, `${TESTED}\n// FAILS\n`),
    });
    const failing = await asBuilder<Built>("build.extension", { id, words: "New record: Project" });
    expect(failing.status).toBe("check_failed");
    expect(failing.issues?.[0]).toMatchObject({
      stage: "tests",
      path: "index.test.ts",
      message:
        'Tests: index.test.ts: Test "projects says what is left" failed: expected 61 to be 60',
    });

    // Fixed: the change replaces the failed ones, and Publish is enabled.
    await asBuilder("extension.write", { id, files: projects(id, TESTED) });
    const fixed = await asBuilder<Built>("build.extension", { id, words: "New record: Project" });
    expect(fixed.status).toBe("recorded");
    seen = await draft();
    expect(seen.changes.map((c) => c.state)).toEqual(["draft"]);
    expect(seen.canPublish).toBe(true);
    expect(seen.draft?.checks?.sandbox).toMatchObject({ tests: "passed", screens: "passed" });
  });

  it("refuses a hand-written shared part in the extension's screens (the screen lint)", async () => {
    const id = unique("scr").slice(0, 16);
    await asBuilder("extension.write", {
      id,
      files: projects(id, TESTED, {
        "blocks/card/card.tsx":
          "export const Card = () => (\n  <select><option>Open</option></select>\n);\n",
      }),
    });
    const failed = await asBuilder<Built>("build.extension", { id, words: "New record: Project" });
    expect(failed.status).toBe("check_failed");
    expect(failed.issues?.[0]).toMatchObject({
      stage: "screens",
      path: "blocks/card/card.tsx:2",
      message: "Screen rules: blocks/card/card.tsx:2: A hand-written <select>: use Select",
    });
  });

  it("refuses Publish when the tests fail at Publish, and nothing reaches live", async () => {
    const id = unique("late").slice(0, 16);
    await asBuilder("extension.write", { id, files: projects(id, TESTED) });
    expect((await asBuilder<Built>("build.extension", { id })).status).toBe("recorded");
    // The sandbox now finds a failing test (as a newer platform's might).
    const original = withSandbox.runChecks;
    host = {
      ...withSandbox,
      runChecks: async (input) => {
        const run = await original?.(input);
        if (run?.state !== "ran") return run ?? { state: "not_run", reason: "" };
        return {
          ...run,
          tests: {
            ok: false,
            issues: [
              { extension: id, check: "tests", message: 'Test "x" failed: expected 1 to be 2' },
            ],
          },
        };
      },
    };
    const refused = await publish().catch((error: unknown) => error as Error);
    expect(refused).toBeInstanceOf(Error);
    expect((refused as Error).message).toContain('Tests: Test "x" failed');
    expect(await tableOnLive(`x_${id}_project`)).toBe(false);
  });
});

describe("without a sandbox, or with one that does not answer", () => {
  it("passes on a deployment with none and says the tests did not run", async () => {
    host = withoutSandbox;
    const id = unique("none").slice(0, 16);
    await asBuilder("extension.write", { id, files: projects(id, UNTESTED) });
    const built = await asBuilder<Built>("build.extension", { id });
    expect(built.status).toBe("recorded");
    expect(built.checks.sandbox.tests).toBe("not_run");
    expect(built.checks.sandbox.reason).toContain("no checks function");
    expect((await draft()).canPublish).toBe(true);
  });

  it("fails the checks when the bound sandbox does not answer, without failing the change", async () => {
    sandbox.mode = "down";
    const id = unique("down").slice(0, 16);
    await asBuilder("extension.write", { id, files: projects(id, TESTED) });
    const built = await asBuilder<Built>("build.extension", { id });
    expect(built.status).toBe("recorded");
    expect(built.change.state).toBe("draft");
    expect(built.checks.state).toBe("failed");
    expect(built.checks.sandbox.reason).toContain(
      "The checks function did not answer: The checks function could not be started: Lambda answered 503",
    );
    expect((await draft()).canPublish).toBe(false);

    // Back up: Check again runs it, and Publish is enabled.
    sandbox.mode = "answers";
    await asPerson("build.check", {});
    expect((await draft()).canPublish).toBe(true);
  });
});

describe("a check run past its deadline", () => {
  it("fails the checks as a test that never ends, naming the extension", async () => {
    sandbox.mode = "late";
    try {
      const id = unique("late").slice(0, 16);
      await asBuilder("extension.write", { id, files: projects(id, TESTED) });
      const built = await asBuilder<Built>("build.extension", { id });
      expect(built.status).toBe("check_failed");
      expect(built.issues?.map((i) => i.message)).toEqual([
        expect.stringContaining("Tests: The checks took longer than 300 s and were stopped"),
      ]);
      expect((await draft()).canPublish).toBe(false);
    } finally {
      sandbox.mode = "answers";
    }
  });
});

describe("the draft's checks kept before the sandbox", () => {
  it("read as not run", async () => {
    const id = unique("old").slice(0, 16);
    await asBuilder("extension.write", { id, files: projects(id, TESTED) });
    await asBuilder("build.extension", { id });
    const row = await db.query
      .selectFrom("core_build_draft")
      .select(["id", "checks"])
      .executeTakeFirstOrThrow();
    const kept = jsonColumn(row.checks ?? "{}") as Record<string, unknown>;
    delete kept.sandbox;
    await db.query
      .updateTable("core_build_draft")
      .set({ checks: JSON.stringify({ ...kept, testsRan: false }) })
      .where("id", "=", row.id)
      .execute();
    expect((await draft()).draft?.checks?.sandbox).toMatchObject({
      tests: "not_run",
      screens: "not_run",
    });
  });
});

describe("the run's times, in the runner's log", () => {
  const ran = {
    state: "ran" as const,
    tests: { ok: true, issues: [] },
    screens: { ok: true, issues: [] },
    ms: 3100,
  };
  it("names the checks' time and the whole", () => {
    const line = timingLine(2, ran, Date.now() - 7500);
    expect(line).toMatch(/^checks: 2 extension\(s\), checks 3100 ms, total 75\d\d ms$/);
  });
});

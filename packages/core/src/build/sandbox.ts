// The checks sandbox in the draft's checks (stage 87 step 4, ADR 1090 Part H, ADR 1092): the
// extensions in the draft, each at the commit its last change installs, are sent to the sandbox
// (`ExtensionHost.runChecks`), which runs `cos ext test` and the screen lint on their files with no
// network. Its answer joins the dry run's in the draft's checks: a tool no test names, a failing
// test or a hand-written shared part is an issue on the change that put the extension in the
// draft, and Publish stays disabled until a later commit passes.
//
// The answer is kept with the list it was for (`key`: each extension and commit), so a change that
// leaves the extensions as they were (a view, a dashboard) does not run the sandbox again. Publish
// always runs it again.
import { jsonColumnOr } from "@composable-os/db";
import type { SandboxIssue, SandboxRun } from "../extensions/host.ts";
import type { HandlerContext } from "../operation.ts";
import { type BuildChangeRow, extensionIdOf } from "./draft.ts";
import { extensionChangeInput } from "./extension.ts";

/**
 * One of the sandbox's checks over the draft: `passed`, `failed`, `not_run` (no sandbox on this
 * deployment, or none answered in development) or `none` (no extension in the draft to check).
 */
export type SandboxCheckState = "passed" | "failed" | "not_run" | "none";

/** What the sandbox said for the draft's extensions, as the draft's checks keep it. */
export interface BuildSandbox {
  /** `cos ext test`: every tool and automation named in a test, and the tests passing. */
  tests: SandboxCheckState;
  /** The screen lint: the shared parts, the block lint and the display lint. */
  screens: SandboxCheckState;
  /** Why the checks did not run, or why the sandbox failed (it did not answer). */
  reason: string | null;
  /** The extensions and commits it ran over (`id@commit`, sorted), or null when it did not. */
  key: string | null;
  /** Its issues, each with the change it belongs to. */
  issues: SandboxIssueOnChange[];
}

export interface SandboxIssueOnChange extends SandboxIssue {
  change: string | null;
}

/** The sandbox's state before step 4, and for a draft whose checks were kept without one. */
export const SANDBOX_NOT_RUN: BuildSandbox = {
  tests: "not_run",
  screens: "not_run",
  reason: null,
  key: null,
  issues: [],
};

/** The extensions a list installs, each at its last change's commit, with that change. */
export function draftExtensions(
  rows: readonly BuildChangeRow[],
): { id: string; commit: string; change: string }[] {
  const last = new Map<string, { id: string; commit: string; change: string }>();
  for (const row of rows) {
    if (row.kind !== "extension" || row.state !== "draft") continue;
    const input = extensionChangeInput(row.input);
    const id = extensionIdOf(row);
    if (!id) continue;
    if (!input || "disable" in input) {
      last.delete(id);
      continue;
    }
    last.set(id, { id, commit: input.commit, change: row.id });
  }
  return [...last.values()].sort((a, b) => a.id.localeCompare(b.id));
}

const keyOf = (list: readonly { id: string; commit: string }[]) =>
  list.map((e) => `${e.id}@${e.commit}`).join(",");

/** The sandbox's answer as the draft's checks keep it. */
export function sandboxOf(
  run: SandboxRun,
  list: readonly { id: string; commit: string; change: string }[],
): BuildSandbox {
  const key = keyOf(list);
  if (run.state === "not_run") {
    return { tests: "not_run", screens: "not_run", reason: run.reason, key, issues: [] };
  }
  if (run.state === "broken") {
    return { tests: "failed", screens: "failed", reason: run.reason, key, issues: [] };
  }
  const changeOf = (extension: string) => list.find((e) => e.id === extension)?.change ?? null;
  const issues = [...run.tests.issues, ...run.screens.issues].map((issue) => ({
    ...issue,
    change: changeOf(issue.extension),
  }));
  return {
    tests: run.tests.ok ? "passed" : "failed",
    screens: run.screens.ok ? "passed" : "failed",
    reason: null,
    key,
    issues,
  };
}

/**
 * The sandbox's checks over the extensions `rows` installs: the `previous` answer when it was for
 * exactly these extensions and commits (unless `fresh`), else a new run.
 */
export async function sandboxFor(
  ctx: HandlerContext,
  rows: readonly BuildChangeRow[],
  previous: BuildSandbox | null,
  options: { fresh?: boolean } = {},
): Promise<BuildSandbox> {
  const list = draftExtensions(rows);
  if (!list.length) {
    return { tests: "none", screens: "none", reason: null, key: "", issues: [] };
  }
  const key = keyOf(list);
  if (!options.fresh && previous && previous.key === key && previous.reason === null) {
    return previous;
  }
  const host = ctx.extensionHost;
  if (!host?.runChecks) {
    return sandboxOf(
      { state: "not_run", reason: "This host offers no checks sandbox, so the tests did not run." },
      list,
    );
  }
  let run: SandboxRun;
  try {
    run = await host.runChecks({ extensions: list.map(({ id, commit }) => ({ id, commit })) });
  } catch (error) {
    run = {
      state: "broken",
      reason: `The checks sandbox did not answer: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
  return sandboxOf(run, list);
}

/** How an issue reads in the checks' list and the chat: which check, where, and what. */
export function sandboxIssueLine(issue: SandboxIssue): string {
  const where = issue.file ? `${issue.file}${issue.line ? `:${issue.line}` : ""}: ` : "";
  return `${issue.check === "tests" ? "Tests" : "Screen rules"}: ${where}${issue.message}`;
}

/** The draft's checks' sandbox as kept, read leniently (checks kept before step 4 have none). */
export function keptSandbox(checks: string | null | undefined): BuildSandbox | null {
  const kept = jsonColumnOr<{ sandbox?: BuildSandbox } | null>(checks, null);
  return kept?.sandbox ?? null;
}

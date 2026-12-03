// Stage 87 step 4 (ADR 1090 Part G, ADR 1092): the checks line under the draft and in the publish
// dialog. With an extension in the draft and the checks sandbox passed, it names the three checks;
// on a deployment without a sandbox it says the tests and the screen rules did not run, and why; a
// failed sandbox lists its issues by the change they belong to.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { type BuildDraft, ChecksLine } from "../src/components/build/build-changes.tsx";

type Checks = NonNullable<NonNullable<BuildDraft["draft"]>["checks"]>;

const change = (kind: string, words: string): BuildDraft["changes"][number] => ({
  id: `bch_${words}`,
  seq: 1,
  kind,
  operation: kind === "extension" ? "extension.apply" : "view.create",
  words,
  label: kind === "extension" ? "Record" : "Screen",
  askedBy: "usr_1",
  askedByName: "Ann",
  madeAt: "2026-12-03T00:00:00.000Z",
  dependsOn: [],
  state: "draft",
  error: null,
  touches: 0,
  live: [],
});

function line(kind: string, checks: Partial<Checks> & { sandbox: Checks["sandbox"] }) {
  const draft: BuildDraft = {
    draft: {
      id: "bdr_1",
      startedAt: "2026-12-03T00:00:00.000Z",
      startedBy: "usr_1",
      goingBackTo: null,
      publishing: false,
      checks: { state: "passed", seq: 1, issues: [], at: "2026-12-03T00:00:00.000Z", ...checks },
      copy: null,
    },
    changes: [change(kind, "New record: Project")],
    canPublish: checks.state !== "failed",
    versions: 0,
  };
  return renderToStaticMarkup(<ChecksLine draft={draft} />);
}

const sandbox = (
  tests: Checks["sandbox"]["tests"],
  screens = tests,
  reason: string | null = null,
): Checks["sandbox"] => ({ tests, screens, reason, key: "projects@abc", issues: [] });

describe("the checks line", () => {
  it("names the three checks, each passed, for a draft with an extension", () => {
    expect(line("extension", { sandbox: sandbox("passed") })).toContain(
      "Checks passed: the extension check, its tests, and the screen rules.",
    );
  });

  it("says the tests and the screen rules did not run, and why, without a sandbox", () => {
    const html = line("extension", {
      sandbox: sandbox("not_run", "not_run", "This deployment has no checks sandbox."),
    });
    expect(html).toContain("the extension check passed");
    expect(html).toContain(
      "The extension tests and the screen rules did not run: This deployment has no checks sandbox.",
    );
  });

  it("says only that each change was tried, for a draft of screens", () => {
    expect(line("operation", { sandbox: sandbox("none") })).toContain(
      "Checks passed: each change was tried against your data.",
    );
  });

  it("lists a failed test by the change it belongs to", () => {
    const html = line("extension", {
      state: "failed",
      issues: [
        {
          change: "bch_New record: Project",
          words: "New record: Project",
          message: "Tests: The tool budgetLeft is named in no test",
        },
      ],
      sandbox: sandbox("failed", "passed"),
    });
    expect(html).toContain("The checks failed");
    expect(html).toContain("New record: Project: Tests: The tool budgetLeft is named in no test");
  });
});

// Stage 87 step 4 (ADR 1090 Part G, ADR 1092): the checks line under the draft and in the publish
// dialog. With an extension in the draft and the checks sandbox passed, it names the three checks;
// on a deployment without a sandbox it says the tests and the screen rules did not run, and why; a
// failed sandbox lists its issues by the change they belong to. The line wraps, never cut off. What
// happens to live data is counted as it is listed.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { type BuildDraft, ChecksLine } from "../src/components/build/build-changes.tsx";
import { liveData } from "../src/components/build/publish-dialog.tsx";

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
    business: { name: "O'Connell Consulting", startedFrom: "CRM" },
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

describe("what happens to live data", () => {
  const draftOf = (changes: BuildDraft["changes"], samples = 0): BuildDraft => ({
    draft: {
      id: "bdr_1",
      startedAt: "2026-12-03T00:00:00.000Z",
      startedBy: "usr_1",
      goingBackTo: null,
      publishing: false,
      checks: null,
      copy: { filledAt: null, made: [], samples },
    },
    changes,
    canPublish: true,
    versions: 0,
    business: { name: "O'Connell Consulting", startedFrom: "CRM" },
  });

  it("counts as many things as it lists", () => {
    const live = liveData(
      draftOf(
        [
          {
            ...change("extension", "New record: Project"),
            live: ["Project: a new kind of record, empty", "Task: a new kind of record, empty"],
          },
          { ...change("operation", "Sample: a person"), touches: 1 },
        ],
        3,
      ),
    );
    expect(live.items).toEqual([
      "Project: a new kind of record, empty",
      "Task: a new kind of record, empty",
      "1 record made, changed or removed, as the changes say",
    ]);
    expect(live.lead).toBe("3 things change in your live data:");
    expect(live.after).toBe(
      "Data people wrote stays as it is. The 3 made-up rows stay in the preview.",
    );
  });

  it("says one thing, and nothing, plainly", () => {
    const one = liveData(
      draftOf([{ ...change("extension", "New record: Project"), live: ["Project: new"] }]),
    );
    expect(one.lead).toBe("1 thing changes in your live data:");
    expect(liveData(draftOf([change("operation", "New view")])).lead).toBe(
      "Nothing in your live data changes.",
    );
  });
});

describe("the checks line wraps", () => {
  it("is never cut to one line", () => {
    expect(line("extension", { sandbox: sandbox("passed") })).toContain("line-clamp-none");
  });
});

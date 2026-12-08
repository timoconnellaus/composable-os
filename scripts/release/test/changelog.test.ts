import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { previousTag, prTitles, releaseNotes, upgradeNoteFiles } from "../changelog.ts";

describe("changelog from PR titles", () => {
  it("reads squash and merge commits, and skips the rest", () => {
    expect(
      prTitles([
        { subject: "Stage 6a: integrations (#29)", body: "" },
        { subject: "Merge pull request #31 from someone/branch", body: "\nFix the thing\n" },
        { subject: "chore: local commit", body: "" },
      ]),
    ).toEqual([
      { number: 29, title: "Stage 6a: integrations" },
      { number: 31, title: "Fix the thing" },
    ]);
  });

  it("a stable release compares with the previous stable one; a beta with anything older", () => {
    const tags = ["v1.0.0", "v1.1.0-beta.1", "v1.1.0-beta.2", "v1.1.0"];
    expect(previousTag("v1.1.0", tags)).toBe("v1.0.0");
    expect(previousTag("v1.1.0-beta.2", tags)).toBe("v1.1.0-beta.1");
    expect(previousTag("v1.0.0", tags)).toBeNull();
  });

  it("writes notes with links", () => {
    const notes = releaseNotes({
      tag: "v1.1.0",
      previous: "v1.0.0",
      prs: [{ number: 29, title: "Stage 6a" }],
      repository: "o/r",
    });
    expect(notes).toContain("- Stage 6a (https://github.com/o/r/pull/29)");
    expect(notes).toContain("compare/v1.0.0...v1.1.0");
  });

  it("puts the upgrade notes added since the previous release first, the folder's README aside", () => {
    expect(
      upgradeNoteFiles([
        "docs/upgrade-notes/README.md",
        "docs/upgrade-notes/b.md",
        "docs/upgrade-notes/a.md",
        "docs/other.md",
        "",
      ]),
    ).toEqual(["docs/upgrade-notes/a.md", "docs/upgrade-notes/b.md"]);
    const notes = releaseNotes({
      tag: "v1.1.0",
      previous: "v1.0.0",
      prs: [{ number: 29, title: "Stage 6a" }],
      repository: "o/r",
      upgradeNotes: ["**First note.**\n"],
    });
    expect(notes.indexOf("## Before you upgrade")).toBe(0);
    expect(notes.indexOf("**First note.**")).toBeLessThan(notes.indexOf("## What's changed"));
    expect(
      releaseNotes({ tag: "v1.1.0", previous: null, prs: [], repository: "o/r" }),
    ).not.toContain("Before you upgrade");
  });

  it("the note for the first upgrade with Workflows says what was lost and what happens (COS-18)", () => {
    const note = readFileSync(
      fileURLToPath(
        new URL("../../../docs/upgrade-notes/cos-18-first-workflows.md", import.meta.url),
      ),
      "utf8",
    );
    for (const said of [
      "no automation ever ran on a host installed with `cos`",
      "PR #550",
      "search embeddings and the Slack notification routes of those failed batches were lost",
      "Search is re-indexed automatically at this upgrade",
      "Slack notifications those batches should have sent cannot be recovered",
      "expired",
      "not run late",
    ]) {
      expect(note).toContain(said);
    }
  });
});

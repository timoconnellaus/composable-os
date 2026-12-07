// The automations that ran on a record show in its History among what happened, by when they ran
// (COS-16 example 6): the side column has no Automations panel. Both lists are paged newest first,
// so a run older than what History has loaded waits until History reaches it, and the other way.
import { describe, expect, it } from "vitest";
import { mergeHistory } from "../src/components/record/history-model.ts";

const change = (id: string, at: string) => ({ id, at });
const run = (id: string, startedAt: string) => ({ id, startedAt });

describe("History with automation runs", () => {
  it("puts each run among the changes, newest first", () => {
    const rows = mergeHistory(
      [change("c3", "2026-12-05T10:00:00Z"), change("c1", "2026-12-01T10:00:00Z")],
      [run("r2", "2026-12-03T10:00:00Z")],
      { changesHaveMore: false, runsHaveMore: false },
    );
    expect(rows.map((r) => `${r.kind}:${r.item.id}`)).toEqual(["change:c3", "run:r2", "change:c1"]);
  });

  it("with no runs, is the changes alone", () => {
    const rows = mergeHistory([change("c1", "2026-12-01T10:00:00Z")], [], {
      changesHaveMore: false,
      runsHaveMore: false,
    });
    expect(rows.map((r) => r.kind)).toEqual(["change"]);
  });

  it("holds back what is older than the other list has loaded", () => {
    const changes = [change("c2", "2026-12-05T10:00:00Z")];
    const runs = [run("r1", "2026-12-06T10:00:00Z"), run("r0", "2026-11-01T10:00:00Z")];
    // More changes to come: the November run waits for them.
    expect(
      mergeHistory(changes, runs, { changesHaveMore: true, runsHaveMore: false }).map(
        (r) => r.item.id,
      ),
    ).toEqual(["r1", "c2"]);
    // More runs to come: a change older than the last loaded run waits for them.
    expect(
      mergeHistory(
        [change("c2", "2026-12-05T10:00:00Z"), change("c1", "2026-10-01T10:00:00Z")],
        runs,
        { changesHaveMore: false, runsHaveMore: true },
      ).map((r) => r.item.id),
    ).toEqual(["r1", "c2", "r0"]);
  });
});

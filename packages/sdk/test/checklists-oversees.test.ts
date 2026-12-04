// Who oversees a checklist, a move that needs its checklist done, and where a missed run leaves its
// record (stage 59 step 2, ADR 0861): what the contract checks of `oversees`, `requiredFor` and
// `onMissed`. The host's side (who reads and ticks, the refusal on every path, the missed move and
// its notice) is shown in apps/runner/test/checklists-oversees.test.ts.
import { describe, expect, it } from "vitest";
import { validateManifest } from "../src/index.ts";

type Checklists = Record<string, unknown>;

function pack(checklists: Checklists, extra: Record<string, unknown> = {}) {
  return {
    id: "kit",
    version: "1.0.0",
    contractVersion: 1,
    grantable: ["kit:manage", "kit:report"],
    restricted: ["kit:manage"],
    ...extra,
    objects: {
      visit: {
        label: "Visit",
        plural: "Visits",
        titleField: "title",
        fields: {
          title: { type: "text", label: "Title", required: true },
          checklist: { type: "checklist", label: "Checklist" },
          assignee: { type: "user", label: "Assignee" },
          startsAt: { type: "datetime", label: "Starts" },
          dueBy: { type: "datetime", label: "Due by" },
          state: {
            type: "select",
            label: "State",
            options: [
              { value: "due", label: "Due" },
              { value: "done", label: "Done" },
              { value: "missed", label: "Missed" },
              { value: "cancelled", label: "Cancelled" },
            ],
          },
        },
        states: {
          field: "state",
          initial: "due",
          moves: [
            { from: "due", to: "done", by: ["staff"], final: true },
            { from: "due", to: "missed", by: ["host", "staff"], final: true },
            { from: "due", to: "cancelled", by: ["staff", "host"], final: true },
          ],
        },
        checklists: {
          template: "checklist",
          who: "assignee",
          opens: "startsAt",
          closes: "dueBy",
          live: ["due"],
          ...checklists,
        },
      },
    },
  };
}

const issues = (m: unknown) =>
  validateManifest(m)
    .issues.filter((i) => i.path.startsWith("objects.visit.checklists"))
    .map((i) => i.path);

const full = { oversees: "kit:manage", requiredFor: ["done"], onMissed: "missed" };

describe("checklists: oversees, requiredFor and onMissed", () => {
  it("are accepted as Equipment declares them, and each is optional", () => {
    expect(issues(pack(full))).toEqual([]);
    expect(issues(pack({}))).toEqual([]);
    expect(issues(pack({ oversees: "kit:manage" }))).toEqual([]);
    expect(issues(pack({ requiredFor: ["done"] }))).toEqual([]);
    expect(issues(pack({ onMissed: "missed" }))).toEqual([]);
  });

  it("refuses oversees naming a permission the pack does not declare restricted and grantable", () => {
    expect(issues(pack({ ...full, oversees: "kit:report" }))).toEqual([
      "objects.visit.checklists.oversees",
    ]);
    expect(issues(pack({ ...full, oversees: "kit:other" }))).toEqual([
      "objects.visit.checklists.oversees",
    ]);
    expect(issues(pack(full, { grantable: ["kit:report"], restricted: ["kit:manage"] }))).toEqual([
      "objects.visit.checklists.oversees",
    ]);
  });

  it("refuses requiredFor naming a state the object does not have, or a live one", () => {
    expect(issues(pack({ ...full, requiredFor: ["finished"] }))).toEqual([
      "objects.visit.checklists.requiredFor",
    ]);
    expect(issues(pack({ ...full, requiredFor: ["due"] }))).toEqual([
      "objects.visit.checklists.requiredFor",
    ]);
    expect(issues(pack({ ...full, requiredFor: ["done", "done"] }))).toEqual([
      "objects.visit.checklists.requiredFor",
    ]);
  });

  it("refuses onMissed naming a state the object does not have, a live one, or one with no move to it", () => {
    expect(issues(pack({ ...full, onMissed: "lost" }))).toEqual([
      "objects.visit.checklists.onMissed",
    ]);
    expect(issues(pack({ ...full, onMissed: "due" }))).toEqual([
      "objects.visit.checklists.onMissed",
    ]);
    expect(issues(pack({ ...full, onMissed: "done" }))).toEqual([
      "objects.visit.checklists.onMissed",
    ]);
    const noMove = pack(full);
    noMove.objects.visit.states.moves = noMove.objects.visit.states.moves.filter(
      (m) => m.to !== "missed",
    );
    expect(issues(noMove)).toEqual(["objects.visit.checklists.onMissed"]);
  });

  it("refuses unknown keys, as before", () => {
    expect(issues(pack({ ...full, overseers: "kit:manage" }))).not.toEqual([]);
  });
});

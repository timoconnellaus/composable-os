// Stage 59 step 2 (P2, P3): what the contract checks of a `checklists` declaration's `oversees`,
// `requiredFor` and `onMissed`. The host's side is apps/runner/test/factory-s59-2.test.ts.
import { describe, expect, it } from "vitest";
import { validateManifest } from "../src/index.ts";

function pack(checklists: Record<string, unknown>, options: { restricted?: string[] } = {}) {
  return {
    id: "insp",
    version: "1.0.0",
    contractVersion: 1,
    grantable: ["insp:manage", "insp:work"],
    restricted: options.restricted ?? ["insp:manage"],
    grantableLabels: {
      "insp:manage": "Inspections: oversee every visit's checklist.",
      "insp:work": "Inspections: do the visits assigned to you.",
    },
    objects: {
      visit: {
        label: "Visit",
        plural: "Visits",
        titleField: "title",
        fields: {
          title: { type: "text", label: "Title", required: true },
          assignee: { type: "user", label: "Assignee" },
          startsAt: { type: "datetime", label: "Starts at" },
          dueBy: { type: "datetime", label: "Due by" },
          checklist: { type: "checklist", label: "Checklist" },
          state: {
            type: "select",
            label: "State",
            options: [
              { value: "due", label: "Due" },
              { value: "done", label: "Done" },
              { value: "missed", label: "Missed" },
            ],
          },
        },
        states: {
          field: "state",
          initial: "due",
          moves: [
            { from: "due", to: "done", by: ["staff"], final: true },
            { from: "due", to: "missed", by: ["staff", "host"], final: true },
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

const AT = "objects.visit.checklists";
const issuesAt = (m: unknown, key: string) =>
  validateManifest(m).issues.filter(
    (i) => i.path === `${AT}.${key}` || i.path.startsWith(`${AT}.${key}.`),
  );
const checklistIssues = (m: unknown) =>
  validateManifest(m).issues.filter((i) => i.path.startsWith(AT));

describe("a checklists declaration's oversees, requiredFor and onMissed", () => {
  it("are accepted naming the pack's restricted permission and the object's states", () => {
    expect(
      checklistIssues(pack({ oversees: "insp:manage", requiredFor: ["done"], onMissed: "missed" })),
    ).toEqual([]);
  });

  it("are each optional: a declaration without them is today's", () => {
    expect(checklistIssues(pack({}))).toEqual([]);
    expect(checklistIssues(pack({ oversees: "insp:manage" }))).toEqual([]);
  });

  it("refuse oversees naming a permission the pack does not declare restricted", () => {
    expect(issuesAt(pack({ oversees: "insp:work" }), "oversees")).not.toEqual([]);
    expect(issuesAt(pack({ oversees: "insp:manage" }, { restricted: [] }), "oversees")).not.toEqual(
      [],
    );
  });

  it("refuse oversees naming another pack's permission", () => {
    expect(issuesAt(pack({ oversees: "rostering:manage" }), "oversees")).not.toEqual([]);
  });

  it("refuse requiredFor naming a state the object does not have", () => {
    expect(issuesAt(pack({ requiredFor: ["finished"] }), "requiredFor")).not.toEqual([]);
  });

  it("refuse onMissed naming a state the object does not have", () => {
    expect(issuesAt(pack({ onMissed: "lapsed" }), "onMissed")).not.toEqual([]);
  });
});

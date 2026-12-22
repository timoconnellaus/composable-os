// `readWith` (ADR 0402, amended 2026-12-22, issue #909): a field one extension adds to another's
// object is read by customers with that object's own signedIn or customerVia declaration. Only a
// field added to another extension's object takes it, and a signedIn may then open a record's
// identity alone. The host's side (the join and a runtime extension refused) is in
// packages/core/test/read-with.test.ts; a member reading it is apps/runner/test/programs-member-series.test.ts.
import { describe, expect, it } from "vitest";
import { validateManifest } from "../src/index.ts";

const KNOWN = { knownObjects: ["other.slot"] };

function pack(field: Record<string, unknown>, own: Record<string, unknown> = {}) {
  return {
    id: "adds",
    version: "1.0.0",
    contractVersion: 1,
    objects: {
      note: {
        label: "Note",
        plural: "Notes",
        titleField: "title",
        fields: { title: { type: "text", label: "Title", ...own } },
        signedIn: { read: [] },
      },
    },
    fields: { "other.slot": { number: { type: "number", label: "Number", ...field } } },
  };
}

const issues = (m: unknown) => validateManifest(m, KNOWN).issues.map((i) => [i.path, i.message]);

describe("readWith", () => {
  it("a field added to another extension's object may be read with its signedIn or customerVia", () => {
    expect(issues(pack({ readWith: ["signedIn"] }))).toEqual([]);
    expect(issues(pack({ readWith: ["signedIn", "customerVia"] }))).toEqual([]);
  });

  it("a signedIn may open a record's identity alone", () => {
    expect(issues(pack({}))).toEqual([]);
  });

  it("not a field of one's own object, nothing else, and nothing twice", () => {
    expect(issues(pack({}, { readWith: ["signedIn"] }))).toEqual([
      [
        "objects.note.fields.title.readWith",
        "Only a field added to another extension's object takes readWith: name your own object's fields in its declarations",
      ],
    ]);
    expect(issues(pack({ readWith: ["signedIn", "signedIn"] }))).toEqual([
      ["fields.other.slot.number.readWith", "readWith lists a declaration twice"],
    ]);
    expect(issues(pack({ readWith: ["public"] })).map(([path]) => path)).toEqual([
      expect.stringContaining("readWith"),
    ]);
    expect(issues(pack({ readWith: [] })).map(([path]) => path)).toEqual([
      expect.stringContaining("readWith"),
    ]);
  });
});

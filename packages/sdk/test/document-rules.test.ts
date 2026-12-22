// Rules on a document's content, refs that refuse a delete and an object's replacement (ADR 1340):
// what the contract checks of each, and the walk the host runs. The host's side (the refusals on
// every write, at publish and on delete, and the restore's mapping) is shown in
// apps/runner/test/document-rules.test.ts.
import { describe, expect, it } from "vitest";
import {
  type DocumentRuleSpec,
  type DocumentSchema,
  documentRefs,
  documentRuleApplies,
  documentRuleFaults,
  validateManifest,
} from "../src/index.ts";

const SCHEMA: DocumentSchema = {
  defs: {
    set: {
      type: "union",
      tag: "kind",
      variants: {
        reps: {
          type: "object",
          fields: {
            reps: { type: "number" },
            load: { type: "number", optional: true },
          },
        },
        time: { type: "object", fields: { seconds: { type: "number" } } },
      },
    },
    block: {
      type: "object",
      fields: {
        label: { type: "text" },
        sets: { type: "array", max: 10, of: { type: "use", def: "set" } },
      },
    },
  },
  root: {
    type: "object",
    fields: {
      warmup: { type: "array", max: 5, optional: true, of: { type: "use", def: "set" } },
      blocks: { type: "array", max: 10, of: { type: "use", def: "block" } },
      tag: { type: "ref", to: "reg.label", optional: true, refuseDelete: true },
    },
  },
};

const NO_LOAD: DocumentRuleSpec = {
  key: "noLoad",
  at: "set",
  absent: "load",
  when: { field: "kind", in: ["class"] },
  on: "write",
  message: "No load here",
};
const NOT_EMPTY: DocumentRuleSpec = {
  key: "notEmpty",
  at: "block",
  notEmpty: "sets",
  on: "publish",
  message: "A block holds a set",
};

function pack(rules: unknown, object: Record<string, unknown> = {}) {
  return {
    id: "reg",
    version: "1.0.0",
    contractVersion: 1,
    objects: {
      plan: {
        label: "Plan",
        plural: "Plans",
        titleField: "name",
        fields: {
          name: { type: "text", label: "Name", required: true },
          kind: {
            type: "select",
            label: "Kind",
            options: [
              { value: "class", label: "Class" },
              { value: "client", label: "Client" },
            ],
          },
          layout: { type: "document", label: "Layout", schema: SCHEMA, rules },
        },
      },
      label: {
        label: "Tag",
        plural: "Tags",
        titleField: "name",
        fields: {
          name: { type: "text", label: "Name", required: true },
          next: { type: "relation", label: "Next", to: "reg.label" },
          many: { type: "relation", label: "Many", to: "reg.label", many: true },
          other: { type: "relation", label: "Other", to: "reg.plan" },
        },
        ...object,
      },
    },
  };
}

const issues = (m: unknown) =>
  validateManifest(m)
    .issues.filter((i) => i.path.includes("rules") || i.path.includes("replacedBy"))
    .map((i) => i.path);

describe("the contract's checks of a document's rules", () => {
  it("accepts rules over a definition's keys, with a select field's values", () => {
    expect(validateManifest(pack([NO_LOAD, NOT_EMPTY])).issues).toEqual([]);
    expect(issues(pack([{ ...NOT_EMPTY, at: "root", notEmpty: "blocks" }]))).toEqual([]);
  });

  it("refuses an unknown definition, key, list or when", () => {
    expect(issues(pack([{ ...NO_LOAD, at: "lift" }]))).toEqual([
      "objects.plan.fields.layout.rules.0.at",
    ]);
    expect(issues(pack([{ ...NO_LOAD, absent: "weight" }]))).toEqual([
      "objects.plan.fields.layout.rules.0.absent",
    ]);
    expect(issues(pack([{ ...NOT_EMPTY, notEmpty: "label" }]))).toEqual([
      "objects.plan.fields.layout.rules.0.notEmpty",
    ]);
    expect(issues(pack([{ ...NO_LOAD, when: { field: "name", in: ["x"] } }]))).toEqual([
      "objects.plan.fields.layout.rules.0.when",
    ]);
    expect(issues(pack([{ ...NO_LOAD, when: { field: "kind", in: ["online"] } }]))).toEqual([
      "objects.plan.fields.layout.rules.0.when.in",
    ]);
  });

  it("refuses two checks, none, a key used twice and a bad `on`", () => {
    expect(issues(pack([{ ...NO_LOAD, notEmpty: "sets" }]))).toContain(
      "objects.plan.fields.layout.rules.0",
    );
    expect(issues(pack([NO_LOAD, { ...NO_LOAD }]))).toEqual([
      "objects.plan.fields.layout.rules.1.key",
    ]);
    expect(issues(pack([{ ...NO_LOAD, on: "save" }]))).toEqual([
      "objects.plan.fields.layout.rules.0.on",
    ]);
  });

  it("takes rules on a document field only", () => {
    const m = pack([NO_LOAD]);
    (m.objects.plan.fields.name as Record<string, unknown>).rules = [NO_LOAD];
    expect(issues(m)).toEqual(["objects.plan.fields.name.rules"]);
  });
});

describe("an object's replacement", () => {
  it("is a relation of the object to one of itself", () => {
    expect(validateManifest(pack([], { replacedBy: "next" })).issues).toEqual([]);
    for (const field of ["many", "other", "name", "gone"]) {
      expect(issues(pack([], { replacedBy: field }))).toEqual(["objects.label.replacedBy"]);
    }
  });
});

describe("the walk the host runs", () => {
  const layout = {
    warmup: [{ kind: "reps", reps: 5, load: 10 }],
    blocks: [
      {
        label: "A",
        sets: [
          { kind: "time", seconds: 30 },
          { kind: "reps", reps: 8, load: 20 },
        ],
      },
      { label: "B", sets: [] },
    ],
  };

  it("finds every value of a definition, wherever it is", () => {
    expect(documentRuleFaults(SCHEMA, [NO_LOAD], layout)).toEqual([
      { rule: "noLoad", path: ["warmup", 0, "load"], message: "No load here" },
      { rule: "noLoad", path: ["blocks", 0, "sets", 1, "load"], message: "No load here" },
    ]);
    expect(documentRuleFaults(SCHEMA, [NOT_EMPTY], layout)).toEqual([
      { rule: "notEmpty", path: ["blocks", 1, "sets"], message: "A block holds a set" },
    ]);
    expect(documentRuleFaults(SCHEMA, [NO_LOAD, NOT_EMPTY], { blocks: [] })).toEqual([]);
  });

  it("holds only where its when does", () => {
    expect(documentRuleApplies(NO_LOAD, { kind: "class" })).toBe(true);
    expect(documentRuleApplies(NO_LOAD, { kind: "client" })).toBe(false);
    expect(documentRuleApplies(NO_LOAD, {})).toBe(false);
    expect(documentRuleApplies(NOT_EMPTY, {})).toBe(true);
  });

  it("marks a ref that refuses a delete", () => {
    expect(documentRefs(SCHEMA, { blocks: [], tag: "label_1" })).toEqual([
      { to: "reg.label", id: "label_1", path: ["tag"], refuseDelete: true },
    ]);
  });
});

describe("pinnedBy: the records that run a publishable object's versions (ADR 1340, amended 2026-12-22)", () => {
  const pack = (pinnedBy: Record<string, unknown>) => ({
    id: "pins",
    version: "1.0.0",
    contractVersion: 1,
    objects: {
      plan: {
        label: "Plan",
        plural: "Plans",
        titleField: "title",
        fields: { title: { type: "text", label: "Title" } },
        publishable: { content: ["title"], pinnedBy },
      },
      run: {
        label: "Run",
        plural: "Runs",
        titleField: "name",
        fields: {
          name: { type: "text", label: "Name" },
          plan: { type: "relation", label: "Plan", to: "pins.plan" },
          planVersion: { type: "number", label: "Version" },
          state: {
            type: "select",
            label: "State",
            options: [
              { value: "active", label: "Active" },
              { value: "ended", label: "Ended" },
            ],
          },
        },
      },
    },
  });
  const issues = (pin: Record<string, unknown>) =>
    validateManifest(pack(pin))
      .issues.filter((i) => i.path.includes("pinnedBy"))
      .map((i) => i.path);
  const good = {
    object: "run",
    field: "plan",
    version: "planVersion",
    live: { field: "state", in: ["active"] },
  };

  it("names an object of the extension, its relation here, a number field and live values", () => {
    expect(issues(good)).toEqual([]);
  });

  it("refuses anything else, each at its own path", () => {
    expect(issues({ ...good, object: "nope" })).toEqual([
      "objects.plan.publishable.pinnedBy.object",
    ]);
    expect(issues({ ...good, field: "name" })).toEqual(["objects.plan.publishable.pinnedBy.field"]);
    expect(issues({ ...good, version: "name" })).toEqual([
      "objects.plan.publishable.pinnedBy.version",
    ]);
    expect(issues({ ...good, live: { field: "state", in: ["gone"] } })).toEqual([
      "objects.plan.publishable.pinnedBy.live",
    ]);
  });
});

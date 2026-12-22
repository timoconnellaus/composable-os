// A pick-or-add list (ADR 0246, amended 2026-12-11): a select whose options admins add to may
// declare none, as Equipment's Location does; any other select still needs its options.
import { describe, expect, it } from "vitest";
import { defineExtension, toManifest, validateManifest } from "../src/index.ts";

function issues(field: Record<string, unknown>) {
  return validateManifest(
    toManifest(
      defineExtension({
        id: "kit",
        version: "1.0.0",
        contractVersion: 1,
        objects: {
          item: {
            label: "Item",
            plural: "Items",
            titleField: "name",
            fields: {
              name: { type: "text", label: "Name", required: true },
              where: { label: "Where", ...field } as never,
            },
          },
        },
      }),
    ),
  )
    .issues.filter((i) => i.path.includes("where"))
    .map((i) => `${i.path}: ${i.message}`);
}

describe("a select's options", () => {
  it("may be none when admins add them (a pick-or-add list)", () => {
    expect(issues({ type: "select", editableOptions: true, options: [] })).toEqual([]);
    expect(issues({ type: "select", editableOptions: true })).toEqual([]);
    expect(issues({ type: "multiSelect", editableOptions: true, options: [] })).toEqual([]);
  });

  it("are needed otherwise", () => {
    expect(issues({ type: "select", options: [] })).toEqual([
      "objects.item.fields.where.options: select fields need options",
    ]);
    expect(issues({ type: "select", editableOptions: false })).toEqual([
      "objects.item.fields.where.options: select fields need options",
    ]);
  });
});

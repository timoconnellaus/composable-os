// The queue's and the library's models (stage 86 Parts F and G, `lists.ts`): the one rule the
// staff app and a pack's own screen draw a queue and a library by. One test for each rule.
import { describe, expect, it } from "vitest";
import {
  actionFor,
  actOf,
  choiceLabel,
  choicesOf,
  daysWaited,
  duplicateValues,
  type Facet,
  facetCounts,
  facetFilter,
  facetsOf,
  filterOfUse,
  groupQueue,
  hasNewButton,
  keyWords,
  type ListField,
  type ListObject,
  libraryFilter,
  madeOn,
  matchesWhen,
  NONE,
  pictureField,
  queueField,
  queueModel,
  queueQuery,
  rowDetailFields,
  sheetFor,
  thumbnailOf,
  usesOf,
} from "../src/lists.ts";

function field(name: string, more: Partial<ListField> = {}): ListField {
  return {
    name,
    label: keyWords(name),
    type: "string",
    fieldType: "text",
    multi: false,
    filterable: true,
    sortable: true,
    readOnly: false,
    internal: false,
    extension: "shop",
    options: null,
    ...more,
  };
}

function select(name: string, values: string[], more: Partial<ListField> = {}): ListField {
  return field(name, {
    type: "enum",
    fieldType: "select",
    options: { choices: values.map((value) => ({ value, label: keyWords(value) })) },
    ...more,
  });
}

const order: ListObject = {
  name: "shop.order",
  label: "Order",
  plural: "Orders",
  role: "work",
  titleField: "number",
  states: { field: "state" },
  queue: { waiting: ["to_pack", "packed"], order: { field: "createdAt", direction: "asc" } },
  act: {
    inPlace: [
      { tool: "markPacked", when: { state: "to_pack" } },
      { tool: "markSent", when: { kind: "post", state: "packed" }, final: true },
      { tool: "markCollected", when: { kind: "collect", state: "packed" } },
    ],
    sheet: { tool: "markSent", fields: ["tracking"], when: { kind: "post" }, final: true },
  },
  fields: [
    field("number"),
    select("state", ["to_pack", "packed", "sent", "collected"]),
    select("kind", ["post", "collect"]),
    field("tracking"),
    field("createdAt", { type: "datetime", extension: null }),
    field("updatedAt", { type: "datetime", extension: null }),
  ],
};

const exercise: ListObject = {
  name: "programs.exercise",
  label: "Exercise",
  plural: "Exercises",
  role: "library",
  titleField: "name",
  layouts: { gallery: ["photo"] },
  byHand: {},
  fields: [
    field("name"),
    field("slug", { fieldType: "slug" }),
    select("level", ["beginner", "intermediate", "advanced"]),
    field("theme", { type: "id", fieldType: "relation", options: { to: "programs.theme" } }),
    field("coach", { type: "id", fieldType: "relation", options: { to: "person" } }),
    field("unilateral", { type: "boolean", fieldType: "boolean" }),
    field("photo", { type: "json", fieldType: "image", filterable: false }),
    field("themeName", { options: { snapshotOf: "theme" } }),
    field("uses", { type: "number", readOnly: true }),
    field("archivedAt", { type: "datetime" }),
  ],
};

describe("words", () => {
  it("says a key in words", () => {
    expect(keyWords("markSent")).toBe("Mark sent");
    expect(keyWords("to_pack")).toBe("To pack");
  });

  it("reads a select's choices and a value's words", () => {
    const kind = order.fields.find((f) => f.name === "kind");
    expect(choicesOf(kind).map((c) => c.value)).toEqual(["post", "collect"]);
    expect(choiceLabel(kind, "post")).toBe("Post");
    expect(choiceLabel(kind, "courier")).toBe("Courier");
    expect(choiceLabel(kind, null)).toBe("");
    expect(choicesOf(undefined)).toEqual([]);
  });
});

describe("act", () => {
  it("matches a when on every field it names, an array as any of", () => {
    expect(matchesWhen(undefined, {})).toBe(true);
    expect(matchesWhen({ state: "packed" }, { state: "packed" })).toBe(true);
    expect(matchesWhen({ state: ["to_pack", "packed"] }, { state: "sent" })).toBe(false);
    expect(
      matchesWhen({ kind: "post", state: "packed" }, { kind: "collect", state: "packed" }),
    ).toBe(false);
  });

  it("gives a row the first in-place action that matches, and the sheet when it applies", () => {
    const act = actOf(order.act);
    expect(actionFor(act, { state: "to_pack", kind: "post" })).toMatchObject({
      tool: "markPacked",
    });
    expect(actionFor(act, { state: "packed", kind: "collect" })).toMatchObject({
      tool: "markCollected",
    });
    expect(actionFor(act, { state: "sent", kind: "post" })).toBeNull();
    expect(sheetFor(act, { kind: "post" })).toMatchObject({ tool: "markSent" });
    expect(sheetFor(act, { kind: "collect" })).toBeNull();
    expect(actionFor(actOf(null), {})).toBeNull();
  });
});

describe("the queue", () => {
  it("reads its field from the queue, else the states", () => {
    expect(queueField(order)).toBe("state");
    expect(queueField({ queue: { field: "status" }, states: null })).toBe("status");
    expect(queueField({ queue: null, states: null })).toBeNull();
  });

  it("has no model without a queue or a field to filter by", () => {
    expect(queueModel({ ...order, queue: null })).toBeNull();
    expect(queueModel({ ...order, states: null })).toBeNull();
    expect(queueModel(order)?.waiting).toEqual(["to_pack", "packed"]);
  });

  it("asks for what waits in the queue's order, and what is done latest first", () => {
    const model = queueModel(order);
    if (!model) throw new Error("no queue");
    expect(queueQuery(model, "waiting", order.fields)).toEqual({
      filter: { field: "state", op: "in", value: ["to_pack", "packed"] },
      sort: { field: "createdAt", direction: "asc" },
    });
    const extra = { field: "kind", op: "eq", value: "post" } as const;
    expect(queueQuery(model, "done", order.fields, extra)).toEqual({
      filter: {
        and: [{ field: "state", op: "not_in", value: ["to_pack", "packed"] }, extra],
      },
      sort: { field: "updatedAt", direction: "desc" },
    });
    expect(queueQuery(model, "done", [{ name: "createdAt", sortable: true }]).sort.field).toBe(
      "createdAt",
    );
  });

  it("groups by state in the declared order, an unknown state last, an empty one left out", () => {
    const model = queueModel(order);
    if (!model) throw new Error("no queue");
    const rows = [
      { id: "a", values: { state: "packed" } },
      { id: "b", values: { state: "held" } },
      { id: "c", values: { state: "to_pack" } },
      { id: "d", values: { state: "packed" } },
    ];
    const groups = groupQueue(rows, model);
    expect(groups.map((g) => [g.value, g.label, g.rows.map((r) => r.id)])).toEqual([
      ["to_pack", "To pack", ["c"]],
      ["packed", "Packed", ["a", "d"]],
      ["held", "held", ["b"]],
    ]);
  });

  it("shows on a row's second line the selects its actions ask about, never its state", () => {
    expect(rowDetailFields(order).map((f) => f.name)).toEqual(["kind"]);
  });

  it("counts whole days waited", () => {
    const now = Date.parse("2026-12-02T10:00:00Z");
    expect(daysWaited("2026-11-29T09:00:00Z", now)).toBe(3);
    expect(daysWaited("2026-12-02T09:00:00Z", now)).toBe(0);
    expect(daysWaited(null, now)).toBeNull();
    expect(daysWaited("soon", now)).toBeNull();
  });
});

describe("the library", () => {
  const facets = facetsOf(exercise);
  const byName = (name: string) => facets.find((f) => f.field.name === name) as Facet;

  it("offers a filter for each select, relation to a pack's object and yes/no field", () => {
    expect(facets.map((f) => [f.field.name, f.kind, f.to])).toEqual([
      ["level", "select", null],
      ["theme", "relation", "programs.theme"],
      ["unilateral", "boolean", null],
    ]);
  });

  it("filters a facet by its chosen values, none as empty, No as not yes", () => {
    expect(facetFilter(byName("level"), [])).toBeNull();
    expect(facetFilter(byName("level"), ["beginner"])).toEqual({
      field: "level",
      op: "in",
      value: ["beginner"],
    });
    expect(facetFilter(byName("level"), ["beginner", NONE])).toEqual({
      or: [
        { field: "level", op: "in", value: ["beginner"] },
        { field: "level", op: "is_null" },
      ],
    });
    expect(facetFilter(byName("unilateral"), ["true"])).toEqual({
      field: "unilateral",
      op: "eq",
      value: true,
    });
    expect(facetFilter(byName("unilateral"), ["false"])).toEqual({
      or: [
        { field: "unilateral", op: "neq", value: true },
        { field: "unilateral", op: "is_null" },
      ],
    });
  });

  it("reads with the search, every facet but the one counted, and archived or not", () => {
    const query = { search: " squat ", chosen: { level: ["beginner"] }, archived: false };
    expect(libraryFilter(exercise, query)).toEqual({
      and: [
        { field: "name", op: "contains", value: "squat" },
        { field: "level", op: "in", value: ["beginner"] },
        { field: "archivedAt", op: "is_null" },
      ],
    });
    expect(libraryFilter(exercise, { ...query, search: "", archived: true }, "level")).toEqual({
      field: "archivedAt",
      op: "is_not_null",
    });
    expect(
      libraryFilter(
        { fields: [field("name")], titleField: "name" },
        { ...query, chosen: {}, search: "" },
      ),
    ).toBeUndefined();
  });

  it("counts a select in its declared order and a relation most used first, none last", () => {
    expect(
      facetCounts(byName("level"), [
        { value: "advanced", count: 2 },
        { value: null, count: 1 },
        { value: "beginner", count: 5 },
      ]),
    ).toEqual([
      { value: "beginner", count: 5 },
      { value: "advanced", count: 2 },
      { value: NONE, count: 1 },
    ]);
    expect(
      facetCounts(
        byName("theme"),
        [
          { value: "th_pull", count: 3 },
          { value: "th_legs", count: 9 },
        ],
        ["th_core"],
      ),
    ).toEqual([
      { value: "th_legs", count: 9 },
      { value: "th_pull", count: 3 },
      { value: "th_core", count: 0 },
    ]);
  });

  it("copies what a person may write, named as a copy, never a slug, a state or what the host keeps", () => {
    const copy = duplicateValues(
      { ...exercise, states: { field: "level" } },
      {
        name: "Goblet squat",
        slug: "goblet-squat",
        level: "beginner",
        theme: "th_legs",
        themeName: "Legs",
        uses: 4,
        unilateral: false,
        photo: null,
        archivedAt: "2026-11-01T00:00:00Z",
      },
      "Goblet squat (copy)",
    );
    expect(copy).toEqual({ name: "Goblet squat (copy)", theme: "th_legs", unilateral: false });
  });

  it("finds its picture and a picture's thumbnail", () => {
    expect(pictureField(exercise)?.name).toBe("photo");
    expect(pictureField({ fields: [field("name")] })).toBeNull();
    expect(thumbnailOf({ media: "med 1" })).toBe("/api/media/med%201?w=96");
    expect(thumbnailOf({ media: "m" }, 320)).toBe("/api/media/m?w=320");
    expect(thumbnailOf(null)).toBeNull();
  });
});

describe("used in and made on", () => {
  const block: ListObject = {
    name: "programs.block",
    label: "Block",
    role: "log",
    byHand: { on: "exercise" },
    fields: [
      field("exercise", {
        type: "id",
        fieldType: "relation",
        options: { to: "programs.exercise" },
      }),
      field("exerciseName", {
        fieldType: "relation",
        options: { to: "programs.exercise", snapshotOf: "exercise" },
      }),
    ],
  };

  it("lists the relations that point at an object, and the filter of one record's uses", () => {
    const uses = usesOf([exercise, block], "programs.exercise");
    expect(uses.map((u) => [u.object.name, u.field.name])).toEqual([
      ["programs.block", "exercise"],
    ]);
    expect(filterOfUse(uses[0] as (typeof uses)[number], "ex_1")).toEqual({
      field: "exercise",
      op: "eq",
      value: "ex_1",
    });
  });

  it("lists the objects made by hand on a record, which have no New button of their own", () => {
    expect(madeOn([exercise, block], "programs.exercise")).toEqual([
      { object: block, field: "exercise" },
    ]);
    expect(hasNewButton(block)).toBe(false);
    expect(hasNewButton(exercise)).toBe(true);
    expect(hasNewButton({ role: "library", byHand: null })).toBe(false);
  });
});

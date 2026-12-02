// Stage 86 Part G (ADR 1080, U28): which part an object's list draws from its role, which in-place
// action a queue's row shows, how a queue groups and orders what waits, a library's filters and
// their counts, what a duplicate copies, where a record is used and which forms a record's page
// offers (acceptance criterion 7 of step 1).
import { describe, expect, it } from "vitest";
import {
  duplicateValues,
  type Facet,
  facetCounts,
  facetFilter,
  facetsOf,
  groupQueue,
  hasNewButton,
  libraryFilter,
  listPart,
  madeOn,
  NONE,
  queueModel,
  queueQuery,
  rowDetailFields,
  thumbnailOf,
  usesOf,
} from "../src/components/lists/list-model.ts";
import type { FieldInfo, ObjectInfo } from "../src/lib/schema.ts";
import { actionFor, actOf } from "../src/lib/slice-map.ts";

function field(name: string, over: Partial<FieldInfo> = {}): FieldInfo {
  return {
    name,
    label: name.charAt(0).toUpperCase() + name.slice(1),
    type: "text",
    fieldType: "text",
    enumValues: null,
    multi: false,
    filterable: true,
    sortable: true,
    readOnly: false,
    internal: false,
    required: false,
    track: false,
    extension: "shop",
    description: null,
    options: null,
    ...over,
  };
}

const select = (name: string, values: string[], over: Partial<FieldInfo> = {}) =>
  field(name, {
    type: "enum",
    fieldType: "select",
    enumValues: values,
    options: {
      choices: values.map((v) => ({ value: v, label: v.replace("_", " ").toUpperCase() })),
    },
    ...over,
  });

const relation = (name: string, to: string, over: Partial<FieldInfo> = {}) =>
  field(name, { type: "id", fieldType: "relation", options: { to }, ...over });

function object(name: string, over: Partial<ObjectInfo> = {}): ObjectInfo {
  return {
    name,
    label: "Thing",
    plural: "Things",
    icon: null,
    titleField: "name",
    extension: name.split(".")[0] ?? null,
    description: null,
    view: `rec_${name}`,
    role: null,
    partOf: null,
    heldBy: null,
    queue: null,
    act: null,
    fields: [field("name")],
    place: null,
    navigation: "none",
    stages: null,
    capacity: null,
    sellable: null,
    states: null,
    publishable: null,
    timelineLinks: [],
    ownerField: null,
    navigationOrder: 100,
    titleDefaultFrom: [],
    layouts: { board: [], calendar: null, gallery: [] },
    byHand: null,
    ...over,
  };
}

/** Shop's shipment, as its pack declares it. */
const shipment = object("shop.shipment", {
  label: "Shipment",
  plural: "Shipments",
  role: "work",
  states: { field: "state", moves: [] },
  queue: {
    waiting: ["to_pack", "packed", "ready"],
    field: null,
    order: { field: "createdAt", direction: "asc" },
  },
  act: {
    inPlace: [
      { tool: "markPacked", when: { state: "to_pack" }, undo: { move: "to_pack" } },
      { tool: "markSent", when: { kind: "post", state: "packed" }, final: true },
      { tool: "markReady", when: { kind: "collect", state: "packed" } },
      { tool: "markCollected", when: { state: "ready" }, final: true },
    ],
    sheet: { tool: "markSent", fields: ["tracking"], final: true },
  },
  fields: [
    field("name"),
    select("state", ["to_pack", "packed", "ready", "sent", "collected"]),
    select("kind", ["post", "collect"]),
    field("tracking"),
    field("updatedAt", { type: "datetime", extension: null }),
  ],
});

describe("the part a list draws", () => {
  it("follows the role", () => {
    expect(listPart(shipment)).toBe("queue");
    expect(listPart(object("programs.exercise", { role: "library" }))).toBe("library");
    expect(listPart(object("shop.delivery", { role: "setup" }))).toBe("generic");
    expect(listPart(object("ticketing.ticket", { role: "log" }))).toBe("log");
    // A scheduled object opens on its week calendar (ADR 1080, amended 2026-12-02); the table
    // asked for is the generic list, as is one that somehow names no date.
    const scheduled = object("bookings.class", { role: "scheduled" });
    const byDate = { ...scheduled, layouts: { ...scheduled.layouts, calendar: { date: "at" } } };
    expect(listPart(byDate as ObjectInfo)).toBe("calendar");
    expect(listPart(byDate as ObjectInfo, { vt: "table" })).toBe("generic");
    expect(listPart(byDate as ObjectInfo, { table: true })).toBe("generic");
    expect(
      listPart({ ...scheduled, layouts: { ...scheduled.layouts, calendar: null } } as ObjectInfo),
    ).toBe("generic");
    // A core object (a person, a task) has no role: today's list.
    expect(listPart(object("task"))).toBe("generic");
  });

  it("keeps today's screens for a sold object whose editor is not built, and a child", () => {
    expect(listPart(object("shop.item", { role: "sold" }))).toBe("generic");
    expect(listPart(object("shop.variant", { role: "sold", partOf: "item" }))).toBe("generic");
    expect(listPart(object("x.gift", { role: "sold" }))).toBe("library");
  });

  it("draws a work object with no field to read its waiting states from as the generic list", () => {
    // A deal waits on stage types: its board.
    const deal = object("deals.deal", {
      role: "work",
      queue: { waiting: ["open"], field: null, order: { field: "createdAt", direction: "asc" } },
    });
    expect(listPart(deal)).toBe("generic");
  });

  it("opens the generic list where the URL names a board or the table, never for a log", () => {
    expect(listPart(shipment, { vt: "board" })).toBe("generic");
    expect(listPart(shipment, { table: true })).toBe("generic");
    expect(listPart(object("ticketing.ticket", { role: "log" }), { table: true })).toBe("log");
  });

  it("offers New only for a form not opened on another record, never for a log", () => {
    const form = {
      label: "New thing",
      help: null,
      fields: [],
      on: null,
      narrow: {},
      set: {},
      tool: null,
    };
    expect(hasNewButton({ role: "library", byHand: form })).toBe(true);
    expect(hasNewButton({ role: "log", byHand: { ...form, on: "event" } })).toBe(false);
    expect(hasNewButton({ role: "library", byHand: null })).toBe(false);
  });
});

describe("a queue's rows", () => {
  const rec = (id: string, state: string, kind = "post") => ({ id, values: { state, kind } });

  it("picks the in-place action whose when matches the record", () => {
    const act = actOf(shipment.act);
    expect(actionFor(act, { state: "to_pack", kind: "post" })).toMatchObject({
      tool: "markPacked",
    });
    expect(actionFor(act, { state: "packed", kind: "post" })).toMatchObject({ tool: "markSent" });
    expect(actionFor(act, { state: "packed", kind: "collect" })).toMatchObject({
      tool: "markReady",
    });
    expect(actionFor(act, { state: "sent", kind: "post" })).toBeNull();
  });

  it("groups by waiting state in the states' order, keeping the records' order", () => {
    const model = queueModel(shipment);
    expect(model).not.toBeNull();
    if (!model) return;
    const groups = groupQueue([rec("a", "packed"), rec("b", "to_pack"), rec("c", "packed")], model);
    expect(groups.map((g) => [g.value, g.label, g.rows.map((r) => r.id)])).toEqual([
      ["to_pack", "TO PACK", ["b"]],
      ["packed", "PACKED", ["a", "c"]],
    ]);
  });

  it("reads what waits oldest first, and what is done newest first", () => {
    const model = queueModel(shipment);
    if (!model) throw new Error("no model");
    expect(queueQuery(model, "waiting", shipment.fields)).toEqual({
      filter: { field: "state", op: "in", value: ["to_pack", "packed", "ready"] },
      sort: { field: "createdAt", direction: "asc" },
    });
    const done = queueQuery(model, "done", shipment.fields, {
      field: "kind",
      op: "eq",
      value: "post",
    });
    expect(done.filter).toEqual({
      and: [
        { field: "state", op: "not_in", value: ["to_pack", "packed", "ready"] },
        { field: "kind", op: "eq", value: "post" },
      ],
    });
    expect(done.sort).toEqual({ field: "updatedAt", direction: "desc" });
  });

  it("says on the second line the choices its actions depend on, not the state", () => {
    expect(rowDetailFields(shipment).map((f) => f.name)).toEqual(["kind"]);
  });
});

describe("a library's filters", () => {
  const exercise = object("programs.exercise", {
    role: "library",
    titleField: "name",
    fields: [
      field("name", { extension: "programs" }),
      select("pattern", ["push", "pull"], { extension: "programs" }),
      relation("equipment", "equipment.item", { extension: "programs" }),
      relation("author", "person", { extension: "programs" }),
      field("loaded", { type: "boolean", fieldType: "boolean", extension: "programs" }),
      field("notes", { extension: "programs" }),
      field("archivedAt", {
        type: "datetime",
        fieldType: "datetime",
        readOnly: true,
        extension: "programs",
      }),
      field("key", { internal: true, extension: "programs" }),
    ],
  });

  it("offers a select, a relation to an extension object and a yes/no field", () => {
    expect(facetsOf(exercise).map((f) => [f.field.name, f.kind])).toEqual([
      ["pattern", "select"],
      ["equipment", "relation"],
      ["loaded", "boolean"],
    ]);
  });

  it("filters by the choices, empty included, and a facet counts under the others' choices", () => {
    const [pattern, equipment, loaded] = facetsOf(exercise) as [Facet, Facet, Facet];
    expect(facetFilter(pattern, ["push"])).toEqual({ field: "pattern", op: "in", value: ["push"] });
    expect(facetFilter(equipment, ["eq_1", NONE])).toEqual({
      or: [
        { field: "equipment", op: "in", value: ["eq_1"] },
        { field: "equipment", op: "is_null" },
      ],
    });
    expect(facetFilter(loaded, ["true"])).toEqual({ field: "loaded", op: "eq", value: true });
    expect(facetFilter(pattern, [])).toBeNull();
    const query = {
      search: " squat ",
      chosen: { pattern: ["push"], loaded: ["true"] },
      archived: false,
    };
    expect(libraryFilter(exercise, query, "pattern")).toEqual({
      and: [
        { field: "name", op: "contains", value: "squat" },
        { field: "loaded", op: "eq", value: true },
        { field: "archivedAt", op: "is_null" },
      ],
    });
    expect(libraryFilter(exercise, { search: "", chosen: {}, archived: true })).toEqual({
      field: "archivedAt",
      op: "is_not_null",
    });
  });

  it("counts a select's values in its declared order, records with none last", () => {
    const [pattern, equipment] = facetsOf(exercise) as [Facet, Facet];
    expect(
      facetCounts(pattern, [
        { value: "pull", count: 4 },
        { value: null, count: 2 },
      ]),
    ).toEqual([
      { value: "pull", count: 4 },
      { value: NONE, count: 2 },
    ]);
    // A chosen value nothing has any more stays, to be unchosen; a relation's most used first.
    expect(
      facetCounts(
        equipment,
        [
          { value: "a", count: 1 },
          { value: "b", count: 3 },
        ],
        ["c"],
      ),
    ).toEqual([
      { value: "b", count: 3 },
      { value: "a", count: 1 },
      { value: "c", count: 0 },
    ]);
  });

  it("shows a picture from the media library as a thumbnail", () => {
    expect(thumbnailOf({ media: "med 1" })).toBe("/api/media/med%201?w=96");
    expect(thumbnailOf(null)).toBeNull();
  });
});

describe("duplicate", () => {
  it("copies what a person writes, named as a copy, never what the host keeps or the state", () => {
    const post = object("content.post", {
      role: "library",
      titleField: "title",
      states: { field: "state", moves: [] },
      fields: [
        field("title", { extension: "content" }),
        field("summary", { extension: "content" }),
        field("slug", { fieldType: "slug", extension: "content" }),
        select("state", ["draft", "live"], { extension: "content" }),
        field("body", { readOnly: true, extension: "content" }),
        field("code", { internal: true, extension: "content" }),
        field("archivedAt", { readOnly: true, extension: "content" }),
        field("createdAt", { extension: null }),
        field("empty", { extension: "content" }),
      ],
    });
    expect(
      duplicateValues(
        post,
        {
          title: "Welcome",
          summary: "Hello",
          slug: "welcome",
          state: "live",
          body: "{}",
          code: "x",
          archivedAt: null,
          createdAt: "2026-01-01",
          empty: null,
        },
        "Welcome (copy)",
      ),
    ).toEqual({ title: "Welcome (copy)", summary: "Hello" });
  });
});

describe("used in, and the forms a record's page offers", () => {
  const event = object("ticketing.event", { label: "Event", role: "sold" });
  const ticket = object("ticketing.ticket", {
    label: "Ticket",
    role: "log",
    fields: [relation("event", "ticketing.event"), relation("holder", "person")],
    byHand: {
      label: "Add a guest",
      help: null,
      fields: ["tickettype", "holder"],
      on: "event",
      narrow: {},
      set: {},
      tool: null,
    },
  });
  const tickettype = object("ticketing.tickettype", {
    fields: [relation("event", "ticketing.event")],
  });
  const enrolment = object("courses.enrolment", {
    role: "log",
    fields: [relation("holder", "person")],
    byHand: {
      label: "Give a course",
      help: null,
      fields: ["course"],
      on: "holder",
      narrow: {},
      set: {},
      tool: null,
    },
  });
  const all = [event, ticket, tickettype, enrolment];

  it("lists every relation that points at the object", () => {
    expect(usesOf(all, "ticketing.event").map((u) => `${u.object.name}.${u.field.name}`)).toEqual([
      "ticketing.ticket.event",
      "ticketing.tickettype.event",
    ]);
  });

  it("offers a log's form on the record its byHand.on names", () => {
    expect(madeOn(all, "ticketing.event").map((m) => [m.object.byHand?.label, m.field])).toEqual([
      ["Add a guest", "event"],
    ]);
    expect(madeOn(all, "person").map((m) => m.object.byHand?.label)).toEqual(["Give a course"]);
    expect(madeOn(all, "ticketing.tickettype")).toEqual([]);
  });
});

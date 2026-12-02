// Search hits placed in their slice (stage 86 Part E): `placeHits` reads what decides where a hit
// opens (its record, its parent's page tab listing it) through the operations the person calls,
// and `hitGroups` lists them People first, then the slices in order, then across the business.
// The operations are answered by the tests' stub of the one server function.
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { ObjectInfo } from "../src/lib/schema.ts";
import { hitGroups, type PlacedHit, placeHits } from "../src/lib/search-slices.ts";
import type { MySlice, SliceMenu } from "../src/lib/slice-map.ts";
import { answerOperations } from "./stubs/call-operation.ts";

const slice = (key: string, label: string): MySlice => ({
  key,
  label,
  icon: null,
  home: { route: `/home/${key}`, numbers: [], queue: null, screen: null },
  places: [],
  settingsRoute: null,
});

const MENU: SliceMenu = {
  landing: null,
  slices: [slice("classes", "Classes"), slice("events", "Events")],
  across: [],
  places: [],
  objectSlices: {
    "bookings.class": "classes",
    "bookings.booking": "classes",
    "ticketing.event": "events",
    "ticketing.ticket": "events",
  },
};

const relation = (name: string, to: string, required = false) => ({
  name,
  type: "relation",
  options: { to },
  multi: false,
  required,
});

/** The parts of `schema.objects` that say where a hit opens. */
const info = (o: {
  name: string;
  label: string;
  role: string | null;
  byHand?: { on: string } | null;
  titleDefaultFrom?: string[];
  fields?: ReturnType<typeof relation>[];
}) =>
  ({
    partOf: null,
    heldBy: null,
    queue: null,
    states: null,
    titleDefaultFrom: [],
    byHand: null,
    fields: [],
    ...o,
    // biome-ignore lint/suspicious/noExplicitAny: a partial ObjectInfo, the fields search reads.
  }) as any as ObjectInfo;

const OBJECTS: ObjectInfo[] = [
  info({ name: "bookings.class", label: "Class", role: "scheduled" }),
  info({
    name: "bookings.booking",
    label: "Booking",
    role: "log",
    titleDefaultFrom: ["person"],
    fields: [relation("class", "bookings.class", true), relation("person", "person")],
  }),
  info({ name: "ticketing.event", label: "Event", role: "sold" }),
  info({
    name: "ticketing.ticket",
    label: "Ticket",
    role: "log",
    byHand: { on: "event" },
    fields: [relation("event", "ticketing.event", true), relation("holder", "person")],
  }),
];

const hit = (object: string, id: string, title = id) => ({
  object,
  id,
  title,
  href: object === "person" ? `/people/${id}` : `/x/${object}/${id}`,
});

let calls: { name: string; input: Record<string, unknown> }[] = [];

beforeEach(() => {
  calls = [];
  answerOperations(({ name, input }) => {
    calls.push({ name, input });
    if (name === "record.get") {
      const values: Record<string, Record<string, unknown>> = {
        bkg_1: { class: "cls_9", person: "per_1" },
        tkt_1: { event: "evt_4", holder: "per_2" },
        bkg_gone: {},
      };
      const found = values[String(input.id)];
      return found
        ? { ok: true, data: { id: input.id, values: found } }
        : { ok: false, error: { code: "not_found", message: "Not found" } };
    }
    if (name === "view.recordViews") {
      const tabs: Record<string, unknown[]> = {
        "bookings.class": [
          {
            key: "roll",
            label: "Roll",
            sections: [{ kind: "view", view: { spec: { object: "bookings.booking" } } }],
          },
        ],
        "ticketing.event": [
          { key: "overview", label: "Overview", sections: [] },
          {
            key: "guests",
            label: "Who's coming",
            sections: [{ kind: "view", view: { spec: { object: "ticketing.ticket" } } }],
          },
        ],
      };
      return { ok: true, data: { pageTabs: tabs[String(input.object)] ?? [] } };
    }
    return { ok: false, error: { code: "not_found", message: `No ${name}` } };
  });
});
afterAll(() => answerOperations(null));

describe("placeHits", () => {
  it("opens a booking on its class at the tab listing it, and a ticket on its event", async () => {
    const placed = await placeHits(
      [hit("bookings.booking", "bkg_1"), hit("ticketing.ticket", "tkt_1")],
      MENU,
      OBJECTS,
    );
    expect(placed.map((p) => [p.href, p.group, p.hint])).toEqual([
      [
        "/x/bookings.class/cls_9?tab=roll&focus=bkg_1",
        "classes",
        { key: "search.opensParentAt", params: { parent: "class", tab: "Roll" } },
      ],
      [
        "/x/ticketing.event/evt_4?tab=guests&focus=tkt_1",
        "events",
        { key: "search.opensParentAt", params: { parent: "event", tab: "Who's coming" } },
      ],
    ]);
    expect(calls.map((c) => c.name).sort()).toEqual([
      "record.get",
      "record.get",
      "view.recordViews",
      "view.recordViews",
    ]);
  });

  it("reads nothing for a person or a record of no parent, and keeps a hit it may not read", async () => {
    const placed = await placeHits(
      [hit("person", "per_1"), hit("bookings.class", "cls_9"), hit("bookings.booking", "bkg_x")],
      MENU,
      OBJECTS,
    );
    expect(placed.map((p) => [p.href, p.group])).toEqual([
      ["/people/per_1", "people"],
      ["/x/bookings.class/cls_9", "classes"],
      // Refused (or gone): its own page, in its slice.
      ["/x/bookings.booking/bkg_x", "classes"],
    ]);
    expect(calls).toEqual([
      { name: "record.get", input: { object: "bookings.booking", id: "bkg_x" } },
    ]);
  });
});

describe("hitGroups", () => {
  const placed = (object: string, group: string, id: string): PlacedHit => ({
    ...hit(object, id),
    group,
    hint: null,
  });

  it("lists People first, then the slices in the product's order, then across, then the rest", () => {
    const groups = hitGroups(
      [
        placed("x.other", "elsewhere", "o1"),
        placed("ticketing.ticket", "events", "t1"),
        placed("task", "across", "a1"),
        placed("bookings.booking", "classes", "b1"),
        placed("person", "people", "p1"),
        placed("ticketing.event", "events", "e1"),
      ],
      MENU,
    );
    expect(groups.map((g) => [g.key, g.label, g.hits.map((h) => h.id)])).toEqual([
      ["people", null, ["p1"]],
      ["classes", "Classes", ["b1"]],
      ["events", "Events", ["t1", "e1"]],
      ["across", null, ["a1"]],
      ["elsewhere", null, ["o1"]],
    ]);
  });

  it("leaves out a group with no hits", () => {
    expect(hitGroups([placed("person", "people", "p1")], MENU).map((g) => g.key)).toEqual([
      "people",
    ]);
  });
});

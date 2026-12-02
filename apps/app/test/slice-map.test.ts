// Stage 86 Parts C to F (ADR 1080): which slice a page is in (`whereIs` extended to slices, every
// old route opening inside its slice), which in-place action a record shows, and where a search
// hit opens: a ticket opens its event at Who's coming, scrolled to the guest; an order to send
// opens on the Orders queue with its sheet open (acceptance criterion 4 of step 1).
import type { ActSpec } from "@composable-os/sdk";
import { describe, expect, it } from "vitest";
import type { Place } from "../src/lib/places.ts";
import {
  actionFor,
  type HitObject,
  holderOf,
  keyWords,
  listRoute,
  MAX_MENU_PLACES,
  type MySlice,
  matchesWhen,
  menuPlaces,
  needsRecord,
  openHit,
  pageOf,
  parentField,
  type SliceMenu,
  sliceAt,
  withParam,
} from "../src/lib/slice-map.ts";

const part = (ref: string, route: string, kind: "list" | "core" | "screen" = "list") => ({
  kind,
  ref,
  label: ref,
  route,
});
const place = (key: string, label: string, tabs: [string, string, string][]): Place => ({
  key,
  label,
  icon: null,
  group: null,
  tabs: tabs.map(([tabKey, tabLabel, route]) => ({
    key: tabKey,
    label: tabLabel,
    parts: [part(tabKey, route, route.startsWith("/x/") ? "list" : "core")],
    keywords: [],
  })),
});
const slice = (key: string, label: string, places: Place[], settings = true): MySlice => ({
  key,
  label,
  icon: null,
  home: { route: `/home/${key}`, numbers: [], queue: null, screen: null },
  places,
  settingsRoute: settings ? `/settings/business/${key}` : null,
});

const today = place("today", "Today", [
  ["today", "Today", "/"],
  ["tasks", "Tasks", "/tasks"],
]);
const orders = place("orders", "Orders", [
  ["shop.shipment@toPack", "To pack", "/x/shop.shipment?view=vw_x_shop_toPack"],
]);
const catalogue = place("catalogue", "Catalogue", [["shop.item", "Items", "/x/shop.item"]]);
const events = place("events", "Events", [["ticketing.event", "Events", "/x/ticketing.event"]]);
const people = place("people", "People", [["people", "Everyone", "/people"]]);
const settings = place("settings", "Settings", [["settings", "Settings", "/settings"]]);
const shop = { ...slice("shop", "Shop", [orders, catalogue]) };
shop.home = { ...shop.home, queue: "shop.shipment", numbers: ["shop.toSend"] };

const MENU: SliceMenu = {
  landing: today,
  slices: [slice("events", "Events", [events]), shop],
  across: [people, settings],
  places: [today, events, orders, catalogue, people, settings],
  objectSlices: {
    "shop.shipment": "shop",
    "shop.item": "shop",
    "shop.delivery": "shop",
    "ticketing.event": "events",
    "ticketing.ticket": "events",
    "ticketing.tickettype": "events",
    "notes.kind": "across",
  },
  settings: [
    {
      place: "shop",
      label: "Shop",
      entries: [
        {
          kind: "list",
          ref: "shop.delivery",
          label: "Delivery options",
          route: "/x/shop.delivery",
          mayChange: true,
        },
      ],
    },
  ],
};

describe("sliceAt: every route opens inside its slice", () => {
  it("finds a slice's home, its settings and its places' pages", () => {
    expect(sliceAt(MENU, "/home/shop")).toMatchObject({ kind: "slice", at: "home" });
    expect(sliceAt(MENU, "/settings/business/shop")).toMatchObject({
      kind: "slice",
      slice: { key: "shop" },
      at: "settings",
    });
    expect(sliceAt(MENU, "/x/shop.shipment", "vw_x_shop_toPack")).toMatchObject({
      kind: "slice",
      slice: { key: "shop" },
      at: "page",
      place: { key: "orders" },
    });
  });

  it("puts a record page in its object's slice, and a set-up list in its slice's settings", () => {
    expect(sliceAt(MENU, "/x/ticketing.ticket/tkt_1")).toMatchObject({
      kind: "slice",
      slice: { key: "events" },
    });
    expect(sliceAt(MENU, "/x/shop.item/itm_1")).toMatchObject({
      slice: { key: "shop" },
      place: { key: "catalogue" },
    });
    expect(sliceAt(MENU, "/x/shop.delivery")).toMatchObject({
      slice: { key: "shop" },
      at: "settings",
    });
  });

  it("knows Today and the places across, and nothing for the machinery", () => {
    expect(sliceAt(MENU, "/")).toMatchObject({ kind: "landing" });
    expect(sliceAt(MENU, "/tasks")).toMatchObject({ kind: "landing" });
    expect(sliceAt(MENU, "/people/per_1")).toMatchObject({
      kind: "across",
      place: { key: "people" },
    });
    expect(sliceAt(MENU, "/x/notes.kind")).toMatchObject({ kind: "across" });
    expect(sliceAt(MENU, "/status")).toBeNull();
    expect(sliceAt(MENU, "/home/nowhere")).toBeNull();
  });
});

describe("in-place actions", () => {
  const act: ActSpec = {
    inPlace: [
      { tool: "markPacked", when: { state: "to_pack" } },
      { tool: "markSent", when: { kind: "post", state: "packed" }, final: true },
      { tool: "markReady", when: { kind: "collect", state: ["packed"] } },
    ],
  };

  it("shows the first action whose `when` the record matches", () => {
    expect(actionFor(act, { state: "to_pack", kind: "post" })).toMatchObject({
      tool: "markPacked",
    });
    expect(actionFor(act, { state: "packed", kind: "post" })).toMatchObject({ tool: "markSent" });
    expect(actionFor(act, { state: "packed", kind: "collect" })).toMatchObject({
      tool: "markReady",
    });
    expect(actionFor(act, { state: "sent", kind: "post" })).toBeNull();
    expect(matchesWhen(undefined, {})).toBe(true);
  });

  it("names a tool by its key's words when the pack names it nothing", () => {
    expect(keyWords("markSent")).toBe("Mark sent");
    expect(keyWords("to_pack")).toBe("To pack");
  });
});

describe("where a search hit opens", () => {
  const relation = (name: string, to: string) => ({
    name,
    type: "relation",
    options: { to },
  });
  const ticket: HitObject = {
    name: "ticketing.ticket",
    label: "Ticket",
    role: "log",
    partOf: null,
    queue: null,
    states: { field: "state" },
    byHand: { on: "event" },
    fields: [
      relation("event", "ticketing.event"),
      relation("holder", "person"),
      { name: "state", type: "text", options: null },
    ],
  };
  const shipment: HitObject = {
    name: "shop.shipment",
    label: "Shipment",
    role: "work",
    partOf: null,
    queue: { waiting: ["to_pack", "packed", "ready"], field: null },
    states: { field: "state" },
    byHand: null,
    fields: [
      {
        name: "state",
        type: "text",
        options: {
          choices: [
            { value: "to_pack", label: "To pack" },
            { value: "sent", label: "Sent" },
          ],
        },
      },
    ],
  };

  it("opens a ticket on its event's page at Who's coming, scrolled to the guest", () => {
    expect(parentField(ticket)).toEqual({ field: "event", to: "ticketing.event" });
    expect(needsRecord(ticket)).toBe(true);
    const opened = openHit(
      { object: "ticketing.ticket", id: "tkt_1", href: "/x/ticketing.ticket/tkt_1" },
      MENU,
      ticket,
      { event: "evt_9", state: "valid" },
      {
        object: "ticketing.event",
        id: "evt_9",
        label: "event",
        tab: { key: "guests", label: "Who's coming" },
      },
    );
    expect(opened).toEqual({
      href: "/x/ticketing.event/evt_9?tab=guests&focus=tkt_1",
      group: "events",
      hint: { key: "search.opensParentAt", params: { parent: "event", tab: "Who's coming" } },
    });
  });

  it("opens a membership on the person who holds it, in the product's word for a person", () => {
    const membership: HitObject = {
      name: "memberships.membership",
      label: "Membership",
      role: "log",
      partOf: null,
      heldBy: "person",
      queue: { waiting: ["past_due"], field: null },
      states: { field: "status" },
      byHand: null,
      fields: [{ name: "person", type: "relation", options: { to: "person" } }],
    };
    expect(parentField(membership)).toEqual({ field: "person", to: "person" });
    expect(holderOf(membership, { person: "per_7" })).toBe("per_7");
    expect(holderOf(membership, {})).toBeNull();
    expect(holderOf(ticket, { person: "per_7" })).toBeNull();
    const opened = openHit(
      { object: "memberships.membership", id: "mem_1", href: "/x/memberships.membership/mem_1" },
      MENU,
      membership,
      { person: "per_7", status: "past_due" },
      {
        object: "person",
        id: "per_7",
        label: "person",
        tab: { key: "payments", label: "Payments" },
      },
    );
    expect(opened.href).toBe("/people/per_7?tab=payments&focus=mem_1");
    expect(opened.hint).toEqual({ key: "search.opensPersonAt", params: { tab: "Payments" } });
    expect(pageOf("organisation", "org_1")).toBe("/organisations/org_1");
    expect(pageOf("shop.item", "itm 1")).toBe("/x/shop.item/itm%201");
  });

  /** The roles of the objects a log relates to, as `schema.objects` answers them. */
  const ROLES = new Map(
    Object.entries({
      "bookings.class": "scheduled",
      "bookings.classtype": "setup",
      "programs.session": "log",
      "programs.assignment": "log",
      "programs.exercise": "library",
      person: null,
    }).map(([name, role]) => [name, { role }]),
  );

  it("opens a booking, a log with no declared parent, on its class", () => {
    const booking: HitObject = {
      name: "bookings.booking",
      label: "Booking",
      role: "log",
      partOf: null,
      queue: null,
      states: { field: "state" },
      byHand: null,
      // Named after its person, but it is a place in a class: the class's roll lists it.
      titleDefaultFrom: ["person"],
      fields: [
        { name: "title", type: "text", options: null },
        { ...relation("class", "bookings.class"), required: true },
        relation("person", "person"),
        relation("classType", "bookings.classtype"),
      ],
    };
    expect(parentField(booking, ROLES)).toEqual({ field: "class", to: "bookings.class" });
    expect(needsRecord(booking, ROLES)).toBe(true);
    // Without the roles of what it relates to, nothing names a parent.
    expect(parentField(booking)).toBeNull();
    expect(needsRecord(booking)).toBe(false);
  });

  it("opens a logged set on the person who did it, past its session, assignment and exercise", () => {
    const logged: HitObject = {
      name: "programs.log",
      label: "Logged set",
      role: "log",
      partOf: null,
      queue: null,
      states: null,
      byHand: null,
      fields: [
        { name: "label", type: "text", options: null },
        { ...relation("person", "person"), required: true },
        { ...relation("session", "programs.session"), required: true },
        relation("assignment", "programs.assignment"),
        { ...relation("exercise", "programs.exercise"), required: true },
      ],
    };
    expect(parentField(logged, ROLES)).toEqual({ field: "person", to: "person" });
  });

  it("never takes a list of many, nor a relation of an object that is not a log", () => {
    const tagged: HitObject = {
      name: "x.note",
      label: "Note",
      role: "log",
      partOf: null,
      queue: null,
      states: null,
      byHand: null,
      fields: [{ ...relation("classes", "bookings.class"), multi: true }],
    };
    expect(parentField(tagged, ROLES)).toBeNull();
    const work: HitObject = { ...tagged, role: "work", fields: [relation("person", "person")] };
    expect(parentField(work, ROLES)).toBeNull();
  });

  it("lists five of a slice's places and puts the rest under More (U29, per role)", () => {
    expect(MAX_MENU_PLACES).toBe(5);
    expect(menuPlaces(["a", "b", "c", "d", "e"])).toEqual({
      shown: ["a", "b", "c", "d", "e"],
      more: [],
    });
    expect(menuPlaces(["a", "b", "c", "d", "e", "f", "g"])).toEqual({
      shown: ["a", "b", "c", "d", "e"],
      more: ["f", "g"],
    });
  });

  it("opens an order to send on the Orders queue with its sheet open", () => {
    const opened = openHit(
      { object: "shop.shipment", id: "shp_1", href: "/x/shop.shipment/shp_1" },
      MENU,
      shipment,
      { state: "to_pack" },
      null,
    );
    expect(opened).toEqual({
      href: "/x/shop.shipment?view=vw_x_shop_toPack&open=shp_1",
      group: "shop",
      hint: { key: "search.opensInQueue", params: { state: "To pack", place: "Orders" } },
    });
  });

  it("opens a sent order on its own page, in its slice", () => {
    expect(
      openHit(
        { object: "shop.shipment", id: "shp_2", href: "/x/shop.shipment/shp_2" },
        MENU,
        shipment,
        { state: "sent" },
        null,
      ),
    ).toEqual({
      href: "/x/shop.shipment/shp_2",
      group: "shop",
      hint: { key: "search.objectHint", params: { object: "Shipment" } },
    });
  });

  it("lists a person under People, and a record of no slice across the business", () => {
    expect(
      openHit(
        { object: "person", id: "per_1", href: "/people/per_1" },
        MENU,
        undefined,
        null,
        null,
      ),
    ).toMatchObject({ group: "people", href: "/people/per_1" });
    expect(
      openHit({ object: "task", id: "tsk_1", href: "/tasks" }, MENU, undefined, null, null),
    ).toMatchObject({ group: "across" });
  });
});

describe("routes", () => {
  it("adds a parameter to a route with or without a query", () => {
    expect(withParam("/x/a.b", "open", "1")).toBe("/x/a.b?open=1");
    expect(withParam("/x/a.b?view=v", "open", "1")).toBe("/x/a.b?view=v&open=1");
  });

  it("opens an object's list on the tab that holds it, else its plain list", () => {
    expect(listRoute(MENU, "shop.shipment")).toMatchObject({
      route: "/x/shop.shipment?view=vw_x_shop_toPack",
      place: { key: "orders" },
    });
    expect(listRoute(MENU, "shop.variant")).toEqual({
      route: "/x/shop.variant",
      place: null,
      tab: null,
    });
  });
});

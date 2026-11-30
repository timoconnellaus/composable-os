// Stage 79 step 3 (ADR 1000): the gym and crm presets hold to every pack the release carries, and
// the check refuses each way a preset can drift from the packs.
import { iconNames } from "lucide-react/dynamic";
import { beforeAll, describe, expect, it } from "vitest";
import {
  type Catalog,
  checkPreset,
  crm,
  gym,
  PRESET_IDS,
  type Preset,
  placeForSuggestion,
  presetById,
} from "../src/index.ts";
import { carriedCatalog } from "./carried.ts";

let catalog: Catalog;
beforeAll(async () => {
  catalog = await carriedCatalog();
});

/** A copy of a preset to break. */
const copy = (preset: Preset): Preset => structuredClone(preset);
const messages = (preset: Preset, against = catalog) =>
  checkPreset(preset, against).map((i) => `${i.path}: ${i.message}`);

describe("the shipped presets", () => {
  it("are gym and crm", () => {
    expect(PRESET_IDS).toEqual(["crm", "gym"]);
    expect(presetById("gym")).toBe(gym);
    expect(presetById("salon")).toBeNull();
    expect(presetById("toString")).toBeNull();
    expect(presetById(undefined)).toBeNull();
  });

  it("pass the check over every carried pack", () => {
    expect(Object.keys(catalog.packs).length).toBeGreaterThanOrEqual(16);
    expect(messages(gym)).toEqual([]);
    expect(messages(crm)).toEqual([]);
  });

  it("name only lucide icons", () => {
    const names = new Set<string>(iconNames);
    for (const preset of [gym, crm]) {
      for (const place of preset.places) expect(names, place.icon).toContain(place.icon);
    }
  });

  it("give a gym owner the 14 places and a coach the 6 of ADR 1000, in order", () => {
    const label = (key: string) => gym.places.find((p) => p.key === key)?.label;
    expect(gym.menus.admin.map(label)).toEqual([
      "Today",
      "Classes",
      "Members",
      "Programs",
      "Courses",
      "Events",
      "Shop",
      "Inbox",
      "Payments",
      "Team",
      "Equipment",
      "Website",
      "Reports",
      "Settings",
    ]);
    expect(gym.menus.coach.map(label)).toEqual([
      "Today",
      "Classes",
      "Members",
      "Programs",
      "My shifts",
      "To read",
    ]);
  });

  it("keep the machinery out of every menu (U14)", () => {
    for (const preset of [gym, crm]) {
      const held = JSON.stringify(preset.places);
      for (const page of ["assistant", "automations", "trash", "status"]) {
        expect(held).not.toContain(`"core":"${page}"`);
      }
    }
  });

  it("keep Organisations a place in the crm, and Suppliers in the gym's Shop", () => {
    expect(crm.places.find((p) => p.key === "organisations")?.holds).toEqual([
      { core: "organisations" },
    ]);
    expect(gym.places.find((p) => p.key === "shop")?.holds).toContainEqual({
      core: "organisations",
      label: "Suppliers",
    });
  });

  it("order a member's page as the six tabs of ADR 1000", () => {
    expect(gym.recordTabs?.person?.map((t) => t.label)).toEqual([
      "Overview",
      "Bookings",
      "Training",
      "Payments",
      "Messages",
      "Paperwork",
    ]);
    // Every key the first client's packs add to a person is one of them.
    const keys = new Set(gym.recordTabs?.person?.map((t) => t.key));
    for (const pack of gym.covers) {
      for (const key of catalog.packs[pack]?.recordTabs.person ?? []) expect(keys).toContain(key);
    }
  });

  it("map a pack's suggested place onto the preset's", () => {
    expect(placeForSuggestion(gym, "bookings")).toBe("classes");
    expect(placeForSuggestion(gym, "people")).toBe("members");
    expect(placeForSuggestion(gym, "team")).toBe("team");
    expect(placeForSuggestion(gym, "sales")).toBeNull();
    expect(placeForSuggestion(crm, "sales")).toBe("sales");
  });
});

describe("the check refuses", () => {
  it("a screen that does not exist", () => {
    const p = copy(gym);
    p.places[1]?.holds.push({ screen: "bookings/frontDesk" });
    expect(messages(p)).toEqual([
      'places.classes.holds[6]: pack bookings has no screen "frontDesk"',
    ]);
  });

  it("a list, a saved view, a core page or a pack that does not exist", () => {
    const p = copy(gym);
    p.places[1]?.holds.push(
      { list: "bookings.lesson" },
      { list: "bookings.class", view: "lateCancels" },
      { list: "salon.chair" },
      // @ts-expect-error: not a core page
      { core: "home" },
    );
    expect(messages(p)).toEqual([
      'places.classes.holds[6]: pack bookings has no object "lesson"',
      "places.classes.holds[7]: saved view bookings.lateCancels lists bookings.booking, not bookings.class",
      'places.classes.holds[8]: no pack "salon" is carried (list salon.chair)',
      'places.classes.holds[9]: core has no page "home"',
    ]);
  });

  it("anything held twice (U2)", () => {
    const p = copy(gym);
    p.places.find((x) => x.key === "team")?.holds.push({ list: "shop.item" });
    p.settings = {
      ...p.settings,
      shop: { packs: ["shop"], lists: ["shop.delivery", "shop.item"] },
    };
    expect(messages(p)).toEqual([
      "places.team.holds[9]: list shop.item is held twice: here and at places.shop.holds[1] (U2, one way in)",
      "settings.shop: list shop.item is held twice: here and at places.shop.holds[1] (U2, one way in)",
    ]);
  });

  it("something both held and left to search", () => {
    const p = copy(gym);
    p.leaves = [...(p.leaves ?? []), "programs/bank"];
    expect(messages(p)).toEqual(["leaves: programs/bank is both held and left to search"]);
  });

  it("a role no core or pack role has", () => {
    const p = copy(gym);
    p.menus.frontDesk = ["today", "classes"];
    expect(messages(p)).toEqual(['menus.frontDesk: no core or pack role has the key "frontDesk"']);
  });

  it("a menu naming a place the preset does not have, or out of order", () => {
    const p = copy(gym);
    p.menus.coach = ["today", "members", "classes", "roster"];
    expect(messages(p)).toEqual([
      'menus.coach: "classes" is out of the places\' order',
      'menus.coach: the menu names place "roster", which the preset does not have',
    ]);
  });

  it("an unplaced screen of a covered pack", () => {
    const more = structuredClone(catalog);
    const bookings = more.packs.bookings;
    if (!bookings) throw new Error("bookings is carried");
    bookings.screens.waitlist = { place: "bookings" };
    expect(messages(gym, more)).toEqual([
      "covers.bookings: screen bookings/waitlist suggests a place and the preset neither holds nor leaves it",
    ]);
    // A pack the preset does not cover is placed by its suggestion at run time (step 5).
    const deals = more.packs.deals;
    if (!deals) throw new Error("deals is carried");
    deals.screens.board = { place: "sales" };
    expect(messages(gym, more)).toHaveLength(1);
  });

  it("an unplaced list, set-up list or settings of a covered pack", () => {
    const p = copy(gym);
    p.places = p.places.map((x) =>
      x.key === "events"
        ? { ...x, holds: x.holds.filter((t) => !("list" in t && t.list === "ticketing.ticket")) }
        : x,
    );
    p.settings = { ...p.settings, events: {} };
    expect(messages(p)).toEqual([
      "covers.ticketing: set-up list ticketing.tickettype has a place and the preset neither holds nor leaves it",
      "covers.ticketing: list ticketing.ticket has a place and the preset neither holds nor leaves it",
      "covers.ticketing: pack ticketing's settings sit under no place",
    ]);
  });

  it("a record tab key nobody names, ordered twice, or two tabs of one label (step 9, U26)", () => {
    const p = copy(gym);
    const person = p.recordTabs?.person;
    if (!person) throw new Error("gym orders a person's tabs");
    person.push({ key: "coaching", label: "Coaching" });
    person.push({ key: "bookings", label: "Classes" });
    person.push({ key: "sales", label: "Payments" });
    expect(messages(p)).toEqual([
      'recordTabs.person: neither core nor a pack names the tab key "coaching" on person',
      'recordTabs.person: tab key "bookings" is ordered twice',
      'recordTabs.person: two tabs are "Payments" (U26)',
    ]);
  });

  it("a tab key core or a covered pack adds that the preset does not order (step 9)", () => {
    const p = copy(gym);
    p.recordTabs = {
      ...p.recordTabs,
      person: (p.recordTabs?.person ?? []).filter((t) => t.key !== "messages"),
    };
    const more = structuredClone(catalog);
    const forms = more.packs.forms;
    if (!forms) throw new Error("forms is carried");
    // A covered pack that brings a new question fails until the preset places it.
    forms.recordTabs.person = ["paperwork", "consents"];
    more.recordTabKeys.person = [...(more.recordTabKeys.person ?? []), "consents"];
    expect(messages(p, more)).toEqual([
      'recordTabs.person: tab key "messages" is offered on person and the preset does not order it',
      'recordTabs.person: tab key "consents" is offered on person and the preset does not order it',
    ]);
    // An uncovered pack's new key follows the preset's tabs at run time.
    const deals = more.packs.deals;
    if (!deals) throw new Error("deals is carried");
    deals.recordTabs.person = ["forecast"];
    expect(messages(p, more)).toHaveLength(2);
  });

  it("settings under a place the preset does not have, or of a pack with none", () => {
    const p = copy(crm);
    p.settings = { ...p.settings, team: { packs: ["lifecycle"] } };
    expect(messages(p)).toEqual([
      'settings.team: place "team" is not one of the preset\'s places',
      "settings.team: pack lifecycle has no settings",
    ]);
  });
});

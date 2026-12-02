// Stage 79 step 3 (ADR 1000), stage 81 step 2 (ADR 1002) and stage 86 step 1 (ADR 1080): the gym
// and crm products hold to every pack the release carries, grouped into slices, and the check
// refuses each way a product can drift from them.
import { readFileSync } from "node:fs";
import { iconNames } from "lucide-react/dynamic";
import { beforeAll, describe, expect, it } from "vitest";
import {
  type Catalog,
  catalogOf,
  checkHistory,
  checkProduct,
  crm,
  gym,
  type MenuSlice,
  objectSlices,
  PART_OF_IN_SETTINGS_FOR_NOW,
  PRODUCT_IDS,
  type Product,
  packSlices,
  placeForSuggestion,
  productById,
  type ReleasedPacks,
  type RoleMenu,
  releasedProducts,
  sliceForSuggestion,
  suggestedSpot,
} from "../src/index.ts";
import { carriedManifests } from "./carried.ts";

let catalog: Catalog;
let manifests: Awaited<ReturnType<typeof carriedManifests>>;
beforeAll(async () => {
  manifests = await carriedManifests();
  catalog = catalogOf(manifests);
});

/** A copy of a product to break. */
const copy = (product: Product): Product => structuredClone(product);
/** A slice of a product, to break. */
const sliceOf = (product: Product, key: string): MenuSlice => {
  const slice = product.menu.slices.find((x) => x.key === key);
  if (!slice) throw new Error(`${product.id} has no slice ${key}`);
  return slice;
};
/** The catalog with these objects' roles and these packs' Today items declared. */
const declared = (
  roles: Record<string, string>,
  todayItems: Record<string, string[]> = {},
): Catalog => {
  const more = structuredClone(catalog);
  for (const [ref, role] of Object.entries(roles)) {
    const [pack, object] = ref.split(".") as [string, string];
    const facts = more.packs[pack]?.objects[object];
    if (!facts) throw new Error(`no object ${ref}`);
    facts.role = role;
  }
  for (const [pack, keys] of Object.entries(todayItems)) {
    const facts = more.packs[pack];
    if (!facts) throw new Error(`no pack ${pack}`);
    facts.todayItems = keys;
  }
  return more;
};
const messages = (product: Product, against = catalog) =>
  checkProduct(product, against).map((i) => `${i.path}: ${i.message}`);

describe("the shipped products", () => {
  it("are gym and crm", () => {
    expect(PRODUCT_IDS).toEqual(["crm", "gym"]);
    expect(productById("gym")).toBe(gym);
    expect(productById("salon")).toBeNull();
    expect(productById("toString")).toBeNull();
    expect(productById(undefined)).toBeNull();
  });

  it("pass the check over every carried pack", () => {
    expect(Object.keys(catalog.packs).length).toBeGreaterThanOrEqual(16);
    expect(messages(gym)).toEqual([]);
    expect(messages(crm)).toEqual([]);
  });

  it("name only lucide icons", () => {
    const names = new Set<string>(iconNames);
    for (const product of [gym, crm]) {
      for (const place of product.menu.places) expect(names, place.icon).toContain(place.icon);
      for (const slice of product.menu.slices) expect(names, slice.icon).toContain(slice.icon);
    }
  });

  it("give a gym owner the seven slices of ADR 1080 and a coach one, in order", () => {
    const label = (key: string) => gym.menu.places.find((p) => p.key === key)?.label;
    const words = (slice: MenuSlice) => gym.messages[slice.label as keyof typeof gym.messages];
    expect(gym.menu.slices.map(words)).toEqual([
      "Gym",
      "Events",
      "Shop",
      "Online",
      "Memberships",
      "Team",
      "Website",
    ]);
    const owner = gym.menu.menus.admin as RoleMenu;
    const menu = Object.entries(owner.slices).map(([key, places]) => [
      key,
      (places as string[]).map(label),
    ]);
    expect(menu).toEqual([
      ["gym", ["Classes", "Members", "Programs", "Inbox"]],
      ["events", ["Events"]],
      ["shop", ["Orders", "Catalogue", "Stock"]],
      ["online", ["Courses"]],
      ["memberships", ["Plans and passes"]],
      ["team", ["Roster", "Time off", "Pay", "Procedures"]],
      ["website", ["Posts", "Help pages", "Forms", "Answers"]],
    ]);
    expect(owner.across.map(label)).toEqual(["People", "Payments", "Reports", "Settings"]);
    expect(label(gym.menu.landing)).toBe("Today");
    // The coach works in the gym only: one slice, so no links (stage 86 Part C).
    expect(gym.menu.menus.coach).toEqual({
      slices: { gym: ["classes", "members", "programs", "myShifts"] },
      across: [],
    });
  });

  it("put set-up lists in their slice's settings (stage 86 Part J)", () => {
    const settings = Object.fromEntries(gym.menu.slices.map((x) => [x.key, x.settings]));
    expect(settings.gym?.lists).toEqual([
      "bookings.classtype",
      "bookings.room",
      "bookings.coach",
      "bookings.closure",
      "bookings.service",
      "bookings.series",
      "equipment.item",
    ]);
    expect(settings.team?.screens).toEqual([
      "rostering/patterns",
      "rostering/qualifications",
      "rostering/checklists",
    ]);
    expect(settings.shop).toEqual({ packs: ["shop"], lists: ["shop.delivery"] });
    expect(settings.online).toEqual({ lists: ["courses.theme"] });
    expect(gym.menu.slices.find((x) => x.key === "gym")?.home).toEqual({
      queue: "equipment.fault",
    });
  });

  it("make the crm one slice, with Today first and four places across", () => {
    expect(crm.menu.slices.map((x) => [x.key, x.places])).toEqual([
      ["sales", ["inbox", "organisations", "leads", "deals"]],
    ]);
    expect(crm.menu.across).toEqual(["people", "payments", "reports", "settings"]);
    expect(crm.menu.landing).toBe("today");
    expect(crm.glossary.person).toEqual({ one: "client", other: "clients" });
    expect(gym.glossary.person).toEqual({ one: "member", other: "members" });
  });

  it("keep the machinery out of every menu (U14)", () => {
    for (const product of [gym, crm]) {
      const held = JSON.stringify(product.menu.places);
      for (const page of ["assistant", "automations", "trash", "status"]) {
        expect(held).not.toContain(`"core":"${page}"`);
      }
    }
  });

  it("keep Organisations a place in the crm, and Suppliers in the gym's People", () => {
    expect(crm.menu.places.find((p) => p.key === "organisations")?.holds).toEqual([
      { core: "organisations" },
    ]);
    expect(gym.menu.places.find((p) => p.key === "people")?.holds).toContainEqual({
      core: "organisations",
      label: "Suppliers",
    });
  });

  it("order a member's page as the six tabs of ADR 1000", () => {
    expect(gym.menu.recordTabs?.person?.map((t) => t.label)).toEqual([
      "Overview",
      "Bookings",
      "Training",
      "Payments",
      "Messages",
      "Paperwork",
    ]);
    // Every key the first client's packs add to a person is one of them.
    const keys = new Set(gym.menu.recordTabs?.person?.map((t) => t.key));
    for (const pack of gym.packs) {
      for (const key of catalog.packs[pack]?.recordTabs.person ?? []) expect(keys).toContain(key);
    }
  });

  it("map a pack's suggested place and slice onto the product's", () => {
    expect(placeForSuggestion(gym.menu, "bookings")).toBe("classes");
    expect(placeForSuggestion(gym.menu, "people")).toBe("people");
    expect(placeForSuggestion(gym.menu, "team")).toBeNull();
    expect(sliceForSuggestion(gym.menu, "team")).toBe("team");
    expect(placeForSuggestion(gym.menu, "sales")).toBeNull();
    expect(placeForSuggestion(crm.menu, "sales")).toBe("deals");
    expect(sliceForSuggestion(crm.menu, "sales")).toBe("sales");
  });

  it("land an addition in a slice, never removing or reordering the product's (ADR 1002)", () => {
    // Offers suggests Payments, across the business.
    expect(suggestedSpot(gym.menu, { key: "payments" })).toMatchObject({
      place: "payments",
      slice: "across",
      existing: true,
    });
    // A new place in the slice its suggestion names.
    expect(suggestedSpot(gym.menu, { key: "giftCards", slice: "shop" })).toEqual({
      place: "giftCards",
      existing: false,
      slice: "shop",
      existingSlice: true,
    });
    // A place key that is a slice's: a new place in that slice.
    expect(suggestedSpot(gym.menu, { key: "team" })).toMatchObject({ slice: "team" });
    // Else a new slice of that key, after the product's.
    expect(suggestedSpot(gym.menu, { key: "garden" })).toEqual({
      place: "garden",
      existing: false,
      slice: "garden",
      existingSlice: false,
    });
  });

  it("know each pack's and each object's slice (stage 86 Parts D and E)", () => {
    const packs = packSlices(gym.menu);
    expect(packs).toMatchObject({
      bookings: "gym",
      equipment: "gym",
      programs: "gym",
      ticketing: "events",
      shop: "shop",
      courses: "online",
      memberships: "memberships",
      // The coach's My shifts sits in Gym, but Team holds Rostering's settings.
      rostering: "team",
      knowledge: "team",
      content: "website",
      forms: "website",
    });
    const objects = objectSlices(gym.menu, manifests);
    expect(objects).toMatchObject({
      "equipment.fault": "gym",
      "shop.shipment": "shop",
      "ticketing.ticket": "events",
      "ticketing.tickettype": "events",
      "bookings.booking": "gym",
      "courses.progress": "online",
      "programs.exercise": "gym",
      "rostering.shift": "team",
    });
  });
});

describe("the check refuses", () => {
  it("a screen that does not exist", () => {
    const p = copy(gym);
    p.menu.places[1]?.holds.push({ screen: "bookings/frontDesk" });
    expect(messages(p)).toEqual([
      'places.classes.holds[4]: pack bookings has no screen "frontDesk"',
    ]);
  });

  it("a list, a saved view, a core page or a pack that does not exist", () => {
    const p = copy(gym);
    p.menu.places[1]?.holds.push(
      { list: "bookings.lesson" },
      { list: "bookings.appointment", view: "lateCancels" },
      { list: "salon.chair" },
      // @ts-expect-error: not a core page
      { core: "home" },
    );
    expect(messages(p)).toEqual([
      'places.classes.holds[4]: pack bookings has no object "lesson"',
      "places.classes.holds[5]: saved view bookings.lateCancels lists bookings.booking, not bookings.appointment",
      'places.classes.holds[6]: no pack "salon" is carried (list salon.chair)',
      "places.classes.holds[6]: names pack salon, which the product does not list",
      'places.classes.holds[7]: core has no page "home"',
    ]);
  });

  it("anything held twice (U2)", () => {
    const p = copy(gym);
    p.menu.places.find((x) => x.key === "roster")?.holds.push({ list: "shop.item" });
    sliceOf(p, "shop").settings = { packs: ["shop"], lists: ["shop.delivery", "shop.item"] };
    expect(messages(p)).toEqual([
      "places.roster.holds[2]: list shop.item is held twice: here and at places.catalogue.holds[0] (U2, one way in)",
      "slices.shop.settings: list shop.item is held twice: here and at places.catalogue.holds[0] (U2, one way in)",
    ]);
  });

  it("something both held and left to search", () => {
    const p = copy(gym);
    p.menu.leaves = [...(p.menu.leaves ?? []), "programs/bank"];
    expect(messages(p)).toEqual(["leaves: programs/bank is both held and left to search"]);
  });

  it("a role no core or pack role has", () => {
    const p = copy(gym);
    p.menu.menus.frontDesk = { slices: ["gym"], across: [] };
    expect(messages(p)).toEqual(['menus.frontDesk: no core or pack role has the key "frontDesk"']);
  });

  it("a role's menu naming a slice or place that is not there, or out of order", () => {
    const p = copy(gym);
    p.menu.menus.coach = {
      slices: { shop: ["orders"], gym: ["members", "classes", "roster"], salon: ["chairs"] },
      across: ["settings", "people"],
    };
    expect(messages(p)).toEqual([
      'menus.coach: slice "gym" is out of the product\'s order',
      'menus.coach: the menu names slice "salon", which is not there',
      'menus.coach.gym: place of gym "classes" is out of the product\'s order',
      'menus.coach.gym: the menu names place of gym "roster", which is not there',
      'menus.coach.across: place across "people" is out of the product\'s order',
    ]);
  });

  it("an unplaced screen of a listed pack", () => {
    const more = structuredClone(catalog);
    const bookings = more.packs.bookings;
    if (!bookings) throw new Error("bookings is carried");
    bookings.screens.waitlist = { place: "bookings" };
    expect(messages(gym, more)).toEqual([
      "packs.bookings: screen bookings/waitlist suggests a place and the product neither holds nor leaves it",
    ]);
    // A pack the product does not cover is placed by its suggestion at run time (step 5).
    const deals = more.packs.deals;
    if (!deals) throw new Error("deals is carried");
    deals.screens.board = { place: "sales" };
    expect(messages(gym, more)).toHaveLength(1);
  });

  it("an unplaced list, set-up list or settings of a listed pack", () => {
    const p = copy(gym);
    p.menu.leaves = p.menu.leaves?.filter((ref) => ref !== "programs.exercise");
    delete sliceOf(p, "shop").settings;
    expect(messages(p)).toEqual([
      "packs.programs: list programs.exercise has a place and the product neither holds nor leaves it",
      "packs.shop: set-up list shop.delivery has a place and the product neither holds nor leaves it",
      "packs.shop: pack shop's settings sit in no slice's settings",
    ]);
  });

  it("a record tab key nobody names, ordered twice, or two tabs of one label (step 9, U26)", () => {
    const p = copy(gym);
    const person = p.menu.recordTabs?.person;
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

  it("a tab key core or a listed pack adds that the product does not order (step 9)", () => {
    const p = copy(gym);
    p.menu.recordTabs = {
      ...p.menu.recordTabs,
      person: (p.menu.recordTabs?.person ?? []).filter((t) => t.key !== "messages"),
    };
    const more = structuredClone(catalog);
    const forms = more.packs.forms;
    if (!forms) throw new Error("forms is carried");
    // A listed pack that brings a new question fails until the product places it.
    forms.recordTabs.person = ["paperwork", "consents"];
    more.recordTabKeys.person = [...(more.recordTabKeys.person ?? []), "consents"];
    expect(messages(p, more)).toEqual([
      'recordTabs.person: tab key "messages" is offered on person and the product does not order it',
      'recordTabs.person: tab key "consents" is offered on person and the product does not order it',
    ]);
    // A pack the product does not list: new key follows the product's tabs at run time.
    const deals = more.packs.deals;
    if (!deals) throw new Error("deals is carried");
    deals.recordTabs.person = ["forecast"];
    expect(messages(p, more)).toHaveLength(2);
  });

  it("settings of a pack with none, or a settings screen that does not exist", () => {
    const p = copy(crm);
    p.menu.settings = { packs: ["lifecycle"], screens: ["deals/board"] };
    expect(messages(p)).toEqual([
      "settings: pack lifecycle has no settings",
      'settings: pack deals has no screen "board"',
    ]);
  });
});

describe("the check refuses, of slices (stage 86 Part B, ADR 1080)", () => {
  it("a place in two slices, in a slice and across, in none, or the landing place in one (U2)", () => {
    const p = copy(gym);
    sliceOf(p, "events").places.push("today", "orders");
    p.menu.across.push("pay");
    sliceOf(p, "website").places = ["posts", "helpPages", "forms"];
    expect(messages(p)).toEqual([
      'slices.events: "today" is the landing place (Today): it is in no slice and not across',
      'slices.shop: place "orders" is in slice events and in slice shop (U2, one way in)',
      'across: place "pay" is in slice team and in across (U2, one way in)',
      "places.answers: the place is in no slice and not across (U2)",
      // The owner's menu, written from the slices, still names it.
      ...["admin", "member", "viewer"].map(
        (role) =>
          `menus.${role}.website: the menu names place of website "answers", which is not there`,
      ),
    ]);
  });

  it("a role that sees more than five places of a slice, besides its home and settings (U29, per role)", () => {
    const p = copy(gym);
    p.menu.places.push({
      key: "today2",
      label: "Today's classes",
      icon: "calendar",
      holds: [{ list: "bookings.class", view: "todaysClasses" }],
    });
    // The gym leaves the class list to its timetable screen; held here, it is no longer left.
    p.menu.leaves = p.menu.leaves?.filter((l) => l !== "bookings.class");
    // The slice may hold more than five: the cap is what one person sees (amended 2026-12-02).
    // Gym holds a coach's own place besides the owner's four, and now a sixth.
    sliceOf(p, "gym").places.push("today2");
    expect(sliceOf(p, "gym").places).toHaveLength(6);
    const slicesOf = (role: string) => p.menu.menus[role]?.slices as Record<string, string[]>;
    slicesOf("admin").gym?.push("today2");
    slicesOf("coach").gym?.push("today2");
    expect(messages(p)).toEqual([]);
    // Six for one role is refused, saying where the rest goes. (The owner's menu is the
    // admin's, the member's and the viewer's.)
    const over =
      "this role sees 6 places of gym: one person's menu of a slice holds at most 5 besides its home and its settings (U29). Put the rest in the slice's settings, or leave them out of this role's menu";
    slicesOf("admin").gym = [...sliceOf(p, "gym").places];
    const owners = ["admin", "member", "viewer"];
    expect(messages(p)).toEqual(owners.map((role) => `menus.${role}.gym: ${over}`));
    // A role named with whole slices sees every place of each.
    slicesOf("admin").gym = ["classes", "members"];
    p.menu.menus.coach = { slices: ["gym"], across: [] };
    expect(messages(p)).toEqual([`menus.coach.gym: ${over}`]);
  });

  it("a home naming a Today item no pack declares, or a queue that is not work", () => {
    const p = copy(gym);
    sliceOf(p, "shop").home = {
      numbers: ["shop.toSend", "shop.soldThisWeek", "host.takings", "host.weather"],
      queue: "shop.delivery",
    };
    const more = declared({ "shop.delivery": "setup" }, { shop: ["toSend"] });
    expect(messages(p, more)).toEqual([
      'slices.shop.home: pack shop declares no Today item "soldThisWeek"',
      'slices.shop.home: the host has no Today item "host.weather"',
      "slices.shop.home: its queue shop.delivery is a setup object: a home's queue is a work object's, or a held object's with a queue",
      // Orders is the Shop's own screen (stage 86 step 2), so the home's queue was the one way
      // in to the shipments list: with another queue named, nothing holds it.
      "packs.shop: list shop.shipment has a place and the product neither holds nor leaves it",
    ]);
    // A work queue passes.
    sliceOf(p, "shop").home = { numbers: ["shop.toSend"], queue: "shop.shipment" };
    expect(messages(p, declared({ "shop.shipment": "work" }, { shop: ["toSend"] }))).toEqual([]);
    // So does the queue of a thing a person holds (the memberships in trouble); a log without
    // one does not.
    const held = copy(gym);
    sliceOf(held, "memberships").home = { queue: "memberships.membership" };
    expect(messages(held)).toEqual([]);
    sliceOf(held, "memberships").home = { queue: "memberships.pass" };
    held.menu.leaves = held.menu.leaves?.filter((ref) => ref !== "memberships.pass");
    expect(messages(held)).toEqual([
      "slices.memberships.home: its queue memberships.pass is a log object: a home's queue is a work object's, or a held object's with a queue",
    ]);
  });

  it("a log in a tab or in settings, a set-up list in a tab or across the business (U31)", () => {
    const p = copy(gym);
    p.menu.leaves = p.menu.leaves?.filter(
      (ref) => ref !== "bookings.booking" && ref !== "courses.progress",
    );
    p.menu.places.find((x) => x.key === "classes")?.holds.push({ list: "bookings.booking" });
    sliceOf(p, "shop").settings = { packs: ["shop"] };
    p.menu.places.find((x) => x.key === "orders")?.holds.push({ list: "shop.delivery" });
    sliceOf(p, "online").settings = { lists: ["courses.progress"] };
    p.menu.settings = { lists: ["courses.theme"] };
    const more = declared({
      "bookings.booking": "log",
      "courses.progress": "log",
      "shop.delivery": "setup",
      "courses.theme": "setup",
    });
    expect(messages(p, more)).toEqual([
      "places.classes.holds[4]: bookings.booking is a log: it shows on its parent and the person, never as a tab (U31)",
      "places.orders.holds[1]: shop.delivery is set-up: it sits in its slice's settings, never as a tab (U31)",
      "slices.online.settings: courses.progress is a log: it shows on its parent and the person, not in settings (U31)",
      "settings: courses.theme is set-up: it sits in its slice's settings (U31)",
    ]);
    // The carried packs declare the same roles (ADR 1080).
    expect(messages(p)).toEqual(messages(p, more));
    // An object of a pack written before roles is not judged.
    const before = structuredClone(catalog);
    for (const facts of Object.values(before.packs)) {
      for (const object of Object.values(facts.objects)) delete object.role;
    }
    expect(messages(p, before)).toEqual([]);
  });

  it("a part of its parent held as a settings list, but for the one stopgap (spec 86 Part A)", () => {
    const p = copy(gym);
    // An item's variants are edited on the item.
    const shop = sliceOf(p, "shop");
    shop.settings = { ...shop.settings, lists: [...(shop.settings?.lists ?? []), "shop.variant"] };
    const issues = messages(p).filter((m) => m.includes("part of its parent"));
    expect(issues).toEqual([
      "slices.shop.settings: shop.variant is part of its parent: it is edited on its parent, never as a settings list (spec 86 Part A)",
    ]);
    // The gym's Events settings hold ticket types until the event editor does (the stopgap).
    expect(sliceOf(gym, "events").settings?.lists).toContain("ticketing.tickettype");
    expect(messages(gym)).toEqual([]);
  });

  it("keeps the stopgap list to children a shipped product still holds in settings", () => {
    const held = new Set(
      PRODUCT_IDS.flatMap((id) => {
        const menu = productById(id)?.menu;
        return [menu?.settings, ...(menu?.slices.map((s) => s.settings) ?? [])].flatMap(
          (settings) => settings?.lists ?? [],
        );
      }),
    );
    for (const ref of PART_OF_IN_SETTINGS_FOR_NOW) {
      const [pack, object] = ref.split(".") as [string, string];
      expect(catalog.packs[pack]?.objects[object]?.partOf, `${ref} is partOf`).toBeTruthy();
      expect(held.has(ref), `a product still holds ${ref} in settings`).toBe(true);
    }
  });

  it("a host Today item that does not exist, or placed in no slice", () => {
    const p = copy(gym);
    p.menu.today = { "host.uncovered": "staff", "host.weather": "gym", "host.notices": "across" };
    expect(messages(p)).toEqual([
      'today.host.uncovered: "staff" is neither a slice of the product nor across',
      'today.host.weather: the host has no Today item "host.weather"',
    ]);
  });

  it("a slice label the message file lacks, a bad key or icon, an absorb onto nothing", () => {
    const p = copy(gym);
    sliceOf(p, "events").label = "slice.happenings";
    sliceOf(p, "online").icon = "Monitor";
    p.menu.absorbs = { ...p.menu.absorbs, yoga: "studio" };
    expect(messages(p)).toEqual([
      'slices.events: its label "slice.happenings" is not a key of the product\'s message file',
      'slices.online: "Monitor" is not a lucide icon name',
      'absorbs.yoga: maps onto "studio", which is neither a place nor a slice of the product',
    ]);
  });

  it("a settings screen that does not exist, or held twice", () => {
    const p = copy(gym);
    sliceOf(p, "team").settings?.screens?.push("rostering/rota", "rostering/roster");
    expect(messages(p)).toEqual([
      'slices.team.settings: pack rostering has no screen "rota"',
      "slices.team.settings: screen rostering/roster is held twice: here and at places.roster.holds[0] (U2, one way in)",
    ]);
  });
});

describe("the product check (stage 81 step 2)", () => {
  it("refuses a menu naming a pack the product does not list", () => {
    const p = copy(gym);
    p.menu.places[1]?.holds.push({ list: "deals.deal" });
    const settings = sliceOf(p, "gym").settings;
    if (settings) settings.packs = ["bookings", "deals"];
    expect(messages(p)).toEqual([
      "places.classes.holds[4]: names pack deals, which the product does not list",
      "slices.gym.settings: names pack deals, which the product does not list",
    ]);
  });

  it("refuses a pack whose requirements the product does not list", () => {
    const p = copy(gym);
    p.packs = p.packs.filter((pack) => pack !== "content");
    const got = messages(p);
    expect(got).toContain(
      "packs.courses: pack courses requires content, which the product does not list",
    );
    // And the menu still names Content's lists, so it says so too.
    expect(got).toContain(
      "places.posts.holds[0]: names pack content, which the product does not list",
    );
  });
});

describe("a release changing a product (stage 81 step 4)", () => {
  const released = JSON.parse(
    readFileSync(new URL("../released.json", import.meta.url), "utf8"),
  ) as ReleasedPacks;
  const history = (product: Product, record = released) =>
    checkHistory(product, record).map((i) => `${i.path}: ${i.message}`);

  it("holds every shipped product to the packs it has listed (products/released.json)", () => {
    expect(Object.keys(released).sort()).toEqual([...PRODUCT_IDS]);
    expect(history(gym)).toEqual([]);
    expect(history(crm)).toEqual([]);
  });

  it("refuses a pack that leaves a product without being retired", () => {
    const p = copy(crm);
    p.packs = ["deals", "lifecycle"];
    p.menu.places = p.menu.places.filter((place) => !JSON.stringify(place).includes("leads."));
    expect(history(p)).toEqual([
      "packs.leads: pack leads left the product without being retired: list it under retired, so every client that has it keeps it updated",
    ]);
    p.retired = ["leads"];
    expect(history(p)).toEqual([]);
  });

  it("refuses a pack a product gains until the record has it", () => {
    const p = copy(crm);
    p.packs = [...p.packs, "ticketing"];
    expect(history(p)).toEqual([
      "packs.ticketing: pack ticketing is not in products/released.json under crm: add it there (the record is only ever added to)",
    ]);
    expect(history(p, { ...released, crm: [...(released.crm ?? []), "ticketing"] })).toEqual([]);
  });

  it("refuses a retired pack that is not carried, still listed, or missing what it requires", () => {
    const p = copy(gym);
    p.retired = ["salon", "bookings"];
    expect(messages(p)).toEqual([
      'retired.salon: no pack "salon" is carried',
      "retired.bookings: pack bookings is both listed and retired",
    ]);
    const q = copy(crm);
    q.retired = ["courses"];
    expect(messages(q)).toEqual([
      "retired.courses: retired pack courses requires programs, which the product neither lists nor retires",
      "retired.courses: retired pack courses requires content, which the product neither lists nor retires",
    ]);
  });

  it("says what a release carries of each product, for the operator's checks", () => {
    expect(releasedProducts()).toEqual({
      crm: { packs: ["deals", "leads", "lifecycle"], retired: [] },
      gym: { packs: [...gym.packs], retired: [] },
    });
  });
});

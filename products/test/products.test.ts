// Stage 79 step 3 (ADR 1000) and stage 81 step 2 (ADR 1002): the gym and crm products hold to
// every pack the release carries, and the check refuses each way a product can drift from them.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { iconNames } from "lucide-react/dynamic";
import { beforeAll, describe, expect, it } from "vitest";
import { PRODUCT_IDS, PRODUCTS, productById, releasedProducts } from "../src/built.ts";
import {
  type Catalog,
  checkHistory,
  checkProduct,
  DEMO_PENDING,
  PLATFORM_PAGE_IDS,
  PLATFORM_PAGES,
  type Product,
  placeForSuggestion,
  platformPagesOf,
  type Released,
  SCENARIOS_PENDING,
  sliceOfPlace,
} from "../src/index.ts";
import { carriedCatalog } from "./carried.ts";

const gym = PRODUCTS.gym as Product;
const crm = PRODUCTS.crm as Product;
const fixture = PRODUCTS.fixture as Product;

let catalog: Catalog;
// Loading every pack and core's registry takes seconds; more on a busy CI runner.
beforeAll(async () => {
  catalog = await carriedCatalog();
}, 60_000);

/** A copy of a product to break. */
const copy = (product: Product): Product => structuredClone(product);
/** A copy without its side menu, to break a place alone: the side menu's own check is below. */
const placesOnly = (product: Product): Product => {
  const p = copy(product);
  delete p.menu.sideMenu;
  return p;
};
const messages = (product: Product, against = catalog) =>
  checkProduct(product, against).map((i) => `${i.path}: ${i.message}`);

describe("the shipped products", () => {
  it("are the fixture, and gym and crm until their repositories have them (stage 92)", () => {
    expect(PRODUCT_IDS).toEqual(["crm", "fixture", "gym"]);
    expect(productById("gym")).toBe(gym);
    expect(productById("fixture")).toBe(fixture);
    expect(productById("salon")).toBeNull();
    expect(productById("toString")).toBeNull();
    expect(productById(undefined)).toBeNull();
  });

  it("pass the check over every carried pack", () => {
    expect(Object.keys(catalog.packs).length).toBeGreaterThanOrEqual(16);
    expect(messages(gym)).toEqual([]);
    expect(messages(crm)).toEqual([]);
    expect(messages(fixture)).toEqual([]);
  });

  it("name only lucide icons", () => {
    const names = new Set<string>(iconNames);
    for (const product of [gym, crm, fixture]) {
      for (const place of product.menu.places) expect(names, place.icon).toContain(place.icon);
      for (const slice of product.menu.slices ?? [])
        expect(names, slice.icon).toContain(slice.icon);
    }
  });

  it("give a gym owner the 20 places (ADR 1000's, Screens, and Classes and People split as the slices need) and a coach the 7, in order", () => {
    const label = (key: string) => gym.menu.places.find((p) => p.key === key)?.label;
    expect(gym.menu.menus.admin?.map(label)).toEqual([
      "Today",
      "Timetable",
      "Bookings",
      "One to ones",
      "Weekly classes",
      "Equipment",
      "Programs",
      "Members",
      "Inbox",
      "Community",
      "Events",
      "Shop",
      "Courses",
      "Team",
      "Website",
      "Screens",
      "People",
      "Payments",
      "Reports",
      "Settings",
    ]);
    expect(gym.menu.menus.staffmember?.map(label)).toEqual([
      "Today",
      "Timetable",
      "Programs",
      "Members",
      "Community",
      "My shifts",
      "To read",
    ]);
  });

  it("group the gym's places into the slices the gym design draws, then ADR 1080's (stage 86 Part B)", () => {
    const slices = gym.menu.slices ?? [];
    // The design's Classes, Programs and Members, then Events, Shop, Online, Team and Website.
    expect(slices.map((s) => s.label)).toEqual([
      "Classes",
      "Programs",
      "Members",
      "Events",
      "Shop",
      "Online",
      "Team",
      "Website",
    ]);
    const label = (key: string) => gym.menu.places.find((p) => p.key === key)?.label;
    const classes = slices.find((s) => s.key === "classes");
    // The design's Classes menu, with Equipment (the owner's answer 1): five places, then its
    // settings link (U29).
    expect(classes?.places.map(label)).toEqual([
      "Timetable",
      "Bookings",
      "One to ones",
      "Weekly classes",
      "Equipment",
    ]);
    expect(classes?.settingsLabel).toBe("Class settings");
    expect(slices.find((s) => s.key === "members")?.places.map(label)).toEqual([
      "Members",
      "Inbox",
      "Community",
    ]);
    // Today is where everyone lands; People, Payments, Reports and Settings are across them all.
    expect(gym.menu.landing).toBe("today");
    expect(gym.menu.across?.map(label)).toEqual(["People", "Payments", "Reports", "Settings"]);
    // Every place sits in one slice, or is Today, or is across (U2).
    for (const place of gym.menu.places) expect(sliceOfPlace(gym.menu, place.key)).not.toBeNull();
    // A coach's places fall in four slices, so a coach has the links too (the design's "Today,
    // a coach"): Classes, Programs, Members and Team.
    const coach = new Set(gym.menu.menus.staffmember);
    expect(slices.filter((s) => s.places.some((p) => coach.has(p))).map((s) => s.label)).toEqual([
      "Classes",
      "Programs",
      "Members",
      "Team",
    ]);
    // Settings → Your business is filed by slice.
    for (const key of Object.keys(gym.menu.settings ?? {})) {
      expect(slices.map((s) => s.key)).toContain(key);
    }
  });

  it("leave the crm without slices: its places are its menu (one slice, no links)", () => {
    expect(crm.menu.slices).toBeUndefined();
    expect(sliceOfPlace(crm.menu, "sales")).toBeNull();
  });

  it("keep the machinery out of every menu (U14)", () => {
    for (const product of [gym, crm]) {
      const held = JSON.stringify(product.menu.places);
      for (const page of ["assistant", "automations", "trash", "status"]) {
        expect(held).not.toContain(`"core":"${page}"`);
      }
    }
  });

  it("keep Organisations a place in the crm, and Suppliers in the gym's Shop", () => {
    expect(crm.menu.places.find((p) => p.key === "organisations")?.holds).toEqual([
      { core: "organisations" },
    ]);
    expect(gym.menu.places.find((p) => p.key === "shop")?.holds).toContainEqual({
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

  it("map a pack's suggested place onto the product's", () => {
    expect(placeForSuggestion(gym.menu, "bookings")).toBe("timetable");
    expect(placeForSuggestion(gym.menu, "people")).toBe("people");
    expect(placeForSuggestion(gym.menu, "team")).toBe("team");
    expect(placeForSuggestion(gym.menu, "sales")).toBeNull();
    expect(placeForSuggestion(crm.menu, "sales")).toBe("sales");
  });
});

describe("Settings → Platform (ADR 1430)", () => {
  it("is thirteen pages, each with its words, an address and a lucide icon", () => {
    expect(PLATFORM_PAGE_IDS).toHaveLength(13);
    const routes = new Set<string>();
    for (const id of PLATFORM_PAGE_IDS) {
      const page = PLATFORM_PAGES[id];
      expect(page.label.trim(), id).not.toBe("");
      expect(page.description.trim(), id).not.toBe("");
      expect(page.route, id).toMatch(/^\/[a-z-/]+$/);
      expect(iconNames, id).toContain(page.icon);
      routes.add(page.route);
    }
    expect(routes.size).toBe(13);
  });

  it("is every page for a product that names none, as the shipped products do", () => {
    for (const product of [gym, crm, fixture]) {
      expect(product.menu.platform, product.id).toBeUndefined();
      expect(platformPagesOf(product.menu)).toEqual(PLATFORM_PAGE_IDS);
    }
    expect(platformPagesOf(null)).toEqual(PLATFORM_PAGE_IDS);
    expect(platformPagesOf({ platform: ["ai", "nope", "ai", "plan"] })).toEqual(["ai", "plan"]);
  });
});

describe("the check refuses", () => {
  it("a setup screen without its words, or a Get started item that opens nothing the product has", () => {
    expect(gym.setupScreen?.getStarted.map((i) => i.key)).toEqual([
      "class",
      "plan",
      "members",
      "hours",
      "gettingIn",
    ]);
    expect(crm.setupScreen).toBeUndefined();
    expect(fixture.setupScreen).toBeUndefined();
    const broken = copy(gym);
    broken.setupScreen = {
      title: " ",
      nameLabel: "Gym name",
      nameMissing: "Enter the gym's name",
      getStarted: [
        { key: "class", label: "Add a class", in: "Classes", opens: { list: "bookings.nothing" } },
        { key: "class", label: "Add a job", in: "Jobs", opens: { list: "jobs.job" } },
      ],
    };
    const found = messages(broken);
    expect(found).toContain("setupScreen.title: a setup screen's words are words");
    expect(found).toContain('setupScreen.getStarted.class: pack bookings has no object "nothing"');
    expect(found).toContain('setupScreen.getStarted.class: item "class" is listed twice');
    expect(found).toContain(
      "setupScreen.getStarted.class: names pack jobs, which the product does not list",
    );
  });

  it("a way to start that could be made twice, sets what no pack has, or calls an operation", () => {
    expect(gym.setupScreen?.starts?.choices.map((s) => s.label)).toEqual(["Classes", "Open gym"]);
    const broken = copy(gym);
    broken.setupScreen = {
      title: "Your gym",
      nameLabel: "Gym name",
      nameMissing: "Enter the gym's name",
      getStarted: [],
      starts: {
        label: "How do people use your gym?",
        choices: [
          {
            key: "only",
            label: "Only",
            line: " ",
            getStarted: ["class"],
            entries: [
              { key: "a", settings: { pack: "bookings", values: { nothing: 1 } } },
              { key: "b", record: { object: "bookings.classtype", values: { name: "Open gym" } } },
              { key: "c", call: { op: "fieldOptions.add", input: {} } },
            ],
          },
        ],
      },
    };
    const found = messages(broken).join("\n");
    expect(found).toContain("setupScreen.starts: a choice is of two or more");
    expect(found).toContain("setupScreen.starts.only: a start says its name and a line");
    expect(found).toContain(
      'setupScreen.starts.only: "class" is not an item of the Get started list',
    );
    expect(found).toMatch(/setupScreen\.starts\.only\.a: .*nothing/);
    expect(found).toContain("setupScreen.starts.only.b: a start's record says how to find it");
    expect(found).toContain("setupScreen.starts.only.c: a start sets settings and makes records");
  });

  it("a glossary with a word for something that is not a term, or a term without both forms", () => {
    const p = copy(gym);
    (p as { glossary: unknown }).glossary = {
      coach: { one: "coach", other: "coaches" },
      customer: { one: "member", other: "" },
    };
    expect(messages(p)).toEqual([
      'glossary: "coach" is not a term (the terms are business, customer, staffmember, class, session, pass)',
      'glossary: the term "customer" has no words for other',
    ]);
  });

  it("a screen that does not exist", () => {
    const p = placesOnly(gym);
    p.menu.places[1]?.holds.push({ screen: "bookings/frontDesk" });
    expect(messages(p)).toEqual([
      'places.timetable.holds[6]: pack bookings has no screen "frontDesk"',
    ]);
  });

  it("a list, a saved view, a core page or a pack that does not exist", () => {
    const p = placesOnly(gym);
    p.menu.places[1]?.holds.push(
      { list: "bookings.lesson" },
      { list: "bookings.class", view: "lateCancels" },
      { list: "salon.chair" },
      // @ts-expect-error: not a core page
      { core: "home" },
    );
    expect(messages(p)).toEqual([
      'places.timetable.holds[6]: pack bookings has no object "lesson"',
      "places.timetable.holds[7]: saved view bookings.lateCancels lists bookings.booking, not bookings.class",
      'places.timetable.holds[8]: no pack "salon" is carried (list salon.chair)',
      "places.timetable.holds[8]: names pack salon, which the product does not list",
      'places.timetable.holds[9]: core has no page "home"',
      // The gym leaves bookings.class to search (its timetable is the way in): a view of it held.
      "leaves: bookings.class is both held and left to search",
    ]);
  });

  it("anything held twice (U2)", () => {
    const p = copy(gym);
    p.menu.places.find((x) => x.key === "team")?.holds.push({ list: "shop.item" });
    p.menu.settings = {
      ...p.menu.settings,
      shop: {
        packs: ["shop"],
        lists: ["shop.delivery", "shop.item"],
        screens: ["shop/hireSetup"],
      },
    };
    expect(messages(p)).toEqual([
      "places.team.holds[11]: list shop.item is held twice: here and at places.shop.holds[2] (U2, one way in)",
      "settings.shop: list shop.item is held twice: here and at places.shop.holds[2] (U2, one way in)",
    ]);
  });

  it("something both held and left to search", () => {
    const p = copy(gym);
    p.menu.leaves = [...(p.menu.leaves ?? []), "programs/bank"];
    expect(messages(p)).toEqual(["leaves: programs/bank is both held and left to search"]);
  });

  it("a page left out that core does not have, that a place holds, or left out twice (ADR 1440)", () => {
    const p = copy(gym);
    // @ts-expect-error: not a core page
    p.menu.without = ["suggestedContacts", "home", "duplicates", "suggestedContacts"];
    expect(messages(p)).toEqual([
      'without: core has no page "home"',
      "without: duplicates is both held and left out",
      "without: suggestedContacts is left out twice",
    ]);
  });

  it("a role no core or pack role has", () => {
    const p = copy(gym);
    p.menu.menus.frontDesk = ["today", "timetable"];
    expect(messages(p)).toEqual(['menus.frontDesk: no core or pack role has the key "frontDesk"']);
  });

  it("a menu naming a place the product does not have, or out of order", () => {
    const p = copy(gym);
    p.menu.menus.staffmember = ["today", "members", "timetable", "roster"];
    expect(messages(p)).toEqual([
      'menus.staffmember: "timetable" is out of the places\' order',
      'menus.staffmember: the menu names place "roster", which the product does not have',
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
    const p = placesOnly(gym);
    p.menu.places = p.menu.places.map((x) =>
      x.key === "events"
        ? { ...x, holds: x.holds.filter((t) => !("list" in t && t.list === "ticketing.ticket")) }
        : x,
    );
    p.menu.settings = { ...p.menu.settings, events: {} };
    expect(messages(p)).toEqual([
      "packs.ticketing: set-up list ticketing.tickettype has a place and the product neither holds nor leaves it",
      "packs.ticketing: set-up list ticketing.ask has a place and the product neither holds nor leaves it",
      "packs.ticketing: list ticketing.ticket has a place and the product neither holds nor leaves it",
      "packs.ticketing: pack ticketing's settings sit under no place",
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

  it("settings under a place the product does not have, or of a pack with none", () => {
    const p = copy(crm);
    p.menu.settings = { ...p.menu.settings, team: { packs: ["lifecycle"] } };
    expect(messages(p)).toEqual([
      'settings.team: "team" is not one of the product\'s places or slices',
      "settings.team: pack lifecycle has no settings",
    ]);
  });

  it("a Platform page that does not exist, or named twice (ADR 1430)", () => {
    const p = copy(crm);
    p.menu.platform = ["status", "billing" as never, "status"];
    const found = messages(p);
    expect(found).toHaveLength(2);
    expect(found[0]).toMatch(/^platform: "billing" is not a Platform page \(installedFeatures, /);
    expect(found[1]).toBe('platform: "status" is named twice');
    // Some of the pages, in the product's own order, and none at all, both pass.
    p.menu.platform = ["trash", "installedFeatures"];
    expect(messages(p)).toEqual([]);
    p.menu.platform = [];
    expect(messages(p)).toEqual([]);
  });

  it("a slice's place that does not exist, a place in two slices, or in none (stage 86, U2)", () => {
    const p = copy(gym);
    const slices = p.menu.slices ?? [];
    slices[1]?.places.push("roster", "timetable");
    p.menu.slices = slices.map((s) =>
      s.key === "website" ? { ...s, places: s.places.filter((k) => k !== "screens") } : s,
    );
    expect(messages(p)).toEqual([
      'slices.programs: place "roster" is not one of the product\'s places',
      'slices.programs: place "timetable" is both in slice classes and here (U2, one way in)',
      "places.screens: a place is in a slice, or is the landing place, or is across (U2)",
    ]);
  });

  it("a slice of more than five places (U29), with no places, or with a bad key or icon", () => {
    const p = copy(gym);
    const slices = p.menu.slices ?? [];
    const team = slices.find((s) => s.key === "team");
    const online = slices.find((s) => s.key === "online");
    if (!team || !online) throw new Error("the gym has Team and Online");
    team.places.push("courses", "website", "screens");
    online.places = [];
    p.menu.slices = slices.filter((s) => s.key !== "website");
    p.menu.slices.push({ key: "Front desk", label: " ", icon: "Desk", places: [] });
    expect(messages(p)).toEqual([
      "slices.online: a slice holds at least one place",
      "slices.team: a slice lists 5 places at most (U29), not 6",
      'slices.Front desk: "Front desk" is not a slice key (camelCase)',
      "slices.Front desk: a slice has a label",
      'slices.Front desk: "Desk" is not a lucide icon name',
      "slices.Front desk: a slice holds at least one place",
      // Website's settings stay filed under its places, now in Team: the slice files them.
      'settings.website: place "website" is in slice team: file its settings under the slice',
    ]);
  });

  it("a menu with slices and no landing place, and settings filed under a place in a slice", () => {
    const p = copy(gym);
    delete p.menu.landing;
    p.menu.settings = { ...p.menu.settings, inbox: { lists: [] } };
    expect(messages(p)).toEqual([
      "landing: a menu with slices names its landing place",
      "places.today: a place is in a slice, or is the landing place, or is across (U2)",
      'settings.inbox: place "inbox" is in slice members: file its settings under the slice',
    ]);
  });

  it("a landing place or places across in a menu without slices", () => {
    const p = copy(crm);
    p.menu.landing = "today";
    p.menu.across = ["settings"];
    expect(messages(p)).toEqual([
      "landing: a landing place belongs to a menu with slices",
      "across: places across belong to a menu with slices",
    ]);
  });
});

describe("the product check (stage 81 step 2)", () => {
  it("refuses a menu naming a pack the product does not list", () => {
    const p = placesOnly(gym);
    p.menu.places[1]?.holds.push({ list: "deals.deal" });
    p.menu.settings = { ...p.menu.settings, classes: { packs: ["bookings", "deals"] } };
    expect(messages(p)).toEqual([
      "places.timetable.holds[6]: names pack deals, which the product does not list",
      "settings.classes: names pack deals, which the product does not list",
      "packs.bookings: screen bookings/oneToOneSetup suggests a place and the product neither holds nor leaves it",
      "packs.bookings: screen bookings/bringSetup suggests a place and the product neither holds nor leaves it",
      "packs.bookings: screen bookings/roomSetup suggests a place and the product neither holds nor leaves it",
      // Taking classes' set-up lists away leaves them unplaced, as it should.
      ...[
        "bookings.classtype",
        "bookings.stream",
        "bookings.label",
        "bookings.staffmember",
        "bookings.closure",
        "bookings.term",
      ].map(
        (list) =>
          `packs.bookings: set-up list ${list} has a place and the product neither holds nor leaves it`,
      ),
      "packs.levels: set-up list levels.set has a place and the product neither holds nor leaves it",
    ]);
  });

  it("refuses a pack whose requirements the product does not list", () => {
    const p = copy(gym);
    p.packs = p.packs.filter((pack) => pack !== "bookings");
    const got = messages(p);
    expect(got).toContain(
      "packs.memberships: pack memberships requires bookings, which the product does not list",
    );
    // And the menu still names Bookings' lists, so it says so too.
    expect(got).toContainEqual(
      expect.stringContaining("names pack bookings, which the product does not list"),
    );
  });
});

describe("a release changing a product (stage 81 step 4)", () => {
  const released = JSON.parse(
    readFileSync(new URL("../released.json", import.meta.url), "utf8"),
  ) as Released;
  const history = (product: Product, record = released) =>
    checkHistory(product, record).map((i) => `${i.path}: ${i.message}`);

  it("holds every shipped product to the packs it has listed (products/released.json)", () => {
    expect(Object.keys(released).sort()).toEqual([...PRODUCT_IDS]);
    expect(history(gym)).toEqual([]);
    expect(history(crm)).toEqual([]);
    expect(history(fixture)).toEqual([]);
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
    const crmRecord = released.crm ?? { packs: [], setup: {} };
    expect(
      history(p, { ...released, crm: { ...crmRecord, packs: [...crmRecord.packs, "ticketing"] } }),
    ).toEqual([]);
  });

  it("refuses a retired pack that is not carried, still listed, or missing what it requires", () => {
    const p = copy(gym);
    p.retired = ["salon", "bookings"];
    expect(messages(p)).toEqual([
      'retired.salon: no pack "salon" is carried',
      "retired.bookings: pack bookings is both listed and retired",
    ]);
    const q = copy(crm);
    q.retired = ["programs"];
    expect(messages(q)).toEqual([
      "retired.programs: retired pack programs requires bookings, which the product neither lists nor retires",
    ]);
  });

  it("says what a release carries of each product, for the operator's checks", () => {
    const carried = releasedProducts();
    expect(Object.keys(carried)).toEqual(["crm", "fixture", "gym"]);
    expect(carried.crm).toMatchObject({
      label: "CRM",
      packs: ["deals", "leads", "lifecycle"],
      retired: [],
      features: {},
      retiredFeatures: {},
      setup: [],
    });
    // Whole (stage 92 Part B): the menu and setup keys too, as data the CLI reads from the release.
    expect(carried.gym).toEqual({
      label: "Gym",
      packs: [...gym.packs],
      retired: [],
      features: {},
      retiredFeatures: {},
      menu: JSON.parse(JSON.stringify(gym.menu)),
      setup: (gym.setup ?? []).map((e) => e.key),
      // Its staff theme (ADR 1041 as amended 2026-12-11), which `cos product copy` writes.
      theme: "Gym",
      // Its own words (stage 78 step 10, ADR 1400), which `cos product copy` writes too.
      glossary: {
        business: { one: "gym", other: "gyms" },
        customer: { one: "member", other: "members" },
        staffmember: { one: "coach", other: "coaches" },
      },
      // Build is off for a gym (ADR 1420), which `cos product copy` writes too.
      build: false,
    });
    // A product with no words of its own carries no glossary.
    expect(carried.crm).not.toHaveProperty("glossary");
    // A retired pack is carried as the product says it (stage 81 step 4).
    expect(carried.fixture).toMatchObject({ label: "Fixture", retired: ["offers"] });
    expect(JSON.parse(JSON.stringify(carried))).toEqual(carried);
  });
});

describe("a product's demo (stage 91 step 6)", () => {
  const withDemos = (demos: Record<string, readonly string[]>): Catalog => ({ ...catalog, demos });

  it("the gym has one, naming its set-up records; the CRM is pending, and the list only shrinks", () => {
    expect(Object.keys(catalog.demos)).toEqual(["gym", "fixture"]);
    expect([...(catalog.demos.fixture ?? [])].sort()).toEqual([
      "pipeline:small",
      "stage:small:booked",
    ]);
    const named = catalog.demos.gym ?? [];
    // Its set-up records; a call (equipment:location-from-place) makes none for a demo to name.
    // The demo has no pipeline yet (stage 103), so it names none of what Pipelines starts from.
    // Nor does it open setup's draft feedback form, which clearing the demo would leave open.
    expect([...named].sort()).toEqual(
      (gym.setup ?? [])
        .filter((e) => "record" in e && !/^(?:pipelines|forms):/.test(e.key))
        .map((e) => e.key)
        .sort(),
    );
    // A product leaves the list when it gets a demo; none joins it.
    expect([...DEMO_PENDING]).toEqual(["crm"]);
  });

  it("refuses a product with no demo that is not pending, and a pending one that has one", () => {
    const salon = { ...copy(gym), id: "salon" };
    const withScenario = { ...catalog, scenarios: { ...catalog.scenarios, salon: ["a.test.ts"] } };
    expect(messages(salon, withScenario)).toEqual([
      "demo: product salon has no demo: add its dataset in products/salon/demo/ and list it in the catalogue's demos, keyed by the product's id",
    ]);
    expect(messages(salon, { ...withScenario, demos: { ...catalog.demos, salon: [] } })).toEqual(
      [],
    );
    expect(messages(crm, withDemos({ ...catalog.demos, crm: [] }))).toEqual([
      "demo: product crm has a demo: take it off DEMO_PENDING (the list only shrinks)",
    ]);
  });

  it("refuses a demo naming a set-up record the product's setup does not make", () => {
    const p = copy(gym);
    p.setup = (p.setup ?? []).filter((e) => e.key !== "content:category:news");
    expect(messages(p)).toEqual([
      'demo.content:category:news: the demo names { $setup: "content:category:news" }, which is not a record entry of the product\'s setup',
    ]);
  });
});

describe("a product's scenarios (stage 91 step 7)", () => {
  it("the gym and the CRM each have theirs, and none is pending", () => {
    expect(catalog.scenarios.gym?.length).toBeGreaterThan(0);
    expect(catalog.scenarios.crm?.length).toBeGreaterThan(0);
    // The list only shrinks, and nothing is on it.
    expect([...SCENARIOS_PENDING]).toEqual([]);
  });

  it("refuses a product with no scenario", () => {
    const salon = { ...copy(gym), id: "salon" };
    const withDemo = { ...catalog, demos: { ...catalog.demos, salon: [] } };
    expect(messages(salon, withDemo)).toEqual([
      "scenarios: product salon has no scenario: add a test in products/salon/scenarios/ that walks a day of the business (products/src/testing)",
    ]);
    expect(
      messages(salon, { ...withDemo, scenarios: { ...catalog.scenarios, salon: ["a.test.ts"] } }),
    ).toEqual([]);
  });

  it("each product has its product test in workerd, products/test/workerd/<id>.test.ts", () => {
    const dir = new URL("./workerd/", import.meta.url);
    for (const id of PRODUCT_IDS) {
      expect(existsSync(new URL(`${id}.test.ts`, dir)), id).toBe(true);
      expect(readFileSync(new URL(`${id}.test.ts`, dir), "utf8"), id).toContain(
        `productTest("${id}")`,
      );
    }
  });
});

describe("a side menu (ADR 2700)", () => {
  type Side = NonNullable<Product["menu"]["sideMenu"]>;
  const broken = (change: (side: Side, product: Product) => void) => {
    const product = copy(gym);
    change(product.menu.sideMenu as Side, product);
    return messages(product);
  };
  const area = (side: Side, key: string) =>
    side.areas.find((a) => a.key === key) as Side["areas"][0];

  it("is optional, and changes no place, slice or role's menu of the product", () => {
    const without = copy(gym);
    delete without.menu.sideMenu;
    expect(messages(without)).toEqual([]);
    expect(crm.menu.sideMenu).toBeUndefined();
  });

  it("gives the gym's roles the areas the owner agreed", () => {
    const side = gym.menu.sideMenu as Side;
    const said = (role: string) =>
      side.roles[role]?.areas.map((a) => area(side, typeof a === "string" ? a : a.key).label);
    expect(said("admin")).toEqual([
      "Today",
      "Inbox",
      "Classes",
      "Members",
      "Programs",
      "Shop",
      "Money",
      "Team",
      "Equipment",
      "Marketing",
      "Reports",
    ]);
    expect(said("staffmember")).toEqual(["Today", "Classes", "Members", "Programs", "My shifts"]);
    // No role of the menu's: a member who is a manager (ADR 2461).
    expect(said("manager")).toEqual(expect.arrayContaining(["Money", "Team", "Reports"]));
    expect(broken((side) => Object.assign(side.roles, { boss: side.roles.manager }))[0]).toContain(
      '"boss" is no role of the menu',
    );
  });

  it("refuses more than twelve areas or six pages", () => {
    expect(
      broken((side) => {
        for (const key of ["one", "two"]) {
          side.areas.push({ ...area(side, "reports"), key, label: key });
          const admin = side.roles.admin as Side["roles"][string];
          admin.areas = [...admin.areas, key];
        }
      }).join("\n"),
    ).toContain("12 areas at most with Settings, not 14");
    expect(
      broken((side) => {
        const team = area(side, "team");
        team.pages.push({ key: "seventh", label: "Seventh", holds: [] });
      }).join("\n"),
    ).toContain("an area has 6 pages at most, not 7");
  });

  it("refuses a tab with its page's own name, where a phone shows both", () => {
    const named = (key: string) =>
      broken((side) => {
        const page = area(side, key).pages[0];
        if (page?.holds[0]) page.holds[0].label = page.label.toLowerCase();
      }).join("\n");
    expect(named("classes")).toContain('its tab "timetable" has the page\'s own name');
    expect(named("today")).toBe("");
  });

  it("refuses a page lost, held twice or not the menu's", () => {
    expect(broken((side) => area(side, "classes").pages.pop()).join("\n")).toMatch(
      /ticketing\.event is in the menu's places and on no page of the side menu/,
    );
    expect(
      broken((side) => area(side, "reports").pages[0]?.holds.push({ core: "inbox" })).join("\n"),
    ).toContain("core inbox is held twice");
    expect(
      broken((side) => area(side, "reports").pages[0]?.holds.push({ screen: "deals/none" })).join(
        "\n",
      ),
    ).toContain("which is in none of the menu's places");
  });

  it("refuses one name for two things a role sees, and a foot of what the role has not", () => {
    expect(
      broken((side) => {
        area(side, "reports").label = "Payments";
      }).join("\n"),
    ).toContain('"Payments" names two of its areas or pages');
    expect(
      broken((side) => {
        (side.roles.staffmember as { bar: readonly string[] }).bar = ["today", "money"];
      }).join("\n"),
    ).toContain('"money" is along the foot and not an area of the role');
  });

  it("refuses an Add that opens nothing, makes nothing known, or is not there", () => {
    const add = (line: object) => broken((side) => side.add.push(line as never)).join("\n");
    const line = { key: "fault", label: "Fault", icon: "wrench" };
    expect(add({ ...line, opens: { screen: "deals/none" } })).toContain("fault");
    expect(add({ ...line, create: "invoice" })).not.toBe("");
    expect(add({ ...line, key: "member", create: "person" })).toContain("member");
    expect(
      broken((side) => {
        const admin = side.roles.admin as Side["roles"][string];
        admin.add = [...admin.add, "fault"];
      }).join("\n"),
    ).toContain("fault");
  });

  it("refuses what the host could not read, and a setting there is not", () => {
    const shape = "sideMenu: it is not a side menu";
    const bad: ((side: Record<string, never> & Side, product: Product) => void)[] = [
      (_, p) => Object.assign(p.menu, { sideMenu: {} }),
      (_, p) => Object.assign(p.menu, { sideMenu: null }),
      (side) => Object.assign(area(side, "inbox").pages[0] as object, { words: "texts" }),
      (side) => Object.assign(area(side, "inbox").pages[0] as object, { holds: [{ parts: [] }] }),
      (side) => Object.assign(area(side, "money"), { line: "yes" }),
      (side) => side.settings.groups[0]?.items.push({ settings: "general", label: "x" } as never),
      (side) => delete (side.roles as Record<string, unknown>).admin,
    ];
    for (const change of bad) {
      const said = broken(change as never).filter((m) => m.includes("sideMenu"));
      expect(said, String(change)).toHaveLength(1);
      expect(said[0]).toContain(shape);
    }
    expect(
      broken((side) =>
        side.settings.groups[0]?.items.push({ setting: "genral", label: "General" }),
      ).join("\n"),
    ).toContain('"genral" is not one of core\'s settings pages');
  });

  describe("a page with views", () => {
    const website = (change: (page: Side["areas"][0]["pages"][0]) => void) =>
      broken((side) => {
        const page = area(side, "marketing").pages.find((p) => p.key === "website");
        if (page) change(page);
      }).join("\n");

    it("is only what says it is, each view one thing with a name of its own", () => {
      expect(website((page) => delete page.views)).toContain(
        "only a page with views has a mixed list",
      );
      expect(
        website((page) => Object.assign(page.holds[1] as object, { label: "posts" })),
      ).toContain('two of its views are "posts"');
      expect(
        broken((side) => {
          const page = area(side, "today").pages[0];
          Object.assign(page?.holds[0] as object, { shown: "any" });
        }).join("\n"),
      ).toContain("on a page without views");
    });

    it("has a mixed list only of several lists, each line's name in the first column", () => {
      const one = website((page) => {
        for (const tab of page.holds.slice(1)) delete (tab as { row?: unknown }).row;
      });
      expect(one).toContain("fewer than two lists");
      const named = website((page) => {
        const cells = page.holds.find((tab) => tab.row)?.row?.cells as Record<string, string>;
        cells[page.all?.columns[0]?.key ?? ""] = "title";
      });
      expect(named).toContain("the first column, which is its name");
    });

    it("may open a list on a saved view, one the pack has", () => {
      const view = (name: string) =>
        broken((side) => {
          const page = area(side, "equipment").pages[0];
          Object.assign(page?.holds[1] as object, { view: name });
        }).join("\n");
      expect(view("openFaults")).toBe("");
      expect(view("nothing")).toContain("nothing");
      // Without views, a saved view does not stand for its list.
      expect(
        broken((side) => {
          Object.assign(area(side, "equipment").pages[0] as object, { views: false });
        }).join("\n"),
      ).toContain("equipment.fault");
    });

    it("lists what is owed and what is written in, saying only what those lines have", () => {
      const overdue = (change: (page: Side["areas"][0]["pages"][0]) => void) =>
        broken((side) => {
          const page = area(side, "money").pages[0];
          if (page) change(page);
        }).join("\n");
      const row = (page: Side["areas"][0]["pages"][0]) =>
        page.holds.find((tab) => "core" in tab && tab.core === "owing")?.row as object;
      expect(overdue(() => {})).toBe("");
      // A payment owed has no fields: its few words are all it can say, and its order is its own.
      expect(
        overdue((page) => Object.assign(row(page), { cells: { why: "description" } })),
      ).toContain('core owing has no "description" to show in a mixed list');
      expect(overdue((page) => Object.assign(row(page), { name: "person" }))).not.toBe("");
      expect(overdue((page) => Object.assign(row(page), { at: "since" }))).not.toBe("");
      // Nor can a list say what only a payment owed has.
      expect(
        website((page) =>
          Object.assign(page.holds[0]?.row as object, { cells: { state: "#amount" } }),
        ),
      ).toContain('has no "#amount" to show in a mixed list');
      expect(
        website((page) => Object.assign(page.holds[0]?.row as object, { at: "nothing" })),
      ).toContain('content.post has no field "nothing"');
      // A line stands by a date. When the record was made is one, and is no field of the pack's.
      expect(
        website((page) => Object.assign(page.holds[0]?.row as object, { at: "title" })),
      ).toContain('stands in the list by "title", which is no date');
      expect(
        website((page) => Object.assign(page.holds[0]?.row as object, { at: "createdAt" })),
      ).toBe("");
      // A core page with no lines of its own has no place in one.
      expect(
        overdue((page) => Object.assign(page.holds[0] as object, { core: "orders" })),
      ).not.toBe("");
    });

    it("counts and lists only what there is", () => {
      expect(
        website((page) =>
          Object.assign(page.holds[0]?.row as object, { cells: { state: "nothing" } }),
        ),
      ).toContain('content.post has no field "nothing"');
      expect(
        website((page) =>
          Object.assign(page.holds[0]?.row as object, { cells: { price: "title" } }),
        ),
      ).toContain('fills "price", which is no column');
      expect(
        broken((side) => {
          const page = area(side, "members").pages[0];
          Object.assign(page?.holds[0] as object, { count: true });
        }).join("\n"),
      ).toContain("has nothing to count");
      expect(website((page) => Object.assign(page, { views: "yes" }))).toContain(
        "it is not a side menu",
      );
    });
  });
});

describe("the gym's help pages", () => {
  const folder = join(import.meta.dirname, "../gym/help");
  const titles = readdirSync(folder).map(
    (file) => /^title: (.+)$/m.exec(readFileSync(join(folder, file), "utf8"))?.[1],
  );

  it("has a page for every page of the settings menu, by the menu's own name", () => {
    const items = gym.menu.sideMenu?.settings?.groups.flatMap((g) => g.items) ?? [];
    expect(items.length).toBeGreaterThan(20);
    expect(items.map((item) => item.label).filter((label) => !titles.includes(label))).toEqual([]);
  });
});

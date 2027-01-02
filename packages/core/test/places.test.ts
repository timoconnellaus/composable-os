// Stage 79 step 5 (ADR 1000): `places.mine`, the caller's menu, with the fixture product's packs
// installed and its menu (stage 92 Part D). An admin, a member, a coach and a crew account each get
// their places; an uninstalled pack's tabs are absent; an organisation's own extension's list lands
// where it suggests; and the read is two statements whatever is installed.
import {
  type Menu,
  PLATFORM_PAGE_IDS,
  PLATFORM_PAGES,
  type Product,
} from "@composable-os/products";
import { PRODUCTS } from "@composable-os/products/built";
import { defineExtension, screenGateFingerprint, toManifest } from "@composable-os/sdk";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import {
  type ActingUser,
  coreRegistry,
  invoke,
  loadPackRole,
  PRODUCT_VAR,
  packRoleReaches,
  setBuiltScreens,
  setDeployedProduct,
} from "../src/index.ts";
import { CORE_SETTINGS_GATES, type MyPlaces } from "../src/operations/places.ts";
import {
  buildPlaces,
  buildPlatform,
  buildSettings,
  buildSlices,
  CORE_SETTINGS,
  corePageOffer,
  type MyPlace,
  type Offer,
  platformLeftOut,
  type SettingsOffer,
} from "../src/places.ts";
import { meterDatabase, rawSql } from "./database.ts";
import { context, createUser, db } from "./helpers.ts";
import { releasePackExtensions } from "./release-packs.ts";

const fixture = PRODUCTS.fixture as Product;

const NOW = new Date().toISOString();
const manifests = releasePackExtensions.map((e) => toManifest(e));
const manifestOf = (id: string) => {
  const m = manifests.find((x) => x.id === id);
  if (!m) throw new Error(`no pack ${id}`);
  return m;
};
const BUILT = Object.fromEntries(
  manifests.flatMap((m) => {
    const fingerprint = screenGateFingerprint(m);
    return fingerprint ? [[m.id, fingerprint]] : [];
  }),
);

/** The fixture's packs. */
const PACKS = [...fixture.packs];

/** An organisation's own extension: one list suggesting `bookings`, one a key no pack has. */
const OWN = toManifest(
  defineExtension({
    id: "studio",
    version: "1.0.0",
    contractVersion: 1,
    objects: {
      lesson: {
        label: "Private lesson",
        plural: "Private lessons",
        titleField: "name",
        fields: { name: { type: "text", required: true } },
        place: { key: "bookings", order: 50 },
      },
      plot: {
        label: "Garden plot",
        plural: "Garden plots",
        titleField: "name",
        fields: { name: { type: "text", required: true } },
        place: { key: "garden" },
      },
    },
  } as never),
);

async function install(
  manifest: { id: string; version: string },
  source: "shipped" | "runtime" = "shipped",
) {
  await rawSql.run("DELETE FROM core_extensions WHERE id = ?", manifest.id);
  await db.query
    .insertInto("core_extensions")
    .values({
      id: manifest.id,
      source,
      status: "active",
      version: manifest.version,
      commit_oid: "test",
      manifest: JSON.stringify(manifest),
      user_id: owner.id,
      installed_at: NOW,
      updated_at: NOW,
    } as never)
    .execute();
}

async function account(role: "admin" | "member" | "viewer", packRole?: string) {
  const user = await createUser(role);
  if (packRole) {
    await rawSql.run("UPDATE core_user SET pack_role = ? WHERE id = ?", packRole, user.id);
  }
  return user;
}

const placesOf = (user: ActingUser, over = {}) =>
  invoke("places.mine", {}, context(user, over)) as Promise<MyPlaces>;
const labels = (answer: MyPlaces) => answer.places.map((p) => p.label);
const tabsOf = (answer: MyPlaces, key: string) =>
  answer.places.find((p) => p.key === key)?.tabs.map((t) => t.label) ?? [];
/** The parts of the tab holding Today's page: what Today shows this person. */
const todayParts = (answer: MyPlaces) =>
  answer.places
    .flatMap((p) => p.tabs)
    .find((t) => t.parts.some((part) => part.kind === "core" && part.ref === "today"))
    ?.parts.map((part) => part.ref) ?? [];
const refs = (answer: MyPlaces) =>
  answer.places.flatMap((p) => p.tabs.flatMap((t) => t.parts.map((part) => part.ref)));

let owner: ActingUser;

beforeAll(async () => {
  setBuiltScreens(BUILT);
  owner = await createUser("admin");
  await rawSql.run("DELETE FROM core_extensions");
  for (const id of PACKS) await install(manifestOf(id));
  setDeployedProduct({ [PRODUCT_VAR]: "fixture" });
});
afterAll(() => {
  setBuiltScreens(null);
  setDeployedProduct(null);
});

/** Today's page: Bookings' classes, and what waits on the desk about them (stages 157 and 173). */
const TODAY = [
  "today",
  "bookings/small",
  "bookings/asks",
  "bookings/coachAsks",
  "bookings/todayCover",
  "bookings/todayReviews",
  "bookings/today",
  "bookings/stopped",
];

describe("core's settings pages", () => {
  // A page with no gate is left out of every menu and nobody is told why: Waivers and photos was.
  it("each says which operations open it, so none is left out of the menu", () => {
    expect(Object.keys(CORE_SETTINGS_GATES).sort()).toEqual(Object.keys(CORE_SETTINGS).sort());
  });
});

describe("places.mine with the fixture's menu and packs", () => {
  it("gives an admin the product's places in order, each entry once, and no machinery", async () => {
    const answer = await placesOf(await account("admin"));
    expect(answer.preset).toBe("fixture");
    expect(answer.role).toBe("admin");
    expect(labels(answer)).toEqual([
      "Today",
      "Inbox",
      "People",
      "Organisations",
      "Sales",
      "Jobs",
      "Bookings",
      "Members",
      "Payments",
      "Reports",
      "Settings",
    ]);
    expect(tabsOf(answer, "today")).toEqual(["Today", "Tasks", "Waiting for you"]);
    // Today's page from what packs declare (ADR 1410): Bookings' classes are a part of it.
    expect(todayParts(answer)).toEqual(TODAY);
    // Slices (stage 86 Part B): Today first, the four slices across the top, the rest across.
    expect(answer.landing).toBe("today");
    expect(answer.slices.map((s) => [s.label, s.places])).toEqual([
      ["Sales", ["sales"]],
      ["Jobs", ["jobs"]],
      ["Bookings", ["bookings"]],
      ["Members", ["members"]],
    ]);
    expect(answer.across).toEqual([
      "inbox",
      "people",
      "organisations",
      "payments",
      "reports",
      "settings",
    ]);
    // A slice's settings link opens its group of Settings → Your business; the packs its places
    // hold are what its dot counts.
    expect(answer.slices.find((s) => s.key === "bookings")).toMatchObject({
      settingsRoute: "/settings/business/bookings",
      settingsLabel: "Booking settings",
      packs: ["bookings"],
    });
    expect(answer.slices.find((s) => s.key === "sales")?.packs).toEqual(["deals", "leads"]);
    // A tab of several parts: To review holds suggested contacts and duplicates.
    expect(tabsOf(answer, "people")).toEqual([
      "People",
      "To review",
      "Recent activity",
      "Sign at the desk",
      "Who's in now",
      "Cards to check",
      "Tell people",
    ]);
    expect(tabsOf(answer, "sales")).toEqual(["Leads", "Deals"]);
    // The memberships that need someone (stage 96 step 9) come first, by their pack's place.
    expect(tabsOf(answer, "members")).toEqual([
      "To sort",
      "Plans and passes",
      "Memberships",
      "Passes",
    ]);
    // Routes are today's: links and bookmarks keep working.
    const jobs = answer.places.find((p) => p.key === "jobs");
    // The work orders (stage 96 step 2) first, by the Jobs pack's place.
    expect(jobs?.tabs.map((t) => t.parts[0]?.route)).toEqual([
      "/s/jobs/workOrders",
      // Texts and its saved messages (stage 98). The Schedule is not here: it reads the roster,
      // and the fixture has no Rostering (ADR 1385).
      "/s/jobs/texts",
      "/s/jobs/savedMessages",
      "/x/jobs.job",
      "/x/jobs.visit",
      "/x/jobs.site",
    ]);
    // Search finds a tab by the name it had before (U16). The timetable is a screen of that name
    // (stage 96 step 7); the desk is renamed.
    const bookingsPlace = answer.places.find((p) => p.key === "bookings");
    expect(bookingsPlace?.tabs[0]).toMatchObject({ key: "bookings/timetable", label: "Timetable" });
    expect(bookingsPlace?.tabs.find((t) => t.key === "bookings/desk")).toMatchObject({
      label: "Book someone in",
      keywords: ["Front desk"],
    });
    // Nothing twice (U2); no Assistant, Automations, Trash or System status (U14).
    const all = refs(answer);
    expect(new Set(all).size).toBe(all.length);
    for (const machinery of ["assistant", "automations", "trash", "status"]) {
      expect(all).not.toContain(machinery);
    }
    // Settings → Your business, by place: Bookings' settings and set-up lists under Bookings.
    const bookings = answer.settings.find((s) => s.place === "bookings");
    expect(bookings?.label).toBe("Bookings");
    expect(bookings?.entries.map((e) => e.ref)).toEqual([
      "bookings",
      "bookings/bringSetup",
      "bookings.classtype",
      "bookings.closure",
      "bookings.label",
      "bookings.room",
      "bookings.service",
      "bookings.staffmember",
      "bookings.stream",
      "bookings.term",
    ]);
    expect(bookings?.entries.every((e) => e.mayChange)).toBe(true);
    // Bookings' own settings (the booking window) are edited on Your business → Bookings, never
    // under the list of what is installed (step 11).
    expect(bookings?.entries.find((e) => e.ref === "bookings")?.route).toBe(
      "/settings/business/bookings#bookings",
    );
    expect(answer.settings.find((s) => s.place === "members")?.entries.map((e) => e.ref)).toEqual([
      "memberships",
      "memberships.passtype",
      "memberships.pausereason",
    ]);
    // Core's own set-up pages are the business's rules, under the place each is about: the
    // business as a whole first (General), orders under Payments, the inbox's categories under
    // Inbox (ADR 1000 decision 7). None is machinery.
    expect(answer.settings[0]).toMatchObject({ place: "settings", label: "General" });
    expect(answer.settings[0]?.entries.map((e) => e.ref)).toEqual([
      "general",
      "gettingIn",
      // Locations (stage 168): the business's own set-up, beside its hours.
      "locations",
      "routineEmail",
      "openingHours",
    ]);
    const core = (place: string) =>
      answer.settings
        .find((s) => s.place === place)
        ?.entries.filter((e) => e.kind === "core")
        .map((e) => e.ref);
    expect(core("payments")).toEqual(["orders"]);
    expect(core("inbox")).toEqual(["inbox"]);
    expect(core("people")).toContain("ages");
  });

  it("shows Ages and families only where something installed can have ages (ADR 2041)", async () => {
    const pages = async () =>
      (await placesOf(await account("admin"))).settings.flatMap((s) => s.entries.map((e) => e.ref));
    expect(await pages()).toContain("ages");
    // A trades business: jobs, crews and quotes, with no classes and no plans.
    await rawSql.run("DELETE FROM core_extensions WHERE id IN ('bookings', 'memberships')");
    try {
      expect(await pages()).not.toContain("ages");
    } finally {
      await install(manifestOf("bookings"));
      await install(manifestOf("memberships"));
    }
  });

  it("gives a member the product's places cut down to what a member may open", async () => {
    const answer = await placesOf(await account("member"));
    expect(answer.role).toBe("member");
    expect(labels(answer)).toEqual([
      "Today",
      "Inbox",
      "People",
      "Organisations",
      "Sales",
      "Jobs",
      "Bookings",
      "Members",
      "Payments",
      "Reports",
      "Settings",
    ]);
    // A member reads Settings but changes no pack's settings.
    const bookings = answer.settings.find((s) => s.place === "bookings");
    expect(bookings?.entries.find((e) => e.ref === "bookings")?.mayChange).toBe(false);
    // A member still reaches the business's own rules from Settings, to read; not the inbox's
    // categories or routine email, which they may not open.
    const refs = answer.settings.flatMap((p) =>
      p.entries.map((e) => [p.place, e.ref, e.mayChange]),
    );
    expect(refs).toContainEqual(["members", "memberships", false]);
    expect(refs.map(([, ref]) => ref)).not.toContain("inbox");
    expect(refs.map(([, ref]) => ref)).not.toContain("routineEmail");
  });

  it("gives a viewer, with nothing to change in Settings, no Settings entry (step 11, U15)", async () => {
    const answer = await placesOf(await account("viewer"));
    expect(answer.role).toBe("viewer");
    expect(answer.settings.some((p) => p.entries.some((e) => e.mayChange))).toBe(false);
    expect(labels(answer)).not.toContain("Settings");
    // A member, who may set up the business's lists, keeps it.
    expect(labels(await placesOf(await account("member")))).toContain("Settings");
  });

  it("gives a coach the product's coach menu, cut down to what the coach may open", async () => {
    const answer = await placesOf(await account("viewer", "bookings.staffmember"));
    expect(answer.role).toBe("staffmember");
    // Step 12: the coach's places, and nothing that would refuse them (U3).
    expect(labels(answer)).toEqual(["Today", "People", "Bookings"]);
    // One slice, Bookings: the coach has the one.
    expect(answer.slices.map((s) => s.key)).toEqual(["bookings"]);
    expect(answer.landing).toBe("today");
    expect(answer.across).toEqual(["people"]);
    expect(answer.slices[0]?.settingsRoute).toBeNull();
    // The week's timetable (a screen over the day view, stage 96 step 7), a class's list and
    // booking someone in; a small shell has no record lists (ADR 0660).
    expect(tabsOf(answer, "bookings")).toEqual(["Timetable", "Class list", "Book someone in"]);
    // People: anyone by name with the basics (`person.find`).
    expect(tabsOf(answer, "people")).toEqual(["People"]);
    expect(answer.settings).toEqual([]);
    // The coach reads the day, so today's classes are on their Today too.
    expect(todayParts(answer)).toEqual(["today", "bookings/todayReviews", "bookings/today"]);
  });

  it("gives a crew account, which the product gives no menu, the places holding what it passes", async () => {
    const answer = await placesOf(await account("viewer", "jobs.crew"));
    expect(answer.role).toBe("crew");
    expect(labels(answer)).toEqual(["Today"]);
    expect(answer.settings).toEqual([]);
    // A screen whose gate the account fails is no part of its Today.
    expect(todayParts(answer)).toEqual(["today"]);
  });

  it("drops an uninstalled pack's tabs, and a place left with none", async () => {
    await rawSql.run("DELETE FROM core_extensions WHERE id IN ('jobs', 'memberships')");
    try {
      const answer = await placesOf(await account("admin"));
      expect(labels(answer)).not.toContain("Jobs");
      expect(labels(answer)).not.toContain("Members");
      expect(
        refs(answer).filter((r) => r.startsWith("jobs.") || r.startsWith("memberships.")),
      ).toEqual([]);
    } finally {
      await install(manifestOf("jobs"));
      await install(manifestOf("memberships"));
    }
  });

  it("places an addition where it suggests: the fixture with Offers has Offers in Payments (stage 81 step 3)", async () => {
    await install(manifestOf("offers"));
    try {
      const answer = await placesOf(await account("admin"));
      // The product's places are its own, in its order: the addition adds and moves nothing.
      const owner = (fixture.menu.menus.admin ?? []).map(
        (key) => fixture.menu.places.find((p) => p.key === key)?.label,
      );
      expect(labels(answer)).toEqual(owner);
      expect(answer.places.map((p) => p.key)).not.toContain("offers");
      expect(tabsOf(answer, "payments")).toContain("Offers");
      expect(tabsOf(answer, "payments").slice(0, 2)).toEqual(["Orders", "Subscriptions"]);
    } finally {
      await rawSql.run("DELETE FROM core_extensions WHERE id = 'offers'");
    }
  });

  it("puts an organisation's own extension's list where it suggests", async () => {
    await install(OWN, "runtime");
    try {
      const answer = await placesOf(await account("admin"));
      // `bookings` is the fixture's Bookings; `garden` is no place of the product's, so it is
      // appended.
      expect(tabsOf(answer, "bookings").at(-1)).toBe("Private lessons");
      expect(answer.places.at(-1)).toMatchObject({ key: "garden", label: "Garden" });
      expect(tabsOf(answer, "garden")).toEqual(["Garden plots"]);
    } finally {
      await rawSql.run("DELETE FROM core_extensions WHERE id = 'studio'");
    }
  });

  it("reads what screens.mine reads, whatever is installed", async () => {
    const admin = await account("admin");
    const counted = async (name: "places.mine" | "screens.mine") => {
      const m = meterDatabase();
      await invoke(name, {}, context(admin, { db: m.db }));
      return m.statements;
    };
    const many = await counted("places.mine");
    // The pipeline's own reads, plus the account's rights and the installed manifests: the same
    // two statements `screens.mine` reads, the menu being code.
    expect(many).toBe(await counted("screens.mine"));
    await rawSql.run("DELETE FROM core_extensions WHERE id NOT IN ('bookings')");
    try {
      expect(await counted("places.mine")).toBe(many);
    } finally {
      for (const id of PACKS.filter((id) => id !== "bookings")) await install(manifestOf(id));
    }
  });
});

describe("places.mine with no preset", () => {
  afterEach(() => setDeployedProduct({ [PRODUCT_VAR]: "fixture" }));

  it("opens a set-up list's own screen where a pack draws one, for whoever may open it (ADR 2073)", async () => {
    setDeployedProduct({ [PRODUCT_VAR]: "gym" });
    await install(manifestOf("levels"));
    try {
      const entry = async (user: ActingUser) =>
        (await placesOf(user)).settings
          .flatMap((group) => group.entries)
          .find((e) => e.ref === "levels.set");
      expect(await entry(await account("admin"))).toMatchObject({
        label: "Levels and skills",
        route: "/s/levels/setup",
        mayChange: true,
      });
      // Someone who may not set levels up has the plain list, or no entry: never a dead link.
      expect((await entry(await account("viewer")))?.route).not.toBe("/s/levels/setup");
    } finally {
      await rawSql.run("DELETE FROM core_extensions WHERE id = 'levels'");
      setDeployedProduct({ [PRODUCT_VAR]: "fixture" });
    }
  });

  it("builds the menu from the packs' suggestions, core's pages first and Settings last", async () => {
    setDeployedProduct({ [PRODUCT_VAR]: "salon" });
    const answer = await placesOf(await account("admin"));
    expect(answer.preset).toBeNull();
    const keys = answer.places.map((p) => p.key);
    expect(keys.slice(0, 3)).toEqual(["today", "inbox", "people"]);
    expect(keys.slice(-3)).toEqual(["payments", "reports", "settings"]);
    expect(keys).toEqual(expect.arrayContaining(["bookings", "jobs"]));
    // A suggested place is named by its key's words.
    expect(answer.places.find((p) => p.key === "bookings")?.label).toBe("Bookings");
    // Each list and screen with a place is in one place.
    const all = refs(answer);
    expect(new Set(all).size).toBe(all.length);
    expect(all).toEqual(expect.arrayContaining(["bookings/desk", "bookings.class", "jobs.job"]));
    // Today's page has the packs' parts with no product either.
    expect(todayParts(answer)).toEqual(TODAY);
  });
});

// ADR 1410: Today's page is built from what packs declare, and a product's menu decides first.
describe("Today's parts (buildPlaces)", () => {
  const screen = (
    ref: string,
    label: string,
    onToday: { lead: boolean; order: number } | null,
    passes = true,
  ): [string, Offer] => [
    ref,
    {
      part: { kind: "screen", ref, label, route: `/s/${ref}` },
      pack: ref.split("/")[0] as string,
      suggests: null,
      onToday,
      passes,
    },
  ];
  const offers = new Map<string, Offer>([
    ["today", corePageOffer("today", true)],
    ["tasks", corePageOffer("tasks", true)],
    screen("checks/today", "Today's checklists", { lead: false, order: 100 }),
    screen("jobs/visits", "Today's visits", { lead: true, order: 20 }),
    screen("bookings/today", "Today's classes", { lead: true, order: 10 }),
    screen("stock/low", "Low stock", { lead: false, order: 50 }),
    screen("pay/run", "Pay run", { lead: false, order: 10 }, false),
    screen("bookings/desk", "Front desk", null),
  ]);
  const partsOf = (menu: Menu | null, with_ = offers) =>
    buildPlaces({ menu, role: "admin", packRole: false, offers: with_ })
      .flatMap((p) => p.tabs)
      .find((t) => t.parts.some((p) => p.ref === "today"));
  const place = (holds: Menu["places"][number]["holds"]): Menu["places"][number] => ({
    key: "today",
    label: "Today",
    icon: "sun",
    holds,
  });

  it("adds the screens packs suggest, the leading ones first, each half in the packs' order", () => {
    const tab = partsOf(null);
    expect(tab?.parts.map((p) => p.ref)).toEqual([
      "today",
      "bookings/today",
      "jobs/visits",
      "stock/low",
      "checks/today",
    ]);
    // The tab is still Today's page, found in search by its parts' names.
    expect(tab).toMatchObject({ key: "today", label: "Today" });
    expect(tab?.keywords).toEqual([
      "Today's classes",
      "Today's visits",
      "Low stock",
      "Today's checklists",
    ]);
  });

  it("keeps a product's own parts first and adds the rest after them", () => {
    const menu: Menu = {
      places: [place([{ label: "Today", parts: [{ core: "today" }, { screen: "checks/today" }] }])],
      menus: { admin: ["today"] },
    };
    expect(partsOf(menu)?.parts.map((p) => p.ref)).toEqual([
      "today",
      "checks/today",
      "bookings/today",
      "jobs/visits",
      "stock/low",
    ]);
  });

  it("leaves out a screen the product puts elsewhere or leaves to search", () => {
    const menu: Menu = {
      places: [
        place([{ core: "today" }, { screen: "stock/low" }]),
        { key: "work", label: "Work", icon: "wrench", holds: [{ screen: "jobs/visits" }] },
      ],
      menus: { admin: ["today", "work"] },
      leaves: ["bookings/today"],
    };
    expect(partsOf(menu)?.parts.map((p) => p.ref)).toEqual(["today", "checks/today"]);
  });

  it("adds nothing for a person without Today's page", () => {
    const without = new Map(offers);
    without.set("today", corePageOffer("today", false));
    expect(partsOf(null, without)).toBeUndefined();
    const places = buildPlaces({ menu: null, role: "admin", packRole: false, offers: without });
    expect(places.flatMap((p) => p.tabs.flatMap((t) => t.parts.map((x) => x.ref)))).toEqual([
      "tasks",
    ]);
  });
});

describe("places.mine with a product that leaves out one of the host's pages (ADR 1440)", () => {
  afterEach(() => setDeployedProduct({ [PRODUCT_VAR]: "fixture" }));

  it("gives the gym no Suggested contacts, in People or by suggestion, and names its route", async () => {
    setDeployedProduct({ [PRODUCT_VAR]: "gym" });
    const answer = await placesOf(await account("admin"));
    expect(answer.preset).toBe("gym");
    expect(refs(answer)).not.toContain("suggestedContacts");
    expect(tabsOf(answer, "people")).toEqual(["Duplicates", "Recent activity"]);
    expect(answer.leftOut).toEqual(["/suggested-contacts"]);
  });

  it("gives a product that leaves nothing out the page, and no routes", async () => {
    const answer = await placesOf(await account("admin"));
    expect(refs(answer)).toContain("suggestedContacts");
    expect(answer.leftOut).toEqual([]);
  });
});

describe("Settings → Platform from the product (ADR 1430)", () => {
  it("gives an admin every Platform page, in the catalogue's order, when the product names none", async () => {
    const answer = await placesOf(await account("admin"));
    expect(answer.platform.map((p) => p.id)).toEqual(PLATFORM_PAGE_IDS);
    expect(answer.platform).toHaveLength(13);
    expect(answer.platform[0]).toEqual({
      id: "installedFeatures",
      label: "Installed features",
      description: PLATFORM_PAGES.installedFeatures.description,
      icon: "puzzle",
      route: "/settings/extensions",
    });
    expect(answer.leftOut).toEqual([]);
  });

  it("gives anyone but an admin none: a member, a viewer, a pack role and an assistant", async () => {
    for (const user of [
      await account("member"),
      await account("viewer"),
      await account("viewer", "bookings.staffmember"),
      await account("admin", "bookings.staffmember"),
    ]) {
      expect((await placesOf(user)).platform).toEqual([]);
    }
    const assistant = await placesOf(await account("admin"), { actor: "assistant" });
    expect(assistant.platform).toEqual([]);
  });

  it("shows the pages a menu names, in its order, and says which addresses it leaves out", () => {
    const menu = { platform: ["status", "installedFeatures", "trash"] as const };
    expect(buildPlatform(menu, true).map((p) => p.label)).toEqual([
      "System status",
      "Installed features",
      "Trash",
    ]);
    expect(buildPlatform(menu, false)).toEqual([]);
    const left = platformLeftOut(menu);
    expect(left).toHaveLength(10);
    expect(left).toContain("/settings/ai");
    expect(left).not.toContain("/status");
  });

  it("shows no Platform section for an empty list, and every page with no product", () => {
    expect(buildPlatform({ platform: [] }, true)).toEqual([]);
    expect(platformLeftOut({ platform: [] })).toHaveLength(13);
    expect(buildPlatform(null, true)).toHaveLength(13);
    expect(platformLeftOut(null)).toEqual([]);
  });
});

describe("who reaches places.mine", () => {
  it("every pack role, as it reaches screens.mine", async () => {
    const coach = await account("viewer", "bookings.staffmember");
    const role = await loadPackRole(db.query, coach.id);
    if (!role) throw new Error("no role");
    const op = coreRegistry.get("places.mine");
    if (!op) throw new Error("no places.mine");
    expect(packRoleReaches(role, op)).toBe(true);
  });

  it("answers anyone but a person with no places", async () => {
    const answer = await placesOf(await account("admin"), { actor: "assistant" });
    expect(answer.places).toEqual([]);
  });
});

describe("the caller's places grouped into slices (stage 86 Part B, buildSlices)", () => {
  const gym = PRODUCTS.gym as Product;
  const crm = PRODUCTS.crm as Product;
  /** A place the caller has, holding one part. */
  const place = (
    key: string,
    ref: string,
    kind: "screen" | "list" | "core" = "screen",
  ): MyPlace => ({
    key,
    label: gym.menu.places.find((p) => p.key === key)?.label ?? key,
    icon: null,
    group: null,
    tabs: [
      { key: ref, label: ref, parts: [{ kind, ref, label: ref, route: `/${ref}` }], keywords: [] },
    ],
  });

  it("groups the gym's places as its slices, in the role's order, and drops a slice the caller has nothing in", () => {
    const places = [
      place("today", "today", "core"),
      place("timetable", "bookings/timetable"),
      place("equipment", "equipment.item", "list"),
      place("programs", "programs/bank"),
      place("members", "memberships/queue"),
      place("inbox", "inbox", "core"),
      place("team", "rostering/roster"),
      place("people", "activity", "core"),
      place("settings", "settings", "core"),
    ];
    const answer = buildSlices(gym.menu, places, [
      { place: "classes", label: "Classes", entries: [] },
      { place: "team", label: "Team", entries: [] },
    ]);
    expect(answer.landing).toBe("today");
    expect(answer.slices.map((s) => [s.key, s.places])).toEqual([
      ["classes", ["timetable", "equipment"]],
      ["programs", ["programs"]],
      ["members", ["members", "inbox"]],
      ["team", ["team"]],
    ]);
    expect(answer.across).toEqual(["people", "settings"]);
    expect(answer.slices[0]).toMatchObject({
      label: "Classes",
      settingsRoute: "/settings/business/classes",
      settingsLabel: "Class settings",
      packs: ["bookings", "equipment"],
    });
    // A slice with no settings group the caller may read has no settings link.
    expect(answer.slices[1]?.settingsRoute).toBeNull();
    expect(answer.slices[3]?.settingsLabel).toBe("Team settings");
  });

  it("makes a place an addition brought a slice of its own, after the product's (ADR 1002)", () => {
    const answer = buildSlices(
      gym.menu,
      [
        place("today", "today", "core"),
        place("timetable", "bookings/timetable"),
        place("sales", "deals.deal", "list"),
      ],
      [],
    );
    expect(answer.slices.map((s) => [s.key, s.label, s.places])).toEqual([
      ["classes", "Classes", ["timetable"]],
      ["sales", "sales", ["sales"]],
    ]);
  });

  it("gives a product without slices none: its places are the menu", () => {
    expect(buildSlices(crm.menu, [place("today", "today", "core")], [])).toEqual({
      landing: null,
      slices: [],
      across: [],
    });
    expect(buildSlices(null, [place("today", "today", "core")], [])).toEqual({
      landing: null,
      slices: [],
      across: [],
    });
  });

  it("files Settings → Your business by slice: a place's settings go to its slice, labelled by it", () => {
    const offer = (ref: string, suggests: string | null): SettingsOffer => ({
      entry: { kind: "core", ref, label: ref, route: `/settings/${ref}`, mayChange: true },
      pack: "core",
      suggests,
    });
    const groups = buildSettings(gym.menu, [
      offer("inbox", "inbox"),
      offer("checklists", "team"),
      offer("orders", "payments"),
      offer("general", null),
    ]);
    expect(groups.map((g) => [g.place, g.label, g.entries.map((e) => e.ref)])).toEqual([
      ["settings", "General", ["general"]],
      ["members", "Members", ["inbox"]],
      ["team", "Team", ["checklists"]],
      ["payments", "Payments", ["orders"]],
    ]);
  });

  it("files a set-up screen under the settings the product names, before the lists beside it", () => {
    // ADR 2123: a screen a business sets something up on is a page of its settings, in no menu.
    const entry = (kind: "list" | "screen", ref: string): SettingsOffer => ({
      entry: { kind, ref, label: ref, route: `/x/${ref}`, mayChange: true },
      pack: "bookings",
      suggests: null,
    });
    const menu = {
      ...gym.menu,
      settings: {
        ...gym.menu.settings,
        classes: { lists: ["bookings.room"], screens: ["bookings/oneToOneSetup"] },
      },
    };
    const groups = buildSettings(menu, [
      entry("list", "bookings.room"),
      entry("screen", "bookings/oneToOneSetup"),
    ]);
    expect(groups.map((g) => [g.place, g.entries.map((e) => [e.kind, e.ref])])).toEqual([
      [
        "classes",
        [
          ["screen", "bookings/oneToOneSetup"],
          ["list", "bookings.room"],
        ],
      ],
    ]);
  });
});

// Stage 79 step 5 (ADR 1000) and stage 86 step 1 (ADR 1080): `places.mine`, the caller's menu,
// with the first client's twelve packs installed and the gym product. An admin, a member, a coach
// and a door account each get their slices and places; settings are by slice; an uninstalled
// pack's tabs are absent and a slice left empty is dropped; an organisation's own extension's list
// lands where it suggests, or in a new slice; and the read is two statements whatever is
// installed.
import { env } from "cloudflare:workers";
import { createCrmDb } from "@composable-os/db";
import { gym } from "@composable-os/products";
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
import type { MyPlaces } from "../src/operations/places.ts";
import { context, createUser, db } from "./helpers.ts";
import { releasePackExtensions } from "./release-packs.ts";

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

/** The first client's packs (ADR 1000's context). */
const TWELVE = [
  "ticketing",
  "content",
  "programs",
  "courses",
  "bookings",
  "memberships",
  "shop",
  "forms",
  "rostering",
  "dailychecks",
  "equipment",
  "knowledge",
];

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
  await env.DB.prepare("DELETE FROM core_extensions WHERE id = ?").bind(manifest.id).run();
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
    await env.DB.prepare("UPDATE core_user SET pack_role = ? WHERE id = ?")
      .bind(packRole, user.id)
      .run();
  }
  return user;
}

const placesOf = (user: ActingUser, over = {}) =>
  invoke("places.mine", {}, context(user, over)) as Promise<MyPlaces>;
const labels = (answer: MyPlaces) => answer.places.map((p) => p.label);
const tabsOf = (answer: MyPlaces, key: string) =>
  answer.places.find((p) => p.key === key)?.tabs.map((t) => t.label) ?? [];
const refs = (answer: MyPlaces) =>
  answer.places.flatMap((p) => p.tabs.flatMap((t) => t.parts.map((part) => part.ref)));
/** Each slice's name with its places' names. */
const sliceMenu = (answer: MyPlaces) =>
  answer.slices.map((s) => [s.label, s.places.map((p) => p.label)]);

let owner: ActingUser;

beforeAll(async () => {
  setBuiltScreens(BUILT);
  owner = await createUser("admin");
  await env.DB.prepare("DELETE FROM core_extensions").run();
  for (const id of TWELVE) await install(manifestOf(id));
  setDeployedProduct({ [PRODUCT_VAR]: "gym" });
});
afterAll(() => {
  setBuiltScreens(null);
  setDeployedProduct(null);
});

describe("places.mine with the gym product and the first client's twelve packs", () => {
  it("gives an admin Today, the seven slices and four places across, each entry once", async () => {
    const answer = await placesOf(await account("admin"));
    expect(answer.preset).toBe("gym");
    expect(answer.role).toBe("admin");
    // Stage 86 Part B: Today lands; the slices across the top; People, Payments, Reports and
    // Settings across every slice.
    expect(answer.landing?.label).toBe("Today");
    expect(answer.landing?.tabs.map((t) => t.label)).toEqual([
      "Today",
      "Tasks",
      "Waiting for you",
      "Sign at the desk",
      "To read",
    ]);
    expect(sliceMenu(answer)).toEqual([
      ["Gym", ["Classes", "Members", "Programs", "Inbox"]],
      ["Events", ["Events"]],
      ["Shop", ["Orders", "Catalogue", "Stock"]],
      ["Online", ["Courses"]],
      ["Memberships", ["Plans and passes"]],
      ["Team", ["Roster", "Time off", "Pay", "Procedures"]],
      ["Website", ["Posts", "Help pages", "Forms", "Answers"]],
    ]);
    expect(answer.across.map((p) => p.label)).toEqual([
      "People",
      "Payments",
      "Reports",
      "Settings",
    ]);
    // The flat places, for callers that read them: Today, the slices' places, then across.
    expect(labels(answer)).toEqual([
      "Today",
      ...answer.slices.flatMap((s) => s.places.map((p) => p.label)),
      "People",
      "Payments",
      "Reports",
      "Settings",
    ]);
    const shop = answer.slices.find((s) => s.key === "shop");
    expect(shop).toMatchObject({
      label: "Shop",
      icon: "shopping-bag",
      home: { route: "/home/shop", numbers: [], queue: "shop.shipment", screen: null },
      settingsRoute: "/settings/business/shop",
    });
    expect(answer.slices.find((s) => s.key === "gym")?.home.queue).toBe("equipment.fault");
    expect(tabsOf(answer, "classes")).toEqual([
      "Timetable",
      "Today",
      "Book someone in",
      "Appointments",
    ]);
    expect(tabsOf(answer, "people")).toEqual(["To review", "Recent activity", "Suppliers"]);
    // Today's own tab shows today's checklists in it (step 8).
    expect(answer.landing?.tabs[0]?.parts.map((p) => p.ref)).toEqual([
      "today",
      "dailychecks/today",
    ]);
    // Routes are today's: links and bookmarks keep working.
    expect(shop?.places.map((p) => p.tabs[0]?.parts[0]?.route)).toEqual([
      // Orders is the Shop's own queue of orders to send (stage 86 step 2).
      "/s/shop/orders",
      "/x/shop.item",
      "/x/shop.variant?view=vw_x_shop_stock",
    ]);
    // Search finds a tab by the name it had before (U16).
    expect(answer.places.find((p) => p.key === "classes")?.tabs[1]).toMatchObject({
      label: "Today",
      keywords: ["Today's classes"],
    });
    // Nothing twice (U2); no Assistant, Automations, Trash or System status (U14); no log as a
    // tab (U31).
    const all = refs(answer);
    expect(new Set(all).size).toBe(all.length);
    for (const hidden of [
      "assistant",
      "automations",
      "trash",
      "status",
      "bookings.booking",
      "ticketing.ticket",
      "memberships.membership",
      "courses.enrolment",
      "programs.assignment",
    ]) {
      expect(all).not.toContain(hidden);
    }
    // The product's words and terms come with the menu (Part H).
    expect(answer.glossary.person).toEqual({ one: "member", other: "members" });
    expect(answer.glossary.class).toEqual({ one: "class", other: "classes" });
    expect(answer.messages["slice.shop"]).toBe("Shop");
    // Each object's slice, for opening a record in its slice (Part E).
    expect(answer.objectSlices).toMatchObject({
      "shop.shipment": "shop",
      "ticketing.ticket": "events",
      "equipment.fault": "gym",
      "bookings.booking": "gym",
      "courses.enrolment": "online",
      "rostering.shift": "team",
    });
  });

  it("puts Settings → Your business by slice: General first, set-up lists in their slice", async () => {
    const answer = await placesOf(await account("admin"));
    expect(answer.settings[0]).toMatchObject({ place: "settings", label: "General" });
    expect(answer.settings[0]?.entries.map((e) => e.ref)).toEqual(["general", "routineEmail"]);
    expect(answer.settings.map((s) => s.place)).toEqual([
      "settings",
      "gym",
      "events",
      "shop",
      "online",
      "memberships",
      "team",
      "website",
      "people",
      "payments",
    ]);
    const gymSettings = answer.settings.find((s) => s.place === "gym");
    expect(gymSettings?.label).toBe("Gym");
    expect(gymSettings?.entries.map((e) => e.ref).sort()).toEqual(
      [
        "bookings",
        "inbox",
        "bookings.classtype",
        "bookings.room",
        "bookings.coach",
        "bookings.closure",
        "bookings.service",
        "bookings.series",
        "equipment.item",
      ].sort(),
    );
    expect(gymSettings?.entries[0]?.ref).toBe("bookings");
    expect(gymSettings?.entries.every((e) => e.mayChange)).toBe(true);
    // Bookings' own settings are edited on Your business → Gym (step 11).
    expect(gymSettings?.entries.find((e) => e.ref === "bookings")?.route).toBe(
      "/settings/business/gym#bookings",
    );
    // Team's set-up screens sit in Team settings (Part J).
    const team = answer.settings.find((s) => s.place === "team");
    expect(team?.entries.filter((e) => e.kind === "screen").map((e) => e.ref)).toEqual([
      "rostering/checklists",
      "rostering/patterns",
      "rostering/qualifications",
    ]);
    expect(team?.entries.filter((e) => e.kind === "core").map((e) => e.ref)).toEqual([
      "checklists",
    ]);
    // A log leaves Settings (Online's progress); core's rules about people sit under People.
    expect(answer.settings.flatMap((s) => s.entries.map((e) => e.ref))).not.toContain(
      "courses.progress",
    );
    expect(answer.settings.find((s) => s.place === "people")?.entries.map((e) => e.ref)).toEqual([
      "agreements",
      "duplicates",
      "notes",
    ]);
    expect(answer.settings.find((s) => s.place === "payments")?.entries.map((e) => e.ref)).toEqual([
      "orders",
    ]);
    expect(answer.slices.map((s) => s.settingsRoute)).toEqual(
      answer.slices.map((s) => `/settings/business/${s.key}`),
    );
  });

  it("gives a member the owner's slices cut down to what a member may open", async () => {
    const answer = await placesOf(await account("member"));
    expect(answer.role).toBe("member");
    expect(answer.slices.map((s) => s.key)).toEqual([
      "gym",
      "events",
      "shop",
      "online",
      "memberships",
      "team",
      "website",
    ]);
    // Pay is a restricted permission: not a member's.
    expect(labels(answer)).not.toContain("Pay");
    // A member reads Settings but changes no pack's settings.
    const gymSettings = answer.settings.find((s) => s.place === "gym");
    expect(gymSettings?.entries.find((e) => e.ref === "bookings")?.mayChange).toBe(false);
    // A member still reaches the business's own rules from Settings, to read: agreements, kinds
    // of note, checklists; not the inbox's categories or routine email, which they may not open.
    const refs = answer.settings.flatMap((p) =>
      p.entries.map((e) => [p.place, e.ref, e.mayChange]),
    );
    expect(refs).toContainEqual(["people", "agreements", false]);
    expect(refs).toContainEqual(["people", "notes", false]);
    expect(refs).toContainEqual(["team", "checklists", false]);
    expect(refs.map(([, ref]) => ref)).not.toContain("inbox");
    expect(refs.map(([, ref]) => ref)).not.toContain("routineEmail");
  });

  it("gives a viewer, with nothing to change in Settings, no Settings entry (step 11, U15)", async () => {
    const answer = await placesOf(await account("viewer"));
    expect(answer.role).toBe("viewer");
    expect(answer.settings.some((p) => p.entries.some((e) => e.mayChange))).toBe(false);
    expect(labels(answer)).not.toContain("Settings");
    expect(answer.across.map((p) => p.label)).not.toContain("Settings");
    // A member, who may set up the business's lists, keeps it.
    expect(labels(await placesOf(await account("member")))).toContain("Settings");
  });

  it("gives a coach one slice, Gym, and nothing across: no links (stage 86 Part C)", async () => {
    const answer = await placesOf(await account("viewer", "bookings.coach"));
    expect(answer.role).toBe("coach");
    expect(answer.landing?.label).toBe("Today");
    // Step 12: the coach's places, and nothing that would refuse them (U3). Programs holds the
    // bank and the builder (ADR 1001), no record list.
    expect(sliceMenu(answer)).toEqual([["Gym", ["Classes", "Members", "Programs", "My shifts"]]]);
    expect(answer.across).toEqual([]);
    expect(labels(answer)).toEqual(["Today", "Classes", "Members", "Programs", "My shifts"]);
    expect(tabsOf(answer, "programs")).toEqual(["Exercise bank", "Program builder"]);
    // The desk's day view is the whole timetable and booking someone in; a small shell has no
    // record lists (ADR 0660), so no home queue either.
    expect(tabsOf(answer, "classes")).toEqual(["Timetable", "Today", "Book someone in"]);
    expect(answer.slices[0]?.home.queue).toBeNull();
    // Members: anyone by name with the basics (`person.find`).
    expect(tabsOf(answer, "members")).toEqual(["Everyone"]);
    // Procedures to read are on Today (Part J).
    expect(answer.landing?.tabs.map((t) => t.label)).toContain("To read");
    expect(answer.settings).toEqual([]);
    expect(answer.slices[0]?.settingsRoute).toBeNull();
  });

  it("gives a door account, which the product gives no menu, only what it passes", async () => {
    const answer = await placesOf(await account("viewer", "ticketing.door"));
    expect(answer.role).toBe("door");
    // Every staff account reads the procedures it must (Knowledge's To read, ADR 0706), on Today.
    // A small shell has no record lists (ADR 0660, stage 79 step 12): every slice is dropped.
    expect(labels(answer)).toEqual(["Today"]);
    expect(answer.landing?.tabs.map((t) => t.label)).toContain("To read");
    expect(answer.slices).toEqual([]);
    expect(answer.settings).toEqual([]);
  });

  it("drops an uninstalled pack's tabs, a place left with none, and a slice left with none", async () => {
    await env.DB.prepare("DELETE FROM core_extensions WHERE id IN ('shop', 'equipment')").run();
    try {
      const answer = await placesOf(await account("admin"));
      expect(answer.slices.map((s) => s.key)).not.toContain("shop");
      expect(answer.slices.find((s) => s.key === "gym")?.home.queue).toBeNull();
      expect(
        refs(answer).filter((r) => r.startsWith("shop.") || r.startsWith("equipment.")),
      ).toEqual([]);
    } finally {
      await install(manifestOf("shop"));
      await install(manifestOf("equipment"));
    }
  });

  it("places an addition where it suggests: the gym with Offers has Discounts in Payments (stage 81 step 3)", async () => {
    await install(manifestOf("offers"));
    try {
      const answer = await placesOf(await account("admin"));
      // The gym's slices are the gym's, in its order: the addition adds and moves nothing.
      expect(answer.slices.map((s) => s.key)).toEqual(gym.menu.slices.map((s) => s.key));
      expect(answer.places.map((p) => p.key)).not.toContain("offers");
      expect(tabsOf(answer, "payments")).toContain("Discounts");
      expect(tabsOf(answer, "payments").slice(0, 2)).toEqual(["Orders", "Recurring payments"]);
      expect(answer.objectSlices["offers.discount"]).toBe("across");
    } finally {
      await env.DB.prepare("DELETE FROM core_extensions WHERE id = 'offers'").run();
    }
  });

  it("puts an organisation's own extension's list where it suggests, or in a new slice after the product's", async () => {
    await install(OWN, "runtime");
    try {
      const answer = await placesOf(await account("admin"));
      // `bookings` is the gym's Classes; `garden` is no place or slice of the product's, so it is
      // a new slice after the product's.
      expect(tabsOf(answer, "classes").at(-1)).toBe("Private lessons");
      expect(answer.places.at(-1)).toMatchObject({ key: "garden", label: "Garden" });
      expect(answer.slices.at(-1)).toMatchObject({ key: "garden", label: "Garden" });
      expect(answer.slices.slice(0, 7).map((s) => s.key)).toEqual(
        gym.menu.slices.map((s) => s.key),
      );
      expect(tabsOf(answer, "garden")).toEqual(["Garden plots"]);
      expect(answer.objectSlices).toMatchObject({ "studio.lesson": "gym" });
    } finally {
      await env.DB.prepare("DELETE FROM core_extensions WHERE id = 'studio'").run();
    }
  });

  it("reads what screens.mine reads, whatever is installed", async () => {
    const admin = await account("admin");
    const counted = async (name: "places.mine" | "screens.mine") => {
      const m = metered();
      await invoke(name, {}, context(admin, { db: m.db }));
      return m.statements;
    };
    const many = await counted("places.mine");
    // The pipeline's own reads, plus the account's rights and the installed manifests: the same
    // two statements `screens.mine` reads, the preset being code.
    expect(many).toBe(await counted("screens.mine"));
    await env.DB.prepare("DELETE FROM core_extensions WHERE id NOT IN ('bookings')").run();
    try {
      expect(await counted("places.mine")).toBe(many);
    } finally {
      for (const id of TWELVE.filter((id) => id !== "bookings")) await install(manifestOf(id));
    }
  });
});

describe("places.mine with no product", () => {
  afterEach(() => setDeployedProduct({ [PRODUCT_VAR]: "gym" }));

  it("builds the menu from the packs' suggestions, core's pages first and Settings last", async () => {
    setDeployedProduct({ [PRODUCT_VAR]: "salon" });
    const answer = await placesOf(await account("admin"));
    expect(answer.preset).toBeNull();
    const keys = answer.places.map((p) => p.key);
    expect(keys.slice(0, 3)).toEqual(["today", "inbox", "people"]);
    expect(keys.slice(-3)).toEqual(["payments", "reports", "settings"]);
    // Today lands; People, Organisations, Payments, Reports and Settings are across; every other
    // place is a slice of its own.
    expect(answer.landing?.key).toBe("today");
    expect(answer.across.map((p) => p.key)).toEqual([
      "people",
      "organisations",
      "payments",
      "reports",
      "settings",
    ]);
    expect(answer.slices.map((s) => s.key)).toEqual(
      expect.arrayContaining(["inbox", "bookings", "shop"]),
    );
    expect(keys).toEqual(expect.arrayContaining(["bookings", "team", "website", "shop"]));
    // A suggested place is named by its key's words.
    expect(answer.places.find((p) => p.key === "bookings")?.label).toBe("Bookings");
    // Each list and screen with a place is in one place.
    const all = refs(answer);
    expect(new Set(all).size).toBe(all.length);
    expect(all).toEqual(expect.arrayContaining(["bookings/desk", "bookings.class", "shop.item"]));
  });
});

describe("who reaches places.mine", () => {
  it("every pack role, as it reaches screens.mine", async () => {
    const coach = await account("viewer", "bookings.coach");
    const role = await loadPackRole(db.query, coach.id);
    if (!role) throw new Error("no role");
    const op = coreRegistry.get("places.mine");
    if (!op) throw new Error("no places.mine");
    expect(packRoleReaches(role, op)).toBe(true);
  });

  it("answers anyone but a person with no places", async () => {
    const answer = await placesOf(await account("admin"), { actor: "assistant" });
    expect(answer.places).toEqual([]);
    expect(answer.slices).toEqual([]);
  });
});

/** A database whose every statement is counted. */
function metered() {
  let statements = 0;
  const binding = new Proxy(env.DB, {
    get(target, prop) {
      if (prop === "prepare") {
        return (query: string) => {
          statements += 1;
          return target.prepare(query);
        };
      }
      const value = Reflect.get(target, prop);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
  return {
    db: createCrmDb(binding),
    get statements() {
      return statements;
    },
  };
}

// Stage 79 step 5 (ADR 1000): `places.mine`, the caller's menu, with the first client's twelve
// packs installed and the gym preset. An admin, a member, a coach and a door account each get
// their places; an uninstalled pack's tabs are absent; an organisation's own extension's list
// lands where it suggests; and the read is two statements whatever is installed.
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
  splitRoute,
  tabTitle,
  whereIs,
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

describe("places.mine with the gym preset and the first client's twelve packs", () => {
  it("gives an admin the owner's 14 places in order, each entry once, and no machinery", async () => {
    const answer = await placesOf(await account("admin"));
    expect(answer.preset).toBe("gym");
    expect(answer.role).toBe("admin");
    expect(labels(answer)).toEqual([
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
    expect(tabsOf(answer, "today")).toEqual([
      "Today",
      "Tasks",
      "Waiting for you",
      "Sign at the desk",
    ]);
    expect(tabsOf(answer, "members")).toEqual([
      "Everyone",
      "Memberships",
      "Passes",
      "To review",
      "Recent activity",
    ]);
    expect(tabsOf(answer, "shop")).toEqual(["To send", "Items", "Stock", "Suppliers"]);
    // Today's own tab shows today's checklists in it (step 8).
    expect(answer.places[0]?.tabs[0]?.parts.map((p) => p.ref)).toEqual([
      "today",
      "dailychecks/today",
    ]);
    // Routes are today's: links and bookmarks keep working.
    const shop = answer.places.find((p) => p.key === "shop");
    expect(shop?.tabs.map((t) => t.parts[0]?.route)).toEqual([
      "/x/shop.shipment?view=vw_x_shop_toPack",
      "/x/shop.item",
      "/x/shop.variant?view=vw_x_shop_stock",
      "/organisations",
    ]);
    // Search finds a tab by the name it had before (U16).
    expect(answer.places.find((p) => p.key === "classes")?.tabs[0]).toMatchObject({
      label: "Timetable",
      keywords: ["Classes"],
    });
    // Nothing twice (U2); no Assistant, Automations, Trash or System status (U14).
    const all = refs(answer);
    expect(new Set(all).size).toBe(all.length);
    for (const machinery of ["assistant", "automations", "trash", "status"]) {
      expect(all).not.toContain(machinery);
    }
    // Settings → Your business, by place: Bookings' settings and set-up lists under Classes.
    const classes = answer.settings.find((s) => s.place === "classes");
    expect(classes?.label).toBe("Classes");
    expect(classes?.entries.map((e) => e.ref)).toEqual([
      "bookings",
      "bookings.classtype",
      "bookings.closure",
      "bookings.coach",
      "bookings.room",
      "bookings.service",
    ]);
    expect(classes?.entries.every((e) => e.mayChange)).toBe(true);
    // Bookings' own settings (the booking window) are edited on Your business → Classes, never
    // under the list of what is installed (step 11).
    expect(classes?.entries.find((e) => e.ref === "bookings")?.route).toBe(
      "/settings/business/classes#bookings",
    );
    expect(answer.settings.find((s) => s.place === "members")?.entries.map((e) => e.ref)).toEqual([
      "memberships",
      "agreements",
      "duplicates",
      "notes",
      "memberships.plan",
      "memberships.passtype",
    ]);
    // Core's own set-up pages are the business's rules, under the place each is about: the
    // business as a whole first (General), checklists under Team, orders under Payments, the
    // inbox's categories under Inbox (ADR 1000 decision 7). None is machinery.
    expect(answer.settings[0]).toMatchObject({ place: "settings", label: "General" });
    expect(answer.settings[0]?.entries.map((e) => e.ref)).toEqual(["general", "routineEmail"]);
    const core = (place: string) =>
      answer.settings
        .find((s) => s.place === place)
        ?.entries.filter((e) => e.kind === "core")
        .map((e) => e.ref);
    expect(core("team")).toEqual(["checklists"]);
    expect(core("payments")).toEqual(["orders"]);
    expect(core("inbox")).toEqual(["inbox"]);
    // Every card says what it governs, in the business's words (S2): never empty, never filler
    // such as "Set up and change.", and never two cards with one line.
    const cards = answer.settings.flatMap((s) =>
      s.entries.filter((e) => e.kind !== "packSettings"),
    );
    expect(cards.length).toBeGreaterThanOrEqual(13);
    for (const card of cards) {
      expect([card.ref, card.description.trim().length > 20]).toEqual([card.ref, true]);
      expect([card.ref, /set up and change|see how it is set up/i.test(card.description)]).toEqual([
        card.ref,
        false,
      ]);
    }
    expect(new Set(cards.map((c) => c.description)).size).toBe(cards.length);
  });

  it("titles every tab's page with the tab's own words, for every role (never the object's)", async () => {
    // A page opened from a tab is titled with that tab's words (the admin's PageLayout reads
    // `tabTitle`), so each tab's route must find that tab again, not a sibling over the same list
    // (Stock and the variants, To send and the shipments). A place of one tab is titled as its
    // menu item.
    const callers = [
      await account("admin"),
      await account("member"),
      await account("viewer"),
      await account("viewer", "bookings.coach"),
    ];
    for (const caller of callers) {
      const answer = await placesOf(caller);
      for (const place of answer.places) {
        for (const tab of place.tabs) {
          const route = splitRoute(tab.parts[0]?.route ?? "/");
          const where = whereIs(answer.places, route.path, route.view);
          const want = place.tabs.length > 1 ? tab.label : place.label;
          const name = `${place.label} > ${tab.label}`;
          expect({ name, title: tabTitle(where) }).toEqual({ name, title: want });
        }
      }
    }
    // The words the reviews found wrong are now the pages' titles.
    const admin = await placesOf(await account("admin"));
    const titleOf = (route: string) => {
      const { path, view } = splitRoute(route);
      return tabTitle(whereIs(admin.places, path, view));
    };
    expect(titleOf("/x/bookings.class")).toBe("Timetable");
    expect(titleOf("/x/shop.shipment?view=vw_x_shop_toPack")).toBe("To send");
    expect(titleOf("/x/shop.variant?view=vw_x_shop_stock")).toBe("Stock");
    expect(titleOf("/x/courses.enrolment")).toBe("Students");
    expect(titleOf("/x/forms.submission")).toBe("Answers");
    expect(titleOf("/subscriptions")).toBe("Recurring payments");
    expect(titleOf("/approvals")).toBe("Waiting for you");
    // A record under a list keeps its own name.
    expect(titleOf("/x/bookings.class/rec_1")).toBeNull();
  });

  it("gives a member the owner's places cut down to what a member may open", async () => {
    const answer = await placesOf(await account("member"));
    expect(answer.role).toBe("member");
    expect(labels(answer)).toEqual([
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
    // Pay is a restricted permission: not a member's.
    expect(tabsOf(answer, "team")).not.toContain("Pay");
    // A member reads Settings but changes no pack's settings.
    const classes = answer.settings.find((s) => s.place === "classes");
    expect(classes?.entries.find((e) => e.ref === "bookings")?.mayChange).toBe(false);
    // A member still reaches the business's own rules from Settings, to read: agreements, kinds
    // of note, checklists; not the inbox's categories or routine email, which they may not open.
    const refs = answer.settings.flatMap((p) =>
      p.entries.map((e) => [p.place, e.ref, e.mayChange]),
    );
    expect(refs).toContainEqual(["members", "agreements", false]);
    expect(refs).toContainEqual(["members", "notes", false]);
    expect(refs).toContainEqual(["team", "checklists", false]);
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

  it("gives a coach the preset's coach menu, cut down to what the coach may open", async () => {
    const answer = await placesOf(await account("viewer", "bookings.coach"));
    expect(answer.role).toBe("coach");
    // Step 12: the coach's places, and nothing that would refuse them (U3): the preset's coach
    // menu whole. Programs holds the bank and the builder (ADR 1001), no record list.
    expect(labels(answer)).toEqual([
      "Today",
      "Classes",
      "Members",
      "Programs",
      "My shifts",
      "To read",
    ]);
    expect(tabsOf(answer, "programs")).toEqual(["Exercise bank", "Program builder"]);
    // The desk's day view is the whole timetable and booking someone in; a small shell has no
    // record lists (ADR 0660).
    expect(tabsOf(answer, "classes")).toEqual(["Class list", "Book someone in"]);
    // Members: anyone by name with the basics (`person.find`).
    expect(tabsOf(answer, "members")).toEqual(["Everyone"]);
    expect(answer.settings).toEqual([]);
  });

  it("gives a door account, which the preset gives no menu, the places holding what it passes", async () => {
    const answer = await placesOf(await account("viewer", "ticketing.door"));
    expect(answer.role).toBe("door");
    // Every staff account reads the procedures it must (Knowledge's To read, ADR 0706).
    // A small shell has no record lists (ADR 0660, stage 79 step 12): the door's work is its
    // scanner.
    expect(labels(answer)).toEqual(["Today", "To read"]);
    expect(answer.settings).toEqual([]);
  });

  it("drops an uninstalled pack's tabs, and a place left with none", async () => {
    await env.DB.prepare("DELETE FROM core_extensions WHERE id IN ('shop', 'equipment')").run();
    try {
      const answer = await placesOf(await account("admin"));
      expect(labels(answer)).not.toContain("Equipment");
      // Shop keeps its one core tab, the suppliers.
      expect(tabsOf(answer, "shop")).toEqual(["Suppliers"]);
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
      // The gym's places are the gym's, in its order: the addition adds and moves nothing.
      const owner = gym.menu.menus.admin.map(
        (key) => gym.menu.places.find((p) => p.key === key)?.label,
      );
      expect(labels(answer)).toEqual(owner);
      expect(answer.places.map((p) => p.key)).not.toContain("offers");
      expect(tabsOf(answer, "payments")).toContain("Discounts");
      expect(tabsOf(answer, "payments").slice(0, 2)).toEqual(["Orders", "Recurring payments"]);
    } finally {
      await env.DB.prepare("DELETE FROM core_extensions WHERE id = 'offers'").run();
    }
  });

  it("puts an organisation's own extension's list where it suggests", async () => {
    await install(OWN, "runtime");
    try {
      const answer = await placesOf(await account("admin"));
      // `bookings` is the gym's Classes; `garden` is no place of the preset's, so it is appended.
      expect(tabsOf(answer, "classes").at(-1)).toBe("Private lessons");
      expect(answer.places.at(-1)).toMatchObject({ key: "garden", label: "Garden" });
      expect(tabsOf(answer, "garden")).toEqual(["Garden plots"]);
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

describe("places.mine with no preset", () => {
  afterEach(() => setDeployedProduct({ [PRODUCT_VAR]: "gym" }));

  it("builds the menu from the packs' suggestions, core's pages first and Settings last", async () => {
    setDeployedProduct({ [PRODUCT_VAR]: "salon" });
    const answer = await placesOf(await account("admin"));
    expect(answer.preset).toBeNull();
    const keys = answer.places.map((p) => p.key);
    expect(keys.slice(0, 3)).toEqual(["today", "inbox", "people"]);
    expect(keys.slice(-3)).toEqual(["payments", "reports", "settings"]);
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

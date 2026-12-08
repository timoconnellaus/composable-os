// Stage 79 step 5 (ADR 1000): `places.mine`, the caller's menu, with the fixture product's packs
// installed and its menu (stage 92 Part D). An admin, a member, a coach and a crew account each get
// their places; an uninstalled pack's tabs are absent; an organisation's own extension's list lands
// where it suggests; and the read is two statements whatever is installed.
import { env } from "cloudflare:workers";
import { createCrmDb } from "@composable-os/db";
import type { Product } from "@composable-os/products";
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
import type { MyPlaces } from "../src/operations/places.ts";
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
  for (const id of PACKS) await install(manifestOf(id));
  setDeployedProduct({ [PRODUCT_VAR]: "fixture" });
});
afterAll(() => {
  setBuiltScreens(null);
  setDeployedProduct(null);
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
    // A tab of several parts: To review holds suggested contacts and duplicates.
    expect(tabsOf(answer, "people")).toEqual([
      "People",
      "To review",
      "Recent activity",
      "Sign at the desk",
    ]);
    expect(tabsOf(answer, "sales")).toEqual(["Leads", "Deals"]);
    expect(tabsOf(answer, "members")).toEqual(["Memberships", "Passes"]);
    // Routes are today's: links and bookmarks keep working.
    const jobs = answer.places.find((p) => p.key === "jobs");
    expect(jobs?.tabs.map((t) => t.parts[0]?.route)).toEqual([
      "/x/jobs.job",
      "/x/jobs.visit",
      "/x/jobs.site",
    ]);
    // Search finds a tab by the name it had before (U16).
    expect(answer.places.find((p) => p.key === "bookings")?.tabs[0]).toMatchObject({
      label: "Timetable",
      keywords: ["Classes"],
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
      "bookings.classtype",
      "bookings.closure",
      "bookings.staffmember",
      "bookings.room",
      "bookings.service",
    ]);
    expect(bookings?.entries.every((e) => e.mayChange)).toBe(true);
    // Bookings' own settings (the booking window) are edited on Your business → Bookings, never
    // under the list of what is installed (step 11).
    expect(bookings?.entries.find((e) => e.ref === "bookings")?.route).toBe(
      "/settings/business/bookings#bookings",
    );
    expect(answer.settings.find((s) => s.place === "members")?.entries.map((e) => e.ref)).toEqual([
      "memberships",
      "memberships.plan",
      "memberships.passtype",
    ]);
    // Core's own set-up pages are the business's rules, under the place each is about: the
    // business as a whole first (General), orders under Payments, the inbox's categories under
    // Inbox (ADR 1000 decision 7). None is machinery.
    expect(answer.settings[0]).toMatchObject({ place: "settings", label: "General" });
    expect(answer.settings[0]?.entries.map((e) => e.ref)).toEqual(["general", "routineEmail"]);
    const core = (place: string) =>
      answer.settings
        .find((s) => s.place === place)
        ?.entries.filter((e) => e.kind === "core")
        .map((e) => e.ref);
    expect(core("payments")).toEqual(["orders"]);
    expect(core("inbox")).toEqual(["inbox"]);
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
    // The desk's day view is the whole timetable and booking someone in; a small shell has no
    // record lists (ADR 0660).
    expect(tabsOf(answer, "bookings")).toEqual(["Class list", "Book someone in"]);
    // People: anyone by name with the basics (`person.find`).
    expect(tabsOf(answer, "people")).toEqual(["People"]);
    expect(answer.settings).toEqual([]);
  });

  it("gives a crew account, which the product gives no menu, the places holding what it passes", async () => {
    const answer = await placesOf(await account("viewer", "jobs.crew"));
    expect(answer.role).toBe("crew");
    expect(labels(answer)).toEqual(["Today"]);
    expect(answer.settings).toEqual([]);
  });

  it("drops an uninstalled pack's tabs, and a place left with none", async () => {
    await env.DB.prepare("DELETE FROM core_extensions WHERE id IN ('jobs', 'memberships')").run();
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

  it("places an addition where it suggests: the fixture with Offers has Discounts in Payments (stage 81 step 3)", async () => {
    await install(manifestOf("offers"));
    try {
      const answer = await placesOf(await account("admin"));
      // The product's places are its own, in its order: the addition adds and moves nothing.
      const owner = (fixture.menu.menus.admin ?? []).map(
        (key) => fixture.menu.places.find((p) => p.key === key)?.label,
      );
      expect(labels(answer)).toEqual(owner);
      expect(answer.places.map((p) => p.key)).not.toContain("offers");
      expect(tabsOf(answer, "payments")).toContain("Discounts");
      expect(tabsOf(answer, "payments").slice(0, 2)).toEqual(["Orders", "Subscriptions"]);
    } finally {
      await env.DB.prepare("DELETE FROM core_extensions WHERE id = 'offers'").run();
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
    // two statements `screens.mine` reads, the menu being code.
    expect(many).toBe(await counted("screens.mine"));
    await env.DB.prepare("DELETE FROM core_extensions WHERE id NOT IN ('bookings')").run();
    try {
      expect(await counted("places.mine")).toBe(many);
    } finally {
      for (const id of PACKS.filter((id) => id !== "bookings")) await install(manifestOf(id));
    }
  });
});

describe("places.mine with no preset", () => {
  afterEach(() => setDeployedProduct({ [PRODUCT_VAR]: "fixture" }));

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

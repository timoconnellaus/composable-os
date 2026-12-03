// Stage 79 step 9 (ADR 1000, U26): a record page's tabs are named by key. Core's own sections and
// each pack's record tabs, tabbed panels and record screens name the tab they are a section of;
// one key is one tab; the client's preset orders and labels the keys. With the first client's
// twelve packs and the gym preset, a member's page is the six tabs the owner agreed, each label
// once, and an uninstalled pack's or a refused screen's section is absent.
import { env } from "cloudflare:workers";
import { gym, type Menu } from "@composable-os/products";
import { type ExtensionManifest, screenGateFingerprint, toManifest } from "@composable-os/sdk";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { type ActingUser, invoke, setBuiltScreens } from "../src/index.ts";
import { groupPageTabs } from "../src/operations/extension-ui.ts";
import { PRODUCT_VAR, setDeployedProduct } from "../src/product.ts";
import { reconcile } from "./extension-helpers.ts";
import { context, createUser } from "./helpers.ts";
import { releasePackExtensions } from "./release-packs.ts";

/** The first client's packs, in an order that installs each after what it requires. */
const FIRST_CLIENT = [
  "content",
  "bookings",
  "programs",
  "courses",
  "memberships",
  "ticketing",
  "shop",
  "forms",
  "rostering",
  "dailychecks",
  "equipment",
  "knowledge",
];

const manifests = new Map<string, ExtensionManifest>(
  releasePackExtensions.map((e) => {
    const m = toManifest(e) as ExtensionManifest;
    return [m.id, m];
  }),
);
const manifestOf = (id: string) => {
  const m = manifests.get(id);
  if (!m) throw new Error(`no pack ${id}`);
  return m;
};

let admin: ActingUser;
let viewer: ActingUser;

async function setStatus(id: string, status: "active" | "disabled") {
  await env.DB.prepare("UPDATE core_extensions SET status = ? WHERE id = ?").bind(status, id).run();
}

async function pageTabs(object: string, user: ActingUser = admin) {
  const out = await invoke("view.recordViews", { object }, context(user));
  return out.pageTabs;
}
const labels = (tabs: Awaited<ReturnType<typeof pageTabs>>) => tabs.map((t) => t.label);
const sectionsOf = (tabs: Awaited<ReturnType<typeof pageTabs>>, label: string) =>
  tabs.find((t) => t.label === label)?.sections.map((s) => s.id) ?? [];

beforeAll(async () => {
  admin = await createUser("admin");
  viewer = await createUser("viewer");
  const now = new Date().toISOString();
  for (const id of FIRST_CLIENT) {
    const m = manifestOf(id);
    await reconcile(m);
    await env.DB.prepare("DELETE FROM core_extensions WHERE id = ?").bind(id).run();
    await env.DB.prepare(
      "INSERT INTO core_extensions (id, source, status, version, commit_oid, manifest, user_id, installed_at, updated_at) VALUES (?, 'shipped', 'active', ?, 'c1', ?, ?, ?, ?)",
    )
      .bind(id, m.version, JSON.stringify(m), admin.id, now, now)
      .run();
  }
  // The admin's build holds every pack's screens as declared.
  const built: Record<string, string> = {};
  for (const m of manifests.values()) {
    const fingerprint = screenGateFingerprint(m);
    if (fingerprint) built[m.id] = fingerprint;
  }
  setBuiltScreens(built);
});

afterAll(() => setBuiltScreens(null));
afterEach(() => setDeployedProduct(null));

describe("a member's page in the gym preset, with the first client's twelve packs", () => {
  it("is the six tabs of ADR 1000, in order, each label once (U26)", async () => {
    setDeployedProduct({ [PRODUCT_VAR]: "gym" });
    const tabs = await pageTabs("person");
    expect(labels(tabs)).toEqual([
      "Overview",
      "Bookings",
      "Training",
      "Payments",
      "Messages",
      "Paperwork",
    ]);
    expect(tabs.length).toBeLessThanOrEqual(gym.menu.recordTabs?.person?.length ?? 0);
    expect(new Set(labels(tabs)).size).toBe(tabs.length);
  });

  it("holds every pack's sections in the tab of its question, and memberships once", async () => {
    setDeployedProduct({ [PRODUCT_VAR]: "gym" });
    const tabs = await pageTabs("person");
    expect(sectionsOf(tabs, "Overview")).toEqual(["summary", "memberships.holdings", "attention"]);
    expect(sectionsOf(tabs, "Bookings")).toEqual([
      "ticketing.personTickets",
      "bookings.personBookings",
      "bookings.personAppointments",
    ]);
    expect(sectionsOf(tabs, "Training")).toEqual([
      "programs.client",
      "courses.personProgress",
      "programs.personAssignments",
      "programs.personTraining",
      "programs.personSessions",
    ]);
    // What they hold: every membership, pass and enrolment in one core section (stage 89).
    expect(sectionsOf(tabs, "Payments")).toEqual([
      "holdings",
      "shop.personShipments",
      "subscriptions",
    ]);
    expect(sectionsOf(tabs, "Messages")).toEqual(["timeline", "conversations"]);
    expect(sectionsOf(tabs, "Paperwork")).toEqual(["agreements", "forms.personAnswers", "history"]);
    // One section is "What they hold", Memberships' screen beside it is named for what it does.
    const all = tabs.flatMap((t) => t.sections.map((s) => s.label));
    expect(all.filter((l) => l === "What they hold")).toHaveLength(1);
    expect(all).toContain("Memberships and passes");
    expect(labels(tabs)).not.toContain("Memberships");
  });

  it("leaves out an uninstalled pack's sections, and a tab left with none", async () => {
    setDeployedProduct({ [PRODUCT_VAR]: "gym" });
    await setStatus("shop", "disabled");
    await setStatus("memberships", "disabled");
    try {
      const tabs = await pageTabs("person");
      // Courses' enrolments are still held: "What they hold" stays.
      expect(sectionsOf(tabs, "Payments")).toEqual(["holdings", "subscriptions"]);
      expect(sectionsOf(tabs, "Overview")).toEqual(["summary", "attention"]);
      await setStatus("programs", "disabled");
      await setStatus("courses", "disabled");
      // No held object left: no "What they hold".
      expect(sectionsOf(await pageTabs("person"), "Payments")).toEqual(["subscriptions"]);
      expect(labels(await pageTabs("person"))).toEqual([
        "Overview",
        "Bookings",
        "Payments",
        "Messages",
        "Paperwork",
      ]);
    } finally {
      for (const id of ["shop", "memberships", "programs", "courses"]) {
        await setStatus(id, "active");
      }
    }
  });

  it("leaves out a record screen the caller may not open, and keeps the lists they may read", async () => {
    setDeployedProduct({ [PRODUCT_VAR]: "gym" });
    const tabs = await pageTabs("person", viewer);
    expect(sectionsOf(tabs, "Overview")).not.toContain("memberships.holdings");
    expect(sectionsOf(tabs, "Training")).not.toContain("programs.client");
    expect(sectionsOf(tabs, "Payments")).toContain("holdings");
  });

  it("merges a class's list screen and its bookings into one tab", async () => {
    setDeployedProduct({ [PRODUCT_VAR]: "gym" });
    const tabs = await pageTabs("bookings.class");
    expect(labels(tabs)).toEqual(["Overview", "Bookings", "Timeline", "History"]);
    expect(sectionsOf(tabs, "Bookings")).toEqual(["bookings.classList", "bookings.classBookings"]);
  });

  it("gives a supplier its supplies", async () => {
    setDeployedProduct({ [PRODUCT_VAR]: "gym" });
    const tabs = await pageTabs("organisation");
    expect(labels(tabs)).toEqual(["Overview", "Supplies", "People", "Messages", "History"]);
    expect(sectionsOf(tabs, "Supplies")).toEqual(["shop.supplierVariants"]);
    // It offers linking a variant (Shop declares `link`): a variant has one usual supplier.
    const supplies = tabs.find((t) => t.label === "Supplies")?.sections[0];
    expect(supplies?.kind === "view" && supplies.view.link).toBe(true);
    // No other section of a supplier's page links: its people are affiliations, not a relation.
    const others = tabs
      .flatMap((t) => t.sections)
      .filter((s) => s.kind === "view" && s.id !== "shop.supplierVariants");
    expect(others.filter((s) => s.kind === "view" && s.view.link)).toEqual([]);
  });
});

describe("with no preset, or another", () => {
  it("orders the keys by default and labels each by its words", async () => {
    setDeployedProduct({ [PRODUCT_VAR]: "none" });
    const tabs = await pageTabs("person");
    expect(labels(tabs)).toEqual([
      "Overview",
      "Bookings",
      "Training",
      "Payments",
      "Messages",
      "Paperwork",
    ]);
  });

  it("follows the crm preset's words, each label once", async () => {
    // hosts/crm's default.
    setDeployedProduct({});
    const tabs = await pageTabs("person");
    // The gym's packs bring keys the crm preset does not order: they follow its own.
    expect(labels(tabs)).toEqual([
      "Timeline",
      "Overview",
      "Payments",
      "Paperwork",
      "Bookings",
      "Training",
    ]);
    expect(new Set(labels(tabs)).size).toBe(tabs.length);
  });

  it("keeps the flat record tabs for clients built before tab keys, each with its key", async () => {
    const out = await invoke("view.recordViews", { object: "person" }, context(admin));
    const tab = out.tabs.find((t) => t.id === "shop.personShipments");
    expect(tab?.tab).toBe("payments");
    expect(out.panels.find((p) => p.id === "programs.personSessions")?.tab).toBe("training");
  });
});

describe("grouping sections into tabs", () => {
  const core = (id: string, tab: string, order = 10) =>
    ({ kind: "core", id, label: id, order, tab }) as const;

  it("never gives two tabs one label, and drops a key with no section", () => {
    const preset: Menu = structuredClone(gym.menu);
    preset.recordTabs = {
      person: [
        { key: "messages", label: "Bookings" },
        { key: "gone", label: "Gone" },
      ],
    };
    const tabs = groupPageTabs(
      "person",
      [core("timeline", "messages"), core("x", "bookings")],
      preset,
    );
    expect(tabs.map((t) => t.label)).toEqual(["Bookings", "Bookings (bookings)"]);
  });

  it("gives a record tab stored before tab keys a tab of its own, named as it was", () => {
    const tabs = groupPageTabs(
      "person",
      [core("timeline", "messages"), { ...core("old.visits", "old.visits"), label: "Visits" }],
      null,
    );
    expect(tabs.map((t) => [t.key, t.label])).toEqual([
      ["messages", "Messages"],
      ["old.visits", "Visits"],
    ]);
  });

  it("puts a key nobody orders after the known ones, by its first section", () => {
    const tabs = groupPageTabs(
      "person",
      [core("a", "zeta", 5), core("b", "alpha", 50), core("c", "paperwork"), core("d", "overview")],
      null,
    );
    expect(tabs.map((t) => t.key)).toEqual(["overview", "paperwork", "zeta", "alpha"]);
  });
});

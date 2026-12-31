// Stage 79 step 9 (ADR 1000, U26): a record page's tabs are named by key. Core's own sections and
// each pack's record tabs, tabbed panels and record screens name the tab they are a section of;
// one key is one tab; the client's product orders and labels the keys. With the fixture product's
// packs and menu (stage 92 Part D), a contact's page is its seven tabs, each label once, and an
// uninstalled pack's or a refused screen's section is absent.
import type { Menu, Product } from "@composable-os/products";
import { PRODUCTS } from "@composable-os/products/built";
import { type ExtensionManifest, screenGateFingerprint, toManifest } from "@composable-os/sdk";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { type ActingUser, invoke, setBuiltScreens } from "../src/index.ts";
import { groupPageTabs } from "../src/operations/extension-ui.ts";
import { PRODUCT_VAR, setDeployedProduct } from "../src/product.ts";
import { rawSql } from "./database.ts";
import { reconcile } from "./extension-helpers.ts";
import { context, createUser } from "./helpers.ts";
import { releasePackExtensions } from "./release-packs.ts";

const fixture = PRODUCTS.fixture as Product;

/** The fixture's packs, in an order that installs each after what it requires. */
const FIRST_CLIENT = ["deals", "leads", "lifecycle", "jobs", "bookings", "memberships"];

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
  await rawSql.run("UPDATE core_extensions SET status = ? WHERE id = ?", status, id);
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
    await rawSql.run("DELETE FROM core_extensions WHERE id = ?", id);
    await rawSql.run(
      "INSERT INTO core_extensions (id, source, status, version, commit_oid, manifest, user_id, installed_at, updated_at) VALUES (?, 'shipped', 'active', ?, 'c1', ?, ?, ?, ?)",
      id,
      m.version,
      JSON.stringify(m),
      admin.id,
      now,
      now,
    );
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

describe("a contact's page in the fixture's menu, with its packs", () => {
  it("is the product's seven tabs, in order, each label once (U26)", async () => {
    setDeployedProduct({ [PRODUCT_VAR]: "fixture" });
    const tabs = await pageTabs("person");
    expect(labels(tabs)).toEqual([
      "Timeline",
      "Overview",
      "Sales",
      "Jobs",
      "Bookings",
      "Payments",
      "Paperwork",
    ]);
    expect(tabs.length).toBeLessThanOrEqual(fixture.menu.recordTabs?.person?.length ?? 0);
    expect(new Set(labels(tabs)).size).toBe(tabs.length);
  });

  it("holds every pack's sections in the tab of its question, and memberships once", async () => {
    setDeployedProduct({ [PRODUCT_VAR]: "fixture" });
    const tabs = await pageTabs("person");
    expect(sectionsOf(tabs, "Timeline")).toEqual(["timeline", "conversations"]);
    expect(sectionsOf(tabs, "Overview")).toEqual([
      "summary",
      "memberships.holdings",
      "attention",
      "warnings",
    ]);
    expect(sectionsOf(tabs, "Sales")).toEqual(["leads.personLeads"]);
    expect(sectionsOf(tabs, "Jobs")).toEqual(["jobs.personJobs"]);
    expect(sectionsOf(tabs, "Bookings")).toEqual([
      "bookings.personMakeUps",
      "bookings.personWeekly",
      "booking-rules",
      "getting-in",
      // Who their coach is (stage 174).
      "bookings.personCoach",
      // What they missed, first: it may be why they can't book (stage 164).
      "bookings.personMisses",
      "bookings.personBookings",
      "bookings.personAppointments",
    ]);
    expect(sectionsOf(tabs, "Payments")).toEqual([
      "memberships.personMemberships",
      "memberships.personPasses",
      "subscriptions",
    ]);
    expect(sectionsOf(tabs, "Paperwork")).toEqual(["agreements", "history"]);
    // What was two "Memberships" tabs is one section each, in two tabs that answer two questions.
    const all = tabs.flatMap((t) => t.sections.map((s) => s.label));
    expect(all.filter((l) => l === "Memberships")).toHaveLength(1);
    expect(labels(tabs)).not.toContain("Memberships");
  });

  it("leaves out an uninstalled pack's sections, and a tab left with none", async () => {
    setDeployedProduct({ [PRODUCT_VAR]: "fixture" });
    await setStatus("memberships", "disabled");
    try {
      const tabs = await pageTabs("person");
      expect(sectionsOf(tabs, "Payments")).toEqual(["subscriptions"]);
      expect(sectionsOf(tabs, "Overview")).toEqual(["summary", "attention", "warnings"]);
      await setStatus("jobs", "disabled");
      expect(labels(await pageTabs("person"))).toEqual([
        "Timeline",
        "Overview",
        "Sales",
        "Bookings",
        "Payments",
        "Paperwork",
      ]);
    } finally {
      for (const id of ["memberships", "jobs"]) await setStatus(id, "active");
    }
  });

  it("leaves out a record screen the caller may not open, and keeps the lists they may read", async () => {
    setDeployedProduct({ [PRODUCT_VAR]: "fixture" });
    const tabs = await pageTabs("person", viewer);
    expect(sectionsOf(tabs, "Overview")).not.toContain("memberships.holdings");
    expect(sectionsOf(tabs, "Payments")).toContain("memberships.personMemberships");
  });

  it("merges a class's list screen and its bookings into one tab", async () => {
    setDeployedProduct({ [PRODUCT_VAR]: "fixture" });
    const tabs = await pageTabs("bookings.class");
    expect(labels(tabs)).toEqual(["Overview", "Bookings", "Timeline", "History"]);
    expect(sectionsOf(tabs, "Bookings")).toEqual([
      "bookings.classList",
      "bookings.classWeekly",
      "bookings.classBookings",
    ]);
  });

  it("lays a record's page out as its pack says: tabs, and where core's sections go", async () => {
    setDeployedProduct({ [PRODUCT_VAR]: "fixture" });
    const tabs = await pageTabs("jobs.job");
    expect(labels(tabs)).toEqual(["Overview", "Visits", "Quote", "Invoice", "Photos"]);
    // Its customer (-40) and its place on the pipelines (-20) only where Pipelines is installed
    // (ADR 1385), and core's own sections after the pack's, by the pack's headings.
    expect(sectionsOf(tabs, "Overview")).toEqual([
      "jobs.quote",
      "jobs.visits",
      "fields",
      "timeline",
      "history",
    ]);
    expect(tabs[0]?.sections.map((s) => s.label)).toEqual([
      "Quote",
      "Visits",
      "Details",
      "History",
      "Changes",
    ]);
    expect(sectionsOf(tabs, "Photos")).toEqual(["jobs.photos"]);
    const screens = manifestOf("jobs").screens;
    expect([screens?.customer?.record?.order, screens?.pipelines?.record?.order]).toEqual([
      -40, -20,
    ]);
  });

  it("says what goes beside the record's name, and the list it is on (ADR 1880)", async () => {
    setDeployedProduct({ [PRODUCT_VAR]: "fixture" });
    const read = (user: ActingUser, object = "jobs.job") =>
      invoke("view.recordViews", { object }, context(user));
    const job = await read(admin);
    expect(job.headers).toEqual([
      {
        id: "jobs.header",
        label: "Next step",
        order: 1,
        pack: "jobs",
        key: "header",
        as: "jobId",
      },
    ]);
    expect(job.badge).toBe("stage");
    expect(job.list).toEqual({ label: "Work orders", route: "/s/jobs/workOrders" });
    // A header is no section of a tab, and one the caller may not open is not listed.
    expect(job.pageTabs.flatMap((t) => t.sections.map((s) => s.id))).not.toContain("jobs.header");
    expect((await read(viewer)).headers).toEqual([]);
    // A page nobody lays out has none of it.
    expect(await read(admin, "jobs.visit")).toMatchObject({ headers: [], badge: null, list: null });
  });

  it("gives an organisation its sales and jobs, in the product's order", async () => {
    setDeployedProduct({ [PRODUCT_VAR]: "fixture" });
    const tabs = await pageTabs("organisation");
    expect(labels(tabs)).toEqual(["Timeline", "Overview", "Sales", "Jobs", "People", "History"]);
    expect(sectionsOf(tabs, "Sales")).toEqual([
      "leads.organisationLeads",
      "deals.organisationDeals",
    ]);
    expect(sectionsOf(tabs, "Jobs")).toEqual(["jobs.organisationJobs"]);
  });
});

describe("with no preset, or the host's default", () => {
  it("orders the keys by default and labels each by its words", async () => {
    setDeployedProduct({ [PRODUCT_VAR]: "none" });
    const tabs = await pageTabs("person");
    // A key nobody orders (jobs) follows the known ones.
    expect(labels(tabs)).toEqual([
      "Overview",
      "Sales",
      "Bookings",
      "Payments",
      "Messages",
      "Paperwork",
      "Jobs",
    ]);
  });

  it("follows the host's default product (hosts/fixture's, the fixture) when none is named", async () => {
    setDeployedProduct({});
    const tabs = await pageTabs("person");
    expect(labels(tabs)).toEqual([
      "Timeline",
      "Overview",
      "Sales",
      "Jobs",
      "Bookings",
      "Payments",
      "Paperwork",
    ]);
    expect(new Set(labels(tabs)).size).toBe(tabs.length);
  });

  it("keeps the flat record tabs for clients built before tab keys, each with its key", async () => {
    const out = await invoke("view.recordViews", { object: "person" }, context(admin));
    const tab = out.tabs.find((t) => t.id === "memberships.personMemberships");
    expect(tab?.tab).toBe("payments");
    expect(out.tabs.find((t) => t.id === "jobs.personJobs")?.tab).toBe("jobs");
  });
});

describe("grouping sections into tabs", () => {
  const core = (id: string, tab: string, order = 10) =>
    ({ kind: "core", id, label: id, order, tab }) as const;

  it("never gives two tabs one label, and drops a key with no section", () => {
    const preset: Menu = structuredClone(fixture.menu);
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

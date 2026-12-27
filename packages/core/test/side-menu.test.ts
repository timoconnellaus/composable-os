// The one side menu (ADR 2700). Off, `places.mine` answers exactly as it did before there was one.
// On, it says the same and adds the side menu, in which no role finds an address its places do not
// already open. Checked for the fixture and for the gym, with every pack of each installed.
import { AsyncLocalStorage } from "node:async_hooks";
import { databaseOf } from "@composable-os/db";
import { ACCESS_PAGES, type Product, SIDE_SETTINGS } from "@composable-os/products";
import { PRODUCTS } from "@composable-os/products/built";
import { defineExtension, screenGateFingerprint, toManifest } from "@composable-os/sdk";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import {
  type ActingUser,
  type ClientScope,
  invoke,
  PRODUCT_VAR,
  parseBespokeProduct,
  provideClientScope,
  runInClientScope,
  setBuiltScreens,
  setDeployedProduct,
  sideMenuOn,
  sideMenuSwitch,
} from "../src/index.ts";
import type { MyPlaces } from "../src/operations/places.ts";
import { managerGrants } from "../src/operations/user-places.ts";
import { CORE_SETTINGS } from "../src/places.ts";
import { meterDatabase, rawSql } from "./database.ts";
import { context, createUser, db } from "./helpers.ts";
import { releasePackExtensions } from "./release-packs.ts";

const NOW = new Date().toISOString();
const manifests = releasePackExtensions.map((e) => toManifest(e));
const packsOf = (id: "gym" | "fixture") => {
  const product = PRODUCTS[id] as Product;
  return manifests.filter((m) => product.packs.includes(m.id));
};

/** An organisation's own extension: a list for the fixture's Bookings, and one for no place of it. */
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
      // What a place gains whose area the front desk is not given, or in the place of Settings.
      kiln: {
        label: "Kiln",
        plural: "Kilns",
        titleField: "name",
        fields: { name: { type: "text", required: true } },
        place: { key: "sales" },
      },
      firing: {
        label: "Firing",
        plural: "Firings",
        titleField: "name",
        fields: { name: { type: "text", required: true } },
        place: { key: "settings" },
      },
    },
  } as never),
);

let owner: ActingUser;

async function install(list: { id: string; version: string }[]) {
  await rawSql.run("DELETE FROM core_extensions");
  for (const manifest of list) {
    await db.query
      .insertInto("core_extensions")
      .values({
        id: manifest.id,
        source: "shipped",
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
}

const ROLES = [
  { name: "owner", role: "admin" },
  { name: "front desk", role: "member" },
  { name: "viewer", role: "viewer" },
  { name: "coach", role: "viewer", pack: "bookings.staffmember" },
  { name: "crew", role: "viewer", pack: "jobs.crew" },
  // The pack's role replaces the account's own, an admin's too (ADR 0436).
  { name: "coach with an admin's account", role: "admin", pack: "bookings.staffmember" },
] as const;
type Who = (typeof ROLES)[number];

async function account(who: Who): Promise<ActingUser> {
  const user = await createUser(who.role);
  if ("pack" in who) {
    await rawSql.run("UPDATE core_user SET pack_role = ? WHERE id = ?", who.pack, user.id);
  }
  return user;
}

const use = (product: string, side?: string) =>
  setDeployedProduct({
    [PRODUCT_VAR]: product,
    ...(side === undefined ? {} : { COS_SIDE_MENU: side }),
  });
const mine = (user: ActingUser, over = {}) =>
  invoke("places.mine", {}, context(user, over)) as Promise<MyPlaces>;
const sideOf = (answer: MyPlaces) => {
  if (!answer.side) throw new Error("no side menu");
  return answer.side;
};
const routes = (places: MyPlaces["places"]) =>
  places.flatMap((p) => p.tabs.flatMap((t) => t.parts.map((part) => part.route)));
const pagesOf = (answer: MyPlaces) => sideOf(answer).areas.flatMap((a) => a.pages);
const drawn = (answer: MyPlaces) =>
  Object.fromEntries(sideOf(answer).areas.map((a) => [a.label, a.pages.map((p) => p.label)]));

beforeAll(async () => {
  setBuiltScreens(
    Object.fromEntries(
      manifests.flatMap((m) => {
        const fingerprint = screenGateFingerprint(m);
        return fingerprint ? [[m.id, fingerprint]] : [];
      }),
    ),
  );
  owner = await createUser("admin");
});
afterEach(() => use("fixture"));
afterAll(() => {
  setBuiltScreens(null);
  setDeployedProduct(null);
});

describe.each(["fixture", "gym"] as const)("the %s's side menu", (product) => {
  beforeAll(() => install(packsOf(product)));

  it.each(ROLES)("off, or misspelt, a $name's answer has nothing new", async (who) => {
    const user = await account(who);
    await use(product);
    const before = await mine(user);
    expect(before).not.toHaveProperty("side");
    for (const value of ["off", "", "ON", "true", "1"]) {
      await use(product, value);
      expect(await mine(user), value).toEqual(before);
    }
  });

  it.each(ROLES)("on, a $name's places are the same and turn back cleanly", async (who) => {
    const user = await account(who);
    await use(product);
    const before = await mine(user);
    await use(product, "on");
    const { side, ...rest } = await mine(user);
    expect(rest).toEqual(before);
    expect(side).toBeDefined();
    await use(product);
    expect(await mine(user)).toEqual(before);
  });

  it.each(ROLES)("on, a $name finds nothing the places do not open", async (who) => {
    const user = await account(who);
    await use(product, "on");
    const answer = await mine(user);
    const side = sideOf(answer);
    const open = new Set(routes(answer.places));
    // Staff who are no pack role open any screen whose gate they pass, by its address, whatever
    // their places hold; a pack role opens what its places hold and nothing else.
    if (!("pack" in who)) {
      const { screens } = (await invoke("screens.mine", {}, context(user))) as {
        screens: { route: string }[];
      };
      for (const screen of screens) open.add(screen.route);
    }
    // A page with views may open one saved view of a list they open, or its lists in one, each of
    // them a list they open.
    const pathOf = (route: string) => route.split("?")[0] ?? route;
    for (const page of pagesOf(answer)) {
      const own = page.tabs.flatMap((t) => {
        if (!t.view?.row) return [];
        const [part] = t.parts;
        // A list's records each open under it; a screen's lines, and a core page's, open there.
        return part?.kind === "list" && t.view.reads
          ? [`/x/${t.view.reads.object}`]
          : [part?.route ?? "none"];
      });
      for (const route of routes([page])) {
        if (page.columns && route === `/page/${page.key}`) {
          expect(own.length).toBeGreaterThan(0);
          for (const at of own) expect(open).toContain(at);
        } else
          expect(open, route).toContain(page.views && !open.has(route) ? pathOf(route) : route);
      }
    }
    const settings = answer.settings.map((g) => `/settings/business/${g.place}`);
    for (const area of side.areas) {
      if (area.settings) expect(settings).toContain(area.settings.route);
    }
    // Settings is there for whoever has it today, and for nobody else, nor any link into it.
    const has = answer.places.some((p) => p.tabs.some((t) => t.key === "settings"));
    expect(side.settings !== null).toBe(has);
    if (!has) expect(side.areas.filter((a) => a.settings)).toEqual([]);
    if ("pack" in who) expect(has).toBe(false);
    // Each of its lines is one Settings has for them today.
    const admin = who.role === "admin";
    const lines = new Set([
      ...open,
      ...settings,
      ...answer.settings.flatMap((g) => g.entries.map((e) => e.route)),
      ...answer.platform.map((p) => p.route),
      ...Object.values(ACCESS_PAGES).flatMap((p) => (admin || !p.adminOnly ? [p.route] : [])),
    ]);
    const all = side.settings?.groups.flatMap((g) => g.entries.map((e) => e.route)) ?? [];
    for (const route of all) expect(lines, route).toContain(route);
    // And each of the lists and forms Settings has for them is a line, or under one (search and
    // the current line read it there).
    const under = side.settings?.groups.flatMap((g) => g.entries.flatMap((e) => e.under)) ?? [];
    for (const { route } of under) expect(lines, route).toContain(route);
    if (has) {
      const named = [...all, ...under.map((u) => u.route), ...routes(pagesOf(answer))];
      for (const g of answer.settings) {
        for (const e of g.entries) expect(named, e.route).toContain(e.route);
      }
    }
    // A page the product leaves out is nowhere in it.
    for (const route of answer.leftOut) {
      expect([...all, ...routes(pagesOf(answer))], route).not.toContain(route);
    }
    // The foot of a phone: areas the role has, five with Menu.
    const keys = side.areas.map((a) => a.key);
    for (const key of side.bar) expect(keys).toContain(key);
    expect(side.bar.length + (side.more ? 1 : 0)).toBeLessThanOrEqual(5);
    if (!side.more) expect(side.bar).toHaveLength(keys.length);
  });

  // On a phone a page's tabs stand under its area's pages: a tab named as the page, or a first tab
  // that starts as the area's first page does, reads as the same row twice.
  it.each(ROLES)("on, a $name reads no page's name again in its tabs", async (who) => {
    const user = await account(who);
    await use(product, "on");
    const first = (label?: string) => label?.toLowerCase().split(" ")[0];
    for (const { pages } of sideOf(await mine(user)).areas.filter((a) => a.pages.length > 1)) {
      for (const page of pages.filter((p) => p.tabs.length > 1)) {
        expect(page.tabs.map((t) => t.label)).not.toContain(page.label);
        expect(first(page.tabs[0]?.label), page.label).not.toBe(first(pages[0]?.label));
      }
    }
  });

  it("has no way to the assistant with AI off", async () => {
    await use(product, "on");
    const answer = await mine(owner, { aiEnv: { COS_AI: "off" } });
    expect(routes(pagesOf(answer))).not.toContain("/assistant");
  });

  it("shows the owner everything the places hold, each once", async () => {
    await use(product, "on");
    const answer = await mine(owner);
    const shown = routes(pagesOf(answer));
    expect(new Set(shown).size).toBe(shown.length);
    // A saved view on a page with views stands for its list, which is that page on its other views.
    const stands = pagesOf(answer).flatMap((p) =>
      p.views ? routes([p]).map((route) => route.split("?")[0]) : [],
    );
    const inSettings = sideOf(answer).settings?.groups.flatMap((g) =>
      g.entries.map((e) => e.route),
    );
    for (const route of routes(answer.places)) {
      if (route === "/settings") continue;
      expect([...shown, ...stands, ...(inSettings ?? [])], route).toContain(route);
    }
  });
});

describe("the gym's menu, by role", () => {
  beforeAll(() => install(packsOf("gym")));

  // Clients is in the agreed menu for a coach, whose role may not write a client: until it may, it
  // is not there (`programs/clients`' gate).
  it("gives a coach the five areas, along the foot of the phone too", async () => {
    await use("gym", "on");
    const answer = await mine(await account(ROLES[3]));
    expect(drawn(answer)).toEqual({
      Today: ["Today"],
      Classes: ["Timetable", "One to ones", "My page"],
      Members: ["Everyone"],
      Programs: ["Class programs", "Exercises"],
      "My shifts": ["Shifts", "Time off", "To read", "My certificates"],
    });
    expect(sideOf(answer)).toMatchObject({
      bar: ["today", "classes", "members", "programs", "myShifts"],
      more: false,
      settings: null,
    });
  });

  // A manager is a member with more granted (ADR 2461), which no role of the menu says.
  it("gives a manager the roster, refunds and reports, and the front desk none of them", async () => {
    await use("gym", "on");
    const desk = drawn(await mine(await account(ROLES[1])));
    for (const area of ["Money", "Team", "Reports"]) expect(desk).not.toHaveProperty(area);
    const manager = await account(ROLES[1]);
    await rawSql.run(
      "UPDATE core_user SET granted_permissions = ? WHERE id = ?",
      JSON.stringify(await managerGrants(db.query)),
      manager.id,
    );
    await db.query
      .insertInto("core_staff_manager")
      .values({ account_id: manager.id, set_by: owner.id, set_at: NOW })
      .execute();
    const theirs = drawn(await mine(manager));
    expect(theirs.Money).toContain("Payments");
    expect(theirs.Team).toEqual(expect.arrayContaining(["Roster", "Time off", "Staff"]));
    expect(theirs.Reports).toEqual(["Reports"]);
    expect(theirs["My shifts"]).toEqual(["Shifts", "To read", "My certificates"]);
  });

  it("gives the owner the agreed areas and one Settings, with its own menu", async () => {
    await use("gym", "on");
    const answer = await mine(owner);
    expect(Object.keys(drawn(answer))).toEqual([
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
    expect(sideOf(answer)).toMatchObject({
      bar: ["today", "inbox", "classes", "members"],
      more: true,
      settings: { route: "/settings", back: "Back to the gym" },
    });
  });
});

describe("the gym's Inbox and Overdue", () => {
  beforeAll(() => install(packsOf("gym")));

  const onPage = (answer: MyPlaces, key: string) => pagesOf(answer).find((p) => p.key === key);
  const lists = (answer: MyPlaces, key: string) =>
    (onPage(answer, key)?.tabs ?? []).flatMap((t) =>
      t.view?.row ? [t.view.core ?? t.view.reads?.object ?? "none"] : [],
    );
  const columns = (answer: MyPlaces, key: string) =>
    onPage(answer, key)?.columns?.map((c) => c.key);

  it("lists what is written in and what is owed with a pack's records, the oldest owed first", async () => {
    await use("gym", "on");
    const answer = await mine(owner);
    expect(lists(answer, "inboxPage")).toEqual(["inbox", "forms.submission", "community.report"]);
    expect(onPage(answer, "inboxPage")?.oldest).toBe(false);
    expect(lists(answer, "overdue")).toEqual([
      "owing",
      "bookings.roombooking",
      "bookings.appointment",
    ]);
    expect(onPage(answer, "overdue")?.oldest).toBe(true);
    expect(columns(answer, "overdue")).toEqual(["name", "owes", "why", "date"]);
  });

  it.each(ROLES)("lists for a $name only what they may open", async (who) => {
    await use("gym", "on");
    const answer = await mine(await account(who));
    const open = new Set(routes(answer.places));
    for (const page of pagesOf(answer)) {
      for (const tab of page.tabs) {
        if (tab.view?.core) for (const part of tab.parts) expect(open).toContain(part.route);
      }
      // A pack's role has none of the app's own lists, so none of its mixed ones.
      if ("pack" in who) expect(page.columns, page.key).toBeNull();
      // A column has a list to fill it, or it is not drawn.
      const filled = new Set(page.tabs.flatMap((t) => Object.keys(t.view?.row?.cells ?? {})));
      for (const { key } of page.columns?.slice(1) ?? []) expect(filled).toContain(key);
    }
  });
});

describe.each(["fixture", "gym"] as const)("what Add offers in the %s", (product) => {
  beforeAll(() => install(packsOf(product)));

  it.each(ROLES)("is what a $name may make, on a page they have", async (who) => {
    const user = await account(who);
    await use(product, "on");
    const answer = await mine(user);
    const { add } = sideOf(answer);
    const open = new Set(routes(answer.places));
    for (const line of add) {
      expect([line.create, line.route].filter(Boolean), line.key).toHaveLength(1);
      if (line.route) expect(open, line.key).toContain(line.route);
    }
    // The shell of a pack's role has none of core's forms.
    if ("pack" in who) expect(add.filter((line) => line.create || line.form)).toEqual([]);
    // A viewer makes nothing.
    else if (who.role === "viewer") expect(add).toEqual([]);
  });
});

describe("the gym's Add", () => {
  beforeAll(() => install(packsOf("gym")));
  const said = async (who: Who) =>
    sideOf(await mine(await account(who))).add.map((line) => line.label);

  it("differs by role", async () => {
    await use("gym", "on");
    expect(await said(ROLES[0])).toEqual(["Member", "Booking", "Class", "Task"]);
    expect(await said(ROLES[1])).toEqual(["Member", "Booking", "Task"]);
    expect(await said(ROLES[3])).toEqual(["Booking", "Program"]);
    expect(await said(ROLES[4])).toEqual([]);
  });
});

describe("what a side menu does not name", () => {
  beforeAll(() => install([...packsOf("fixture"), OWN]));

  it.each(ROLES)("is in a $name's side menu when it is in their places", async (who) => {
    const user = await account(who);
    await use("fixture", "on");
    const answer = await mine(user);
    const own = routes(answer.places).filter((route) => route.includes("studio."));
    const lines = sideOf(answer).settings?.groups.flatMap((g) => g.entries.map((e) => e.route));
    const shown = [...routes(pagesOf(answer)), ...(lines ?? [])];
    for (const route of own) expect(shown, route).toContain(route);
    if (who.name === "owner") expect(own).toHaveLength(4);
  });

  it("is a page of the area its place went to, or an area of its own", async () => {
    await use("fixture", "on");
    const answer = await mine(owner);
    expect(drawn(answer).Bookings?.at(-1)).toBe("Private lessons");
    expect(drawn(answer).Garden).toHaveLength(1);
  });

  it("goes by its own name when it is the one thing of its area", async () => {
    await use("fixture", "on");
    const answer = await mine(await account(ROLES[1]));
    const kilns = pagesOf(answer).filter((p) => routes([p]).includes("/x/studio.kiln"));
    expect(kilns.map((p) => p.label)).toEqual(["Kilns"]);
    expect(drawn(answer).Garden).toEqual(["Garden plots"]);
  });

  it("reads nothing more than the menu did", async () => {
    const counted = async (side: string) => {
      await use("fixture", side);
      const m = meterDatabase();
      await mine(owner, { db: m.db });
      return m.statements;
    };
    expect(await counted("on")).toBe(await counted("off"));
  });
});

describe("the switch and the shape", () => {
  it("is on for exactly 'on'", () => {
    expect(sideMenuSwitch({ COS_SIDE_MENU: "on" })).toBe(true);
    for (const value of [undefined, "", "off", "On", " on", "true", 1, true]) {
      expect(sideMenuSwitch({ COS_SIDE_MENU: value }), String(value)).toBe(false);
    }
  });

  it("is each business's own: one client's, or the deployment's, never reaches another", async () => {
    await use("fixture", "on");
    const database = databaseOf(db);
    const as = (client: string, sideMenu?: boolean) =>
      runInClientScope(
        { database, client, product: "fixture", ...(sideMenu === undefined ? {} : { sideMenu }) },
        sideMenuOn,
      );
    provideClientScope(new AsyncLocalStorage<ClientScope>(), { unscoped: "refuse" });
    try {
      expect(as("one", true)).toBe(true);
      expect(as("two")).toBe(false);
      expect(as("two", false)).toBe(false);
      expect(as("one", true)).toBe(true);
    } finally {
      provideClientScope(null);
    }
    expect(sideMenuOn()).toBe(true);
  });

  it("does nothing for a product without a side menu", async () => {
    await use("crm", "on");
    expect(await mine(owner)).not.toHaveProperty("side");
  });

  it("knows core's settings pages", () => {
    expect([...SIDE_SETTINGS].sort()).toEqual(Object.keys(CORE_SETTINGS).sort());
  });

  it("is read from a client's own product, and refused when it is not one", () => {
    const gym = structuredClone(PRODUCTS.gym) as Product;
    expect(parseBespokeProduct(gym)).toMatchObject({ id: "gym" });
    for (const sideMenu of [
      {},
      { ...gym.menu.sideMenu, areas: [{ key: "a" }] },
      { ...gym.menu.sideMenu, roles: { admin: { areas: [1], bar: [] } } },
      { ...gym.menu.sideMenu, settings: { back: "Back", groups: [{ label: "x", items: [{}] }] } },
    ]) {
      expect(parseBespokeProduct({ ...gym, menu: { ...gym.menu, sideMenu } })).toMatch(/side menu/);
    }
  });
});

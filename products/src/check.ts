// The product check (stage 81, ADR 1002; the menu's checks are stage 79's, ADR 1000): a product
// holds to what the release's packs really offer. Run by this package's tests over every pack in
// the repository (CI runs them), so a pack that renames or adds a screen fails the build until a
// product says where it goes. It must not be loosened to get a build through.
//
// What it refuses:
//   - a screen, list, saved view, core page, role key or record tab key that does not exist;
//   - a record page whose tabs share a label (U26), or that leaves out a tab key core or a covered
//     pack adds to it;
//   - anything held twice: in two tabs, a tab and Settings, or held and also left to search (U2);
//   - a menu naming a place the product does not have, or out of the places' order;
//   - slices (stage 86 Part B, ADR 1080) whose places do not exist, a place in two slices, or in
//     none and neither the landing place nor across (U2), a slice of more than five places (U29),
//     and settings filed under a place that is in a slice rather than under the slice;
//   - a side menu (ADR 2700, side-check.ts) past its limits, or that leaves out what a place holds;
//   - a menu naming a pack the product does not list, and a listed pack whose requirements the
//     product does not list;
//   - for each pack the product lists, a screen or list with a place, a set-up list or the pack's
//     settings that the menu neither holds nor names as left to search.
//   - a retired pack the release does not carry, one the product still lists, or one whose
//     requirements are neither listed nor retired (stage 81 step 4);
//   - setup that names what does not exist or may not be called (stage 91, setup-check.ts);
//   - a feature (stage 91 Part E) of a pack the product does not list, or that is not a
//     switchable part of that pack; a part both on and retired, or listed twice;
//   - a product with no demo dataset that is not on `DEMO_PENDING`, one on it that has one, and a
//     demo that names (`{ $setup }`) what is not a record entry of the product's setup (stage 91
//     Part G);
//   - a theme that is not one of the product themes (`PRODUCT_THEMES`: never a client's brand);
//   - a `build` that is not true or false (ADR 1420);
//   - a product with no scenario (`products/<id>/scenarios/*.test.ts`) that is not on
//     `SCENARIOS_PENDING`, and one on it that has one (stage 91 Part H);
// and `checkHistory` refuses a pack that leaves a product without being retired, and a released
// setup key reused for another kind or a released call changed, and a released part dropped
// without `retiredFeatures` (stage 91).
import { glossaryIssues } from "@composable-os/sdk/messages";
import { type Catalog, coreTabsOf, type PackFacts } from "./catalog.ts";
import { CORE_PAGES, CORE_ROLE_KEYS, CORE_SCREEN_KEYS } from "./core-pages.ts";
import { platformProblems } from "./platform-pages.ts";
import {
  GET_STARTED_SETTINGS,
  isProductTheme,
  itemRef,
  type Menu,
  type PlaceItem,
  PRODUCT_THEMES,
  type Product,
  sliceOfPlace,
  tabItems,
} from "./product.ts";
import { type SetupKind, setupEntryHash, setupKind, setupReferences } from "./setup.ts";
import { checkSetup } from "./setup-check.ts";
import { checkSideMenu, type SideFacts } from "./side-check.ts";

export interface ProductIssue {
  /** Where in the product: `places.classes.holds[2]`, `menus.staffmember`, `packs.bookings`. */
  path: string;
  message: string;
}

const PLACE_KEY_RE = /^[a-z][a-zA-Z0-9]{0,39}$/;
const ICON_RE = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;

/** The most places a slice's menu lists, besides its settings link (U29, ADR 1080). */
export const SLICE_PLACES_MAX = 5;

/**
 * What is wrong with a menu's slices (stage 86 Part B, ADR 1080): each slice a key, a label, an
 * icon and one to five places that exist; each place in exactly one slice, or the landing place,
 * or across (U2); and Settings → Your business filed by slice, never by a place inside one.
 */
export function checkSlices(menu: Menu): ProductIssue[] {
  const issues: ProductIssue[] = [];
  const issue = (path: string, message: string) => issues.push({ path, message });
  const placeKeys = new Set((menu.places ?? []).map((p) => p.key));
  if (menu.slices === undefined) {
    if (menu.landing !== undefined)
      issue("landing", "a landing place belongs to a menu with slices");
    if (menu.across !== undefined) issue("across", "places across belong to a menu with slices");
    return issues;
  }
  if (!Array.isArray(menu.slices)) {
    issue("slices", "slices are a list");
    return issues;
  }
  if (menu.slices.length === 0) issue("slices", "a menu with slices has at least one");
  /** Where each place sits, for U2. */
  const sits = new Map<string, string>();
  const sit = (key: string, where: string, at: string) => {
    if (!placeKeys.has(key)) {
      issue(at, `place "${key}" is not one of the product's places`);
      return;
    }
    const before = sits.get(key);
    if (before) issue(at, `place "${key}" is both in ${before} and here (U2, one way in)`);
    else sits.set(key, where);
  };
  if (menu.landing === undefined) issue("landing", "a menu with slices names its landing place");
  else sit(menu.landing, "landing", "landing");
  const sliceKeys = new Set<string>();
  for (const [i, slice] of menu.slices.entries()) {
    const at = `slices.${slice.key || i}`;
    if (!PLACE_KEY_RE.test(slice.key)) issue(at, `"${slice.key}" is not a slice key (camelCase)`);
    if (sliceKeys.has(slice.key)) issue(at, `slice "${slice.key}" is declared twice`);
    sliceKeys.add(slice.key);
    if (typeof slice.label !== "string" || !slice.label.trim()) issue(at, "a slice has a label");
    if (!ICON_RE.test(slice.icon)) issue(at, `"${slice.icon}" is not a lucide icon name`);
    if (slice.settingsLabel !== undefined && !slice.settingsLabel.trim()) {
      issue(at, "a settings link's label is words");
    }
    if (slice.places.length === 0) issue(at, "a slice holds at least one place");
    if (slice.places.length > SLICE_PLACES_MAX) {
      issue(
        at,
        `a slice lists ${SLICE_PLACES_MAX} places at most (U29), not ${slice.places.length}`,
      );
    }
    for (const key of slice.places) sit(key, `slice ${slice.key}`, at);
  }
  for (const key of menu.across ?? []) sit(key, "across", "across");
  for (const key of placeKeys) {
    if (!sits.has(key)) {
      issue(`places.${key}`, "a place is in a slice, or is the landing place, or is across (U2)");
    }
  }
  for (const key of Object.keys(menu.settings ?? {})) {
    if (sliceKeys.has(key)) continue;
    const where = sliceOfPlace(menu, key);
    if (where && where !== "across" && where !== "landing") {
      issue(
        `settings.${key}`,
        `place "${key}" is in slice ${where}: file its settings under the slice`,
      );
    }
  }
  return issues;
}

/** Whether Settings → Your business may file under `key`: a place's, or a slice's. */
function settingsKeyKnown(menu: Menu, placeKeys: ReadonlySet<string>, key: string): boolean {
  return placeKeys.has(key) || (menu.slices ?? []).some((s) => s.key === key);
}

/** `<pack>.<object>` → [pack, object], or null when malformed. */
function splitList(ref: string): [string, string] | null {
  const m = /^([a-z][a-z0-9]*)\.([a-z][a-z0-9]*)$/.exec(ref);
  return m ? [m[1] as string, m[2] as string] : null;
}

/** `<pack>/<key>` → [pack, key], or null when malformed. */
function splitScreen(ref: string): [string, string] | null {
  const m = /^([a-z][a-z0-9]*)\/([a-z][a-zA-Z0-9]*)$/.exec(ref);
  return m ? [m[1] as string, m[2] as string] : null;
}

/** Why an item does not exist in the catalog, or null when it does. */
function missing(item: PlaceItem, catalog: Catalog): string | null {
  if ("screen" in item) {
    const parts = splitScreen(item.screen);
    if (!parts) return `"${item.screen}" is not a screen reference (<pack>/<key>)`;
    const [pack, key] = parts;
    if (pack === "core") {
      return catalog.coreScreens.includes(key) ? null : `core has no screen "${key}"`;
    }
    const facts = catalog.packs[pack];
    if (!facts) return `no pack "${pack}" is carried (screen ${item.screen})`;
    return facts.screens[key] ? null : `pack ${pack} has no screen "${key}"`;
  }
  if ("list" in item) {
    const parts = splitList(item.list);
    if (!parts) return `"${item.list}" is not a list reference (<pack>.<object>)`;
    const [pack, object] = parts;
    const facts = catalog.packs[pack];
    if (!facts) return `no pack "${pack}" is carried (list ${item.list})`;
    if (!facts.objects[object]) return `pack ${pack} has no object "${object}"`;
    if (item.view !== undefined) {
      const view = facts.views[item.view];
      if (!view) return `pack ${pack} has no saved view "${item.view}"`;
      if (view.object !== item.list) {
        return `saved view ${pack}.${item.view} lists ${view.object}, not ${item.list}`;
      }
    }
    return null;
  }
  return catalog.corePages.includes(item.core) ? null : `core has no page "${item.core}"`;
}

/** What the side menu's check asks of the catalog. A pack not carried is the places' to say. */
const sideFacts = (catalog: Catalog): SideFacts => ({
  missing: (item) => (catalog.packs[packOf(item) ?? ""] ? missing(item, catalog) : null),
  missingField: (list, field) => {
    const [pack, object] = splitList(list) ?? ["", ""];
    if (!catalog.packs[pack]) return null;
    const own = catalog.packs[pack]?.objects[object]?.fields;
    const added = Object.values(catalog.packs).some(
      (facts) => facts.adds[list] && Object.hasOwn(facts.adds[list], field),
    );
    // The host's own field on what is published, a draft or not (ADR 0446).
    const host = field === "publishState" && catalog.packs[pack]?.objects[object]?.publishable;
    return added || host || (own && Object.hasOwn(own, field))
      ? null
      : `${list} has no field "${field}"`;
  },
  isDate: (list, field) => {
    const [pack, object] = splitList(list) ?? ["", ""];
    if (!catalog.packs[pack]) return true;
    const facts =
      catalog.packs[pack]?.objects[object]?.fields[field] ??
      Object.values(catalog.packs).find((p) => p.adds[list]?.[field])?.adds[list]?.[field];
    return facts?.type === "date" || facts?.type === "datetime";
  },
});

/** The pack an item is of, or null for a core page (`core/desk` is core's, not a pack's). */
function packOf(item: PlaceItem): string | null {
  if ("screen" in item) return item.screen.split("/")[0] ?? null;
  if ("list" in item) return item.list.split(".")[0] ?? null;
  return null;
}

/**
 * What is wrong with a menu's `without` (ADR 1440): each names one of the host's own pages, once,
 * and no place holds it.
 */
function withoutIssues(
  menu: Pick<Menu, "without">,
  catalog: Catalog,
  held: (id: string) => boolean,
): string[] {
  const issues: string[] = [];
  const seen = new Set<string>();
  for (const id of menu.without ?? []) {
    if (!catalog.corePages.includes(id)) issues.push(`core has no page "${id}"`);
    else if (held(id)) issues.push(`${id} is both held and left out`);
    if (seen.has(id)) issues.push(`${id} is left out twice`);
    seen.add(id);
  }
  return issues;
}

/** What a `leaves` entry names exists, or why not. */
function missingLeft(ref: string, catalog: Catalog): string | null {
  if (ref.includes("/")) return missing({ screen: ref }, catalog);
  return missing({ list: ref }, catalog);
}

/**
 * The products that ship with no demo dataset yet (stage 91 Part G, ADR 1160 decision 7). The
 * list only shrinks: a product leaves it in the change that gives it a demo (the check refuses a
 * product on it that has one), and a new product never joins it.
 */
export const DEMO_PENDING: readonly string[] = Object.freeze(["crm"]);

/**
 * The products that ship with no scenario yet (stage 91 Part H, ADR 1160 decision 7). Empty: the
 * gym and the CRM each have theirs. The list only shrinks, as `DEMO_PENDING` does: a new product
 * never joins it, so a product ships with at least one scenario.
 */
export const SCENARIOS_PENDING: readonly string[] = Object.freeze([]);

/** What is wrong with `product`'s scenarios against the scenario files the repository holds. */
function checkScenarios(product: Product, catalog: Catalog): ProductIssue[] {
  const files = Object.hasOwn(catalog.scenarios, product.id)
    ? (catalog.scenarios[product.id] ?? [])
    : [];
  const pending = SCENARIOS_PENDING.includes(product.id);
  if (files.length === 0 && !pending) {
    return [
      {
        path: "scenarios",
        message: `product ${product.id} has no scenario: add a test in products/${product.id}/scenarios/ that walks a day of the business (products/src/testing)`,
      },
    ];
  }
  if (files.length > 0 && pending) {
    return [
      {
        path: "scenarios",
        message: `product ${product.id} has a scenario: take it off SCENARIOS_PENDING (the list only shrinks)`,
      },
    ];
  }
  return [];
}

/** What is wrong with `product`'s demo against the datasets the release carries. */
function checkDemo(product: Product, catalog: Catalog): ProductIssue[] {
  const named = Object.hasOwn(catalog.demos, product.id) ? catalog.demos[product.id] : undefined;
  const pending = DEMO_PENDING.includes(product.id);
  if (!named) {
    return pending
      ? []
      : [
          {
            path: "demo",
            message: `product ${product.id} has no demo: add its dataset in products/${product.id}/demo/ and list it in the catalogue's demos, keyed by the product's id`,
          },
        ];
  }
  const issues: ProductIssue[] = [];
  if (pending) {
    issues.push({
      path: "demo",
      message: `product ${product.id} has a demo: take it off DEMO_PENDING (the list only shrinks)`,
    });
  }
  const records = new Set(
    (product.setup ?? []).filter((e) => setupKind(e) === "record").map((e) => e.key),
  );
  for (const key of named) {
    if (!records.has(key)) {
      issues.push({
        path: `demo.${key}`,
        message: `the demo names { $setup: "${key}" }, which is not a record entry of the product's setup`,
      });
    }
  }
  return issues;
}

/** Every problem with `product` against `catalog`; empty when it passes. */
export function checkProduct(product: Product, catalog: Catalog): ProductIssue[] {
  const issues: ProductIssue[] = [];
  const menu = product.menu;
  /** A menu names only packs the product lists. */
  const unlisted = (pack: string | null, at: string) => {
    if (pack && pack !== "core" && !listed.has(pack)) {
      issue(at, `names pack ${pack}, which the product does not list`);
    }
  };
  const listed = new Set(product.packs);
  const issue = (path: string, message: string) => issues.push({ path, message });

  // Whether it has Build is yes or no (ADR 1420); left out, it has.
  if (product.build !== undefined && typeof product.build !== "boolean") {
    issue("build", "is true or false: whether a business of this product has Build");
  }

  // Places: keys, labels, icons, and what each holds.
  const placeKeys = new Set<string>();
  /** Where each held thing is, for U2. A list is held once whatever view it opens on. */
  const heldAt = new Map<string, string>();
  const holdOnce = (key: string, what: string, path: string) => {
    const at = heldAt.get(key);
    if (at) issue(path, `${what} is held twice: here and at ${at} (U2, one way in)`);
    else heldAt.set(key, path);
  };
  const heldKey = (item: PlaceItem): string =>
    "list" in item ? `list ${item.list}${item.view ? `@${item.view}` : ""}` : itemRef(item);

  // Its glossary gives words only for the platform's terms, each for one and for other.
  for (const message of glossaryIssues(product.glossary)) issue("glossary", message);

  // Its theme is one of the product themes (a client's own brand never is: ADR 1041).
  if (product.theme !== undefined && !isProductTheme(product.theme)) {
    issue(
      "theme",
      `"${String(product.theme)}" is not a product theme (${PRODUCT_THEMES.join(", ")})`,
    );
  }

  if (menu.places.length === 0) issue("places", "a product has at least one place");
  for (const [i, place] of menu.places.entries()) {
    const at = `places.${place.key || i}`;
    if (!PLACE_KEY_RE.test(place.key)) issue(at, `"${place.key}" is not a place key (camelCase)`);
    if (placeKeys.has(place.key)) issue(at, `place "${place.key}" is declared twice`);
    placeKeys.add(place.key);
    if (!place.label.trim()) issue(at, "a place has a label");
    if (!ICON_RE.test(place.icon)) issue(at, `"${place.icon}" is not a lucide icon name`);
    if (place.group !== undefined && !place.group.trim()) issue(at, "a group heading is words");
    if (place.holds.length === 0) issue(at, "a place holds at least one tab");
    const labels = new Set<string>();
    for (const [t, tab] of place.holds.entries()) {
      const tabAt = `${at}.holds[${t}]`;
      const items = tabItems(tab);
      if ("parts" in tab && items.length === 0) issue(tabAt, "a tab of parts has at least one");
      if (tab.label !== undefined) {
        if (labels.has(tab.label)) issue(tabAt, `two tabs of ${place.key} are "${tab.label}"`);
        labels.add(tab.label);
      }
      for (const item of items) {
        const why = missing(item, catalog);
        if (why) issue(tabAt, why);
        unlisted(packOf(item), tabAt);
        holdOnce(heldKey(item), itemRef(item), tabAt);
      }
    }
  }

  // Menus: known roles, known places, in the places' order, each once.
  if (!menu.menus.admin) issue("menus", "a product gives the admin role a menu");
  const roleKeys = new Set([
    ...catalog.coreRoles,
    ...Object.values(catalog.packs).flatMap((p) => p.roles),
  ]);
  const order = menu.places.map((p) => p.key);
  for (const [role, keys] of Object.entries(menu.menus)) {
    const at = `menus.${role}`;
    if (!roleKeys.has(role)) issue(at, `no core or pack role has the key "${role}"`);
    if (keys.length === 0) issue(at, "a menu has at least one place");
    let last = -1;
    const seen = new Set<string>();
    for (const key of keys) {
      if (!placeKeys.has(key)) {
        issue(at, `the menu names place "${key}", which the product does not have`);
        continue;
      }
      if (seen.has(key)) issue(at, `the menu names place "${key}" twice`);
      seen.add(key);
      const index = order.indexOf(key);
      if (index < last) issue(at, `"${key}" is out of the places' order`);
      last = Math.max(last, index);
    }
  }

  issues.push(...checkSlices(menu));
  issues.push(...checkSideMenu(menu, sideFacts(catalog)));

  // A pack's suggested place keys onto this product's places.
  for (const [suggested, key] of Object.entries(menu.absorbs ?? {})) {
    const at = `absorbs.${suggested}`;
    if (!PLACE_KEY_RE.test(suggested)) issue(at, `"${suggested}" is not a place key`);
    if (!placeKeys.has(key)) issue(at, `maps onto place "${key}", which the product does not have`);
  }

  // Settings → Your business, by place.
  const settingsPacks = new Set<string>();
  for (const [key, held] of Object.entries(menu.settings ?? {})) {
    const at = `settings.${key}`;
    if (!settingsKeyKnown(menu, placeKeys, key)) {
      issue(at, `"${key}" is not one of the product's places or slices`);
    }
    for (const pack of held.packs ?? []) {
      unlisted(pack, at);
      const facts = catalog.packs[pack];
      if (!facts) issue(at, `no pack "${pack}" is carried`);
      else if (!facts.hasSettings) issue(at, `pack ${pack} has no settings`);
      if (settingsPacks.has(pack)) issue(at, `pack ${pack}'s settings are placed twice (U2)`);
      settingsPacks.add(pack);
    }
    for (const list of held.lists ?? []) {
      unlisted(list.split(".")[0] ?? null, at);
      const why = missing({ list }, catalog);
      if (why) issue(at, why);
      holdOnce(`list ${list}`, `list ${list}`, at);
    }
    for (const screen of held.screens ?? []) {
      unlisted(screen.split("/")[0] ?? null, at);
      const why = missing({ screen }, catalog);
      if (why) issue(at, why);
      holdOnce(`screen ${screen}`, `screen ${screen}`, at);
    }
  }

  // Settings → Platform: known pages, each once (ADR 1430).
  for (const problem of platformProblems(menu.platform)) issue("platform", problem);

  // What is left to search.
  const left = new Set<string>();
  for (const ref of menu.leaves ?? []) {
    const at = `leaves`;
    const why = missingLeft(ref, catalog);
    if (why) issue(at, why);
    if (left.has(ref)) issue(at, `${ref} is left twice`);
    left.add(ref);
  }

  // The host's own pages this kind of business does not have (ADR 1440).
  for (const issueOf of withoutIssues(menu, catalog, (id) => heldAt.has(`core ${id}`))) {
    issue("without", issueOf);
  }

  // Covered packs: everything that suggests a place, every set-up list and the settings.
  const covers = listed;
  const heldList = (ref: string) =>
    [...heldAt.keys()].some((k) => k === `list ${ref}` || k.startsWith(`list ${ref}@`));
  for (const ref of left) {
    const pack = ref.split(/[./]/)[0] as string;
    if (!covers.has(pack)) issue("leaves", `${ref} is not of a pack the product lists`);
    const isHeld = ref.includes("/") ? heldAt.has(`screen ${ref}`) : heldList(ref);
    if (isHeld) issue("leaves", `${ref} is both held and left to search`);
  }
  for (const pack of product.packs) {
    const at = `packs.${pack}`;
    const facts = catalog.packs[pack];
    if (!facts) {
      issue(at, `no pack "${pack}" is carried`);
      continue;
    }
    for (const [key, screen] of Object.entries(facts.screens)) {
      const ref = `${pack}/${key}`;
      if (screen.place && !heldAt.has(`screen ${ref}`) && !left.has(ref)) {
        issue(at, `screen ${ref} suggests a place and the product neither holds nor leaves it`);
      }
    }
    for (const [name, object] of Object.entries(facts.objects)) {
      const ref = `${pack}.${name}`;
      if ((object.place || object.settings) && !heldList(ref) && !left.has(ref)) {
        const what = object.settings ? "set-up list" : "list";
        issue(at, `${what} ${ref} has a place and the product neither holds nor leaves it`);
      }
    }
    if (facts.hasSettings && !settingsPacks.has(pack)) {
      issue(at, `pack ${pack}'s settings sit under no place`);
    }
    for (const required of facts.requires) {
      if (!listed.has(required)) {
        issue(at, `pack ${pack} requires ${required}, which the product does not list`);
      }
    }
  }

  // Retired packs (stage 81 step 4): carried, no longer listed, and with what they require kept.
  const retired = new Set(product.retired ?? []);
  for (const pack of retired) {
    const at = `retired.${pack}`;
    const facts = catalog.packs[pack];
    if (!facts) {
      issue(at, `no pack "${pack}" is carried`);
      continue;
    }
    if (listed.has(pack)) issue(at, `pack ${pack} is both listed and retired`);
    for (const required of facts.requires) {
      if (!listed.has(required) && !retired.has(required)) {
        issue(
          at,
          `retired pack ${pack} requires ${required}, which the product neither lists nor retires`,
        );
      }
    }
  }

  // Its own setup screen: words on every line, and a "Get started" item opens a list of a pack
  // the product lists.
  if (product.setupScreen !== undefined) {
    const screen = product.setupScreen;
    for (const key of ["title", "nameLabel", "nameMissing"] as const) {
      if (typeof screen[key] !== "string" || !screen[key].trim()) {
        issue(`setupScreen.${key}`, "a setup screen's words are words");
      }
    }
    const seen = new Set<string>();
    for (const item of screen.getStarted) {
      const at = `setupScreen.getStarted.${item.key}`;
      if (!PLACE_KEY_RE.test(item.key)) issue(at, `"${item.key}" is not a key (camelCase)`);
      if (seen.has(item.key)) issue(at, `item "${item.key}" is listed twice`);
      seen.add(item.key);
      if (!item.label.trim() || !item.in.trim()) issue(at, "an item says what to do and where");
      if ("list" in item.opens) {
        const why = missing({ list: item.opens.list }, catalog);
        if (why) issue(at, why);
        else unlisted(splitList(item.opens.list)?.[0] ?? null, at);
      } else if ("screen" in item.opens) {
        const why = missing({ screen: item.opens.screen }, catalog);
        if (why) issue(at, why);
        else unlisted(item.opens.screen.split("/")[0] ?? null, at);
      } else if ("settings" in item.opens) {
        if (!GET_STARTED_SETTINGS.includes(item.opens.settings)) {
          issue(at, `"${item.opens.settings}" is not a settings page an item opens`);
        }
      } else if (item.opens.import !== "person" && item.opens.import !== "organisation") {
        issue(at, "an import is of person or organisation");
      }
    }
    if (screen.starts) checkStarts(product, screen.starts, catalog, seen, issue);
  }

  // Record pages (step 9, U26): the keys that exist, each once, each label once; and every key a
  // covered pack or core adds to a page the product orders is ordered, so a pack that brings a new
  // tab fails the check until the product places it.
  for (const [object, tabs] of Object.entries(menu.recordTabs ?? {})) {
    const at = `recordTabs.${object}`;
    const known = catalog.recordTabKeys[object] ?? [];
    if (!known.length) issue(at, `no tab is offered on ${object}'s page`);
    if (tabs.length === 0) issue(at, "a record page has at least one tab");
    const seen = new Set<string>();
    const labels = new Set<string>();
    for (const tab of tabs) {
      if (!known.includes(tab.key)) {
        issue(at, `neither core nor a pack names the tab key "${tab.key}" on ${object}`);
      }
      if (seen.has(tab.key)) issue(at, `tab key "${tab.key}" is ordered twice`);
      seen.add(tab.key);
      if (!tab.label.trim()) issue(at, `tab "${tab.key}" has a label`);
      if (labels.has(tab.label)) issue(at, `two tabs are "${tab.label}" (U26)`);
      labels.add(tab.label);
    }
    const named = new Set<string>(coreTabsOf(catalog.packs, object));
    for (const pack of product.packs) {
      for (const key of catalog.packs[pack]?.recordTabs[object] ?? []) named.add(key);
    }
    for (const key of named) {
      if (!seen.has(key)) {
        issue(at, `tab key "${key}" is offered on ${object} and the product does not order it`);
      }
    }
  }

  issues.push(...checkFeatures(product, catalog));
  issues.push(...checkSetup(product, catalog));
  issues.push(...checkDemo(product, catalog));
  issues.push(...checkScenarios(product, catalog));
  return issues;
}

/**
 * What is wrong with `product`'s features (stage 91 Part E, ADR 1160): each pack one the product
 * lists (a retired feature's, one it lists or retired), each name a switchable part of it, each
 * once, and no part both on and retired.
 */
function checkFeatures(product: Product, catalog: Catalog): ProductIssue[] {
  const issues: ProductIssue[] = [];
  const listed = new Set(product.packs);
  const retiredPacks = new Set(product.retired ?? []);
  for (const [field, features] of [
    ["features", product.features],
    ["retiredFeatures", product.retiredFeatures],
  ] as const) {
    for (const [pack, parts] of Object.entries(features ?? {})) {
      const at = `${field}.${pack}`;
      const own = listed.has(pack) || (field === "retiredFeatures" && retiredPacks.has(pack));
      if (!own) {
        issues.push({
          path: at,
          message: `names pack ${pack}, which the product does not list`,
        });
        continue;
      }
      const declared = catalog.packs[pack]?.parts ?? {};
      const seen = new Set<string>();
      for (const part of parts) {
        if (seen.has(part)) issues.push({ path: at, message: `part ${part} is named twice` });
        seen.add(part);
        const facts = Object.hasOwn(declared, part) ? declared[part] : undefined;
        if (!facts) {
          const switchable = Object.entries(declared)
            .filter(([, p]) => p.switchable)
            .map(([name]) => name);
          issues.push({
            path: at,
            message: `pack ${pack} declares no part "${part}" (its switchable parts: ${switchable.join(", ") || "none"})`,
          });
        } else if (!facts.switchable) {
          issues.push({
            path: at,
            message: `part ${pack}.${part} is not switchable: it turns on beside the packs it needs, and a product never lists it`,
          });
        }
        if (field === "retiredFeatures" && product.features?.[pack]?.includes(part)) {
          issues.push({
            path: at,
            message: `part ${pack}.${part} is both turned on and retired`,
          });
        }
      }
    }
  }
  return issues;
}

/**
 * The ways a new business can start: words on each, entries that hold to what the packs offer (as
 * the product's setup does) and can run again, and Get started items the product has.
 */
function checkStarts(
  product: Product,
  starts: NonNullable<NonNullable<Product["setupScreen"]>["starts"]>,
  catalog: Catalog,
  items: ReadonlySet<string>,
  issue: (path: string, message: string) => void,
): void {
  if (!starts.label.trim()) issue("setupScreen.starts.label", "the question is words");
  if (starts.choices.length < 2) issue("setupScreen.starts", "a choice is of two or more");
  const seen = new Set<string>();
  for (const start of starts.choices) {
    const at = `setupScreen.starts.${start.key}`;
    if (!PLACE_KEY_RE.test(start.key)) issue(at, `"${start.key}" is not a key (camelCase)`);
    if (seen.has(start.key)) issue(at, `start "${start.key}" is listed twice`);
    seen.add(start.key);
    if (!start.label.trim() || !start.line.trim()) issue(at, "a start says its name and a line");
    for (const key of start.getStarted) {
      if (!items.has(key)) issue(at, `"${key}" is not an item of the Get started list`);
    }
    for (const entry of start.entries) {
      const where = `${at}.${entry.key}`;
      const { refs, seeds } = setupReferences(entry);
      if (refs.length || seeds.length) issue(where, "a start's entry refers to no other record");
      if ("call" in entry)
        issue(where, "a start sets settings and makes records: it calls nothing");
      if ("record" in entry && !entry.record.find) {
        issue(where, "a start's record says how to find it, so it is never made twice");
      }
    }
    for (const found of checkSetup({ ...product, setup: start.entries }, catalog)) {
      issue(found.path.replace(/^setup/, at), found.message);
    }
  }
}

/** A setup entry as a release shipped it: its kind and the hash of what it does. */
export interface ReleasedSetupEntry {
  kind: SetupKind;
  hash: string;
}

/** What releases have shipped of one product (`products/released.json`). */
export interface ReleasedProduct {
  /** Every pack it has listed: what a client of it may have installed. Only ever added to. */
  packs: readonly string[];
  /**
   * Every setup key it has shipped (stage 91), with the entry's kind and hash. A key is only ever
   * added; a record's or settings' hash follows the entry (an untouched copy follows it, Part C);
   * a call's never changes (a changed call is a new key).
   */
  setup: Readonly<Record<string, ReleasedSetupEntry>>;
  /**
   * Every switchable part it has turned on (stage 91 Part E), by pack: what a business of it may
   * have on. Only ever added to; a part the product drops is listed under `retiredFeatures`.
   */
  features?: Readonly<Record<string, readonly string[]>>;
}

/** What releases have shipped of each product, by id (`products/released.json`). */
export type Released = Readonly<Record<string, ReleasedProduct>>;

/**
 * What is wrong with `product` against what releases have shipped of it (stage 81 step 4, ADR
 * 1002; stage 91, ADR 1160):
 *   - a pack that was listed and is now in neither `packs` nor `retired` (a drop not marked so
 *     would leave it installed and no longer updated in every client that has it), and a pack
 *     listed or retired that the record does not have yet (it is added in the same change);
 *   - a setup key the record has under another kind, a released `call` whose input changed (a
 *     changed call is a new key: it never re-runs), a key the record does not have yet, and a
 *     record's or settings' hash the record does not have (it is updated in the same change, so a
 *     release's change to setup shows in `released.json`).
 *   - a part that was turned on and is now in neither `features` nor `retiredFeatures` (it would
 *     go off for every business that has it), and a part turned on or retired that the record
 *     does not have yet (it is added in the same change).
 * A setup key the product drops stays in the record: what it made stays with every business.
 */
export function checkHistory(product: Product, released: Released): ProductIssue[] {
  const issues: ProductIssue[] = [];
  const record = Object.hasOwn(released, product.id) ? released[product.id] : undefined;
  const before = record?.packs ?? [];
  const now = new Set([...product.packs, ...(product.retired ?? [])]);
  for (const pack of before) {
    if (!now.has(pack)) {
      issues.push({
        path: `packs.${pack}`,
        message: `pack ${pack} left the product without being retired: list it under retired, so every client that has it keeps it updated`,
      });
    }
  }
  for (const pack of now) {
    if (!before.includes(pack)) {
      issues.push({
        path: `packs.${pack}`,
        message: `pack ${pack} is not in products/released.json under ${product.id}: add it there (the record is only ever added to)`,
      });
    }
  }
  const partsBefore = record?.features ?? {};
  const partsNow = (pack: string) => [
    ...(product.features?.[pack] ?? []),
    ...(product.retiredFeatures?.[pack] ?? []),
  ];
  for (const [pack, parts] of Object.entries(partsBefore)) {
    for (const part of parts) {
      if (!partsNow(pack).includes(part)) {
        issues.push({
          path: `features.${pack}`,
          message: `part ${pack}.${part} left the product without being retired: list it under retiredFeatures, so every business that has it on keeps it`,
        });
      }
    }
  }
  for (const pack of new Set([
    ...Object.keys(product.features ?? {}),
    ...Object.keys(product.retiredFeatures ?? {}),
  ])) {
    for (const part of partsNow(pack)) {
      if (!(Object.hasOwn(partsBefore, pack) && partsBefore[pack]?.includes(part))) {
        issues.push({
          path: `features.${pack}`,
          message: `part ${pack}.${part} is not in products/released.json under ${product.id}.features.${pack}: add it there (the record is only ever added to)`,
        });
      }
    }
  }
  const shipped = record?.setup ?? {};
  for (const entry of product.setup ?? []) {
    const path = `setup.${entry.key}`;
    const kind = setupKind(entry);
    const hash = setupEntryHash(entry);
    const was = Object.hasOwn(shipped, entry.key) ? shipped[entry.key] : undefined;
    const line = `"${entry.key}": { "kind": "${kind}", "hash": "${hash}" }`;
    if (!was) {
      issues.push({
        path,
        message: `setup key ${entry.key} is not in products/released.json under ${product.id}.setup: add ${line}`,
      });
    } else if (was.kind !== kind) {
      issues.push({
        path,
        message: `setup key ${entry.key} was released as a ${was.kind} entry: a key is never reused for another kind, so give this entry a new key`,
      });
    } else if (was.hash !== hash) {
      issues.push({
        path,
        message:
          kind === "call"
            ? `setup call ${entry.key} changed since it was released: a call never runs again, so give the changed call a new key`
            : `setup entry ${entry.key} changed: set its hash in products/released.json to ${line}`,
      });
    }
  }
  return issues;
}

/**
 * What `cos deploy` holds a client repository's bespoke product to (stage 81 step 6, ADR 1002):
 * its `menu` in `product.ts`, against the packs the release carries (its `packs.json`: their ids,
 * as a client repository knows them) and the repository's own extensions (`own`: each one's facts,
 * read from its manifest at the deploy).
 *
 * It refuses what it can know there: a menu of the wrong shape (place keys, labels, icons, tabs;
 * role menus naming places it does not have, or one twice; absorbs and Settings naming other
 * places; record tabs with no label or one twice), a thing held twice, a pack the release does not
 * carry, and a menu that names a pack `packs` does not list and no own extension is. A role's menu
 * may give its own order of places. What an own extension's tabs name must exist in it. What a
 * carried pack's tabs name is held to the packs by the host, which shows of the menu only what is
 * installed and the caller may open (`places.mine`).
 */
export function checkBespokeProduct(
  product: Pick<Product, "packs" | "menu">,
  carried: readonly string[],
  own: Readonly<Record<string, PackFacts>> = {},
): ProductIssue[] {
  const issues: ProductIssue[] = [];
  const issue = (path: string, message: string) => issues.push({ path, message });
  const menu = product.menu;
  const carriedIds = new Set(carried);
  const ownIds = new Set(Object.keys(own));
  const named = new Set([...product.packs, ...ownIds]);
  // Core's pages and screens, and the own extensions' facts: what a menu item can be checked
  // against here.
  const catalog: Catalog = {
    packs: { ...own },
    corePages: Object.keys(CORE_PAGES),
    coreScreens: CORE_SCREEN_KEYS,
    coreRoles: CORE_ROLE_KEYS,
    recordTabKeys: {},
    operations: {},
    demos: {},
    scenarios: {},
  };
  const known = (pack: string | null, at: string, check: () => string | null) => {
    if (pack === null || pack === "core") {
      const why = check();
      if (why) issue(at, why);
      return;
    }
    if (!named.has(pack)) {
      issue(at, `names pack ${pack}, which product.ts does not list and no own extension is`);
      return;
    }
    if (ownIds.has(pack)) {
      const why = check();
      if (why) issue(at, why);
    }
  };

  for (const pack of product.packs) {
    if (!carriedIds.has(pack)) issue(`packs.${pack}`, `no pack "${pack}" is carried`);
  }

  const placeKeys = new Set<string>();
  const heldAt = new Map<string, string>();
  const holdOnce = (key: string, path: string) => {
    const at = heldAt.get(key);
    if (at) issue(path, `${key} is held twice: here and at ${at} (U2, one way in)`);
    else heldAt.set(key, path);
  };
  const places = Array.isArray(menu?.places) ? menu.places : [];
  if (places.length === 0) issue("places", "a product has at least one place");
  for (const [i, place] of places.entries()) {
    const at = `places.${place.key || i}`;
    if (!PLACE_KEY_RE.test(place.key)) issue(at, `"${place.key}" is not a place key (camelCase)`);
    if (placeKeys.has(place.key)) issue(at, `place "${place.key}" is declared twice`);
    placeKeys.add(place.key);
    if (typeof place.label !== "string" || !place.label.trim()) issue(at, "a place has a label");
    if (!ICON_RE.test(place.icon)) issue(at, `"${place.icon}" is not a lucide icon name`);
    if (!Array.isArray(place.holds) || place.holds.length === 0) {
      issue(at, "a place holds at least one tab");
      continue;
    }
    const labels = new Set<string>();
    for (const [t, tab] of place.holds.entries()) {
      const tabAt = `${at}.holds[${t}]`;
      const items = tabItems(tab);
      if ("parts" in tab && items.length === 0) issue(tabAt, "a tab of parts has at least one");
      if (tab.label !== undefined) {
        if (labels.has(tab.label)) issue(tabAt, `two tabs of ${place.key} are "${tab.label}"`);
        labels.add(tab.label);
      }
      for (const item of items) {
        known(packOf(item), tabAt, () => missing(item, catalog));
        holdOnce(
          "list" in item ? `list ${item.list}${item.view ? `@${item.view}` : ""}` : itemRef(item),
          tabAt,
        );
      }
    }
  }

  const menus = menu?.menus ?? {};
  if (!menus.admin) issue("menus", "a product gives the admin role a menu");
  // A bespoke menu is in its own order: each role's menu lists its places in the order it shows
  // them (`places.mine` follows it), so it is not held to the places' order as a shipped one is.
  for (const [role, keys] of Object.entries(menus)) {
    const at = `menus.${role}`;
    if (!/^[a-z][a-zA-Z0-9]*$/.test(role)) issue(at, `"${role}" is not a role key`);
    if (keys.length === 0) issue(at, "a menu has at least one place");
    const seen = new Set<string>();
    for (const key of keys) {
      if (!placeKeys.has(key)) {
        issue(at, `the menu names place "${key}", which the product does not have`);
        continue;
      }
      if (seen.has(key)) issue(at, `the menu names place "${key}" twice`);
      seen.add(key);
    }
  }

  for (const [suggested, key] of Object.entries(menu?.absorbs ?? {})) {
    const at = `absorbs.${suggested}`;
    if (!PLACE_KEY_RE.test(suggested)) issue(at, `"${suggested}" is not a place key`);
    if (!placeKeys.has(key)) issue(at, `maps onto place "${key}", which the product does not have`);
  }

  for (const [key, held] of Object.entries(menu?.settings ?? {})) {
    const at = `settings.${key}`;
    if (!settingsKeyKnown(menu, placeKeys, key)) {
      issue(at, `"${key}" is not one of the product's places or slices`);
    }
    for (const pack of held.packs ?? []) {
      known(pack, at, () => (own[pack]?.hasSettings ? null : `pack ${pack} has no settings`));
    }
    for (const list of held.lists ?? []) {
      known(list.split(".")[0] ?? null, at, () => missing({ list }, catalog));
      holdOnce(`list ${list}`, at);
    }
  }

  if (menu) issues.push(...checkSlices(menu));
  if (menu && places.length > 0) issues.push(...checkSideMenu(menu, sideFacts(catalog)));

  for (const problem of platformProblems(menu?.platform)) issue("platform", problem);

  for (const ref of menu?.leaves ?? []) {
    known(ref.split(/[./]/)[0] ?? null, "leaves", () => missingLeft(ref, catalog));
  }

  if (menu) {
    for (const issueOf of withoutIssues(menu, catalog, (id) => heldAt.has(`core ${id}`))) {
      issue("without", issueOf);
    }
  }

  for (const [object, tabs] of Object.entries(menu?.recordTabs ?? {})) {
    const at = `recordTabs.${object}`;
    if (tabs.length === 0) issue(at, "a record page has at least one tab");
    const keys = new Set<string>();
    const labels = new Set<string>();
    for (const tab of tabs) {
      if (keys.has(tab.key)) issue(at, `tab key "${tab.key}" is ordered twice`);
      keys.add(tab.key);
      if (typeof tab.label !== "string" || !tab.label.trim())
        issue(at, `tab "${tab.key}" has a label`);
      if (labels.has(tab.label)) issue(at, `two tabs are "${tab.label}" (U26)`);
      labels.add(tab.label);
    }
  }
  return issues;
}

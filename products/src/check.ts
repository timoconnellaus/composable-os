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
//   - (stage 86, ADR 1080) a place in no slice and not across, or in two (U2); a slice of more
//     than five places (U29); a slice home naming a Today item no carried pack (or the host)
//     declares, or a queue that is not a `work` object; a `log` object in a tab or in settings, a
//     `setup` object in a tab or in the settings across the business (U31), judged where the
//     object declares its role; a `partOf` child as a settings list (Part A; one stopgap allowed,
//     `PART_OF_IN_SETTINGS_FOR_NOW`); a slice label that is not a key of the product's message
//     file;
//   - a role's menu naming a slice, a place of a slice or a place across that is not there, or out
//     of the product's order;
//   - a menu naming a pack the product does not list, and a listed pack whose requirements the
//     product does not list;
//   - for each pack the product lists, a screen or list with a place, a set-up list or the pack's
//     settings that the menu neither holds nor names as left to search.
//   - a retired pack the release does not carry, one the product still lists, or one whose
//     requirements are neither listed nor retired (stage 81 step 4);
// and `checkHistory` refuses a pack that leaves a product without being retired.
import type { Catalog } from "./catalog.ts";
import { coreRecordSections } from "./core-pages.ts";
import { itemRef, type PlaceItem, type Product, tabItems } from "./product.ts";

export interface ProductIssue {
  /** Where in the product: `places.classes.holds[2]`, `menus.coach`, `packs.bookings`. */
  path: string;
  message: string;
}

const PLACE_KEY_RE = /^[a-z][a-zA-Z0-9]{0,39}$/;
const ICON_RE = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;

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

/** The pack an item is of, or null for a core page (`core/desk` is core's, not a pack's). */
function packOf(item: PlaceItem): string | null {
  if ("screen" in item) return item.screen.split("/")[0] ?? null;
  if ("list" in item) return item.list.split(".")[0] ?? null;
  return null;
}

/**
 * At most this many places of a slice in one person's menu, besides its home and its settings
 * link (U29; per role since the amendment of 2026-12-02: what one person sees, not what the
 * slice holds). The sidebar puts anything over under "More" (an addition's places, a pack role
 * with no menu of its own).
 */
export const MAX_MENU_PLACES = 5;

/** The role of the object a list names, or undefined (unknown, or a pack written before roles). */
function roleOfList(ref: string, catalog: Catalog): string | undefined {
  const parts = splitList(ref);
  if (!parts) return undefined;
  return catalog.packs[parts[0]]?.objects[parts[1]]?.role;
}

/**
 * `partOf` objects a product still holds as a settings list, because nothing else reaches them
 * yet (spec 86 Part A says a child is edited on its parent and has no settings list). A stopgap
 * that only shrinks: `ticketing.tickettype` leaves when stage 84 step 12's event editor holds
 * ticket types as its rows (products/gym/slices/events.ts). Never add to it to get a build
 * through; products.test.ts fails on an entry no product holds any more.
 */
export const PART_OF_IN_SETTINGS_FOR_NOW: readonly string[] = ["ticketing.tickettype"];

/** Whether a list names a `partOf` child (edited inside its parent). */
function partOfList(ref: string, catalog: Catalog): boolean {
  const parts = splitList(ref);
  return Boolean(parts && catalog.packs[parts[0]]?.objects[parts[1]]?.partOf);
}

/** Whether a list names a thing a person holds that has a queue for the ones in trouble. */
function heldQueue(ref: string, catalog: Catalog): boolean {
  const parts = splitList(ref);
  return Boolean(parts && catalog.packs[parts[0]]?.objects[parts[1]]?.held);
}

/** Why a slice home's number is not a Today item a carried pack or the host declares, or null. */
function missingTodayItem(ref: string, catalog: Catalog): string | null {
  if (ref.startsWith("host.")) {
    return catalog.hostTodayItems.includes(ref) ? null : `the host has no Today item "${ref}"`;
  }
  const m = /^([a-z][a-z0-9]*)\.([a-z][a-zA-Z0-9]*)$/.exec(ref);
  if (!m) return `"${ref}" is not a Today item reference (<pack>.<item> or host.<item>)`;
  const facts = catalog.packs[m[1] as string];
  if (!facts) return `no pack "${m[1]}" is carried (Today item ${ref})`;
  return facts.todayItems.includes(m[2] as string)
    ? null
    : `pack ${m[1]} declares no Today item "${m[2]}"`;
}

/** What a `leaves` entry names exists, or why not. */
function missingLeft(ref: string, catalog: Catalog): string | null {
  if (ref.includes("/")) return missing({ screen: ref }, catalog);
  return missing({ list: ref }, catalog);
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

  // Today, the slices and across (stage 86 Part B, ADR 1080): every place but the landing place in
  // exactly one slice or across (U2), at most five places in a slice (U29).
  const sliceOfPlace = new Map<string, string>();
  const place = (key: string, at: string, where: string) => {
    if (!placeKeys.has(key)) {
      issue(at, `names place "${key}", which the product does not have`);
      return;
    }
    if (key === menu.landing) {
      issue(at, `"${key}" is the landing place (Today): it is in no slice and not across`);
      return;
    }
    const before = sliceOfPlace.get(key);
    if (before) issue(at, `place "${key}" is in ${before} and in ${where} (U2, one way in)`);
    else sliceOfPlace.set(key, where);
  };
  if (!placeKeys.has(menu.landing)) {
    issue("landing", `the landing place "${menu.landing}" is not one of the product's places`);
  }
  if (menu.slices.length === 0) issue("slices", "a product has at least one slice");
  const sliceKeys = new Set<string>();
  const messages = product.messages ?? {};
  for (const [i, slice] of menu.slices.entries()) {
    const at = `slices.${slice.key || i}`;
    if (!PLACE_KEY_RE.test(slice.key)) issue(at, `"${slice.key}" is not a slice key (camelCase)`);
    if (sliceKeys.has(slice.key)) issue(at, `slice "${slice.key}" is declared twice`);
    sliceKeys.add(slice.key);
    if (!Object.hasOwn(messages, slice.label)) {
      issue(at, `its label "${slice.label}" is not a key of the product's message file`);
    }
    if (!ICON_RE.test(slice.icon)) issue(at, `"${slice.icon}" is not a lucide icon name`);
    if (slice.places.length === 0) issue(at, "a slice has at least one place");
    for (const key of slice.places) place(key, at, `slice ${slice.key}`);
    const home = slice.home;
    for (const number of home?.numbers ?? []) {
      const why = missingTodayItem(number, catalog);
      if (why) issue(`${at}.home`, why);
      else
        unlisted(number.startsWith("host.") ? null : (number.split(".")[0] ?? null), `${at}.home`);
    }
    if (home?.queue !== undefined) {
      const why = missing({ list: home.queue }, catalog);
      if (why) issue(`${at}.home`, why);
      else {
        unlisted(home.queue.split(".")[0] ?? null, `${at}.home`);
        // A work object's queue, or the ones in trouble of a thing a person holds (a
        // membership whose payment failed: ADR 1080, amended 2026-12-02).
        const role = roleOfList(home.queue, catalog);
        if (role !== undefined && role !== "work" && !heldQueue(home.queue, catalog)) {
          issue(
            `${at}.home`,
            `its queue ${home.queue} is a ${role} object: a home's queue is a work object's, or a held object's with a queue`,
          );
        }
      }
    }
    if (home?.screen !== undefined) {
      const why = missing({ screen: home.screen }, catalog);
      if (why) issue(`${at}.home`, why);
      unlisted(packOf({ screen: home.screen }), `${at}.home`);
    }
  }
  for (const key of menu.across) place(key, "across", "across");
  for (const key of placeKeys) {
    if (key !== menu.landing && !sliceOfPlace.has(key)) {
      issue(`places.${key}`, "the place is in no slice and not across (U2)");
    }
  }

  // Logs in no tab; set-up lists only in a slice's settings (U31, ADR 1080 decisions 4 and 6).
  // Read from each object's role: an object of a pack written before roles is not judged.
  for (const p of menu.places) {
    for (const [t, tab] of p.holds.entries()) {
      for (const item of tabItems(tab)) {
        if (!("list" in item)) continue;
        const role = roleOfList(item.list, catalog);
        if (role === "log") {
          issue(
            `places.${p.key}.holds[${t}]`,
            `${item.list} is a log: it shows on its parent and the person, never as a tab (U31)`,
          );
        }
        if (role === "setup") {
          issue(
            `places.${p.key}.holds[${t}]`,
            `${item.list} is set-up: it sits in its slice's settings, never as a tab (U31)`,
          );
        }
      }
    }
  }

  // Menus: known roles, known slices and places, in the product's order, each once.
  if (!menu.menus.admin) issue("menus", "a product gives the admin role a menu");
  const roleKeys = new Set([
    ...catalog.coreRoles,
    ...Object.values(catalog.packs).flatMap((p) => p.roles),
  ]);
  /** Each of `keys` is one of `known`, once, in `known`'s order. */
  const inOrder = (at: string, keys: readonly string[], known: readonly string[], what: string) => {
    let last = -1;
    const seen = new Set<string>();
    for (const key of keys) {
      const index = known.indexOf(key);
      if (index < 0) {
        issue(at, `the menu names ${what} "${key}", which is not there`);
        continue;
      }
      if (seen.has(key)) issue(at, `the menu names ${what} "${key}" twice`);
      seen.add(key);
      if (index < last) issue(at, `${what} "${key}" is out of the product's order`);
      last = Math.max(last, index);
    }
  };
  const sliceOrder = menu.slices.map((x) => x.key);
  for (const [role, roleMenu] of Object.entries(menu.menus)) {
    const at = `menus.${role}`;
    if (!roleKeys.has(role)) issue(at, `no core or pack role has the key "${role}"`);
    const slices = Array.isArray(roleMenu.slices) ? roleMenu.slices : Object.keys(roleMenu.slices);
    if (slices.length === 0 && roleMenu.across.length === 0) {
      issue(at, "a menu has at least one slice or place");
    }
    inOrder(at, slices, sliceOrder, "slice");
    if (!Array.isArray(roleMenu.slices)) {
      for (const [key, keys] of Object.entries(roleMenu.slices)) {
        const slice = menu.slices.find((x) => x.key === key);
        if (!slice) continue;
        if (keys.length === 0) issue(`${at}.${key}`, "a role sees at least one place of a slice");
        inOrder(`${at}.${key}`, keys, slice.places, `place of ${key}`);
      }
    }
    // The cap is what one person sees (U29, per role): a slice may hold more than five places
    // when no role sees more than five of them.
    for (const key of slices) {
      const slice = menu.slices.find((x) => x.key === key);
      if (!slice) continue;
      const sees = Array.isArray(roleMenu.slices)
        ? slice.places.length
        : new Set(roleMenu.slices[key] ?? []).size;
      if (sees > MAX_MENU_PLACES) {
        issue(
          `${at}.${key}`,
          `this role sees ${sees} places of ${key}: one person's menu of a slice holds at most ${MAX_MENU_PLACES} besides its home and its settings (U29). Put the rest in the slice's settings, or leave them out of this role's menu`,
        );
      }
    }
    inOrder(`${at}.across`, roleMenu.across, menu.across, "place across");
  }

  // The host's own Today items, each in a slice or across.
  for (const [key, slice] of Object.entries(menu.today ?? {})) {
    const at = `today.${key}`;
    if (!catalog.hostTodayItems.includes(key)) issue(at, `the host has no Today item "${key}"`);
    if (slice !== "across" && !sliceKeys.has(slice)) {
      issue(at, `"${slice}" is neither a slice of the product nor across`);
    }
  }

  // A pack's suggested place or slice keys onto this product's places and slices.
  for (const [suggested, key] of Object.entries(menu.absorbs ?? {})) {
    const at = `absorbs.${suggested}`;
    if (!PLACE_KEY_RE.test(suggested)) issue(at, `"${suggested}" is not a place key`);
    if (!placeKeys.has(key) && !sliceKeys.has(key)) {
      issue(at, `maps onto "${key}", which is neither a place nor a slice of the product`);
    }
  }

  // Settings → Your business, by slice, and across the business (General).
  const settingsPacks = new Set<string>();
  const settingsOf = [
    ...menu.slices.map((x) => ({ at: `slices.${x.key}.settings`, held: x.settings, slice: true })),
    { at: "settings", held: menu.settings, slice: false },
  ];
  for (const { at, held, slice } of settingsOf) {
    for (const pack of held?.packs ?? []) {
      unlisted(pack, at);
      const facts = catalog.packs[pack];
      if (!facts) issue(at, `no pack "${pack}" is carried`);
      else if (!facts.hasSettings) issue(at, `pack ${pack} has no settings`);
      if (settingsPacks.has(pack)) issue(at, `pack ${pack}'s settings are placed twice (U2)`);
      settingsPacks.add(pack);
    }
    for (const list of held?.lists ?? []) {
      unlisted(list.split(".")[0] ?? null, at);
      const why = missing({ list }, catalog);
      if (why) issue(at, why);
      holdOnce(`list ${list}`, `list ${list}`, at);
      const role = roleOfList(list, catalog);
      if (role === "log") {
        issue(at, `${list} is a log: it shows on its parent and the person, not in settings (U31)`);
      }
      if (role === "setup" && !slice) {
        issue(at, `${list} is set-up: it sits in its slice's settings (U31)`);
      }
      if (partOfList(list, catalog) && !PART_OF_IN_SETTINGS_FOR_NOW.includes(list)) {
        issue(
          at,
          `${list} is part of its parent: it is edited on its parent, never as a settings list (spec 86 Part A)`,
        );
      }
    }
    for (const screen of held?.screens ?? []) {
      unlisted(packOf({ screen }), at);
      const why = missing({ screen }, catalog);
      if (why) issue(at, why);
      holdOnce(`screen ${screen}`, `screen ${screen}`, at);
    }
  }

  // What is left to search.
  const left = new Set<string>();
  for (const ref of menu.leaves ?? []) {
    const at = `leaves`;
    const why = missingLeft(ref, catalog);
    if (why) issue(at, why);
    if (left.has(ref)) issue(at, `${ref} is left twice`);
    left.add(ref);
  }

  // Covered packs: everything that suggests a place, every set-up list and the settings.
  const covers = listed;
  // A slice home's queue is a way in to its list ("See all"), though not a tab.
  const queues = new Set(menu.slices.flatMap((x) => (x.home?.queue ? [x.home.queue] : [])));
  const heldList = (ref: string) =>
    queues.has(ref) ||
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
      issue(at, `pack ${pack}'s settings sit in no slice's settings`);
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
    const named = new Set<string>(coreRecordSections(object).map((section) => section.tab));
    for (const pack of product.packs) {
      for (const key of catalog.packs[pack]?.recordTabs[object] ?? []) named.add(key);
    }
    for (const key of named) {
      if (!seen.has(key)) {
        issue(at, `tab key "${key}" is offered on ${object} and the product does not order it`);
      }
    }
  }

  return issues;
}

/**
 * Every pack each product has listed in a release (`products/released.json`): what a client of it
 * may have installed. Kept in the repository and only ever added to.
 */
export type ReleasedPacks = Readonly<Record<string, readonly string[]>>;

/**
 * What is wrong with `product` against the packs it has listed before (stage 81 step 4, ADR 1002):
 * a pack that was listed and is now in neither `packs` nor `retired` (a drop not marked so would
 * leave it installed and no longer updated in every client that has it), and a pack listed or
 * retired that the record does not have yet (it is added in the same change).
 */
export function checkHistory(product: Product, released: ReleasedPacks): ProductIssue[] {
  const issues: ProductIssue[] = [];
  const before = Object.hasOwn(released, product.id) ? (released[product.id] ?? []) : [];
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
  return issues;
}

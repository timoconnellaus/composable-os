// The preset check (stage 79, ADR 1000): a preset holds to what the release's packs really offer.
// Run by this package's tests over every pack in the repository (CI runs them), so a pack that
// renames or adds a screen fails the build until a preset says where it goes. It must not be
// loosened to get a build through (the spec's Risks).
//
// What it refuses:
//   - a screen, list, saved view, core page, role key or record tab key that does not exist;
//   - a record page whose tabs share a label (U26), or that leaves out a tab key core or a covered
//     pack adds to it;
//   - anything held twice: in two tabs, a tab and Settings, or held and also left to search (U2);
//   - a menu naming a place the preset does not have, or out of the places' order;
//   - for each pack the preset covers, a screen or list with a place, a set-up list or the pack's
//     settings that the preset neither holds nor names as left to search.
import type { Catalog } from "./catalog.ts";
import { coreRecordSections } from "./core-pages.ts";
import { itemRef, type PlaceItem, type Preset, tabItems } from "./preset.ts";

export interface PresetIssue {
  /** Where in the preset: `places.classes.holds[2]`, `menus.coach`. */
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

/** What a `leaves` entry names exists, or why not. */
function missingLeft(ref: string, catalog: Catalog): string | null {
  if (ref.includes("/")) return missing({ screen: ref }, catalog);
  return missing({ list: ref }, catalog);
}

/** Every problem with `preset` against `catalog`; empty when it passes. */
export function checkPreset(preset: Preset, catalog: Catalog): PresetIssue[] {
  const issues: PresetIssue[] = [];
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

  if (preset.places.length === 0) issue("places", "a preset has at least one place");
  for (const [i, place] of preset.places.entries()) {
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
        holdOnce(heldKey(item), itemRef(item), tabAt);
      }
    }
  }

  // Menus: known roles, known places, in the places' order, each once.
  if (!preset.menus.admin) issue("menus", "a preset gives the admin role a menu");
  const roleKeys = new Set([
    ...catalog.coreRoles,
    ...Object.values(catalog.packs).flatMap((p) => p.roles),
  ]);
  const order = preset.places.map((p) => p.key);
  for (const [role, keys] of Object.entries(preset.menus)) {
    const at = `menus.${role}`;
    if (!roleKeys.has(role)) issue(at, `no core or pack role has the key "${role}"`);
    if (keys.length === 0) issue(at, "a menu has at least one place");
    let last = -1;
    const seen = new Set<string>();
    for (const key of keys) {
      if (!placeKeys.has(key)) {
        issue(at, `the menu names place "${key}", which the preset does not have`);
        continue;
      }
      if (seen.has(key)) issue(at, `the menu names place "${key}" twice`);
      seen.add(key);
      const index = order.indexOf(key);
      if (index < last) issue(at, `"${key}" is out of the places' order`);
      last = Math.max(last, index);
    }
  }

  // A pack's suggested place keys onto this preset's places.
  for (const [suggested, key] of Object.entries(preset.absorbs ?? {})) {
    const at = `absorbs.${suggested}`;
    if (!PLACE_KEY_RE.test(suggested)) issue(at, `"${suggested}" is not a place key`);
    if (!placeKeys.has(key)) issue(at, `maps onto place "${key}", which the preset does not have`);
  }

  // Settings → Your business, by place.
  const settingsPacks = new Set<string>();
  for (const [key, held] of Object.entries(preset.settings ?? {})) {
    const at = `settings.${key}`;
    if (!placeKeys.has(key)) issue(at, `place "${key}" is not one of the preset's places`);
    for (const pack of held.packs ?? []) {
      const facts = catalog.packs[pack];
      if (!facts) issue(at, `no pack "${pack}" is carried`);
      else if (!facts.hasSettings) issue(at, `pack ${pack} has no settings`);
      if (settingsPacks.has(pack)) issue(at, `pack ${pack}'s settings are placed twice (U2)`);
      settingsPacks.add(pack);
    }
    for (const list of held.lists ?? []) {
      const why = missing({ list }, catalog);
      if (why) issue(at, why);
      holdOnce(`list ${list}`, `list ${list}`, at);
    }
  }

  // What is left to search.
  const left = new Set<string>();
  for (const ref of preset.leaves ?? []) {
    const at = `leaves`;
    const why = missingLeft(ref, catalog);
    if (why) issue(at, why);
    if (left.has(ref)) issue(at, `${ref} is left twice`);
    left.add(ref);
  }

  // Covered packs: everything that suggests a place, every set-up list and the settings.
  const covers = new Set(preset.covers);
  const heldList = (ref: string) =>
    [...heldAt.keys()].some((k) => k === `list ${ref}` || k.startsWith(`list ${ref}@`));
  for (const ref of left) {
    const pack = ref.split(/[./]/)[0] as string;
    if (!covers.has(pack)) issue("leaves", `${ref} is not of a pack the preset covers`);
    const isHeld = ref.includes("/") ? heldAt.has(`screen ${ref}`) : heldList(ref);
    if (isHeld) issue("leaves", `${ref} is both held and left to search`);
  }
  for (const pack of preset.covers) {
    const at = `covers.${pack}`;
    const facts = catalog.packs[pack];
    if (!facts) {
      issue(at, `no pack "${pack}" is carried`);
      continue;
    }
    for (const [key, screen] of Object.entries(facts.screens)) {
      const ref = `${pack}/${key}`;
      if (screen.place && !heldAt.has(`screen ${ref}`) && !left.has(ref)) {
        issue(at, `screen ${ref} suggests a place and the preset neither holds nor leaves it`);
      }
    }
    for (const [name, object] of Object.entries(facts.objects)) {
      const ref = `${pack}.${name}`;
      if ((object.place || object.settings) && !heldList(ref) && !left.has(ref)) {
        const what = object.settings ? "set-up list" : "list";
        issue(at, `${what} ${ref} has a place and the preset neither holds nor leaves it`);
      }
    }
    if (facts.hasSettings && !settingsPacks.has(pack)) {
      issue(at, `pack ${pack}'s settings sit under no place`);
    }
  }

  // Record pages (step 9, U26): the keys that exist, each once, each label once; and every key a
  // covered pack or core adds to a page the preset orders is ordered, so a pack that brings a new
  // tab fails the check until the preset places it.
  for (const [object, tabs] of Object.entries(preset.recordTabs ?? {})) {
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
    for (const pack of preset.covers) {
      for (const key of catalog.packs[pack]?.recordTabs[object] ?? []) named.add(key);
    }
    for (const key of named) {
      if (!seen.has(key)) {
        issue(at, `tab key "${key}" is offered on ${object} and the preset does not order it`);
      }
    }
  }

  return issues;
}

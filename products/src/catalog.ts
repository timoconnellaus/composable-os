// What a product may name (stage 79, ADR 1000): the facts of every pack a release carries, and core's
// own pages, screens and roles. The check (check.ts) holds a product to a catalog; the test builds
// the catalog from every pack in the repository, which is what a release carries
// (`releasePacks`, packages/product).
import type { ExtensionManifest } from "@composable-os/sdk";
import {
  CORE_PAGES,
  CORE_RECORD_SECTIONS,
  CORE_ROLE_KEYS,
  CORE_SCREEN_KEYS,
  coreRecordSections,
  HOST_TODAY_ITEMS,
} from "./core-pages.ts";
import { roleOf } from "./slices.ts";

/** What one pack offers that a product may name. */
export interface PackFacts {
  /** Its staff screens by key, with the place each suggests (none: a record screen only). */
  screens: Record<string, { place?: string }>;
  /**
   * Its objects by name: `settings` for a set-up list (Settings → Your business: a `setup`
   * object, or one written before roles that says `navigation: "settings"`), the place a list
   * suggests, its role (ADR 1080; none from a pack written before roles) and `held` for a thing
   * a person holds that has a queue for the ones in trouble (`heldBy` with a `queue`), and
   * `partOf` for a child edited inside its parent (spec 86 Part A). An object
   * with neither a place nor settings is reached by links and search only.
   */
  objects: Record<
    string,
    {
      settings: boolean;
      place?: string;
      role?: string;
      held?: boolean;
      /** The relation to the parent it is part of (`partOf`): edited inside its parent. */
      partOf?: string;
    }
  >;
  /** The keys of its Today items (`todayItems`), without the pack's id. */
  todayItems: string[];
  /** Its saved views by key, with the object (`<pack>.<object>` or a core one) each lists. */
  views: Record<string, { object: string }>;
  /** The pack role keys it declares (ADR 0990). */
  roles: string[];
  /** It has typed settings, edited under the place its `settingsPlace` names. */
  hasSettings: boolean;
  /** The packs it requires (`requires` in its manifest): a product listing it lists them too. */
  requires: string[];
  /**
   * The record-page tab keys it adds sections to, by the object whose page it is (`person`,
   * `<pack>.<object>`): its record tabs, its panels that name a tab, and its record screens.
   */
  recordTabs: Record<string, string[]>;
}

export interface Catalog {
  packs: Record<string, PackFacts>;
  /** Core's own pages a menu may hold (`CORE_PAGES`). */
  corePages: readonly string[];
  /** Core's own staff screens, by key: held as `core/<key>`. */
  coreScreens: readonly string[];
  /** Core's roles (`admin`, `member`, `viewer`). */
  coreRoles: readonly string[];
  /**
   * The record-page tab keys there are, by object (step 9): those core's own sections name (a
   * person's, an organisation's) and those packs name. A menu orders and labels only these.
   */
  recordTabKeys: Record<string, readonly string[]>;
  /** The host's own Today items (`host.<item>`). */
  hostTodayItems: readonly string[];
}

/** A pack's facts, read from its manifest (`toManifest(extension)`). */
export function packFacts(manifest: ExtensionManifest): PackFacts {
  const objects: PackFacts["objects"] = {};
  for (const [name, object] of Object.entries(manifest.objects)) {
    const role = roleOf(object);
    objects[name] = {
      settings: role === undefined ? object.navigation === "settings" : role === "setup",
      ...(object.place ? { place: object.place.key } : {}),
      ...(role === undefined ? {} : { role }),
      ...(object.heldBy && object.queue ? { held: true } : {}),
      ...(object.partOf ? { partOf: object.partOf } : {}),
    };
  }
  const screens: PackFacts["screens"] = {};
  for (const [key, screen] of Object.entries(manifest.screens ?? {})) {
    screens[key] = screen.place ? { place: screen.place.key } : {};
  }
  const views: PackFacts["views"] = {};
  for (const [key, view] of Object.entries(manifest.views)) views[key] = { object: view.object };
  const recordTabs: PackFacts["recordTabs"] = {};
  const names = (on: string, tab: string | undefined) => {
    if (tab === undefined) return;
    const keys = recordTabs[on] ?? [];
    if (!keys.includes(tab)) keys.push(tab);
    recordTabs[on] = keys;
  };
  for (const entry of Object.values(manifest.recordTabs)) names(entry.on, entry.tab);
  for (const entry of Object.values(manifest.recordPanels)) names(entry.on, entry.tab);
  for (const screen of Object.values(manifest.screens ?? {})) {
    if (screen.record) names(screen.record.object, screen.record.tab);
  }
  return {
    screens,
    objects,
    views,
    roles: Object.keys(manifest.roles),
    hasSettings: Object.keys(manifest.settings).length > 0,
    requires: [...(manifest.requires ?? [])],
    recordTabs,
    todayItems: Object.keys(manifest.todayItems ?? {}),
  };
}

/** The catalog of a set of packs, with core's own pages, screens and roles. */
export function catalogOf(manifests: readonly ExtensionManifest[]): Catalog {
  const packs = Object.fromEntries(manifests.map((m) => [m.id, packFacts(m)]));
  const recordTabKeys: Record<string, string[]> = {};
  const add = (object: string, key: string) => {
    const keys = recordTabKeys[object] ?? [];
    if (!keys.includes(key)) keys.push(key);
    recordTabKeys[object] = keys;
  };
  for (const object of ["person", "organisation"] as const) {
    for (const section of CORE_RECORD_SECTIONS[object]) add(object, section.tab);
  }
  for (const facts of Object.values(packs)) {
    for (const [object, keys] of Object.entries(facts.recordTabs)) {
      for (const section of coreRecordSections(object)) add(object, section.tab);
      for (const key of keys) add(object, key);
    }
  }
  return {
    packs,
    corePages: Object.keys(CORE_PAGES),
    coreScreens: CORE_SCREEN_KEYS,
    coreRoles: CORE_ROLE_KEYS,
    recordTabKeys,
    hostTodayItems: HOST_TODAY_ITEMS,
  };
}

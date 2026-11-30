// What a preset may name (stage 79, ADR 1000): the facts of every pack a release carries, and core's
// own pages, screens and roles. The check (check.ts) holds a preset to a catalog; the test builds
// the catalog from every pack in the repository, which is what a release carries
// (`releasePacks`, packages/product).
import type { ExtensionManifest } from "@composable-os/sdk";
import { CORE_PAGES, CORE_ROLE_KEYS, CORE_SCREEN_KEYS } from "./core-pages.ts";

/** What one pack offers that a preset may name. */
export interface PackFacts {
  /** Its staff screens by key, with the place each suggests (none: a record screen only). */
  screens: Record<string, { place?: string }>;
  /**
   * Its objects by name: `settings` for a set-up list (Settings → Your business), and the place
   * a list suggests. An object with neither is reached by links and search only.
   */
  objects: Record<string, { settings: boolean; place?: string }>;
  /** Its saved views by key, with the object (`<pack>.<object>` or a core one) each lists. */
  views: Record<string, { object: string }>;
  /** The pack role keys it declares (ADR 0990). */
  roles: string[];
  /** It has typed settings, edited under the place its `settingsPlace` names. */
  hasSettings: boolean;
}

export interface Catalog {
  packs: Record<string, PackFacts>;
  /** Core's own pages a preset may hold (`CORE_PAGES`). */
  corePages: readonly string[];
  /** Core's own staff screens, by key: held as `core/<key>`. */
  coreScreens: readonly string[];
  /** Core's roles (`admin`, `member`, `viewer`). */
  coreRoles: readonly string[];
  /**
   * The record-page tab keys packs name, by object (step 9). Empty until a pack names one, so a
   * preset that orders a tab key fails the check until a pack offers it.
   */
  recordTabKeys: Record<string, readonly string[]>;
}

/** A pack's facts, read from its manifest (`toManifest(extension)`). */
export function packFacts(manifest: ExtensionManifest): PackFacts {
  const objects: PackFacts["objects"] = {};
  for (const [name, object] of Object.entries(manifest.objects)) {
    objects[name] = {
      settings: object.navigation === "settings",
      ...(object.place ? { place: object.place.key } : {}),
    };
  }
  const screens: PackFacts["screens"] = {};
  for (const [key, screen] of Object.entries(manifest.screens ?? {})) {
    screens[key] = screen.place ? { place: screen.place.key } : {};
  }
  const views: PackFacts["views"] = {};
  for (const [key, view] of Object.entries(manifest.views)) views[key] = { object: view.object };
  return {
    screens,
    objects,
    views,
    roles: Object.keys(manifest.roles),
    hasSettings: Object.keys(manifest.settings).length > 0,
  };
}

/** The catalog of a set of packs, with core's own pages, screens and roles. */
export function catalogOf(manifests: readonly ExtensionManifest[]): Catalog {
  return {
    packs: Object.fromEntries(manifests.map((m) => [m.id, packFacts(m)])),
    corePages: Object.keys(CORE_PAGES),
    coreScreens: CORE_SCREEN_KEYS,
    coreRoles: CORE_ROLE_KEYS,
    recordTabKeys: {},
  };
}

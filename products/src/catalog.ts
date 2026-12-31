// What a product may name (stage 79, ADR 1000): the facts of every pack a release carries, and core's
// own pages, screens and roles. The check (check.ts) holds a product to a catalog; the test builds
// the catalog from every pack in the repository, which is what a release carries
// (`releasePacks`, packages/product).
import type { ExtensionManifest, FieldManifest } from "@composable-os/sdk";
import {
  CORE_PAGES,
  CORE_ROLE_KEYS,
  CORE_SCREEN_KEYS,
  coreRecordSections,
  placedRecordSections,
} from "./core-pages.ts";
import type { OperationFacts } from "./setup.ts";

/** What a product's setup may write to a field (stage 91 Part B). */
export interface FieldFacts {
  type: string;
  /** A relation's object: `<pack>.<object>`, or a core one (`person`). */
  to?: string;
  /** A new record needs a value (it is required and has no default). */
  needed?: true;
  /** Computed or kept by the pack's own code: never written by setup (a formula, a read-only field). */
  computed?: true;
  /** A select's or multi-select's option values, when the list is fixed (not `editableOptions`). */
  options?: string[];
}

/** One of a pack's typed settings, for setup's `settings` entries. */
export interface SettingFacts {
  type: "text" | "number" | "boolean" | "select";
  options?: string[];
  min?: number;
  max?: number;
}

/** What one pack offers that a product may name. */
export interface PackFacts {
  /** Its staff screens by key, with the place each suggests (none: a record screen only). */
  screens: Record<string, { place?: string }>;
  /**
   * Its objects by name: `settings` for a set-up list (Settings → Your business), and the place
   * a list suggests. An object with neither is reached by links and search only.
   */
  objects: Record<
    string,
    {
      settings: boolean;
      place?: string;
      /** Its fields by name (stage 91, setup's values). */
      fields: Record<string, FieldFacts>;
      /** Its seed records' keys (ADR 0100), for setup's `seed` and `$seed`. */
      seeds: string[];
      /** Each is a draft or published: the host keeps its `publishState`. */
      publishable?: true;
    }
  >;
  /** Fields it adds to other packs' or core's objects, by object (`<pack>.<object>`, `person`). */
  adds: Record<string, Record<string, FieldFacts>>;
  /** Its typed settings by key (stage 91, setup's `settings` entries). */
  settings: Record<string, SettingFacts>;
  /** Its tools, called as `x.<pack>.<tool>` (stage 91, setup's `call` entries). */
  tools: Record<string, OperationFacts>;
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
  /**
   * The tabs core's own sections are in on the pages of its objects that lay theirs out
   * (`recordPage`, ADR 1880), by object. An object not here has core's own.
   */
  coreTabs?: Record<string, string[]>;
  /**
   * Its declared parts by name (stage 78 step 5, ADR 1130): whether the product may switch each
   * on (`Product.features`, stage 91 Part E).
   */
  parts: Record<string, { switchable: boolean }>;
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
  /**
   * Core's operations by name (stage 91, setup's `call` entries): the registry the release
   * carries (`coreRegistry.list()`), read where the check runs. Packs' tools are in `packs`.
   */
  operations: Record<string, OperationFacts>;
  /**
   * The demo datasets the release carries, by the id of the product each is the demo of (stage 91
   * Part G), with the setup keys its steps name (`{ $setup }`): `@composable-os/demo-data`'s
   * `demoSetupKeys()`, read where the check runs.
   */
  demos: Readonly<Record<string, readonly string[]>>;
  /**
   * Each product's scenarios (stage 91 Part H): the test files in `products/<id>/scenarios/`, by
   * product id, read from the repository where the check runs.
   */
  scenarios: Readonly<Record<string, readonly string[]>>;
}

/** A field's facts for setup. */
function fieldFacts(field: FieldManifest): FieldFacts {
  return {
    type: field.type,
    ...(field.to ? { to: field.to } : {}),
    ...(field.required && field.default === undefined && !field.defaultSetting
      ? { needed: true as const }
      : {}),
    ...(field.type === "formula" || field.readOnly ? { computed: true as const } : {}),
    // An admin may add options to an editable select (and setup may, with `fieldOptions.add`):
    // only a fixed list is checked.
    ...(field.options && !field.editableOptions
      ? { options: field.options.map((o) => o.value) }
      : {}),
  };
}

/** An operation as the registry has it, for `catalogOf`. */
export interface CarriedOperation {
  name: string;
  risk: string;
  hostInternal?: boolean | undefined;
  toolOnly?: boolean | undefined;
  deskOnly?: boolean | undefined;
}

/** A pack's facts, read from its manifest (`toManifest(extension)`). */
export function packFacts(manifest: ExtensionManifest): PackFacts {
  const objects: PackFacts["objects"] = {};
  for (const [name, object] of Object.entries(manifest.objects)) {
    objects[name] = {
      settings: object.navigation === "settings",
      ...(object.place ? { place: object.place.key } : {}),
      fields: Object.fromEntries(
        Object.entries(object.fields).map(([key, field]) => [key, fieldFacts(field)]),
      ),
      seeds: Object.keys(object.seed ?? {}),
      ...(object.publishable ? { publishable: true as const } : {}),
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
  const coreTabs: Record<string, string[]> = {};
  for (const [name, object] of Object.entries(manifest.objects)) {
    if (!object.recordPage) continue;
    const full = `${manifest.id}.${name}`;
    coreTabs[full] = [
      ...new Set(placedRecordSections(full, object.recordPage.tabs).map((s) => s.tab)),
    ];
  }
  const adds: PackFacts["adds"] = {};
  for (const [on, fields] of Object.entries(manifest.fields)) {
    adds[on] = Object.fromEntries(
      Object.entries(fields).map(([key, field]) => [key, fieldFacts(field)]),
    );
  }
  const settings: PackFacts["settings"] = {};
  for (const [key, setting] of Object.entries(manifest.settings)) {
    settings[key] = {
      type: setting.type,
      ...(setting.options ? { options: setting.options.map((o) => o.value) } : {}),
      ...(setting.min !== undefined ? { min: setting.min } : {}),
      ...(setting.max !== undefined ? { max: setting.max } : {}),
    };
  }
  const tools: PackFacts["tools"] = {};
  for (const [key, tool] of Object.entries(manifest.tools)) tools[key] = { risk: tool.risk };
  return {
    screens,
    objects,
    adds,
    settings,
    tools,
    views,
    roles: Object.keys(manifest.roles),
    hasSettings: Object.keys(manifest.settings).length > 0,
    requires: [...(manifest.requires ?? [])],
    recordTabs,
    ...(Object.keys(coreTabs).length ? { coreTabs } : {}),
    parts: Object.fromEntries(
      Object.entries(manifest.parts ?? {}).map(([name, part]) => [
        name,
        { switchable: part.switchable === true },
      ]),
    ),
  };
}

/** The tabs core's own sections are in on `object`'s page: its pack's say (ADR 1880), or core's. */
export function coreTabsOf(
  packs: Readonly<Record<string, PackFacts>>,
  object: string,
): readonly string[] {
  return (
    packs[object.split(".")[0] ?? ""]?.coreTabs?.[object] ??
    // A section that needs something a pack brings is in the pack's own tab, so it adds none.
    coreRecordSections(object)
      .filter((section) => !section.needs)
      .map((section) => section.tab)
  );
}

/**
 * The catalog of a set of packs, with core's own pages, screens and roles, core's operations
 * (`coreRegistry.list()`; `@composable-os/core` depends on this package, so the caller passes them)
 * the demo datasets the release carries (`demos`, by product id: what demo-data's
 * `demoSetupKeys` gives) and each product's scenario files (`scenarios`, by product id).
 */
export function catalogOf(
  manifests: readonly ExtensionManifest[],
  coreOperations: readonly CarriedOperation[],
  demos: Readonly<Record<string, readonly string[]>>,
  scenarios: Readonly<Record<string, readonly string[]>>,
): Catalog {
  const packs = Object.fromEntries(manifests.map((m) => [m.id, packFacts(m)]));
  const recordTabKeys: Record<string, string[]> = {};
  const add = (object: string, key: string) => {
    const keys = recordTabKeys[object] ?? [];
    if (!keys.includes(key)) keys.push(key);
    recordTabKeys[object] = keys;
  };
  for (const object of ["person", "organisation"] as const) {
    for (const tab of coreTabsOf({}, object)) add(object, tab);
  }
  for (const facts of Object.values(packs)) {
    for (const [object, keys] of Object.entries(facts.recordTabs)) {
      for (const key of coreTabsOf(packs, object)) add(object, key);
      for (const key of keys) add(object, key);
    }
  }
  return {
    packs,
    corePages: Object.keys(CORE_PAGES),
    coreScreens: CORE_SCREEN_KEYS,
    coreRoles: CORE_ROLE_KEYS,
    recordTabKeys,
    demos,
    scenarios,
    operations: Object.fromEntries(
      coreOperations.map((op) => [
        op.name,
        {
          risk: op.risk,
          ...(op.hostInternal || op.toolOnly || op.deskOnly ? { notCallable: true as const } : {}),
        },
      ]),
    ),
  };
}

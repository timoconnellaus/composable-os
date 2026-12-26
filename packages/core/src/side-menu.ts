// The one side menu (ADR 2700): the caller's areas, each with its pages, arranged from the places
// `buildPlaces` already gave it. `places.mine` answers with it only for a business whose switch is
// on (`sideMenuOn`, product.ts) and whose product has one.
//
// It decides no right. What it may show is `held`: for a pack's role, what its places hold and
// nothing else (the app opens a pack role's addresses from those same places); for the rest, what
// is offered and passes its gate, as in every menu. An area or a page left with nothing is dropped.
//
// What the product's side menu does not mention (a pack added to the product, a screen it gained)
// is never lost: it is a page of the area its place's other pages went to, and a place none of
// which it mentions is an area of its own, after the product's.
import {
  ACCESS_PAGES,
  type Menu,
  PLATFORM_PAGES,
  type PlaceItem,
  type PlaceTab as ProductTab,
  SIDE_BAR_MAX,
  SIDE_SETTINGS_PAGE,
  type SideMenu,
  type SideSettingsItem,
  tabItems,
} from "@composable-os/products";
import {
  CORE_SETTINGS,
  type MyPlace,
  type Offer,
  type PlacePart,
  type PlaceSettings,
  type PlaceTab,
  type PlatformEntry,
  packOfPart,
  refOf,
  tabOf,
} from "./places.ts";

/** One page of an area: a place's shape, so the app reads both alike, with its old names. */
export interface MySidePage extends MyPlace {
  /** Words search finds it by that its label does not say. */
  words: string[];
}

export interface MySideArea {
  key: string;
  label: string;
  icon: string | null;
  /** A line is drawn over it. */
  line: boolean;
  /** At least one. The area opens on the first page's first tab. */
  pages: MySidePage[];
  /** The link to its settings, when the caller has any there. */
  settings: { label: string; route: string } | null;
  /** The packs whose screens and lists its pages hold: what a Today item's dot is for. */
  packs: string[];
}

export interface MySideSettingsEntry {
  label: string;
  route: string;
  words: string[];
}

export interface MySideMenu {
  areas: MySideArea[];
  /** The areas along the foot of a phone. */
  bar: string[];
  /** The foot of a phone ends in Menu: something is not along it. */
  more: boolean;
  /** Settings and its own menu, for whoever has Settings; else null. */
  settings: {
    route: string;
    back: string;
    groups: { label: string; entries: MySideSettingsEntry[] }[];
  } | null;
}

export interface BuildSideInput {
  menu: Menu & { sideMenu: SideMenu };
  /** As `buildPlaces`. */
  role: string;
  packRole: boolean;
  offers: ReadonlyMap<string, Offer>;
  /** `buildPlaces`, `buildSettings` and `buildPlatform`'s answers for the same caller. */
  places: readonly MyPlace[];
  settings: readonly PlaceSettings[];
  platform: readonly PlatformEntry[];
  isAdmin: boolean;
}

const settingsRoute = (group: string) => `/settings/business/${group}`;

export function buildSideMenu(input: BuildSideInput): MySideMenu {
  const { menu, role, packRole, offers, places, settings } = input;
  const side = menu.sideMenu;

  /** Today's tabs by the ref of each part: a tab that gained parts (Today's page) keeps them. */
  const tabs = new Map<string, PlaceTab>();
  for (const place of places) {
    for (const tab of place.tabs) for (const part of tab.parts) tabs.set(part.ref, tab);
  }
  const held = (item: PlaceItem): PlacePart | null => {
    const ref = refOf(item);
    const part = tabs.get(ref)?.parts.find((p) => p.ref === ref);
    if (part || packRole) return part ?? null;
    const offer = offers.get(ref);
    return offer?.passes ? offer.part : null;
  };
  /** Refs shown on a page, so nothing is shown twice. */
  const shown = new Set<string>();
  const show = (tab: ProductTab): PlaceTab | null => {
    const own = tabItems(tab)
      .map(held)
      .filter((p): p is PlacePart => p !== null && !shown.has(p.ref));
    const first = own[0];
    if (!first) return null;
    const today = tabs.get(first.ref);
    // The parts today's tab gained by suggestion (ADR 1410) come with it: what no item names.
    const gained =
      today?.key === first.ref ? today.parts.filter((p) => !named.has(p.ref)) : ([] as PlacePart[]);
    const parts = [...own, ...gained];
    for (const part of parts) shown.add(part.ref);
    return tabOf(parts, tab.label);
  };

  // Everything the side menu names, whoever sees it: never placed again as something extra.
  const named = new Set<string>([SIDE_SETTINGS_PAGE]);
  /** The area each named thing is in. */
  const areaOfRef = new Map<string, string>();
  for (const area of side.areas) {
    for (const page of area.pages) {
      for (const tab of page.holds) {
        for (const item of tabItems(tab)) {
          named.add(refOf(item));
          areaOfRef.set(refOf(item), area.key);
        }
      }
    }
  }
  for (const group of side.settings.groups) {
    for (const item of group.items) if ("page" in item) named.add(refOf(item.page));
  }

  const mine =
    side.roles[role] ??
    (packRole ? { areas: side.areas.map((a) => a.key), bar: [] } : side.roles.admin);
  const areas: MySideArea[] = [];
  for (const entry of mine?.areas ?? []) {
    const { key, pages: only } = typeof entry === "string" ? { key: entry, pages: null } : entry;
    const area = side.areas.find((a) => a.key === key);
    if (!area) continue;
    const pages: MySidePage[] = [];
    for (const page of area.pages) {
      if (only && !only.includes(page.key)) continue;
      const pageTabs = page.holds.map(show).filter((t): t is PlaceTab => t !== null);
      if (!pageTabs.length) continue;
      pages.push({
        key: page.key,
        label: page.label,
        icon: area.icon,
        group: null,
        tabs: pageTabs,
        words: [...(page.words ?? [])],
      });
    }
    if (!pages.length) continue;
    const link = area.settings;
    areas.push({
      key: area.key,
      label: area.label,
      icon: area.icon,
      line: area.line ?? false,
      pages,
      settings:
        link && settings.some((g) => g.place === link.group)
          ? { label: link.label, route: settingsRoute(link.group) }
          : null,
      packs: [],
    });
  }

  addExtras(areas, side, places, named, areaOfRef);
  for (const area of areas) area.packs = packsOf(area.pages);

  const keys = areas.map((a) => a.key);
  const asked = (mine?.bar ?? []).filter((k) => keys.includes(k));
  const order = [...new Set([...asked, ...keys])];
  const hasSettings = places.some((p) => p.tabs.some((t) => t.key === SIDE_SETTINGS_PAGE));
  const more = hasSettings || keys.length > SIDE_BAR_MAX;
  return {
    areas,
    bar: more ? order.slice(0, SIDE_BAR_MAX - 1) : order,
    more,
    settings: hasSettings ? settingsMenu(input, held) : null,
  };
}

/** What the side menu does not name: into the area of its place's other pages, or one of its own. */
function addExtras(
  areas: MySideArea[],
  side: SideMenu,
  places: readonly MyPlace[],
  named: ReadonlySet<string>,
  areaOfRef: ReadonlyMap<string, string>,
): void {
  const taken = new Set([
    ...side.areas.map((a) => a.key),
    ...side.areas.flatMap((a) => a.pages.map((p) => p.key)),
  ]);
  const freeKey = (wanted: string) => {
    let key = wanted;
    for (let n = 2; taken.has(key); n += 1) key = `${wanted}${n}`;
    taken.add(key);
    return key;
  };
  for (const place of places) {
    const extra = place.tabs.filter((tab) => tab.parts.every((p) => !named.has(p.ref)));
    if (!extra.length) continue;
    const home = place.tabs
      .flatMap((tab) => tab.parts.map((p) => areaOfRef.get(p.ref)))
      .find((k) => k !== undefined && areas.some((a) => a.key === k));
    const area = areas.find((a) => a.key === home);
    if (area) {
      for (const tab of extra) {
        area.pages.push({
          ...place,
          key: freeKey(tab.key.replace(/[^a-zA-Z0-9]+/g, "_")),
          label: tab.label,
          icon: area.icon,
          group: null,
          tabs: [tab],
          words: [],
        });
      }
      continue;
    }
    // A place whose area this role is not given is found by search, as the product decided.
    if (extra.length < place.tabs.length) continue;
    const key = freeKey(place.key);
    areas.push({
      key,
      label: place.label,
      icon: place.icon,
      line: false,
      pages: [{ ...place, key: freeKey(`${key}Page`), group: null, words: [] }],
      settings: null,
      packs: [],
    });
  }
}

function packsOf(pages: readonly MySidePage[]): string[] {
  const packs = new Set<string>();
  for (const page of pages) {
    for (const tab of page.tabs) {
      for (const part of tab.parts) {
        const pack = packOfPart(part);
        if (pack) packs.add(pack);
      }
    }
  }
  return [...packs].sort();
}

/** The settings menu: each line the caller may open, and the groups of settings no line names. */
function settingsMenu(
  { menu, settings, platform, isAdmin }: BuildSideInput,
  held: (item: PlaceItem) => PlacePart | null,
): NonNullable<MySideMenu["settings"]> {
  const side = menu.sideMenu.settings;
  const core = new Set(
    settings.flatMap((g) => g.entries.filter((e) => e.kind === "core").map((e) => e.ref)),
  );
  const routeOf = (item: SideSettingsItem): string | null => {
    if ("setting" in item) {
      return core.has(item.setting) ? (CORE_SETTINGS[item.setting]?.route ?? null) : null;
    }
    if ("group" in item) {
      return settings.some((g) => g.place === item.group) ? settingsRoute(item.group) : null;
    }
    if ("platform" in item) {
      return platform.some((p) => p.id === item.platform)
        ? PLATFORM_PAGES[item.platform].route
        : null;
    }
    if ("access" in item) {
      const page = ACCESS_PAGES[item.access];
      return isAdmin || !page.adminOnly ? page.route : null;
    }
    return held(item.page)?.route ?? null;
  };
  const lines = side.groups.flatMap((g) => g.items);
  const namedGroups = new Set(lines.flatMap((i) => ("group" in i ? [i.group] : [])));
  const namedCore = new Set(lines.flatMap((i) => ("setting" in i ? [i.setting] : [])));
  /** The groups with something no line leads to. */
  const rest = settings.filter(
    (g) =>
      !namedGroups.has(g.place) &&
      g.entries.some((e) => e.kind !== "core" || !namedCore.has(e.ref)),
  );
  const groups = side.groups.map((group) => ({
    label: group.label,
    entries: [
      ...group.items.flatMap((item): MySideSettingsEntry[] => {
        const route = routeOf(item);
        return route ? [{ label: item.label, route, words: [...(item.words ?? [])] }] : [];
      }),
      ...(group.rest
        ? rest.map((g) => ({ label: g.label, route: settingsRoute(g.place), words: [] }))
        : []),
    ],
  }));
  return {
    route: "/settings",
    back: side.back,
    groups: groups.filter((g) => g.entries.length > 0),
  };
}

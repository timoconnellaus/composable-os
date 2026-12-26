// The one side menu (ADR 2700): the caller's areas, each with its pages, arranged from the places
// `buildPlaces` already gave it. `places.mine` answers with it only for a business whose switch is
// on (`sideMenuOn`, product.ts) and whose product has one.
//
// It decides no right. What it may show is `held`: for a pack's role, what its places hold and
// nothing else (the app opens a pack role's addresses from those same places); for the rest, what
// is offered and passes its gate, as in every menu. An area or a page left with nothing is dropped.
//
// What the product's side menu does not mention (a pack added to the product, a screen it gained)
// is never lost: it is a page of the area its place's other pages went to, or, for a role without
// that area, an area of its own after the product's; what the place of Settings gained is a line of
// the settings menu.
import {
  ACCESS_PAGES,
  type Menu,
  PLATFORM_PAGES,
  type PlaceItem,
  type PlaceTab as ProductTab,
  SIDE_BAR_MAX,
  SIDE_SETTINGS_PAGE,
  type SideCreate,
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
  /** The other pages it leads to: its group's own lists and forms. */
  under: { label: string; route: string }[];
}

/** One line of Add: a form (`create`), or a page to open, with its form when it is a list's. */
export interface MySideAdd {
  key: string;
  label: string;
  icon: string;
  create: SideCreate | null;
  route: string | null;
  /** The page is a list made by hand: it opens with its form. */
  form: boolean;
}

export interface MySideMenu {
  areas: MySideArea[];
  /** What the caller adds from the top bar. */
  add: MySideAdd[];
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
  /** Whether the caller may make one: a person, an organisation, a task, or a pack's object. */
  mayCreate: (what: string) => boolean;
}

/** The place that holds Settings: it is the foot of the menu, and what it gained a line there. */
const inSettings = (place: MyPlace) => place.tabs.some((t) => t.key === SIDE_SETTINGS_PAGE);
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
    const parts: PlacePart[] = [];
    const add = (part: PlacePart | null) => {
      if (!part || shown.has(part.ref)) return;
      shown.add(part.ref);
      parts.push(part);
    };
    for (const item of tabItems(tab)) add(held(item));
    // The parts today's tab gained by suggestion (ADR 1410) come with it: what no item names.
    for (const part of [...parts]) {
      for (const gained of tabs.get(part.ref)?.parts ?? []) if (!named.has(gained.ref)) add(gained);
    }
    return parts.length ? tabOf(parts, tab.label) : null;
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
    (packRole ? { areas: side.areas.map((a) => a.key), bar: [], add: [] } : side.roles.admin);
  // Someone with nothing to change has no Settings (U15), so no area links to its settings either.
  const hasSettings = places.some(inSettings);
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
        link && hasSettings && settings.some((g) => g.place === link.group)
          ? { label: link.label, route: settingsRoute(link.group) }
          : null,
      packs: [],
    });
  }

  addExtras(areas, side, places, named, areaOfRef);
  for (const area of areas) area.packs = packsOf(area.pages);

  const add = (mine?.add ?? []).flatMap((key): MySideAdd[] => {
    const line = side.add.find((a) => a.key === key);
    if (!line) return [];
    const said = { key: line.key, label: line.label, icon: line.icon };
    if ("create" in line) {
      // The app's own forms are the full shell's: a pack's role has none of them (ADR 0660).
      if (packRole || !input.mayCreate(line.create)) return [];
      return [{ ...said, create: line.create, route: null, form: false }];
    }
    const part = held(line.opens);
    const form = part?.kind === "list";
    if (!part || (form && !input.mayCreate(part.ref))) return [];
    return [{ ...said, create: null, route: part.route, form }];
  });

  const keys = areas.map((a) => a.key);
  const asked = (mine?.bar ?? []).filter((k) => keys.includes(k));
  const order = [...new Set([...asked, ...keys])];
  const more = hasSettings || keys.length > SIDE_BAR_MAX;
  return {
    areas,
    add,
    bar: more ? order.slice(0, SIDE_BAR_MAX - 1) : order,
    more,
    settings: hasSettings ? settingsMenu(input, held, named) : null,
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
    if (inSettings(place)) continue;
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
    const key = freeKey(place.key);
    // One thing goes by its own name, not its place's.
    const only = extra.length === 1 ? extra[0] : undefined;
    areas.push({
      key,
      label: place.label,
      icon: place.icon,
      line: false,
      pages: [
        {
          ...place,
          key: freeKey(`${key}Page`),
          label: only?.label ?? place.label,
          group: null,
          tabs: extra,
          words: [],
        },
      ],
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

/**
 * The settings menu: each line the caller may open, then the groups of settings no line names and
 * what the place of Settings gained. The full list of settings stays the page Settings opens on.
 */
function settingsMenu(
  { menu, places, settings, platform, isAdmin }: BuildSideInput,
  held: (item: PlaceItem) => PlacePart | null,
  named: ReadonlySet<string>,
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
      const page = Object.hasOwn(ACCESS_PAGES, item.access) ? ACCESS_PAGES[item.access] : null;
      return page && (isAdmin || !page.adminOnly) ? page.route : null;
    }
    return held(item.page)?.route ?? null;
  };
  const lines = side.groups.flatMap((g) => g.items);
  const namedGroups = new Set(lines.flatMap((i) => ("group" in i ? [i.group] : [])));
  const namedCore = new Set(lines.flatMap((i) => ("setting" in i ? [i.setting] : [])));
  /** What a group's page leads to and no line of the menu does: its lists and forms. */
  const underGroup = (place: string): MySideSettingsEntry["under"] =>
    settings
      .filter((g) => g.place === place)
      .flatMap((g) => g.entries)
      .filter((e) => e.kind !== "core" || !namedCore.has(e.ref))
      .map((e) => ({ label: e.label, route: e.route }));
  /** The groups with something no line leads to. */
  const rest = settings.filter(
    (g) =>
      !namedGroups.has(g.place) &&
      g.entries.some((e) => e.kind !== "core" || !namedCore.has(e.ref)),
  );
  const gained = places
    .filter(inSettings)
    .flatMap((p) => p.tabs.filter((tab) => tab.parts.every((part) => !named.has(part.ref))));
  const groups = side.groups.map((group) => ({
    label: group.label,
    entries: [
      ...group.items.flatMap((item): MySideSettingsEntry[] => {
        const route = routeOf(item);
        const under = "group" in item ? underGroup(item.group) : [];
        return route ? [{ label: item.label, route, words: [...(item.words ?? [])], under }] : [];
      }),
      ...(group.rest
        ? [
            ...rest.map((g) => ({
              label: g.label,
              route: settingsRoute(g.place),
              words: [],
              under: underGroup(g.place),
            })),
            ...gained.map((tab) => ({
              label: tab.label,
              route: tab.parts[0]?.route ?? "",
              words: [],
              under: [],
            })),
          ]
        : []),
    ],
  }));
  return {
    route: "/settings",
    back: side.back,
    groups: groups.filter((g) => g.entries.length > 0),
  };
}

// The one side menu (ADR 2700): the caller's areas, each with its pages, arranged from the places
// `buildPlaces` already gave it. `places.mine` answers with it for every business: by the product's
// own side menu, or by `PLAIN_SIDE_MENU` for a product that wrote none.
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
  type AccessPageId,
  type Menu,
  PLATFORM_PAGES,
  type PlaceItem,
  type PlatformPageId,
  type PlaceTab as ProductTab,
  SIDE_BAR_MAX,
  SIDE_ROW_PAGES,
  SIDE_SETTINGS_PAGE,
  type SideCreate,
  type SideMenu,
  type SidePage,
  type SideSettingsItem,
  type SideTab,
  tabItems,
} from "@composable-os/products";
import type { ViewFilter } from "@composable-os/sdk";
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

/** How a page with views shows one of its tabs. */
export interface MySideView {
  /** With a button of its own always, only while there are any, or never: search opens it. */
  shown: "always" | "any" | "search";
  /** Its button says how many there are. */
  count: boolean;
  /** The records it lists: what is counted, and what the page's mixed list reads. Null: a core page's. */
  reads: { object: string; filter: ViewFilter | null } | null;
  /** The core page the mixed list reads its lines from, where it is one. */
  core: "owing" | "inbox" | null;
  /** Its lines in the page's mixed list; null, none. `at`: the field they stand in order of. */
  row: { kind: string; name: string | null; cells: Record<string, string>; at: string } | null;
}

export interface MySideTab extends PlaceTab {
  view: MySideView | null;
}

/** One page of an area: a place's shape, so the app reads both alike, with its old names. */
export interface MySidePage extends MyPlace {
  tabs: MySideTab[];
  /** Words search finds it by that its label does not say. */
  words: string[];
  /** One page with views: a button for each under its name, and no tabs. */
  views: boolean;
  /** Its first tab is one list of several things (`mixedRoute`): the list's columns. */
  columns: { key: string; label: string }[] | null;
  /** The words of the mixed list's button for making one of them. */
  add: string | null;
  /** The mixed list is oldest first. */
  oldest: boolean;
}

/** The address of a page's mixed list. */
export const mixedRoute = (page: string): string => `/page/${page}`;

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

/**
 * The side menu of a product that wrote none, and of a host with no product: it names no area, so
 * each of the caller's places is an area of its own, its tabs over its one page.
 */
export const PLAIN_SIDE_MENU: SideMenu = {
  areas: [],
  add: [
    { key: "person", label: "Person", icon: "user-plus", create: "person" },
    { key: "organisation", label: "Organisation", icon: "building-2", create: "organisation" },
    { key: "task", label: "Task", icon: "check", create: "task" },
  ],
  roles: { admin: { areas: [], bar: [], add: ["person", "organisation", "task"] } },
  settings: {
    back: "Back",
    groups: [
      { label: "Your business", rest: true, items: [] },
      {
        label: "People and access",
        items: (Object.keys(ACCESS_PAGES) as AccessPageId[]).map((access) => ({
          access,
          label: ACCESS_PAGES[access].label,
        })),
      },
      {
        label: "Platform",
        items: (Object.keys(PLATFORM_PAGES) as PlatformPageId[]).map((platform) => ({
          platform,
          label: PLATFORM_PAGES[platform].label,
        })),
      },
    ],
  },
};

export interface BuildSideInput {
  /** The product's menu; null with no product. */
  menu: Menu | null;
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

/** The list a ref is of: `equipment.fault` for the saved view `equipment.fault@openFaults`. */
const listOf = (ref: string): string => ref.split("@")[0] ?? ref;

/** The place that holds Settings: it is the foot of the menu, and what it gained a line there. */
const inSettings = (place: MyPlace) => place.tabs.some((t) => t.key === SIDE_SETTINGS_PAGE);
const settingsRoute = (group: string) => `/settings/business/${group}`;

export function buildSideMenu(input: BuildSideInput): MySideMenu {
  const { menu, role, packRole, offers, places, settings } = input;
  const side = menu?.sideMenu ?? PLAIN_SIDE_MENU;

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
  const show = (tab: ProductTab): MySideTab | null => {
    const parts: PlacePart[] = [];
    const add = (part: PlacePart | null) => {
      if (!part || shown.has(part.ref)) return;
      shown.add(part.ref);
      parts.push(part);
    };
    for (const item of tabItems(tab)) add(held(item));
    // The parts today's tab gained by suggestion (ADR 1410) come with it: what no item names.
    for (const part of [...parts]) {
      const today = tabs.get(part.ref) ?? tabs.get(listOf(part.ref));
      for (const gained of today?.parts ?? []) if (!named.has(gained.ref)) add(gained);
    }
    return parts.length ? { ...tabOf(parts, tab.label), view: null } : null;
  };
  /** A tab of a page with views, as one. */
  const asView = (tab: MySideTab, said: SideTab): MySideTab => {
    const part = tab.parts[0];
    // A screen reads from a list only for whoever may read that list.
    const list = said.reads ? offers.get(said.reads.list) : undefined;
    const reads: MySideView["reads"] =
      part?.kind === "list"
        ? { object: listOf(part.ref), filter: offers.get(part.ref)?.filter ?? null }
        : said.reads && list?.passes && !packRole
          ? {
              object: said.reads.list,
              filter: { field: said.reads.where.field, op: "eq", value: said.reads.where.is },
            }
          : null;
    const readable = reads !== null || part?.kind === "core";
    const core =
      part?.kind === "core" && !packRole && Object.hasOwn(SIDE_ROW_PAGES, part.ref)
        ? (part.ref as MySideView["core"])
        : null;
    const { row } = said;
    return {
      ...tab,
      view: {
        shown: said.shown === "any" && !readable ? "always" : (said.shown ?? "always"),
        count: readable && (said.count ?? false),
        reads,
        core,
        row:
          row && (reads || core)
            ? {
                kind: row.kind,
                name: row.name ?? null,
                cells: { ...row.cells },
                at: row.at ?? "createdAt",
              }
            : null,
      },
    };
  };
  /** The page's mixed list, first, where there is more in it than one of its other views shows. */
  const withMixed = (page: SidePage, views: MySideTab[]): MySideTab[] => {
    const from = views.filter((tab) => tab.view?.row);
    if (!page.all || packRole) return views;
    if (from.length < 2 && !from.some((tab) => tab.view?.shown === "search")) return views;
    const ref = `page:${page.key}`;
    const part: PlacePart = {
      kind: "core",
      ref,
      label: page.all.label,
      route: mixedRoute(page.key),
    };
    const view: MySideView = { shown: "always", count: false, reads: null, core: null, row: null };
    return [{ ...tabOf([part], page.all.label), view }, ...views];
  };

  const inPlaces = new Set(
    (menu?.places ?? []).flatMap((p) => p.holds.flatMap(tabItems).map(refOf)),
  );
  // Everything the side menu names, whoever sees it: never placed again as something extra.
  const named = new Set<string>([SIDE_SETTINGS_PAGE]);
  /** The area each named thing is in. */
  const areaOfRef = new Map<string, string>();
  for (const area of side.areas) {
    for (const page of area.pages) {
      for (const tab of page.holds) {
        for (const item of tabItems(tab)) {
          const ref = refOf(item);
          named.add(ref);
          areaOfRef.set(ref, area.key);
          // A saved view on a page stands for its list, unless a place holds that very view.
          const list = listOf(ref);
          if (page.views && list !== ref && !inPlaces.has(ref)) {
            named.add(list);
            if (!areaOfRef.has(list)) areaOfRef.set(list, area.key);
          }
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
      const held = page.holds.flatMap((said): MySideTab[] => {
        const tab = show(said);
        return tab ? [page.views ? asView(tab, said) : tab] : [];
      });
      if (!held.length) continue;
      const pageTabs = page.views ? withMixed(page, held) : held;
      const mixed = pageTabs.length > held.length;
      pages.push({
        key: page.key,
        label: page.label,
        icon: area.icon,
        group: null,
        tabs: pageTabs,
        words: [...(page.words ?? [])],
        views: page.views ?? false,
        // The first is each line's name; another is there where a list this person reads fills it.
        columns:
          mixed && page.all
            ? page.all.columns
                .filter((c, i) => i === 0 || held.some((tab) => tab.view?.row?.cells[c.key]))
                .map((c) => ({ ...c }))
            : null,
        add: mixed ? (page.all?.add ?? null) : null,
        oldest: mixed && (page.all?.oldest ?? false),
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
    settings: hasSettings ? settingsMenu(input, side.settings, held, named) : null,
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
          tabs: [{ ...tab, view: null }],
          words: [],
          views: false,
          columns: null,
          add: null,
          oldest: false,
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
          tabs: extra.map((tab) => ({ ...tab, view: null })),
          words: [],
          views: false,
          columns: null,
          add: null,
          oldest: false,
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
  { places, settings, platform, isAdmin }: BuildSideInput,
  side: SideMenu["settings"],
  held: (item: PlaceItem) => PlacePart | null,
  named: ReadonlySet<string>,
): NonNullable<MySideMenu["settings"]> {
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

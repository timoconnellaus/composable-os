// The caller's menu (stage 79 step 5, ADR 1000; slices, stage 86 Part B, ADR 1080): the landing
// place (Today), the slices with their places, and the places across the business, each place
// holding tabs, built from the client's product, what is installed and what the caller passes.
// `places.mine` (operations/places.ts) reads the rows and the gates; this module only arranges
// them, so the arrangement is tested without a database.
//
// - With a product, the role's menu (`menus[role key]`): the slices it names (whole, or the places
//   it names of each) and the places across it names, in the product's order, each place holding
//   the tabs the product gives it. A tab whose pack is not installed, or whose gate the caller
//   fails, is dropped; a tab of several parts keeps the parts the caller passes.
// - Anything offered that the product does not mention (an uncovered pack's screen or list, an
//   organisation's own extension's list, a core page or screen it does not hold) goes where it
//   suggests (`suggestedSpot`): the product's place of that key, or the one it absorbs the key
//   into; else a new place of that key in the slice its suggestion names; else a new slice of that
//   key, after the product's. An addition adds and never removes or reorders (ADR 1002). What a
//   product leaves to search is in no place and no settings.
// - With no product, one place per suggested key, core's pages included (they suggest neutral
//   keys as packs do): Today lands, People, Organisations, Payments, Reports and Settings are
//   across, and every other place is a slice of its own.
// - A place left with no tab is dropped, and a slice left with no place.
import {
  ACROSS,
  CORE_PAGES,
  type CorePageId,
  type Menu,
  type PlaceItem,
  type RoleMenu,
  suggestedSpot,
  tabItems,
} from "@composable-os/products";
import { placeLabel } from "@composable-os/sdk";

/** One thing a tab shows, as the app opens it. */
export interface PlacePart {
  kind: "screen" | "list" | "core";
  /** `<pack>/<key>`, `<pack>.<object>` (with `@<view>` when it opens a saved view), or the core page's id. */
  ref: string;
  /** Its own name: the screen's label, the object's plural, the core page's name. */
  label: string;
  /** The route that exists today: `/s/<pack>/<key>`, `/x/<object>`, `/people`. */
  route: string;
}

export interface PlaceTab {
  /** Unique within the place: the first part's ref. */
  key: string;
  label: string;
  /** What the tab shows, one under another; at least one. The tab opens the first's route. */
  parts: PlacePart[];
  /** The names its parts had before, for search (U16): each part's own name not the label. */
  keywords: string[];
}

export interface MyPlace {
  key: string;
  label: string;
  /** A lucide icon name, or null (the app's default). */
  icon: string | null;
  /** A heading over this place and the others naming it (ADR 1000 decision 8); unused. */
  group: string | null;
  tabs: PlaceTab[];
}

/** What one offered thing is, before it is placed. */
export interface Offer {
  part: PlacePart;
  /** The pack offering it, or `core`. */
  pack: string;
  /**
   * The place it suggests, its position there and the slice it suggests (stage 86 Part B). None:
   * in no menu unless a product holds it.
   */
  suggests: { key: string; order: number; slice?: string } | null;
  /** The caller passes its gate. */
  passes: boolean;
}

/** One setting or set-up list of Settings → Your business. */
export interface SettingsEntry {
  /**
   * A pack's typed settings, a set-up list, one of core's own set-up pages (step 11), or a pack's
   * set-up screen (stage 86 Part J: Team's patterns).
   */
  kind: "packSettings" | "list" | "core" | "screen";
  /** The pack's id, the list's `<pack>.<object>`, the core page's id, or `<pack>/<screen>`. */
  ref: string;
  label: string;
  /** A list's route, a core page's route; the pack's settings page for a pack. */
  route: string;
  /** The caller may change it (the pack's settings, or add to the list). */
  mayChange: boolean;
}

/**
 * One group of Settings → Your business: General (`settings`), a slice's settings (its key), or a
 * place across the business's (People's, Payments'). Named `place` since stage 79.
 */
export interface PlaceSettings {
  place: string;
  label: string;
  entries: SettingsEntry[];
}

/**
 * Core's own set-up pages (stage 79 step 11; labelled as Settings and search named them before), ADR 1000 decision 7): the business's rules that the
 * host itself keeps, offered to Settings → Your business like a pack's settings. Each suggests a
 * neutral place key, mapped onto the preset's place as a pack's suggestion is; one with none
 * (`null`) is about the business as a whole and sits in the first group, General. The gates are
 * the operations each page reads and writes with (`places.mine`).
 */
export const CORE_SETTINGS: Readonly<
  Record<string, { label: string; route: string; suggests: string | null }>
> = Object.freeze({
  general: {
    label: "General",
    route: "/settings/general",
    suggests: null,
  },
  routineEmail: { label: "Routine email", route: "/settings/routine-email", suggests: null },
  agreements: { label: "Agreements", route: "/settings/agreements", suggests: "people" },
  notes: { label: "Notes", route: "/settings/notes", suggests: "people" },
  duplicates: { label: "Duplicate settings", route: "/settings/duplicates", suggests: "people" },
  checklists: { label: "Checklists", route: "/settings/checklists", suggests: "team" },
  orders: { label: "Order settings", route: "/settings/orders", suggests: "payments" },
  inbox: { label: "Inbox settings", route: "/settings/inbox", suggests: "inbox" },
});

const KIND_ORDER: Readonly<Record<SettingsEntry["kind"], number>> = {
  packSettings: 0,
  core: 1,
  screen: 2,
  list: 3,
};

/** The group of Your business about the business as a whole: what suggests no place. */
export const GENERAL_SETTINGS_PLACE = "settings";

/** What a setting is before it is placed: a pack's settings or a set-up list. */
export interface SettingsOffer {
  entry: SettingsEntry;
  pack: string;
  /** The place it suggests (`settingsPlace`, a set-up object's `place`). */
  suggests: string | null;
  /** The slice its suggestion names (`place.slice`), if any. */
  slice?: string;
}

/**
 * Core's own pages: where each sits with no preset, and its route in the admin. The machinery
 * (Assistant, Automations, Trash, System status) suggests no place: it is in no menu (U14).
 */
export const CORE_PAGE_PLACES: Readonly<
  Record<CorePageId, { route: string; suggests: { key: string; order: number } | null }>
> = Object.freeze({
  today: { route: "/", suggests: { key: "today", order: 0 } },
  tasks: { route: "/tasks", suggests: { key: "today", order: 10 } },
  approvals: { route: "/approvals", suggests: { key: "today", order: 20 } },
  people: { route: "/people", suggests: { key: "people", order: 0 } },
  organisations: { route: "/organisations", suggests: { key: "organisations", order: 0 } },
  suggestedContacts: { route: "/suggested-contacts", suggests: { key: "people", order: 90 } },
  duplicates: { route: "/duplicates", suggests: { key: "people", order: 91 } },
  activity: { route: "/activity", suggests: { key: "people", order: 92 } },
  inbox: { route: "/inbox", suggests: { key: "inbox", order: 0 } },
  orders: { route: "/orders", suggests: { key: "payments", order: 0 } },
  subscriptions: { route: "/subscriptions", suggests: { key: "payments", order: 10 } },
  dashboards: { route: "/dashboards", suggests: { key: "reports", order: 0 } },
  settings: { route: "/settings", suggests: { key: "settings", order: 0 } },
  assistant: { route: "/assistant", suggests: null },
  automations: { route: "/automations", suggests: null },
  trash: { route: "/trash", suggests: null },
  status: { route: "/status", suggests: null },
});

/** Icons of the neutral place keys, for a menu with no preset (or a key it appends). */
export const NEUTRAL_PLACE_ICONS: Readonly<Record<string, string>> = Object.freeze({
  today: "sun",
  inbox: "inbox",
  people: "users",
  organisations: "building-2",
  sales: "handshake",
  bookings: "calendar-days",
  programs: "dumbbell",
  courses: "graduation-cap",
  events: "ticket",
  shop: "shopping-bag",
  team: "contact",
  equipment: "wrench",
  website: "globe",
  payments: "credit-card",
  reports: "chart-column",
  settings: "settings",
});

const FIRST = ["today", "inbox", "people", "organisations"];
const LAST = ["payments", "reports", "settings"];

/** With no product: the neutral places across the business (Today lands). */
const NEUTRAL_ACROSS = ["people", "organisations", "payments", "reports", "settings"];
const NEUTRAL_LANDING = "today";

/** A core page as an offer. */
export function corePageOffer(id: CorePageId, passes: boolean): Offer {
  const page = CORE_PAGE_PLACES[id];
  return {
    part: { kind: "core", ref: id, label: CORE_PAGES[id].label, route: page.route },
    pack: "core",
    suggests: page.suggests,
    passes,
  };
}

/** The ref an item of a preset has among the offers. */
function refOf(item: PlaceItem): string {
  if ("screen" in item) return item.screen;
  if ("list" in item) return item.view ? `${item.list}@${item.view}` : item.list;
  return item.core;
}

function tabOf(parts: PlacePart[], label: string | undefined): PlaceTab {
  const first = parts[0] as PlacePart;
  const named = label ?? first.label;
  const keywords = [...new Set(parts.map((p) => p.label).filter((l) => l !== named))];
  return { key: first.ref, label: named, parts, keywords };
}

/** A neutral place, named by its key's words. */
function neutralPlace(key: string): MyPlace {
  return {
    key,
    label: placeLabel(key),
    icon: NEUTRAL_PLACE_ICONS[key] ?? null,
    group: null,
    tabs: [],
  };
}

/** The order of places with no preset (and of those appended after a preset's). */
function neutralOrder(keys: string[], firstOrder: Map<string, number>): string[] {
  const middle = keys
    .filter((k) => !FIRST.includes(k) && !LAST.includes(k))
    .sort((a, b) => (firstOrder.get(a) ?? 100) - (firstOrder.get(b) ?? 100) || a.localeCompare(b));
  return [
    ...FIRST.filter((k) => keys.includes(k)),
    ...middle,
    ...LAST.filter((k) => keys.includes(k)),
  ];
}

/** One slice of the caller's menu (stage 86 Part B). */
export interface MySlice {
  key: string;
  /** Its name, in the product's words (its message file). */
  label: string;
  icon: string | null;
  /** Its home (Part D): `/home/<key>`, the Today items it shows, its queue and its own screen. */
  home: { route: string; numbers: string[]; queue: string | null; screen: string | null };
  /** Its places the caller sees, in order; at least one. */
  places: MyPlace[];
  /** `/settings/business/<key>` when its settings hold something the caller reads; else null. */
  settingsRoute: string | null;
}

/** The caller's menu: Today, the slices and what is across them. */
export interface MyMenu {
  /** Today: the first link across the top, or null when it holds nothing the caller opens. */
  landing: MyPlace | null;
  slices: MySlice[];
  across: MyPlace[];
  /**
   * Every place, flat, for callers that read places (the palette, `whereIs`): the landing place,
   * the product's slices' places, the places across, then places added after the product's.
   */
  places: MyPlace[];
}

export interface BuildPlacesInput {
  /** The product's menu, or null: the packs' suggestions alone. */
  menu: Menu | null;
  /** The product's message file, for its slices' names. */
  messages?: Readonly<Record<string, string>>;
  /** The caller's role key: `admin`, `member`, `viewer`, or its pack role's key (`coach`). */
  role: string;
  /** The caller holds a pack role. */
  packRole: boolean;
  /** Everything installed offers, gate decided, keyed by ref. */
  offers: ReadonlyMap<string, Offer>;
}

/** Everything a product mentions, whether or not this caller sees it: never placed again. */
export function mentionedBy(menu: Menu): Set<string> {
  const mentioned = new Set<string>(menu.leaves ?? []);
  for (const place of menu.places) {
    for (const tab of place.holds) {
      for (const item of tabItems(tab)) {
        mentioned.add(refOf(item));
        // A list held on a saved view is held: its plain list is not placed again.
        if ("list" in item) mentioned.add(item.list);
      }
    }
  }
  for (const held of [menu.settings, ...menu.slices.map((s) => s.settings)]) {
    for (const ref of [...(held?.lists ?? []), ...(held?.screens ?? [])]) mentioned.add(ref);
  }
  for (const slice of menu.slices) {
    if (slice.home?.queue) mentioned.add(slice.home.queue);
    if (slice.home?.screen) mentioned.add(slice.home.screen);
  }
  return mentioned;
}

/**
 * The role's menu: `menus[role]`; a pack role the product gives no menu (the gym's `team`, `door`,
 * `stockroom`) every slice and place, cut down by its gates to its screens; anyone else the
 * admin's.
 */
function roleMenuOf(menu: Menu, role: string, packRole: boolean): RoleMenu {
  const named = Object.hasOwn(menu.menus, role) ? menu.menus[role] : undefined;
  if (named) return named;
  if (packRole) return { slices: menu.slices.map((s) => s.key), across: menu.across };
  return menu.menus.admin ?? { slices: [], across: [] };
}

/** The place keys of each slice the role sees, by slice key. */
function rolePlaces(menu: Menu, roleMenu: RoleMenu): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  if (Array.isArray(roleMenu.slices)) {
    for (const key of roleMenu.slices) {
      const slice = menu.slices.find((s) => s.key === key);
      if (slice) out.set(key, new Set(slice.places));
    }
  } else {
    for (const [key, places] of Object.entries(roleMenu.slices)) out.set(key, new Set(places));
  }
  return out;
}

/** The caller's menu: Today, the slices and their places, and what is across them. */
export function buildMenu({
  menu: product,
  messages = {},
  role,
  packRole,
  offers,
}: BuildPlacesInput): MyMenu {
  const passing = (ref: string) => {
    const offer = offers.get(ref);
    return offer?.passes ? offer : null;
  };
  /** Tabs added by suggestion, by place key, in the order they arrive (sorted below). */
  const suggested = new Map<string, { order: number; tab: PlaceTab }[]>();
  const firstOrder = new Map<string, number>();
  const suggest = (key: string, offer: Offer) => {
    const order = offer.suggests?.order ?? 100;
    const list = suggested.get(key) ?? [];
    list.push({ order, tab: tabOf([offer.part], undefined) });
    suggested.set(key, list);
    firstOrder.set(key, Math.min(firstOrder.get(key) ?? order, order));
  };
  const sortedTabs = (key: string) =>
    (suggested.get(key) ?? [])
      .sort((a, b) => a.order - b.order || a.tab.label.localeCompare(b.tab.label))
      .map((s) => s.tab);

  if (!product) {
    for (const offer of offers.values()) {
      if (offer.passes && offer.suggests) suggest(offer.suggests.key, offer);
    }
    const places = neutralOrder([...suggested.keys()], firstOrder)
      .map((key) => ({ ...neutralPlace(key), tabs: sortedTabs(key) }))
      .filter((p) => p.tabs.length > 0);
    const landing = places.find((p) => p.key === NEUTRAL_LANDING) ?? null;
    const across = places.filter((p) => NEUTRAL_ACROSS.includes(p.key));
    const slices = places
      .filter((p) => p !== landing && !across.includes(p))
      .map((p) => neutralSlice(p.key, p.label, p.icon, [p]));
    return { landing, slices, across, places };
  }

  const mentioned = mentionedBy(product);
  const roleMenu = roleMenuOf(product, role, packRole);
  const seen = rolePlaces(product, roleMenu);
  const seesAcross = new Set(roleMenu.across);
  const productSlices = new Set(product.slices.map((s) => s.key));
  /** New places, by the slice they are added to (a product's or a new one). */
  const added = new Map<string, string[]>();
  const addPlace = (slice: string, place: string) => {
    const keys = added.get(slice) ?? [];
    if (!keys.includes(place)) keys.push(place);
    added.set(slice, keys);
  };

  for (const offer of offers.values()) {
    if (!offer.passes || !offer.suggests || mentioned.has(offer.part.ref)) continue;
    const spot = suggestedSpot(product, offer.suggests);
    if (spot.existing) {
      // A product's place the role's menu leaves out is not the role's.
      const sees =
        spot.place === product.landing ||
        (spot.slice === ACROSS
          ? seesAcross.has(spot.place)
          : seen.get(spot.slice ?? "")?.has(spot.place));
      if (sees) suggest(spot.place, offer);
      continue;
    }
    // A new place in a product's slice the role sees whole, or in a new slice: the role's.
    const slice = spot.slice as string;
    if (productSlices.has(slice)) {
      const whole = Array.isArray(roleMenu.slices) && roleMenu.slices.includes(slice);
      if (!whole) continue;
    }
    addPlace(slice, spot.place);
    suggest(spot.place, offer);
  }

  const built = (key: string): MyPlace | null => {
    const place = product.places.find((p) => p.key === key);
    if (!place) return null;
    const tabs: PlaceTab[] = [];
    for (const tab of place.holds) {
      const parts = tabItems(tab)
        .map((item) => passing(refOf(item))?.part)
        .filter((p): p is PlacePart => p !== undefined);
      if (parts.length > 0) tabs.push(tabOf(parts, tab.label));
    }
    tabs.push(...sortedTabs(key));
    if (tabs.length === 0) return null;
    return {
      key: place.key,
      label: place.label,
      icon: place.icon,
      group: place.group ?? null,
      tabs,
    };
  };
  const addedPlaces = (slice: string) =>
    neutralOrder(added.get(slice) ?? [], firstOrder).map((key) => ({
      ...neutralPlace(key),
      tabs: sortedTabs(key),
    }));

  const slices: MySlice[] = [];
  for (const slice of product.slices) {
    const keys = seen.get(slice.key);
    if (!keys) continue;
    const places = [
      ...slice.places.filter((k) => keys.has(k)).flatMap((k) => built(k) ?? []),
      ...addedPlaces(slice.key),
    ];
    const queue = slice.home?.queue && passing(slice.home.queue) ? slice.home.queue : null;
    const screen = slice.home?.screen && passing(slice.home.screen) ? slice.home.screen : null;
    // A slice with nothing the role may open is dropped for it.
    if (places.length === 0 && !queue && !screen) continue;
    slices.push({
      key: slice.key,
      label: messages[slice.label] ?? slice.label,
      icon: slice.icon,
      home: {
        route: `/home/${slice.key}`,
        numbers: [...(slice.home?.numbers ?? [])],
        queue,
        screen,
      },
      places,
      settingsRoute: null,
    });
  }
  const newSlices = neutralOrder(
    [...added.keys()].filter((k) => !productSlices.has(k)),
    firstOrder,
  ).map((key) =>
    neutralSlice(key, placeLabel(key), NEUTRAL_PLACE_ICONS[key] ?? null, addedPlaces(key)),
  );
  const landing = built(product.landing);
  const across = product.across.filter((k) => seesAcross.has(k)).flatMap((k) => built(k) ?? []);
  const all = [...slices, ...newSlices];
  return {
    landing,
    slices: all,
    across,
    places: [
      ...(landing ? [landing] : []),
      ...slices.flatMap((s) => s.places),
      ...across,
      ...newSlices.flatMap((s) => s.places),
    ],
  };
}

/** A slice no product names: one place's, or an addition's. */
function neutralSlice(key: string, label: string, icon: string | null, places: MyPlace[]): MySlice {
  return {
    key,
    label,
    icon,
    home: { route: `/home/${key}`, numbers: [], queue: null, screen: null },
    places,
    settingsRoute: null,
  };
}

/** The flat places of the caller's menu (stage 79's answer, kept for callers that read it). */
export function buildPlaces(input: BuildPlacesInput): MyPlace[] {
  return buildMenu(input).places;
}

/** The group of Your business a setting suggesting `suggests` (and `slice`) sits in. */
function settingsGroupOf(product: Menu | null, suggests: string | null, slice?: string): string {
  if (!suggests) return GENERAL_SETTINGS_PLACE;
  if (!product) return suggests;
  const spot = suggestedSpot(product, { key: suggests, ...(slice ? { slice } : {}) });
  if (spot.slice === null) return GENERAL_SETTINGS_PLACE;
  // A place across the business is its own group (People's agreements, Payments' orders).
  return spot.slice === ACROSS ? spot.place : spot.slice;
}

/**
 * Settings → Your business by slice (stage 86 Part B; by place before): each pack's settings, its
 * set-up lists and screens where the product files them (a slice's settings, or General), else
 * where they suggest, mapped onto the product's slices and places across. What the product leaves
 * to search is in none. Only what is installed and the caller may read; each says whether the
 * caller may change it. General first, then the product's slices in order, then its places
 * across, then the rest in the neutral order.
 */
export function buildSettings(
  product: Menu | null,
  offers: readonly SettingsOffer[],
  messages: Readonly<Record<string, string>> = {},
): PlaceSettings[] {
  const filed = new Map<string, string>();
  const file = (key: string, held: Menu["settings"]) => {
    for (const pack of held?.packs ?? []) filed.set(`settings:${pack}`, key);
    for (const list of held?.lists ?? []) filed.set(`list:${list}`, key);
    for (const screen of held?.screens ?? []) filed.set(`screen:${screen}`, key);
  };
  file(GENERAL_SETTINGS_PLACE, product?.settings);
  for (const slice of product?.slices ?? []) file(slice.key, slice.settings);
  const left = new Set(product?.leaves ?? []);
  const byGroup = new Map<string, SettingsEntry[]>();
  for (const offer of offers) {
    if (offer.entry.kind === "list" && left.has(offer.entry.ref)) continue;
    const id = `${offer.entry.kind === "packSettings" ? "settings" : offer.entry.kind}:${offer.entry.ref}`;
    const key = filed.get(id) ?? settingsGroupOf(product, offer.suggests, offer.slice);
    const list = byGroup.get(key) ?? [];
    list.push(offer.entry);
    byGroup.set(key, list);
  }
  const sliceKeys = (product?.slices ?? []).map((s) => s.key);
  const acrossKeys = product?.across ?? [];
  const known = [...sliceKeys, ...acrossKeys].filter(
    (k) => byGroup.has(k) && k !== GENERAL_SETTINGS_PLACE,
  );
  const general = byGroup.has(GENERAL_SETTINGS_PLACE) ? [GENERAL_SETTINGS_PLACE] : [];
  const rest = neutralOrder(
    [...byGroup.keys()].filter((k) => !known.includes(k) && k !== GENERAL_SETTINGS_PLACE),
    new Map(),
  );
  const labelOf = (key: string) => {
    if (key === GENERAL_SETTINGS_PLACE) return "General";
    const slice = product?.slices.find((s) => s.key === key);
    if (slice) return messages[slice.label] ?? slice.label;
    return product?.places.find((p) => p.key === key)?.label ?? placeLabel(key);
  };
  return [...general, ...known, ...rest].map((key) => ({
    place: key,
    label: labelOf(key),
    // A pack's settings are edited on its slice's own page of Your business (step 11), never
    // under the list of what is installed.
    entries: (byGroup.get(key) ?? [])
      .map((e) =>
        e.kind === "packSettings" ? { ...e, route: `/settings/business/${key}#${e.ref}` } : e,
      )
      // A pack's own settings first, then core's set-up pages, set-up screens and lists.
      .sort((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || a.label.localeCompare(b.label)),
  }));
}

/** The slices with their settings routes: a slice whose settings hold something the caller reads. */
export function withSettingsRoutes(
  slices: MySlice[],
  settings: readonly PlaceSettings[],
): MySlice[] {
  const groups = new Set(settings.map((s) => s.place));
  return slices.map((slice) => ({
    ...slice,
    settingsRoute: groups.has(slice.key) ? `/settings/business/${slice.key}` : null,
  }));
}

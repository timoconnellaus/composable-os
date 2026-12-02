// The caller's menu (stage 79 step 5, ADR 1000): places in order, each holding tabs, built from
// the client's preset, what is installed and what the caller passes. `places.mine`
// (operations/places.ts) reads the rows and the gates; this module only arranges them, so the
// arrangement is tested without a database.
//
// - With a preset, the role's menu (`menus[role key]`) in the preset's order, each place holding
//   the tabs the preset gives it. A tab whose pack is not installed, or whose gate the caller
//   fails, is dropped; a tab of several parts keeps the parts the caller passes.
// - Anything offered that the preset does not mention (an uncovered pack's screen or list, an
//   organisation's own extension's list, a core page or screen it does not hold) goes where it
//   suggests: the preset's place of that key, or the one it absorbs the key into, else a place of
//   that key appended after the preset's. What a preset leaves to search is in no place.
// - With no preset, one place per suggested key, core's pages included (they suggest neutral keys
//   as packs do): Today, Inbox, People and Organisations first, then the packs' places, then
//   Payments, Reports and Settings.
// - A place left with no tab is dropped.
import {
  CORE_PAGES,
  type CorePageId,
  type Menu,
  type PlaceItem,
  placeForSuggestion,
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
  /** The place it suggests, and its position there. None: in no menu unless a preset holds it. */
  suggests: { key: string; order: number } | null;
  /** The caller passes its gate. */
  passes: boolean;
}

/** One setting or set-up list of Settings → Your business. */
export interface SettingsEntry {
  /** A pack's typed settings, a set-up list, or one of core's own set-up pages (step 11). */
  kind: "packSettings" | "list" | "core";
  /** The pack's id, the list's `<pack>.<object>`, or the core page's id (`agreements`). */
  ref: string;
  label: string;
  /** A list's route, a core page's route; the pack's settings page for a pack. */
  route: string;
  /** The caller may change it (the pack's settings, or add to the list). */
  mayChange: boolean;
  /**
   * What it governs, in the business's words (S2): its card's line. A list's is its object's
   * `settingsLine`, a core page's is written below; a pack's settings say it field by field.
   */
  description: string;
}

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
  Record<string, { label: string; route: string; suggests: string | null; description: string }>
> = Object.freeze({
  general: {
    label: "General",
    route: "/settings/general",
    suggests: null,
    description:
      "Your business's name and logo, its country, and the currency amounts are shown in.",
  },
  routineEmail: {
    label: "Routine email",
    route: "/settings/routine-email",
    suggests: null,
    description:
      "The emails people get on their own: booking confirmations, changes, cancellations and reminders.",
  },
  agreements: {
    label: "Agreements",
    route: "/settings/agreements",
    suggests: "people",
    description: "The terms, waivers and forms people agree to, and where each is asked for.",
  },
  notes: {
    label: "Notes",
    route: "/settings/notes",
    suggests: "people",
    description:
      "The kinds of note staff write about a person, each with its template and who reads it.",
  },
  duplicates: {
    label: "Duplicate settings",
    route: "/settings/duplicates",
    suggests: "people",
    description: "How people who may be the same person are found, and what counts as a match.",
  },
  checklists: {
    label: "Checklists",
    route: "/settings/checklists",
    suggests: "team",
    description:
      "The steps staff tick off, such as opening up or a close-down clean, and when each is due.",
  },
  orders: {
    label: "Order settings",
    route: "/settings/orders",
    suggests: "payments",
    description:
      "The currency orders are taken in, how long an unpaid order lasts, part payments and tax at checkout.",
  },
  inbox: {
    label: "Inbox settings",
    route: "/settings/inbox",
    suggests: "inbox",
    description: "The categories the shared inbox files its conversations under.",
  },
});

const KIND_ORDER: Readonly<Record<SettingsEntry["kind"], number>> = {
  packSettings: 0,
  core: 1,
  list: 2,
};

/** The group of Your business about the business as a whole: what suggests no place. */
export const GENERAL_SETTINGS_PLACE = "settings";

/** What a setting is before it is placed: a pack's settings or a set-up list. */
export interface SettingsOffer {
  entry: SettingsEntry;
  pack: string;
  /** The place it suggests (`settingsPlace`, a set-up object's `place`). */
  suggests: string | null;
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

export interface BuildPlacesInput {
  /** The product's menu, or null: the packs' suggestions alone. */
  menu: Menu | null;
  /** The caller's role key: `admin`, `member`, `viewer`, or its pack role's key (`coach`). */
  role: string;
  /** The caller holds a pack role. */
  packRole: boolean;
  /** Everything installed offers, gate decided, keyed by ref. */
  offers: ReadonlyMap<string, Offer>;
}

/**
 * The places of the caller's menu. A preset's place the role's menu leaves out is not built;
 * a pack role the preset gives no menu (the gym's `team`, `door`, `stockroom`) gets every place
 * of the preset that holds something it passes: its screens, in the business's words.
 */
export function buildPlaces({ menu: preset, role, packRole, offers }: BuildPlacesInput): MyPlace[] {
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

  if (!preset) {
    for (const offer of offers.values()) {
      if (offer.passes && offer.suggests) suggest(offer.suggests.key, offer);
    }
    return neutralOrder([...suggested.keys()], firstOrder)
      .map((key) => ({ ...neutralPlace(key), tabs: sortedTabs(key) }))
      .filter((p) => p.tabs.length > 0);
  }

  // Everything the preset mentions, whether or not this caller sees it: never placed again.
  const mentioned = new Set<string>(preset.leaves ?? []);
  for (const place of preset.places) {
    for (const tab of place.holds) {
      for (const item of tabItems(tab)) {
        mentioned.add(refOf(item));
        // A list held on a saved view is held: its plain list is not placed again.
        if ("list" in item) mentioned.add(item.list);
      }
    }
  }
  for (const held of Object.values(preset.settings ?? {})) {
    for (const list of held.lists ?? []) mentioned.add(list);
  }

  const menu =
    preset.menus[role] ?? (packRole ? preset.places.map((p) => p.key) : (preset.menus.admin ?? []));
  const inMenu = new Set(menu);
  const presetKeys = new Set(preset.places.map((p) => p.key));

  for (const offer of offers.values()) {
    if (!offer.passes || !offer.suggests || mentioned.has(offer.part.ref)) continue;
    const key = placeForSuggestion(preset, offer.suggests.key) ?? offer.suggests.key;
    // A preset's place the role's menu leaves out is not the role's; an appended one is.
    if (presetKeys.has(key) && !inMenu.has(key)) continue;
    suggest(key, offer);
  }

  const places: MyPlace[] = [];
  for (const place of preset.places) {
    if (!inMenu.has(place.key)) continue;
    const tabs: PlaceTab[] = [];
    for (const tab of place.holds) {
      const parts = tabItems(tab)
        .map((item) => passing(refOf(item))?.part)
        .filter((p): p is PlacePart => p !== undefined);
      if (parts.length > 0) tabs.push(tabOf(parts, tab.label));
    }
    tabs.push(...sortedTabs(place.key));
    if (tabs.length > 0) {
      places.push({
        key: place.key,
        label: place.label,
        icon: place.icon,
        group: place.group ?? null,
        tabs,
      });
    }
  }
  const appended = [...suggested.keys()].filter((k) => !presetKeys.has(k));
  for (const key of neutralOrder(appended, firstOrder)) {
    places.push({ ...neutralPlace(key), tabs: sortedTabs(key) });
  }
  return places;
}

/**
 * Settings → Your business by place (step 11 renders it): each pack's settings and set-up lists
 * where the preset files them, else where they suggest (mapped onto the preset's places), else
 * under `settings`. Only what is installed and the caller may read; each says whether the caller
 * may change it. In the preset's order of places, then the rest in the neutral order.
 */
export function buildSettings(
  preset: Menu | null,
  offers: readonly SettingsOffer[],
): PlaceSettings[] {
  const filed = new Map<string, string>();
  for (const [key, held] of Object.entries(preset?.settings ?? {})) {
    for (const pack of held.packs ?? []) filed.set(`settings:${pack}`, key);
    for (const list of held.lists ?? []) filed.set(`list:${list}`, key);
  }
  const byPlace = new Map<string, SettingsEntry[]>();
  for (const offer of offers) {
    const id = `${offer.entry.kind === "packSettings" ? "settings" : offer.entry.kind}:${offer.entry.ref}`;
    const suggested = offer.suggests
      ? preset
        ? (placeForSuggestion(preset, offer.suggests) ?? offer.suggests)
        : offer.suggests
      : GENERAL_SETTINGS_PLACE;
    const key = filed.get(id) ?? suggested;
    const list = byPlace.get(key) ?? [];
    list.push(offer.entry);
    byPlace.set(key, list);
  }
  const presetPlaces = preset?.places ?? [];
  // The business as a whole comes first (General), then the places in the preset's order.
  const general = byPlace.has(GENERAL_SETTINGS_PLACE) ? [GENERAL_SETTINGS_PLACE] : [];
  const known = presetPlaces
    .map((p) => p.key)
    .filter((k) => byPlace.has(k) && k !== GENERAL_SETTINGS_PLACE);
  const rest = neutralOrder(
    [...byPlace.keys()].filter((k) => !known.includes(k) && k !== GENERAL_SETTINGS_PLACE),
    new Map(),
  );
  return [...general, ...known, ...rest].map((key) => ({
    place: key,
    label:
      key === GENERAL_SETTINGS_PLACE
        ? "General"
        : (presetPlaces.find((p) => p.key === key)?.label ?? placeLabel(key)),
    // A pack's settings are edited on the place's own page of Your business (step 11), never
    // under the list of what is installed.
    entries: (byPlace.get(key) ?? [])
      .map((e) =>
        e.kind === "packSettings" ? { ...e, route: `/settings/business/${key}#${e.ref}` } : e,
      )
      // A pack's own settings first, then core's set-up pages, then the set-up lists.
      .sort((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || a.label.localeCompare(b.label)),
  }));
}

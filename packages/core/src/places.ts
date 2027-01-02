// The caller's menu (stage 79 step 5, ADR 1000): places in order, each holding tabs, built from
// the client's preset, what is installed and what the caller passes. `places.mine`
// (operations/places.ts) reads the rows and the gates; this module only arranges them, so the
// arrangement is tested without a database.
//
// - With a preset, the role's menu (`menus[role key]`) in that menu's order, each place holding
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
// - Today's page is built from what packs declare (ADR 1410): a screen suggested as a part of
//   Today (`onToday`) joins the tab holding Today's page, unless the preset mentions the screen.
// - With slices (stage 86 Part B, ADR 1080), `buildSlices` groups the caller's places: the landing
//   place (Today), each slice with the places the caller has in it (a slice with none is dropped),
//   and the places across every slice. A place the product puts in no slice (one an addition
//   brought) is a slice of its own, after the product's (ADR 1002: an addition only adds).
import {
  CORE_PAGES,
  type CorePageId,
  type Menu,
  PLATFORM_PAGE_IDS,
  PLATFORM_PAGES,
  type PlaceItem,
  type PlatformPageId,
  placeForSuggestion,
  platformPagesOf,
  sliceOfPlace,
  tabItems,
} from "@composable-os/products";
import { placeLabel, type ViewFilter } from "@composable-os/sdk";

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
  /**
   * A screen suggested as a part of Today's page (ADR 1410), and its position there. Left out or
   * null: no part of Today unless a preset's Today names it.
   */
  onToday?: { lead: boolean; order: number } | null;
  /** The caller passes its gate. */
  passes: boolean;
  /** A saved view's filter: the records it lists. */
  filter?: ViewFilter | undefined;
}

/** One setting or set-up list of Settings → Your business. */
export interface SettingsEntry {
  /** A pack's typed settings, a set-up list or screen, or one of core's own set-up pages (step 11). */
  kind: "packSettings" | "list" | "screen" | "core";
  /** The pack's id, the list's `<pack>.<object>`, the screen's `<pack>/<key>`, or the core page's id. */
  ref: string;
  label: string;
  /** A list's route, a core page's route; the pack's settings page for a pack. */
  route: string;
  /** The caller may change it (the pack's settings, or add to the list). */
  mayChange: boolean;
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
  Record<string, { label: string; route: string; suggests: string | null }>
> = Object.freeze({
  general: {
    label: "General",
    route: "/settings/general",
    suggests: null,
  },
  locations: { label: "Locations", route: "/settings/locations", suggests: null },
  openingHours: { label: "Opening hours", route: "/settings/opening-hours", suggests: null },
  gettingIn: { label: "Getting in", route: "/settings/getting-in", suggests: null },
  routineEmail: { label: "Messages", route: "/settings/routine-email", suggests: null },
  notices: { label: "Telling people", route: "/settings/notices", suggests: "people" },
  agreements: { label: "Agreements", route: "/settings/agreements", suggests: "people" },
  waivers: { label: "Waivers and photos", route: "/settings/waivers", suggests: "people" },
  health: { label: "Health and waivers", route: "/settings/health", suggests: "people" },
  ages: { label: "Ages and families", route: "/settings/ages", suggests: "people" },
  proof: { label: "Proof for prices", route: "/settings/proof", suggests: "people" },
  warnings: { label: "Warnings and fees", route: "/settings/warnings", suggests: "people" },
  guests: { label: "Guests", route: "/settings/guests", suggests: "people" },
  rewards: { label: "Rewards", route: "/settings/rewards", suggests: "people" },
  notes: { label: "Notes", route: "/settings/notes", suggests: "people" },
  duplicates: { label: "Duplicate settings", route: "/settings/duplicates", suggests: "people" },
  checklists: { label: "Checklists", route: "/settings/checklists", suggests: "team" },
  orders: { label: "Order settings", route: "/settings/orders", suggests: "payments" },
  inbox: { label: "Inbox settings", route: "/settings/inbox", suggests: "inbox" },
});

/** One page of Settings → Platform, as the app draws its card (ADR 1430). */
export interface PlatformEntry {
  /** The page's id in `PLATFORM_PAGES`: `installedFeatures`. */
  id: PlatformPageId;
  label: string;
  description: string;
  /** A lucide icon name. */
  icon: string;
  route: string;
}

/**
 * The pages of Settings → Platform about the AI in the app: the assistant's agents, the models and
 * the AI reviewer. None is shown while AI is turned off (ADR 1800).
 */
export const AI_PLATFORM_PAGES: readonly PlatformPageId[] = ["agents", "ai", "adjudicator"];

/**
 * Settings → Platform for the caller (ADR 1430): the pages the product's menu names, in its
 * order (every page when it names none, and with no product), for an admin; none for anyone else
 * (U14). It arranges what Settings shows and decides no right: each page's operations keep theirs.
 */
export function buildPlatform(
  menu: Pick<Menu, "platform"> | null,
  isAdmin: boolean,
  /** Whether AI is on here (ADR 1800); without it the pages about AI are left out. */
  ai = true,
): PlatformEntry[] {
  if (!isAdmin) return [];
  const pages = platformPagesOf(menu).filter((id) => ai || !AI_PLATFORM_PAGES.includes(id));
  return pages.map((id) => ({ id, ...PLATFORM_PAGES[id] }));
}

/**
 * The addresses of the Platform pages the product leaves out of Settings (ADR 1430), which search
 * does not offer either. None when the menu names no pages, and with no product.
 */
export function platformLeftOut(menu: Pick<Menu, "platform"> | null): string[] {
  const shown = new Set(platformPagesOf(menu));
  return PLATFORM_PAGE_IDS.filter((id) => !shown.has(id)).map((id) => PLATFORM_PAGES[id].route);
}

/**
 * The addresses of every page of the host's own the product leaves out, which search does not
 * offer: the pages its kind of business does not have (`without`, ADR 1440), then the Platform
 * pages it does not show (ADR 1430), then, with AI turned off (ADR 1800), the assistant and the
 * pages about AI. One list, so the app asks one question of an address.
 */
export function pagesLeftOut(menu: Pick<Menu, "platform" | "without"> | null, ai = true): string[] {
  const without = (menu?.without ?? []).flatMap((id) => CORE_PAGE_PLACES[id]?.route ?? []);
  const aiPages = ai
    ? []
    : [
        CORE_PAGE_PLACES.assistant.route,
        ...AI_PLATFORM_PAGES.map((id) => PLATFORM_PAGES[id].route),
      ];
  return [...new Set([...without, ...platformLeftOut(menu), ...aiPages])];
}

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
  proofs: { route: "/proofs", suggests: { key: "people", order: 93 } },
  inbox: { route: "/inbox", suggests: { key: "inbox", order: 0 } },
  orders: { route: "/orders", suggests: { key: "payments", order: 0 } },
  subscriptions: { route: "/subscriptions", suggests: { key: "payments", order: 10 } },
  owing: { route: "/owing", suggests: { key: "payments", order: 20 } },
  tell: { route: "/tell", suggests: { key: "people", order: 94 } },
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
  stock: "package",
  website: "globe",
  screens: "monitor",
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
export function refOf(item: PlaceItem): string {
  if ("screen" in item) return item.screen;
  if ("list" in item) return item.view ? `${item.list}@${item.view}` : item.list;
  return item.core;
}

/** A tab of these parts (at least one), named by `label` or by its first part. */
export function tabOf(parts: PlacePart[], label: string | undefined): PlaceTab {
  const first = parts[0] as PlacePart;
  const named = label ?? first.label;
  const keywords = [...new Set(parts.map((p) => p.label).filter((l) => l !== named))];
  return { key: first.ref, label: named, parts, keywords };
}

/** The core page whose tab is Today's page: the parts of that tab are the page's parts. */
const TODAY_PAGE: CorePageId = "today";

/**
 * Today's page from what packs declare (ADR 1410): the screens suggested as parts of Today
 * (`onToday`) that the caller passes join the tab holding Today's page, after the parts it
 * already has: the leading ones first, each half in the packs' order. A screen the product's menu
 * mentions (`held`: in a place, or left to search) is where the product put it, never added here.
 * A caller without Today's page has no such tab, so nothing is added.
 */
function withTodayParts(
  places: MyPlace[],
  offers: ReadonlyMap<string, Offer>,
  held: ReadonlySet<string>,
): MyPlace[] {
  const suggested = [...offers.values()]
    .filter((o) => o.passes && o.onToday && !held.has(o.part.ref))
    .sort((a, b) => {
      const x = a.onToday as { lead: boolean; order: number };
      const y = b.onToday as { lead: boolean; order: number };
      return (
        Number(y.lead) - Number(x.lead) ||
        x.order - y.order ||
        a.part.label.localeCompare(b.part.label)
      );
    });
  if (!suggested.length) return places;
  let done = false;
  return places.map((place) => ({
    ...place,
    tabs: place.tabs.map((tab) => {
      if (done || !tab.parts.some((p) => p.kind === "core" && p.ref === TODAY_PAGE)) return tab;
      done = true;
      const has = new Set(tab.parts.map((p) => p.ref));
      const parts = [...tab.parts, ...suggested.map((o) => o.part).filter((p) => !has.has(p.ref))];
      return { ...tabOf(parts, tab.label), key: tab.key };
    }),
  }));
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
  /** The caller's role key: `admin`, `member`, `viewer`, or its pack role's key (`staffmember`). */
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
    return withTodayParts(
      neutralOrder([...suggested.keys()], firstOrder)
        .map((key) => ({ ...neutralPlace(key), tabs: sortedTabs(key) }))
        .filter((p) => p.tabs.length > 0),
      offers,
      new Set(),
    );
  }

  // Everything the preset mentions, whether or not this caller sees it: never placed again.
  // What the product leaves out (`without`, ADR 1440) is mentioned too: placed by no suggestion.
  const mentioned = new Set<string>([...(preset.leaves ?? []), ...(preset.without ?? [])]);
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
    for (const ref of [...(held.lists ?? []), ...(held.screens ?? [])]) mentioned.add(ref);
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

  // In the role's menu's order: a shipped product's menus follow its places' order (checkProduct),
  // a bespoke product's may give their own.
  const byKey = new Map(preset.places.map((p) => [p.key, p]));
  const places: MyPlace[] = [];
  for (const key of [...inMenu]) {
    const place = byKey.get(key);
    if (!place) continue;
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
  return withTodayParts(places, offers, mentioned);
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
  const slices = preset?.slices ?? [];
  /** In a menu with slices, a place's settings are its slice's (stage 86 Part B). */
  const grouped = (key: string): string => {
    if (!preset || !slices.length) return key;
    if (slices.some((s) => s.key === key)) return key;
    const at = sliceOfPlace(preset, key);
    return at && at !== "across" && at !== "landing" ? at : key;
  };
  for (const [key, held] of Object.entries(preset?.settings ?? {})) {
    for (const pack of held.packs ?? []) filed.set(`settings:${pack}`, key);
    for (const list of held.lists ?? []) filed.set(`list:${list}`, key);
    for (const screen of held.screens ?? []) filed.set(`screen:${screen}`, key);
  }
  const byPlace = new Map<string, SettingsEntry[]>();
  for (const offer of offers) {
    const id = `${offer.entry.kind === "packSettings" ? "settings" : offer.entry.kind}:${offer.entry.ref}`;
    const suggested = offer.suggests
      ? preset
        ? (placeForSuggestion(preset, offer.suggests) ?? offer.suggests)
        : offer.suggests
      : GENERAL_SETTINGS_PLACE;
    const key = filed.get(id) ?? grouped(suggested);
    const list = byPlace.get(key) ?? [];
    list.push(offer.entry);
    byPlace.set(key, list);
  }
  const presetPlaces = preset?.places ?? [];
  // The business as a whole comes first (General), then the places in the preset's order.
  const general = byPlace.has(GENERAL_SETTINGS_PLACE) ? [GENERAL_SETTINGS_PLACE] : [];
  // Slices first, in their order, then the places (across every slice) in theirs.
  const known = [
    ...new Set([...slices.map((s) => s.key), ...presetPlaces.map((p) => p.key)]),
  ].filter((k) => byPlace.has(k) && k !== GENERAL_SETTINGS_PLACE);
  const rest = neutralOrder(
    [...byPlace.keys()].filter((k) => !known.includes(k) && k !== GENERAL_SETTINGS_PLACE),
    new Map(),
  );
  return [...general, ...known, ...rest].map((key) => ({
    place: key,
    label:
      key === GENERAL_SETTINGS_PLACE
        ? "General"
        : (slices.find((s) => s.key === key)?.label ??
          presetPlaces.find((p) => p.key === key)?.label ??
          placeLabel(key)),
    // A pack's settings are edited on the place's own page of Your business (step 11), never
    // under the list of what is installed.
    entries: (byPlace.get(key) ?? [])
      .map((e) =>
        e.kind === "packSettings" ? { ...e, route: `/settings/business/${key}#${e.ref}` } : e,
      )
      // A pack's own settings first, then core's set-up pages, then the set-up screens and lists.
      .sort((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || a.label.localeCompare(b.label)),
  }));
}

/** One slice of the caller's menu (stage 86 Part B, ADR 1080). */
export interface MySlice {
  key: string;
  /** Its name. */
  label: string;
  icon: string | null;
  /** The caller's places in it, by key, in the menu's order: at least one. */
  places: string[];
  /** Settings → Your business at this slice's group, when the caller has one; else null. */
  settingsRoute: string | null;
  /** The words of the link to it ("Class settings"). */
  settingsLabel: string;
  /** The packs whose screens and lists its places hold: what a Today item's dot is for. */
  packs: string[];
}

export interface MySlices {
  /** The place everyone lands on (Today), when the caller has it; null with no slices. */
  landing: string | null;
  /** The caller's slices, in the product's order, then any an addition brought. */
  slices: MySlice[];
  /** The caller's places across every slice (People, Payments, Reports, Settings). */
  across: string[];
}

/** The pack a part comes from (`bookings/desk`, `shop.item@stock`), or null for core's own. */
export function packOfPart(part: PlacePart): string | null {
  if (part.kind === "core") return null;
  const pack = part.ref.split(/[./]/)[0] ?? "";
  return pack && pack !== "core" ? pack : null;
}

/**
 * The caller's places grouped into the product's slices (stage 86 Part B): the landing place,
 * each slice holding at least one of the caller's places, and the places across. A menu with no
 * slices gives none: the places are the menu, as before. Pure, so the grouping is tested without
 * a database; `settings` is `buildSettings`'s answer for the same caller.
 */
export function buildSlices(
  preset: Menu | null,
  places: readonly MyPlace[],
  settings: readonly PlaceSettings[],
): MySlices {
  if (!preset?.slices?.length) return { landing: null, slices: [], across: [] };
  const mine = new Map(places.map((p) => [p.key, p]));
  const placed = new Set<string>();
  const slices: MySlice[] = [];
  const sliceOf = (
    key: string,
    label: string,
    icon: string | null,
    keys: string[],
    settingsLabel?: string,
  ): MySlice => {
    const held = keys.map((k) => mine.get(k)).filter((p): p is MyPlace => p !== undefined);
    const packs = new Set<string>();
    for (const place of held) {
      for (const tab of place.tabs) {
        for (const part of tab.parts) {
          const pack = packOfPart(part);
          if (pack) packs.add(pack);
        }
      }
    }
    return {
      key,
      label,
      icon,
      places: held.map((p) => p.key),
      settingsRoute: settings.some((g) => g.place === key) ? `/settings/business/${key}` : null,
      settingsLabel: settingsLabel ?? `${label} settings`,
      packs: [...packs].sort(),
    };
  };
  // In the role's menu's order (`buildPlaces`), within each slice.
  const order = places.map((p) => p.key);
  for (const slice of preset.slices) {
    const keys = order.filter((k) => slice.places.includes(k));
    for (const k of keys) placed.add(k);
    if (keys.length === 0) continue;
    slices.push(sliceOf(slice.key, slice.label, slice.icon, keys, slice.settingsLabel));
  }
  const landing = preset.landing && mine.has(preset.landing) ? preset.landing : null;
  if (landing) placed.add(landing);
  const across = order.filter((k) => preset.across?.includes(k));
  for (const k of across) placed.add(k);
  // What the product puts in no slice (an addition's place): a slice of its own, after the rest.
  const taken = new Set(slices.map((s) => s.key));
  for (const place of places) {
    if (placed.has(place.key)) continue;
    const key = taken.has(place.key) ? `${place.key}Added` : place.key;
    taken.add(key);
    slices.push(sliceOf(key, place.label, place.icon, [place.key]));
  }
  return { landing, slices, across };
}

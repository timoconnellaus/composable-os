// What a product is (stage 81, ADR 1002): what one kind of business runs, as a typed value in the
// repository. Its packs, its menu (stage 79, ADR 1000: which places the business has and in what
// order, what each holds as tabs, the order and labels of a record page's tabs; stage 86, ADR
// 1080: how the places group into slices, which slices and places each role sees, what each
// slice's home shows and what its settings hold) and its words (its glossary and message file). It
// is named for a kind of business (`gym`, `crm`), never for a client, and nothing of it is stored
// per client (the owner withdrew a client's own words on 2026-12-01, ADR 1000 as amended).
//
// A product names what packs offer; it declares nothing. The check (check.ts) holds it to what
// the release's packs really declare.
import type { Glossary } from "@composable-os/sdk/messages";
import type { CorePageId } from "./core-pages.ts";

/**
 * One thing a tab shows:
 *   - `screen`: a pack's staff screen, `<pack>/<key>` (`bookings/desk`; core's own is `core/desk`);
 *   - `list`: the list of one kind of record, `<pack>.<object>`, optionally opened on one of its
 *     pack's saved views (`view`, the view's key);
 *   - `core`: one of the host's own pages (`CORE_PAGES`).
 */
export type PlaceItem = { screen: string } | { list: string; view?: string } | { core: CorePageId };

/**
 * One tab of a place. Usually one item, named by `label` or, left out, by the item's own name
 * (the screen's label, the object's plural, the core page's label). A tab of several `parts` is
 * one tab showing them one under another, and needs a label ("To review": suggested contacts and
 * duplicates).
 */
export type PlaceTab = (PlaceItem & { label?: string }) | { label: string; parts: PlaceItem[] };

/** One place: an entry of the menu, in the business's words. */
export interface MenuPlace {
  /** The place's key in this menu: one camelCase word (`classes`, `myShifts`). */
  key: string;
  /** Its name in the menu, in the words of this kind of business: "Classes". */
  label: string;
  /** A lucide icon name: `calendar-days`. */
  icon: string;
  /**
   * A heading the menu shows over this place and the others that name it (an area of the
   * business: "Sales"). ADR 1000 decision 8: the format allows it and no product uses it yet.
   */
  group?: string;
  /** Its tabs, in order. The first is what the menu entry opens. */
  holds: PlaceTab[];
}

/** What of Settings → Your business sits under one slice (or across the business, General). */
export interface MenuPlaceSettings {
  /** Packs whose typed settings are edited here. */
  packs?: string[];
  /** Lists set up here, `<pack>.<object>`: set-up objects, and lists that are set-up to this business. */
  lists?: string[];
  /**
   * A pack's set-up screens, `<pack>/<key>` (Team's patterns, who may do what, checklists): a
   * screen a person goes to to set the business up, not to do the day's work (stage 86 Part J).
   */
  screens?: string[];
}

/** What a slice's home shows (stage 86 Part D): how it is going, and what needs doing. */
export interface MenuSliceHome {
  /** Today items it shows as numbers, `<pack>.<item>` (or `host.<item>`), in order. */
  numbers?: string[];
  /** The `work` object whose waiting rows it lists, `<pack>.<object>`. */
  queue?: string;
  /** A pack screen that is the home instead of the shared part, `<pack>/<key>`. */
  screen?: string;
}

/**
 * One slice (ADR 1080 decision 2): an area of the business with its own work, its own home, a
 * short menu and its own settings. Its menu is its home, its places and its settings link.
 */
export interface MenuSlice {
  /** One camelCase word, neutral where a pack may suggest it (`shop`, `events`, `team`). */
  key: string;
  /** A key of the product's message file (`slice.shop`): its name in the top bar. */
  label: string;
  /** A lucide icon name. */
  icon: string;
  home?: MenuSliceHome;
  /** Its places' keys, in menu order: at most five (U29). */
  places: string[];
  /** What Settings → Your business holds for this slice (`/settings/business/<key>`). */
  settings?: MenuPlaceSettings;
}

/** What one role sees (stage 86 Part B). */
export interface RoleMenu {
  /**
   * The slices this role sees, in the product's order; or, for a role that sees part of a slice
   * (the coach), slice key → the place keys it sees there, in the slice's order.
   */
  slices: string[] | Record<string, string[]>;
  /** The keys of `across` this role sees, in its order. */
  across: string[];
}

/** One tab of a record page: a question about the record (U26). */
export interface MenuRecordTab {
  /** The tab key packs join (step 9). */
  key: string;
  label: string;
}

/**
 * A product's menu: the places and their tabs, grouped into slices and across the business (stage
 * 86, ADR 1080), each role's menu, and Settings by slice.
 */
export interface Menu {
  /**
   * Every place: the landing place's, each slice's and those across the business. Each is in
   * exactly one slice or across, never both (U2); only `landing` is in neither.
   */
  places: MenuPlace[];
  /**
   * The place of Today (its key): the first link across the top and where everyone lands. It is
   * not a slice (stage 86 Part B). Every role that may open something in it has it.
   */
  landing: string;
  /** The slices, in the order of the links across the top. */
  slices: MenuSlice[];
  /** The places across every slice, in order: People, Payments, Reports and Settings. */
  across: string[];
  /**
   * Each role's menu, by role key: core's (`admin`, `member`, `viewer`) and pack role keys
   * (`coach`, `door`, `team`, `stockroom`; ADR 0990). A place is still shown only when it holds
   * something the person may open, and a slice only when one of its places is.
   */
  menus: Record<string, RoleMenu>;
  /** Where each of the host's own Today items sits: `host.<item>` → a slice key or `across` (default). */
  today?: Record<string, string>;
  /**
   * How a pack's suggested key maps onto this menu, for a screen or a list the menu does not hold
   * (a pack the product does not list, an organisation's own extension's): a suggested place key
   * to a place key, or a suggested slice key to a slice key. A suggested key that is a place's or
   * a slice's own key needs no entry.
   */
  absorbs?: Record<string, string>;
  /** Settings → Your business across the business (General); each slice holds its own. */
  settings?: MenuPlaceSettings;
  /**
   * What a pack of the product offers that the menu puts in no place, reached by links and
   * search only: `<pack>/<screen>` or `<pack>.<object>`.
   */
  leaves?: string[];
  /**
   * The order and labels of a record page's tabs, by object (`person`, `<pack>.<object>`): each a
   * tab key core or packs name (stage 79 step 9). A page the menu orders lists every key core and
   * the product's packs add to it; a key another pack brings follows, labelled by its words.
   */
  recordTabs?: Record<string, MenuRecordTab[]>;
}

export interface Product {
  /** `gym`, `crm`: what a client names (its `COS_PRODUCT`, stage 81 step 3). */
  id: string;
  /** The kind of business, for an operator choosing one: "Gym". */
  label: string;
  /**
   * The packs it runs, each with what it requires. For each, every screen and list that suggests a
   * place, every set-up list and the pack's settings must be held by the menu or named in
   * `menu.leaves`: a pack that adds a screen fails the check until the product says where it goes.
   * The menu names no pack this does not list.
   */
  packs: string[];
  /**
   * Packs the product once listed and has dropped (stage 81 step 4): every client that has one
   * installed keeps it, updated by each release, until an operator uninstalls it; no client is
   * given it anew. A pack never simply leaves a product: `checkHistory` refuses a pack that was
   * listed (`products/released.json`) and is now in neither `packs` nor this.
   */
  retired?: string[];
  menu: Menu;
  /**
   * The product's terms for what packs name neutrally (stage 86 Part H, ADR 0980): each with its
   * one and other forms, over the platform's defaults (`DEFAULT_GLOSSARY`). A pack's messages
   * write `{term:person}`; the gym says "member" where the CRM says "client".
   */
  glossary: Glossary;
  /** The product's message file, English (`products/<id>/messages/en.ts`): its slices' names. */
  messages: Readonly<Record<string, string>>;
}

/** Declares a product. The check, not this, holds it to the packs. */
export function defineProduct<const P extends Product>(product: P): P {
  return product;
}

/** The items of a tab, whether it has one or several parts. */
export function tabItems(tab: PlaceTab): PlaceItem[] {
  return "parts" in tab ? tab.parts : [tab];
}

/** An item as one string, for messages and for telling two apart: `screen bookings/desk`. */
export function itemRef(item: PlaceItem): string {
  if ("screen" in item) return `screen ${item.screen}`;
  if ("list" in item) return `list ${item.list}`;
  return `core ${item.core}`;
}

/**
 * The key `suggested` lands on among `keys`: the one `absorbs` maps it to when that is one of
 * them, else its own when it is one of them, else null.
 */
function landsOn(menu: Menu, suggested: string, keys: readonly string[]): string | null {
  const mapped = menu.absorbs?.[suggested];
  if (mapped !== undefined && keys.includes(mapped)) return mapped;
  return keys.includes(suggested) ? suggested : null;
}

/** The place of this menu a pack's suggested key lands in, or null when it has none for it. */
export function placeForSuggestion(menu: Menu, suggested: string): string | null {
  return landsOn(
    menu,
    suggested,
    menu.places.map((p) => p.key),
  );
}

/** The slice of this menu a pack's suggested slice key lands in, or null when it has none. */
export function sliceForSuggestion(menu: Menu, suggested: string): string | null {
  return landsOn(
    menu,
    suggested,
    menu.slices.map((s) => s.key),
  );
}

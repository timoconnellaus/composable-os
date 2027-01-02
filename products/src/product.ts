// What a product is (stage 81, ADR 1002): what one kind of business runs, as a typed value in the
// repository. Its packs, its menu (stage 79, ADR 1000: which places the business has and in what
// order, what each holds as tabs, which role sees which place, where each pack's settings and
// set-up lists sit in Settings, the order and labels of a record page's tabs) and its words. It is
// named for a kind of business (`gym`, `crm`), never for a client, and nothing of it is stored per
// client (the owner withdrew a client's own words on 2026-12-01, ADR 1000 as amended).
//
// A product names what packs offer; it declares nothing. The check (check.ts) holds it to what
// the release's packs really declare.
import { PRODUCT_THEMES, type ProductTheme } from "@composable-os/product/themes";
import type { Glossary } from "@composable-os/sdk/messages";
import type { CorePageId } from "./core-pages.ts";
import type { PlatformPageId } from "./platform-pages.ts";
import type { SetupEntry } from "./setup.ts";
import type { SideMenu } from "./side-menu.ts";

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

/** What of Settings → Your business sits under one place. */
export interface MenuPlaceSettings {
  /** Packs whose typed settings are edited here. */
  packs?: string[];
  /** Lists set up here, `<pack>.<object>`: set-up objects, and lists that are set-up to this business. */
  lists?: string[];
  /** Screens things are set up on, `<pack>/<screen>`: a page of these settings, in no place's menu. */
  screens?: string[];
}

/** One tab of a record page: a question about the record (U26). */
export interface MenuRecordTab {
  /** The tab key packs join (step 9). */
  key: string;
  label: string;
}

/**
 * One slice (stage 86 Part B, ADR 1080 decision 2): an area of the business with its own work and
 * its own settings. A slice groups places, for Settings and for the names of the app's pages; it
 * holds none of its own. What staff see is the side menu (ADR 2700).
 */
export interface MenuSlice {
  /** One camelCase word: `classes`, `shop`. */
  key: string;
  /** Its name, in the words of this kind of business: "Classes". */
  label: string;
  /** A lucide icon name: `calendar-days`. */
  icon: string;
  /** Its places' keys, in order: five at most (U29). */
  places: string[];
  /**
   * The words of the link to its settings ("Class settings"); left
   * out, "<label> settings". The link opens Settings → Your business at this slice's group:
   * `settings[key]`, the slice's own key there.
   */
  settingsLabel?: string;
}

/** A staff role a product may name: core's, and a manager (a member with more granted). */
export type StaffRole = "admin" | "manager" | "member" | "viewer";

/** A staff role's name and one line on what it may do. */
export interface StaffRoleWords {
  label: string;
  description: string;
}

/** A product's menu: the places, their tabs, each role's menu and Settings by place. */
export interface Menu {
  /** The places, in menu order. A role's menu is some of these, in this order. */
  places: MenuPlace[];
  /**
   * The slices (stage 86, ADR 1080), in the product's order. Left out: no slices. Each place is in
   * one slice, or is `landing` or in `across` (U2).
   */
  slices?: MenuSlice[];
  /** With slices: the place everyone lands on, Today. */
  landing?: string;
  /** With slices: the places that serve every slice (People, Payments). */
  across?: string[];
  /**
   * The one side menu (ADR 2700): what this menu's places hold, arranged into areas and their
   * pages, for every business of the product. It opens nothing the places do
   * not. Left out: a plain one, with an area for each place.
   */
  sideMenu?: SideMenu;
  /**
   * Each role's menu, by role key: core's (`admin`, `member`, `viewer`) and pack role keys
   * (`staffmember`, `door`, `team`, `stockroom`; ADR 0990). The value is the place keys that role sees.
   * A place is still shown only when it holds something the person may open.
   */
  menus: Record<string, string[]>;
  /**
   * How a pack's suggested place key maps onto this menu's places, for a screen or a list the
   * menu does not hold (a pack the product does not list, an organisation's own extension's):
   * suggested key to place key. A suggested key that is a place's own key needs no entry.
   */
  absorbs?: Record<string, string>;
  /**
   * Where each pack's settings and set-up lists sit in Settings → Your business, by place key, or
   * by slice key in a menu with slices (a slice's settings link opens its group).
   */
  settings?: Record<string, MenuPlaceSettings>;
  /**
   * Settings → Platform (ADR 1430): the pages of the machinery this product's admins see there,
   * in this order, each an id of `PLATFORM_PAGES`. Left out: every page, in the catalogue's order.
   * An empty list: no Platform section. A page left out is not shown or offered by search; its
   * address still opens for an admin, and no permission changes.
   */
  platform?: readonly PlatformPageId[];
  /**
   * What a pack of the product offers that the menu puts in no place, reached by links and
   * search only: `<pack>/<screen>` or `<pack>.<object>`.
   */
  leaves?: string[];
  /**
   * The host's own pages this kind of business does not have (ADR 1440): core page ids
   * (`suggestedContacts`). The menu puts one in no place, by suggestion either, and search
   * does not offer it. Nothing else changes: the page, its operations and their
   * permissions are the host's as before, so a business that adds to the product loses no data.
   * A page named here is held by no place. Left out: none.
   */
  without?: CorePageId[];
  /**
   * The order and labels of a record page's tabs, by object (`person`, `<pack>.<object>`): each a
   * tab key core or packs name (stage 79 step 9). A page the menu orders lists every key core and
   * the product's packs add to it; a key another pack brings follows, labelled by its words.
   */
  recordTabs?: Record<string, MenuRecordTab[]>;
}

export { PRODUCT_THEMES, type ProductTheme };

/** Whether a value names a product theme. */
export function isProductTheme(value: unknown): value is ProductTheme {
  return typeof value === "string" && (PRODUCT_THEMES as readonly string[]).includes(value);
}

/**
 * What a product may require the owner to choose before setup closes (the setup wizard, ADR
 * 0167): `timezone`, the organisation's time zone, which its days are counted in; `name`, the
 * organisation's name.
 */
export const SETUP_REQUIREMENTS = ["timezone", "name"] as const;

/** One of the setup requirements: `timezone`, `name`. */
export type SetupRequirement = (typeof SETUP_REQUIREMENTS)[number];

/**
 * One line of the "Get started" list a product's setup screen leaves on Today (the owner,
 * 2026-12-22): something a new business usually does next, never required.
 */
export interface GetStartedItem {
  /** One camelCase word, the item's own in this product: `class`. */
  key: string;
  /** What to do, in the business's words: "Add a class". */
  label: string;
  /** Where that is done, as the menu says it: "Classes". */
  in: string;
  /**
   * What it opens: the list of one kind of record of a listed pack (`<pack>.<object>`), one of its
   * screens (`<pack>/<key>`), the import of people or organisations from a file, or one of the
   * platform's settings pages.
   */
  opens:
    | { list: string }
    | { screen: string }
    | { import: "person" | "organisation" }
    | { settings: (typeof GET_STARTED_SETTINGS)[number] };
}

/** The settings pages a "Get started" item can open. */
export const GET_STARTED_SETTINGS = ["opening-hours", "getting-in"] as const;

/**
 * One way a new business can start (stage 191, ADR 2513): "Classes" or "Open gym". It sets the
 * ordinary settings and makes the ordinary records its entries name, once, when setup first
 * closes; nothing remembers it afterwards, so every value is changed where it always is.
 */
export interface SetupStart {
  /** One camelCase word, the start's own in this product: `openGym`. */
  key: string;
  /** What it is called on the screen: "Open gym". */
  label: string;
  /** What it gives, in a line: every value it sets that a person would notice. */
  line: string;
  /**
   * What it sets and makes, as `setup` entries: settings of a listed pack, and records with a
   * `find`, so setting up again after a failure makes nothing twice. No references and no calls.
   */
  entries: readonly SetupEntry[];
  /** The "Get started" items it shows, by key, in order. */
  getStarted: readonly string[];
}

/**
 * A product's own setup screen (the owner, 2026-12-22): one screen in place of the setup wizard's
 * steps, asking the business's name, time zone, country and currency (the organisation's general
 * settings, nothing of its own), then Today with a "Get started" list that can be dismissed.
 */
export interface SetupScreen {
  /** The screen's heading: "Your gym". */
  title: string;
  /** The label of the business's name: "Gym name". */
  nameLabel: string;
  /** What the name's field says when it is left empty: "Enter the gym's name". */
  nameMissing: string;
  /** Today's "Get started" list, in order. Empty: none. */
  getStarted: readonly GetStartedItem[];
  /** The ways a new business can start, the first picked already. Left out: no such question. */
  starts?: { label: string; choices: readonly SetupStart[] };
}

export interface Product {
  /** `gym`, `crm`: what a client names (its `COS_PRODUCT`, stage 81 step 3). */
  id: string;
  /** The kind of business, for an operator choosing one: "Gym". */
  label: string;
  /**
   * The theme its staff app wears, on the web and the phone (ADR 1041 as amended 2026-12-11): a
   * mode of the library's Brand (`PRODUCT_THEMES`), light and dark. Left out: the default look
   * (Composable OS). A client's own brand never replaces it; its logo and accent sit over it.
   */
  theme?: ProductTheme;
  /**
   * What the owner must choose before the setup wizard closes, completed or skipped (stage 100,
   * the gym's time zone): the host refuses `setup.finish` until each is chosen, and the wizard
   * offers no Skip meanwhile. Left out: nothing.
   */
  setupRequires?: readonly SetupRequirement[];
  /**
   * Its own setup screen, shown in place of the setup wizard's steps (the gym's "Your gym"). Left
   * out: the wizard.
   */
  setupScreen?: SetupScreen;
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
   * The product's own words for the platform's terms (stage 78 step 10, stage 86 Part H, ADR
   * 1400), by term key, each for one and for other: `customer: { one: "member", other:
   * "members" }`. Packs name these things neutrally (`{term:customer}`); every label and message
   * that refers to a term reads in these words for every business of the product. A term left
   * out keeps the platform's word. The menu's labels are the product's own words already and are
   * written out. Left out: the platform's words throughout.
   */
  glossary?: Glossary;
  /**
   * The product's own words for what a pack leaves to it (ADR 0980 decision 5, ADR 1370 as
   * amended 2026-12-22), by `<pack>.<key>`: a whole line a pack's screen shows, where a term in
   * the glossary is not enough ("Want free trials and offers by text?"). `screens.mine` gives
   * them to the pack's screen, which falls back to its own neutral words. Left out: the pack's.
   */
  words?: Readonly<Record<string, string>>;
  /**
   * What this kind of business calls the staff roles (ADR 2461), each with a line on what it may
   * do: a gym's admin is its Owner and a member of staff is the Front desk. A pack's fixed role
   * (Coach) brings its own words. The role itself, and what it may do, never changes. Left out,
   * whole or one: the platform's words.
   */
  staffRoles?: Readonly<Partial<Record<StaffRole, StaffRoleWords>>>;
  /**
   * One short line for a pack's fixed role, by the role's key (`staffmember`), shown where an
   * admin picks a role (ADR 2461). A role several packs declare reads as a long list without one.
   * The whole description still shows for the role picked. Left out: the packs' description.
   */
  packRoleLines?: Readonly<Record<string, string>>;
  /**
   * The set-up records and settings a business starts with, in order (stage 91 Part B, ADR 1160):
   * written in `products/<id>/setup.ts`. Each entry makes a record of a listed pack's object (or
   * renames one of its seed records), sets a listed pack's or core's settings, or calls another
   * operation setup may call. The check holds it to what the packs declare; `released.json`
   * keeps every key a release shipped. Left out: none.
   */
  setup?: readonly SetupEntry[];
  /**
   * The switchable parts of each listed pack the product turns on (stage 91 Part E, ADR 1160;
   * stage 78's `parts` with `switchable: true`), by pack id: `{ bookings: ["waitlist"] }`. A part
   * with `needs` and no `switchable` turns on by itself and is never listed. The check refuses a
   * pack the product does not list and a name that is not a switchable part of it;
   * `released.json` keeps every part a release shipped. Left out: none.
   */
  features?: Readonly<Record<string, readonly string[]>>;
  /**
   * Parts the product once turned on and has dropped (stage 91 Part E): each stays on for every
   * business that has it on, and is turned on for none anew, as a retired pack is kept.
   * `checkHistory` refuses a released part in neither `features` nor this.
   */
  retiredFeatures?: Readonly<Record<string, readonly string[]>>;
  /**
   * Whether a business of this product has Build (ADR 1420; the builder, ADR 1090): the frame's
   * Build link, the page at `/build`, the builder's chat and the `build.*` operations. Left out:
   * it has. `false` turns all of it off, in the host: the business keeps what it has published,
   * and saved views and dashboards are made on their own screens and by the Assistant.
   */
  build?: boolean;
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

/** An item with its saved view: what tells two of one list apart (`list shop.variant@stock`). */
export function itemKey(item: PlaceItem): string {
  return "list" in item && item.view ? `${itemRef(item)}@${item.view}` : itemRef(item);
}

/** The place of this menu a pack's suggested key lands in, or null when it has none for it. */
export function placeForSuggestion(menu: Menu, suggested: string): string | null {
  const key = menu.absorbs?.[suggested] ?? suggested;
  return menu.places.some((p) => p.key === key) ? key : null;
}

/** Where a place sits in a menu with slices: a slice's key, `across`, `landing`, or null. */
export function sliceOfPlace(
  menu: Pick<Menu, "slices" | "landing" | "across">,
  key: string,
): string | null {
  if (menu.landing === key) return "landing";
  for (const slice of menu.slices ?? []) if (slice.places.includes(key)) return slice.key;
  return menu.across?.includes(key) ? "across" : null;
}

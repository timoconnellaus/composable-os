// The one side menu (ADR 2700): a product's areas, each with its pages, for every
// business of the product. It is written beside the menu it rearranges and takes nothing from it: `menu.places`, `menu.slices` and `menu.menus` stay
// as they are, and decide what each role may reach. A product with none gets a plain one, an area for each
// place (`PLAIN_SIDE_MENU`, packages/core/src/side-menu.ts).
//
// - An area is a line of the side menu; it opens in place to show its pages. Two levels, never a
//   third. An area with one page has no pages to show: it is the page.
// - A page holds what the menu's places hold (screens, lists, core pages). A page of several is
//   drawn with its tabs across its top, as a place is.
// - A role sees the areas and pages it is given here, less whatever it may not open. A role not
//   named here has the admin's (a pack's role, every area holding something it may open).
// - Settings is one place at the foot, with a menu of its own.

import type { CorePageId } from "./core-pages.ts";
import type { PlatformPageId } from "./platform-pages.ts";
import type { PlaceItem, PlaceTab } from "./product.ts";

/**
 * What a line of a page's mixed list says that is no field: what kind of thing it is (its row's
 * `kind`), the record's own name, or the time the list is in order of (`SideRow.at`).
 */
export const SIDE_CELL_KIND = "#kind";
export const SIDE_CELL_RECORD = "#record";
export const SIDE_CELL_WHEN = "#when";
/** What a core page's line says: how much is owed, and what it is about. */
export const SIDE_CELL_AMOUNT = "#amount";
export const SIDE_CELL_ABOUT = "#about";

/** One thing's lines in its page's mixed list (`SidePage.all`). */
export interface SideRow {
  /** What one is, in a word or two: "Post". */
  kind: string;
  /** The field the line is named by, where that isn't the record's own name: who it is about. */
  name?: string;
  /** By column key: the field shown there, or one of the `#` words above. */
  cells?: Readonly<Record<string, string>>;
  /** The date the line stands in the list by: when it was made, unless this field says. */
  at?: string;
}

/** How a page with views shows one of the things it holds. */
export interface SideView {
  /** Its button is there only while there are any (`any`), or it has none and search opens it (`search`). */
  shown?: "any" | "search";
  /** Its button says how many there are: for what waits on someone, the number of lines it opens. */
  count?: boolean;
  /** Its lines in the page's mixed list. Left out: none. */
  row?: SideRow;
  /** A screen's count and lines are read from this list, the records whose field is this. */
  reads?: { list: string; where: { field: string; is: string } };
}

export type SideTab = PlaceTab & SideView;

/** One page of an area. */
export interface SidePage {
  /** One camelCase word, the page's own in the whole side menu: `timetable`. */
  key: string;
  label: string;
  /** What it shows, each a tab when there are several, or one of its views. */
  holds: SideTab[];
  /**
   * It is one page with several views, not several pages: its name stays over every view, with a
   * button for each under it, and it has no row of tabs. A saved view may stand here for its list.
   */
  views?: boolean;
  /**
   * Its first view: the things it holds that have a `row`, in one list. The first column is what
   * each line is named by. `add` is the button for making one of them: "Add to website". It is
   * newest first, or `oldest` first.
   */
  all?: {
    label: string;
    columns: readonly { key: string; label: string }[];
    add?: string;
    oldest?: boolean;
  };
  /** Words people know it by that it does not say: its old names (U16), found by search. */
  words?: readonly string[];
}

/** One area: a line of the side menu. */
export interface SideArea {
  /** One camelCase word: `classes`. */
  key: string;
  label: string;
  /** A lucide icon name. */
  icon: string;
  /** A line is drawn over it: the areas about running the business start here. */
  line?: boolean;
  /** Its pages, in order: six at most. The area opens on the first. */
  pages: SidePage[];
  /** Its settings: a group of Settings → Your business (`menu.settings`, a place or a slice), and the link's words. */
  settings?: { group: string; label: string };
}

/** Settings → People and access: the host's own pages about who signs in and what they may do. */
export const ACCESS_PAGES = {
  users: { label: "Users and roles", route: "/settings/users", adminOnly: false },
  approvalPolicy: {
    label: "Approval policy",
    route: "/settings/approval-policy",
    adminOnly: false,
  },
  assignmentRules: {
    label: "Assignment rules",
    route: "/settings/assignment-rules",
    adminOnly: false,
  },
  devices: { label: "Devices", route: "/settings/devices", adminOnly: true },
  connectedApps: { label: "Connected apps", route: "/settings/connected-apps", adminOnly: true },
  supportAccess: { label: "Support access", route: "/settings/support-access", adminOnly: true },
} as const satisfies Record<string, { label: string; route: string; adminOnly: boolean }>;
export type AccessPageId = keyof typeof ACCESS_PAGES;

/**
 * One line of the settings menu: one of core's own set-up pages (`general`), a group of Settings →
 * Your business, a Platform page, a page of People and access, or a page of the menu.
 */
export type SideSettingsItem = (
  | { setting: string }
  | { group: string }
  | { platform: PlatformPageId }
  | { access: AccessPageId }
  | { page: PlaceItem }
) & { label: string; words?: readonly string[] };

export interface SideSettingsGroup {
  label: string;
  items: SideSettingsItem[];
  /**
   * The groups of Settings → Your business no line names (a pack added to the product) are listed
   * here, by their own names. One group of the menu says so.
   */
  rest?: boolean;
}

/** What Add makes with a form of its own, whatever page is open. */
export const SIDE_CREATES = ["person", "organisation", "task"] as const;
export type SideCreate = (typeof SIDE_CREATES)[number];

/**
 * One line of Add, in the top bar: a form, or a page of the menu something is made on (the front
 * desk for a sale). A list made by hand opens with its form.
 */
export type SideAdd = {
  /** One camelCase word: `member`. */
  key: string;
  label: string;
  /** A lucide icon name. */
  icon: string;
} & ({ create: SideCreate } | { opens: PlaceItem });

/** What one role sees of the side menu. */
export interface SideRole {
  /** Its areas, in the menu's order: a key for the whole area, or some of its pages. */
  areas: readonly (string | { key: string; pages: readonly string[] })[];
  /** The areas along the foot of a phone, in order: five at most. */
  bar: readonly string[];
  /** What it adds from the top bar, by key, in order; less what it may not. */
  add: readonly string[];
}

export interface SideMenu {
  areas: SideArea[];
  /** Everything Add may offer; a role is given some (`SideRole.add`). */
  add: SideAdd[];
  /**
   * By role key, as `menu.menus`. The admin's is always given. `manager` (`SIDE_MANAGER`) is a member
   * who is a manager (ADR 2461), and sees the member's when it is left out.
   */
  roles: Record<string, SideRole>;
  settings: {
    /** The way back from the settings menu: "Back to the gym". */
    back: string;
    groups: SideSettingsGroup[];
  };
}

/** A manager's key in `roles`: a manager is a member with more granted, and no role of `menu.menus`. */
export const SIDE_MANAGER = "manager";

/** How many areas a side menu has at most, Settings among them. */
export const SIDE_AREAS_MAX = 12;
/** How many pages an area has at most. */
export const SIDE_PAGES_MAX = 6;
/** The core pages whose view can say how many there are. */
export const SIDE_COUNT_PAGES: readonly CorePageId[] = ["proofs", "duplicates"];
/** The core pages with lines for a mixed list, and what each line can say. */
export const SIDE_ROW_PAGES: Readonly<Partial<Record<CorePageId, readonly string[]>>> = {
  owing: [SIDE_CELL_KIND, SIDE_CELL_WHEN, SIDE_CELL_AMOUNT, SIDE_CELL_ABOUT],
  inbox: [SIDE_CELL_KIND, SIDE_CELL_WHEN, SIDE_CELL_ABOUT],
};
/** What a list's line can say that is no field. */
export const SIDE_LIST_CELLS: readonly string[] = [
  SIDE_CELL_KIND,
  SIDE_CELL_RECORD,
  SIDE_CELL_WHEN,
];
/** How many places the bar along the foot of a phone has. */
export const SIDE_BAR_MAX = 5;

/** The core page Settings is: it is the foot of the menu, in no area. */
export const SIDE_SETTINGS_PAGE: CorePageId = "settings";

/** Core's own set-up pages a settings line may lead to (`setting`): the keys of core's `CORE_SETTINGS`. */
export const SIDE_SETTINGS: readonly string[] = [
  "general",
  "openingHours",
  "locations",
  "gettingIn",
  "routineEmail",
  "notices",
  "agreements",
  "waivers",
  "health",
  "ages",
  "proof",
  "warnings",
  "guests",
  "rewards",
  "notes",
  "duplicates",
  "checklists",
  "orders",
  "inbox",
];

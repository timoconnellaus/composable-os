// The one side menu (ADR 2700): a product's areas, each with its pages, in place of the slices
// across the top, for a business whose switch is on (`COS_SIDE_MENU`). It is written beside the
// menu it rearranges and takes nothing from it: `menu.places`, `menu.slices` and `menu.menus` stay
// as they are, decide what each role may reach, and are the whole menu while the switch is off.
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

/** One page of an area. */
export interface SidePage {
  /** One camelCase word, the page's own in the whole side menu: `timetable`. */
  key: string;
  label: string;
  /** What it shows, each a tab when there are several. */
  holds: PlaceTab[];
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
  "agreements",
  "waivers",
  "ages",
  "proof",
  "notes",
  "duplicates",
  "checklists",
  "orders",
  "inbox",
];

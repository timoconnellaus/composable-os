// What search offers beyond the person's menu: the app's own pages no place holds, and the names a
// page had before. Shared by the command palette and the one side menu's search (ADR 2700).

import type { MyPlaces } from "@composable-os/core";
import {
  MAIN_NAV,
  type NavItem,
  NOTIFICATIONS_NAV,
  navItemShown,
  SETTINGS_NAV,
  STATUS_NAV,
} from "./nav.ts";
import { placeCommands, splitRoute } from "./places.ts";

/**
 * A core page's older words (`MAIN_NAV`'s keywords: "contacts" for People), and a settings page's
 * older name and words (`SETTINGS_NAV`: "Notes" for Kinds of note, step 11), so each is still
 * found by the name it had before.
 */
const OLDER: ReadonlyMap<string, readonly string[]> = new Map<string, readonly string[]>([
  ...MAIN_NAV.map((item): [string, string[]] => [item.to as string, item.keywords ?? []]),
  ...SETTINGS_NAV.map((item): [string, string[]] => [
    item.to as string,
    [item.label, ...(item.keywords ?? [])],
  ]),
]);

export const olderNames = (path: string): readonly string[] => OLDER.get(path) ?? [];

/**
 * What no place holds: the machinery (Assistant, Automations, Trash, System status), notifications
 * and Settings' own pages (U16), for whoever may open each.
 */
export function unplacedNav(
  mine: MyPlaces | undefined,
  {
    isAdmin,
    navPermissions,
    aiOn,
  }: { isAdmin: boolean; navPermissions: readonly string[]; aiOn: boolean },
): NavItem[] {
  const placedRoutes = new Set<string>([
    ...(mine?.places ?? []).flatMap((p) =>
      p.tabs.flatMap((t) => t.parts.map((part) => splitRoute(part.route).path)),
    ),
    ...placeCommands(mine ?? { places: [], settings: [] }).map((c) => splitRoute(c.route).path),
  ]);
  // The host's own pages the product leaves out are not offered here either: a Platform page it
  // does not show in Settings (ADR 1430) and a page its kind of business does not have (ADR 1440).
  // The AI pages are known from the session too, before `places.mine` answers (ADR 1800).
  const leftOut = new Set<string>([
    ...(mine?.leftOut ?? []),
    ...(aiOn ? [] : ["/assistant", "/settings/ai"]),
  ]);
  return [
    ...MAIN_NAV.filter((item) => navItemShown(item, navPermissions) && !placedRoutes.has(item.to)),
    NOTIFICATIONS_NAV,
    ...SETTINGS_NAV.filter((item) => (isAdmin || !item.adminOnly) && !placedRoutes.has(item.to)),
    STATUS_NAV,
  ].filter((item) => !leftOut.has(item.to));
}

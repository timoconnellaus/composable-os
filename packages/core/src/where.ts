// Which place and tab a page is in, and the words it is titled with (stage 79 step 6, ADR 1000),
// from a person's places (`places.mine`). Pure: the admin finds the page it is on with it, and
// the host's tests check every tab of a product's menu resolves to itself and titles its page
// with its own words, so a page's title and the tab that opened it never differ (U6, U13).
import type { MyPlace, PlaceTab } from "./places.ts";

/** A route's path and the saved view it names (`?view=`), if any. */
export function splitRoute(route: string): { path: string; view: string | null } {
  const [path = route, query = ""] = route.split("?");
  return { path, view: new URLSearchParams(query).get("view") };
}

/** Whether `pathname` is the route's page (`exact`) or a page under it (a record of a list). */
function within(path: string, pathname: string): "exact" | "under" | null {
  const clean = pathname.length > 1 ? pathname.replace(/\/$/, "") : pathname;
  if (clean === path) return "exact";
  if (path !== "/" && clean.startsWith(`${path}/`)) return "under";
  return null;
}

export interface Where {
  place: MyPlace;
  tab: PlaceTab;
  /** The page is the tab's own route, not a page under it. */
  exact: boolean;
}

/**
 * The place and tab the page at `pathname` (with its saved view, `view`) is in: the tab one of
 * whose parts routes there, preferring the one naming the same saved view, then an exact page
 * over a page under it. Null: a page no place holds (a record screen, the machinery's pages).
 */
export function whereIs(
  places: readonly MyPlace[],
  pathname: string,
  view: string | null = null,
): Where | null {
  let best: (Where & { score: number }) | null = null;
  for (const place of places) {
    for (const tab of place.tabs) {
      for (const part of tab.parts) {
        const route = splitRoute(part.route);
        const how = within(route.path, pathname);
        if (!how) continue;
        const score = (how === "exact" ? 2 : 0) + (route.view === view ? 1 : 0);
        if (!best || score > best.score) {
          best = { place, tab, exact: how === "exact", score };
        }
      }
    }
  }
  if (!best) return null;
  return { place: best.place, tab: best.tab, exact: best.exact };
}

/**
 * The words a page is titled with when a tab or a menu item opened it, so the title and what was
 * clicked cannot drift apart (U6, U13): the tab's label in a place of several tabs (the gym's
 * Classes → "Timetable" for the class list, Shop → "To send" for the shipments' saved view), the
 * place's own label in a place of one (the menu item: Reports for the dashboards). Null on a page
 * no tab opens (a record, a page under a list): it keeps its own name.
 */
export function tabTitle(where: Where | null): string | null {
  if (!where?.exact) return null;
  return where.place.tabs.length > 1 ? where.tab.label : where.place.label;
}

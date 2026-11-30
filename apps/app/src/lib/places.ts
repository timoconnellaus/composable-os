// The caller's menu (stage 79 steps 5 and 6, ADR 1000): `places.mine`, the host's answer, read
// once per account and shared by the sidebar and a place's tab strip. Nothing here decides what
// a person sees; it only finds which place and tab the current page is.
import type { MyPlaces } from "@composable-os/core";
import { useQuery } from "@tanstack/react-query";
import { useRouteContext } from "@tanstack/react-router";
import {
  BookOpenIcon,
  Building2Icon,
  CalendarClockIcon,
  CalendarDaysIcon,
  ChartColumnIcon,
  ContactIcon,
  CreditCardIcon,
  DumbbellIcon,
  GlobeIcon,
  GraduationCapIcon,
  HandshakeIcon,
  InboxIcon,
  LayoutGridIcon,
  type LucideIcon,
  SettingsIcon,
  ShoppingBagIcon,
  SunIcon,
  TicketIcon,
  UsersIcon,
  WrenchIcon,
} from "lucide-react";
import { callOp } from "./operations.ts";

export type Place = MyPlaces["places"][number];
export type PlaceTab = Place["tabs"][number];

/** Every account's `places.mine` (the key's prefix). */
export const MY_PLACES_KEY = ["op", "places.mine"] as const;

export function useMyPlaces() {
  const { user } = useRouteContext({ from: "/_app" });
  return useQuery({
    queryKey: [...MY_PLACES_KEY, user.id],
    queryFn: () => callOp("places.mine", {}),
    staleTime: 60_000,
  });
}

/**
 * The icons a place may name: the presets' and the neutral keys' (`NEUTRAL_PLACE_ICONS`), held
 * here so the build carries only these. A name not here draws the default.
 */
export const PLACE_ICONS: Readonly<Record<string, LucideIcon>> = {
  "book-open": BookOpenIcon,
  "building-2": Building2Icon,
  "calendar-clock": CalendarClockIcon,
  "calendar-days": CalendarDaysIcon,
  "chart-column": ChartColumnIcon,
  contact: ContactIcon,
  "credit-card": CreditCardIcon,
  dumbbell: DumbbellIcon,
  globe: GlobeIcon,
  "graduation-cap": GraduationCapIcon,
  handshake: HandshakeIcon,
  inbox: InboxIcon,
  settings: SettingsIcon,
  "shopping-bag": ShoppingBagIcon,
  sun: SunIcon,
  ticket: TicketIcon,
  users: UsersIcon,
  wrench: WrenchIcon,
};

export function placeIcon(name: string | null): LucideIcon {
  return (name && PLACE_ICONS[name]) || LayoutGridIcon;
}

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
  place: Place;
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
  places: readonly Place[],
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

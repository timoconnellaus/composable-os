// The caller's menu (stage 79 steps 5 and 6, ADR 1000): `places.mine`, the host's answer, read
// once per account and shared by the sidebar and a place's tab strip. Nothing here decides what
// a person sees; it only finds which place and tab the current page is.
import type { MyPlaces } from "@composable-os/core";
import { tabTitle, type Where, whereIs } from "@composable-os/core/client";
import { useQuery } from "@tanstack/react-query";
import { useRouteContext, useRouterState } from "@tanstack/react-router";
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
// Which place and tab a page is, and the words it is titled with: pure, and shared with the host's
// tests over a product's menu (packages/core/src/where.ts).
export { splitRoute, tabTitle, type Where, whereIs } from "@composable-os/core/client";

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

/** The place and tab the current page is in (`whereIs`), from the caller's `places.mine`. */
export function useWhere(): Where | null {
  const mine = useMyPlaces();
  const { pathname, search } = useRouterState({ select: (s) => s.location });
  const view =
    typeof (search as { view?: unknown }).view === "string"
      ? (search as { view: string }).view
      : null;
  return whereIs(mine.data?.places ?? [], pathname, view);
}

/**
 * A page's title in the business's words (`tabTitle`), else the page's own name. PageLayout
 * titles every page with it, so a page need not ask.
 */
export function useTabTitle(fallback: string): string {
  return tabTitle(useWhere()) ?? fallback;
}

/**
 * A link's words for the page at `to` (a back link): the words of the tab that opens that page,
 * else `fallback`, so "‹ Timetable" above a class goes back to the page titled Timetable. `to` may
 * be a route pattern (`/x/$object`) filled from `params`.
 */
export function useLinkTitle(
  to: string,
  fallback: string,
  params?: Record<string, unknown> | true,
): string {
  const mine = useMyPlaces();
  const path =
    params && params !== true
      ? to.replace(/\$([A-Za-z0-9_]+)/g, (whole, name: string) =>
          typeof params[name] === "string" ? (params[name] as string) : whole,
        )
      : to;
  if (path.includes("$")) return fallback;
  return tabTitle(whereIs(mine.data?.places ?? [], path)) ?? fallback;
}

/** One thing search can open from the menu: a place, one of its tabs, or a settings entry. */
export interface PlaceCommand {
  id: string;
  label: string;
  /** Where it is: the place a tab is in, Settings → Your business for a settings entry. */
  hint: string | null;
  route: string;
  /** Words it is also found by: the names its parts had before (U16), and the place's name. */
  keywords: string[];
  kind: "place" | "tab" | "settings";
  icon: string | null;
}

/**
 * What the palette offers to open (stage 79 step 7): every place, every tab of a place of more
 * than one, and every settings page and set-up list `places.mine` files by place, each by the
 * names it had before. Only what the host gave this person: a coach's are the coach's places.
 */
export function placeCommands(answer: Pick<MyPlaces, "places" | "settings">): PlaceCommand[] {
  const commands: PlaceCommand[] = [];
  for (const place of answer.places) {
    const first = place.tabs[0];
    if (!first) continue;
    const parts = place.tabs.flatMap((t) => t.parts.map((p) => p.label));
    commands.push({
      id: `place:${place.key}`,
      label: place.label,
      hint: null,
      route: first.parts[0]?.route ?? "/",
      // A place of one tab is found by its tab's names too (Inbox, Reports' Dashboards).
      keywords:
        place.tabs.length === 1
          ? [...new Set([first.label, ...first.keywords, ...parts])]
          : [place.key],
      kind: "place",
      icon: place.icon,
    });
    if (place.tabs.length < 2) continue;
    for (const tab of place.tabs) {
      commands.push({
        id: `tab:${place.key}:${tab.key}`,
        label: tab.label,
        hint: place.label,
        route: tab.parts[0]?.route ?? "/",
        keywords: [...new Set([...tab.keywords, ...tab.parts.map((p) => p.label), place.label])],
        kind: "tab",
        icon: place.icon,
      });
    }
  }
  for (const group of answer.settings) {
    for (const entry of group.entries) {
      commands.push({
        id: `settings:${entry.kind}:${entry.ref}`,
        label: entry.kind === "packSettings" ? `${entry.label} settings` : entry.label,
        hint: `Settings · ${group.label}`,
        route: entry.route,
        keywords: ["settings", "set up", group.label],
        kind: "settings",
        icon: "settings",
      });
    }
  }
  return commands;
}

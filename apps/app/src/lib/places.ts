// The caller's menu (stage 79 steps 5 and 6, ADR 1000; slices, stage 86 Part B): `places.mine`,
// the host's answer, read once per account and shared by the top bar, the sidebar and a place's
// tab strip. Nothing here decides what a person sees; it only finds which place and tab the
// current page is (and lib/slice-map.ts which slice).
import type { MyPlaces } from "@composable-os/core";
import { translator } from "@composable-os/sdk/messages";
import { useQuery } from "@tanstack/react-query";
import { useRouteContext, useRouterState } from "@tanstack/react-router";
import {
  BicepsFlexedIcon,
  BookOpenIcon,
  BoxesIcon,
  Building2Icon,
  CalendarClockIcon,
  CalendarDaysIcon,
  CalendarRangeIcon,
  ChartColumnIcon,
  ClipboardListIcon,
  ContactIcon,
  CreditCardIcon,
  DumbbellIcon,
  GlobeIcon,
  GraduationCapIcon,
  HandshakeIcon,
  IdCardIcon,
  InboxIcon,
  LayoutGridIcon,
  LifeBuoyIcon,
  type LucideIcon,
  MonitorPlayIcon,
  NewspaperIcon,
  PackageIcon,
  PlaneIcon,
  SettingsIcon,
  ShoppingBagIcon,
  SunIcon,
  TicketIcon,
  UserPlusIcon,
  UsersIcon,
  UsersRoundIcon,
  WalletIcon,
  WrenchIcon,
} from "lucide-react";
import appMessages from "../../messages/en.ts";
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
 * The icons a place or a slice may name: the products' and the neutral keys'
 * (`NEUTRAL_PLACE_ICONS`), held here so the build carries only these. A name not here draws the
 * default.
 */
export const PLACE_ICONS: Readonly<Record<string, LucideIcon>> = {
  "biceps-flexed": BicepsFlexedIcon,
  "book-open": BookOpenIcon,
  boxes: BoxesIcon,
  "building-2": Building2Icon,
  "calendar-clock": CalendarClockIcon,
  "calendar-days": CalendarDaysIcon,
  "calendar-range": CalendarRangeIcon,
  "chart-column": ChartColumnIcon,
  "clipboard-list": ClipboardListIcon,
  contact: ContactIcon,
  "credit-card": CreditCardIcon,
  dumbbell: DumbbellIcon,
  globe: GlobeIcon,
  "graduation-cap": GraduationCapIcon,
  handshake: HandshakeIcon,
  "id-card": IdCardIcon,
  inbox: InboxIcon,
  "life-buoy": LifeBuoyIcon,
  "monitor-play": MonitorPlayIcon,
  newspaper: NewspaperIcon,
  package: PackageIcon,
  plane: PlaneIcon,
  settings: SettingsIcon,
  "shopping-bag": ShoppingBagIcon,
  sun: SunIcon,
  ticket: TicketIcon,
  "user-plus": UserPlusIcon,
  users: UsersIcon,
  "users-round": UsersRoundIcon,
  wallet: WalletIcon,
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
 * A list page's title in the business's words: the label its tab has in the preset (the gym's
 * Shop → "Suppliers" for the organisations list), else the page's own name.
 */
export function useTabTitle(fallback: string): string {
  const here = useWhere();
  return here?.exact ? here.tab.label : fallback;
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

/** The words a command's hint is made of: the app's message file's by default (U32). */
export interface PlaceCommandWords {
  settingsOf: (label: string) => string;
  settingsHint: (group: string) => string;
  settingsKeywords: readonly string[];
}

const appWords = translator(appMessages);
const DEFAULT_WORDS: PlaceCommandWords = {
  settingsOf: (label) => appWords("search.settingsOf", { label }),
  settingsHint: (group) => appWords("search.settingsHint", { group }),
  settingsKeywords: [appWords("search.settingsWord"), appWords("search.setUpWord")],
};

/**
 * What the palette offers to open (stage 79 step 7; slices, stage 86 Part E): each slice's home,
 * every place (with the slice it is in), every tab of a place of more than one, and every
 * settings page and set-up list `places.mine` files by group, each by the names it had before.
 * Only what the host gave this person: a coach's are the coach's places.
 */
export function placeCommands(
  answer: Pick<MyPlaces, "places" | "settings"> & Partial<Pick<MyPlaces, "slices">>,
  words: PlaceCommandWords = DEFAULT_WORDS,
): PlaceCommand[] {
  const commands: PlaceCommand[] = [];
  const slices = answer.slices ?? [];
  const sliceOf = new Map(
    slices.flatMap((s) => s.places.map((p): [string, string] => [p.key, s.label])),
  );
  // A slice's home, when there are links across the top to go between them; not when a place of
  // the same name opens it already (a slice an addition made of one place).
  const placeNames = new Set(answer.places.map((p) => p.label));
  if (slices.length > 1) {
    for (const slice of slices) {
      if (placeNames.has(slice.label)) continue;
      commands.push({
        id: `slice:${slice.key}`,
        label: slice.label,
        hint: null,
        route: slice.home.route,
        keywords: [slice.key],
        kind: "place",
        icon: slice.icon,
      });
    }
  }
  for (const place of answer.places) {
    const first = place.tabs[0];
    if (!first) continue;
    const parts = place.tabs.flatMap((t) => t.parts.map((p) => p.label));
    commands.push({
      id: `place:${place.key}`,
      label: place.label,
      hint: sliceOf.get(place.key) ?? null,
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
        label: entry.kind === "packSettings" ? words.settingsOf(entry.label) : entry.label,
        hint: words.settingsHint(group.label),
        route: entry.route,
        keywords: [...words.settingsKeywords, group.label],
        kind: "settings",
        icon: "settings",
      });
    }
  }
  return commands;
}

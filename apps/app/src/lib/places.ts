// The caller's menu (stage 79 steps 5 and 6, ADR 1000): `places.mine`, the host's answer, read
// once per account and shared by the side menu and a place's tab strip. Nothing here decides what
// a person sees; it only finds which place and tab the current page is.
import type { MyPlaces } from "@composable-os/core";
import { DEFAULT_GLOSSARY, type Glossary } from "@composable-os/sdk/messages";
import { type QueryClient, queryOptions, useQuery } from "@tanstack/react-query";
import { useRouteContext, useRouterState } from "@tanstack/react-router";
import {
  BanknoteIcon,
  BookOpenIcon,
  BriefcaseIcon,
  Building2Icon,
  CalendarClockIcon,
  CalendarDaysIcon,
  CalendarPlusIcon,
  ChartColumnIcon,
  CheckIcon,
  ClockIcon,
  ContactIcon,
  CreditCardIcon,
  DumbbellIcon,
  FileTextIcon,
  GlobeIcon,
  GraduationCapIcon,
  HandshakeIcon,
  InboxIcon,
  LayoutGridIcon,
  type LucideIcon,
  MapPinIcon,
  MegaphoneIcon,
  MessageCircleIcon,
  MonitorIcon,
  PackageIcon,
  ReceiptIcon,
  RepeatIcon,
  SettingsIcon,
  ShoppingBagIcon,
  SunIcon,
  TicketIcon,
  TruckIcon,
  UserPlusIcon,
  UsersIcon,
  UsersRoundIcon,
  WrenchIcon,
} from "lucide-react";
import { screenPath, useRecordScreens } from "./my-screens.ts";
import { callOp } from "./operations.ts";
import { readCached } from "./query.ts";

export type Place = MyPlaces["places"][number];
export type PlaceTab = Place["tabs"][number];

/** Every account's `places.mine` (the key's prefix). */
export const MY_PLACES_KEY = ["op", "places.mine"] as const;

/**
 * One account's `places.mine`, shared by the shell, the route guard and route loaders. The menu
 * changes only with what is installed and the account's rights, so it is kept for minutes and
 * asked again after a write that can change it (SHELL_WRITES, lib/query.ts; ADR 1250).
 */
export function myPlacesQuery(userId: string) {
  return queryOptions({
    queryKey: [...MY_PLACES_KEY, userId],
    queryFn: () => callOp("places.mine", {}),
    staleTime: 5 * 60_000,
  });
}

/** The cached `places.mine`, else the call (refreshed in the background once stale). */
export function readMyPlaces(client: QueryClient, userId: string) {
  return readCached(client, myPlacesQuery(userId));
}

export function useMyPlaces() {
  const { user } = useRouteContext({ from: "/_app" });
  return useQuery(myPlacesQuery(user.id));
}

/**
 * The words in force for the business's product (stage 78 step 10, ADR 1400): what a screen's
 * messages fill `{term:customer}` from (`formatMessage`, `messagesIn`). The platform's words
 * until the menu is read. Labels the host answers are in these words already.
 */
export function useGlossary(): Glossary {
  return useMyPlaces().data?.glossary ?? DEFAULT_GLOSSARY;
}

/**
 * The icons a place may name: the presets' and the neutral keys' (`NEUTRAL_PLACE_ICONS`), held
 * here so the build carries only these. A name not here draws the default.
 */
export const PLACE_ICONS: Readonly<Record<string, LucideIcon>> = {
  banknote: BanknoteIcon,
  briefcase: BriefcaseIcon,
  "book-open": BookOpenIcon,
  "building-2": Building2Icon,
  "calendar-clock": CalendarClockIcon,
  "calendar-days": CalendarDaysIcon,
  "calendar-plus": CalendarPlusIcon,
  "chart-column": ChartColumnIcon,
  check: CheckIcon,
  clock: ClockIcon,
  contact: ContactIcon,
  "credit-card": CreditCardIcon,
  dumbbell: DumbbellIcon,
  "file-text": FileTextIcon,
  globe: GlobeIcon,
  "graduation-cap": GraduationCapIcon,
  handshake: HandshakeIcon,
  inbox: InboxIcon,
  "map-pin": MapPinIcon,
  megaphone: MegaphoneIcon,
  monitor: MonitorIcon,
  package: PackageIcon,
  receipt: ReceiptIcon,
  repeat: RepeatIcon,
  settings: SettingsIcon,
  "shopping-bag": ShoppingBagIcon,
  sun: SunIcon,
  "message-circle": MessageCircleIcon,
  ticket: TicketIcon,
  truck: TruckIcon,
  "user-plus": UserPlusIcon,
  users: UsersIcon,
  "users-round": UsersRoundIcon,
  wrench: WrenchIcon,
};

export function placeIcon(name: string | null): LucideIcon {
  return (name && PLACE_ICONS[name]) || LayoutGridIcon;
}

/** The person's side menu (ADR 2700). Null until it is read, or where nobody is signed in. */
export function useSide(): NonNullable<MyPlaces["side"]> | null {
  // A page the shell refuses is drawn before its context is made: no person.
  const { user }: { user?: { id: string } } = useRouteContext({ from: "/_app" });
  const { data } = useQuery({
    ...myPlacesQuery(user?.id ?? ""),
    enabled: user !== undefined,
    notifyOnChangeProps: ["data"],
  });
  return data?.side ?? null;
}

/**
 * What the settings menu calls one of its pages, for the page's own title: a gym presses "Gym
 * details" and reads that at the top. The page's own name where the menu leaves it out.
 */
export function useSettingName(route: string, name: string): string {
  const entries = useSide()?.settings?.groups.flatMap((group) => group.entries);
  return entries?.find((entry) => entry.route === route)?.label ?? name;
}

/**
 * The place and tab the current page is in (`whereIs`), from the caller's `places.mine`. A screen
 * on a record is in the place of the screens beside it (a class's levels, where its list is), and
 * is a page under their tab: the strip then holds the record's own screens (ADR 2071).
 */
export function usePlaceWhere(): Where | null {
  const mine = useMyPlaces();
  return useFindWhere()(mine.data?.places ?? []);
}

/**
 * The same, in the menu the person sees: a page of an area of the side menu stands where
 * a place does (its tabs over the page). A page this role's menu leaves out keeps its own name,
 * with no tabs over it.
 */
export function useWhere(): Where | null {
  const mine = useMyPlaces();
  const side = useSide();
  const find = useFindWhere();
  const places = mine.data?.places ?? [];
  if (!side) return find(places);
  const here = find(side.areas.flatMap((area) => area.pages));
  if (here?.exact) return here;
  const left = find(places);
  return left?.exact ? { ...left, place: { ...left.place, tabs: [left.tab] } } : here;
}

function useFindWhere(): (places: readonly Place[]) => Where | null {
  const beside = useRecordScreens();
  const { pathname, search } = useRouterState({ select: (s) => s.location });
  const view =
    typeof (search as { view?: unknown }).view === "string"
      ? (search as { view: string }).view
      : null;
  return (places) => {
    for (const screen of beside ? [beside.open, ...beside.screens] : []) {
      const found = whereIs(places, screenPath(screen));
      if (found) return { ...found, exact: false };
    }
    return whereIs(places, pathname, view);
  };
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
 * The pack screens on Today's page, as `<pack>/<key>` in the host's order (ADR 1410): the screen
 * parts of the tab that holds Today's page. The host decides them, from what the packs declare
 * and the product's menu; a person without Today's page has none.
 */
export function todayScreenRefs(places: readonly Place[]): string[] {
  const tab = places
    .flatMap((place) => place.tabs)
    .find((t) => t.parts.some((part) => part.kind === "core" && part.ref === "today"));
  return (tab?.parts ?? []).filter((part) => part.kind === "screen").map((part) => part.ref);
}

/**
 * The place and tab the page at `pathname` (with its saved view, `view`) is in: the tab one of
 * whose parts routes there, preferring an exact page over a page under it, then the one naming
 * the same saved view, then the tab that opens there (its first part) over one that only shows it. Null: a page no place holds (a record screen, the machinery's pages).
 */
export function whereIs(
  places: readonly Place[],
  pathname: string,
  view: string | null = null,
): Where | null {
  let best: (Where & { score: number }) | null = null;
  for (const place of places) {
    for (const tab of place.tabs) {
      for (const [index, part] of tab.parts.entries()) {
        const route = splitRoute(part.route);
        const how = within(route.path, pathname);
        if (!how) continue;
        // A tab opens its first part's page: a screen that is a tab of its own place and also a
        // later part of another tab (today's checklists, on Today; ADR 1410) is in its own place.
        const score =
          (how === "exact" ? 4 : 0) + (route.view === view ? 2 : 0) + (index === 0 ? 1 : 0);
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

/**
 * What search offers to open (stage 79 step 7): every place, every tab of a place of more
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

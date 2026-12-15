// The frame's reading of the caller's menu (stage 86 Parts B and C, ADR 1080): which slice the page
// is in, what the top bar's links are with their dots, and what the sidebar lists. All from
// `places.mine` (the host decides the slices and what each holds for this person) and `today.get`
// (what waits). Pure, so the rules are tested without a browser; the hooks below read the two
// answers once, shared with the rest of the app.
import type { MyPlaces } from "@composable-os/core";
import { type CosName, cosName } from "@composable-os/ui/lib/cos-name";
import { useRouterState } from "@tanstack/react-router";
import { type Place, useMyPlaces, type Where, whereIs } from "./places.ts";
import { useOp } from "./query.ts";

export type MySlice = MyPlaces["slices"][number];
export type SliceMenu = Pick<MyPlaces, "places" | "landing" | "slices" | "across">;

/** Where the page is among the caller's slices. */
export type SliceWhere =
  | { kind: "landing"; place: Place }
  | { kind: "slice"; slice: MySlice; place: Place | null; at: "place" | "settings" }
  | { kind: "across"; place: Place };

/**
 * The slice the page at `pathname` is in (its place by `whereIs`, or a slice's settings at
 * `/settings/business/<slice>`), Today, a place across, or null: a page no place holds.
 */
export function sliceAt(menu: SliceMenu, here: Where | null, pathname: string): SliceWhere | null {
  const settings = /^\/settings\/business\/([A-Za-z0-9]+)\/?$/.exec(pathname)?.[1];
  if (settings) {
    const slice = menu.slices.find((s) => s.key === settings);
    if (slice) return { kind: "slice", slice, place: null, at: "settings" };
  }
  if (!here) return null;
  const key = here.place.key;
  if (menu.landing === key) return { kind: "landing", place: here.place };
  const slice = menu.slices.find((s) => s.places.includes(key));
  if (slice) return { kind: "slice", slice, place: here.place, at: "place" };
  if (menu.across.includes(key)) return { kind: "across", place: here.place };
  return null;
}

/**
 * The page's element name (ADR 1320), from the menu place it is at: `screen:<slice>/<place>`, a
 * slice's settings `screen:<slice>/settings`, Today `screen:landing/<place>` and a place across
 * `screen:across/<place>`. Null on a page no place holds.
 */
export function screenNameOf(where: SliceWhere | null): CosName | null {
  if (!where) return null;
  if (where.kind === "landing") return cosName("screen", `landing/${where.place.key}`);
  if (where.kind === "across") return cosName("screen", `across/${where.place.key}`);
  return cosName("screen", `${where.slice.key}/${where.place?.key ?? "settings"}`);
}

/** One of `today.get`'s items, as much of it as the dots read. */
export interface WaitingItem {
  key: string;
  state: "ok" | "attention";
  format: string;
  value: number;
}

/**
 * How much waits in each slice (ADR 1080 decision 2's dot): the `today.get` items that need
 * attention, each counted where its pack's places are (`<pack>.<item>`); a count item counts its
 * value, any other one. The host's own items (`host.*`) are Today's, never a slice's.
 */
export function waitingBySlice(
  items: readonly WaitingItem[],
  slices: readonly Pick<MySlice, "key" | "packs">[],
): Map<string, number> {
  const out = new Map<string, number>();
  for (const item of items) {
    if (item.state !== "attention") continue;
    const pack = item.key.split(".")[0];
    if (!pack || pack === "host") continue;
    const slice = slices.find((s) => s.packs.includes(pack));
    if (!slice) continue;
    const count = item.format === "count" ? Math.max(1, Math.round(item.value)) : 1;
    out.set(slice.key, (out.get(slice.key) ?? 0) + count);
  }
  return out;
}

/** A link across the top: Today, or a slice. */
export interface TopLink {
  key: string;
  label: string;
  route: string;
  current: boolean;
  /** What waits in a slice: its dot, and the count in its name. */
  waiting: number;
  /** Today's count beside its words: what waits for the person's review. */
  count: number;
}

/** The route a place opens: its first tab's. */
export const placeRoute = (place: Place): string => place.tabs[0]?.parts[0]?.route ?? "/";

/**
 * The links across the top: Today, then each slice (its first place's route) in the product's
 * order. None when the person sees fewer than two slices: one slice's menu is the app (U29).
 */
export function topLinks(
  menu: SliceMenu,
  where: SliceWhere | null,
  waiting: ReadonlyMap<string, number>,
  reviewCount = 0,
): TopLink[] {
  if (menu.slices.length < 2) return [];
  const byKey = new Map(menu.places.map((p) => [p.key, p]));
  const links: TopLink[] = [];
  const landing = menu.landing ? byKey.get(menu.landing) : undefined;
  if (landing) {
    links.push({
      key: landing.key,
      label: landing.label,
      route: placeRoute(landing),
      current: where?.kind === "landing",
      waiting: 0,
      count: reviewCount,
    });
  }
  for (const slice of menu.slices) {
    const first = byKey.get(slice.places[0] ?? "");
    links.push({
      key: slice.key,
      label: slice.label,
      route: first ? placeRoute(first) : (slice.settingsRoute ?? "/"),
      current: where?.kind === "slice" && where.slice.key === slice.key,
      waiting: waiting.get(slice.key) ?? 0,
      count: 0,
    });
  }
  return links;
}

/** One entry of the sidebar: a place, or a slice's settings link. */
export interface SidebarEntry {
  key: string;
  label: string;
  /** A lucide icon name (a settings link's is `settings`). */
  icon: string | null;
  route: string;
  active: boolean;
  /** The place it opens, or null for a settings link. */
  place: Place | null;
  testId: string;
}

export interface SidebarModel {
  /** The open slice's menu: its places, then its settings link; with one slice, Today first. */
  own: SidebarEntry[];
  /** The places across every slice, under "Across the business". */
  across: SidebarEntry[];
  /** No slices: the places are one flat menu (`own`), as before stage 86. */
  flat: boolean;
}

/**
 * What the sidebar lists for the page at `where` (stage 86 Part C): the open slice's places and its
 * settings link, then the places across. On Today, or a page across, the places across only. A
 * person who sees one slice has no links across the top, so their sidebar is Today, that slice's
 * menu and the places across. A product without slices: every place, flat, as before.
 */
export function sidebarModel(menu: SliceMenu, where: SliceWhere | null): SidebarModel {
  const byKey = new Map(menu.places.map((p) => [p.key, p]));
  const here = where && "place" in where ? where.place?.key : undefined;
  const entry = (place: Place): SidebarEntry => ({
    key: place.key,
    label: place.label,
    icon: place.icon,
    route: placeRoute(place),
    active: here === place.key,
    place,
    testId: `place-nav-${place.key}`,
  });
  const placesOf = (keys: readonly string[]) =>
    keys.map((k) => byKey.get(k)).filter((p): p is Place => p !== undefined);
  if (menu.slices.length === 0) {
    return { own: menu.places.map(entry), across: [], flat: true };
  }
  const settingsOf = (slice: MySlice): SidebarEntry[] =>
    slice.settingsRoute
      ? [
          {
            key: `${slice.key}:settings`,
            label: slice.settingsLabel,
            icon: "settings",
            route: slice.settingsRoute,
            active:
              where?.kind === "slice" && where.slice.key === slice.key && where.at === "settings",
            place: null,
            testId: `slice-settings-${slice.key}`,
          },
        ]
      : [];
  const across = placesOf(menu.across).map(entry);
  if (menu.slices.length === 1) {
    const slice = menu.slices[0] as MySlice;
    return {
      own: [
        ...placesOf(menu.landing ? [menu.landing] : []).map(entry),
        ...placesOf(slice.places).map(entry),
        ...settingsOf(slice),
      ],
      across,
      flat: false,
    };
  }
  if (where?.kind !== "slice") return { own: [], across, flat: false };
  return {
    own: [...placesOf(where.slice.places).map(entry), ...settingsOf(where.slice)],
    across,
    flat: false,
  };
}

/** `today.get`, shared by Today and the dots across the top: read again every minute and on focus. */
export function useToday() {
  return useOp("today.get", {}, { refetchOnWindowFocus: true, refetchInterval: 60_000 });
}

/** Where the current page is among the caller's slices, and the caller's menu. */
export function useSliceWhere(): { menu: SliceMenu | null; where: SliceWhere | null } {
  const mine = useMyPlaces();
  const { pathname, search } = useRouterState({ select: (s) => s.location });
  if (!mine.data) return { menu: null, where: null };
  const view =
    typeof (search as { view?: unknown }).view === "string"
      ? (search as { view: string }).view
      : null;
  const here = whereIs(mine.data.places, pathname, view);
  return { menu: mine.data, where: sliceAt(mine.data, here, pathname) };
}

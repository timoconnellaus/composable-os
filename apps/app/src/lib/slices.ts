// A page among the caller's slices (ADR 1080): what names a page's elements (ADR 1331) and groups
// what waits on Today. The menu a person sees is the side menu (ADR 2700, lib/side.ts), not
// these. All from `places.mine` (the host decides the slices and what each holds for this person)
// and `today.get` (what waits). Pure, so the rules are tested without a browser; the hooks below
// read the two answers once, shared with the rest of the app.
import type { MyPlaces } from "@composable-os/core";
import { type CosName, cosName } from "@composable-os/ui/lib/cos-name";
import { useRouterState } from "@tanstack/react-router";
import { type Place, useMyPlaces, usePlaceWhere, type Where } from "./places.ts";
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
 * The page's element name (ADR 1331), from the menu place it is at: `screen:<slice>/<place>`, a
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

/** `today.get`, shared by what shows it: read again every minute and on focus. */
export function useToday() {
  return useOp("today.get", {}, { refetchOnWindowFocus: true, refetchInterval: 60_000 });
}

/** Where the current page is among the caller's slices, and the caller's menu. */
export function useSliceWhere(): { menu: SliceMenu | null; where: SliceWhere | null } {
  const mine = useMyPlaces();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const here = usePlaceWhere();
  if (!mine.data) return { menu: null, where: null };
  return { menu: mine.data, where: sliceAt(mine.data, here, pathname) };
}

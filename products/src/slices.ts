// Where things sit in a product's slices (stage 86 Part B, ADR 1080): the pure lookups the check,
// the host's menu (`places.mine`), Today (`today.get`) and search share, so all four agree on which
// slice a place, a pack, a suggestion or an object belongs to.
//
// An answer is a slice key, `across` (People, Payments, Reports and Settings: across every slice),
// or null (the landing place, Today, which is neither).
import type { ExtensionManifest } from "@composable-os/sdk";
import { type Menu, placeForSuggestion, sliceForSuggestion, tabItems } from "./product.ts";

/** What sits across every slice (stage 86 Part B). */
export const ACROSS = "across";

/** The slice holding the place `key`, `across`, or null (the landing place, or no place). */
export function sliceOfPlace(menu: Menu, key: string): string | null {
  for (const slice of menu.slices) if (slice.places.includes(key)) return slice.key;
  return menu.across.includes(key) ? ACROSS : null;
}

/** Where something a pack suggests lands: an existing place, or a new place in a slice. */
export interface SuggestedSpot {
  /** The place key: one of the product's, or the suggested key for a new place. */
  place: string;
  /** The place is one of the product's. */
  existing: boolean;
  /** The slice key (one of the product's or a new one), `across`, or null (the landing place). */
  slice: string | null;
  /** The slice is one of the product's (or across). */
  existingSlice: boolean;
}

/**
 * Where a screen or a list the product does not hold lands (ADR 1002: an addition only adds): the
 * place its suggested key names (or the one `absorbs` maps it to), in that place's slice; else a
 * new place of that key, in the slice its suggestion names (or the one `absorbs` maps it to), or a
 * slice whose key is the suggested place key; else a new slice of that key, after the product's.
 */
export function suggestedSpot(
  menu: Menu,
  suggests: { key: string; slice?: string },
): SuggestedSpot {
  const place = placeForSuggestion(menu, suggests.key);
  if (place) {
    const slice = sliceOfPlace(menu, place);
    return { place, existing: true, slice, existingSlice: true };
  }
  const named = suggests.slice ?? suggests.key;
  const slice = sliceForSuggestion(menu, named);
  return {
    place: suggests.key,
    existing: false,
    slice: slice ?? named,
    existingSlice: slice !== null,
  };
}

/**
 * Everything the menu holds, by where it sits: `list <pack>.<object>`, `screen <pack>/<key>` and
 * `settings <pack>` → slice key or `across`. A list held on a saved view is held as its list.
 */
function heldRefs(menu: Menu): Map<string, string> {
  const at = new Map<string, string>();
  const hold = (ref: string, slice: string) => {
    if (!at.has(ref)) at.set(ref, slice);
  };
  const places = new Map(menu.places.map((p) => [p.key, p]));
  const holdPlace = (key: string, slice: string) => {
    for (const tab of places.get(key)?.holds ?? []) {
      for (const item of tabItems(tab)) {
        if ("list" in item) hold(`list ${item.list}`, slice);
        else if ("screen" in item) hold(`screen ${item.screen}`, slice);
      }
    }
  };
  for (const slice of menu.slices) {
    for (const key of slice.places) holdPlace(key, slice.key);
    for (const list of slice.settings?.lists ?? []) hold(`list ${list}`, slice.key);
    for (const screen of slice.settings?.screens ?? []) hold(`screen ${screen}`, slice.key);
    for (const pack of slice.settings?.packs ?? []) hold(`settings ${pack}`, slice.key);
    if (slice.home?.queue) hold(`list ${slice.home.queue}`, slice.key);
    if (slice.home?.screen) hold(`screen ${slice.home.screen}`, slice.key);
  }
  for (const key of menu.across) holdPlace(key, ACROSS);
  for (const list of menu.settings?.lists ?? []) hold(`list ${list}`, ACROSS);
  for (const screen of menu.settings?.screens ?? []) hold(`screen ${screen}`, ACROSS);
  for (const pack of menu.settings?.packs ?? []) hold(`settings ${pack}`, ACROSS);
  return at;
}

/**
 * Each pack's slice: the slice whose settings hold the pack's settings; else the one whose places,
 * settings and home hold most of its screens and lists (the first in the product's order on a
 * tie), with `across` last. A pack the menu holds nothing of has none. A pack's Today items sit in
 * its slice (stage 86 Part D). The coach's My shifts in Gym does not make Rostering Gym's: Team
 * holds its settings.
 */
export function packSlices(menu: Menu): Record<string, string> {
  const order = [...menu.slices.map((s) => s.key), ACROSS];
  const counts = new Map<string, Map<string, number>>();
  const settled: Record<string, string> = {};
  for (const [ref, slice] of heldRefs(menu)) {
    const [, kind, pack] = /^(list|screen|settings) ([a-z][a-z0-9]*)/.exec(ref) ?? [];
    if (!pack || pack === "core") continue;
    if (kind === "settings") settled[pack] ??= slice;
    const byPack = counts.get(pack) ?? new Map<string, number>();
    byPack.set(slice, (byPack.get(slice) ?? 0) + 1);
    counts.set(pack, byPack);
  }
  const out: Record<string, string> = {};
  for (const [pack, bySlice] of counts) {
    out[pack] =
      settled[pack] ??
      ([...bySlice.entries()].sort(
        ([a, x], [b, y]) => y - x || order.indexOf(a) - order.indexOf(b),
      )[0]?.[0] as string);
  }
  return out;
}

/** An object's role as its manifest says it, or undefined from a pack written before roles. */
export function roleOf(object: object): string | undefined {
  const role = (object as { role?: unknown }).role;
  return typeof role === "string" ? role : undefined;
}

/**
 * Each pack object's slice (`<pack>.<object>` → slice key or `across`), for opening a record in
 * its slice (stage 86 Part E): the slice whose places, settings or home hold its list; else, for a
 * `partOf` child, its parent's; else the slice of the record page its first record tab sits on (a
 * ticket on its event, a log on its parent); else its pack's slice; else, for a pack the product
 * holds nothing of (an addition), the slice its list lands in. An object with none is left out.
 */
export function objectSlices(
  menu: Menu,
  manifests: readonly Pick<ExtensionManifest, "id" | "objects" | "recordTabs" | "recordPanels">[],
): Record<string, string> {
  const held = heldRefs(menu);
  const packs = packSlices(menu);
  const objects = new Map<string, { pack: string; spec: ExtensionManifest["objects"][string] }>();
  /** The record pages each object is listed on by a pack's record tab or panel, in order. */
  const shownOn = new Map<string, string[]>();
  for (const manifest of manifests) {
    for (const [name, spec] of Object.entries(manifest.objects ?? {})) {
      objects.set(`${manifest.id}.${name}`, { pack: manifest.id, spec });
    }
    for (const entry of [
      ...Object.values(manifest.recordTabs ?? {}),
      ...Object.values(manifest.recordPanels ?? {}),
    ]) {
      const listed = (entry as { view?: { object?: string } }).view?.object;
      if (!listed || entry.on === "person" || entry.on === "organisation") continue;
      shownOn.set(listed, [...(shownOn.get(listed) ?? []), entry.on]);
    }
  }
  const out: Record<string, string> = {};
  const resolving = new Set<string>();
  const sliceOf = (ref: string): string | null => {
    if (Object.hasOwn(out, ref)) return out[ref] as string;
    const direct = held.get(`list ${ref}`);
    if (direct) return direct;
    const object = objects.get(ref);
    if (!object || resolving.has(ref)) return null;
    resolving.add(ref);
    try {
      const partOf = (object.spec as { partOf?: string }).partOf;
      const field = partOf ? object.spec.fields?.[partOf] : undefined;
      const parent = field && field.type === "relation" ? field.to : null;
      const viaParent = parent ? sliceOf(parent) : null;
      if (viaParent) return viaParent;
      for (const on of shownOn.get(ref) ?? []) {
        const viaPage = sliceOf(on);
        if (viaPage) return viaPage;
      }
      if (packs[object.pack]) return packs[object.pack] as string;
      // A pack the product holds nothing of (an addition): where its list lands.
      const place = object.spec.place as { key: string; slice?: string } | undefined;
      return place ? suggestedSpot(menu, place).slice : null;
    } finally {
      resolving.delete(ref);
    }
  };
  for (const ref of objects.keys()) {
    const slice = sliceOf(ref);
    if (slice) out[ref] = slice;
  }
  return out;
}

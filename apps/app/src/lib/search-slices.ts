// Search hits opened in their slice (stage 86 Part E, owner's answer 5): `search.global` answers
// each hit with its object, as before; this reads what `openHit` needs to say where it opens. A
// `log` or `partOf` record's parent (its record, then the parent page's tab that lists it), and a
// queued record's state (still waiting: open it on its queue). One read per such hit, made with
// the person's own rights, so a hit they may not open further stays a plain link to its page.

import { callOp } from "./operations.ts";
import type { ObjectInfo } from "./schema.ts";
import type { SearchHit } from "./search-adapter.ts";
import {
  type HitParent,
  needsRecord,
  type OpenedHit,
  openHit,
  parentField,
  type SliceMenu,
} from "./slice-map.ts";

export type PlacedHit = SearchHit & OpenedHit;

/** The parent page's tab that lists `object`'s records, if one does. */
async function tabListing(
  parent: string,
  object: string,
): Promise<{ key: string; label: string } | null> {
  const views = await callOp("view.recordViews", { object: parent }).catch(() => null);
  for (const tab of views?.pageTabs ?? []) {
    const lists = tab.sections.some(
      (section) => section.kind === "view" && section.view.spec?.object === object,
    );
    if (lists) return { key: tab.key, label: tab.label };
  }
  return null;
}

/** Where one hit opens, reading its record (and its parent's page) when that decides it. */
async function place(
  hit: SearchHit,
  menu: SliceMenu,
  objects: ReadonlyMap<string, ObjectInfo>,
): Promise<PlacedHit> {
  const object = objects.get(hit.object);
  if (!needsRecord(object, objects) || !object) {
    return { ...hit, ...openHit(hit, menu, object, null, null) };
  }
  const record = await callOp("record.get", { object: hit.object, id: hit.id }).catch(() => null);
  const values = record?.values ?? null;
  let parent: HitParent | null = null;
  const via = parentField(object, objects);
  const parentId = via && values ? values[via.field] : undefined;
  if (via && typeof parentId === "string" && parentId) {
    const info = objects.get(via.to);
    parent = {
      object: via.to,
      id: parentId,
      label: (info?.label ?? via.to).toLowerCase(),
      tab: await tabListing(via.to, hit.object),
    };
  }
  return { ...hit, ...openHit(hit, menu, object, values, parent) };
}

/** Every hit with where it opens and its group, in the order the host ranked them. */
export function placeHits(
  hits: readonly SearchHit[],
  menu: SliceMenu,
  objects: readonly ObjectInfo[],
): Promise<PlacedHit[]> {
  const byName = new Map(objects.map((o) => [o.name, o]));
  return Promise.all(hits.map((hit) => place(hit, menu, byName)));
}

/**
 * The groups hits are listed in: People first, then the caller's slices in the product's order,
 * then what is across the business.
 */
export function hitGroups(
  hits: readonly PlacedHit[],
  menu: Pick<SliceMenu, "slices">,
): { key: string; label: string | null; hits: PlacedHit[] }[] {
  const keys = ["people", ...menu.slices.map((s) => s.key), "across"];
  const extra = [...new Set(hits.map((h) => h.group))].filter((k) => !keys.includes(k));
  return [...keys, ...extra]
    .map((key) => ({
      key,
      label: menu.slices.find((s) => s.key === key)?.label ?? null,
      hits: hits.filter((h) => h.group === key),
    }))
    .filter((g) => g.hits.length > 0);
}

// Slices in the admin (stage 86 Parts C to F, ADR 1080): where a page sits among the caller's
// slices (`sliceAt`, `whereIs` extended to slices), where a slice's queue opens, which of an
// object's in-place actions a record shows (`actionFor`), and where a search hit opens
// (`openHit`). All of it reads the host's answer (`places.mine`, `schema.objects`); nothing here
// decides what a person may see. Pure, so the mapping is tested without a browser.
import type { MyPlaces } from "@composable-os/core";
import type { ActAction, ActSheet, ActSpec, ActWhen } from "@composable-os/sdk";
import { type Place, splitRoute, whereIs } from "./places.ts";

export type MySlice = MyPlaces["slices"][number];
export type SliceMenu = Pick<
  MyPlaces,
  "landing" | "slices" | "across" | "objectSlices" | "places"
> &
  Partial<Pick<MyPlaces, "settings">>;

/** Where a page is: Today, a slice (its home, its settings or one of its pages), or across. */
export type SliceWhere =
  | { kind: "landing"; place: Place | null }
  | { kind: "slice"; slice: MySlice; at: "home" | "settings" | "page"; place: Place | null }
  | { kind: "across"; place: Place | null };

/**
 * At most this many places of a slice in the sidebar, besides its home and its settings link
 * (U29; five per role, what one person sees, since the amendment of 2026-12-02). The product's
 * check holds each role's menu to it; anything over at run time (a place an addition adds, a pack
 * role with no menu of its own) goes under "More", so the menu says where it went.
 */
export const MAX_MENU_PLACES = 5;

/** A slice's places as its menu lists them: the first five, and the rest for "More". */
export function menuPlaces<T>(places: readonly T[]): { shown: T[]; more: T[] } {
  return { shown: places.slice(0, MAX_MENU_PLACES), more: places.slice(MAX_MENU_PLACES) };
}

/** The value an object maps to when it belongs to no one slice (`objectSlices`). */
export const ACROSS = "across";

const holdsPlace = (places: readonly Place[], key: string) => places.some((p) => p.key === key);

/** The slice of an object (`<pack>.<object>`), if it is one of the caller's slices. */
export function sliceOfObject(menu: SliceMenu, object: string): MySlice | null {
  const key = menu.objectSlices[object];
  if (!key || key === ACROSS) return null;
  return menu.slices.find((s) => s.key === key) ?? null;
}

/**
 * Where the page at `pathname` (with its saved view) sits among the caller's slices. Routes did
 * not change (Part C): a slice's home is `/home/<key>`, its settings `/settings/business/<key>`, a
 * place's tab its own route, and a record or list `/x/<object>` sits in its object's slice
 * (`objectSlices`). A pack screen no place holds sits where its slice's settings hold it, else in
 * the slice of its pack's objects. Null: a page no slice or place holds (the machinery).
 */
export function sliceAt(
  menu: SliceMenu,
  pathname: string,
  view: string | null = null,
): SliceWhere | null {
  const path = pathname.length > 1 ? pathname.replace(/\/$/, "") : pathname;
  const home = /^\/home\/([^/]+)$/.exec(path);
  if (home) {
    const slice = menu.slices.find((s) => s.key === decodeURIComponent(home[1] ?? ""));
    return slice ? { kind: "slice", slice, at: "home", place: null } : null;
  }
  const settings = /^\/settings\/business\/([^/]+)$/.exec(path);
  if (settings) {
    const key = decodeURIComponent(settings[1] ?? "");
    const slice = menu.slices.find((s) => s.key === key);
    if (slice) return { kind: "slice", slice, at: "settings", place: null };
    return { kind: "across", place: menu.across.find((p) => p.key === "settings") ?? null };
  }
  const where = whereIs(menu.places, path, view);
  if (where) {
    const { place } = where;
    if (menu.landing?.key === place.key) return { kind: "landing", place };
    const slice = menu.slices.find((s) => holdsPlace(s.places, place.key));
    if (slice) return { kind: "slice", slice, at: "page", place };
    if (holdsPlace(menu.across, place.key)) return { kind: "across", place };
  }
  const record = /^\/x\/([a-z][a-z0-9]*\.[a-z][a-zA-Z0-9]*)(?:\/|$)/.exec(path);
  if (record) {
    const object = record[1] ?? "";
    const slice = sliceOfObject(menu, object);
    if (slice) return { kind: "slice", slice, at: settingsHold(menu, slice, path), place: null };
    if (menu.objectSlices[object] === ACROSS) return { kind: "across", place: null };
  }
  const screen = /^\/s\/([^/]+)\/([^/]+)$/.exec(path);
  if (screen) {
    const ref = `${decodeURIComponent(screen[1] ?? "")}/${decodeURIComponent(screen[2] ?? "")}`;
    const group = menu.settings?.find((g) => g.entries.some((e) => e.ref === ref));
    const bySettings = group && menu.slices.find((s) => s.key === group.place);
    if (bySettings) return { kind: "slice", slice: bySettings, at: "settings", place: null };
    const slice = packSlice(menu, ref.split("/")[0] ?? "");
    if (slice) return { kind: "slice", slice, at: "page", place: null };
  }
  // A core settings page Settings → Your business files under a place across (Payments' orders).
  const filed = menu.settings?.find((g) => g.entries.some((e) => e.route === path));
  if (filed) {
    const slice = menu.slices.find((s) => s.key === filed.place);
    if (slice) return { kind: "slice", slice, at: "settings", place: null };
    return { kind: "across", place: menu.across.find((p) => p.key === "settings") ?? null };
  }
  return null;
}

/** A list page of a set-up object is its slice's settings; any other its slice's page. */
function settingsHold(menu: SliceMenu, slice: MySlice, path: string): "settings" | "page" {
  const group = menu.settings?.find((g) => g.place === slice.key);
  return group?.entries.some((e) => e.kind === "list" && splitRoute(e.route).path === path)
    ? "settings"
    : "page";
}

/** The slice most of a pack's objects sit in, among the caller's. */
function packSlice(menu: SliceMenu, pack: string): MySlice | null {
  const counts = new Map<string, number>();
  for (const [object, key] of Object.entries(menu.objectSlices)) {
    if (object.startsWith(`${pack}.`) && key !== ACROSS)
      counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const best = [...counts].sort((a, b) => b[1] - a[1])[0]?.[0];
  return best ? (menu.slices.find((s) => s.key === best) ?? null) : null;
}

/** A route with one more search parameter. */
export function withParam(route: string, key: string, value: string): string {
  const [path = route, query = ""] = route.split("?");
  const params = new URLSearchParams(query);
  params.set(key, value);
  return `${path}?${params.toString()}`;
}

/**
 * Where an object's list opens for the caller: the tab of one of their places that holds it
 * (preferring a saved view of it, as a queue's tab is), with that place; else the queue's own
 * screen (the slice whose home lists the object holds a screen of the object's pack: the Shop's
 * orders to send); else its plain list.
 */
export function listRoute(
  menu: Pick<SliceMenu, "places"> & Partial<Pick<SliceMenu, "slices">>,
  object: string,
): { route: string; place: Place | null; tab: string | null } {
  let found: { route: string; place: Place; tab: string } | null = null;
  for (const place of menu.places) {
    for (const tab of place.tabs) {
      for (const part of tab.parts) {
        if (part.kind !== "list") continue;
        if (part.ref !== object && !part.ref.startsWith(`${object}@`)) continue;
        // The first holding a saved view wins over a plain list (Orders → To pack).
        if (!found || (part.ref !== object && found.route === `/x/${object}`)) {
          found = { route: part.route, place, tab: tab.label };
        }
      }
    }
  }
  if (found) return found;
  const pack = object.split(".")[0] ?? "";
  for (const slice of menu.slices ?? []) {
    if (slice.home.queue !== object) continue;
    for (const place of slice.places) {
      for (const tab of place.tabs) {
        const screen = tab.parts.find((p) => p.kind === "screen" && p.ref.startsWith(`${pack}/`));
        if (screen) return { route: screen.route, place, tab: tab.label };
      }
    }
  }
  return { route: `/x/${object}`, place: null, tab: null };
}

/** Whether a record's values match an action's `when`: every field named, an array any of. */
export function matchesWhen(when: ActWhen | undefined, values: Record<string, unknown>): boolean {
  if (!when) return true;
  return Object.entries(when).every(([field, want]) => {
    const value = values[field];
    const text = typeof value === "string" ? value : value == null ? "" : String(value);
    return typeof want === "string" ? text === want : want.includes(text);
  });
}

/** An object's depths as the host sends them (`ObjectInfo.act`), read as the SDK declares them. */
export function actOf(act: Record<string, unknown> | null | undefined): ActSpec | null {
  return act ? (act as ActSpec) : null;
}

/** The first in-place action a record shows (the one whose `when` matches it), if any. */
export function actionFor(act: ActSpec | null, values: Record<string, unknown>): ActAction | null {
  return act?.inPlace?.find((a) => matchesWhen(a.when, values)) ?? null;
}

/** The sheet's action, when it applies to the record. */
export function sheetFor(act: ActSpec | null, values: Record<string, unknown>): ActSheet | null {
  const sheet = act?.sheet;
  return sheet && matchesWhen(sheet.when, values) ? sheet : null;
}

/** "markSent" → "Mark sent": a tool's or a state's key in words, when the pack names none. */
export function keyWords(key: string): string {
  const spaced = key
    .replace(/[_-]+/g, " ")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .trim();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

/** The words of a select's value: its choice's label, else the value itself in words. */
export function choiceLabel(
  field: { options: Record<string, unknown> | null } | undefined,
  value: unknown,
): string {
  if (typeof value !== "string" || !value) return "";
  const choices = (field?.options?.choices as { value: string; label: string }[] | undefined) ?? [];
  return choices.find((c) => c.value === value)?.label ?? keyWords(value);
}

// ---------------------------------------------------------------------------------------------
// Search: where a hit opens (Part E).

/** What the app knows of a hit's object (from `schema.objects`). */
export interface HitObject {
  name: string;
  label: string;
  role: string | null;
  partOf: string | null;
  /** The relation to the person who holds it (a membership, a pass), if it is held. */
  heldBy?: string | null;
  queue: { waiting: string[]; field: string | null } | null;
  states: Record<string, unknown> | null;
  byHand: { on: string | null } | null;
  fields: { name: string; type: string; options: Record<string, unknown> | null }[];
}

/** The parent a `log` or `partOf` record opens at: its object, its id and the tab listing it. */
export interface HitParent {
  object: string;
  id: string;
  /** The parent object's name ("Event"). */
  label: string;
  /** The parent page's tab that lists the record ("Who's coming"), if one does. */
  tab: { key: string; label: string } | null;
}

/** A hit, where it opens and the words saying so (a message key of the app's file). */
export interface OpenedHit {
  href: string;
  /** The group it is listed under: `people`, a slice key, or `across`. */
  group: string;
  hint: { key: string; params: Record<string, string> } | null;
}

/** A record's page: a person's and an organisation's are core pages, any other the generic one. */
export function pageOf(object: string, id: string): string {
  const at = encodeURIComponent(id);
  if (object === "person") return `/people/${at}`;
  if (object === "organisation") return `/organisations/${at}`;
  return `/x/${object}/${at}`;
}

/**
 * The relation a `log` or `partOf` record's parent is named by, if it has one: the parent it is
 * part of, the person who holds it (`heldBy`: a membership, a pass), else the record its form is
 * opened on.
 */
export function parentField(object: HitObject): { field: string; to: string } | null {
  const byHand = object.role === "log" ? (object.byHand?.on ?? null) : null;
  const name = object.partOf ?? object.heldBy ?? byHand;
  const field = name ? object.fields.find((f) => f.name === name) : undefined;
  const to = field?.type === "relation" ? String(field.options?.to ?? "") : "";
  return name && to ? { field: name, to } : null;
}

/** The state (or queue) field a queue's waiting values are read from. */
export function queueField(object: Pick<HitObject, "queue" | "states">): string | null {
  return (
    object.queue?.field ?? ((object.states as { field?: string } | null)?.field as string) ?? null
  );
}

/**
 * The person who holds a record of a held object (`heldBy`: a membership, a pass), by id, or null
 * when the object is not held or the record names nobody.
 */
export function holderOf(
  object: { heldBy?: string | null | undefined },
  values: Record<string, unknown>,
): string | null {
  const id = object.heldBy ? values[object.heldBy] : null;
  return typeof id === "string" && id ? id : null;
}

/** Whether a hit needs its record read to know where it opens (a parent, or a queue's state). */
export function needsRecord(object: HitObject | undefined): boolean {
  if (!object) return false;
  return Boolean(parentField(object)) || Boolean(object.queue?.waiting.length);
}

/**
 * Where a search hit opens, in its slice (Part E). A person or an organisation opens their page,
 * listed first under People. A `log` or `partOf` record opens its parent's page at the tab that
 * lists it, scrolled to it (`focus`): a ticket, its event at Who's coming; a membership or a pass,
 * the person who holds it. A `work` record still
 * waiting opens on its queue with its sheet open (`open`): an order to send, on Orders. Anything
 * else opens its page, listed under its slice.
 */
export function openHit(
  hit: { object: string; id: string; href: string },
  menu: SliceMenu,
  object: HitObject | undefined,
  record: Record<string, unknown> | null,
  parent: HitParent | null,
): OpenedHit {
  if (hit.object === "person" || hit.object === "organisation") {
    return { href: hit.href, group: "people", hint: null };
  }
  const sliceKey = (name: string) => sliceOfObject(menu, name)?.key ?? ACROSS;
  if (!object) return { href: hit.href, group: sliceKey(hit.object), hint: null };

  if (parent) {
    const base = pageOf(parent.object, parent.id);
    const href = withParam(
      parent.tab ? withParam(base, "tab", parent.tab.key) : base,
      "focus",
      hit.id,
    );
    return {
      href,
      group: sliceKey(parent.object) === ACROSS ? sliceKey(hit.object) : sliceKey(parent.object),
      // A person is named by the product's own word for one (the glossary's term).
      hint:
        parent.object === "person"
          ? parent.tab
            ? { key: "search.opensPersonAt", params: { tab: parent.tab.label } }
            : { key: "search.opensPerson", params: {} }
          : parent.tab
            ? {
                key: "search.opensParentAt",
                params: { parent: parent.label, tab: parent.tab.label },
              }
            : { key: "search.opensParent", params: { parent: parent.label } },
    };
  }

  const field = queueField(object);
  const state = field && record ? record[field] : undefined;
  if (object.queue && typeof state === "string" && object.queue.waiting.includes(state)) {
    const list = listRoute(menu, object.name);
    const where = list.place?.label ?? object.label;
    return {
      href: withParam(list.route, "open", hit.id),
      group: sliceKey(object.name),
      hint: {
        key: "search.opensInQueue",
        params: {
          state: choiceLabel(
            object.fields.find((f) => f.name === field),
            state,
          ),
          place: where,
        },
      },
    };
  }
  return {
    href: hit.href,
    group: sliceKey(object.name),
    hint: { key: "search.objectHint", params: { object: object.label } },
  };
}

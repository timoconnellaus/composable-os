// What an object's list draws, from its role (stage 86 Part G, ADR 1080, U28): a `work` object's
// queue, a `library` object's library (and a `sold` object's catalogue, once its editor is built),
// a `scheduled` object's week calendar, a `log`'s read-only list, and the generic list for `setup`
// and for core objects. The queue's
// grouping and order, the library's filters and their counts, what a duplicate copies, which
// objects use a record ("Used in") and which logs are made on it ("Add a guest"). All of it reads
// the host's answer (`schema.objects`, `record.list`, `record.groups`); nothing here decides what
// a person may see or do. Pure, so it is tested without a browser.
import type { Filter } from "@composable-os/core/client";
import { ARCHIVED_FIELD, SOLD_WAITING_FOR_EDITOR } from "@composable-os/sdk";
import type { FieldInfo, ObjectInfo } from "#/lib/schema";
import { actOf, queueField } from "#/lib/slice-map";

// ---------------------------------------------------------------------------------------------
// Which part a list is.

/** The part an object's list route draws. */
export type ListPart = "queue" | "library" | "calendar" | "generic" | "log";

/** What of the URL decides the part: a view type other than the table, or `table` asked for. */
export interface PartSearch {
  vt?: string | undefined;
  table?: boolean | undefined;
}

/**
 * The part `info`'s list draws (Part G). A core object (no role) and a set-up object keep the
 * generic list; a log is the generic list, read-only, with no New button (U31). A work object is
 * its queue when its waiting states can be read from a field (its states, or `queue.field`): a
 * deal, whose queue waits on stage types, keeps its board. A sold object is its catalogue (the
 * library) once its sell editor is built; until then (`SOLD_WAITING_FOR_EDITOR`), and for a
 * child edited inside its parent (`partOf`), today's screens. A scheduled object (a class, an
 * appointment) opens on its week calendar, on today: the generic list's calendar, until its
 * pack's own calendar with its roll is built. A board, a calendar or a gallery the URL names (a
 * saved view's), or the table asked for (`?table=1`), is the generic list.
 */
export function listPart(
  info: Pick<ObjectInfo, "name" | "role" | "partOf" | "queue" | "states"> &
    Partial<Pick<ObjectInfo, "layouts">>,
  search: PartSearch = {},
): ListPart {
  const role = info.role;
  if (role === "log") return "log";
  if (!role || role === "setup") return "generic";
  if (search.table || search.vt) return "generic";
  if (role === "scheduled") return info.layouts?.calendar ? "calendar" : "generic";
  if (role === "work") return info.queue && queueField(info) ? "queue" : "generic";
  if (role === "library") return "library";
  // sold
  if (info.partOf || SOLD_WAITING_FOR_EDITOR.includes(info.name)) return "generic";
  return "library";
}

// ---------------------------------------------------------------------------------------------
// The queue (D1 to D6).

/** One choice of a select field: its value and its words. */
export interface Choice {
  value: string;
  label: string;
}

/** A select field's choices, in the order the pack declares them. */
export function choicesOf(field: Pick<FieldInfo, "options"> | undefined): Choice[] {
  const choices = field?.options?.choices;
  return Array.isArray(choices)
    ? (choices as { value: unknown; label?: unknown }[]).flatMap((c) =>
        typeof c.value === "string"
          ? [{ value: c.value, label: typeof c.label === "string" ? c.label : c.value }]
          : [],
      )
    : [];
}

/** What a queue reads: the field its states are in, those that wait, every state and the order. */
export interface QueueModel {
  field: string;
  waiting: string[];
  /** Every state, in the order the pack declares them. */
  states: Choice[];
  order: { field: string; direction: "asc" | "desc" };
}

/** `info`'s queue, or null when it has none a field can be filtered by. */
export function queueModel(
  info: Pick<ObjectInfo, "queue" | "states" | "fields">,
): QueueModel | null {
  const field = queueField(info);
  if (!info.queue || !field) return null;
  const states = choicesOf(info.fields.find((f) => f.name === field));
  return {
    field,
    waiting: [...info.queue.waiting],
    states,
    order: { field: info.queue.order.field, direction: info.queue.order.direction },
  };
}

/** Which of a queue's records are shown: what waits (D1), or what is done (D3). */
export type QueueMode = "waiting" | "done";

/** `record.list`'s filter and sort for a queue's mode, with the URL's filter too. */
export function queueQuery(
  model: QueueModel,
  mode: QueueMode,
  fields: readonly Pick<FieldInfo, "name" | "sortable">[],
  extra?: Filter,
): { filter: Filter; sort: { field: string; direction: "asc" | "desc" } } {
  const states: Filter = {
    field: model.field,
    op: mode === "waiting" ? "in" : "not_in",
    value: [...model.waiting],
  };
  // What is done: the last finished first, by when it last changed where the list can say.
  const latest = fields.some((f) => f.name === "updatedAt" && f.sortable)
    ? "updatedAt"
    : "createdAt";
  return {
    filter: extra ? { and: [states, extra] } : states,
    sort: mode === "waiting" ? model.order : { field: latest, direction: "desc" },
  };
}

/** One group of a queue: a state, its words and its records in the queue's order. */
export interface QueueGroup<R> {
  value: string;
  label: string;
  rows: R[];
}

/**
 * The records grouped by state ("To pack · 2", then "Packed · 3"), in the order the pack declares
 * its states, each keeping the order the records came in (oldest first by default). A state with
 * none is left out; a state the field does not list goes last, in the order met.
 */
export function groupQueue<R extends { values: Record<string, unknown> }>(
  rows: readonly R[],
  model: QueueModel,
): QueueGroup<R>[] {
  const byState = new Map<string, R[]>();
  for (const row of rows) {
    const raw = row.values[model.field];
    const value = typeof raw === "string" ? raw : "";
    byState.set(value, [...(byState.get(value) ?? []), row]);
  }
  const known = model.states.map((s) => s.value);
  const order = [...known, ...[...byState.keys()].filter((v) => !known.includes(v))];
  return order.flatMap((value) => {
    const list = byState.get(value);
    if (!list?.length) return [];
    const label = model.states.find((s) => s.value === value)?.label ?? value;
    return [{ value, label, rows: list }];
  });
}

/**
 * The fields a queue's row shows on its second line: the select fields its actions' `when`s
 * name (an order's post or collect), never the state its group already says.
 */
export function rowDetailFields(info: Pick<ObjectInfo, "act" | "fields" | "queue" | "states">) {
  const act = actOf(info.act);
  const state = queueField(info);
  const named = new Set<string>();
  for (const action of [...(act?.inPlace ?? []), ...(act?.sheet ? [act.sheet] : [])]) {
    for (const field of Object.keys(action.when ?? {})) named.add(field);
  }
  return info.fields.filter(
    (f) => named.has(f.name) && f.name !== state && f.type === "enum" && !f.internal,
  );
}

/** Whole days from `iso` to `now`, or null without a date. */
export function daysWaited(iso: string | null | undefined, now = Date.now()): number | null {
  if (!iso) return null;
  const at = Date.parse(iso);
  if (Number.isNaN(at)) return null;
  return Math.max(0, Math.floor((now - at) / 86_400_000));
}

// ---------------------------------------------------------------------------------------------
// The library (L1 to L7).

/** A filter a library offers (L1): one select, relation or yes/no field people choose by. */
export interface Facet {
  field: FieldInfo;
  kind: "select" | "relation" | "boolean";
  /** The object a relation points at. */
  to: string | null;
}

/** The value a facet gives a record with none: chosen, it filters on the field being empty. */
export const NONE = "";

const isRelation = (f: FieldInfo) => f.fieldType === "relation";

/**
 * The filters a library offers: each of its own select fields (one choice each), single
 * relations to another pack's or its own objects, and yes/no fields; never the title, the host's
 * bookkeeping or `archivedAt` (archived has its own filter). Counted by `record.groups` (a
 * select, a relation to an extension object) or `record.count` (yes/no).
 */
export function facetsOf(info: Pick<ObjectInfo, "fields" | "titleField">): Facet[] {
  return info.fields.flatMap((field): Facet[] => {
    if (!field.extension || field.internal || field.options?.snapshotOf) return [];
    if (field.name === info.titleField || field.name === ARCHIVED_FIELD) return [];
    if (field.multi || !field.filterable) return [];
    if (field.type === "enum") return [{ field, kind: "select", to: null }];
    if (field.type === "boolean") return [{ field, kind: "boolean", to: null }];
    const to = String(field.options?.to ?? "");
    // `record.groups` groups a relation to an extension object only (a person is searched).
    if (isRelation(field) && field.options?.many !== true && to.includes(".")) {
      return [{ field, kind: "relation", to }];
    }
    return [];
  });
}

/** The values chosen in each facet, by field name (`"true"`/`"false"` for yes/no; NONE). */
export type Chosen = Readonly<Record<string, readonly string[]>>;

/** The filter one facet's chosen values make, or null when none is chosen. */
export function facetFilter(facet: Facet, values: readonly string[] = []): Filter | null {
  if (!values.length) return null;
  const name = facet.field.name;
  if (facet.kind === "boolean") {
    const parts: Filter[] = values.map((v) =>
      v === "true"
        ? { field: name, op: "eq", value: true }
        : { field: name, op: "neq", value: true },
    );
    // `neq true` leaves out an empty yes/no in SQL; "No" includes it.
    const withEmpty = values.includes("false")
      ? [...parts, { field: name, op: "is_null" } as Filter]
      : parts;
    return withEmpty.length === 1 ? (withEmpty[0] as Filter) : { or: withEmpty };
  }
  const real = values.filter((v) => v !== NONE);
  const parts: Filter[] = [
    ...(real.length ? [{ field: name, op: "in", value: real } as Filter] : []),
    ...(values.includes(NONE) ? [{ field: name, op: "is_null" } as Filter] : []),
  ];
  return parts.length === 1 ? (parts[0] as Filter) : { or: parts };
}

/** What a library shows: its search words, the chosen facets, and archived or not. */
export interface LibraryQuery {
  search: string;
  chosen: Chosen;
  archived: boolean;
  /** The URL's filter (a "Used in" link). */
  extra?: Filter | undefined;
}

/**
 * The filter a library reads with: the title containing the search words, every facet's choice
 * but `except`'s (a facet counts its own values under the others' choices), the URL's filter,
 * and, where the object can be archived, archived or not. `record.list` hides the archived by
 * itself (`archived`); `record.groups` and `record.count` do not, so they are told here.
 */
export function libraryFilter(
  info: Pick<ObjectInfo, "fields" | "titleField">,
  query: LibraryQuery,
  except: string | null = null,
): Filter | undefined {
  const parts: Filter[] = [];
  const words = query.search.trim();
  if (words && info.titleField) {
    parts.push({ field: info.titleField, op: "contains", value: words });
  }
  for (const facet of facetsOf(info)) {
    if (facet.field.name === except) continue;
    const filter = facetFilter(facet, query.chosen[facet.field.name]);
    if (filter) parts.push(filter);
  }
  if (query.extra) parts.push(query.extra);
  if (info.fields.some((f) => f.name === ARCHIVED_FIELD)) {
    parts.push({ field: ARCHIVED_FIELD, op: query.archived ? "is_not_null" : "is_null" });
  }
  if (!parts.length) return undefined;
  return parts.length === 1 ? parts[0] : { and: parts };
}

/** One value a facet offers, with how many records have it. */
export interface FacetCount {
  value: string;
  count: number;
}

/**
 * A select or relation facet's values with their counts, from `record.groups`: a select's in its
 * declared order (none hidden that has a record), a relation's most used first; records with no
 * value last, as NONE. Values no record has are left out, except a chosen one (so it can be
 * unchosen).
 */
export function facetCounts(
  facet: Facet,
  groups: readonly { value: string | null; count: number }[],
  chosen: readonly string[] = [],
): FacetCount[] {
  const counts = new Map(groups.map((g) => [g.value ?? NONE, g.count]));
  const has = (value: string) => (counts.get(value) ?? 0) > 0 || chosen.includes(value);
  let values: string[];
  if (facet.kind === "select") {
    const declared = choicesOf(facet.field).map((c) => c.value);
    values = [...declared, ...[...counts.keys()].filter((v) => v && !declared.includes(v))];
  } else {
    values = [...counts.keys()]
      .filter((v) => v !== NONE)
      .sort((a, b) => (counts.get(b) ?? 0) - (counts.get(a) ?? 0));
  }
  for (const value of chosen) if (value !== NONE && !values.includes(value)) values.push(value);
  return [...values, NONE].filter(has).map((value) => ({ value, count: counts.get(value) ?? 0 }));
}

/**
 * The values a duplicate is made with (L4): the record's own fields a person may write, named
 * "<title> (copy)" (`copyTitle`). Never what the host keeps (read-only and formula fields, its
 * bookkeeping, `archivedAt`), a slug (unique, the host makes one), names kept beside another
 * field, nor its state (a copy starts where a new one does: a draft, where it is publishable).
 */
export function duplicateValues(
  info: Pick<ObjectInfo, "fields" | "titleField" | "states">,
  values: Readonly<Record<string, unknown>>,
  copyTitle: string,
): Record<string, unknown> {
  const state = (info.states as { field?: string } | null)?.field ?? null;
  const out: Record<string, unknown> = {};
  for (const field of info.fields) {
    if (!field.extension || field.readOnly || field.internal || field.options?.snapshotOf) continue;
    if (field.name === ARCHIVED_FIELD || field.name === state || field.fieldType === "slug") {
      continue;
    }
    const value = values[field.name];
    if (value === null || value === undefined) continue;
    out[field.name] = value;
  }
  if (info.titleField) out[info.titleField] = copyTitle;
  return out;
}

/** The thumbnail field of a library (L2): its first picture. */
export function pictureField(info: Pick<ObjectInfo, "fields" | "layouts">): FieldInfo | null {
  const named = info.layouts.gallery[0];
  return (
    info.fields.find((f) => f.name === named) ??
    info.fields.find((f) => f.fieldType === "image" && !f.internal) ??
    null
  );
}

/** A picture value's thumbnail address, from the media library. */
export function thumbnailOf(value: unknown, width = 96): string | null {
  const media = (value as { media?: unknown } | null)?.media;
  return typeof media === "string" && media
    ? `/api/media/${encodeURIComponent(media)}?w=${width}`
    : null;
}

// ---------------------------------------------------------------------------------------------
// Used in (L5) and made on (Part A's `byHand.on`).

/** A relation of another object to this one: where a record of it may be used. */
export interface UseOf {
  object: Pick<ObjectInfo, "name" | "label" | "plural" | "role">;
  field: Pick<FieldInfo, "name" | "label" | "multi">;
}

/**
 * The relations of every other object (and the object's own, a parent of the same kind) that
 * point at `target`: where one of its records may be used. The host keeps out what the person may
 * not read when each is counted.
 */
export function usesOf(objects: readonly ObjectInfo[], target: string): UseOf[] {
  return objects.flatMap((object) =>
    object.fields
      .filter(
        (f) =>
          f.fieldType === "relation" &&
          !f.internal &&
          !f.options?.snapshotOf &&
          String(f.options?.to ?? "") === target,
      )
      .map((field) => ({ object, field })),
  );
}

/** The filter of a use's records that use `id`. */
export function filterOfUse(use: UseOf, id: string): Filter {
  // A many relation matches any of its values with `eq` too (record.list's rule).
  return { field: use.field.name, op: "eq", value: id };
}

/** A log made by hand on `target`'s page: the object and the relation its form fills. */
export interface MadeOn {
  object: ObjectInfo;
  field: string;
}

/**
 * The logs (and any object) whose form is opened from a record of `target` (`byHand.on` a
 * relation to it): "Add a guest" on an event, "Give a course" on a person.
 */
export function madeOn(objects: readonly ObjectInfo[], target: string): MadeOn[] {
  return objects.flatMap((object) => {
    const on = object.byHand?.on;
    if (!on) return [];
    const field = object.fields.find((f) => f.name === on);
    return field && String(field.options?.to ?? "") === target ? [{ object, field: on }] : [];
  });
}

/** Whether an object's list offers its New button: a form not opened from another record. */
export function hasNewButton(info: Pick<ObjectInfo, "role" | "byHand">): boolean {
  return Boolean(info.byHand) && !info.byHand?.on && info.role !== "log";
}

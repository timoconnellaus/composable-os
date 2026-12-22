// A record's name where records are listed to choose from (pickers, a board's columns, the
// automation test's picker, the merge dialog; COS-63). The same rule as record pages
// (record-name.tsx) and the host's display name (display-name.ts): its title; else the title of
// the record it is about, read through the relations the object names untitled records after
// (`titleDefault`) and then its other single relations; else the object's label ("Enrolment").
// Never its id. When two choices in one list end up with the same name, each gets a short
// "Added 3 Dec, 9:14 am" line in the business's time zone; unique names get none (mockup A).
import { addDays, dateIn, formatClock, formatDay } from "@composable-os/client";
import { useQueries } from "@tanstack/react-query";
import { recordTitle, recordTitleKey } from "./record-titles.ts";
import type { ObjectInfo } from "./schema.ts";

/** What naming reads of a record: its own title and its values. */
export interface Nameable {
  title?: string | null;
  values?: Record<string, unknown>;
}

/** The parts of an object the name is read from. */
export type NamingInfo = Pick<ObjectInfo, "label" | "fields" | "titleDefaultFrom">;

/** A related record that names an untitled one. */
export interface NamingRef {
  to: string;
  id: string;
}

/** The record's own title, when it has one. */
export function ownTitle(record: Nameable): string | null {
  const title = record.title ?? record.values?.title;
  return typeof title === "string" && title.trim() ? title.trim() : null;
}

function singleRelations(info: NamingInfo) {
  return info.fields.filter(
    (f) => f.fieldType === "relation" && !f.internal && f.options?.many !== true,
  );
}

/** The relations that name an untitled record, `titleDefault`'s first: read them in a list. */
export function namingFields(info: NamingInfo): string[] {
  const relations = singleRelations(info).map((f) => f.name);
  const first = (info.titleDefaultFrom ?? []).filter((n) => relations.includes(n));
  return [...first, ...relations.filter((n) => !first.includes(n))];
}

/** The relation, and the record it points at, that names an untitled record, if any. */
export function namingRelation(info: NamingInfo, record: Nameable): NamingRef | null {
  const relations = singleRelations(info);
  for (const name of namingFields(info)) {
    const to = relations.find((f) => f.name === name)?.options?.to;
    const value = record.values?.[name];
    if (typeof to === "string" && to && typeof value === "string" && value)
      return { to, id: value };
  }
  return null;
}

/**
 * A record's name: its title, else `related` (the title of the record it is about, once read),
 * else the object's label. Never empty, never the id.
 */
export function recordName(
  info: Pick<NamingInfo, "label">,
  record: Nameable,
  related?: string | null,
): string {
  return ownTitle(record) ?? (related?.trim() || info.label);
}

/** When a moment is, and today's day there: in the business's zone, the device's when none. */
export interface When {
  zone?: string | null;
  now?: Date;
}

/** A moment's day in words: "today", "yesterday", "3 Dec", or "3 Dec 2025" in another year. */
export function dayWords(iso: string, { zone, now = new Date() }: When = {}): string {
  const day = dateIn(iso, zone ?? undefined);
  const today = dateIn(now, zone ?? undefined);
  if (!day) return "";
  if (day === today) return "today";
  if (day === addDays(today, -1)) return "yesterday";
  return formatDay(day, { year: day.slice(0, 4) !== today.slice(0, 4) });
}

/** "Added 3 Dec, 9:14 am" ("Added today, 8:30 am"); empty when the moment is unknown. */
export function addedLine(createdAt: string | null | undefined, when: When = {}): string {
  if (!createdAt) return "";
  const day = dayWords(createdAt, when);
  return day ? `Added ${day}, ${formatClock(createdAt, when.zone ?? undefined)}` : "";
}

/** A choice as a list shows it: its name, and a second line only when another shares it. */
export interface NamedChoice {
  name: string;
  createdAt?: string | null;
}

/** Each choice with `detail`: its "Added …" line when its name repeats in the list, else null. */
export function withRepeatDetails<T extends NamedChoice>(
  choices: readonly T[],
  when: When = {},
): (T & { detail: string | null })[] {
  const counts = new Map<string, number>();
  for (const c of choices) counts.set(c.name, (counts.get(c.name) ?? 0) + 1);
  return choices.map((c) => ({
    ...c,
    detail: (counts.get(c.name) ?? 0) > 1 ? addedLine(c.createdAt, when) || null : null,
  }));
}

/**
 * The merge dialog's line under a record: its subtitle (a person's email) when it has one, else
 * "Added 3 Dec · last changed today".
 */
export function mergeDetail(
  record: { subtitle: string | null; createdAt?: string | null; updatedAt?: string | null },
  when: When = {},
): string {
  if (record.subtitle?.trim()) return record.subtitle;
  const added = record.createdAt ? dayWords(record.createdAt, when) : "";
  const changed = record.updatedAt ? dayWords(record.updatedAt, when) : "";
  return [added && `Added ${added}`, changed && `last changed ${changed}`]
    .filter(Boolean)
    .join(" · ");
}

/**
 * The names of `records` of one object, in order: reads each related record that names an
 * untitled one (cached, as record pages read it). Until `info` is known, each record's own title
 * or "Record".
 */
export function useRecordNames(
  info: NamingInfo | undefined,
  records: readonly Nameable[],
): string[] {
  const refs = records.map((r) => (info && !ownTitle(r) ? namingRelation(info, r) : null));
  const unique = [
    ...new Map(refs.filter((r) => r !== null).map((r) => [`${r.to}/${r.id}`, r])).values(),
  ];
  const related = useQueries({
    // Read together, one call per object, not one per choice (record-titles.ts).
    queries: unique.map((ref) => ({
      queryKey: recordTitleKey(ref.to, ref.id),
      queryFn: () => recordTitle(ref.to, ref.id),
      staleTime: 60_000,
      retry: false,
    })),
  });
  const titles = new Map(
    unique.map((ref, i) => [`${ref.to}/${ref.id}`, related[i]?.data ?? null] as const),
  );
  return records.map((record, i) => {
    const ref = refs[i];
    return recordName(
      { label: info?.label ?? "Record" },
      record,
      ref ? titles.get(`${ref.to}/${ref.id}`) : null,
    );
  });
}

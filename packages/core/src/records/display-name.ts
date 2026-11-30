// A record's name for a person to read (U14 in docs/ui-rules.md: never "(untitled)"), as SQL over
// the object's read view: its title; else the name of the record it is about, read through the
// relations the object names untitled records after (`titleDefault`, ADR 0246) and then its other
// single relations, in the order declared; else the object's own label ("Enrolment"). The admin's
// generic pages name a record the same way (apps/app record-name.tsx). For the host's own words
// to staff: search results, the assistant's summaries, the digest and notification links. The
// API's `title` stays the record's own (null when it has none).
import { type RawBuilder, sql } from "kysely";
import { getObject } from "../fields/index.ts";
import type { FieldDefinition, ObjectDefinition } from "../fields/types.ts";
import { type Viewer, visibleSource } from "../visibility/index.ts";

/** The column a base record is named by. */
const BASE_NAMES: Record<string, string> = { person: "display_name", organisation: "name" };

/** The object a record of `object` is named from, and its column, if it has one. */
function nameSource(object: string): { target: ObjectDefinition; column: string } | undefined {
  const target = getObject(object);
  if (!target) return undefined;
  const column =
    BASE_NAMES[object] ?? target.fields.find((f) => f.name === target.titleField)?.column;
  return column ? { target, column } : undefined;
}

/** The single relations that name an untitled record, `titleDefault`'s first. */
function namingRelations(object: ObjectDefinition): FieldDefinition[] {
  const relations = object.fields.filter(
    (f) => f.fieldType === "relation" && f.column && !f.related && f.options?.to && !f.internal,
  );
  const first = object.titleDefault?.from ?? [];
  return [
    ...first.flatMap((name) => relations.filter((f) => f.name === name)),
    ...relations.filter((f) => !first.includes(f.name)),
  ];
}

/**
 * The SQL for a record's name in a query over `object`'s view, its rows aliased `alias`: never
 * null or empty, unless `label: false` leaves out the object's label (a caller that says the
 * label itself, as a notification does) and the record has no name to give. The record it is
 * about is read through the visibility seam as `viewer`, so a name the viewer may not read is
 * never given.
 */
export function displayNameSql(
  viewer: Viewer,
  object: ObjectDefinition,
  alias: string,
  { label = true }: { label?: boolean } = {},
): RawBuilder<string> {
  const own = object.fields.find((f) => f.name === object.titleField)?.column;
  const parts: RawBuilder<unknown>[] = [];
  if (own) parts.push(sql`nullif(trim(${sql.ref(`${alias}.${own}`)}), '')`);
  for (const relation of namingRelations(object)) {
    const source = nameSource(String(relation.options?.to));
    if (!source || !relation.column) continue;
    parts.push(
      sql`(SELECT nullif(trim(n.${sql.ref(source.column)}), '') FROM ${visibleSource(viewer, source.target, "n")} WHERE n.id = ${sql.ref(`${alias}.${relation.column}`)})`,
    );
  }
  if (label) parts.push(sql.lit(object.label));
  if (!parts.length) return sql<string>`NULL`;
  return sql<string>`coalesce(${sql.join(parts)}${parts.length === 1 ? sql`, NULL` : sql``})`;
}

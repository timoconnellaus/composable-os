// What packs declare as a customer's calendar entries (`calendarEntry`, ADR 0891), read as that
// customer through the visibility seam: their own records and a live dependant's, each path compiled
// against the fields they may read. Two readers share it: the private feed (./calendar-feed.ts,
// the live states only) and the customer's own list (./calendar.ts, ADR 2020).
import type { CoreDatabase } from "@composable-os/db";
import { type Kysely, type RawBuilder, sql } from "kysely";
import { getObject, listObjects } from "../fields/index.ts";
import type { FieldDefinition, ObjectDefinition } from "../fields/types.ts";
import { viewColumnOf } from "../records/columns.ts";
import { ownReadSource, type Reader, visibleObject, visibleSource } from "../visibility/index.ts";

/** The objects a shipped, active pack declares calendar entries on. */
export async function entryObjects(db: Kysely<CoreDatabase>): Promise<ObjectDefinition[]> {
  const declared = listObjects().filter((o) => o.calendarEntry && o.customer && o.extension);
  if (!declared.length) return [];
  const shipped = new Set(
    (
      await db
        .selectFrom("core_extensions")
        .select("id")
        .where("id", "in", [...new Set(declared.map((o) => o.extension as string))])
        .where("source", "=", "shipped")
        .where("status", "=", "active")
        .execute()
    ).map((r) => r.id),
  );
  return declared.filter((o) => shipped.has(o.extension as string));
}

/** A path compiled against what the customer may read: its SQL and its last field. */
export interface CompiledPath {
  sql: RawBuilder<unknown>;
  field: FieldDefinition;
}

/** One object's records as the customer reads them, and what each path ends at. */
export interface EntryQuery {
  query: RawBuilder<EntryRow>;
  title: CompiledPath;
  place: CompiledPath | null;
  who: CompiledPath | null;
  with: CompiledPath | null;
}

/**
 * One object's query: the customer's own (and live dependants') records in the window and in one
 * of `states`, soonest first, every path read through the seam. Null when a path names something
 * the customer cannot read (the check refuses that; this fails closed).
 */
export function entryQuery(
  reader: Reader,
  object: ObjectDefinition,
  ask: { from: number; to: number; states: readonly string[]; limit: number },
): EntryQuery | null {
  const entry = object.calendarEntry;
  const stateField = object.states?.field;
  if (!entry || !stateField || !ask.states.length) return null;
  let visible: ObjectDefinition;
  try {
    visible = visibleObject(reader, object);
  } catch {
    return null;
  }
  const joins: RawBuilder<unknown>[] = [];
  const hops = new Map<
    string,
    { alias: string; def: ObjectDefinition; shown: ReadonlySet<string> }
  >();
  // A title, a place or who runs it, past its first field, shows only what the related object
  // makes public or signedIn (ADR 0891), never what the customer reads only through their own record (a class's
  // own title may name another member): the check refuses it, and this read holds it too.
  const compile = (path: string, publicOnly = false): CompiledPath | null => {
    const segments = path.split(".");
    let alias = "r";
    let def = visible;
    let shown: ReadonlySet<string> | null = null;
    let prefix = "";
    for (const [i, segment] of segments.entries()) {
      if (publicOnly && shown && !shown.has(segment)) return null;
      const field = def.fields.find((f) => f.name === segment);
      const column = field ? viewColumnOf(field) : null;
      if (!field || !column) return null;
      if (i === segments.length - 1) return { sql: sql.ref(`${alias}.${column}`), field };
      const to = field.options?.to;
      if (!to || field.options?.many) return null;
      prefix = prefix ? `${prefix}.${segment}` : segment;
      let hop = hops.get(prefix);
      if (!hop) {
        const target = getObject(to);
        if (!target) return null;
        let def: ObjectDefinition;
        try {
          def = visibleObject(reader, target);
        } catch {
          return null;
        }
        const next = `j${hops.size}`;
        joins.push(
          sql`LEFT JOIN ${visibleSource(reader, target, next)} ON ${sql.ref(`${next}.id`)} = ${sql.ref(`${alias}.${column}`)}`,
        );
        hop = {
          alias: next,
          def,
          shown: new Set([...(target.public?.read ?? []), ...(target.signedIn?.read ?? [])]),
        };
        hops.set(prefix, hop);
      }
      alias = hop.alias;
      def = hop.def;
      shown = hop.shown;
    }
    return null;
  };
  const starts = compile(entry.starts);
  const ends = compile(entry.ends);
  const title = compile(entry.title, true);
  const place = entry.place ? compile(entry.place, true) : null;
  const zone = entry.zone ? compile(entry.zone) : null;
  const who = entry.who ? compile(entry.who, true) : null;
  const by = entry.with ? compile(entry.with, true) : null;
  const byPerson = entry.withPerson ? compile(entry.withPerson, true) : null;
  const state = compile(stateField);
  if (!starts || !ends || !title || !state) return null;
  if ((entry.place && !place) || (entry.zone && !zone) || (entry.who && !who)) return null;
  if ((entry.with && !by) || (entry.withPerson && !byPerson)) return null;
  const seconds = (c: CompiledPath) =>
    sql`CAST(extract(epoch FROM CAST(${c.sql} AS timestamptz)) AS bigint)`;
  const query = sql<EntryRow>`SELECT r.id AS id, o.owner AS owner, ${starts.sql} AS starts,
      ${ends.sql} AS ends, ${title.sql} AS title, ${place ? place.sql : sql`NULL`} AS place,
      ${state.sql} AS state, ${zone ? zone.sql : sql`NULL`} AS zone, ${who ? who.sql : sql`NULL`} AS who,
      ${by ? by.sql : sql`NULL`} AS with_name, ${byPerson ? byPerson.sql : sql`NULL`} AS with_person
    FROM ${visibleSource(reader, object, "r")}
    JOIN ${ownReadSource(reader, object, "o")} ON o.id = r.id
    ${sql.join(joins, sql` `)}
    WHERE ${state.sql} IN (${sql.join(ask.states.map((s) => sql`${s}`))})
      AND ${seconds(starts)} < ${ask.to}
      AND ${seconds(ends)} > ${ask.from}
    ORDER BY ${seconds(starts)}, r.id
    LIMIT ${ask.limit}`;
  return { query, title, place, who, with: by };
}

export interface EntryRow {
  id: string;
  owner: string;
  starts: unknown;
  ends: unknown;
  title: unknown;
  place: unknown;
  state: string;
  zone: unknown;
  who: unknown;
  with_name: unknown;
  with_person: unknown;
}

/** A select's label for its stored value; any other field's text as it is. */
export function shown(field: FieldDefinition, value: unknown): string | null {
  if (typeof value !== "string" || value.trim() === "") return null;
  return field.options?.choices?.find((c) => c.value === value)?.label ?? value;
}

/** A stored moment as an ISO instant, or null. */
export const instant = (value: unknown): string | null => {
  if (typeof value !== "string") return null;
  const ms = Date.parse(value);
  return Number.isNaN(ms) ? null : new Date(ms).toISOString();
};

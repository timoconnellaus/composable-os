// The schema reconciler's (`../reconciler.ts`) part for `occupies`: the tables a declaration
// names and the plan that builds its triggers and claims.

import { onlyOf } from "@composable-os/sdk";
import type { CompiledQuery } from "kysely";
import {
  createOccupiesTriggers,
  dropOccupiesTriggers,
  dropClaims as dropThingClaims,
  type OccupiesTables,
  resyncClaims as resyncThingClaims,
} from "../../occupies/sql.ts";
import type { ObjectState, SchemaState } from "../schema.ts";

/**
 * The tables and columns an occupying object's claims are derived from (occupies/sql.ts), from a
 * schema state, or null when the object declares no `occupies` or a field it names has no column.
 */
export function occupiesTables(
  state: SchemaState,
  object: ObjectState,
  pg: boolean,
): OccupiesTables | null {
  const declared = object.definition.occupies;
  const states = object.definition.states;
  if (!declared || !states) return null;
  const field = (o: ObjectState, local: string) =>
    state.fields.find(
      (f) =>
        f.object === o.name &&
        f.extensionId === o.extensionId &&
        f.localName === local &&
        f.tableName === o.tableName &&
        f.status === "active",
    );
  const active = (name: string | undefined) =>
    state.objects.find((o) => o.name === name && o.status === "active");
  const thing = field(object, declared.thing);
  const holder = active(thing?.definition.to);
  const starts = field(object, declared.starts)?.columnName;
  const ends = field(object, declared.ends)?.columnName;
  const stateColumn = field(object, states.field)?.columnName;
  if (!thing?.columnName || !holder || !starts || !ends || !stateColumn) return null;
  const only = onlyOf(declared.only).map((f) => field(holder, f)?.columnName);
  if (only.some((column) => !column)) return null;
  const people = declared.people
    ? {
        column: field(object, declared.people.field)?.columnName,
        most: field(holder, declared.people.most)?.columnName,
        shared: field(holder, declared.people.shared)?.columnName,
      }
    : undefined;
  if (people && !(people.column && people.most && people.shared)) return null;
  const margin = (m: { field: string } | undefined): OccupiesTables["before"] | null => {
    if (!m) return undefined;
    const [first, second] = m.field.split(".") as [string, string | undefined];
    const own = field(object, first);
    if (!own?.columnName) return null;
    if (second === undefined) return { column: own.columnName };
    const source = active(own.definition.to);
    const column = source ? field(source, second)?.columnName : undefined;
    if (!source || !column) return null;
    return { column, via: { column: own.columnName, table: source.tableName } };
  };
  const before = margin(declared.before);
  const after = margin(declared.after);
  if (before === null || after === null) return null;
  return {
    object: object.name,
    table: object.tableName,
    thing: thing.columnName,
    many: thing.definition.many === true,
    holder: {
      object: holder.name,
      table: holder.tableName,
      ...(only.length ? { only: only as string[] } : {}),
    },
    ...(people ? { people: people as NonNullable<OccupiesTables["people"]> } : {}),
    starts,
    ends,
    state: stateColumn,
    live: [...declared.live],
    ...(before ? { before } : {}),
    ...(after ? { after } : {}),
    ...{ pg },
  };
}

/** Whether every column `t` reads exists already (a field added in this plan has no records). */
export function occupiesColumnsExist(current: SchemaState, t: OccupiesTables): boolean {
  const has = (table: string, column: string) =>
    current.fields.some((f) => f.tableName === table && f.columnName === column);
  const margins = [t.before, t.after].flatMap((m) =>
    !m
      ? []
      : m.via
        ? [
            [t.table, m.via.column],
            [m.via.table, m.column],
          ]
        : [[t.table, m.column]],
  ) as [string, string][];
  return (
    [t.thing, t.starts, t.ends, t.state].every((c) => has(t.table, c)) &&
    (t.holder.only ?? []).every((c) => has(t.holder.table, c)) &&
    (!t.people ||
      (has(t.table, t.people.column) &&
        has(t.holder.table, t.people.most) &&
        has(t.holder.table, t.people.shared))) &&
    margins.every(([table, column]) => has(table, column))
  );
}

/**
 * What a reconcile of `ext` does to the claims on things (ADR 0765), as staffedPlan does to the
 * time claim: drop the triggers of every object that declared `occupies`, build them again for
 * every active object that declares it, derive its claims again, and drop the claims of objects
 * that no longer do.
 */
export function occupiesPlan(
  current: SchemaState,
  next: SchemaState,
  ext: string,
  at: string,
  pg: boolean,
) {
  const drops: string[] = [];
  const creates: string[] = [];
  const statements: CompiledQuery[] = [];
  const was = current.objects.filter((o) => o.extensionId === ext && o.definition.occupies);
  for (const object of was) {
    const t = occupiesTables(current, object, pg);
    if (t) drops.push(...dropOccupiesTriggers(t));
  }
  const now = new Set<string>();
  for (const object of next.objects) {
    if (object.extensionId !== ext || object.status !== "active") continue;
    const t = occupiesTables(next, object, pg);
    if (!t) continue;
    now.add(object.name);
    creates.push(...createOccupiesTriggers(t));
    statements.push(...resyncThingClaims(t, Math.floor(Date.parse(at) / 1000)));
  }
  for (const object of was) {
    if (!now.has(object.name)) statements.push(...dropThingClaims(object.name));
  }
  return { drops, creates, statements };
}

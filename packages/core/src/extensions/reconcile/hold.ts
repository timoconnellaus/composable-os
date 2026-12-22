// The schema reconciler's (`../reconciler.ts`) part for the hold on agreed records: the tables
// a declaration names and the plan that builds its triggers.

import {
  createHoldTriggers,
  dropHoldTriggers,
  type HoldTables,
} from "../../agreements/hold-sql.ts";
import type { ObjectState, SchemaState } from "../schema.ts";

/**
 * The tables and columns an object's record point holds once accepted (ADR 0753), from a schema
 * state, or null when it declares none or a field it names has no column.
 */
export function holdTables(
  state: SchemaState,
  object: ObjectState,
  pg: boolean,
): HoldTables | null {
  const declared = object.definition.agreements?.record;
  if (!declared) return null;
  const field = (o: ObjectState, local: string) =>
    state.fields.find(
      (f) =>
        f.object === o.name &&
        f.extensionId === o.extensionId &&
        f.localName === local &&
        f.tableName === o.tableName &&
        f.status === "active",
    )?.columnName;
  const columns = declared.holds.fields.map((f) => field(object, f));
  if (columns.some((c) => !c)) return null;
  const lists: HoldTables["lists"][number][] = [];
  for (const name of declared.holds.lists ?? []) {
    const list = declared.shows.lists?.find((l) => l.name === name);
    const child = list
      ? state.objects.find((o) => o.name === list.object && o.status === "active")
      : undefined;
    if (!list || !child) return null;
    const via = field(child, list.via);
    const held = list.fields.map((f) => field(child, f));
    if (!via || held.some((c) => !c)) return null;
    lists.push({ table: child.tableName, via, columns: held as string[] });
  }
  return {
    object: object.name,
    table: object.tableName,
    columns: columns as string[],
    lists,
    ...{ pg },
  };
}

/** What a reconcile of `ext` does to the holds: dropped before the tables change, built after. */
export function holdPlan(current: SchemaState, next: SchemaState, ext: string, pg: boolean) {
  const drops: string[] = [];
  const creates: string[] = [];
  for (const object of current.objects.filter((o) => o.extensionId === ext)) {
    const t = holdTables(current, object, pg);
    if (t) drops.push(...dropHoldTriggers(t));
  }
  for (const object of next.objects) {
    if (object.extensionId !== ext || object.status !== "active") continue;
    const t = holdTables(next, object, pg);
    if (t) creates.push(...createHoldTriggers(t));
  }
  return { drops, creates };
}

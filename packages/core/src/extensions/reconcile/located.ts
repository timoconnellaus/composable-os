// The schema reconciler's (`../reconciler.ts`) part for `located` and `agree` (ADR 0911): the
// location fill, the located zone and the triggers that keep two paths at one location.

import type { ObjectManifest } from "@composable-os/sdk";
import type { CompiledQuery } from "kysely";
import {
  type AgreeSide,
  type AgreeTables,
  createAgreeTriggers,
  dropAgreeTriggers,
  type Presence,
} from "../../locations/sql.ts";
import { ident } from "../naming.ts";
import type { ObjectState, SchemaState } from "../schema.ts";
import { raw } from "./ddl.ts";
import type { LocationFill } from "./types.ts";

/**
 * The main location into a located column's empty rows (ADR 0911): one statement for the whole
 * table, with no bound values. It runs inside the reconcile's batch, so the column and its fill
 * land together, and runs again without change (only empty rows are written).
 */
export function locationFill(table: string, column: string): CompiledQuery {
  return raw(
    `UPDATE ${ident(table)} SET ${ident(column)} = (SELECT id FROM core_location WHERE main = true) WHERE ${ident(column)} IS NULL`,
  );
}

/**
 * The zone of the location a row of `table` is at, as SQL over that table's row, for a declaring
 * object that is located through columns that hold records already; null otherwise. A located
 * field added in the same plan is the main location, whose zone is the organisation's, so the
 * organisation's zone (the fall-back) is the same.
 */
export function locatedZoneExpr(
  current: SchemaState,
  next: SchemaState,
  object: string,
  declaring: ObjectManifest,
  table: string,
): string | null {
  const located = declaring.located;
  const at = located?.field ?? located?.path;
  if (!at) return null;
  const [first, second] = at.split(".") as [string, string | undefined];
  const existing = (o: string, local: string) =>
    current.fields.find(
      (f) => f.object === o && f.localName === local && f.status === "active" && f.columnName,
    );
  const own = existing(object, first);
  if (!own?.columnName) return null;
  const row = `${ident(table)}.${ident(own.columnName)}`;
  if (second === undefined) {
    return `(SELECT l.timezone FROM core_location l WHERE l.id = ${row})`;
  }
  const via = next.objects.find((o) => o.name === own.definition.to && o.status === "active");
  const target = via ? existing(via.name, second) : undefined;
  if (!via || !target?.columnName) return null;
  return `(SELECT l.timezone FROM core_location l WHERE l.id = (SELECT v.${ident(target.columnName)} FROM ${ident(target.tableName)} v WHERE v.id = ${row}))`;
}

/**
 * The tables and columns an object's agree rules read (locations/sql.ts), from a schema state, or
 * null when it declares none or a field a rule names has no column.
 */
export function agreeTables(
  state: SchemaState,
  object: ObjectState,
  pg: boolean,
): AgreeTables | null {
  const declared = object.definition.agree;
  if (!declared?.length) return null;
  const field = (o: ObjectState, local: string) =>
    state.fields.find(
      (f) =>
        f.object === o.name &&
        f.extensionId === o.extensionId &&
        f.localName === local &&
        f.tableName === o.tableName &&
        f.status === "active",
    );
  const side = (path: string): AgreeSide | null => {
    const [first, second] = path.split(".") as [string, string | undefined];
    const own = field(object, first);
    if (!own?.columnName) return null;
    if (second === undefined) return { column: own.columnName };
    const via = state.objects.find((o) => o.name === own.definition.to && o.status === "active");
    const column = via ? field(via, second)?.columnName : undefined;
    if (!via || !column) return null;
    return { column, via: { column: own.columnName, table: via.tableName } };
  };
  const rules: { a: AgreeSide; b: AgreeSide }[] = [];
  for (const rule of declared) {
    const a = side(rule.a);
    const b = side(rule.b);
    if (!a || !b) return null;
    rules.push({ a, b });
  }
  return { table: object.tableName, rules, ...{ pg } };
}

/**
 * Whether a column holds data before a reconcile, for the agree check (ADR 0911): a column that
 * exists (`exists`, or `filled` when the plan fills its empty rows with the main location), or one
 * this plan adds (`main` when the plan fills it, `absent` otherwise).
 */
export function presence(current: SchemaState, fills: readonly LocationFill[]): Presence {
  const filled = (table: string, column: string) =>
    fills.some((f) => f.table === table && f.column === column);
  return (table, column) => {
    const exists = current.fields.some(
      (f) => f.tableName === table && f.columnName === column && f.status === "active",
    );
    if (exists) return filled(table, column) ? "filled" : "exists";
    return filled(table, column) ? "main" : "absent";
  };
}

/** Whether an agree rule's check must read the records: new, changed, or over filled columns. */
export function agreeChanged(
  was: AgreeTables | null,
  now: AgreeTables,
  present: Presence,
): boolean {
  if (JSON.stringify(was) !== JSON.stringify(now)) return true;
  const columns = now.rules.flatMap((r) =>
    [r.a, r.b].flatMap((side) =>
      side.via
        ? [
            [now.table, side.via.column],
            [side.via.table, side.column],
          ]
        : [[now.table, side.column]],
    ),
  ) as [string, string][];
  return columns.some(([table, column]) => present(table, column) !== "exists");
}

/**
 * What a reconcile of `ext` does to the agree rules (ADR 0911): drop the triggers of every object
 * that declared `agree` (by the names they had), and build them again for every active object
 * that declares it.
 */
export function agreePlan(current: SchemaState, next: SchemaState, ext: string, pg: boolean) {
  const drops: string[] = [];
  const creates: string[] = [];
  for (const object of current.objects.filter((o) => o.extensionId === ext)) {
    const t = agreeTables(current, object, pg);
    if (t) drops.push(...dropAgreeTriggers(t));
  }
  for (const object of next.objects) {
    if (object.extensionId !== ext || object.status !== "active") continue;
    const t = agreeTables(next, object, pg);
    if (t) creates.push(...createAgreeTriggers(t));
  }
  return { drops, creates };
}

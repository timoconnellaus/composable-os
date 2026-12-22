// The schema reconciler's (`../reconciler.ts`) part for `staffed` objects: the tables a
// declaration names and the plan that builds its triggers and claims.

import type { CompiledQuery } from "kysely";
import {
  createStaffedTriggers,
  dropClaims,
  dropStaffedTriggers,
  resyncClaims,
  type StaffedTables,
  syncTimes,
} from "../../staffing/sql.ts";
import type { ObjectState, SchemaState } from "../schema.ts";

/**
 * The tables and columns a staffed object's claim is derived from (staffing/sql.ts), from a schema
 * state, or null when the object declares no `staffed` or a field it names has no column.
 */
export function staffedTables(
  state: SchemaState,
  object: ObjectState,
  pg: boolean,
): StaffedTables | null {
  const declared = object.definition.staffed;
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
  const who = field(object, declared.who.field);
  const starts = field(object, declared.starts)?.columnName;
  const ends = field(object, declared.ends)?.columnName;
  const stateColumn = field(object, states.field)?.columnName;
  if (!who?.columnName || !starts || !ends || !stateColumn) return null;
  let account: StaffedTables["account"];
  if (declared.who.account) {
    const holder = state.objects.find((o) => o.name === who.definition.to && o.status === "active");
    const column = holder ? field(holder, declared.who.account)?.columnName : undefined;
    if (!holder || !column) return null;
    account = { table: holder.tableName, column };
  }
  const kindField = field(object, declared.kind);
  const kind = kindField?.columnName;
  // The minutes kept free around a shift (ADR 0760): number fields of its kind, this extension's.
  let margins: StaffedTables["margins"];
  if (declared.claimBefore || declared.claimAfter) {
    const target = state.objects.find(
      (o) => o.name === kindField?.definition.to && o.status === "active",
    );
    const minutes = (path: { field: string } | undefined) => {
      const local = path?.field.split(".")[1];
      return (target && local ? field(target, local)?.columnName : undefined) ?? undefined;
    };
    const before = minutes(declared.claimBefore);
    const after = minutes(declared.claimAfter);
    if (!kind || !target || (declared.claimBefore && !before) || (declared.claimAfter && !after)) {
      return null;
    }
    margins = { kind, table: target.tableName, before, after };
  }
  // The record whose time a shift is (ADR 0751): the same fields on its object, copied from it.
  let times: StaffedTables["times"];
  if (declared.timesFrom) {
    const linkField = field(object, declared.timesFrom);
    const parent = state.objects.find(
      (o) => o.name === linkField?.definition.to && o.status === "active",
    );
    const names = [declared.starts, declared.ends, declared.zone, declared.kind].filter(
      (n): n is string => typeof n === "string",
    );
    const columns = names.map((n) => {
      const mine = field(object, n)?.columnName;
      const theirs = parent ? field(parent, n)?.columnName : undefined;
      return mine && theirs ? ([mine, theirs] as const) : null;
    });
    if (!linkField?.columnName || !parent || columns.some((c) => c === null)) return null;
    times = {
      link: linkField.columnName,
      table: parent.tableName,
      columns: columns as (readonly [string, string])[],
    };
  }
  return {
    object: object.name,
    table: object.tableName,
    who: who.columnName,
    ...(account ? { account } : {}),
    starts,
    ends,
    state: stateColumn,
    live: [...declared.live],
    ...(kind ? { kind } : {}),
    ...(margins ? { margins } : {}),
    ...(declared.account === "required" && account ? { required: true } : {}),
    ...(times ? { times } : {}),
    ...{ pg },
  };
}

/** Whether every column `t` reads exists already (a field added in this plan has no records). */
export function staffedColumnsExist(current: SchemaState, t: StaffedTables): boolean {
  const has = (table: string, column: string) =>
    current.fields.some((f) => f.tableName === table && f.columnName === column);
  return (
    [t.who, t.starts, t.ends, t.state].every((c) => has(t.table, c)) &&
    (!t.account || has(t.account.table, t.account.column)) &&
    (!t.margins ||
      (has(t.table, t.margins.kind) &&
        [t.margins.before, t.margins.after].every((c) => !c || has(t.margins?.table ?? "", c)))) &&
    (!t.times ||
      (has(t.table, t.times.link) &&
        t.times.columns.every(([m, r]) => has(t.table, m) && has(t.times?.table ?? "", r))))
  );
}

/**
 * What a reconcile of `ext` does to the time claim (ADR 0621): drop the triggers of every object
 * that declared `staffed` (by the names they had), build them again for every active object that
 * declares it, derive its claims again, and drop the claims of objects that no longer do.
 */
export function staffedPlan(current: SchemaState, next: SchemaState, ext: string, pg: boolean) {
  const drops: string[] = [];
  const creates: string[] = [];
  const statements: CompiledQuery[] = [];
  const was = current.objects.filter((o) => o.extensionId === ext && o.definition.staffed);
  for (const object of was) {
    const t = staffedTables(current, object, pg);
    if (t) drops.push(...dropStaffedTriggers(t));
  }
  const now = new Set<string>();
  for (const object of next.objects) {
    if (object.extensionId !== ext || object.status !== "active") continue;
    const t = staffedTables(next, object, pg);
    if (!t) continue;
    now.add(object.name);
    creates.push(...createStaffedTriggers(t));
    // Times that follow (ADR 0751): copied onto shifts written before the declaration, first.
    statements.push(...syncTimes(t), ...resyncClaims(t));
  }
  for (const object of was) {
    if (!now.has(object.name)) statements.push(dropClaims(object.name));
  }
  return { drops, creates, statements };
}

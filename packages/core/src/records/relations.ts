// Merge re-points extension relations (stage 16, ADR 0247). Every relation field in
// core_extension_fields whose target is the merged object gets one UPDATE in the merge's batch:
// a single relation moves from the duplicate to the survivor, and a many-relation has the
// duplicate's id replaced by the survivor's (once). Found from the schema's own metadata, so it
// covers Deals, Leads and any AI-written extension alike.

import { catalogue, jsonColumn } from "@composable-os/db";
import { CompiledQuery } from "kysely";
import { fieldStorage, objectTableOf } from "../extensions/schema.ts";
import { listObjects } from "../fields/index.ts";
import type { HandlerContext } from "../operation.ts";

const IDENT = /^[a-z][a-z0-9_]*$/;
const q = (name: string) => {
  if (!IDENT.test(name)) throw new Error(`Unexpected identifier ${JSON.stringify(name)}`);
  return `"${name}"`;
};

/** Relation columns (live tables only) whose field targets `object`. */
export async function relationColumnsTo(
  ctx: Pick<HandlerContext, "db">,
  object: "person" | "organisation",
): Promise<{ table: string; column: string; many: boolean }[]> {
  const [fields, tables] = await Promise.all([
    ctx.db
      .selectFrom("core_extension_fields")
      .select(["table_name", "column_name", "definition"])
      .where("type", "=", "relation")
      .where("column_name", "is not", null)
      .execute(),
    catalogue(ctx.db, ["table"]),
  ]);
  const live = new Set(tables.filter((t) => t.name.startsWith("x_")).map((t) => t.name));
  const out: { table: string; column: string; many: boolean }[] = [];
  for (const field of fields) {
    if (!live.has(field.table_name) || !field.column_name) continue;
    let def: { to?: string; many?: boolean };
    try {
      def = jsonColumn(field.definition) as { to?: string; many?: boolean };
    } catch {
      continue;
    }
    if (def.to !== object) continue;
    out.push({ table: field.table_name, column: field.column_name, many: def.many === true });
  }
  return out;
}

/**
 * Two People merged can each hold a private record (ADR 2030) a uniqueness rule allows one of: a
 * weekly goal each. No staff can read either, so none could settle it before the merge: the
 * survivor's stays, and the duplicate's goes in the Trash. Queued before the records move.
 */
function queuePrivateDuplicates(ctx: HandlerContext, fromId: string, toId: string): void {
  for (const object of listObjects()) {
    const kept = object.customer?.private;
    const owner = object.customer?.field;
    const table = objectTableOf(object.name);
    if (kept === undefined || !owner || !table) continue;
    const column = (field: string) => {
      const name = fieldStorage(object.name, field)?.column;
      return name ? q(name) : null;
    };
    const person = column(owner);
    const by = typeof kept === "object" ? column(kept.field) : null;
    if (!person || (typeof kept === "object" && !by)) continue;
    for (const rule of object.unique ?? []) {
      if (!rule.fields.includes(owner)) continue;
      const others = rule.fields.filter((f) => f !== owner).map(column);
      const state = rule.states && object.states ? column(object.states.field) : null;
      const empty = rule.whenEmpty === undefined ? null : column(rule.whenEmpty);
      // A rule whose column is gone has no index (reconcile/indexes.ts).
      if (others.includes(null) || (rule.states && !state)) continue;
      if (rule.whenEmpty !== undefined && !empty) continue;
      const params: string[] = [];
      const bind = (value: string) => {
        params.push(value);
        return "?";
      };
      const counted = (alias: string) => [
        `${alias}.deleted_at IS NULL`,
        ...(state ? [`${alias}.${state} IN (${(rule.states ?? []).map(bind).join(", ")})`] : []),
        ...(empty ? [`${alias}.${empty} IS NULL`] : []),
      ];
      const set = `deleted_at = ${bind(ctx.now)}, deleted_by = ${bind(ctx.user.id)}`;
      const theirs = [
        `d.${person} = ${bind(fromId)}`,
        ...counted("d"),
        ...(typeof kept === "object" ? [`d.${by} IN (${kept.in.map(bind).join(", ")})`] : []),
      ];
      const survivors = [
        `s.${person} = ${bind(toId)}`,
        ...counted("s"),
        ...others.map((c) => `s.${c} = d.${c}`),
      ];
      ctx.write(
        CompiledQuery.raw(
          `UPDATE ${q(table)} AS d SET ${set} WHERE ${theirs.join(" AND ")}
             AND EXISTS (SELECT 1 FROM ${q(table)} AS s WHERE ${survivors.join(" AND ")})`,
          params,
        ),
      );
    }
  }
}

/** Queues one UPDATE per relation column pointing at `object`, moving `fromId` to `toId`. */
export async function queueRepointRelations(
  ctx: HandlerContext,
  object: "person" | "organisation",
  fromId: string,
  toId: string,
): Promise<void> {
  if (object === "person") queuePrivateDuplicates(ctx, fromId, toId);
  for (const { table, column, many } of await relationColumnsTo(ctx, object)) {
    const t = q(table);
    const c = q(column);
    if (!many) {
      ctx.write(CompiledQuery.raw(`UPDATE ${t} SET ${c} = ? WHERE ${c} = ?`, [toId, fromId]));
      continue;
    }
    // The many-relation's JSON array of ids (jsonb, as the reconciler makes it; a text column takes
    // the jsonb by assignment), the duplicate's id replaced by the survivor's once, in the array's order.
    ctx.write(
      CompiledQuery.raw(
        `UPDATE ${t} SET ${c} = (
             SELECT jsonb_agg(v ORDER BY k) FROM (
               SELECT CASE WHEN j.value = $1 THEN $2 ELSE j.value END AS v, min(j.k) AS k
               FROM jsonb_array_elements_text(CAST(${t}.${c} AS jsonb)) WITH ORDINALITY AS j(value, k)
               GROUP BY 1
             ) AS moved
           )
           WHERE CASE
             WHEN left(CAST(${c} AS text), 1) = '[' AND pg_input_is_valid(CAST(${c} AS text), 'jsonb')
             THEN jsonb_exists(CAST(${c} AS jsonb), $1)
             ELSE false
           END`,
        [fromId, toId],
      ),
    );
  }
}

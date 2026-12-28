// A rule judged in a state holds at commit only if the record is still in it. The `unmoved` guard
// (migration 0670) compares the number of moves the record has made with the number counted when
// the write was planned; but the state is read first and the moves counted after, so a move that
// commits between the two reads is judged as not made and counted as already made. This guard
// closes that gap: it reads the state itself, at commit.
import { type CompiledQuery, sql } from "kysely";
import { fieldStorage, objectTableOf } from "../extensions/schema.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import type { HandlerContext } from "../operation.ts";

/**
 * The statement that fails the write's batch at commit when the record is no longer in `state`
 * (the state its rule was judged in). Queued beside the rule's `unmoved` guard, which still
 * catches a record that left the state and came back. It inserts an `unmoved` guard that can
 * never hold (a history count is never -1), so the batch fails as migration 0670's guards do
 * (`moved_meanwhile`, a conflict: look again), as `stillPublishableGuard` does. Read from the
 * object's table, so a record in the Trash is judged too. None when the object has no states.
 */
export function stillInStateGuard(
  ctx: Pick<HandlerContext, "db">,
  object: ObjectDefinition,
  id: string,
  state: unknown,
): CompiledQuery | null {
  const table = objectTableOf(object.name);
  const column = object.states ? fieldStorage(object.name, object.states.field)?.column : undefined;
  if (!table || !column) return null;
  const still =
    typeof state === "string" && state
      ? sql`${sql.ref(column)} = ${state}`
      : sql`(${sql.ref(column)} IS NULL OR ${sql.ref(column)} = '')`;
  return sql`INSERT INTO core_write_guard (kind, object_type, record_id, expected) SELECT 'unmoved', CAST(${object.name} AS text), CAST(${id} AS text), -1 WHERE NOT EXISTS (SELECT 1 FROM ${sql.table(table)} WHERE id = ${id} AND ${still})`.compile(
    ctx.db,
  );
}

/**
 * The statement that fails the write's batch at commit when a moment the record holds is no longer
 * `value`, the one its rule was judged by (until when a locker is paid): the second of two writes
 * that both read it looks again. As above, a guard that can never hold.
 */
export function sameMomentGuard(
  ctx: Pick<HandlerContext, "db">,
  object: ObjectDefinition,
  id: string,
  field: string,
  value: string | null,
): CompiledQuery | null {
  const table = objectTableOf(object.name);
  const column = fieldStorage(object.name, field)?.column;
  if (!table || !column) return null;
  return sql`INSERT INTO core_write_guard (kind, object_type, record_id, expected) SELECT 'unmoved', CAST(${object.name} AS text), CAST(${id} AS text), -1 WHERE NOT EXISTS (SELECT 1 FROM ${sql.table(table)} WHERE id = ${id} AND CAST(${sql.ref(column)} AS timestamptz) IS NOT DISTINCT FROM CAST(${value} AS timestamptz))`.compile(
    ctx.db,
  );
}

/** Queues `stillInStateGuard` when there is one. */
export function queueStillInState(
  ctx: Pick<HandlerContext, "db" | "write">,
  object: ObjectDefinition,
  id: string,
  state: unknown,
): void {
  const guard = stillInStateGuard(ctx, object, id, state);
  if (guard) ctx.write(guard);
}

/**
 * Fails the batch at commit when the record has been written, or put in the Trash, since `updatedAt`
 * (`record.update { unchangedSince }`, ADR 0865 amended). It takes the row by writing its stamp
 * back as it was, and only where that is still the stamp: of two such writes made at once, the
 * second waits for the first, then finds the stamp it left. Nothing of the record is read.
 */
export function queueUnchangedSince(
  ctx: Pick<HandlerContext, "db" | "write">,
  object: ObjectDefinition,
  id: string,
  updatedAt: string,
): void {
  const table = objectTableOf(object.name);
  if (!table) return;
  ctx.write(
    sql`WITH same AS (UPDATE ${sql.table(table)} SET updated_at = updated_at WHERE id = ${id} AND updated_at = ${updatedAt} AND deleted_at IS NULL RETURNING id) INSERT INTO core_write_guard (kind, object_type, record_id, expected) SELECT 'unmoved', CAST(${object.name} AS text), CAST(${id} AS text), -1 WHERE NOT EXISTS (SELECT 1 FROM same)`.compile(
      ctx.db,
    ),
  );
}

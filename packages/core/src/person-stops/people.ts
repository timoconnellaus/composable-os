// A Person's holds and limit when they are merged or erased (stage 146, ADR 2060).
import { sql } from "kysely";
import type { HandlerContext } from "../operation.ts";
import { jsonList } from "../records/common.ts";

/**
 * Moves the merged Person's holds, and their emails, to the survivor: a live hold on either keeps
 * holding them. One limit is kept: the survivor's live one, else the merged Person's.
 */
export function queueMergePersonStops(
  ctx: HandlerContext,
  survivorId: string,
  mergedId: string,
): void {
  const live = sql`s.ended_at IS NULL AND (s.ends_at IS NULL OR s.ends_at > ${ctx.now})`;
  ctx.write(
    ctx.db
      .updateTable("core_person_stop")
      .set((eb) => ({ person_id: survivorId, rev: eb("rev", "+", 1) }))
      .where("person_id", "=", mergedId),
    ctx.db
      .updateTable("core_person_stop_mail")
      .set({ person_id: survivorId })
      .where("person_id", "=", mergedId),
    sql`INSERT INTO core_person_limit AS k
        (person_id, only_records, hours, ends_at, set_by, set_at, ended_at, ended_by, rev)
      SELECT ${survivorId}, m.only_records, m.hours, m.ends_at, m.set_by, m.set_at, m.ended_at,
        m.ended_by, m.rev
      FROM core_person_limit m WHERE m.person_id = ${mergedId}
        AND NOT EXISTS (SELECT 1 FROM core_person_limit s WHERE s.person_id = ${survivorId} AND ${live})
      ON CONFLICT (person_id) DO UPDATE SET only_records = excluded.only_records,
        hours = excluded.hours, ends_at = excluded.ends_at, set_by = excluded.set_by,
        set_at = excluded.set_at, ended_at = excluded.ended_at, ended_by = excluded.ended_by,
        rev = k.rev + excluded.rev`.compile(ctx.db),
    ctx.db.deleteFrom("core_person_limit").where("person_id", "=", mergedId),
  );
}

/** Deletes People's holds, limits and the emails about them. */
export function queueErasePersonStops(ctx: HandlerContext, personIds: readonly string[]): void {
  if (!personIds.length) return;
  const erased = jsonList(personIds);
  ctx.write(
    ctx.db.deleteFrom("core_person_stop_mail").where("person_id", "in", erased),
    ctx.db.deleteFrom("core_person_stop").where("person_id", "in", erased),
    ctx.db.deleteFrom("core_person_limit").where("person_id", "in", erased),
  );
}

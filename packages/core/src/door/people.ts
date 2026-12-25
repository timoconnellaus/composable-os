// A Person's visits and what happened at the door when they are merged or erased (stage 169).
import { sql } from "kysely";
import type { HandlerContext } from "../operation.ts";
import { jsonList } from "../records/common.ts";
import { VISIT_HOURS } from "./visits.ts";

export function queueMergeVisits(ctx: HandlerContext, survivorId: string, mergedId: string): void {
  // Both came in at once: they were one person, so it was one visit.
  const span = sql`CAST(${VISIT_HOURS} AS int) * interval '1 hour'`;
  ctx.write(
    sql`DELETE FROM core_visit v WHERE v.person_id = ${mergedId} AND EXISTS (
      SELECT 1 FROM core_visit s WHERE s.person_id = ${survivorId}
        AND s.at > v.at - ${span} AND s.at < v.at + ${span})`.compile(ctx.db),
    ctx.db
      .updateTable("core_visit")
      .set({ person_id: survivorId })
      .where("person_id", "=", mergedId),
    ctx.db
      .updateTable("core_door_event")
      .set({ person_id: survivorId })
      .where("person_id", "=", mergedId),
  );
}

export function queueEraseVisits(ctx: HandlerContext, personIds: readonly string[]): void {
  if (!personIds.length) return;
  const erased = jsonList(personIds);
  ctx.write(
    ctx.db.deleteFrom("core_visit").where("person_id", "in", erased),
    ctx.db.deleteFrom("core_door_event").where("person_id", "in", erased),
  );
}

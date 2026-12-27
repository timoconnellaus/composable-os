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
    ctx.db
      .updateTable("core_linked_door_event")
      .set({ person_id: survivorId })
      .where("person_id", "=", mergedId),
    // One person has one code: the survivor's own, when they have one.
    sql`UPDATE core_door_key SET stopped_at = ${ctx.now}, stopped_by = ${ctx.user.id},
        stopped_why = 'replaced', value_enc = NULL
      WHERE person_id = ${mergedId} AND kind = 'code' AND stopped_at IS NULL AND EXISTS (
        SELECT 1 FROM core_door_key s WHERE s.person_id = ${survivorId} AND s.kind = 'code'
          AND s.stopped_at IS NULL)`.compile(ctx.db),
    ctx.db
      .updateTable("core_door_key")
      .set({ person_id: survivorId })
      .where("person_id", "=", mergedId),
    sql`INSERT INTO core_linked_door_who (door_id, object_type, record_id)
      SELECT door_id, object_type, CAST(${survivorId} AS text) FROM core_linked_door_who
      WHERE object_type = 'person' AND record_id = ${mergedId}
      ON CONFLICT DO NOTHING`.compile(ctx.db),
    ctx.db
      .deleteFrom("core_linked_door_who")
      .where("object_type", "=", "person")
      .where("record_id", "=", mergedId),
    // Only where the doors know one of them.
    sql`INSERT INTO core_door_entry (person_id, due_at, first)
      SELECT CAST(${survivorId} AS text), CAST(${ctx.now} AS timestamptz), true
      WHERE EXISTS (SELECT 1 FROM core_door_key WHERE person_id = ${survivorId})
      ON CONFLICT (person_id) DO NOTHING`.compile(ctx.db),
    ctx.db
      .updateTable("core_door_entry")
      .set((eb) => ({ due_at: ctx.now, first: 1, rev: eb("rev", "+", 1) }))
      .where("person_id", "in", jsonList([survivorId, mergedId])),
  );
}

export function queueEraseVisits(ctx: HandlerContext, personIds: readonly string[]): void {
  if (!personIds.length) return;
  const erased = jsonList(personIds);
  ctx.write(
    ctx.db.deleteFrom("core_visit").where("person_id", "in", erased),
    ctx.db.deleteFrom("core_door_event").where("person_id", "in", erased),
    ctx.db.deleteFrom("core_linked_door_event").where("person_id", "in", erased),
    ctx.db.deleteFrom("core_door_key").where("person_id", "in", erased),
    ctx.db
      .deleteFrom("core_linked_door_who")
      .where("object_type", "=", "person")
      .where("record_id", "in", erased),
    // Their row stays until the doors have been told: the host's step then takes it away.
    ctx.db
      .updateTable("core_door_entry")
      .set((eb) => ({ due_at: ctx.now, first: 1, rev: eb("rev", "+", 1) }))
      .where("person_id", "in", erased),
  );
}

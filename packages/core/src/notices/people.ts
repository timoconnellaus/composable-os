// Notices of someone who is merged or erased (stage 188, ADR 2480).
import { sql } from "kysely";
import type { HandlerContext } from "../operation.ts";
import { jsonList } from "../records/common.ts";

/** What the merged Person was told, the survivor was told; one both were told is kept once. */
export function queueMergeNotices(ctx: HandlerContext, survivorId: string, mergedId: string): void {
  ctx.write(
    sql`DELETE FROM core_notice_person d WHERE d.person_id = ${mergedId} AND EXISTS (
        SELECT 1 FROM core_notice_person k WHERE k.person_id = ${survivorId}
          AND k.notice_id = d.notice_id
          AND coalesce(k.subscription_id, '') = coalesce(d.subscription_id, ''))`.compile(ctx.db),
    ctx.db
      .updateTable("core_notice_person")
      .set({ person_id: survivorId })
      .where("person_id", "=", mergedId),
    ctx.db
      .updateTable("core_notice_person")
      .set({ about_id: survivorId })
      .where("about_id", "=", mergedId),
    // One still to go to people picked by hand goes to the survivor.
    sql`UPDATE core_notice SET audience = jsonb_set(audience, '{people}', (
        SELECT jsonb_agg(DISTINCT CASE WHEN p = ${mergedId} THEN ${survivorId} ELSE p END)
        FROM jsonb_array_elements_text(audience -> 'people') p))
      WHERE audience ->> 'kind' = 'people' AND audience -> 'people' ? ${mergedId}`.compile(ctx.db),
  );
}

/** Deletes what erased People were told, with the emails; the notices themselves name nobody. */
export function queueEraseNotices(ctx: HandlerContext, personIds: readonly string[]): void {
  if (!personIds.length) return;
  ctx.write(
    ctx.db.deleteFrom("core_notice_person").where("person_id", "in", jsonList([...personIds])),
    // A notice to picked people keeps no id of theirs either.
    sql`UPDATE core_notice SET audience = jsonb_set(audience, '{people}', (
        SELECT coalesce(jsonb_agg(p), '[]'::jsonb) FROM jsonb_array_elements_text(audience -> 'people') p
        WHERE p NOT IN (SELECT value FROM jsonb_array_elements_text(${JSON.stringify(personIds)}::jsonb))))
      WHERE audience ->> 'kind' = 'people'`.compile(ctx.db),
  );
}

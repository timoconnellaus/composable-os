// What someone owes when they are merged or erased (stage 160, ADR 2202).
import type { HandlerContext } from "../operation.ts";
import { LEAVING_PROOF, PAUSE_PROOF } from "../photos/store.ts";
import { jsonList } from "../records/common.ts";

const TABLES = [
  "core_owing_mail",
  "core_pending_charge",
  "core_owed_payment",
  // Leaving, and the emails about it (stage 161).
  "core_subscription_leaving",
  "core_subscription_mail",
  // Asking staff for a pause: about the health of whoever it is for (stage 162).
  "core_subscription_pause_ask",
] as const;

/** Everything owed by the merged Person is owed by the survivor. */
export function queueMergeOwing(ctx: HandlerContext, survivorId: string, mergedId: string): void {
  for (const table of TABLES) {
    ctx.write(
      ctx.db.updateTable(table).set({ person_id: survivorId }).where("person_id", "=", mergedId),
    );
  }
}

/**
 * Deletes what is kept of erased People. A charge the provider was given goes with the
 * subscription, which erasing them ends; the orders already made keep their lines.
 */
export function queueEraseOwing(ctx: HandlerContext, personIds: readonly string[]): void {
  if (!personIds.length) return;
  // The photo that proves why goes with what it proves: a parent sent it for their child, so it is
  // not among the child's own files. Deleting its row queues the stored bytes (migration 2300).
  for (const [object, table] of [
    [LEAVING_PROOF, "core_subscription_leaving"],
    [PAUSE_PROOF, "core_subscription_pause_ask"],
  ] as const) {
    ctx.write(
      ctx.db
        .deleteFrom("core_member_file")
        .where("object_type", "=", object)
        .where("record_id", "in", (eb) =>
          eb.selectFrom(table).select("id").where("person_id", "in", jsonList(personIds)),
        ),
    );
  }
  for (const table of TABLES) {
    ctx.write(ctx.db.deleteFrom(table).where("person_id", "in", jsonList(personIds)));
  }
}

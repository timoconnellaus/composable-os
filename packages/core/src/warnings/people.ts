// Somebody's warnings when they are merged or erased (stage 180, ADR 2400).
import type { HandlerContext } from "../operation.ts";
import { jsonList } from "../records/common.ts";

const TABLES = ["core_warning", "core_warning_mail"] as const;

/** Both sets of warnings are the survivor's: each counts, and a "can't join again" on either holds. */
export function queueMergeWarnings(
  ctx: HandlerContext,
  survivorId: string,
  mergedId: string,
): void {
  for (const table of TABLES) {
    ctx.write(
      ctx.db.updateTable(table).set({ person_id: survivorId }).where("person_id", "=", mergedId),
    );
  }
}

/** Deletes erased People's warnings, with what was said, the bookings and the emails. */
export function queueEraseWarnings(ctx: HandlerContext, personIds: readonly string[]): void {
  if (!personIds.length) return;
  const erased = jsonList(personIds);
  ctx.write(
    ctx.db.deleteFrom("core_warning_mail").where("person_id", "in", erased),
    ctx.db.deleteFrom("core_warning").where("person_id", "in", erased),
  );
}

import type { HandlerContext } from "../operation.ts";
import { rowUserId } from "../users.ts";
import { NEW_WAIVER } from "./rules.ts";

/** The rule a new waiver starts with, queued with it. Every other kind starts with none. */
export function queueNewWaiverRule(ctx: HandlerContext, documentId: string): void {
  ctx.write(
    ctx.db.insertInto("core_agreement_rule").values({
      document_id: documentId,
      lasts_months: NEW_WAIVER.lastsMonths,
      asks: JSON.stringify(NEW_WAIVER.asks),
      updated_at: ctx.now,
      updated_by: rowUserId(ctx.user) ?? ctx.user.id,
    }),
  );
}

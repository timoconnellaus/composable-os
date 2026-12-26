// An approval that ending or pausing a plan waits for, where a business's policy asks for one (stage
// 180): read, so the same thing is never asked for twice, and withdrawn when it is not wanted.
import type { CoreDatabase } from "@composable-os/db";
import type { Kysely } from "kysely";
import type { HandlerContext } from "../operation.ts";
import { rejectOnFacets } from "../operations/approval.ts";

/** `gone`: expired, failed or never there, so it may be asked for again. */
export type ApprovalState = "waiting" | "given" | "turned_down" | "gone";

export const WAITS = "it's waiting for approval";
export const TURNED_DOWN = "it was turned down in Approvals";

export async function approvalState(
  db: Kysely<CoreDatabase>,
  id: string | null,
  now: string,
): Promise<ApprovalState> {
  if (!id) return "gone";
  const row = await db
    .selectFrom("core_pending_action")
    .select(["status", "expires_at"])
    .where("id", "=", id)
    .executeTakeFirst();
  if (row?.status === "applied") return "given";
  if (row?.status === "rejected") return "turned_down";
  return row?.status === "pending" && Date.parse(row.expires_at) > Date.parse(now)
    ? "waiting"
    : "gone";
}

/** Withdraws `id` if nobody has decided it, here and at the gatekeeper. */
export async function withdrawApproval(
  ctx: Pick<HandlerContext, "db" | "integrations" | "now" | "user">,
  id: string | null,
): Promise<void> {
  if (!id) return;
  const row = await ctx.db
    .updateTable("core_pending_action")
    .set({
      status: "rejected",
      status_reason: "Withdrawn: the suspension or the ending it was for has changed",
      decided_at: ctx.now,
      decided_by: ctx.user.id,
    })
    .where("id", "=", id)
    .where("status", "=", "pending")
    .returning(["connection_id", "facet_key", "gk_action"])
    .executeTakeFirst();
  if (row) await rejectOnFacets(ctx.integrations, [row]);
}

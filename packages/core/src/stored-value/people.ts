// Credit and gift cards when people are merged or erased (stage 155, ADR 2150). Merging keeps every
// ledger row and its entries: the survivor holds both rows, so the balances add up. Erasing takes
// what is left off the ledger and the name off the row; the entries stay, for the books.
import { type SqlBool, sql } from "kysely";
import type { HandlerContext } from "../operation.ts";
import { jsonList } from "../records/common.ts";
import { voidAll } from "./ledger.ts";

/** Everything the merged Person held is the survivor's; new credit goes on the survivor's own row. */
export function queueMergeCredit(ctx: HandlerContext, survivorId: string, mergedId: string): void {
  ctx.write(
    ctx.db
      .updateTable("core_stored_value")
      .set({
        person_id: survivorId,
        main: sql<number>`main AND NOT EXISTS (SELECT 1 FROM core_stored_value k
          WHERE k.person_id = ${survivorId} AND k.currency = core_stored_value.currency AND k.main)`,
        updated_at: ctx.now,
      })
      .where("person_id", "=", mergedId),
    ctx.db
      .updateTable("core_gift_card")
      .set({ buyer_person_id: survivorId, updated_at: ctx.now })
      .where("buyer_person_id", "=", mergedId),
  );
}

/**
 * Takes erased people off the ledger. What they had left is gone (`erased`), and what an open order
 * of theirs still held goes when the order gives it back (the sweep, stored-value/mail.ts). A gift
 * card they bought still works for whoever has it, with their name and message off it; one sent to
 * their address loses the address, and is not sent if it was still waiting.
 */
export async function queueEraseCredit(
  ctx: HandlerContext,
  personIds: readonly string[],
  addresses: readonly string[],
): Promise<void> {
  const ids = jsonList(personIds);
  const theirs = await ctx.db
    .selectFrom("core_stored_value")
    .select("id")
    .where("person_id", "in", ids)
    .execute();
  const rows = theirs.map((r) => r.id);
  await voidAll(ctx, rows, "erased");
  if (rows.length) {
    ctx.write(
      ctx.db
        .updateTable("core_stored_value_entry")
        .set({ why: null })
        .where("stored_value_id", "in", jsonList(rows))
        .where("why", "is not", null),
      ctx.db
        .updateTable("core_stored_value")
        .set({ person_id: null, updated_at: ctx.now })
        .where("id", "in", jsonList(rows)),
    );
  }
  ctx.write(
    ctx.db
      .updateTable("core_gift_card")
      .set({ buyer_person_id: null, from_name: null, message: null, updated_at: ctx.now })
      .where("buyer_person_id", "in", ids),
  );
  if (!addresses.length) return;
  const lower = jsonList(addresses.map((a) => a.toLowerCase()));
  ctx.write(
    // A guest's: their order carries their address and no Person.
    ctx.db
      .updateTable("core_gift_card")
      .set({ from_name: null, message: null, updated_at: ctx.now })
      .where(
        sql<SqlBool>`order_id IN (SELECT id FROM core_order
          WHERE person_id IS NULL AND lower(email) IN ${lower})`,
      ),
    ctx.db
      .updateTable("core_gift_card")
      .set({
        to_name: null,
        to_email: null,
        message: null,
        mail: sql<"cancelled">`CASE WHEN mail IN ('queued', 'sending', 'waiting') THEN 'cancelled' ELSE mail END`,
        updated_at: ctx.now,
      })
      .where(sql<SqlBool>`lower(to_email) IN ${lower}`),
  );
}

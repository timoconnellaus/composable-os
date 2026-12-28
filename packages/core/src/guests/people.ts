// A guest's visits when a Person is merged or erased (stage 181).
import { sql } from "kysely";
import type { HandlerContext } from "../operation.ts";
import { jsonList } from "../records/common.ts";

export function queueMergeGuests(ctx: HandlerContext, survivorId: string, mergedId: string): void {
  const { db } = ctx;
  ctx.write(
    // A link was passed on by a member, so it proves nothing of who the two of them are together.
    db
      .updateTable("core_guest_visit")
      .set({ link_ended: true, token_hash: null, token_until: null, updated_at: ctx.now })
      .where("person_id", "=", survivorId)
      .where("settled_at", "is", null),
    db
      .updateTable("core_guest_visit")
      .set({
        person_id: survivorId,
        link_ended: true,
        token_hash: null,
        token_until: null,
        updated_at: ctx.now,
      })
      .where("person_id", "=", mergedId),
    db
      .updateTable("core_guest_visit")
      .set({ member_id: survivorId, updated_at: ctx.now })
      .where("member_id", "=", mergedId),
  );
}

/** Their own visits go, with every email about them; one they brought somebody to names nobody. */
export function queueEraseGuests(
  ctx: HandlerContext,
  personIds: readonly string[],
  addresses: readonly string[],
): void {
  if (!personIds.length) return;
  const erased = jsonList(personIds);
  const theirs = jsonList(addresses.map((address) => address.trim().toLowerCase()));
  const { db } = ctx;
  ctx.write(
    db
      .deleteFrom("core_guest_mail")
      .where((eb) =>
        eb.or([
          eb(sql<string>`lower(to_address)`, "in", theirs),
          eb(
            "visit_id",
            "in",
            eb.selectFrom("core_guest_visit").select("id").where("person_id", "in", erased),
          ),
        ]),
      ),
    db.deleteFrom("core_guest_visit").where("person_id", "in", erased),
    db
      .updateTable("core_guest_visit")
      .set({ member_id: null, reason: null, updated_at: ctx.now })
      .where("member_id", "in", erased),
  );
}

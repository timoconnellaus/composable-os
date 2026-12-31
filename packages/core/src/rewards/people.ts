// Rewards when a Person is merged or erased (stage 189).
import { sql } from "kysely";
import type { HandlerContext } from "../operation.ts";
import { jsonList } from "../records/common.ts";

export function queueMergeRewards(ctx: HandlerContext, survivorId: string, mergedId: string): void {
  const { db } = ctx;
  const from = <
    T extends "core_friend_link" | "core_reward" | "core_free_visit" | "core_reward_mail",
  >(
    table: T,
  ) =>
    db
      .updateTable(table as "core_reward")
      .set({ person_id: survivorId })
      .where("person_id", "=", mergedId);
  ctx.write(
    from("core_friend_link"),
    from("core_reward"),
    from("core_free_visit"),
    from("core_reward_mail"),
    // The same milestone on both was reached once.
    sql`DELETE FROM core_milestone m WHERE m.person_id = ${mergedId} AND EXISTS (
      SELECT 1 FROM core_milestone s WHERE s.person_id = ${survivorId} AND s.unit = m.unit
        AND s.reached = m.reached)`.compile(db),
    db
      .updateTable("core_milestone")
      .set({ person_id: survivorId })
      .where("person_id", "=", mergedId),
    // One friend's joining counts once: the survivor's stands, and one still waiting is dropped.
    sql`UPDATE core_referral r SET person_id = NULL, check_at = NULL,
        state = CASE WHEN r.state = 'joined' THEN 'second' ELSE r.state END,
        settled_at = coalesce(r.settled_at, CAST(${ctx.now} AS timestamptz))
      WHERE r.person_id = ${mergedId} AND r.state IN ('joined', 'given') AND EXISTS (
        SELECT 1 FROM core_referral s WHERE s.person_id = ${survivorId}
          AND s.state IN ('joined', 'given'))`.compile(db),
    db
      .updateTable("core_referral")
      .set({ person_id: survivorId })
      .where("person_id", "=", mergedId),
    sql`UPDATE core_free_visit f SET turn = f.turn || ':' || f.id WHERE f.member_id = ${mergedId}
      AND EXISTS (SELECT 1 FROM core_free_visit s WHERE s.member_id = ${survivorId}
        AND s.turn = f.turn)`.compile(db),
    db
      .updateTable("core_free_visit")
      .set({ member_id: survivorId })
      .where("member_id", "=", mergedId),
    db
      .updateTable("core_referral")
      .set({ member_id: survivorId })
      .where("member_id", "=", mergedId),
    // Somebody who referred themselves.
    db
      .updateTable("core_referral")
      .set({ state: "not_new", check_at: null, settled_at: ctx.now })
      .where("member_id", "=", survivorId)
      .where("person_id", "=", survivorId)
      .where("state", "in", ["invited", "joined"]),
  );
}

/** What they were given goes with them; a friend they brought keeps theirs, and names nobody. */
export function queueEraseRewards(
  ctx: HandlerContext,
  personIds: readonly string[],
  addresses: readonly string[],
): void {
  if (!personIds.length) return;
  const { db } = ctx;
  const erased = jsonList(personIds);
  const theirs = jsonList(addresses.map((address) => address.trim().toLowerCase()));
  ctx.write(
    db
      .deleteFrom("core_reward_mail")
      .where((eb) =>
        eb.or([
          eb("person_id", "in", erased),
          eb(sql<string>`lower(to_address)`, "in", theirs),
          eb(
            "about_id",
            "in",
            eb.selectFrom("core_referral").select("id").where("person_id", "in", erased),
          ),
        ]),
      ),
    db.deleteFrom("core_reward").where("person_id", "in", erased),
    db.deleteFrom("core_milestone").where("person_id", "in", erased),
    db.deleteFrom("core_friend_link").where("person_id", "in", erased),
    db
      .updateTable("core_referral")
      .set({
        first_name: "Someone",
        email: null,
        email_key: null,
        mobile_key: null,
        person_id: null,
        // Nobody is left to join, or to stay.
        state: sql`CASE WHEN state IN ('invited', 'joined') THEN 'left' ELSE state END`,
        check_at: null,
        settled_at: sql`coalesce(settled_at, CAST(${ctx.now} AS timestamptz))`,
        updated_at: ctx.now,
      })
      .where((eb) =>
        eb.or([eb("person_id", "in", erased), eb(sql<string>`lower(email)`, "in", theirs)]),
      ),
    db.updateTable("core_referral").set({ member_id: null }).where("member_id", "in", erased),
    db
      .updateTable("core_free_visit")
      .set({ first_name: null, person_id: null, codes: "[]" })
      .where("person_id", "in", erased),
    db.updateTable("core_free_visit").set({ member_id: null }).where("member_id", "in", erased),
  );
}

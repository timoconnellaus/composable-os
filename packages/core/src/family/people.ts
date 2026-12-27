// What a family holds when a Person is merged or erased (stage 163, ADR 2230).
import { sql } from "kysely";
import type { HandlerContext } from "../operation.ts";
import { jsonList } from "../records/common.ts";

/**
 * Moves the merged Person's requests, signings, birthdays and emails to the survivor. A child keeps
 * one signature and one waiting link: the survivor's, else the merged Person's.
 */
export function queueMergeFamily(ctx: HandlerContext, survivorId: string, mergedId: string): void {
  const { db } = ctx;
  ctx.write(
    db
      .updateTable("core_family_request")
      .set({ guardian_id: survivorId })
      .where("guardian_id", "=", mergedId),
    db
      .updateTable("core_family_request")
      .set({ person_id: survivorId })
      .where("person_id", "=", mergedId),
    db
      .updateTable("core_guardian_signing")
      .set({ guardian_id: survivorId })
      .where("guardian_id", "=", mergedId),
    sql`UPDATE core_guardian_signing m SET state = 'cancelled', signed_at = NULL, token_hash = NULL
      WHERE m.person_id = ${mergedId} AND m.state IN ('waiting', 'signed') AND EXISTS (
        SELECT 1 FROM core_guardian_signing s
        WHERE s.person_id = ${survivorId} AND s.state = m.state)`.compile(db),
    db
      .updateTable("core_guardian_signing")
      .set({ person_id: survivorId })
      .where("person_id", "=", mergedId),
    db
      .updateTable("core_age_step")
      .set({ person_id: survivorId })
      .where("person_id", "=", mergedId),
    // A guest with no address has the link their buyer was given. Now that they are one with somebody
    // else, that link would open what the other one owes: it ends, and no more are made (ADR 2433).
    db
      .updateTable("core_order_person")
      .set({ link_ended: true, token_hash: null, token_until: null })
      .where("person_id", "in", [survivorId, mergedId])
      .where("kind", "=", "guest")
      .where("email", "is", null),
    db
      .updateTable("core_order_person")
      .set({ person_id: survivorId })
      .where("person_id", "=", mergedId),
    db
      .updateTable("core_order_person")
      .set({ booked_by: survivorId })
      .where("booked_by", "=", mergedId),
    db
      .updateTable("core_family_mail")
      .set({ child_id: survivorId })
      .where("child_id", "=", mergedId),
    db
      .updateTable("core_family_mail")
      .set({ person_id: survivorId })
      .where("person_id", "=", mergedId),
  );
}

/**
 * Deletes what is about these People. A parent's name on another child's signature goes with the
 * parent; the signature itself stays, since the child still joined on it. Who signed from a link is
 * known by their address alone (`addresses`): their name and address go the same way, a link still
 * waiting ends, and so does every email to them. A paid order stays the payer's, and stops naming
 * the child it was for.
 */
export function queueEraseFamily(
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
      .deleteFrom("core_family_mail")
      .where((eb) =>
        eb.or([
          eb("child_id", "in", erased),
          eb("person_id", "in", erased),
          eb(sql<string>`lower(to_address)`, "in", theirs),
        ]),
      ),
    db
      .deleteFrom("core_family_request")
      .where((eb) => eb.or([eb("guardian_id", "in", erased), eb("person_id", "in", erased)])),
    db.deleteFrom("core_age_step").where("person_id", "in", erased),
    db.deleteFrom("core_guardian_signing").where("person_id", "in", erased),
    db
      .updateTable("core_guardian_signing")
      .set({ signer_name: "Erased", signer_email: null, guardian_id: null })
      .where("guardian_id", "in", erased),
    sql`UPDATE core_guardian_signing SET signer_name = 'Erased', signer_email = NULL,
        state = CASE WHEN state = 'waiting' THEN 'cancelled' ELSE state END, token_hash = NULL
      WHERE lower(signer_email) IN ${theirs}`.compile(db),
    // A place on somebody's order stays counted, and stops saying whose it was (ADR 2433).
    db
      .updateTable("core_order_person")
      .set({ person_id: null, name: null, email: null, token_hash: null, token_until: null })
      .where((eb) =>
        eb.or([eb("person_id", "in", erased), eb(sql<string>`lower(email)`, "in", theirs)]),
      ),
    sql`UPDATE core_order_person SET booked_by = 'erased:' || order_id
      WHERE booked_by IN ${erased}
        OR (booked_by LIKE 'email:%' AND lower(substr(booked_by, 7)) IN ${theirs})`.compile(db),
    db.updateTable("core_order").set({ for_person_id: null }).where("for_person_id", "in", erased),
  );
}

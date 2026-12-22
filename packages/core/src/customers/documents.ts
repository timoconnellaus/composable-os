// Which notes a signed-in customer may read (stage 56 step 5, ADR 1730): shared by a person, or
// sent from this customer account; live; about exactly one Person, who is the caller or a live
// dependant of theirs (ADR 0540), out of the Trash. Checked on every read: nothing is cached, so
// unsharing, the Trash and an ended family link take effect on the next call.
import { type RawBuilder, sql } from "kysely";
import type { CustomerPrincipal } from "../principals.ts";
import { dependantsSql } from "../visibility/guardians.ts";

/**
 * The notes `me` may read now, as a predicate over a `core_activity` row aliased `alias`: the one
 * place the rule is written, for `me.documents.*` and the `document_new` attention kind.
 */
export function sharedNotesWhere(me: CustomerPrincipal, alias = "a"): RawBuilder<unknown> {
  const id = sql.ref(`${alias}.id`);
  return sql`${sql.ref(`${alias}.type`)} = 'note'
    AND ${sql.ref(`${alias}.deleted_at`)} IS NULL
    AND ${sql.ref(`${alias}.private_to`)} IS NULL
    AND (${sql.ref(`${alias}.shared_at`)} IS NOT NULL OR ${sql.ref(`${alias}.from_customer`)} = ${me.customerId})
    AND (SELECT count(*) FROM core_activity_links one
         WHERE one.activity_id = ${id} AND one.object_type = 'person') = 1
    AND EXISTS (SELECT 1 FROM core_activity_links whose
         JOIN core_person wp ON wp.id = whose.record_id AND wp.deleted_at IS NULL
         WHERE whose.activity_id = ${id} AND whose.object_type = 'person'
           AND (whose.record_id = ${me.personId} OR whose.record_id IN (${dependantsSql(me.personId)})))`;
}

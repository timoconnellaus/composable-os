// The customer's note scope (stage 56 step 5, ADR 1730): which notes a signed-in customer reads.
// Beside the staff's note scope (`notes.ts`), in the seam, so the rule is written once and no
// operation reads a note for a customer any other way.
//
// A customer reads a note only when all of this holds now:
//
//   - a person shared it (`shared_at`), or this customer account sent it (`from_customer`);
//   - it is a live note: not in the Trash, not a private synced activity;
//   - it is about exactly one Person, and that Person is the caller's own or a live dependant's
//     (the family link, ADR 0540), out of the Trash.
//
// Its level changes none of that: sharing is a person's act on one note. Nothing is cached, so
// unsharing, the Trash and an ended family link take effect on the next call. No staff name is
// read here.
import type { CoreDatabase } from "@composable-os/db";
import { type Kysely, type RawBuilder, sql } from "kysely";
import type { CustomerPrincipal } from "../principals.ts";
import { dependantsSql } from "./guardians.ts";

/** A note as a customer reads it. */
export interface SharedNoteRow {
  id: string;
  subject: string | null;
  body: string | null;
  sections: unknown;
  kind_name: string | null;
  person_id: string;
  person_name: string | null;
  shared_at: string | Date | null;
  created_at: string | Date;
  /** This customer account sent it. */
  mine: boolean;
  /** This customer account has opened it since it was shared. */
  seen: boolean;
}

/** The rule above, as a predicate over a `core_activity` row aliased `a`. */
function sharedNotesWhere(me: CustomerPrincipal): RawBuilder<unknown> {
  return sql`a.type = 'note'
    AND a.deleted_at IS NULL
    AND a.private_to IS NULL
    AND (a.shared_at IS NOT NULL OR a.from_customer = ${me.customerId})
    AND (SELECT count(*) FROM core_activity_links one
         WHERE one.activity_id = a.id AND one.object_type = 'person') = 1
    AND EXISTS (SELECT 1 FROM core_activity_links whose
         JOIN core_person wp ON wp.id = whose.record_id AND wp.deleted_at IS NULL
         WHERE whose.activity_id = a.id AND whose.object_type = 'person'
           AND (whose.record_id = ${me.personId}
                OR whose.record_id IN (${dependantsSql(me.personId)})))`;
}

const seenBy = (me: CustomerPrincipal) =>
  sql`EXISTS (SELECT 1 FROM core_note_share_seen s
              WHERE s.activity_id = a.id AND s.customer_id = ${me.customerId})`;

/**
 * The notes `me` may read now, newest first: shared with them or a live dependant, or sent from
 * their account. `only` narrows to one id (no row: not theirs to read). One statement.
 */
export async function sharedNotes(
  db: Kysely<CoreDatabase>,
  me: CustomerPrincipal,
  { only, limit }: { only?: string; limit: number },
): Promise<SharedNoteRow[]> {
  const { rows } = await sql<SharedNoteRow>`SELECT a.id, a.subject, a.body, a.sections,
      k.name AS kind_name, l.record_id AS person_id, p.display_name AS person_name,
      a.shared_at, a.created_at,
      (a.from_customer IS NOT NULL AND a.from_customer = ${me.customerId}) AS mine,
      ${seenBy(me)} AS seen
    FROM core_activity a
    JOIN core_activity_links l ON l.activity_id = a.id AND l.object_type = 'person'
    JOIN core_person p ON p.id = l.record_id
    LEFT JOIN core_note_kind k ON k.id = a.kind_id
    WHERE ${sharedNotesWhere(me)}
      ${only ? sql`AND a.id = ${only}` : sql``}
    ORDER BY coalesce(a.shared_at, a.created_at) DESC, a.id
    LIMIT ${limit}`.execute(db);
  return rows;
}

/**
 * The notes shared with `me` or a live dependant that this account has not opened: their ids,
 * whose they are and when they were shared, nothing of what they say. One statement.
 */
export async function unseenSharedNotes(
  db: Kysely<CoreDatabase>,
  me: CustomerPrincipal,
  limit: number,
): Promise<{ id: string; person_id: string; shared_at: string | Date }[]> {
  const { rows } = await sql<{
    id: string;
    person_id: string;
    shared_at: string | Date;
  }>`SELECT a.id, l.record_id AS person_id, a.shared_at
    FROM core_activity a
    JOIN core_activity_links l ON l.activity_id = a.id AND l.object_type = 'person'
    WHERE a.shared_at IS NOT NULL AND ${sharedNotesWhere(me)} AND NOT ${seenBy(me)}
    ORDER BY a.shared_at DESC, a.id LIMIT ${limit}`.execute(db);
  return rows;
}

/**
 * Remembers that `me`'s account opened a shared note: only while it is still shared with them,
 * by the same rule, in the same statement. It only stops the note being listed as new.
 */
export async function markSharedNoteSeen(
  db: Kysely<CoreDatabase>,
  me: CustomerPrincipal,
  id: string,
  now: string,
): Promise<void> {
  await sql`INSERT INTO core_note_share_seen (activity_id, customer_id, seen_at)
    SELECT a.id, ${me.customerId}, ${now} FROM core_activity a
    WHERE a.id = ${id} AND a.shared_at IS NOT NULL AND ${sharedNotesWhere(me)}
    ON CONFLICT DO NOTHING`.execute(db);
}

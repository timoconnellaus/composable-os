// A guest and a change to what they are brought to (stage 188, ADR 2480). The host writes to them by
// email, to the address given for the visit, and never by text or alert: they have no account and
// asked for neither (ADR 2412). With no address, or for a child, who brings them hears instead.
import type { CoreDatabase } from "@composable-os/db";
import type { Kysely } from "kysely";
import { whereTo } from "./known.ts";

type Db = Kysely<CoreDatabase>;

export interface ComingGuest {
  visitId: string;
  personId: string;
  /** Who brings them; null once erased. */
  memberId: string | null;
  email: string | null;
}

/** The guests still to come to one record (a class). */
export async function guestsComing(
  db: Db,
  to: { object: string; id: string },
): Promise<ComingGuest[]> {
  const visits = await db
    .selectFrom("core_guest_visit")
    .select(["id", "person_id", "member_id", "email", "link_ended"])
    .where("object_type", "=", to.object)
    .where("record_id", "=", to.id)
    .where("state", "=", "coming")
    .orderBy("id")
    .execute();
  return Promise.all(
    visits.map(async (visit) => ({
      visitId: visit.id,
      personId: visit.person_id,
      memberId: visit.member_id,
      email: (await whereTo(db, visit)).email,
    })),
  );
}

/** Where a guest is written to about their visit now; null when it is off, or gives no address. */
export async function visitAddress(db: Db, visitId: string): Promise<string | null> {
  const visit = await db
    .selectFrom("core_guest_visit")
    .select(["person_id", "email", "link_ended"])
    .where("id", "=", visitId)
    .where("state", "!=", "cancelled")
    .executeTakeFirst();
  return visit ? (await whereTo(db, visit)).email : null;
}

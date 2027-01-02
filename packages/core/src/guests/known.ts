// Whose a guest's link is (stage 181, ADR 2412). One a member passes on proves nothing of who opens
// it, so it only ever opens a record that holds nothing but guest visits. Once the record is somebody
// the business knows by more (a plan put on at the desk, a payment, an account, a signature), what is
// typed on such a link could sign its holder in as them: it ends, and the desk takes their details.
import type { CoreDatabase } from "@composable-os/db";
import { type Kysely, sql } from "kysely";
import { objectTableOf } from "../extensions/schema.ts";
import { listObjects } from "../fields/index.ts";
import type { GuestVisit } from "./rule.ts";

type Db = Kysely<CoreDatabase>;

/** The host's own tables that say more of somebody than that they were brought. */
const MORE = [
  ["core_customer", "person_id"],
  ["core_allowance", "person_id"],
  ["core_subscription", "holder_person_id"],
  ["core_subscription", "payer_person_id"],
  ["core_order", "person_id"],
  ["core_order", "for_person_id"],
  ["core_order_person", "person_id"],
  ["core_owed_payment", "person_id"],
  ["core_stored_value", "person_id"],
  ["core_person_link", "guardian_id"],
  ["core_person_link", "dependant_id"],
  ["core_agreement_acceptance", "person_id"],
  ["core_health_check", "person_id"],
  ["core_person_stop", "person_id"],
  ["core_person_proof", "person_id"],
  ["core_warning", "person_id"],
  ["core_emergency_contact", "person_id"],
  ["core_photo_consent", "person_id"],
  ["core_person_limit", "person_id"],
  ["core_pending_charge", "person_id"],
  ["core_gift_card", "buyer_person_id"],
  ["core_family_request", "guardian_id"],
  ["core_family_request", "person_id"],
  ["core_door_key", "person_id"],
  ["core_care_detail", "person_id"],
  ["core_member_file", "person_id"],
  ["core_affiliation", "person_id"],
  ["core_friend_link", "person_id"],
  ["core_reward", "person_id"],
  ["core_milestone", "person_id"],
  ["core_person_emails", "person_id"],
] as const;

/** Whether a record holds nothing but the visits members brought them to. */
export async function onlyAGuest(db: Db, personId: string): Promise<boolean> {
  const more = MORE.map(
    ([table, column]) =>
      sql`EXISTS (SELECT 1 FROM ${sql.table(table)} t WHERE t.${sql.ref(column)} = ${personId})`,
  );
  // A pack's records that name them: a plan, something lent, a challenge, a booking not a guest's.
  for (const object of listObjects()) {
    const table = objectTableOf(object.name);
    if (!table || !object.extension) continue;
    const { guests } = object;
    const mark =
      guests?.place === "own" ? object.fields.find((f) => f.name === guests.mark)?.column : null;
    for (const field of object.fields) {
      if (field.options?.to !== "person" || !field.column) continue;
      const visit = mark && field.name === object.personRules?.person;
      more.push(sql`EXISTS (SELECT 1 FROM ${sql.table(table)} t
        WHERE t.${sql.ref(field.column)} = ${personId}
          ${visit ? sql`AND t.${sql.ref(mark)} IS NULL` : sql``})`);
    }
  }
  const { rows } = await sql<{
    more: boolean;
  }>`SELECT (${sql.join(more, sql` OR `)}) AS more`.execute(db);
  return rows[0]?.more === false;
}

/** The address on a guest's own record, when none was typed for the visit. */
async function ownAddress(db: Db, personId: string): Promise<string | null> {
  const row = await db
    .selectFrom("core_person_emails")
    .select("email")
    .where("person_id", "=", personId)
    .orderBy("is_primary", "desc")
    .orderBy("position")
    .orderBy("id")
    .limit(1)
    .executeTakeFirst();
  return row?.email ?? null;
}

/**
 * Where a visit's link goes: to the address typed for it, or the one on their record since; else to
 * the member to pass on, unless it `ended`, and then to nobody.
 */
export async function whereTo(
  db: Db,
  visit: Pick<GuestVisit, "person_id" | "email" | "link_ended">,
): Promise<{ email: string | null; ended: boolean }> {
  if (visit.email) return { email: visit.email, ended: Boolean(visit.link_ended) };
  if (visit.link_ended) return { email: null, ended: true };
  const email = await ownAddress(db, visit.person_id);
  if (email) return { email, ended: false };
  return { email: null, ended: !(await onlyAGuest(db, visit.person_id)) };
}

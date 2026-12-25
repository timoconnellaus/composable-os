// Who may read a health form's answers without being staff (ADR 0643 as amended 2026-12-24): only
// whoever gave them. Staff read them with agreements:health, through their own operations.
//
// - A person who answered for themselves reads their own.
// - What a parent or guardian answered for a child is that guardian's alone, while the child is
//   linked to them: another guardian, and the child, see only that the questions were answered.
// - A paper form's answers for a minor: a parent or guardian linked to them now (the host cannot
//   tell which one signed), never the child, nor once they are grown up or the link has ended: a
//   form someone else signed, or from while a guardian was linked, stays closed to them, also once
//   the mark is cleared or the guardian erased (`core_agreement_minor_form`). An adult's own paper
//   form is theirs.
//
// Every customer path that could hold an answer asks here (`me.agreements.get`, the signed PDF).
import type { CoreDatabase } from "@composable-os/db";
import { type Kysely, type RawBuilder, sql } from "kysely";
import { GUARDIAN_LINK, isLiveDependant } from "../visibility/guardians.ts";
import { isMinor, personFacts, wasChildOn } from "./due.ts";

/** Whether the signed-in customer `me` may read the answers given with `acceptance`. */
export async function mayReadAnswers(
  db: Kysely<CoreDatabase>,
  acceptance: {
    id: string;
    by: "self" | "guardian" | "guest" | "paper";
    person_id: string | null;
    agent_person_id: string | null;
    /** A paper form's: the date on it, and who signed when it was not the person. */
    signed_on: string | null;
    signed_by: string | null;
  },
  me: string | null,
): Promise<boolean> {
  const person = acceptance.person_id;
  if (!me || !person) return false;
  switch (acceptance.by) {
    case "guardian":
      return acceptance.agent_person_id === me && (await isLiveDependant(db, me, person));
    case "paper":
      if (person !== me) return isLiveDependant(db, me, person);
      if (acceptance.signed_by || !acceptance.signed_on) return false;
      if (isMinor(await personFacts(db, person))) return false;
      if (await wasChildOn(db, person, acceptance.signed_on)) return false;
      if (await minorForm(db, acceptance.id)) return false;
      return !(await hadGuardian(db, person, acceptance.signed_on));
    default:
      return person === me;
  }
}

async function minorForm(db: Kysely<CoreDatabase>, acceptanceId: string) {
  const row = await db
    .selectFrom("core_agreement_minor_form")
    .select("acceptance_id")
    .where("acceptance_id", "=", acceptanceId)
    .executeTakeFirst();
  return row !== undefined;
}

/** Keeps that these paper forms were for a minor: `which` is a condition on the acceptance, `a`. */
export const keepMinorForms = (db: Kysely<CoreDatabase>, which: RawBuilder<unknown>) =>
  sql`INSERT INTO core_agreement_minor_form (acceptance_id)
    SELECT a.id FROM core_agreement_acceptance a WHERE a.by = 'paper' AND ${which}
    ON CONFLICT DO NOTHING`.compile(db);

/** A guardian was linked to the acceptance's person on the day it was signed, or since. */
export const linkedForForm = (guardians: RawBuilder<unknown>) =>
  sql`EXISTS (SELECT 1 FROM core_person_link l
    WHERE l.dependant_id = a.person_id AND l.kind = ${GUARDIAN_LINK} AND l.guardian_id IN ${guardians}
      AND (l.ended_at IS NULL OR l.ended_at >= a.signed_on - interval '1 day'))`;

/**
 * Whether a guardian was linked to them on the day a form was signed, or since. A day's slack: the
 * form has the business's date and a link's end is a moment.
 */
async function hadGuardian(db: Kysely<CoreDatabase>, personId: string, signedOn: string) {
  const { rows } = await sql`SELECT 1 FROM core_person_link
    WHERE dependant_id = ${personId} AND kind = ${GUARDIAN_LINK}
      AND (ended_at IS NULL OR ended_at >= ${signedOn}::date - interval '1 day')
    LIMIT 1`.execute(db);
  return rows.length > 0;
}

// Offers by text (stage 103 step 6, ADR 1370): a person's yes or no to free trials and offers by
// text, which is the register's `news_and_offers` choice on the text channel. This reads the
// answer in force with where it came from, for the screens that show it, and writes the one that
// comes from accepted terms.
//
// A yes from terms is weaker than one the person gave to the question: it is written only while
// the business's setting says terms count, never over a no (a No thanks, a stop), and it counts
// only while that setting is on (`offersYesCounts`), so switching the setting off withdraws it.
import type { CoreDatabase } from "@composable-os/db";
import type { Kysely } from "kysely";
import { hasLiveGuardian } from "../visibility/guardians.ts";
import {
  appendChoice,
  type ChoiceHow,
  type ContactChoice,
  choiceKey,
  choicesInForce,
} from "./register.ts";

type Db = Kysely<CoreDatabase>;

export interface OffersAnswer {
  personId: string;
  /** Null: nobody has asked. It counts as no. */
  answer: "yes" | "no" | null;
  how: ChoiceHow | null;
  at: string | null;
  byId: string | null;
  /** For a form's answer: which form (`formReason`). */
  reason: string | null;
  /** The words the person was shown when they said yes. */
  wording: string | null;
}

/** Where an answer came from, as a screen says it. `staff` is followed by who. */
export const OFFERS_HOW_WORDS: Readonly<Record<ChoiceHow, string>> = {
  member: "Their account",
  staff_on_request: "Asked by staff",
  staff_from_paper: "A paper form",
  form: "A form",
  checkout: "At checkout",
  stop_link: "A stop link",
  stop_reply: "Replied STOP",
  start_reply: "Replied START",
  import: "Imported",
  merge: "A merged record",
  terms: "Accepted terms",
};

/** Which form an answer came from, kept as the choice's reason and said by `offersFrom`. */
export function formReason(title: string | null, unconfirmed: boolean): string {
  const name = title?.trim().slice(0, 200);
  return `${name ? `“${name}” form` : OFFERS_HOW_WORDS.form}${unconfirmed ? ", not signed in" : ""}`;
}

/** Where each person's answer in force came from, in words. One statement, for staff's names. */
export async function offersFrom(
  db: Db,
  answers: readonly Pick<OffersAnswer, "personId" | "how" | "byId" | "reason">[],
): Promise<Map<string, string>> {
  const asked = answers.filter((a) => a.how === "staff_on_request" && a.byId);
  const staff = asked.length
    ? await db
        .selectFrom("core_user")
        .select(["id", "name"])
        .where("id", "in", [...new Set(asked.map((a) => a.byId as string))])
        .execute()
    : [];
  const names = new Map(staff.map((u) => [u.id, u.name]));
  const out = new Map<string, string>();
  for (const a of answers) {
    if (!a.how) continue;
    const by = a.how === "staff_on_request" && a.byId ? names.get(a.byId) : null;
    out.set(
      a.personId,
      by ? `Asked by ${by}` : a.how === "form" && a.reason ? a.reason : OFFERS_HOW_WORDS[a.how],
    );
  }
  return out;
}

const KEY = choiceKey("text", "news_and_offers");

/** Each person's answer in force, in the order asked. One statement per 90 people. */
export async function offersAnswers(db: Db, personIds: readonly string[]): Promise<OffersAnswer[]> {
  const inForce = await choicesInForce(db, personIds);
  return [...new Set(personIds)].map((personId) => {
    const choice = inForce.get(personId)?.get(KEY);
    return {
      personId,
      answer: choice ? (choice.value === "yes" ? "yes" : "no") : null,
      how: choice?.how ?? null,
      at: choice?.at ?? null,
      byId: choice?.byId ?? null,
      reason: choice?.reason ?? null,
      wording: choice?.wording ?? null,
    };
  });
}

/**
 * Whether the yes in force lets an offer go: a yes from accepted terms counts only while the
 * business's setting says so. Asked after the register has allowed the text.
 */
export function offersYesCounts(
  choice: Pick<ContactChoice, "value" | "how"> | undefined,
  termsCount: boolean,
): boolean {
  if (choice?.value !== "yes") return false;
  return choice.how !== "terms" || termsCount;
}

/** The choice in force for one person's offers by text, or undefined. */
export async function offersChoice(db: Db, personId: string): Promise<ContactChoice | undefined> {
  return (await choicesInForce(db, [personId])).get(personId)?.get(KEY);
}

/**
 * A yes from accepted terms, for host code where terms are accepted (a free trial booking, a
 * sign-up): the statement for the caller's batch, or null when nothing is written. Nothing is
 * written when the setting is off or has no line, when the person has answered already (a yes
 * stands; a no or a stop always beats the terms) or is a child.
 */
export async function recordFromTerms(
  db: Db,
  terms: { personId: string; at: string; termsCount: boolean; line: string },
) {
  const line = terms.line.trim();
  if (!terms.termsCount || !line || line.length > 1000) return null;
  if (await offersChoice(db, terms.personId)) return null;
  if (await hasLiveGuardian(db, terms.personId)) return null;
  return appendChoice(db, {
    personId: terms.personId,
    channel: "text",
    scope: "news_and_offers",
    value: "yes",
    how: "terms",
    at: terms.at,
    wording: line,
  });
}

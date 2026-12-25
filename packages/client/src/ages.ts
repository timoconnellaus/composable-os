// The host's refusal about someone's age (stage 144, ADR 2041), as every screen that books, buys
// or joins reads it: they are outside the ages, or no date of birth is held and the person is
// asked for it, once, there and then. Who is let in is the host's; this only reads its answer.
export { type AgeRange, ageRange, ageWords } from "@composable-os/sdk/age-words";

import { hostDetails } from "./errors.ts";

export interface AgeRefusal {
  /** `ages`: too young or too old. `birth_date_needed`: no date of birth is held. */
  rule: "ages" | "birth_date_needed";
  /** The host's sentence: "Leo is 9. Full Gym is for 18 and over." */
  message: string;
  /** Who it is about; null for a visitor, who signs in first. */
  personId: string | null;
  name: string | null;
  /** They are the one asking. */
  self: boolean;
  /** What it is: the class, the plan. */
  title: string;
  /** Its ages: "Ages 6 to 12". */
  words: string;
  /** A visitor signs in first: a date of birth is kept with their account. */
  signIn: boolean;
}

const said = (value: unknown): string | null => (typeof value === "string" ? value : null);
const object = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === "object" ? (value as Record<string, unknown>) : null;

/**
 * Reads an error from a call that books, buys or subscribes, or a pack tool's own answer
 * (`{ result: "refused", reason, message, ages }`): the refusal about an age, or null when it is
 * something else.
 */
export function ageRefusal(from: unknown): AgeRefusal | null {
  const answer = object(from);
  const inside = object(answer?.ages);
  const details = inside ?? hostDetails(from);
  const rule = inside ? answer?.reason : details?.rule;
  if (!details || (rule !== "ages" && rule !== "birth_date_needed")) return null;
  return {
    rule,
    message: said(answer?.message) ?? "",
    personId: said(details.personId),
    name: said(details.name),
    self: details.self === true,
    title: said(details.title) ?? "",
    words: said(details.words) ?? "",
    signIn: details.signIn === true,
  };
}

/** Whether the person can be asked for the date of birth here, and carry on. */
export function asksBirthDate(
  refusal: AgeRefusal | null,
): refusal is AgeRefusal & { personId: string } {
  return refusal?.rule === "birth_date_needed" && refusal.personId !== null;
}

/** What a date of birth is asked with: "Barbell Basics is for 16 and over. You're asked once." */
export function whyBirthDate(refusal: Pick<AgeRefusal, "title" | "words">): string {
  const words = refusal.words && refusal.words.charAt(0).toLowerCase() + refusal.words.slice(1);
  const asked = "We only ask once.";
  return refusal.title && words ? `${refusal.title} is for ${words}. ${asked}` : asked;
}

/** What to say when a date of birth was not taken: the host's sentence, or that it did not go. */
export function birthDateErrorWords(error: unknown): string {
  const given = object(error);
  if (given?.code === "invalid_input" || given?.code === "forbidden") {
    return said(given.message) ?? "Check the date.";
  }
  return "We could not save that just now. Check your connection and try again.";
}

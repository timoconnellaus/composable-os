// Why a holder could not pay for a spender (ADR 0493), in words. Browser-safe: the host's refusal
// messages and the admin's display of a stored reason (a booking's "Why passed over", a field with
// `format: "reason"`, U14) say the same thing.

/** Why a holder could not pay for a spender. */
export type AllowanceRefusalReason =
  | "no_uses_left"
  | "spent_meanwhile"
  | "not_theirs"
  | "not_live"
  | "not_yet_valid"
  | "ended"
  | "paused"
  | "no_holder"
  | "not_covered"
  | "not_started"
  | "past_days"
  | "too_early"
  | "not_at_location";

export const ALLOWANCE_REASON_WORDS: Record<AllowanceRefusalReason, string> = {
  no_uses_left: "No uses left in this period",
  spent_meanwhile: "Another booking took the last use at the same moment. Try again",
  not_theirs: "That pass or membership is not this person's",
  not_live: "That pass or membership cannot be used now (paused, ended or void)",
  not_yet_valid: "That pass or membership is not valid yet at this time",
  ended: "That pass or membership has ended by this time",
  paused: "That membership is paused then",
  no_holder: "Nothing this person holds can pay for this",
  not_covered: "That pass or membership does not cover this",
  not_started: "That pass's days have not started yet",
  past_days: "This is after the last day of that pass, counted from its first day",
  too_early: "That make-up can only be used closer to the time",
  not_at_location: "Not in your plan",
};

/** A stored reason code in words: an allowance refusal's, else the code as a sentence. */
export function reasonWords(code: string): string {
  const known = (ALLOWANCE_REASON_WORDS as Record<string, string | undefined>)[code];
  if (known) return known;
  const words = code.replace(/[_-]+/g, " ").trim();
  return words ? `${words.charAt(0).toUpperCase()}${words.slice(1)}` : code;
}

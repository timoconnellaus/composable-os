// "Book anyway" (stage 144, ADR 2041): a person on the staff lets one person past a rule that
// refused them. One shape for every such rule: `anyway` names the rules staff were shown, a tool
// tries without it, and asks again with those that refused; a rule they were not shown refuses; the record keeps which were passed and the reason. The
// host takes it from nobody but a person (packages/core/src/records/anyway.ts).
import { z } from "zod";
import type { FieldSpec } from "./contract.ts";
import { OpsCallError } from "./runtime.ts";

export const ANYWAY_REASON_MAX = 300;

/** The two rules about one person (stage 146): letting someone past either needs a reason. */
export const PERSON_RULES = ["person_on_hold", "person_limited"] as const;

/** The rules staff may let someone past, and what a record says of each. */
export const ANYWAY_RULES = [
  { value: "ages", label: "Outside the ages" },
  { value: "birth_date_needed", label: "No date of birth" },
  { value: "adult_needed", label: "No adult with them" },
  { value: "adult_full", label: "More children than one adult brings" },
  { value: "adult_place", label: "The adult has no place" },
  { value: "tick_needed", label: "Not ticked" },
  { value: "needs", label: "Without what it needs" },
  { value: "person_on_hold", label: "On hold" },
  { value: "person_limited", label: "Outside what they can book" },
  { value: "who_can", label: "Not who it is for" },
  { value: "not_open", label: "Booking had not opened" },
  { value: "closed", label: "Booking had closed" },
  { value: "overlap", label: "Another class at the same time" },
  { value: "in_row", label: "Two classes in a row" },
  { value: "most_in_day", label: "The most in a day" },
  { value: "most_at_once", label: "The most at once" },
  { value: "people_limit", label: "The most on one booking" },
] as const;

const RULE_CODES = ANYWAY_RULES.map((rule) => rule.value);

/** The input a tool or operation takes for it. */
export const anywaySchema = z
  .object({
    rules: z
      .array(z.enum(RULE_CODES))
      .min(1)
      .max(RULE_CODES.length)
      .describe("The rules you were shown: each refusal's code. Any other rule still refuses"),
    reason: z.string().trim().max(ANYWAY_REASON_MAX).optional().describe("Why, in your words"),
  })
  .strict()
  .describe(
    "Go ahead although a rule says no (their age, no date of birth, no adult with a child, without " +
      "what it needs first, on hold, outside what they can book, not who it is for, before booking " +
      "opens or after it closes, or past a limit on how much one person books or how many one " +
      "booking has: " +
      "on hold and outside what they can book need a reason). Only a person on the staff, after " +
      "being shown the rule; kept with the reason.",
  );
export type Anyway = z.infer<typeof anywaySchema>;

/**
 * The two fields of a record someone may be let past a rule on, spread into its `fields`: which
 * rules, and the reason given. Read-only: the pack's own staff tool writes them, and the host takes
 * them only from a call a person made.
 */
export function anywayFields() {
  return {
    anywayRules: {
      type: "multiSelect",
      label: "Let past",
      description: "What staff let them past when they were booked.",
      options: ANYWAY_RULES.map((rule) => ({ ...rule })) as { value: string; label: string }[],
      readOnly: true,
    },
    anywayReason: {
      type: "text",
      label: "Why they were let past",
      description: "The reason given, if any.",
      readOnly: true,
    },
  } as const satisfies Record<string, FieldSpec>;
}

/** The rule of a host refusal, from an operation call's error; null for any other error. */
export function refusedRule(error: unknown): string | null {
  if (!(error instanceof OpsCallError)) return null;
  const details = error.details as { rule?: unknown } | null | undefined;
  return typeof details?.rule === "string" ? details.rule : null;
}

/**
 * Makes something, and where a rule that `anyway` names refuses it, makes it again with that rule let
 * past. A rule staff were not shown refuses as ever, so they see it before they pass it, and what
 * the record keeps is what was in the way, never a blanket yes.
 * `make` takes the values to add to the record's own.
 */
export async function throughAnyway<T>(
  anyway: Anyway | undefined,
  make: (values: { anywayRules?: string[]; anywayReason?: string }) => Promise<T>,
): Promise<T> {
  const passed: string[] = [];
  for (;;) {
    try {
      return await make(
        passed.length
          ? { anywayRules: passed, ...(anyway?.reason ? { anywayReason: anyway.reason } : {}) }
          : {},
      );
    } catch (error) {
      const rule = refusedRule(error);
      const shown = rule !== null && anyway?.rules.some((one) => one === rule) === true;
      if (!shown || passed.includes(rule)) throw error;
      passed.push(rule);
    }
  }
}

/**
 * The rules about pausing (stage 162, ADR 2221) staff may go past, each by its refusal's code. Kept
 * on the pause, not on a record, so they are no option of `anywayFields`.
 */
export const PAUSE_ANYWAY = [
  "no_pause",
  "pause_special",
  "pause_owes",
  "pause_first",
  "pause_notice",
  "pause_day",
  "pause_length",
  "pause_times",
  "pause_limit",
] as const;
export const pauseAnywaySchema = z
  .object({
    rules: z
      .array(z.enum(PAUSE_ANYWAY))
      .min(1)
      .max(PAUSE_ANYWAY.length)
      .describe("The rules you were shown: each refusal's code. Any other rule still refuses"),
    reason: z.string().trim().min(1).max(ANYWAY_REASON_MAX).describe("Why, in your words"),
  })
  .strict()
  .describe(
    "Pause although the plan's rules say no: too long, too often, too soon, without enough notice, " +
      "or while money is owed. Only a person on the staff, after being shown the rule; kept with the " +
      "reason.",
  );
export type PauseAnyway = z.infer<typeof pauseAnywaySchema>;

// The host's refusal about someone's age (stage 144, ADR 2041), as a pack's tool answers it.
import { z } from "zod";
import { AGE_RULES, type AgeRule } from "./ages.ts";
import { OpsCallError } from "./runtime.ts";

/** What a tool answers beside an age refusal: who it is about and the ages, for a screen to act on. */
export const agesRefusal = z
  .object({
    personId: z.string().nullable().describe("Who; null for a visitor with no account"),
    name: z.string().nullable(),
    self: z.boolean().describe("They are the one asking"),
    title: z.string().describe("What it is: the class type, plan or pass"),
    words: z.string().describe('Its ages: "Ages 6 to 12", "16 and over"'),
    signIn: z.boolean().describe("A visitor must sign in, to be asked their date of birth"),
  })
  .describe("For ages and birth_date_needed: who it is about, and the ages");
export type AgesRefusal = z.infer<typeof agesRefusal>;

/** A host refusal about someone's age, as a tool may answer it; null for any other error. */
export function agesRefusalOf(
  error: unknown,
): { reason: AgeRule; message: string; ages: AgesRefusal } | null {
  if (!(error instanceof OpsCallError)) return null;
  const details = (error.details ?? {}) as Record<string, unknown>;
  const reason = AGE_RULES.find((rule) => rule === details.rule);
  if (!reason) return null;
  const said = (value: unknown) => (typeof value === "string" ? value : null);
  return {
    reason,
    message: error.message,
    ages: {
      personId: said(details.personId),
      name: said(details.name),
      self: details.self === true,
      title: said(details.title) ?? "",
      words: said(details.words) ?? "",
      signIn: details.signIn === true,
    },
  };
}

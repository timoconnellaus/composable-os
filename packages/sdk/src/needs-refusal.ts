// The host's refusal of someone who does not have what is needed first (stage 157, ADR 2170), as a
// pack's tool answers it.
import { z } from "zod";
import { NEEDS_RULE } from "./needs.ts";
import { OpsCallError } from "./runtime.ts";

/** Where somebody gets what they are missing. */
export const needsFrom = z.object({
  object: z.string().describe("bookings.classtype, bookings.service"),
  id: z.string(),
  title: z.string(),
});
export type NeedsFrom = z.infer<typeof needsFrom>;

/** What a tool answers beside a needs refusal: who it is about and what would open it. */
export const needsRefusal = z
  .object({
    personId: z.string().nullable().describe("Who; null for a visitor with no account"),
    name: z.string().nullable(),
    self: z.boolean().describe("They are the one asking"),
    title: z.string().describe("What it is: the class type, plan or pass"),
    words: z.string().describe('What it needs: "Needs Reformer Intro"'),
    signIn: z.boolean().describe("A visitor must sign in first"),
    from: z.array(needsFrom).describe("Where they get what they are missing. Empty: they ask"),
  })
  .describe("For needs: who it is about, what is needed and where they get it");
export type NeedsRefusal = z.infer<typeof needsRefusal>;

/** A host refusal for what somebody does not have, as a tool may answer it; null for any other. */
export function needsRefusalOf(
  error: unknown,
): { reason: typeof NEEDS_RULE; message: string; needs: NeedsRefusal } | null {
  if (!(error instanceof OpsCallError)) return null;
  const details = (error.details ?? {}) as Record<string, unknown>;
  if (details.rule !== NEEDS_RULE) return null;
  const said = (value: unknown) => (typeof value === "string" ? value : null);
  const from = z.array(needsFrom).safeParse(details.from);
  return {
    reason: NEEDS_RULE,
    message: error.message,
    needs: {
      personId: said(details.personId),
      name: said(details.name),
      self: details.self === true,
      title: said(details.title) ?? "",
      words: said(details.words) ?? "",
      signIn: details.signIn === true,
      from: from.success ? from.data : [],
    },
  };
}

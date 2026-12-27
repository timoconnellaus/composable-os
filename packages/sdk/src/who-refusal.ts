// The host's refusal of someone something is not for (stage 170, ADR 2300), as a pack's tool
// answers it.
import { z } from "zod";
import { OpsCallError } from "./runtime.ts";
import { WHO_NEEDS, WHO_RULE } from "./who-words.ts";

/** What a tool answers beside a "who can have it" refusal, for a screen to act on. */
export const whoRefusal = z
  .object({
    personId: z.string().nullable().describe("Who; null for a visitor with no account"),
    name: z.string().nullable(),
    self: z.boolean().describe("They are the one asking"),
    title: z.string().describe("What it is: the offer, plan, price or pass"),
    words: z.string().describe('Who it is for, after "for": "new people"'),
    needs: z
      .enum(WHO_NEEDS)
      .nullable()
      .describe(
        "What would open it: sign in, add a photo of a card, wait for us to check it, or give a " +
          "postcode; null: it is for other people",
      ),
    proofs: z.array(z.object({ id: z.string(), name: z.string() })).describe("The proof it takes"),
  })
  .describe("For who_can: who it is about, and who it is for");
export type WhoRefusal = z.infer<typeof whoRefusal>;

/** A host refusal about who may have something, as a tool may answer it; null for any other error. */
export function whoRefusalOf(
  error: unknown,
): { reason: typeof WHO_RULE; message: string; who: WhoRefusal } | null {
  if (!(error instanceof OpsCallError)) return null;
  const details = (error.details ?? {}) as Record<string, unknown>;
  if (details.rule !== WHO_RULE) return null;
  const parsed = whoRefusal.safeParse(details);
  return parsed.success ? { reason: WHO_RULE, message: error.message, who: parsed.data } : null;
}

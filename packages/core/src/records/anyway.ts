// "Book anyway" (stage 144, ADR 2041): a person on the staff lets one person past a rule that would
// refuse them. One shape for every such rule: the call carries `anyway`, with a reason when they
// give one; it is a person's act, never an AI's or an automation's; and what was let past is kept
// where the thing itself is kept (a booking's own fields), and in the audit log with the call.
import { z } from "zod";
import { ForbiddenError } from "../errors.ts";
import type { HandlerContext } from "../operation.ts";

export const ANYWAY_REASON_MAX = 300;

export const anywaySchema = z
  .object({
    reason: z.string().trim().max(ANYWAY_REASON_MAX).optional().describe("Why, in your words"),
  })
  .strict()
  .describe(
    "Go ahead although a rule says no (their age, no date of birth). Only a person on the staff, " +
      "after being shown the refusal; kept with the reason.",
  );
export type Anyway = z.infer<typeof anywaySchema>;

/** The rules `anyway` lets past here: `rules` for a person on the staff, none when it is not given. */
export function letPast<R extends string>(
  ctx: Pick<HandlerContext, "principal" | "actor">,
  anyway: Anyway | undefined,
  rules: readonly R[],
): readonly R[] {
  if (!anyway) return [];
  if (ctx.principal.kind !== "staff" || ctx.actor !== "human") {
    throw new ForbiddenError("Only a person on the staff may go ahead anyway", {
      rule: "anyway_person",
    });
  }
  return rules;
}

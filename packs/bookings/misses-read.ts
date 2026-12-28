// What a late cancel or a no-show came to, as staff read it (stage 164). The host sets it.
import { z } from "@composable-os/sdk";

const text = (value: unknown): string | null =>
  typeof value === "string" && value !== "" ? value : null;
const num = (value: unknown): number | null =>
  value === null || value === undefined || value === "" ? null : Number(value);

export const missOut = z
  .object({
    kind: z.enum(["late", "no_show"]),
    at: z.string().describe("When it was cancelled late, or marked as a no-show"),
    outcome: z
      .enum(["due", "used", "fee", "free", "none", "let_off"])
      .describe(
        "due: settled when the class starts (a no-show, half an hour after it ends). used: the " +
          "class is used. fee: `fee` was charged too. free: one of the year's free ones. none: it " +
          "doesn't count (`why`). let_off: staff let them off",
      ),
    fee: z
      .number()
      .nullable()
      .describe("In the business's currency: charged, or, while due, what it is to cost"),
    credit: z.number().nullable().describe("Came back as credit, of one paid for on its own"),
    why: z.enum(["waitlist", "taken", "changed", "rebooked"]).nullable(),
    reason: z.string().nullable().describe("Why staff let them off"),
  })
  .nullable()
  .describe("Only of a late cancel or a no-show");
export type Miss = NonNullable<z.infer<typeof missOut>>;

const OUTCOMES = new Set(["used", "fee", "free", "none", "let_off"]);
const NO_SHOW = new Set(["no_show", "no_show_excused", "no_show_given"]);

export function missOf(values: Record<string, unknown>): Miss | null {
  const at = text(values.missedAt);
  if (!at) return null;
  const outcome = text(values.missOutcome);
  return {
    kind: NO_SHOW.has(text(values.state) ?? "") ? "no_show" : "late",
    at,
    outcome: (outcome && OUTCOMES.has(outcome) ? outcome : "due") as Miss["outcome"],
    fee: num(values.missFee),
    credit: num(values.missCredit),
    why: text(values.missWhy) as Miss["why"],
    reason: text(values.letOffReason),
  };
}

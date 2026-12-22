// How a job is priced, for a screen (stage 104 step 2): the words for each way and the order of a
// list of jobs. A screen does no sum: what a job comes to is x.jobs.jobPrice's answer, and what a
// call-out charges is the host's to say. Shared by the web and the phone.
import { PRICING_LABELS, type Pricing } from "../pricing.ts";

export { PRICING, PRICING_LABELS, pricingOf, urgentFirst } from "../pricing.ts";

/**
 * What a job's row says about its price before any money is on it: "Call-out, then by the hour",
 * "Fixed price", "Quote to write". Empty where the job has no way to price set.
 */
export function pricingWords(pricing: Pricing | null): string {
  if (!pricing) return "";
  return pricing === "quote" ? "Quote to write" : PRICING_LABELS[pricing];
}

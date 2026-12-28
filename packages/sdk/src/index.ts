// @composable-os/sdk: the extension contract (ADR 0005, ADR 0023). See README.md.
//
//   import { defineExtension, defineTool, z } from "@composable-os/sdk";
//   export default defineExtension({ id: "example", version: "1.0.0", contractVersion: 1, ... });
export { z } from "zod";
export * from "./acknowledge.ts";
export * from "./adult-refusal.ts";
export * from "./age-words.ts";
export * from "./ages.ts";
export * from "./ages-refusal.ts";
export * from "./agreements.ts";
export * from "./allowance.ts";
export * from "./anyway.ts";
export * from "./archetypes/index.ts";
export * from "./automation.ts";
export * from "./automation-check.ts";
export * from "./billable.ts";
export * from "./bring.ts";
export * from "./bring-words.ts";
export * from "./business-day.ts";
export * from "./buying.ts";
export * from "./by-hand.ts";
export * from "./by-location.ts";
export * from "./calendar-entry.ts";
export * from "./cancel-rule.ts";
export * from "./capacity.ts";
export * from "./certificate.ts";
export * from "./checklists.ts";
export * from "./circle.ts";
export * from "./contract.ts";
export * from "./discount.ts";
// Calendar dates in a zone, for extension code that stamps "today" on a record: a business's day
// is its own zone's, never UTC's; a moment in words, for a sentence a tool answers with; and a price
// in words, once or again and again, for code that titles or tells one (stages 151 and 157). (Screens take every
// display helper from `/display`.)
export {
  addDays,
  currencyDigits,
  dateIn,
  everyWords,
  formatClock,
  formatDay,
  formatMajor,
  formatMinuteOfDay,
  formatRate,
  momentAt,
  type PaidEvery,
  priceWords,
  todayIn,
} from "./display.ts";
export * from "./document.ts";
export * from "./document-rules.ts";
export * from "./field-types.ts";
export * from "./file-fields.ts";
export * from "./free-first.ts";
export * from "./gives.ts";
export * from "./guests.ts";
export * from "./held-order.ts";
export * from "./intake.ts";
export * from "./journey-signals.ts";
export * from "./keeps-hours.ts";
export * from "./layouts.ts";
export * from "./lends.ts";
export * from "./limits.ts";
export * from "./located.ts";
export * from "./make-ups.ts";
export * from "./manifest.ts";
export * from "./measures.ts";
export * from "./media.ts";
export * from "./message-blanks.ts";
export * from "./messages.ts";
export * from "./mine.ts";
export * from "./needs.ts";
export * from "./needs-refusal.ts";
export * from "./needs-words.ts";
export * from "./occupies.ts";
export * from "./on-sale.ts";
export * from "./parties.ts";
export * from "./parts.ts";
export * from "./permissions.ts";
export * from "./person-rules.ts";
export * from "./private-records.ts";
export * from "./pull-out.ts";
export * from "./questions.ts";
export * from "./quoted.ts";
export * from "./recurring.ts";
export * from "./renamed.ts";
export * from "./repeats.ts";
export * from "./restricted-fields.ts";
export * from "./result-words.ts";
export * from "./rich-text.ts";
export * from "./rich-text-fixture.ts";
export * from "./routine-mail.ts";
export {
  type AutomationRunValue,
  AutomationStepError,
  buildAutomationContext,
  buildContext,
  OpsCallError,
  type OpsReply,
  type RawHostModules,
  type RunRequest,
  type RunResponse,
  runAutomation,
  runExtension,
  type Together,
} from "./runtime.ts";
export * from "./screen-version.ts";
export * from "./screens.ts";
export * from "./sellable.ts";
export * from "./slug.ts";
export * from "./staffed.ts";
export * from "./states.ts";
export * from "./stock.ts";
export * from "./tally.ts";
export * from "./team.ts";
export * from "./tier.ts";
export * from "./unique.ts";
export * from "./who-can.ts";
export * from "./who-refusal.ts";
export * from "./who-words.ts";
export * from "./worked-on.ts";

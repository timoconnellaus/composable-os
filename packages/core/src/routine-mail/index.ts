// Routine mail (ADR 0590): a shipped pack's declared emails, sent by the host without a person's
// approval. This is the host's half: what may be sent, to whom, saying what, and whether it is
// routine or held for a person. The runner's `codemode:routine-mail` calls `prepareRoutineMail`
// from an automation run; each row it writes is then sent by the integration host's `callAsHost`
// with purpose `routine-mail`, which reads the row (never the caller's words) and marks the queue
// so the gate and the email gatekeeper can tell (`submitOutbound`, email-send's `routine.ts`).
//
// Where each rule is enforced:
// - only a shipped, active extension's declared kind, from an automation of that extension: here
//   (`prepareRoutineMail`) from `core_extensions` and `core_automation_runs`, never from what the
//   code says; and the contract check refuses `routineMail` in a runtime extension (install.ts);
// - the recipient: here, from the record's declared customer Person, their live guardians, or a
//   paid order's own address; the caller names a record, never an address;
// - the words: the declaration's, with slots the host fills from the record and checks
//   (`unroutineText`); a pack passes only declared choices, a moment, a count or a flag;
// - links: only a declared link slot, only to the business's own site (the setting below);
// - held for a person: a value not routine, a slot left empty, the daily cap per recipient, a run
//   started by hand or replayed, a change an AI made that no person approved;
// - the switch per kind: here (`off` rows send nothing and queue nothing).
//
// Routine messages (ADR 0670, stage 30): a kind may also go by text and push, on the channels a
// human admin switched on for it. Each recipient gets a row per channel: the email as before, then
// a push and a text when the kind declares their words, held for exactly the same reasons (what
// its own words show), and kept `no_channel` when the Person cannot be reached that way (reach.ts).
// Quiet hours hold a text or push (never an email) until they end (quiet.ts, ADR 0676). A kind the
// host declares itself is asked for by host code (`prepareHostRoutineMail`), not an automation.
//
// Where the code is: the settings and the site (settings.ts), the declared kinds (kinds.ts), the
// record a send is about and its slots (records.ts), who it goes to (recipients.ts), a personal
// form link (links.ts), the one-tap stop (stop.ts), what a caller asks for and whether it is
// routine (prepare.ts), the rows a send writes (rows.ts), and the integration host's side of a
// row: claimed, settled, released, purged (send.ts). This file is what the rest of core imports.

export { type RoutineKind, routineKinds } from "./kinds.ts";
export { type FormLinkPlan, linkFormNow, PERSONAL_LINK_PLACEHOLDER } from "./links.ts";
export {
  type PreparedRoutineMail,
  type PrepareHostRoutineMailInput,
  type PrepareRoutineMailInput,
  prepareHostRoutineMail,
  prepareRoutineMail,
} from "./prepare.ts";
export { routineOrderRecipient } from "./recipients.ts";
export {
  claimRoutineMail,
  phoneMessagesDue,
  purgeRoutineMail,
  type RoutineMailRow,
  releaseWaitingRoutineMessages,
  settleRoutineMail,
  stopHeldRoutineMessage,
} from "./send.ts";
export {
  bookingLinkOf,
  bookingPageOf,
  loadRoutineMailSettings,
  ROUTINE_LOG_MONTHS,
  ROUTINE_MAIL_SETTING,
  ROUTINE_ORG_DAILY_CAP,
  ROUTINE_RECEIPT_DAILY_CAP,
  type RoutineMailSettings,
  replyToOf,
  routineMailAvailableNotice,
  routineMailSettingsSchema,
  siteLink,
  siteOriginOf,
} from "./settings.ts";
export { STOP_WORDS, stopLinkOf, stopScopeOf } from "./stop.ts";

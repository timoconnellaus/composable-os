// What came of a provider call that failed (ADR 0672): refused before anything was sent, or sent
// perhaps. These were the vendored kit's classes while the text gatekeeper was a Worker; the
// connections process's module (stage 73 step 5) tags them for core as payments' are.

/** The provider refused before sending: the text is known not to have gone. */
export class ActionApplyError extends Error {}

/** The provider may have sent it: the outcome is unknown, and it is never sent again. */
export class ActionOutcomeUnknownError extends Error {}

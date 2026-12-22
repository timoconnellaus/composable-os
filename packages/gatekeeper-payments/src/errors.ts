// What came of a provider call that failed, as the payments gatekeeper tells it (ADR 0429, stage
// 32b review). A refusal the provider made before changing anything is an `ActionApplyError`; a
// failure after the provider may have acted (a timeout, an aborted request) is an
// `ActionOutcomeUnknownError`; anything else may be tried again. These were the vendored kit's
// classes while payments was a Worker; the connections process's module (stage 73 step 4) reads
// them here.

/** The provider refused before it changed anything: nothing was sent, refunded or changed. */
export class ActionApplyError extends Error {}

/** The provider may have acted: the outcome is unknown, and the action is never sent again. */
export class ActionOutcomeUnknownError extends Error {}

/**
 * The tag an apply failure's message starts with: `[apply-outcome:refused] `. Core reads it
 * (`packages/core/src/integrations/outcome.ts`, the same text): the one place the two agree.
 */
export const APPLY_OUTCOME_TAG = "[apply-outcome:";

export function applyOutcomeTag(outcome: "refused" | "unknown" | "retryable"): string {
  return `${APPLY_OUTCOME_TAG}${outcome}] `;
}

/** The message an apply failure is thrown with, its outcome in front. */
export function taggedApplyError(error: unknown): Error {
  const outcome =
    error instanceof ActionApplyError
      ? "refused"
      : error instanceof ActionOutcomeUnknownError
        ? "unknown"
        : "retryable";
  return new Error(
    `${applyOutcomeTag(outcome)}${error instanceof Error ? error.message : String(error)}`,
  );
}

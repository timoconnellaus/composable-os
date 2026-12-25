// One try of one of the host's own emails (ADR 0645), and what its row becomes after it: the same
// for every table of host mail that is sent this way (an ask of a parent, ADR 1900; a hold on a
// person, ADR 2062). The caller claims the row first and stores the answer.
import type { IntegrationCallResult } from "../integrations/runtime.ts";
import {
  askAgainAt,
  type CopyError,
  type CopyRun,
  errorCategory,
  errorText,
  later,
  MAX_ATTEMPTS,
  QUEUE_FULL_WAIT_MS,
  retryAt,
} from "./copy.ts";

/** What a claimed row is set to. */
export interface HostMailSettled {
  state: "queued" | "sent" | "waiting" | "failed" | "cancelled";
  error?: CopyError | null;
  attempts?: number;
  next_at: string | null;
  send_key?: string;
  pending_action_id?: string | null;
  sent_at?: string | null;
}

/**
 * Runs `send` and says what its row becomes, counted in `run`: sent; waiting for a person's
 * approval; tried again later; or failed, never tried again when the outcome is unknown.
 * `attempts` counts this try, and `key` is the row's first idempotency key.
 */
export async function tryHostMail(
  send: () => Promise<IntegrationCallResult>,
  { attempts, now, key, run }: { attempts: number; now: Date; key: string; run: CopyRun },
): Promise<HostMailSettled> {
  let result: IntegrationCallResult;
  try {
    result = await send();
  } catch (error) {
    const category = errorCategory(errorText(error));
    if (category === "queue_full") {
      run.retrying += 1;
      return {
        state: "queued",
        error: category,
        next_at: later(now, QUEUE_FULL_WAIT_MS),
        attempts: attempts - 1,
      };
    }
    if (category === "invalid" || category === "turned_down" || attempts >= MAX_ATTEMPTS) {
      run.failed += 1;
      return { state: "failed", error: category, next_at: null };
    }
    run.retrying += 1;
    return { state: "queued", error: category, next_at: retryAt(attempts, now) };
  }
  const pending = result.pending[0];
  const failed = result.failed?.[0];
  const receipt = result.value as { status?: unknown } | null;
  if (result.applied.length || receipt?.status === "sent") {
    run.sent += 1;
    return { state: "sent", sent_at: now.toISOString(), error: null, next_at: null };
  }
  if (result.denied?.length) {
    run.failed += 1;
    return { state: "failed", error: "floor_denied", next_at: null };
  }
  if (pending) {
    run.waiting += 1;
    return {
      state: "waiting",
      pending_action_id: pending.actionId,
      error: null,
      next_at: askAgainAt(attempts, now),
    };
  }
  if (failed?.outcome === "retryable" && attempts < MAX_ATTEMPTS) {
    // Known not sent: a new key, since this one now names a send that failed.
    run.retrying += 1;
    return {
      state: "queued",
      error: "rate_limited",
      next_at: retryAt(attempts, now),
      send_key: `${key}:${attempts + 1}`,
    };
  }
  if (failed) {
    run.failed += 1;
    return {
      state: "failed",
      error: failed.outcome === "unknown" ? "outcome_unknown" : "refused",
      next_at: null,
    };
  }
  run.waiting += 1;
  return { state: "waiting", error: "not_decided", next_at: askAgainAt(attempts, now) };
}

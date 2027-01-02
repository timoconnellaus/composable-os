// One try of one of the host's own emails (ADR 0645), and what its row becomes after it: the same
// for every table of host mail that is sent this way (an ask of a parent, ADR 1900; a hold on a
// person, ADR 2062). The caller claims the row first and stores the answer.
import type { CoreDatabase } from "@composable-os/db";
import { type Kysely, sql } from "kysely";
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
import { endingSoon } from "./rules.ts";

/** Which kinds of host mail have something to do. */
export interface HostMailWaiting {
  /** An ask of a parent is open, or an email about one is still to go. */
  asks: boolean;
  /** An email about a hold is due. */
  holds: boolean;
  /** An email about a health check is due. */
  health: boolean;
  /** An email about a proof or a price is due. */
  prices: boolean;
  /** An email about a family is due (stage 163). */
  family: boolean;
  /** An email about money owed is due, or an amount waits to be given to the provider (ADR 2201). */
  owing: boolean;
  /** An email about a waiver is due, or a signature runs out in two weeks (stage 178). */
  waivers: boolean;
  /** An email about a warning is due (stage 180). */
  warnings: boolean;
  /** An email about what somebody joined on, or about leaving, is due (ADR 2215). */
  subscriptions: boolean;
  /** An email about a guest is due, or a visit of one is still to be settled (stage 181). */
  guests: boolean;
  /** An email about a reward is due, or a friend, a reward or a milestone may move on (stage 189). */
  rewards: boolean;
  /** A notice is due, someone is still to be told, or a change it told of starts (ADR 2480). */
  notices: boolean;
}

/**
 * Whether any host mail has something to do: the one read a quiet minute makes for all of it, in
 * place of one for each kind (apps/runner/test/idle-minute-cost.test.ts). A new kind joins it here.
 */
export async function hostMailWaiting(
  db: Kysely<CoreDatabase>,
  at: string,
): Promise<HostMailWaiting> {
  const { rows } = await sql<HostMailWaiting>`SELECT
    (EXISTS (SELECT 1 FROM core_agreement_ask WHERE done_at IS NULL)
      OR EXISTS (SELECT 1 FROM core_agreement_ask_mail
        WHERE state IN ('queued', 'sending', 'waiting'))) AS asks,
    EXISTS (SELECT 1 FROM core_person_stop_mail
      WHERE state IN ('queued', 'sending', 'waiting') AND next_at <= CAST(${at} AS timestamptz))
      AS holds,
    EXISTS (SELECT 1 FROM core_health_mail
      WHERE state IN ('queued', 'sending', 'waiting') AND next_at <= CAST(${at} AS timestamptz))
      AS health,
    EXISTS (SELECT 1 FROM core_offer_mail
      WHERE state IN ('queued', 'sending', 'waiting') AND next_at <= CAST(${at} AS timestamptz))
      AS prices,
    EXISTS (SELECT 1 FROM core_family_mail
      WHERE state IN ('queued', 'sending', 'waiting') AND next_at <= CAST(${at} AS timestamptz))
      AS family,
    (EXISTS (SELECT 1 FROM core_owing_mail
        WHERE state IN ('queued', 'sending', 'waiting') AND next_at <= CAST(${at} AS timestamptz))
      OR EXISTS (SELECT 1 FROM core_pending_charge
        WHERE state = 'waiting' AND subscription_id IS NOT NULL AND provider_ref IS NULL))
      AS owing,
    (EXISTS (SELECT 1 FROM core_waiver_mail
        WHERE state IN ('queued', 'sending', 'waiting') AND next_at <= CAST(${at} AS timestamptz))
      OR EXISTS (SELECT 1 FROM core_agreement_acceptance a WHERE ${endingSoon(at)}))
      AS waivers,
    EXISTS (SELECT 1 FROM core_warning_mail
      WHERE state IN ('queued', 'sending', 'waiting') AND next_at <= CAST(${at} AS timestamptz))
      AS warnings,
    EXISTS (SELECT 1 FROM core_subscription_mail
      WHERE state IN ('queued', 'sending', 'waiting') AND next_at <= CAST(${at} AS timestamptz))
      AS subscriptions,
    (EXISTS (SELECT 1 FROM core_guest_mail
        WHERE state IN ('queued', 'sending', 'waiting') AND next_at <= CAST(${at} AS timestamptz))
      OR EXISTS (SELECT 1 FROM core_guest_visit
        WHERE settled_at IS NULL AND state IN ('coming', 'came', 'missed')))
      AS guests,
    (EXISTS (SELECT 1 FROM core_reward_mail
        WHERE state IN ('queued', 'sending', 'waiting') AND next_at <= CAST(${at} AS timestamptz))
      OR EXISTS (SELECT 1 FROM core_referral WHERE check_at <= CAST(${at} AS timestamptz))
      OR EXISTS (SELECT 1 FROM core_reward WHERE state = 'waiting' AND what IN ('off', 'free'))
      OR EXISTS (SELECT 1 FROM core_milestone WHERE shout = 'waiting')
      OR EXISTS (SELECT 1 FROM core_settings
        WHERE key = 'rewards' AND CAST(value AS jsonb) ->> 'milestonesOn' = 'true'))
      AS rewards,
    (EXISTS (SELECT 1 FROM core_notice
        WHERE state = 'scheduled' AND send_at <= CAST(${at} AS timestamptz))
      OR EXISTS (SELECT 1 FROM core_notice_mail
        WHERE state IN ('queued', 'sending', 'waiting') AND next_at <= CAST(${at} AS timestamptz))
      OR EXISTS (SELECT 1 FROM core_notice_person
        WHERE next_at IS NOT NULL AND next_at <= CAST(${at} AS timestamptz))
      OR EXISTS (SELECT 1 FROM core_price_rise
        WHERE applied_at IS NULL AND starts_at <= CAST(${at} AS timestamptz))
      OR EXISTS (SELECT 1 FROM core_rule_change WHERE applied_at IS NULL
        AND stopped_at IS NULL AND starts_at <= CAST(${at} AS timestamptz)))
      AS notices`.execute(db);
  return {
    asks: Boolean(rows[0]?.asks),
    holds: Boolean(rows[0]?.holds),
    health: Boolean(rows[0]?.health),
    family: Boolean(rows[0]?.family),
    owing: Boolean(rows[0]?.owing),
    prices: Boolean(rows[0]?.prices),
    waivers: Boolean(rows[0]?.waivers),
    warnings: Boolean(rows[0]?.warnings),
    subscriptions: Boolean(rows[0]?.subscriptions),
    guests: Boolean(rows[0]?.guests),
    rewards: Boolean(rows[0]?.rewards),
    notices: Boolean(rows[0]?.notices),
  };
}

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

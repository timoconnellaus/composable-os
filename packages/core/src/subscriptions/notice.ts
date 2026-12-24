// Notice on cancel (ADR 1751, proposed). A plan's pack may name a number setting of its own as
// the weeks of notice a member gives (`sellable.recurring.notice`). The weeks in force when a
// subscription's checkout is opened are kept with it (`core_subscription_checkout.notice_weeks`)
// and are the only ones ever read for it: the setting is never read again for a member who has
// joined, so a change, longer or shorter, reaches only those who join after it. A subscription
// with none kept (its plan declares none, or it started before the column) has no notice.
//
// This module is the one definition of when a cancel made now would end a subscription and what
// is charged until then. `subscription.cancelTerms` reads it. `subscription.cancel` does not yet
// ask the provider for that day (the payments gatekeeper's cancel takes "period_end" or "now"
// only): until it does, no product may set a notice above 0 (the ADR's "Not built").
import { flag } from "@composable-os/db";
import { getObject } from "../fields/index.ts";
import type { HandlerContext } from "../operation.ts";
import { extensionSettingValues } from "../records/windows.ts";
import { loadSubscriptionRow } from "./events.ts";

/** The longest notice the host keeps, in weeks (the SDK's MAX_NOTICE_WEEKS). */
export const MAX_NOTICE_WEEKS = 26;
const DAY = 86_400_000;

function asWeeks(value: unknown): number {
  const n = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
  if (typeof n !== "number" || !Number.isFinite(n) || n <= 0) return 0;
  return Math.min(MAX_NOTICE_WEEKS, Math.floor(n));
}

/**
 * The weeks of notice a plan object's pack sets now, or null when the plan has none (its pack
 * does not declare `recurring.notice`). Read when a subscription starts, and kept.
 */
export async function noticeWeeksNow(
  ctx: HandlerContext,
  planObject: string,
): Promise<number | null> {
  const object = getObject(planObject);
  const setting = object?.sellable?.recurring?.notice?.setting;
  const ext = object?.extension;
  if (!setting || !ext) return null;
  return asWeeks((await extensionSettingValues(ctx.db, ext))[setting]);
}

/** One more period after `from`, as the provider counts it (a month keeps its day, clamped). */
export function nextPeriod(from: string, interval: "week" | "month" | "year"): string {
  const at = new Date(from);
  if (interval === "week") return new Date(at.getTime() + 7 * DAY).toISOString();
  const months = interval === "month" ? 1 : 12;
  const day = at.getUTCDate();
  const next = new Date(at);
  next.setUTCDate(1);
  next.setUTCMonth(next.getUTCMonth() + months);
  const last = new Date(Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0)).getUTCDate();
  next.setUTCDate(Math.min(day, last));
  return next.toISOString();
}

export interface NoticeEnd {
  /** When a cancel made at `now` ends it: the later of the notice's end and the paid period's. */
  endsAt: string | null;
  /** The renewals the provider charges before then (the last may be for part of a period). */
  payments: number;
}

/**
 * When a cancel made at `now` would end a subscription held to `weeks` of notice whose paid
 * period (or trial) ends at `periodEnd`. A member never loses time already paid for, so it is
 * never before `periodEnd`; with no notice it is `periodEnd` and nothing more is charged.
 */
export function noticeEnd(
  now: string,
  weeks: number,
  periodEnd: string | null,
  interval: "week" | "month" | "year",
): NoticeEnd {
  if (!periodEnd) return { endsAt: null, payments: 0 };
  const notice = Date.parse(now) + weeks * 7 * DAY;
  if (weeks <= 0 || notice <= Date.parse(periodEnd)) return { endsAt: periodEnd, payments: 0 };
  let payments = 0;
  // Each renewal that falls before the notice runs out is charged. Bounded: at most a renewal a
  // week for MAX_NOTICE_WEEKS.
  for (let at = periodEnd; Date.parse(at) < notice && payments <= MAX_NOTICE_WEEKS; ) {
    payments += 1;
    at = nextPeriod(at, interval);
  }
  return { endsAt: new Date(notice).toISOString(), payments };
}

export interface CancelTerms {
  noticeWeeks: number;
  endsAt: string | null;
  payments: number;
  amount: number;
  currency: string;
  /** Set to end already (at its period's end or on a day): cancelling again is refused. */
  ending: boolean;
}

/**
 * What cancelling one subscription now would mean, for its payer (through the seam: another's is
 * not found) or staff: the notice it is held to, the day it would end, and the payments until
 * then.
 */
export async function cancelTerms(ctx: HandlerContext, id: string): Promise<CancelTerms> {
  await ctx.records.get("subscription", id);
  const [row, checkout] = await Promise.all([
    loadSubscriptionRow(ctx.db, id),
    ctx.db
      .selectFrom("core_subscription_checkout")
      .select("notice_weeks")
      .where("id", "=", id)
      .executeTakeFirst(),
  ]);
  // Only what was kept at the start: the setting as it is now is never read here.
  const noticeWeeks = asWeeks(checkout?.notice_weeks ?? 0);
  const periodEnd =
    row.state === "trialing" ? (row.trial_end ?? row.current_period_end) : row.current_period_end;
  const end = noticeEnd(
    ctx.now,
    noticeWeeks,
    periodEnd ? new Date(periodEnd).toISOString() : null,
    row.interval,
  );
  return {
    noticeWeeks,
    endsAt: end.endsAt,
    payments: end.payments,
    amount: row.amount,
    currency: row.currency,
    ending: flag(row.cancel_at_period_end) || row.cancel_at !== null,
  };
}

// Free time on a plan (stage 189, ADR 2491): the next payment's day is moved on, at the same price. The
// day it moves to is written before the provider is asked (give.ts), so asking again moves it no
// further, and it is done when the provider's own event has moved the plan.

import { adminNotice } from "../agreements/copy.ts";
import type { IntegrationRuntime } from "../integrations/runtime.ts";
import { callSubscriptionGatekeeper, paymentsTarget } from "../orders/gateway.ts";
import { callOutcomeOf } from "../subscriptions/changes.ts";
import type { Asks } from "./offs.ts";

const HOUR = 3_600_000;
const BATCH = 20;
/** Asked this often with no result, admins are told. It goes on being asked each hour. */
const TELL_AFTER = 4;

const near = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) < HOUR;

/** Asks the provider for each move that is due, and closes those it has made: the cron's step. */
export async function askFree({
  db,
  integrations,
  now,
}: Asks): Promise<{ asked: number; done: number }> {
  const at = now.toISOString();
  const out = { asked: 0, done: 0 };
  const rows = await db
    .selectFrom("core_reward as r")
    .leftJoin("core_subscription as s", "s.id", "r.subscription_id")
    .leftJoin("core_pending_action as a", "a.id", "r.approval_id")
    .select(["r.id", "r.moved_from", "r.moved_to", "r.asked_at", "r.asks", "a.status as approval"])
    .select(["s.id as sub", "s.provider", "s.provider_ref", "s.current_period_end", "s.state"])
    .select([
      "s.amount",
      "s.currency",
      "s.interval",
      "s.interval_count",
      "s.plan_title",
      "s.plan_id",
    ])
    .select(["s.tax_code", "s.cancel_at_period_end", "s.cancel_at", "s.stops_at"])
    .where("r.state", "=", "waiting")
    .where("r.moved_to", "is not", null)
    .orderBy("r.updated_at")
    .limit(BATCH)
    .execute();
  if (!rows.length) return out;
  const target = await paymentsTarget(db).catch(() => null);
  for (const row of rows) {
    const mine = db
      .updateTable("core_reward")
      .where("id", "=", row.id)
      .where("state", "=", "waiting");
    const to = String(row.moved_to);
    const end = row.current_period_end;
    if (end && (end >= to || near(end, to))) {
      await mine.set({ state: "done", done_at: at, updated_at: at }).execute();
      out.done += 1;
      continue;
    }
    if (row.approval === "pending") continue;
    const over = !row.sub || row.state === "ended" || row.state === "expired";
    const leaving =
      Boolean(row.cancel_at_period_end) || row.cancel_at !== null || row.stops_at !== null;
    // They paid again first, or are leaving: worked out again from how things stand now.
    if (over || leaving || !end || !near(end, String(row.moved_from))) {
      await mine
        .set({
          subscription_id: null,
          moved_from: null,
          moved_to: null,
          approval_id: null,
          asked_at: at,
          updated_at: at,
        })
        .execute();
      continue;
    }
    if (row.state !== "active" || !target || target.provider !== row.provider || !integrations) {
      continue;
    }
    if (row.asked_at && Date.parse(row.asked_at) > now.getTime() - HOUR) continue;
    // Charged within the hour: after it, the move is from the day after that one.
    if (Date.parse(end) < now.getTime() + HOUR) continue;
    const claimed = await mine
      .set((eb) => ({ asked_at: at, updated_at: at, asks: eb("asks", "+", 1) }))
      .where("asks", "=", row.asks)
      .returning("asks")
      .executeTakeFirst();
    if (!claimed) continue;
    out.asked += 1;
    const approval = await ask(integrations, target, {
      subscriptionId: String(row.sub),
      subscriptionRef: String(row.provider_ref),
      // A fresh id each ask: the gatekeeper answers a repeated one from the first call.
      changeId: `${row.id}_${claimed.asks}`,
      amount: Number(row.amount),
      currency: String(row.currency),
      interval: row.interval,
      intervalCount: Number(row.interval_count),
      startsAt: to,
      description: String(row.plan_title).slice(0, 200) || String(row.plan_id),
      when: "next_period",
      taxed: row.tax_code !== null,
      reason: "Free time for bringing a friend",
    });
    if (approval) await mine.set({ approval_id: approval }).execute();
    if (Number(claimed.asks) === TELL_AFTER) {
      await adminNotice(db, at, {
        title: "Free time could not be added to a plan",
        body:
          `A reward of free time on "${row.plan_title}" has been asked of the payment provider for ` +
          "some hours. It is tried again every hour. See it on their page, under Rewards, or take it back.",
        dedupeKey: `reward.stuck:${row.id}`,
      });
    }
  }
  return out;
}

/** The approval it waits for, or null: a refusal and a lost answer are asked again in an hour. */
async function ask(
  integrations: IntegrationRuntime,
  target: Awaited<ReturnType<typeof paymentsTarget>>,
  request: Record<string, unknown>,
): Promise<string | null> {
  try {
    const result = await callSubscriptionGatekeeper(
      integrations,
      target,
      "changeSubscription",
      request,
    );
    const { outcome, error } = callOutcomeOf(result);
    if (outcome === "refused") console.error("rewards: free time refused by the provider", error);
    return outcome === "pending" ? (result.pending[0]?.actionId ?? null) : null;
  } catch (error) {
    console.error("rewards: free time not asked", error instanceof Error ? error.name : "error");
    return null;
  }
}

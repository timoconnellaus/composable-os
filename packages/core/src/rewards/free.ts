// Free time on a plan (stage 189, ADR 2491): the next payment's day is moved on, at the same price. The
// day it moves to is written before the provider is asked (give.ts), so asking again moves it no
// further, and it is done when the provider's own event has moved the plan: its period still starts
// where it did, and ends on the new day. A renewal they paid for may end on that day too, and starts on
// the old one. Nothing is asked, or left waiting for approval, once the plan has changed (moving.ts).
import type { CoreDatabase } from "@composable-os/db";
import type { Kysely } from "kysely";
import { adminNotice } from "../agreements/copy.ts";
import { rejectOnFacets } from "../approvals/facets.ts";
import type { IntegrationRuntime } from "../integrations/runtime.ts";
import { callSubscriptionGatekeeper, paymentsTarget } from "../orders/gateway.ts";
import { type CallOutcome, callOutcomeOf, readFromProvider } from "../subscriptions/changes.ts";
import type { SubscriptionRow } from "../subscriptions/events.ts";
import { SYSTEM_USER } from "../users.ts";
import { otherChange } from "./give.ts";
import { allMoving, lettingGo, type Moving, standingOfMove } from "./moving.ts";
import type { Asks } from "./offs.ts";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
/** The most that are asked for in one run. */
const BATCH = 20;
/** Asked this often with no result, admins are told. It goes on being asked each hour. */
const TELL_AFTER = 4;
/** The provider's event is waited for this long before it is read instead. */
const READ_AFTER = 10 * MINUTE;

const ms = (iso: string) => Date.parse(iso);
const near = (a: string, b: string) => Math.abs(ms(a) - ms(b)) < HOUR;

/** Whether the provider moved the plan's payment: never what an ordinary renewal looks like. */
function given(row: Moving, sub: SubscriptionRow, now: string): boolean {
  const { current_period_start: start, current_period_end: end } = sub;
  if (standingOfMove(row, now) !== "maybe" || !start || !end) return false;
  const [from, to] = [String(row.moved_from), String(row.moved_to)];
  // Its event was lost, and the first payment on the new day has been taken since.
  if (near(start, to)) return true;
  return near(end, to) && ms(start) < ms(from) - MINUTE;
}

/** Asks the provider for each move that is due, and closes those it has made: the cron's step. */
export async function askFree({
  db,
  integrations,
  now,
}: Asks): Promise<{ asked: number; done: number }> {
  const at = now.toISOString();
  const out = { asked: 0, done: 0 };
  const rows = await allMoving(db);
  if (!rows.length) return out;
  const subs = new Map(
    (
      await db
        .selectFrom("core_subscription")
        .selectAll()
        .where(
          "id",
          "in",
          rows.map((row) => String(row.subscription_id)),
        )
        .execute()
    ).map((sub) => [sub.id, sub] as const),
  );
  const target = await paymentsTarget(db).catch(() => null);
  for (const row of rows) {
    const sub = subs.get(String(row.subscription_id));
    const mine = db
      .updateTable("core_reward")
      .where("id", "=", row.id)
      .where("state", "=", "waiting");
    if (sub && given(row, sub, at)) {
      await mine.set({ state: "done", done_at: at, updated_at: at }).execute();
      out.done += 1;
      continue;
    }
    if (!sub || (await outOfDate(db, row, sub, now))) {
      await letGo({ db, integrations, now }, row, sub);
      continue;
    }
    if (out.asked >= BATCH || standingOfMove(row, at) === "approval") continue;
    if (sub.state !== "active" || target?.provider !== sub.provider || !integrations) continue;
    if (row.asked_at && ms(row.asked_at) > now.getTime() - HOUR) continue;
    // Charged within the hour: after it, the move is from the day after that one.
    if (ms(String(sub.current_period_end)) < now.getTime() + HOUR) continue;
    // Only while the plan is still as it was read, with nothing else asked for on it.
    const claimed = await mine
      .set((eb) => ({
        asked_at: at,
        updated_at: at,
        asks: eb("asks", "+", 1),
        asked_amount: sub.amount,
        answer: null,
        approval_id: null,
      }))
      .where("asks", "=", row.asks)
      .where("moved_to", "=", row.moved_to)
      .where(({ exists, not, selectFrom }) =>
        exists(
          selectFrom("core_subscription")
            .select("id")
            .where("id", "=", sub.id)
            .where("version", "=", sub.version),
        )
          .and(
            not(
              exists(
                selectFrom("core_subscription_change")
                  .select("id")
                  .where("subscription_id", "=", sub.id)
                  .where("state", "in", ["requested", "waiting"]),
              ),
            ),
          )
          .and(
            not(
              exists(
                selectFrom("core_notice_person")
                  .select("id")
                  .where("subscription_id", "=", sub.id)
                  .where("state", "=", "queued")
                  .where("facts", "is not", null),
              ),
            ),
          ),
      )
      .returning("asks")
      .executeTakeFirst();
    if (!claimed) continue;
    out.asked += 1;
    const { outcome, approval } = await ask(integrations, target, {
      subscriptionId: sub.id,
      subscriptionRef: String(sub.provider_ref),
      // A fresh id each ask: the gatekeeper answers a repeated one from the first call.
      changeId: `${row.id}_${ms(at).toString(36)}`,
      amount: Number(sub.amount),
      currency: String(sub.currency),
      interval: sub.interval,
      intervalCount: Number(sub.interval_count),
      startsAt: String(row.moved_to),
      description: String(sub.plan_title).slice(0, 200) || String(sub.plan_id),
      when: "next_period",
      taxed: sub.tax_code !== null,
      reason: "Free time for bringing a friend",
    });
    await mine
      .set({ answer: outcome, approval_id: approval })
      .where("asks", "=", claimed.asks)
      .execute();
    if (Number(claimed.asks) === TELL_AFTER) {
      await adminNotice(db, at, {
        title: "Free time could not be added to a plan",
        body:
          `A reward of free time on "${sub.plan_title}" has been asked of the payment provider for ` +
          "some hours. It is tried again every hour. See it on their page, under Rewards. It can be " +
          "taken back there while the provider doesn't have it.",
        dedupeKey: `reward.stuck:${row.id}`,
      });
    }
  }
  return out;
}

/** Whether what was worked out no longer fits the plan: it is worked out again from how things stand. */
async function outOfDate(
  db: Kysely<CoreDatabase>,
  row: Moving,
  sub: SubscriptionRow,
  now: Date,
): Promise<boolean> {
  const end = sub.current_period_end;
  if (sub.state === "ended" || sub.state === "expired") return true;
  if (sub.cancel_at_period_end || sub.cancel_at !== null || sub.stops_at !== null) return true;
  // They paid again first.
  if (!end || !near(end, String(row.moved_from))) return true;
  if (sub.moves_at !== null || (await otherChange(db, sub.id))) return true;
  // What an approval would ask for was worked out when it was asked.
  return (
    standingOfMove(row, now.toISOString()) === "approval" &&
    (sub.state !== "active" ||
      Number(row.asked_amount) !== Number(sub.amount) ||
      ms(end) < now.getTime() + HOUR)
  );
}

/** Lets go of one, unless the provider has it or may: then its event, or a read, says so first. */
async function letGo(
  { db, integrations, now }: Asks,
  row: Moving,
  sub: SubscriptionRow | undefined,
): Promise<void> {
  const at = now.toISOString();
  const standing = standingOfMove(row, at);
  if (standing === "applying") return;
  const over = !sub || sub.state === "ended" || sub.state === "expired";
  const renewed =
    sub?.current_period_start &&
    ms(sub.current_period_start) >= ms(String(row.moved_from)) - MINUTE;
  if (standing === "maybe" && !over && !renewed) {
    if (row.asked_at && ms(row.asked_at) > now.getTime() - READ_AFTER) return;
    const read = await readFromProvider({ db, integrations }, sub);
    if (!read?.currentPeriodEnd || near(read.currentPeriodEnd, String(row.moved_to))) return;
  }
  const { withdraw, reset } = lettingGo(db, row, {
    now: at,
    by: SYSTEM_USER.id,
    why: "Withdrawn: the plan it was for has changed",
  });
  if (withdraw) {
    const gone = await withdraw.returning("id").executeTakeFirst();
    if (!gone) return;
    await rejectOnFacets(integrations, [row]);
  }
  await reset.execute();
}

/** What came of asking. A refusal and a lost answer are asked again in an hour. */
async function ask(
  integrations: IntegrationRuntime,
  target: Awaited<ReturnType<typeof paymentsTarget>>,
  request: Record<string, unknown>,
): Promise<{ outcome: CallOutcome; approval: string | null }> {
  try {
    const result = await callSubscriptionGatekeeper(
      integrations,
      target,
      "changeSubscription",
      request,
    );
    const { outcome, error } = callOutcomeOf(result);
    if (outcome === "refused") console.error("rewards: free time refused by the provider", error);
    return {
      outcome,
      approval: outcome === "pending" ? (result.pending[0]?.actionId ?? null) : null,
    };
  } catch (error) {
    console.error("rewards: free time not asked", error instanceof Error ? error.name : "error");
    return { outcome: "unknown", approval: null };
  }
}

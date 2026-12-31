// A price that moves to another by itself (stage 151, ADR 2111): "$14 every 2 weeks for 7 weeks,
// then $50 every 2 weeks". Agreed when the member joined, kept on their subscription (`moves_at`
// and `then_*`), and asked of the provider by the host when its day is near, never through the
// provider's own schedules: the host knows what was agreed and follows it from verified reads, as
// it does a plan change.
//
// With E the end of what is paid, M the day the price moves and L one period:
//
//   E + L > M, E < M     the next payment is for the days from E to M only: the provider is asked
//                        to charge that part next (the same schedule), and once it is paid,
//                        to start the new price on M, on its own cycle
//   E = M (or past it)   the new price from E; nothing in between
//   otherwise            nothing yet
//
// One row of core_subscription_change, kind `move`, carries both steps and stays open from the
// first ask until the new price's first period shows (changes.ts, `followChange`), so while it is
// open neither the part nor the new price is a change made at the provider. `call_outcome` is what
// came of the first ask and `end_outcome` of the second. A lost or refused ask is made again, an
// hour later at the soonest; a refusal tells staff once.
//
// `then_plan_id` says the move is to another plan too: someone too old for theirs (ADR 2233).
//
// It waits for a subscription that is failing, paused or has another change open, and does nothing
// for one set to end. If its day passes meanwhile, the new price starts at the end of what is paid.
import type { CoreDatabase, CrmDb } from "@composable-os/db";
import { type Kysely, sql } from "kysely";
import type { EventSink } from "../automations/types.ts";
import type { GateFloor } from "../gate.ts";
import { newId } from "../ids.ts";
import type { IntegrationRuntime } from "../integrations/runtime.ts";
import { invokeByName } from "../invoke.ts";
import { notifyStatements } from "../notifications/send.ts";
import { type AfterCommit, afterCommit, type HandlerContext } from "../operation.ts";
import { grantedObjects } from "../orders/upfront.ts";
import { anyProofDue } from "../proof/store.ts";
import { SYSTEM_USER } from "../users.ts";
import {
  askProvider,
  type CallOutcome,
  type ChangeRow,
  closeStale,
  openChange,
  WAITING_LIFE_MS,
} from "./changes.ts";
import { DEAL_ASK_WITHIN_MS } from "./deals.ts";
import type { SubscriptionRow } from "./events.ts";
import { waitsOpen } from "./health-wait.ts";
import { anyDue, dueLeaving } from "./leaving.ts";
import { anyPauseDue, duePauses, pausesOpen } from "./pausing.ts";
import { addPeriods, lastPart } from "./terms.ts";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** An ask whose answer was lost, or that was refused, is made again this much later. */
export const MOVE_ASK_AGAIN_MS = HOUR;
/** The most subscriptions one tick looks at. */
export const MOVES_A_TICK = 25;

const at = (iso: string) => Date.parse(iso);

/** What to do about a subscription's move now. */
export type MoveStep =
  | { do: "nothing" }
  /** Ask for the last payment of the old price, for the days left. */
  | { do: "part"; amount: number }
  /** Ask for the new price, from the end of what is paid or from a day (`startsAt`). */
  | { do: "move"; startsAt: string | null };

type Moving = SubscriptionRow & {
  moves_at: string;
  then_amount: number;
  then_interval: "week" | "month" | "year";
  then_interval_count: number;
  current_period_end: string;
};

function isMoving(row: SubscriptionRow): row is Moving {
  return (
    row.moves_at !== null &&
    row.then_amount !== null &&
    row.then_interval !== null &&
    row.then_interval_count !== null &&
    row.current_period_end !== null
  );
}

/** The next step of `row`'s move, given the part already asked for (null: none). */
export function moveStep(row: Moving, partAsked: number | null, now: string): MoveStep {
  const end = row.current_period_end;
  // The period on record has ended: its renewal's event decides, not a guess.
  if (at(end) <= at(now)) return { do: "nothing" };
  // Half a day either way: the provider counts its periods to the second, and a clock change or a
  // clamped month is not a part of a period.
  const reaches = at(end) >= at(row.moves_at) - DAY / 2;
  if (!reaches) {
    const next = addPeriods(end, row.interval, row.interval_count);
    if (at(next) <= at(row.moves_at) + DAY / 2) return { do: "nothing" };
    if (partAsked !== null) return { do: "nothing" };
    const part = lastPart(
      { amount: row.amount, every: { interval: row.interval, count: row.interval_count } },
      end,
      row.moves_at,
    );
    return part ? { do: "part", amount: part.amount } : { do: "nothing" };
  }
  // The days up to the day it moves were paid by the day, so the new price starts on it. Otherwise
  // what is paid runs to the period's end, and it starts there.
  const insidePaidPart = partAsked !== null && at(row.moves_at) > at(now);
  const starts = insidePaidPart ? row.moves_at : end;
  const alike =
    row.interval === row.then_interval && row.interval_count === row.then_interval_count;
  // The provider keeps its dates between two prices paid alike; anything else is given its day.
  return { do: "move", startsAt: alike && starts === end && row.amount > 0 ? null : starts };
}

/** One ask that is due now. */
interface DueAsk {
  row: Moving;
  step: Exclude<MoveStep, { do: "nothing" }>;
  /** The move under way; null when this is its first ask. */
  open: ChangeRow | null;
  stale: ChangeRow | null;
  which: "call" | "end";
  /** It was refused before: staff are told. */
  refused: boolean;
}

/**
 * The asks due now, soonest move first. Only subscriptions whose next period would run past the
 * day their price moves are read: long before it, a price that moves costs nothing here.
 */
async function dueAsks(db: Kysely<CoreDatabase>, now: string): Promise<DueAsk[]> {
  const rows = await db
    .selectFrom("core_subscription")
    .selectAll()
    .where("moves_at", "is not", null)
    .where("state", "=", "active")
    // Leaving later than the period the price moves in: it moves as agreed (ADR 2212).
    .where(
      sql<boolean>`(cancel_at IS NULL OR cancel_at >= current_period_end + (interval_count || ' ' || "interval")::interval)`,
    )
    .where(sql<boolean>`NOT cancel_at_period_end`)
    .where("current_period_end", ">", now)
    .where(
      sql<boolean>`moves_at < current_period_end + (interval_count || ' ' || "interval")::interval`,
    )
    // A deal that stands on something may change its mind until the day is near (deals.ts).
    .where(({ not, exists, selectFrom }) =>
      not(
        exists(
          selectFrom("core_subscription_deal as d")
            .select("d.subscription_id")
            .whereRef("d.subscription_id", "=", "core_subscription.id")
            .where("d.state", "=", "running")
            .where("d.holds", "is not", null)
            .whereRef("core_subscription.moves_at", "=", "core_subscription.current_period_end")
            .where(
              "core_subscription.current_period_end",
              ">",
              new Date(at(now) + DEAL_ASK_WITHIN_MS).toISOString(),
            ),
        ),
      ),
    )
    // The new price shows already, and only its day is waited for.
    .where(({ not, exists, selectFrom }) =>
      not(
        exists(
          selectFrom("core_subscription_change as c")
            .select("c.id")
            .whereRef("c.subscription_id", "=", "core_subscription.id")
            .where("c.kind", "=", "move")
            .where("c.state", "=", "waiting"),
        ),
      ),
    )
    // Free time is being added to it, at the price it has: rewards/free.ts lets go of it first.
    .where(({ not, exists, selectFrom }) =>
      not(
        exists(
          selectFrom("core_reward as r")
            .select("r.id")
            .whereRef("r.subscription_id", "=", "core_subscription.id")
            .where("r.state", "=", "waiting")
            .where("r.moved_to", "is not", null),
        ),
      ),
    )
    .orderBy("moves_at")
    .orderBy("id")
    .limit(MOVES_A_TICK)
    .execute();
  const due: DueAsk[] = [];
  for (const row of rows) {
    if (!isMoving(row)) continue;
    const { open, stale } = await openChange(db, row.id, now);
    // Another change or a pause first: this waits for it.
    if (open && open.kind !== "move") continue;
    const partAsked = open?.part_amount ?? null;
    const step = moveStep(row, partAsked, now);
    if (step.do === "nothing") {
      // The part was asked for and the answer was lost: asked again until the provider's next
      // period shows it.
      if (
        open &&
        partAsked !== null &&
        at(row.current_period_end) < at(row.moves_at) - DAY / 2 &&
        askAgain(open.call_outcome, open.updated_at, now)
      ) {
        const again = { do: "part", amount: partAsked } as const;
        due.push({ row, step: again, open, stale, which: "call", refused: false });
      }
      continue;
    }
    if (open) {
      const second = partAsked !== null;
      const outcome = second ? open.end_outcome : open.call_outcome;
      const last = (second ? open.end_at : null) ?? open.updated_at;
      // The second ask, not made yet, is due at once.
      if (!(second && outcome === null) && !askAgain(outcome, last, now)) continue;
      due.push({
        row,
        step,
        open,
        stale,
        which: second ? "end" : "call",
        refused: outcome === "refused",
      });
      continue;
    }
    // A refused first ask closed its change: asked again as a new one, an hour later.
    const before = await db
      .selectFrom("core_subscription_change")
      .select(["call_outcome", "requested_at"])
      .where("subscription_id", "=", row.id)
      .where("kind", "=", "move")
      .orderBy("requested_at", "desc")
      .limit(1)
      .executeTakeFirst();
    const refused = before?.call_outcome === "refused";
    if (refused && !askAgain("refused", before.requested_at, now)) continue;
    due.push({ row, step, open: null, stale, which: "call", refused });
  }
  return due;
}

const askAgain = (outcome: CallOutcome | null, last: string, now: string): boolean =>
  outcome !== "sent" && outcome !== "pending" && at(now) - at(last) >= MOVE_ASK_AGAIN_MS;

async function tellStaff(ctx: HandlerContext, row: SubscriptionRow): Promise<void> {
  const plan = await notifyStatements(
    ctx.db,
    {
      to: [{ role: "admin" }],
      type: "system.message",
      title: "A membership's price could not move as agreed",
      body:
        `Subscription ${row.id} (${row.plan_title}) was agreed to move to another price on ` +
        `${row.moves_at?.slice(0, 10)}, and the payment provider refused it. It is asked again ` +
        "every hour. Check the subscription with the provider if this does not clear by itself.",
      link: { kind: "record", object: "subscription", id: row.id },
      dedupeKey: `subscription.move_refused:${row.id}`,
      source: { actor: "system" },
    },
    ctx.now,
  );
  ctx.write(...plan.statements);
}

/**
 * The minute step (`subscription.moveSweep`, a host step): asks the provider for the next step of
 * each move that is due. Each change's row is written in this batch, before the provider is asked.
 */
export async function sweepMoves(ctx: HandlerContext): Promise<AfterCommit<{ asked: number }>> {
  const asks: (() => Promise<unknown>)[] = [];
  for (const { row, step, open, stale, which, refused } of await dueAsks(ctx.db, ctx.now)) {
    if (refused) await tellStaff(ctx, row);
    let id = open?.id;
    if (!id) {
      closeStale(ctx, stale);
      id = newId("subscriptionChange");
      ctx.write(
        ctx.db.insertInto("core_subscription_change").values(moveChange(ctx, row, id, step)),
      );
    }
    const changeId = id;
    asks.push(() => ask(ctx, row, changeId, which, step));
  }
  return afterCommit(async () => {
    let asked = 0;
    for (const run of asks) {
      // A refusal is kept on its row; the next subscription's is still asked.
      await run().then(
        () => {
          asked += 1;
        },
        () => undefined,
      );
    }
    return { asked };
  });
}

/** Why it moves, for staff and the provider: never anything about the person. */
const movesFor = (row: SubscriptionRow) =>
  row.then_plan_id ? "Too old for the plan they had" : "The price agreed when they joined";

function moveChange(ctx: HandlerContext, row: Moving, id: string, step: MoveStep): ChangeRow {
  const starts = step.do === "move" ? (step.startsAt ?? row.current_period_end) : row.moves_at;
  return {
    id,
    subscription_id: row.id,
    kind: "move",
    state: "requested",
    from_plan_id: row.plan_id,
    from_plan_title: row.plan_title,
    from_amount: row.amount,
    from_interval: row.interval,
    from_interval_count: row.interval_count,
    // Someone too old for their plan moves to another one with its price (ADR 2233).
    to_plan_id: row.then_plan_id ?? row.plan_id,
    to_plan_title: row.then_plan_title ?? row.plan_title,
    to_amount: row.then_amount,
    to_price_id: row.then_price_id,
    to_interval: row.then_interval,
    to_interval_count: row.then_interval_count,
    // The contract was agreed at joining, with both prices: it does not change here.
    to_committed_until: null,
    to_leave_terms: null,
    to_pause_terms: null,
    to_stops_at: null,
    part_amount: step.do === "part" ? step.amount : null,
    pause_from: null,
    pause_until: null,
    pause_fee: null,
    pause_counts: true,
    pause_special: null,
    special_from: null,
    counts_until: null,
    release_at: null,
    move_keep: null,
    pause_no_end: false,
    pause_let_past: null,
    contract_was: null,
    contract_to: null,
    over_at: null,
    effective_at: starts,
    expires_at: new Date(at(starts) + WAITING_LIFE_MS).toISOString(),
    call_outcome: null,
    call_error: null,
    action_url: null,
    end_outcome: null,
    end_error: null,
    end_at: null,
    suspended: false,
    own_until: null,
    end_moved_to: null,
    move_outcome: null,
    approval_id: null,
    reason: movesFor(row),
    requested_by: "host",
    requested_at: ctx.now,
    applied_at: null,
    updated_at: ctx.now,
  };
}

function ask(
  ctx: HandlerContext,
  row: Moving,
  changeId: string,
  which: "call" | "end",
  step: Exclude<MoveStep, { do: "nothing" }>,
) {
  return askProvider(ctx, row, changeId, which, "changeSubscription", {
    subscriptionId: row.id,
    subscriptionRef: row.provider_ref,
    // A fresh id each ask, as a change put back has: the gatekeeper answers a repeated id from the
    // first call, which may be the one that failed.
    changeId: `${changeId}_m${Date.now().toString(36)}`,
    currency: row.currency,
    ...(step.do === "part"
      ? { amount: step.amount, interval: row.interval, intervalCount: row.interval_count }
      : {
          amount: row.then_amount,
          interval: row.then_interval,
          intervalCount: row.then_interval_count,
          ...(step.startsAt ? { startsAt: step.startsAt } : {}),
        }),
    description:
      (step.do === "move" ? (row.then_plan_title ?? row.plan_title) : row.plan_title).slice(
        0,
        200,
      ) || row.plan_id,
    when: "next_period",
    taxed: row.tax_code !== null,
    reason: movesFor(row),
  });
}

export interface PlanPriceSweepOptions {
  integrations?: IntegrationRuntime | undefined;
  floor?: GateFloor | undefined;
  events?: EventSink | undefined;
  clock?: (() => Date) | undefined;
}

/**
 * The cron's step for plan prices, every 5 minutes: moves that are due, and plans paid upfront
 * that are over, first payments that waited for a health answer, people who are leaving
 * (leaving.ts), and the fees and ends of pauses (pausing.ts). Nothing when nothing is due: an indexed read or two, no operation, no audit row.
 */
export async function runPlanPriceSweep(
  crm: CrmDb,
  { integrations, floor, events, clock }: PlanPriceSweepOptions = {},
): Promise<{
  asked: number;
  ended: number;
  repriced: number;
  started: number;
  leaving: number;
  pauses: number;
}> {
  const now = (clock?.() ?? new Date()).toISOString();
  const host = {
    actor: "automation" as const,
    user: SYSTEM_USER,
    origin: { surface: "system" as const, automationId: "system.orders" },
    db: crm,
    ...(integrations ? { integrations } : {}),
    ...(floor ? { floor } : {}),
    ...(events ? { events } : {}),
    ...(clock ? { clock } : {}),
  };
  const out = { asked: 0, ended: 0, repriced: 0, started: 0, leaving: 0, pauses: 0 };
  // One read, of a few small indexes, answers for a business with none of them.
  const granted = grantedObjects();
  const upfrontDue = granted.length
    ? sql`EXISTS (SELECT 1 FROM core_order_grant WHERE ends_at IS NOT NULL AND ends_at <= ${now}
        AND object_type IN (${sql.join(granted)}))`
    : sql`FALSE`;
  const found = await sql<{
    moves: boolean;
    deals: boolean;
    proofs: boolean;
    upfront: boolean;
    waits: boolean;
    leaving: boolean;
    pauses: boolean;
  }>`SELECT
    EXISTS (SELECT 1 FROM core_subscription WHERE moves_at IS NOT NULL) AS moves,
    EXISTS (SELECT 1 FROM core_subscription_deal WHERE check_at <= ${now}) AS deals,
    EXISTS (SELECT 1 FROM core_person_proof WHERE state = 'approved') AS proofs,
    (EXISTS (SELECT 1 FROM core_subscription_leaving WHERE state = 'leaving')
      OR EXISTS (SELECT 1 FROM core_subscription WHERE stops_at IS NOT NULL)
      OR EXISTS (SELECT 1 FROM core_subscription WHERE leave_terms IS NOT NULL
        AND committed_until > ${now})) AS leaving,
    ${upfrontDue} AS upfront, ${waitsOpen} AS waits,
    ${pausesOpen} AS pauses`
    .execute(crm.query)
    .then((r) => r.rows[0]);
  // What a price stands on first, so that a move it writes can be asked for at once.
  if (found?.deals || (found?.proofs && (await anyProofDue(crm.query, now)))) {
    out.repriced = (
      (await invokeByName("subscription.dealSweep", {}, host)) as { changed: number }
    ).changed;
  }
  if (found?.moves && (await dueAsks(crm.query, now)).length) {
    out.asked = (
      (await invokeByName("subscription.moveSweep", {}, host)) as { asked: number }
    ).asked;
  }
  if (found?.leaving && anyDue(await dueLeaving(crm.query, now))) {
    const did = (await invokeByName("subscription.leavingSweep", {}, host)) as {
      asked: number;
      fees: number;
      told: number;
    };
    out.leaving = did.asked + did.fees + did.told;
  }
  if (found?.pauses && anyPauseDue(await duePauses(crm.query, now))) {
    const did = (await invokeByName("subscription.pauseSweep", {}, host)) as {
      fees: number;
      charged: number;
      renewed: number;
    };
    out.pauses = did.fees + did.charged + did.renewed;
  }
  if (found?.upfront) {
    out.ended = ((await invokeByName("order.upfrontSweep", {}, host)) as { ended: number }).ended;
  }
  if (found?.waits) {
    out.started = (
      (await invokeByName("health.paymentSweep", {}, host)) as { started: number }
    ).started;
  }
  return out;
}

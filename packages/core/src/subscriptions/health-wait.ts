// A membership that finished joining before its holder can train (stage 177, ADR 2373): nothing is
// charged until staff have read the form or the letter, or the days off are over.
//
// The provider holds a first charge for up to two years (Stripe's `trial_end`), so the page is
// opened with a date far ahead, and the first charge is moved to a few minutes from now once they
// can train: the same ask a price that starts on its own day makes (ADR 2111). The far date is never
// told to anybody: while it waits, a read of the subscription has neither a trial's end nor a next
// payment (`asWaiting`). Everything counted from the first day (the free trial, an offer's date, the
// shared payment day, a contract, a price that moves) is worked out again from the day they can.
//
// Days up to a shared payment day are not charged for: there is no page left to take them on.
import type { CoreDatabase, CoreSubscriptionCheckoutTable } from "@composable-os/db";
import { flag, jsonColumn } from "@composable-os/db";
import { type Kysely, type Selectable, sql } from "kysely";
import { loadHealthHolds } from "../health/checks.ts";
import { newId } from "../ids.ts";
import { notifyStatements } from "../notifications/send.ts";
import { type AfterCommit, afterCommit, type HandlerContext } from "../operation.ts";
import {
  callSubscriptionGatekeeper,
  type ProviderSubscription,
  paymentsTarget,
} from "../orders/gateway.ts";
import { JOINING_FEE } from "../owing/charges.ts";
import { jsonList } from "../records/common.ts";
import { loadGeneralSettings } from "../settings.ts";
import { paymentsStopped } from "../warnings/standing.ts";
import { NO_MOVE, readFromProvider } from "./changes.ts";
import { type AgreedPrice, dealTerms } from "./deals.ts";
import { askEraseEnd } from "./erase.ts";
import type { SubscriptionRow } from "./events.ts";
import type { JoiningFee } from "./fees.ts";
import { addLength, type PayDay } from "./terms.ts";

type Db = Kysely<CoreDatabase>;

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
/** The provider holds a first charge at most 730 days: ten fewer, so its clock never refuses. */
const WAIT_AT_MOST_MS = 720 * DAY;
/** One still waiting this long is ended: the provider would charge it soon. */
const GIVE_UP_MS = 690 * DAY;
/** The first charge is asked for this far ahead: a moment that has passed is refused. */
const START_SOON_MS = 5 * MINUTE;
/** An ask that was refused, or whose answer was lost, is made again this much later. */
const ASK_AGAIN_MS = 60 * MINUTE;
/** A page nobody finished within this long is not coming back. */
const PAGE_OVER_MS = 3 * DAY;
const ASKS_A_TICK = 50;

/** What was agreed at joining, its offer too, for `dealTerms` to count from the day they can train. */
export interface WaitTerms extends AgreedPrice {
  trialDays: number | null;
  freeUntil: string | null;
  /** The day they chose to start, when it was not the day they joined (ADR 2213). */
  startsAt?: string | null;
  payDay: PayDay | null;
  /** What is paid once on joining (ADR 2200): with the first payment, on the day they can train. */
  fees?: JoiningFee[];
}

const plus = (iso: string, ms: number) => new Date(Date.parse(iso) + ms).toISOString();

export const waitAtMost = (now: string) => plus(now, WAIT_AT_MOST_MS);

/** Keeps that the checkout `id` waits, in the batch that records it. */
export function keepWait(ctx: HandlerContext, id: string, terms: WaitTerms): void {
  ctx.write(
    ctx.db.insertInto("core_health_wait").values({
      subscription_id: id,
      terms: JSON.stringify(terms),
      state: "waiting",
      created_at: ctx.now,
    }),
  );
}

/** Which of these subscriptions wait. */
export async function waitingAmong(db: Db, ids: readonly string[]): Promise<Set<string>> {
  if (!ids.length) return new Set();
  const rows = await db
    .selectFrom("core_health_wait")
    .select("subscription_id")
    .where("subscription_id", "in", jsonList(ids))
    .where("state", "=", "waiting")
    .execute();
  return new Set(rows.map((row) => row.subscription_id));
}

export const isWaiting = async (db: Db, subscriptionId: string): Promise<boolean> =>
  (await waitingAmong(db, [subscriptionId])).has(subscriptionId);

/** Whether the checkout `id` waited, also once it has started. */
export async function waited(db: Db, id: string): Promise<boolean> {
  const row = await db
    .selectFrom("core_health_wait")
    .select("subscription_id")
    .where("subscription_id", "=", id)
    .executeTakeFirst();
  return row !== undefined;
}

/** A provider's read as the record keeps it: one that waits says no date until there is one. */
export async function asWaiting(
  db: Db,
  read: ProviderSubscription,
): Promise<ProviderSubscription & { waits?: true }> {
  if (read.status !== "trialing" || !read.subscriptionId) return read;
  if (!(await isWaiting(db, read.subscriptionId))) return read;
  return { ...read, trialEnd: null, currentPeriodEnd: null, waits: true };
}

/**
 * The price a new subscription moves to and when (ADR 2111), as agreed at its checkout: counted
 * from its first full payment, which is when its free time or its first part is over.
 */
export function moveFrom(
  checkout: Selectable<CoreSubscriptionCheckoutTable>,
  read: Pick<ProviderSubscription, "trialEnd" | "currentPeriodStart">,
  now: string,
): Pick<
  SubscriptionRow,
  "moves_at" | "then_price_id" | "then_amount" | "then_interval" | "then_interval_count"
> {
  const { moves_after: count, moves_after_unit: unit } = checkout;
  if (!count || !unit) return NO_MOVE;
  const start = read.trialEnd ?? checkout.first_until ?? read.currentPeriodStart ?? now;
  return {
    moves_at: addLength(
      start,
      { unit, count },
      { interval: checkout.interval, count: checkout.interval_count },
    ),
    then_price_id: checkout.then_price_id,
    then_amount: checkout.then_amount,
    then_interval: checkout.then_interval,
    then_interval_count: checkout.then_interval_count,
  };
}

interface Waiting {
  sub: SubscriptionRow;
  terms: WaitTerms;
  askedAt: string | null;
  createdAt: string;
  /** They are leaving it, and it is being ended (ADR 2212): never started meanwhile. */
  leaving: boolean;
}

/**
 * Those waiting whose subscription exists, all of them: most are held, some for months, so a limit
 * here would leave the ones behind them waiting too. `holder` for one Person's only.
 */
async function waitingRows(db: Db, holder?: string): Promise<Waiting[]> {
  const rows = await db
    .selectFrom("core_health_wait as w")
    .innerJoin("core_subscription as s", "s.id", "w.subscription_id")
    .selectAll("s")
    .select(["w.terms as w_terms", "w.asked_at as w_asked", "w.created_at as w_created"])
    .select(
      sql<boolean>`EXISTS (SELECT 1 FROM core_subscription_leaving l
        WHERE l.subscription_id = s.id AND l.state = 'leaving')`.as("w_leaving"),
    )
    .where("w.state", "=", "waiting")
    .$if(holder !== undefined, (q) => q.where("s.holder_person_id", "=", holder ?? ""))
    // Those never asked first, then the longest ago: one the provider refuses holds up nobody.
    .orderBy(sql`w.asked_at NULLS FIRST`)
    .orderBy("w.created_at")
    .execute();
  return rows.map(({ w_terms, w_asked, w_created, w_leaving, ...sub }) => ({
    sub: sub as SubscriptionRow,
    terms: jsonColumn<WaitTerms>(w_terms),
    askedAt: w_asked,
    createdAt: w_created,
    leaving: w_leaving,
  }));
}

type Asking = Pick<HandlerContext, "db" | "integrations">;

const settle = (
  db: Db,
  id: string,
  set: { state: "started" | "over"; starts_at?: string | null },
) =>
  db
    .updateTable("core_health_wait")
    .set({ error: null, ...set })
    .where("subscription_id", "=", id)
    .where("state", "=", "waiting")
    .execute();

/**
 * Joining fees go on the first payment, each as its own line: the minute cron gives them to the
 * provider (owing/charges.ts) before it is taken. One that is late is on the payment after. Once for
 * each fee, however often the start is asked for.
 */
async function addFees(db: Db, sub: SubscriptionRow, fees: JoiningFee[], now: string) {
  if (!fees.length || !sub.payer_person_id) return;
  await db
    .insertInto("core_pending_charge")
    .values(
      fees.map((fee) => ({
        id: newId("pendingCharge"),
        person_id: sub.payer_person_id as string,
        amount: fee.amount,
        currency: sub.currency,
        title: fee.name,
        source: "rule" as const,
        rule: JOINING_FEE,
        occasion: `joining_fee:${sub.id}:${fee.id}`,
        state: "waiting" as const,
        subscription_id: sub.id,
        tax_code: sub.tax_code,
        created_at: now,
      })),
    )
    .onConflict((c) => c.column("occasion").doNothing())
    .execute();
}

const askedLately = (row: Waiting, now: string) =>
  row.askedAt !== null && plus(row.askedAt, ASK_AGAIN_MS) > now;

/** Erase clears who is on one (ON DELETE SET NULL): it is ended, never started. */
const withoutBoth = (sub: SubscriptionRow) => !sub.payer_person_id || !sub.holder_person_id;

/** One set to end at the provider is left to end. */
const startable = (sub: SubscriptionRow) =>
  !withoutBoth(sub) && !flag(sub.cancel_at_period_end) && sub.cancel_at === null;

/**
 * Asks the provider to start charging one that waited: its holder can train now. True when it was
 * asked. The subscription's own dates that count from its first day are written before the ask: it
 * is still `trialing` here, so nothing acts on them until the provider's event says it is active.
 */
async function startOne(ctx: Asking, row: Waiting, now: string): Promise<boolean> {
  const { sub, terms } = row;
  if (row.leaving || !startable(sub)) return false;
  if (askedLately(row, now)) return false;
  const claimed = await ctx.db
    .updateTable("core_health_wait")
    .set({ asked_at: now })
    .where("subscription_id", "=", sub.id)
    .where("state", "=", "waiting")
    .where("asked_at", row.askedAt ? "=" : "is", row.askedAt)
    .returning("subscription_id")
    .executeTakeFirst();
  if (!claimed) return false;
  const failed = async (error: string) => {
    await ctx.db
      .updateTable("core_health_wait")
      .set({ error: error.slice(0, 500) })
      .where("subscription_id", "=", sub.id)
      .execute();
    return false;
  };
  try {
    const target = await paymentsTarget(ctx.db);
    if (target.provider !== sub.provider) {
      return await failed(`It is with ${sub.provider}, and payments now use ${target.provider}`);
    }
    if (row.askedAt) {
      // Asked before, and the answer was lost or refused: asked again only if the provider still
      // waits, so nobody is charged a first payment twice.
      const read = await readFromProvider(ctx, sub);
      if (!read) return await failed("The provider did not say how it stands");
      if (read.status !== "trialing") {
        await settle(ctx.db, sub.id, { state: "started", starts_at: read.currentPeriodEnd });
        return true;
      }
    }
    const soon = plus(now, START_SOON_MS);
    const joined = dealTerms(terms, {
      trialDays: terms.trialDays,
      payDay: terms.payDay,
      freeUntil: terms.freeUntil && terms.freeUntil > soon ? terms.freeUntil : null,
      startsAt: terms.startsAt && terms.startsAt > soon ? terms.startsAt : null,
      now: soon,
      timeZone: (await loadGeneralSettings(ctx.db)).timezone || "UTC",
      fees: 0,
    });
    const { startsAt } = joined;
    await addFees(ctx.db, sub, terms.fees ?? [], now);
    const checkout = await ctx.db
      .selectFrom("core_subscription_checkout")
      .selectAll()
      .where("id", "=", sub.id)
      .executeTakeFirst();
    await ctx.db
      .updateTable("core_subscription")
      .set({
        // A move of its own agreed at joining; one written since (a birthday) is left alone.
        ...(checkout?.moves_after
          ? moveFrom(
              { ...checkout, first_until: null },
              { trialEnd: startsAt, currentPeriodStart: null },
              now,
            )
          : {}),
        committed_until: joined.committedUntil,
        stops_at: joined.stopsAt,
        updated_at: now,
        version: sql<number>`version + 1`,
      })
      .where("id", "=", sub.id)
      .where("state", "=", "trialing")
      .execute();
    const result = await callSubscriptionGatekeeper(
      ctx.integrations,
      target,
      "changeSubscription",
      {
        subscriptionId: sub.id,
        subscriptionRef: sub.provider_ref,
        // Fresh each ask: the gatekeeper answers a repeated id from the first call.
        changeId: `${sub.id}_h${Date.now().toString(36)}`,
        amount: sub.amount,
        currency: sub.currency,
        interval: sub.interval,
        intervalCount: sub.interval_count,
        startsAt,
        description: sub.plan_title.slice(0, 200) || sub.plan_id,
        when: "next_period",
        taxed: sub.tax_code !== null,
        reason: "They can train now, so the first payment starts",
      },
    );
    if (!result.applied.length) return await failed("The payment provider refused it");
    await settle(ctx.db, sub.id, { state: "started", starts_at: startsAt });
    return true;
  } catch (error) {
    return failed(error instanceof Error ? error.message : String(error));
  }
}

/** Those whose first payment may not start: held by a health answer, or suspended (ADR 2400). */
async function heldBack(db: Db, personIds: readonly string[], now: string): Promise<Set<string>> {
  const [health, stopped] = await Promise.all([
    loadHealthHolds(db, personIds, now),
    paymentsStopped(db, personIds, now),
  ]);
  return new Set([...health.keys(), ...stopped]);
}

/** Starts what one Person's memberships waited for, if they can train now. After a commit only. */
export async function startWaitingFor(
  ctx: Asking,
  personId: string,
  now: string,
): Promise<boolean> {
  const rows = await waitingRows(ctx.db, personId);
  if (!rows.length || (await heldBack(ctx.db, [personId], now)).has(personId)) return false;
  let started = false;
  for (const row of rows) {
    if (row.sub.state === "trialing" && (await startOne(ctx, row, now))) started = true;
  }
  return started;
}

/** Whether the 5-minute step has anything to look at, for the read it shares (moves.ts). */
export const waitsOpen = sql<boolean>`EXISTS (SELECT 1 FROM core_health_wait WHERE state = 'waiting')`;

/**
 * The 5-minute step (`health.paymentSweep`, a host step): starts what can start (days off that are
 * over, a page finished after the letter was read, an ask that failed), closes what ended or was
 * never finished, and ends one the provider would soon charge although nobody cleared them, or
 * with nobody left on one side of it.
 */
export async function sweepHealthWaits(
  ctx: HandlerContext,
): Promise<AfterCommit<{ started: number }>> {
  const rows = await waitingRows(ctx.db);
  const holders = rows.flatMap((r) => (r.sub.holder_person_id ? [r.sub.holder_person_id] : []));
  const held = await heldBack(ctx.db, holders, ctx.now);
  const start: Waiting[] = [];
  const over: Waiting[] = [];
  const closed = { over: [] as string[], started: [] as string[] };
  for (const row of rows) {
    const { sub } = row;
    if (sub.state !== "trialing") {
      const ended = sub.state === "ended" || sub.state === "expired";
      closed[ended ? "over" : "started"].push(sub.id);
      continue;
    }
    // The provider is asked about so many a tick, and about the same one once an hour.
    if (start.length + over.length >= ASKS_A_TICK || askedLately(row, ctx.now)) continue;
    if (withoutBoth(sub) || plus(row.createdAt, GIVE_UP_MS) <= ctx.now) {
      // Also one whose erase could not reach the provider.
      over.push(row);
    } else if (!row.leaving && startable(sub) && !held.has(sub.holder_person_id as string)) {
      if (row.askedAt) await tellNotStarted(ctx, sub);
      start.push(row);
    }
  }
  for (const state of ["over", "started"] as const) {
    if (!closed[state].length) continue;
    ctx.write(
      ctx.db
        .updateTable("core_health_wait")
        .set({ state })
        .where("subscription_id", "in", jsonList(closed[state])),
    );
  }
  ctx.write(
    ctx.db
      .updateTable("core_health_wait")
      .set({ state: "over" })
      .where("state", "=", "waiting")
      .where("created_at", "<", plus(ctx.now, -PAGE_OVER_MS))
      .where(({ not, exists, selectFrom }) =>
        not(
          exists(
            selectFrom("core_subscription as s")
              .select("s.id")
              .whereRef("s.id", "=", "core_health_wait.subscription_id"),
          ),
        ),
      ),
  );
  return afterCommit(async () => {
    let started = 0;
    for (const row of start) if (await startOne(ctx, row, ctx.now)) started += 1;
    for (const { sub } of over) {
      // One that cannot be ended goes to the back, behind those not asked about yet.
      await ctx.db
        .updateTable("core_health_wait")
        .set({ asked_at: ctx.now })
        .where("subscription_id", "=", sub.id)
        .execute();
      const ended = await askEraseEnd(
        ctx,
        { id: sub.id, provider: sub.provider, ref: sub.provider_ref },
        "now",
      );
      if (ended) await settle(ctx.db, sub.id, { state: "over" });
    }
    return { started };
  });
}

/** Staff hear, once, that a first payment could not be started. Nothing says why it waited. */
async function tellNotStarted(ctx: HandlerContext, sub: SubscriptionRow): Promise<void> {
  const plan = await notifyStatements(
    ctx.db,
    {
      to: [{ role: "admin" }],
      type: "system.message",
      title: "A first payment could not be started",
      body:
        `Subscription ${sub.id} (${sub.plan_title}) can start now, and the payment provider has ` +
        "not started it. It is asked again every hour. Check it with the provider if this does " +
        "not clear by itself.",
      link: { kind: "record", object: "subscription", id: sub.id },
      dedupeKey: `health.not_started:${sub.id}`,
      source: { actor: "system" },
    },
    ctx.now,
  );
  ctx.write(...plan.statements);
}

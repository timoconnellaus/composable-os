// The payments of what a Person holds, when they are suspended or their membership is ended (stage
// 180, ADRs 2400 and 2402). Only subscriptions they hold: one they pay for somebody else, a child's,
// goes on as it was.
//
// One rule for a suspension: while any that stops payments stands, what they hold stays paused, until
// the last of them is over. `planPayments` compares that with each subscription's pause as it is now
// and asks for the difference: a pause, a later end, an earlier one, or payments to start again.
// Giving a suspension, ending one and taking one back run it, and so does the hourly step
// (sweep.ts), which finds what a lost answer, a new plan or a pause about to run out has left.
//
// The provider runs a pause and an end, and is asked after the save. Only `sent` counts as done.
import type { CoreDatabase } from "@composable-os/db";
import { flag, jsonColumn } from "@composable-os/db";
import { type Kysely, sql } from "kysely";
import { adminNotice } from "../agreements/copy.ts";
import { ConflictError, OperationError } from "../errors.ts";
import { type AfterCommit, type HandlerContext, runAfterCommit } from "../operation.ts";
import { untilDay } from "../person-stops/may.ts";
import { loadTimezone } from "../settings.ts";
import {
  askPauseAgain,
  type ChangeRow,
  isOpen,
  MAX_PAUSE_DAYS,
  movePauseEnd,
  requestPause,
  requestUnpause,
  whyNotPaused,
  writeMovedEnd,
} from "../subscriptions/changes.ts";
import { endedAtProvider } from "../subscriptions/cooling-off.ts";
import type { SubscriptionRow } from "../subscriptions/events.ts";
import { type Asked, cancelNow } from "../subscriptions/subscriptions.ts";
import { approvalState, TURNED_DOWN, WAITS, withdrawApproval } from "./approvals.ts";

type Db = Kysely<CoreDatabase>;

const DAY = 86_400_000;
/** A pause that can't reach the end of its suspension is moved on this many days before it ends. */
const RENEW_DAYS = 30;
/** A pause whose asking left no answer for this long was lost with it. */
const LOST_MS = 5 * 60_000;

const LOST = "the payment provider's answer was lost. It is asked again within the hour";
const RESTARTED = "its payments had just been started again";

export interface PaymentStep {
  title: string;
  ok: boolean;
  /** Why it was not done, in a few words; null when it was. */
  why: string | null;
}

const at = (iso: string | null) => (iso === null ? Number.POSITIVE_INFINITY : Date.parse(iso));
const later = (a: string, b: string | null) => (b !== null && at(b) > at(a) ? b : a);
const inDays = (now: string, days: number) => new Date(Date.parse(now) + days * DAY).toISOString();

/** The subscriptions `personId` holds that are not over. */
export async function heldSubscriptions(db: Db, personId: string): Promise<SubscriptionRow[]> {
  return db
    .selectFrom("core_subscription")
    .selectAll()
    .where("holder_person_id", "=", personId)
    .where("state", "in", ["trialing", "active", "past_due", "unpaid", "paused"])
    .orderBy("created_at")
    .execute();
}

/** What an answer from the provider comes to: `sent` alone is done. */
const stepOf = (title: string, asked: Asked): PaymentStep => ({
  title,
  ok: asked === "sent",
  why: asked === "sent" ? null : asked === "pending" ? WAITS : LOST,
});

/** A refusal in its own words; a call that failed any other way may have reached the provider. */
const failed = (title: string, error: unknown): PaymentStep => ({
  title,
  ok: false,
  why: error instanceof OperationError ? error.message : LOST,
});

// --- What stands ---------------------------------------------------------------------------------

/** Until when payments are to stay stopped (null: until staff say), and since when. */
export interface Stopped {
  until: string | null;
  since: string;
}

/** The suspensions of theirs that stop payments now, as one; null when there is none. */
export async function standing(
  db: Db,
  personId: string,
  now: string,
  options: { without?: string; adding?: { until: string | null } } = {},
): Promise<Stopped | null> {
  const rows = await db
    .selectFrom("core_warning")
    .select(["id", "ends_at", "given_at"])
    .where("person_id", "=", personId)
    .where("stops_payments", "=", true)
    .where("ended_at", "is", null)
    .where("taken_back_at", "is", null)
    .where((eb) => eb.or([eb("ends_at", "is", null), eb("ends_at", ">", now)]))
    .execute();
  const all = rows
    .filter((r) => r.id !== options.without)
    .map((r) => ({ until: r.ends_at, since: r.given_at }));
  if (options.adding) all.push({ until: options.adding.until, since: now });
  const [first] = all;
  if (!first) return null;
  return all.reduce(
    (a, b) => ({
      until: at(b.until) > at(a.until) ? b.until : a.until,
      since: at(b.since) < at(a.since) ? b.since : a.since,
    }),
    first,
  );
}

// --- What each subscription needs ----------------------------------------------------------------

type Need =
  /** Paused, or taking no more payments, as it should be. */
  | { kind: "kept" }
  /** Nothing the host can do now: `why`. */
  | { kind: "stuck"; why: string }
  | { kind: "pause"; until: string }
  | { kind: "again"; change: ChangeRow }
  | { kind: "move"; change: ChangeRow; until: string; own: string | null }
  /** The approval of a moved end was given: the host's own row is to say so. */
  | { kind: "moved"; change: ChangeRow }
  /** An approval to start payments again is not wanted any more. */
  | { kind: "stay"; change: ChangeRow }
  /** The suspension is over before its pause was approved. */
  | { kind: "drop"; change: ChangeRow }
  /** A break of their own goes on until `until`. */
  | { kind: "own"; change: ChangeRow; until: string }
  | { kind: "start"; change: ChangeRow };

/** The kinds that ask or write something. */
const ACTS = (need: Need) => need.kind !== "kept" && need.kind !== "stuck";

/** The pause a subscription is in, or the one asked for and not shown yet. */
async function pauseOf(db: Db, row: SubscriptionRow): Promise<ChangeRow | null> {
  return (
    (await db
      .selectFrom("core_subscription_change")
      .selectAll()
      .where("subscription_id", "=", row.id)
      .where("kind", "=", "pause")
      .where("state", "in", row.state === "paused" ? ["applied", "requested"] : ["requested"])
      .orderBy("requested_at", "desc")
      .limit(1)
      .executeTakeFirst()) ?? null
  );
}

/** What asking for another end of `change` came to, when that end would do; else null. */
async function moveAsked(
  db: Db,
  change: ChangeRow,
  now: string,
  since: string,
  does: (end: string) => boolean,
): Promise<Need | null> {
  if (change.move_outcome !== "pending" || !change.end_moved_to || !does(change.end_moved_to)) {
    return null;
  }
  const approval = await approvalState(db, change.approval_id, now);
  if (approval === "waiting") return { kind: "stuck", why: WAITS };
  if (approval === "given") return { kind: "moved", change };
  return approval === "turned_down" && at(change.updated_at) >= at(since)
    ? { kind: "stuck", why: TURNED_DOWN }
    : null;
}

async function whileStopped(
  db: Db,
  row: SubscriptionRow,
  change: ChangeRow | null,
  stopped: Stopped,
  now: string,
): Promise<Need> {
  const last = inDays(now, MAX_PAUSE_DAYS);
  const reachable = stopped.until !== null && at(stopped.until) <= at(last);
  const want = reachable ? (stopped.until as string) : last;
  if (row.state === "active" && flag(row.cancel_at_period_end)) return { kind: "kept" };
  if (row.state !== "paused") {
    if (row.state === "active" && change?.call_outcome === "pending" && change.suspended) {
      const approval = await approvalState(db, change.approval_id, now);
      if (approval === "waiting") return { kind: "stuck", why: WAITS };
      if (approval === "turned_down" && at(change.requested_at) >= at(stopped.since)) {
        return { kind: "stuck", why: TURNED_DOWN };
      }
      if (approval !== "given") return { kind: "pause", until: want };
    }
    if (row.state !== "active" || !change || !isOpen(change, now)) {
      const why = await whyNotPaused({ db, now }, row);
      return why === null ? { kind: "pause", until: want } : { kind: "stuck", why };
    }
    if (change.pause_from !== null && at(change.pause_from) > at(now)) {
      return { kind: "stuck", why: "a pause that starts later is already set" };
    }
    if (
      change.call_outcome === "unknown" ||
      (change.call_outcome === null && at(now) - at(change.requested_at) > LOST_MS)
    ) {
      return { kind: "again", change };
    }
  }
  if (!change) {
    return { kind: "stuck", why: "it was paused at the payment provider, so its end isn't known" };
  }
  if (change.end_outcome === "sent") return { kind: "stuck", why: RESTARTED };
  if (change.end_outcome === "pending") {
    const approval = await approvalState(db, change.approval_id, now);
    if (approval === "given") return { kind: "stuck", why: RESTARTED };
    if (approval === "waiting") return { kind: "stay", change };
  }
  const end = change.pause_until as string;
  if (at(end) <= at(now)) return { kind: "stuck", why: RESTARTED };
  const own = change.suspended ? change.own_until : end;
  const enough = reachable ? want : inDays(now, RENEW_DAYS);
  if (at(end) < at(enough)) {
    return (
      (await moveAsked(db, change, now, stopped.since, (to) => at(to) >= at(enough))) ?? {
        kind: "move",
        change,
        until: later(want, own),
        own,
      }
    );
  }
  // A longer suspension that is over had moved it past the end of the one that still stands.
  const to = later(want, own);
  if (change.suspended && reachable && at(end) > at(to)) {
    return (
      (await moveAsked(db, change, now, stopped.since, (asked) => at(asked) === at(to))) ?? {
        kind: "move",
        change,
        until: to,
        own,
      }
    );
  }
  return { kind: "kept" };
}

async function whenOver(
  db: Db,
  row: SubscriptionRow,
  change: ChangeRow | null,
  now: string,
): Promise<Need | null> {
  if (!change?.suspended || at(change.pause_until) <= at(now)) return null;
  if (row.state === "active" && change.call_outcome === "pending") {
    const approval = await approvalState(db, change.approval_id, now);
    if (approval !== "given") return approval === "waiting" ? { kind: "drop", change } : null;
  }
  if (row.state !== "paused" && !(row.state === "active" && isOpen(change, now))) return null;
  if (change.own_until && at(change.own_until) > at(now)) {
    const own = change.own_until;
    if (at(change.pause_until) === at(own)) return null;
    return (
      (await moveAsked(db, change, now, change.requested_at, (to) => at(to) === at(own))) ?? {
        kind: "own",
        change,
        until: own,
      }
    );
  }
  if (change.end_outcome === "sent") return null;
  if (change.end_outcome === "pending") {
    const approval = await approvalState(db, change.approval_id, now);
    if (approval === "given") return null;
    if (approval === "waiting") return { kind: "stuck", why: WAITS };
    if (approval === "turned_down") return { kind: "stuck", why: TURNED_DOWN };
  }
  return { kind: "start", change };
}

/** Each subscription of theirs that a suspension has to do with, and what it needs now. */
async function needsOf(
  db: Db,
  personId: string,
  stopped: Stopped | null,
  now: string,
): Promise<{ row: SubscriptionRow; need: Need }[]> {
  const out: { row: SubscriptionRow; need: Need }[] = [];
  for (const row of await heldSubscriptions(db, personId)) {
    const change = await pauseOf(db, row);
    const need = stopped
      ? await whileStopped(db, row, change, stopped, now)
      : await whenOver(db, row, change, now);
    if (need) out.push({ row, need });
  }
  return out;
}

/** Which payments a suspension until `until` would stop, and why any would not. Changes nothing. */
export async function pausePreview(
  ctx: HandlerContext,
  personId: string,
  until: string | null,
): Promise<PaymentStep[]> {
  const stopped = await standing(ctx.db, personId, ctx.now, { adding: { until } });
  return (await needsOf(ctx.db, personId, stopped, ctx.now)).map(({ row, need }) => ({
    title: row.plan_title,
    ok: need.kind !== "stuck",
    why: need.kind === "stuck" ? need.why : null,
  }));
}

/** The plans whose payments start again when only `stopped` is left. Changes nothing. */
export async function startingAgain(
  db: Db,
  personId: string,
  stopped: Stopped | null,
  now: string,
): Promise<string[]> {
  if (stopped) return [];
  return (await needsOf(db, personId, null, now))
    .filter(({ need }) => need.kind === "start")
    .map(({ row }) => row.plan_title);
}

// --- Doing it ------------------------------------------------------------------------------------

/** Tells owners once about a plan that still takes payments, before it next does, or that takes none. */
async function tellOwners(
  db: Db,
  now: string,
  row: SubscriptionRow,
  change: ChangeRow | null,
  stopped: boolean,
  why: string,
): Promise<void> {
  const person = await db
    .selectFrom("core_person")
    .select("display_name")
    .where("id", "=", row.holder_person_id as string)
    .executeTakeFirst();
  const { timezone } = await loadTimezone(db);
  const next =
    row.trial_end && at(row.trial_end) > at(now) ? row.trial_end : row.current_period_end;
  const whose = `${person?.display_name ?? "Somebody"}, ${row.plan_title}`;
  const look = "Look at it under Payments, Subscriptions.";
  if (stopped) {
    const day =
      next && at(next) > at(now) ? ` The next payment is on ${untilDay(next, now, timezone)}.` : "";
    await adminNotice(db, now, {
      title: "Payments go on while someone is suspended",
      body: `${whose}: payments could not be stopped, because ${why}.${day} ${look}`,
      dedupeKey: `warning.paying:${row.id}:${next ?? ""}`,
    });
    return;
  }
  await adminNotice(db, now, {
    title: "Payments have not started again",
    body: `${whose}: the suspension is over, but ${why}. ${look}`,
    dedupeKey: `warning.starting:${change?.id ?? row.id}`,
  });
}

/** Asks for what one need says, after the save. */
async function act(ctx: HandlerContext, row: SubscriptionRow, need: Need): Promise<Asked> {
  switch (need.kind) {
    case "again":
      return askPauseAgain(ctx, row, need.change);
    case "move":
      await withdrawApproval(ctx, need.change.approval_id);
      return movePauseEnd(ctx, row, need.change, need.until, {
        suspended: true,
        own_until: need.own,
      });
    case "own":
      await withdrawApproval(ctx, need.change.approval_id);
      return movePauseEnd(ctx, row, need.change, need.until, {
        suspended: false,
        own_until: null,
      });
    case "moved": {
      const { change } = need;
      const own = change.suspended ? change.own_until : change.pause_until;
      const back = own !== null && change.suspended && at(own) === at(change.end_moved_to);
      await writeMovedEnd(ctx, change.id, change.end_moved_to as string, {
        suspended: !back,
        own_until: back ? null : own,
      });
      return "sent";
    }
    case "start":
      await withdrawApproval(ctx, need.change.approval_id);
      try {
        return (await runAfterCommit(await requestUnpause(ctx, row, "Suspension over"))).asked;
      } catch (error) {
        // A pause whose answer was lost, and that the provider says it never had: nothing stopped.
        const never = row.state === "active" && need.change.call_outcome !== "sent";
        if (!never || !(error instanceof ConflictError)) throw error;
        await lapse(ctx.db, need.change);
        return "sent";
      }
    case "drop":
      await withdrawApproval(ctx, need.change.approval_id);
      await lapse(ctx.db, need.change);
      return "sent";
    default:
      return "sent";
  }
}

const lapse = (db: Db, change: ChangeRow) =>
  db
    .updateTable("core_subscription_change")
    .set({ state: "lapsed" })
    .where("id", "=", change.id)
    .where("state", "=", "requested")
    .execute();

/** A pause waiting for a person stays the open one for as long as its approval may be given. */
async function keepWhileWaiting(db: Db, changeId: string): Promise<void> {
  await db
    .updateTable("core_subscription_change as c")
    .from("core_pending_action as p")
    .set((eb) => ({ expires_at: eb.ref("p.expires_at") }))
    .whereRef("p.id", "=", "c.approval_id")
    .whereRef("p.expires_at", ">", "c.expires_at")
    .where("c.id", "=", changeId)
    .execute();
}

/**
 * Makes the payments of what `personId` holds as `stopped` says. A new pause is written in the
 * calling batch; `ask` runs once that is saved, asks the provider for everything, and tells owners
 * of each that could not be done.
 */
export async function planPayments(
  ctx: HandlerContext,
  personId: string,
  stopped: Stopped | null,
): Promise<{ ask: () => Promise<PaymentStep[]> }> {
  const { db } = ctx;
  const steps: { row: SubscriptionRow; need: Need; run: () => Promise<PaymentStep> }[] = [];
  let needs = await needsOf(db, personId, stopped, ctx.now);
  const unwanted = needs.flatMap(({ need }) => (need.kind === "stay" ? [need.change] : []));
  if (unwanted.length) {
    for (const change of unwanted) {
      await withdrawApproval(ctx, change.approval_id);
      await db
        .updateTable("core_subscription_change")
        .set({ end_outcome: null, approval_id: null })
        .where("id", "=", change.id)
        .execute();
    }
    needs = await needsOf(db, personId, stopped, ctx.now);
  }
  for (const { row, need } of needs) {
    const title = row.plan_title;
    const push = (run: () => Promise<PaymentStep>) => steps.push({ row, need, run });
    if (need.kind === "kept") push(async () => ({ title, ok: true, why: null }));
    else if (need.kind === "stuck") push(async () => ({ title, ok: false, why: need.why }));
    else if (need.kind === "pause") {
      let asked: AfterCommit<{ asked: Asked; changeId: string }>;
      try {
        // An approval nobody can give any more holds no place.
        const dead = await pauseOf(db, row);
        if (dead?.suspended && dead.call_outcome === "pending") await lapse(db, dead);
        asked = await requestPause(ctx, row, {
          until: need.until,
          reason: "Suspended",
          suspension: true,
        });
      } catch (error) {
        push(async () => failed(title, error));
        continue;
      }
      push(async () => {
        const answer = await runAfterCommit(asked);
        if (answer.asked === "pending") await keepWhileWaiting(db, answer.changeId);
        return stepOf(title, answer.asked);
      });
    } else push(async () => stepOf(title, await act(ctx, row, need)));
  }
  return {
    ask: async () => {
      const out: PaymentStep[] = [];
      for (const { row, need, run } of steps) {
        const step = await run().catch((error) => failed(row.plan_title, error));
        if (need.kind !== "drop") out.push(step);
        if (!step.ok) {
          const change = "change" in need ? need.change : null;
          await tellOwners(db, ctx.now, row, change, stopped !== null, step.why ?? LOST);
        }
      }
      return out;
    },
  };
}

/**
 * The People whose payments are not as their suspensions say and something can be asked for. Owners
 * are told of one where nothing can.
 */
export async function paymentsDue(db: Db, now: string): Promise<string[]> {
  const people = await db
    .selectFrom("core_subscription as s")
    .select("s.holder_person_id as id")
    .distinct()
    .where("s.holder_person_id", "is not", null)
    .where("s.state", "in", ["trialing", "active", "past_due", "unpaid", "paused"])
    .where((eb) =>
      eb.or([
        eb.exists(
          eb
            .selectFrom("core_warning as w")
            .select(sql`1`.as("one"))
            .whereRef("w.person_id", "=", "s.holder_person_id")
            .where("w.stops_payments", "=", true)
            .where("w.ended_at", "is", null)
            .where("w.taken_back_at", "is", null)
            .where((or) => or.or([or("w.ends_at", "is", null), or("w.ends_at", ">", now)])),
        ),
        eb.exists(
          eb
            .selectFrom("core_subscription_change as c")
            .select(sql`1`.as("one"))
            .whereRef("c.subscription_id", "=", "s.id")
            .where("c.suspended", "=", true)
            .where("c.state", "in", ["requested", "applied"])
            .where("c.pause_until", ">", now),
        ),
      ]),
    )
    .execute();
  const due: string[] = [];
  for (const { id } of people) {
    if (!id) continue;
    const stopped = await standing(db, id, now);
    const needs = await needsOf(db, id, stopped, now);
    if (needs.some(({ need }) => ACTS(need))) due.push(id);
    else {
      for (const { row, need } of needs) {
        if (need.kind === "stuck") {
          await tellOwners(db, now, row, await pauseOf(db, row), stopped !== null, need.why);
        }
      }
    }
  }
  return due;
}

// --- Ending a membership -------------------------------------------------------------------------

/** What came of asking for each end: "sent", "unknown", or the approval it waits for. */
const askedOf = (row: { asked: unknown }) =>
  jsonColumn<Record<string, string>>(row.asked as string);

/**
 * Ends at the provider everything `personId` holds; each that is not known to have ended says why.
 * What came of each is kept on the warning as it happens, so that one sent or waiting for approval
 * is not asked for again, and one whose answer was lost is.
 */
export async function endMemberships(
  ctx: HandlerContext,
  warning: { id: string; asked: unknown },
  personId: string,
): Promise<PaymentStep[]> {
  const out: PaymentStep[] = [];
  const asked = { ...askedOf(warning) };
  const keep = async (id: string, what: string) => {
    asked[id] = what;
    await ctx.db
      .updateTable("core_warning")
      .set({ asked: JSON.stringify(asked) })
      .where("id", "=", warning.id)
      .execute();
  };
  for (const row of await heldSubscriptions(ctx.db, personId)) {
    const title = row.plan_title;
    const before = asked[row.id];
    if (before === "sent") {
      out.push({ title, ok: true, why: null });
      continue;
    }
    if (before && before !== "unknown") {
      const approval = await approvalState(ctx.db, before, ctx.now);
      if (approval !== "gone") {
        if (approval === "given") await keep(row.id, "sent");
        const why =
          approval === "waiting" ? WAITS : approval === "turned_down" ? TURNED_DOWN : null;
        out.push({ title, ok: why === null, why });
        continue;
      }
    }
    try {
      let approval: string | null = null;
      const answer = await cancelNow(ctx, row, "Ended by the business", (id) => {
        approval = id;
      });
      await keep(row.id, answer === "pending" ? (approval ?? "unknown") : answer);
      out.push(stepOf(title, answer));
    } catch (error) {
      if (!(error instanceof OperationError)) await keep(row.id, "unknown");
      out.push(failed(title, error));
    }
  }
  return out;
}

/** The plans an ending has ended, though it is being taken back; approvals still waiting are not. */
export async function endedAlready(
  ctx: HandlerContext,
  warning: { asked: unknown },
): Promise<{ ids: string[]; titles: string[]; waiting: string[] }> {
  const ids: string[] = [];
  const titles: string[] = [];
  const waiting: string[] = [];
  const asked = askedOf(warning);
  if (!Object.keys(asked).length) return { ids, titles, waiting };
  const rows = await ctx.db
    .selectFrom("core_subscription")
    .selectAll()
    .where("id", "in", Object.keys(asked))
    .orderBy("created_at")
    .execute();
  for (const row of rows) {
    const what = asked[row.id] as string;
    const ended =
      what === "sent" ||
      row.state === "ended" ||
      (what === "unknown"
        ? (await endedAtProvider(ctx, row)) === true
        : (await approvalState(ctx.db, what, ctx.now)) === "given");
    if (ended) {
      ids.push(row.id);
      titles.push(row.plan_title);
    } else if (what !== "unknown") waiting.push(what);
  }
  return { ids, titles, waiting };
}

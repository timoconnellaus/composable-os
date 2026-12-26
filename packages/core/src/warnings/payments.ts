// The payments of what a Person holds, when they are suspended or their membership is ended (stage
// 180, ADRs 2400 and 2402). Only subscriptions they hold: one they pay for somebody else, a child's,
// goes on as it was. The provider runs a pause and an end; it is asked after the save.
import type { CoreDatabase } from "@composable-os/db";
import type { Kysely } from "kysely";
import { OperationError } from "../errors.ts";
import { newId } from "../ids.ts";
import { type AfterCommit, type HandlerContext, runAfterCommit } from "../operation.ts";
import {
  MAX_PAUSE_DAYS,
  requestPause,
  requestUnpause,
  whyNotPaused,
} from "../subscriptions/changes.ts";
import type { SubscriptionRow } from "../subscriptions/events.ts";
import { cancelNow } from "../subscriptions/subscriptions.ts";

const DAY = 86_400_000;

export interface PaymentStep {
  title: string;
  ok: boolean;
  /** Why it was not done, in a few words; null when it was. */
  why: string | null;
}

/** The subscriptions `personId` holds that are not over. */
export async function heldSubscriptions(
  db: Kysely<CoreDatabase>,
  personId: string,
): Promise<SubscriptionRow[]> {
  return db
    .selectFrom("core_subscription")
    .selectAll()
    .where("holder_person_id", "=", personId)
    .where("state", "in", ["trialing", "active", "past_due", "unpaid", "paused"])
    .orderBy("created_at")
    .execute();
}

const whyOf = (error: unknown) => {
  if (error instanceof OperationError) return error.message;
  throw error;
};

/** Which payments a suspension would stop, and why any would not. Changes nothing. */
export async function pausePreview(ctx: HandlerContext, personId: string): Promise<PaymentStep[]> {
  const out: PaymentStep[] = [];
  for (const row of await heldSubscriptions(ctx.db, personId)) {
    const why = await whyNotPaused(ctx, row);
    out.push({ title: row.plan_title, ok: why === null, why });
  }
  return out;
}

/** The pauses of a suspension, written in the calling batch, and the asking that follows it. */
export async function startPauses(
  ctx: HandlerContext,
  personId: string,
  until: string | null,
): Promise<{ changeIds: string[]; ask: () => Promise<PaymentStep[]> }> {
  const changeIds: string[] = [];
  const steps: (() => Promise<PaymentStep>)[] = [];
  const last = new Date(Date.parse(ctx.now) + MAX_PAUSE_DAYS * DAY).toISOString();
  for (const row of await heldSubscriptions(ctx.db, personId)) {
    const title = row.plan_title;
    const no = await whyNotPaused(ctx, row);
    if (no !== null) {
      steps.push(async () => ({ title, ok: false, why: no }));
      continue;
    }
    const changeId = newId("subscriptionChange");
    let asked: AfterCommit<unknown>;
    try {
      asked = await requestPause(ctx, row, {
        until: until && until < last ? until : last,
        reason: "Suspended",
        suspension: changeId,
      });
      changeIds.push(changeId);
    } catch (error) {
      const why = whyOf(error);
      steps.push(async () => ({ title, ok: false, why }));
      continue;
    }
    steps.push(async () => {
      try {
        await runAfterCommit(asked);
        return { title, ok: true, why: null };
      } catch (error) {
        return { title, ok: false, why: whyOf(error) };
      }
    });
  }
  return {
    changeIds,
    ask: async () => {
      const out: PaymentStep[] = [];
      for (const step of steps) out.push(await step());
      return out;
    },
  };
}

/**
 * Starts again the payments a suspension stopped: asks for each of its pauses that has not run out.
 * Run after the save that ends the suspension.
 */
export async function endPauses(
  ctx: HandlerContext,
  changeIds: readonly string[],
): Promise<PaymentStep[]> {
  if (!changeIds.length) return [];
  const rows = await ctx.db
    .selectFrom("core_subscription as s")
    .innerJoin("core_subscription_change as c", "c.subscription_id", "s.id")
    .selectAll("s")
    .where("c.id", "in", [...changeIds])
    .where("c.state", "in", ["requested", "applied"])
    .where("c.pause_until", ">", ctx.now)
    .where("s.state", "in", ["active", "paused"])
    .execute();
  const out: PaymentStep[] = [];
  for (const row of rows) {
    const title = row.plan_title;
    try {
      await runAfterCommit(await requestUnpause(ctx, row, "Suspension over"));
      out.push({ title, ok: true, why: null });
    } catch (error) {
      out.push({ title, ok: false, why: whyOf(error) });
    }
  }
  return out;
}

/** Ends at the provider everything `personId` holds; each that would not end says why. */
export async function endMemberships(
  ctx: HandlerContext,
  personId: string,
): Promise<PaymentStep[]> {
  const out: PaymentStep[] = [];
  for (const row of await heldSubscriptions(ctx.db, personId)) {
    try {
      await cancelNow(ctx, row, "Ended by the business");
      out.push({ title: row.plan_title, ok: true, why: null });
    } catch (error) {
      out.push({ title: row.plan_title, ok: false, why: whyOf(error) });
    }
  }
  return out;
}
